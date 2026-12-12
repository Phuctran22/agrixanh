"""
AgriXanh - API Orders: Đơn hàng, Giỏ hàng, Giao hàng & Quản lý tồn kho
Triển khai đầy đủ theo Master Prompt:
- Kiểm tra tồn kho và trừ kho nguyên tử (Atomic Stock Deduction)
- Tích hợp Sổ địa chỉ & Điểm tích lũy (Loyalty Points)
- Snapshot giá tại thời điểm chốt đơn
- Quản lý vòng đời đơn hàng cho Buyer và Seller
"""
from fastapi import APIRouter, HTTPException, Query, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from typing import Optional
from datetime import datetime, timezone
from collections import Counter

from app.models.schemas import (
    OrderCreate, OrderStatus, OrderPreviewRequest, OrderPreviewResponse
)
from app.models.loyalty import (
    TierLevel, TIER_PERKS, EARN_RATE, REDEEM_RATE,
    PointSource, compute_tier
)
from app.core import database
from app.core.batch_stock import allocate_batches, published_stock, reserve_batches, restore_batches
from app.core.inventory_ledger import record_inventory_movement
from app.core.tables import coupons, order_requests, orders, payments, products, seller_profiles, users
from app.core.routing import canonical_address, group_items, selected_quotes
from app.core.shipping_directory import (
    OUTSIDE_REGION_MESSAGE, get_ward, is_supported_province, is_supported_province_name,
)
from app.core.shipping_tables import courier_tasks, couriers, shipments, shipping_quotes
from app.core.fulfillment import SYSTEM, cancel_for_order
from app.api.loyalty import find_loyalty_profile, record_loyalty_transaction
from app.core.access import Principal, audit, notify, require
from app.api.products import public_products
from app.api.finance import commission_rate
from app.utils.helpers import generate_id

router = APIRouter(prefix="/orders", tags=["Orders"])

STATUS_LABEL = {
    "pending": "Chờ xác nhận",
    "confirmed": "Đã xác nhận",
    "picking": "Đang chuẩn bị hàng",
    "shipping": "Đang giao hàng",
    "delivered": "Giao thành công",
    "cancelled": "Đã hủy",
    "returned": "Hoàn trả",
}


def order_scope(actor: Principal):
    if actor.has("order.admin"):
        return ()
    conditions = []
    if actor.has("order.buy"):
        conditions.append(orders.c.customer_id == actor.id)
    if actor.has("order.fulfill"):
        conditions.append(orders.c.seller_id == actor.id)
    return (or_(*conditions),)


ORDER_READ = require("order.buy", "order.fulfill", "order.admin")
TRANSITIONS = {
    "pending": {"confirmed", "cancelled"},
    "confirmed": {"picking", "shipping", "cancelled"},
    "picking": {"shipping", "cancelled"},
    "shipping": {"delivered"},
}


async def order_items(items):
    quantities = Counter()
    for item in items:
        quantities[item.product_id] += item.quantity
    if not quantities:
        raise HTTPException(400, "Giỏ hàng đang trống")
    catalog = await database.fetch_all(products, products.c.id.in_(quantities), *public_products())
    if len(catalog) != len(quantities):
        raise HTTPException(400, "Sản phẩm không còn mở bán")
    if any(not product["seller_id"] for product in catalog):
        raise HTTPException(400, "Sản phẩm chưa thuộc gian hàng có thể giao hàng")
    stock = await published_stock(quantities)
    snapshot = []
    for row in catalog:
        product_id = row["id"]
        quantity = quantities[product_id]
        item = {
            "product_id": product_id, "product_name": row["name"], "quantity": quantity,
            "unit_price": row["price"], "seller_id": row["seller_id"], "unit": row["unit"] or "kg",
            "image_url": row["image_url"] or "", "grade_at_purchase": row["ai_quality"],
            "ai_result_id": row["ai_result_id"],
        }
        if product_id in stock:
            allocations = allocate_batches(stock[product_id], quantity, row["name"])
            item.update(batch_allocations=allocations, grade_at_purchase=None, ai_result_id=None)
            if len(allocations) == 1:
                item.update(batch_id=allocations[0]["batch_id"], ai_result_id=allocations[0]["ai_result_id"])
        elif row["stock_quantity"] < quantity:
            raise HTTPException(400, f"Sản phẩm {row['name']} không đủ tồn kho")
        snapshot.append(item)
    return snapshot, sum(item["unit_price"] * item["quantity"] for item in snapshot)


async def _get_user_loyalty(user_id: str) -> dict:
    return await find_loyalty_profile(user_id) or {
        "total_points": 0, "total_spent": 0.0, "tier": "bronze",
    }


def _to_resp(o: dict) -> dict:
    d = {key: value for key, value in o.items() if value is not None}
    now = datetime.now(timezone.utc)
    d.setdefault("created_at", now)
    d.setdefault("updated_at", now)
    d.setdefault("customer_id", "user_cust_001")
    d.setdefault("customer_name", "Khách hàng")
    d.setdefault("phone", "0901234567")
    d.setdefault("seller_id", "user_seller_001")
    d.setdefault("subtotal", float(d.get("total_amount", 0.0)))
    d.setdefault("discount_amount", 0.0)
    d.setdefault("points_used", 0)
    d.setdefault("shipping_fee", 0.0)
    d.setdefault("total_amount", float(d.get("subtotal", 0.0)))
    d.setdefault("payment_method", "cod")
    d.setdefault("payment_status", "pending")
    d.setdefault("order_status", "pending")
    d.setdefault("note", "")
    d.setdefault("points_awarded", False)
    d["status_label"] = STATUS_LABEL.get(d.get("order_status", ""), "Chờ xác nhận")
    return d


async def enrich_orders_with_shipments(rows: list[dict]) -> list[dict]:
    if not rows:
        return []
    seller_ids = {row["seller_id"] for row in rows if row.get("seller_id")}
    farm_by_seller: dict[str, str] = {}
    if seller_ids:
        seller_rows = await database.fetch_all(
            seller_profiles, seller_profiles.c.user_id.in_(seller_ids),
        )
        farm_by_seller = {row["user_id"]: row["farm_name"] for row in seller_rows}
    order_ids = [row["id"] for row in rows]
    shipment_rows = await database.fetch_all(shipments, shipments.c.order_id.in_(order_ids))
    by_order = {row["order_id"]: row for row in shipment_rows}
    shipment_ids = [row["id"] for row in shipment_rows]
    courier_by_shipment: dict[str, dict] = {}
    if shipment_ids:
        stmt = (
            select(
                courier_tasks.c.shipment_id,
                courier_tasks.c.id.label("task_id"),
                courier_tasks.c.courier_id,
                courier_tasks.c.type.label("task_type"),
                courier_tasks.c.status.label("task_status"),
                users.c.full_name,
                users.c.phone,
                couriers.c.vehicle_type,
            )
            .select_from(
                courier_tasks
                .join(couriers, courier_tasks.c.courier_id == couriers.c.user_id)
                .join(users, couriers.c.user_id == users.c.id)
            )
            .where(
                courier_tasks.c.shipment_id.in_(shipment_ids),
                courier_tasks.c.status == "active",
            )
        )
        for c_row in (await database.execute(stmt)).mappings():
            courier_by_shipment[c_row["shipment_id"]] = {
                "user_id": c_row["courier_id"],
                "full_name": c_row["full_name"],
                "phone": c_row["phone"],
                "vehicle_type": c_row["vehicle_type"],
                "task_id": c_row["task_id"],
                "task_type": c_row["task_type"],
                "task_status": c_row["task_status"],
            }
    enriched = []
    for order in rows:
        shp = by_order.get(order["id"])
        shipment_summary = None
        if shp:
            shipment_summary = {
                "id": shp["id"],
                "status": shp["status"],
                "tracking_code": shp["tracking_code"],
                "fulfillment_type": shp["fulfillment_type"],
                "carrier_code": shp["carrier_code"],
                "service_code": shp["service_code"],
                "handover_method": shp.get("handover_method") or "pickup",
                "pickup_slot": shp.get("pickup_slot"),
                "source_hub_id": shp.get("source_hub_id"),
                "hub_id": shp["hub_id"],
                "packaging_type": shp["packaging_type"],
                "fee": shp["fee"],
                "cod_amount": shp["cod_amount"],
                "created_at": shp["created_at"],
                "assigned_courier": courier_by_shipment.get(shp["id"]),
            }
        enriched.append({
            **_to_resp(order),
            "farm_name": farm_by_seller.get(order.get("seller_id")),
            "shipment_id": shp["id"] if shp else None,
            "shipment_status": shp["status"] if shp else None,
            "shipment": shipment_summary,
        })
    return enriched


async def with_shipment(order):
    return (await enrich_orders_with_shipments([order]))[0]


async def checkout_totals(data, buyer_id, groups, quotes):
    profile = await _get_user_loyalty(buyer_id)
    tier = TierLevel(profile.get("tier") or "bronze")
    perks = TIER_PERKS[tier]
    available = int(profile["total_points"])
    points_left = min(available, max(0, data.points_to_use or 0))
    coupon = None
    if data.coupon_code:
        coupon = await database.fetch_one(coupons, coupons.c.code == data.coupon_code.strip().upper())
        if (not coupon or not coupon["is_active"] or coupon["expires_at"] <= datetime.now(timezone.utc)
                or coupon["seller_id"] not in {None, *groups}):
            raise HTTPException(422, "Mã giảm giá hết hạn hoặc không áp dụng cho giỏ hàng")
    totals = {}
    for seller_id, items in groups.items():
        subtotal = sum(item["quantity"] * item["unit_price"] for item in items)
        coupon_discount = round(subtotal * coupon["percent"] / 100, 2) if (
            coupon and coupon["seller_id"] in (None, seller_id)
        ) else 0
        points = min(points_left, int(min(subtotal * 0.5, subtotal - coupon_discount) / REDEEM_RATE))
        points_left -= points
        discount = points * REDEEM_RATE + coupon_discount
        fee = quotes[seller_id]["fee"] if seller_id in quotes else 0
        total = subtotal - discount + fee
        totals[seller_id] = {
            "subtotal": subtotal, "discount_amount": discount, "shipping_fee": fee,
            "points_used": points, "total_amount": total,
            "coupon_code": coupon["code"] if coupon and coupon["seller_id"] in (None, seller_id) else None,
            "points_to_earn": int(total / EARN_RATE * perks["bonus_points"]),
        }
    return totals, available, tier


def _validate_preview_address(shipping_address):
    if shipping_address is None:
        return None
    if isinstance(shipping_address, dict):
        pcode = (shipping_address.get("province_code") or "").strip()
        wcode = (shipping_address.get("ward_code") or "").strip()
        pname = (shipping_address.get("province") or "").strip()
        if pcode and not is_supported_province(pcode):
            raise HTTPException(422, OUTSIDE_REGION_MESSAGE)
        if not pcode and pname and not is_supported_province_name(pname):
            raise HTTPException(422, OUTSIDE_REGION_MESSAGE)
        if pcode and wcode and get_ward(pcode, wcode) is None:
            raise HTTPException(422, "Xã/phường không thuộc tỉnh/thành đã chọn")
        return None
    if isinstance(shipping_address, str) and shipping_address.strip():
        raise HTTPException(422, OUTSIDE_REGION_MESSAGE)
    return None


@router.post("/preview", response_model=OrderPreviewResponse, summary="Tính toán giá trị đơn hàng")
async def preview_order(data: OrderPreviewRequest, actor: Principal = Depends(require("order.buy"))):
    _validate_preview_address(data.shipping_address)
    items, _ = await order_items(data.items)
    groups = group_items(items)
    quotes = await selected_quotes(
        data.shipping_quote_ids, actor.id, groups, data.shipping_address, data.payment_method.value,
    ) if data.shipping_quote_ids else {}
    totals, available, tier = await checkout_totals(data, actor.id, groups, quotes)
    combined = {key: sum(row[key] for row in totals.values()) for key in (
        "subtotal", "discount_amount", "shipping_fee", "points_used", "total_amount", "points_to_earn",
    )}
    return OrderPreviewResponse(
        **combined, final_total=combined["total_amount"], available_points=available,
        user_tier=tier.value, is_free_shipping=bool(quotes) and combined["shipping_fee"] == 0,
    )


@router.post("", status_code=status.HTTP_201_CREATED, include_in_schema=False)
@router.post("/", status_code=status.HTTP_201_CREATED, summary="Tạo đơn hàng theo nhà vườn")
@database.transactional
async def create_order(data: OrderCreate, actor: Principal = Depends(require("order.buy"))):
    ids = data.shipping_quote_ids
    if ids and len(set(ids)) == len(ids) and all(len(id_) <= 64 for id_ in ids):
        saved = await database.fetch_all(shipping_quotes, shipping_quotes.c.id.in_(ids),
                                         shipping_quotes.c.buyer_id == actor.id)
        consumed = [row["order_id"] for row in saved if row["order_id"]]
        if consumed:
            existing = await database.fetch_all(
                orders, orders.c.id.in_(consumed), orders.c.customer_id == actor.id,
                order_by=(orders.c.seller_id,),
            )
            if len(existing) == len(ids) and len({row["checkout_id"] for row in existing}) == 1:
                only_checkout = await database.count(orders, orders.c.checkout_id == existing[0]["checkout_id"])
                if only_checkout == len(existing):
                    return checkout_response(existing)
            raise HTTPException(409, "Một báo giá đã được sử dụng. Hãy lấy báo giá mới")

    now = datetime.now(timezone.utc)
    await canonical_address(data.shipping_address)
    processed_items, _ = await order_items(data.items)
    groups = group_items(processed_items)
    quotes = await selected_quotes(ids, actor.id, groups, data.shipping_address, data.payment_method.value)
    totals, balance, _ = await checkout_totals(data, actor.id, groups, quotes)
    rate = await commission_rate()
    checkout_id = f"chk_{generate_id()}"
    created = []
    for seller_id, items in groups.items():
        quote = quotes[seller_id]
        shipping_addr = quote["route"]["context"]["destination"]
        price = dict(totals[seller_id])
        price.pop("points_to_earn")
        order_id = f"ord_{generate_id()}"
        order = {
            **price, "id": order_id, "checkout_id": checkout_id, "customer_id": actor.id,
            "customer_name": shipping_addr["recipient_name"], "phone": shipping_addr["phone"],
            "seller_id": seller_id, "items": items, "shipping_address": shipping_addr,
            "platform_fee": round((price["subtotal"] - price["discount_amount"]) * rate / 100, 2),
            "payment_method": data.payment_method.value, "payment_status": "pending", "order_status": "pending",
            "note": data.note or "", "points_awarded": False, "created_at": now, "updated_at": now,
        }
        for item in items:
            quantity = item["quantity"]
            if allocations := item.get("batch_allocations"):
                lots_before = (await published_stock([item["product_id"]])).get(item["product_id"], [])
                stock_before = int(sum(lot["remaining_kg"] for lot in lots_before))
                await reserve_batches(allocations)
                await database.update(products, {"sold_count": products.c.sold_count + quantity},
                                      products.c.id == item["product_id"])
                lots_after = (await published_stock([item["product_id"]])).get(item["product_id"], [])
                stock_after = int(sum(lot["remaining_kg"] for lot in lots_after))
                await record_inventory_movement(
                    product_id=item["product_id"], seller_id=seller_id, actor_id=actor.id,
                    movement_type="order_deduct", status="applied", delta=-int(quantity),
                    stock_before=stock_before, stock_after=stock_after, ref_id=order_id,
                    note=f"Trừ kho theo đơn hàng #{order_id}", created_at=now,
                )
                continue
            prod_before = await database.fetch_one(products, products.c.id == item["product_id"])
            stock_before = int(prod_before["stock_quantity"]) if prod_before else 0
            if not await database.update(
                products,
                {"stock_quantity": products.c.stock_quantity - quantity, "sold_count": products.c.sold_count + quantity},
                products.c.id == item["product_id"], products.c.stock_quantity >= quantity,
            ):
                raise HTTPException(409, f"{item['product_name']} không đủ tồn kho")
            await record_inventory_movement(
                product_id=item["product_id"], seller_id=seller_id, actor_id=actor.id,
                movement_type="order_deduct", status="applied", delta=-int(quantity),
                stock_before=stock_before, stock_after=stock_before - int(quantity), ref_id=order_id,
                note=f"Trừ kho theo đơn hàng #{order_id}", created_at=now,
            )
        if price["points_used"]:
            balance -= price["points_used"]
            await record_loyalty_transaction({
                "id": f"txn_{generate_id()}", "user_id": actor.id, "source": PointSource.redeem.value,
                "points": -price["points_used"], "ref_id": order_id,
                "note": f"Đổi điểm đơn hàng #{order_id}", "balance_after": balance, "created_at": now,
            }, {"total_points": balance})
        await database.insert(orders, order)
        await database.update(shipping_quotes, {"order_id": order_id}, shipping_quotes.c.id == quote["id"])
        await database.insert(payments, {
            "id": f"pay_{generate_id()}", "order_id": order_id, "amount": price["total_amount"],
            "method": order["payment_method"], "status": "pending", "created_at": now,
        })
        if await database.fetch_one(users, users.c.id == seller_id):
            await notify(seller_id, f"Đơn hàng mới #{order_id}", "/seller/orders")
        created.append(order)
    return checkout_response(created)


def checkout_response(created):
    return {**_to_resp(created[0]), "orders": [_to_resp(order) for order in created],
            "order_count": len(created), "checkout_total": sum(order["total_amount"] for order in created)}


# ==============================================================================
# 3. GET ORDERS (Danh sách đơn hàng cho Buyer, Seller và Admin)
# ==============================================================================
@router.get("", include_in_schema=False)
@router.get("/", summary="Danh sách đơn hàng")
async def get_orders(
    customer_id: Optional[str] = None,
    seller_id: Optional[str] = None,
    status: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    actor: Principal = Depends(ORDER_READ),
):
    conditions = list(order_scope(actor))
    if customer_id:
        conditions.append(orders.c.customer_id == customer_id)
    if seller_id:
        conditions.append(orders.c.seller_id == seller_id)
    if status and status.lower() != "all":
        conditions.append(orders.c.order_status == status.lower())
    rows = await database.fetch_all(
        orders, *conditions, order_by=(orders.c.created_at.desc(), orders.c.id),
        offset=(page - 1) * per_page, limit=per_page,
    )
    total = await database.count(orders, *conditions)
    items = await enrich_orders_with_shipments(rows)

    return {"items": items, "total": total, "page": page, "per_page": per_page}


# ==============================================================================
# 4. GET SINGLE ORDER
# ==============================================================================
@router.get("/{order_id}", summary="Chi tiết đơn hàng")
async def get_order(order_id: str, actor: Principal = Depends(ORDER_READ)):
    order = await database.fetch_one(orders, orders.c.id == order_id, *order_scope(actor))
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")
    return await with_shipment(order)


# ==============================================================================
# 5. UPDATE STATUS & CANCEL ORDER
# ==============================================================================
@router.post("/{order_id}/confirm", summary="Xác nhận đơn hàng")
@database.transactional
async def confirm_order(
    order_id: str,
    actor: Principal = Depends(require("order.fulfill", "order.admin")),
):
    order = await get_order(order_id, actor)
    if not actor.has("order.admin") and order["seller_id"] != actor.id:
        raise HTTPException(404, "Không tìm thấy đơn hàng của gian hàng")
    if order["order_status"] != "pending":
        raise HTTPException(409, "Chỉ có thể xác nhận đơn hàng đang chờ xác nhận")
    if order["payment_method"] != "cod" and order["payment_status"] != "paid":
        raise HTTPException(409, "Cần xác nhận thanh toán trước khi xác nhận đơn")
    return await transition_order(order, OrderStatus.confirmed, actor)


@router.patch("/{order_id}/status", summary="Cập nhật trạng thái đơn hàng")
@database.transactional
async def update_order_status(
    order_id: str,
    new_status: OrderStatus,
    reason: Optional[str] = Query(default=None, max_length=500),
    actor: Principal = Depends(require("order.fulfill", "order.admin")),
):
    order = await get_order(order_id, actor)
    if not actor.has("order.admin") and order["seller_id"] != actor.id:
        raise HTTPException(404, "Không tìm thấy đơn hàng của gian hàng")
    if order.get("checkout_id"):
        if new_status == OrderStatus.cancelled:
            if order["order_status"] not in {"pending", "confirmed", "picking"}:
                raise HTTPException(409, "Đơn hàng đã giao cho vận chuyển hoặc hoàn tất, không thể hủy trực tiếp")
            if await cancel_for_order(order, actor, reason=reason):
                return await get_order(order_id, actor)
            return await transition_order(order, OrderStatus.cancelled, actor, cancel_reason=reason)
        if new_status in {OrderStatus.picking, OrderStatus.shipping, OrderStatus.delivered}:
            raise HTTPException(409, "Trạng thái này do vận đơn cập nhật")
        if new_status == OrderStatus.confirmed and order["payment_method"] != "cod" and order["payment_status"] != "paid":
            raise HTTPException(409, "Cần xác nhận thanh toán trước khi xác nhận đơn")
    return await transition_order(
        order, new_status, actor,
        cancel_reason=reason if new_status == OrderStatus.cancelled else None,
    )


async def transition_order(
    current_order: dict,
    new_status: OrderStatus,
    actor: Principal,
    *,
    approved_return=False,
    cancel_reason: str | None = None,
):
    order_id = current_order["id"]
    now = datetime.now(timezone.utc)
    prev_status = current_order["order_status"]
    status_str = new_status.value
    if prev_status == status_str:
        return current_order
    if not approved_return and status_str not in TRANSITIONS.get(prev_status, set()):
        raise HTTPException(409, "Không thể chuyển sang trạng thái này")

    update_fields = {
        "order_status": status_str,
        "updated_at": now,
    }
    if status_str == "cancelled" and cancel_reason and cancel_reason.strip():
        update_fields["cancel_reason"] = cancel_reason.strip()[:500]

    # 2. Xử lý khi ĐƠN HOÀN THÀNH (delivered): Cộng điểm tích lũy & cập nhật doanh số chi tiêu
    if status_str == "delivered" and not current_order.get("points_awarded"):
        if current_order["payment_method"] != "cod" and current_order["payment_status"] != "paid":
            raise HTTPException(409, "Cần xác nhận thanh toán trước khi hoàn tất đơn")
        customer_id = current_order.get("customer_id") or "user_cust_001"
        total_amount = float(current_order.get("total_amount", 0.0))
        
        loyalty_doc = await _get_user_loyalty(customer_id)
        current_spent = float(loyalty_doc.get("total_spent", 0.0))
        current_points = int(loyalty_doc.get("total_points", 0))
        
        tier_str = loyalty_doc.get("tier", "bronze")
        try:
            tier_enum = TierLevel(tier_str)
        except Exception:
            tier_enum = TierLevel.bronze
        bonus_multiplier = float(TIER_PERKS.get(tier_enum, {}).get("bonus_points", 1.0))
        
        points_earned = int((total_amount / EARN_RATE) * bonus_multiplier)
        new_points_balance = current_points + points_earned
        new_total_spent = current_spent + total_amount
        new_tier = compute_tier(new_total_spent).value

        earn_txn = {
            "id": f"txn_{generate_id()}",
            "user_id": customer_id,
            "source": PointSource.purchase.value,
            "points": points_earned,
            "ref_id": order_id,
            "note": f"Tích lũy từ đơn #{order_id[:8]} – {int(total_amount):,}đ × {bonus_multiplier}x",
            "balance_after": new_points_balance,
            "expires_at": None,
            "created_at": now,
        }

        await record_loyalty_transaction(earn_txn, {
            "total_points": new_points_balance, "total_spent": new_total_spent, "tier": new_tier,
        })

        update_fields["points_awarded"] = True
        update_fields["payment_status"] = "paid"
        if current_order["payment_method"] == "cod":
            await database.update(payments, {"status": "paid"}, payments.c.order_id == order_id)

    # 3. Xử lý khi ĐƠN BỊ HỦY (cancelled): Hoàn trả số lượng tồn kho & Hoàn trả điểm đã đổi
    elif status_str == "cancelled" and prev_status != "cancelled":
        # Hoàn tồn kho
        for item in current_order.get("items", []):
            pid = item.get("product_id")
            qty = item.get("quantity", 0)
            seller_ref = item.get("seller_id") or current_order.get("seller_id") or ""
            if allocations := item.get("batch_allocations"):
                lots_before = (await published_stock([pid])).get(pid, [])
                stock_before = int(sum(lot["remaining_kg"] for lot in lots_before))
                await restore_batches(allocations)
                await database.update(products, {"sold_count": products.c.sold_count - qty}, products.c.id == pid)
                lots_after = (await published_stock([pid])).get(pid, [])
                stock_after = int(sum(lot["remaining_kg"] for lot in lots_after))
                await record_inventory_movement(
                    product_id=pid, seller_id=seller_ref, actor_id=actor.id,
                    movement_type="order_restore", status="applied", delta=int(qty),
                    stock_before=stock_before, stock_after=stock_after, ref_id=order_id,
                    note=f"Hoàn kho từ đơn hủy #{order_id}", created_at=now,
                )
                continue
            prod_before = await database.fetch_one(products, products.c.id == pid)
            if prod_before:
                stock_before = int(prod_before["stock_quantity"])
                await database.update(
                    products,
                    {"stock_quantity": products.c.stock_quantity + qty, "sold_count": products.c.sold_count - qty},
                    products.c.id == pid,
                )
                await record_inventory_movement(
                    product_id=pid, seller_id=seller_ref, actor_id=actor.id,
                    movement_type="order_restore", status="applied", delta=int(qty),
                    stock_before=stock_before, stock_after=stock_before + int(qty), ref_id=order_id,
                    note=f"Hoàn kho từ đơn hủy #{order_id}", created_at=now,
                )

        # Hoàn điểm nếu có sử dụng
        points_used = current_order.get("points_used", 0)
        if points_used > 0:
            customer_id = current_order.get("customer_id") or "user_cust_001"
            loyalty_doc = await _get_user_loyalty(customer_id)
            refund_balance = int(loyalty_doc.get("total_points", 0)) + points_used
            refund_txn = {
                "id": f"txn_{generate_id()}",
                "user_id": customer_id,
                "source": PointSource.bonus.value,
                "points": points_used,
                "ref_id": order_id,
                "note": f"Hoàn điểm từ đơn hủy #{order_id[:8]}",
                "balance_after": refund_balance,
                "created_at": now,
            }
            await record_loyalty_transaction(refund_txn, {"total_points": refund_balance})

    await database.update(orders, update_fields, orders.c.id == order_id)
    if actor != SYSTEM:
        await audit(actor, f"order.{status_str}", "order", order_id)
    await notify(current_order["customer_id"], f"Đơn #{order_id}: {STATUS_LABEL[status_str]}", "/account")
    return await get_order(order_id, actor)


@router.post("/{order_id}/cancel", summary="Khách hàng hủy đơn hàng")
@database.transactional
async def cancel_order(
    order_id: str,
    reason: Optional[str] = Query(default=None, max_length=500),
    actor: Principal = Depends(require("order.buy")),
):
    order = await get_order(order_id, actor)
    if order["customer_id"] != actor.id:
        raise HTTPException(404, "Không tìm thấy đơn hàng")
    if order.get("checkout_id"):
        if await cancel_for_order(order, actor, reason=reason or "Khách hàng hủy đơn"):
            return await get_order(order_id, actor)
        if order["order_status"] in {"pending", "confirmed"}:
            return await transition_order(
                order, OrderStatus.cancelled, actor, cancel_reason=reason or "Khách hàng hủy đơn",
            )
        raise HTTPException(409, "Đơn hàng đã qua giai đoạn có thể hủy")
    if order["order_status"] == "pending":
        return await transition_order(
            order, OrderStatus.cancelled, actor, cancel_reason=reason or "Khách hàng hủy đơn",
        )
    if order["order_status"] in {"confirmed", "picking"}:
        await submit_request(order_id, "cancel", reason or "Khách hàng yêu cầu hủy đơn")
        return {**order, "request_status": "pending"}
    raise HTTPException(409, "Đơn hàng đã qua giai đoạn có thể hủy")


class ReturnRequest(BaseModel):
    reason: str = Field(min_length=5, max_length=2000)


async def submit_request(order_id: str, kind: str, reason: str):
    if await database.fetch_one(order_requests, order_requests.c.order_id == order_id,
                                order_requests.c.kind == kind):
        raise HTTPException(409, "Đơn hàng đã có yêu cầu này")
    await database.insert(order_requests, {
        "order_id": order_id, "kind": kind, "reason": reason,
        "status": "pending", "created_at": datetime.now(timezone.utc),
    })


@router.post("/{order_id}/returns", status_code=201)
@database.transactional
async def request_return(order_id: str, data: ReturnRequest, actor: Principal = Depends(require("order.buy"))):
    order = await get_order(order_id, actor)
    if order["customer_id"] != actor.id:
        raise HTTPException(404, "Không tìm thấy đơn hàng")
    if order["order_status"] != "delivered":
        raise HTTPException(409, "Chỉ yêu cầu đổi trả sau khi giao hàng")
    await submit_request(order_id, "return", data.reason)
    return {"status": "pending"}


@router.get("/{order_id}/requests")
async def list_requests(order_id: str, actor: Principal = Depends(ORDER_READ)):
    await get_order(order_id, actor)
    return {"items": await database.fetch_all(order_requests, order_requests.c.order_id == order_id)}


@router.patch("/{order_id}/requests/{kind}")
@database.transactional
async def decide_request(order_id: str, kind: str, approve: bool,
                         actor: Principal = Depends(require("order.fulfill", "order.admin"))):
    order = await get_order(order_id, actor)
    if not actor.has("order.admin") and order["seller_id"] != actor.id:
        raise HTTPException(404, "Không tìm thấy đơn hàng của gian hàng")
    scope = (order_requests.c.order_id == order_id, order_requests.c.kind == kind,
             order_requests.c.status == "pending")
    if not await database.fetch_one(order_requests, *scope):
        raise HTTPException(404, "Không tìm thấy yêu cầu chờ xử lý")
    if approve:
        if kind == "return":
            if order["order_status"] != "delivered":
                raise HTTPException(409, "Chỉ xử lý đổi trả khi đã giao hàng")
            await transition_order(order, OrderStatus.returned, actor, approved_return=True)
        elif not await cancel_for_order(order, actor):
            await transition_order(order, OrderStatus.cancelled, actor)
    state = "approved" if approve else "rejected"
    await database.update(order_requests, {"status": state, "resolved_at": datetime.now(timezone.utc),
                                          "resolved_by": actor.id}, *scope)
    await audit(actor, f"order.{kind}.{state}", "order", order_id)
    await notify(order["customer_id"], f"Yêu cầu đơn #{order_id}: {'đã chấp thuận' if approve else 'đã từ chối'}", "/account")
    return {"status": state}
