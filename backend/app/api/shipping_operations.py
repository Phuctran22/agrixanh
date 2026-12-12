"""Shipping configuration, fleet dispatch and settlement."""

from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, true

from app.api.shipping import ADMIN, FULFILL, get_shipment, hydrate_shipments, summary
from app.core import database
from app.core.access import Principal, audit, get_roles, notify, require
from app.core.carriers import carrier, locations
from app.core.config import settings
from app.core.fulfillment import TERMINAL, auto_assign_courier, save_event, shipment_for_order
from app.core.routing import VN_TIME, canonical_address, remaining_hours, utcnow
from app.core.shipping_directory import OUTSIDE_REGION_MESSAGE, is_supported_province, list_wards
from app.core.shipping_tables import (
    cod_remittance_items, cod_remittances, courier_cash_handovers, courier_tasks, couriers, delivery_issues,
    delivery_zones, fleet_hubs, product_shipping_profiles, shipments, shipping_pickup_points, shipping_policies,
)
from app.core.tables import orders, products, user_roles, users
from app.models.shipping import (
    CourierInput, EntityId, HubInput, IssueResolution, Money, PickupPoint, ShippingPolicy, ShippingProfile,
    ShipmentUpdate,
)
from app.utils.helpers import generate_id

router = APIRouter(tags=["Shipping operations"])
COURIER = require("courier.work")


async def upsert(table, column, key, values):
    if not await database.update(table, values, column == key):
        await database.insert(table, {column.name: key, **values})
    return {column.name: key, **values}


@router.get("/shipping/products/{product_id}/profile")
async def get_profile(product_id: str, actor: Principal = Depends(FULFILL)):
    await product_for_fulfillment(product_id, actor)
    return await database.fetch_one(product_shipping_profiles, product_shipping_profiles.c.product_id == product_id)


async def product_for_fulfillment(product_id, actor):
    product = await database.fetch_one(products, products.c.id == product_id)
    if not product or (not actor.has("order.admin") and product["seller_id"] != actor.id):
        raise HTTPException(404, "Không tìm thấy sản phẩm của gian hàng")


@router.put("/shipping/products/{product_id}/profile")
@database.transactional
async def save_profile(product_id: str, data: ShippingProfile, actor: Principal = Depends(FULFILL)):
    await product_for_fulfillment(product_id, actor)
    return await upsert(product_shipping_profiles, product_shipping_profiles.c.product_id, product_id, data.model_dump())


@router.get("/shipping/pickup")
async def get_pickup(actor: Principal = Depends(FULFILL)):
    return await database.fetch_one(shipping_pickup_points, shipping_pickup_points.c.seller_id == actor.id)


@router.put("/shipping/pickup")
async def save_pickup(data: PickupPoint, actor: Principal = Depends(require("order.fulfill"))):
    address = await canonical_address(data.address)
    async with database.transaction():
        existing = await get_pickup(actor)
        if data.hub_id != (existing["hub_id"] if existing else None):
            raise HTTPException(403, "Quản trị viên cấu hình liên kết giữa nhà vườn và hub")
        values = {**data.model_dump(), "address": address}
        return await upsert(shipping_pickup_points, shipping_pickup_points.c.seller_id, actor.id, values)


@router.put("/admin/shipping/pickup/{seller_id}")
async def admin_pickup(seller_id: str, data: PickupPoint, actor: Principal = Depends(ADMIN)):
    address = await canonical_address(data.address)
    async with database.transaction():
        if "SELLER" not in await get_roles(seller_id):
            raise HTTPException(404, "Không tìm thấy tài khoản nhà vườn")
        if data.hub_id and not await database.fetch_one(fleet_hubs, fleet_hubs.c.id == data.hub_id):
            raise HTTPException(404, "Không tìm thấy hub")
        await audit(actor, "shipping.pickup.configure", "seller", seller_id)
        return await upsert(shipping_pickup_points, shipping_pickup_points.c.seller_id, seller_id,
                            {**data.model_dump(), "address": address})


@router.put("/shipping/policy")
@database.transactional
async def save_policy(data: ShippingPolicy, actor: Principal = Depends(FULFILL)):
    key = "platform" if actor.has("order.admin") else actor.id
    return await upsert(shipping_policies, shipping_policies.c.id, key, data.model_dump())


@router.get("/admin/hubs")
async def admin_hubs(actor: Principal = Depends(ADMIN)):
    hubs = await database.fetch_all(fleet_hubs, order_by=(fleet_hubs.c.name,))
    zones = await database.fetch_all(delivery_zones)
    return {"items": [{**hub, "ward_codes": [z["ward_code"] for z in zones if z["hub_id"] == hub["id"]]}
                      for hub in hubs]}


@router.put("/admin/hubs/{hub_id}/zones")
async def configure_hub(hub_id: EntityId, data: HubInput, actor: Principal = Depends(ADMIN)):
    if not is_supported_province(data.province_code):
        raise HTTPException(422, OUTSIDE_REGION_MESSAGE)
    wards = list_wards(data.province_code)
    if not data.ward_codes <= {row["code"] for row in wards}:
        raise HTTPException(422, "Có xã/phường không thuộc tỉnh/thành của hub")
    async with database.transaction():
        row = await upsert(fleet_hubs, fleet_hubs.c.id, hub_id, data.model_dump(exclude={"ward_codes"}))
        await database.delete(delivery_zones, delivery_zones.c.hub_id == hub_id)
        zone_rows = [{"hub_id": hub_id, "ward_code": code} for code in sorted(data.ward_codes)]
        for start in range(0, len(zone_rows), 500):
            await database.execute(delivery_zones.insert().values(zone_rows[start:start + 500]))
        await audit(actor, "shipping.hub.configure", "hub", hub_id)
        return {**row, "ward_codes": sorted(data.ward_codes)}


@router.get("/admin/couriers")
async def list_couriers(hub_id: str | None = Query(None, max_length=64), actor: Principal = Depends(ADMIN)):
    statement = select(
        couriers.c.user_id,
        couriers.c.hub_id,
        couriers.c.vehicle_type,
        couriers.c.status,
        users.c.full_name,
        users.c.email,
        users.c.phone,
        users.c.is_active,
    ).select_from(couriers.join(users, couriers.c.user_id == users.c.id))
    if hub_id:
        statement = statement.where(couriers.c.hub_id == hub_id)
    statement = statement.order_by(users.c.full_name).limit(200)
    items = [dict(row) for row in (await database.execute(statement)).mappings()]

    assigned_ids = {
        row["user_id"]
        for row in await database.fetch_all(couriers)
    }
    shipper_stmt = select(
        users.c.id.label("user_id"),
        users.c.full_name,
        users.c.email,
        users.c.phone,
        users.c.is_active,
    ).select_from(
        user_roles.join(users, user_roles.c.user_id == users.c.id),
    ).where(user_roles.c.role_code == "SHIPPER").order_by(users.c.full_name).limit(200)
    shipper_accounts = [
        {**dict(row), "has_courier_profile": row["user_id"] in assigned_ids}
        for row in (await database.execute(shipper_stmt)).mappings()
    ]
    return {"items": items, "shipper_accounts": shipper_accounts}


@router.put("/admin/couriers/{courier_id}")
@database.transactional
async def configure_courier(courier_id: str, data: CourierInput, actor: Principal = Depends(ADMIN)):
    if "SHIPPER" not in await get_roles(courier_id):
        raise HTTPException(422, "Tài khoản cần có vai trò SHIPPER")
    if not await database.fetch_one(fleet_hubs, fleet_hubs.c.id == data.hub_id):
        raise HTTPException(404, "Không tìm thấy hub")
    existing = await database.fetch_one(couriers, couriers.c.user_id == courier_id)
    if existing and existing["hub_id"] != data.hub_id and await database.count(
        courier_tasks, courier_tasks.c.courier_id == courier_id, courier_tasks.c.status == "active",
    ):
        raise HTTPException(409, "Cần hoàn tất hoặc chuyển giao nhiệm vụ trước khi đổi hub")
    return await upsert(couriers, couriers.c.user_id, courier_id, data.model_dump())


class Assignment(BaseModel):
    courier_id: EntityId


def is_inter_province(shipment: dict) -> bool:
    src = shipment.get("source_hub_id")
    dst = shipment.get("hub_id")
    return bool(src and dst and src != dst)


def allowed_next_statuses(shipment: dict, task_type: str) -> set[str]:
    status = shipment["status"]
    inter = is_inter_province(shipment)
    if status == "pending_pickup":
        return {"picked_up"} if inter else {"picked_up", "at_hub"}
    if status == "picked_up":
        return {"in_transit"} if inter else {"at_hub"}
    if status == "at_hub":
        return set() if task_type == "pickup" else {"out_for_delivery"}
    if status == "assigned":
        return {"out_for_delivery"}
    if status == "in_transit":
        return set() if inter and task_type == "pickup" else {"out_for_delivery", "lost_or_damaged"}
    if status == "out_for_delivery":
        return {"delivered", "delivery_failed", "lost_or_damaged"}
    if status == "delivery_failed":
        return {"returning"}
    if status == "returning":
        return {"returned", "lost_or_damaged"}
    return set()


@router.post("/admin/shipments/{shipment_id}/assign")
@database.transactional
async def assign_shipment(shipment_id: str, data: Assignment, actor: Principal = Depends(ADMIN)):
    shipment, _ = await get_shipment(shipment_id, actor)
    if shipment["fulfillment_type"] != "own_fleet" or shipment["status"] not in {
        "pending_pickup", "picked_up", "at_hub", "assigned", "delivery_failed", "returning",
    }:
        raise HTTPException(409, "Vận đơn hiện không thể gán shipper")
    if shipment["status"] in {"pending_pickup", "picked_up"}:
        required_hub_id = shipment.get("source_hub_id") or shipment["hub_id"]
        task_type = "pickup"
    else:
        required_hub_id = shipment["hub_id"]
        task_type = "return" if shipment["status"] == "returning" else "delivery"
    courier = await database.fetch_one(
        couriers,
        couriers.c.user_id == data.courier_id,
        couriers.c.hub_id == required_hub_id,
        couriers.c.status == "on_shift",
    )
    user = await database.fetch_one(users, users.c.id == data.courier_id, users.c.is_active == true())
    if not courier or not user or "SHIPPER" not in await get_roles(data.courier_id):
        raise HTTPException(422, "Shipper phải đang trong ca làm tại hub phụ trách chặng hiện tại của vận đơn")
    task = await database.fetch_one(courier_tasks, courier_tasks.c.shipment_id == shipment_id)
    values = {
        "courier_id": data.courier_id,
        "status": "active",
        "assigned_at": utcnow(),
        "type": task_type,
        "completed_at": None,
    }
    if task and task["courier_id"] == data.courier_id and task["status"] == "active" and task["type"] == task_type:
        return task
    if task:
        await database.update(courier_tasks, values, courier_tasks.c.id == task["id"])
    else:
        await database.insert(courier_tasks, {"id": generate_id(), "shipment_id": shipment_id, **values})
    if shipment["status"] == "at_hub":
        await save_event(shipment, "assigned", source="admin_assigned", order_actor=actor)
    await audit(actor, "shipping.assign", "shipment", shipment_id)
    await notify(data.courier_id, "Bạn có nhiệm vụ giao hàng mới", "/courier")
    return await database.fetch_one(courier_tasks, courier_tasks.c.shipment_id == shipment_id)


@router.post("/admin/shipments/{shipment_id}/receive-at-source")
@database.transactional
async def receive_at_source(shipment_id: str, actor: Principal = Depends(ADMIN)):
    shipment, _ = await get_shipment(shipment_id, actor)
    if shipment["fulfillment_type"] != "own_fleet" or shipment["status"] != "pending_pickup":
        raise HTTPException(409, "Vận đơn không ở trạng thái chờ nhận tại Hub nguồn")
    if shipment.get("handover_method", "pickup") != "dropoff":
        raise HTTPException(409, "Vận đơn này hẹn Shipper lấy tận nơi, không phải tự mang ra Hub")
    if is_inter_province(shipment):
        await save_event(
            shipment, "in_transit", source="hub_source_received",
            note="Đã tiếp nhận kiện hàng tại Hub nguồn, chờ xe trung chuyển", order_actor=actor,
        )
    else:
        await save_event(
            shipment, "at_hub", source="hub_source_received",
            note="Đã tiếp nhận kiện hàng tại Hub", order_actor=actor,
        )
        current = await shipment_for_order(shipment["order_id"])
        assigned_task = await auto_assign_courier(current, current["hub_id"], "delivery")
        if assigned_task:
            await save_event(
                current, "assigned", source="auto_assigned",
                note="Đã tự động phân công Shipper giao hàng", order_actor=actor,
            )
    await audit(actor, "shipping.receive_at_source", "shipment", shipment_id)
    return (await hydrate_shipments([await shipment_for_order(shipment["order_id"])], include_order=True))[0]


@router.post("/admin/shipments/{shipment_id}/arrive-dest-hub")
@database.transactional
async def arrive_dest_hub(shipment_id: str, actor: Principal = Depends(ADMIN)):
    shipment, _ = await get_shipment(shipment_id, actor)
    if shipment["fulfillment_type"] != "own_fleet" or shipment["status"] != "in_transit":
        raise HTTPException(409, "Chỉ xác nhận tới Hub đích cho vận đơn đang trung chuyển")
    await save_event(
        shipment, "at_hub", source="dest_hub_arrived",
        note="Kiện hàng đã tới Hub đích", order_actor=actor,
    )
    current = await shipment_for_order(shipment["order_id"])
    assigned_task = await auto_assign_courier(current, current["hub_id"], "delivery")
    if assigned_task:
        await save_event(
            current, "assigned", source="auto_assigned",
            note="Đã tự động phân công Shipper Hub đích giao hàng", order_actor=actor,
        )
    await audit(actor, "shipping.arrive_dest_hub", "shipment", shipment_id)
    return (await hydrate_shipments([await shipment_for_order(shipment["order_id"])], include_order=True))[0]


FLEET_NEXT = {
    "pending_pickup": {"picked_up", "at_hub"}, "picked_up": {"at_hub", "in_transit"}, "at_hub": {"in_transit", "out_for_delivery"},
    "assigned": {"in_transit", "out_for_delivery"}, "in_transit": {"out_for_delivery", "lost_or_damaged"},
    "out_for_delivery": {"delivered", "delivery_failed", "lost_or_damaged"},
    "delivery_failed": {"returning"}, "returning": {"returned", "lost_or_damaged"},
}


@router.get("/courier/tasks")
async def own_tasks(actor: Principal = Depends(COURIER)):
    courier = await database.fetch_one(couriers, couriers.c.user_id == actor.id, couriers.c.status == "on_shift")
    if not courier:
        return {"items": []}
    tasks = await database.fetch_all(courier_tasks, courier_tasks.c.courier_id == actor.id,
                                     courier_tasks.c.status == "active", order_by=(courier_tasks.c.assigned_at,))
    result = []
    for task in tasks:
        shipment = await database.fetch_one(shipments, shipments.c.id == task["shipment_id"])
        context = shipment["route"]["context"]
        result.append({
            **task,
            "shipment_status": shipment["status"],
            "tracking_code": shipment["tracking_code"],
            "cod_amount": shipment["cod_amount"],
            "packaging_type": shipment["packaging_type"],
            "source_hub_id": shipment.get("source_hub_id"),
            "hub_id": shipment["hub_id"],
            "handover_method": shipment.get("handover_method") or "pickup",
            "pickup_slot": shipment.get("pickup_slot"),
            "is_inter_province": is_inter_province(shipment),
            "destination": context["destination"],
            "origin": context["origin"] if task["type"] in {"pickup", "return"} else None,
            "inbound_method": context["inbound_method"],
            "next_statuses": sorted(allowed_next_statuses(shipment, task["type"])),
        })
    return {"items": result}


@router.post("/courier/tasks/{task_id}/status")
@database.transactional
async def update_task(task_id: str, data: ShipmentUpdate, actor: Principal = Depends(COURIER)):
    task = await database.fetch_one(courier_tasks, courier_tasks.c.id == task_id,
                                    courier_tasks.c.courier_id == actor.id)
    courier = await database.fetch_one(couriers, couriers.c.user_id == actor.id, couriers.c.status == "on_shift")
    if not task or not courier:
        raise HTTPException(404, "Không tìm thấy nhiệm vụ trong ca")
    shipment = await database.fetch_one(shipments, shipments.c.id == task["shipment_id"])
    if data.tracking_code.strip() != shipment["tracking_code"]:
        raise HTTPException(422, "Mã đã quét không khớp nhiệm vụ")
    if data.status == shipment["status"]:
        return {"status": data.status}
    if task["status"] != "active" or data.status not in allowed_next_statuses(shipment, task["type"]):
        raise HTTPException(409, "Không thể chuyển sang trạng thái này")
    if data.status in {"at_hub", "delivered", "delivery_failed", "lost_or_damaged"} and not data.evidence_urls:
        raise HTTPException(422, "Cần liên kết ảnh hoặc video xác nhận")
    inter = is_inter_province(shipment)
    await save_event(shipment, data.status, source="fleet", note=data.note,
                     evidence=[str(url) for url in data.evidence_urls])
    if inter and task["type"] == "pickup" and data.status == "in_transit":
        await database.update(
            courier_tasks,
            {"status": "completed", "completed_at": utcnow()},
            courier_tasks.c.id == task_id,
        )
    elif not inter and data.status == "at_hub":
        await database.update(courier_tasks, {"type": "delivery"}, courier_tasks.c.id == task_id)
        current = await shipment_for_order(shipment["order_id"])
        await save_event(current, "assigned", source="assignment_confirmed")
    elif data.status == "returning":
        await database.update(courier_tasks, {"type": "return"}, courier_tasks.c.id == task_id)
    await audit(actor, f"shipping.{data.status}", "shipment", shipment["id"])
    return {"status": data.status}


@router.post("/admin/shipments/{shipment_id}/retry")
@database.transactional
async def retry_delivery(shipment_id: str, actor: Principal = Depends(ADMIN)):
    shipment, _ = await get_shipment(shipment_id, actor)
    context = shipment["route"]["context"]
    limit = min(settings.SHIPPING_MAX_RETRIES, 1) if "fresh" in context["groups"] else settings.SHIPPING_MAX_RETRIES
    if shipment["status"] != "delivery_failed" or shipment["retry_count"] >= limit:
        raise HTTPException(409, "Vận đơn không còn lượt giao lại hoặc chưa giao thất bại")
    if shipment["route"]["eta_hours"] > remaining_hours(context["expires_at"]):
        raise HTTPException(409, "Giao lại không kịp hạn sử dụng")
    if shipment["carrier_code"]:
        await carrier(shipment["carrier_code"]).retry(shipment["tracking_code"])
    await database.update(shipments, {"retry_count": shipment["retry_count"] + 1}, shipments.c.id == shipment_id)
    await save_event(shipment, "in_transit" if shipment["carrier_code"] else "assigned",
                     source="retry", order_actor=actor)
    await audit(actor, "shipping.retry", "shipment", shipment_id)
    return summary(await shipment_for_order(shipment["order_id"]))


@router.post("/admin/shipments/{shipment_id}/return")
@database.transactional
async def return_shipment(shipment_id: str, actor: Principal = Depends(ADMIN)):
    shipment, _ = await get_shipment(shipment_id, actor)
    if shipment["status"] == "returning":
        return summary(shipment)
    if shipment["status"] != "delivery_failed":
        raise HTTPException(409, "Chỉ yêu cầu hoàn vận đơn đã giao thất bại")
    if shipment["carrier_code"]:
        await carrier(shipment["carrier_code"]).return_to_sender(shipment["tracking_code"])
    await database.update(courier_tasks, {"type": "return"}, courier_tasks.c.shipment_id == shipment_id)
    await save_event(shipment, "returning", source="admin_return", order_actor=actor)
    return summary(await shipment_for_order(shipment["order_id"]))


@router.patch("/admin/delivery-issues/{issue_id}")
@database.transactional
async def resolve_issue(issue_id: str, data: IssueResolution, actor: Principal = Depends(ADMIN)):
    issue = await database.fetch_one(delivery_issues, delivery_issues.c.id == issue_id,
                                    delivery_issues.c.status == "open")
    if not issue:
        raise HTTPException(404, "Không tìm thấy sự cố đang mở")
    shipment, order = await get_shipment(issue["shipment_id"], actor)
    previous = await database.fetch_all(delivery_issues, delivery_issues.c.shipment_id == shipment["id"],
                                         delivery_issues.c.status == "resolved")
    if data.refund_amount and (order["payment_status"] != "paid" or not data.refund_reference.strip()
                               or data.refund_amount + sum(row["refund_amount"] or 0 for row in previous)
                               > order["total_amount"]):
        raise HTTPException(422, "Cần mã tham chiếu hoàn tiền thực tế và số tiền trong hạn mức đã thanh toán")
    await database.update(delivery_issues, {**data.model_dump(), "status": "resolved", "resolved_by": actor.id},
                          delivery_issues.c.id == issue_id)
    await audit(actor, "shipping.issue.resolve", "delivery_issue", issue_id)
    await notify(order["customer_id"], "Sự cố vận chuyển đã được xử lý", f"/tracking/{shipment['id']}")
    return {"status": "resolved"}


class RemittanceLine(BaseModel):
    shipment_id: EntityId
    amount: Money
    fee: Money = 0


class RemittanceInput(BaseModel):
    source: EntityId
    period: str = Field(min_length=1, max_length=80)
    items: list[RemittanceLine] = Field(min_length=1, max_length=100)


@router.post("/admin/cod-remittances/reconcile")
@database.transactional
async def reconcile_cod(data: RemittanceInput, actor: Principal = Depends(ADMIN)):
    conditions = (cod_remittances.c.source == data.source, cod_remittances.c.period == data.period)
    previous = await database.fetch_one(cod_remittances, *conditions)
    ids = {line.shipment_id for line in data.items}
    if len(ids) != len(data.items):
        raise HTTPException(422, "Mỗi vận đơn chỉ được xuất hiện một lần trong kỳ")
    if previous and previous["status"] == "matched":
        if {line.shipment_id: (line.amount, line.fee) for line in data.items} == {
            row["shipment_id"]: (row["amount"], row["fee"]) for row in previous["details"]
        }:
            return previous
        raise HTTPException(409, "Kỳ đối soát đã được duyệt")
    already = await database.count(cod_remittance_items, cod_remittance_items.c.shipment_id.in_(ids))
    if already:
        raise HTTPException(409, "Có vận đơn đã được duyệt ở kỳ đối soát khác")
    deliveries = {row["id"]: row for row in await database.fetch_all(
        shipments, shipments.c.id.in_(ids), shipments.c.status == "delivered", shipments.c.cod_amount > 0,
    )}
    handover_ids = None
    if data.source not in {"ghn", "demo"}:
        handover = await database.fetch_one(courier_cash_handovers, courier_cash_handovers.c.id == data.source,
                                            courier_cash_handovers.c.status == "submitted")
        if not handover or set(handover["shipment_ids"]) != ids:
            raise HTTPException(422, "Phiếu nộp tiền không khớp danh sách vận đơn")
        handover_ids = set(handover["shipment_ids"])
    details = []
    for line in data.items:
        row = deliveries.get(line.shipment_id)
        if not row or (handover_ids is None and row["carrier_code"] != data.source):
            raise HTTPException(422, "Vận đơn không thuộc nguồn đối soát hoặc chưa giao")
        expected_fee = 0 if handover_ids is not None else row["route"]["cost"]
        details.append({**line.model_dump(), "expected_cod": row["cod_amount"], "expected_fee": expected_fee,
                        "matched": line.amount == row["cod_amount"] and line.fee == expected_fee})
    amount = sum(row["amount"] for row in details)
    matches = all(row["matched"] for row in details)
    if handover_ids is not None:
        matches &= amount == handover["handed_over"]
    row = {"id": previous["id"] if previous else generate_id(), "source": data.source, "period": data.period,
           "total_cod": amount, "total_fee": sum(line.fee for line in data.items), "details": details,
           "status": "matched" if matches else "mismatch", "reconciled_by": actor.id, "created_at": utcnow()}
    await upsert(cod_remittances, cod_remittances.c.id, row["id"], {k: v for k, v in row.items() if k != "id"})
    if matches:
        await database.execute(cod_remittance_items.insert().values([
            {"shipment_id": shipment_id, "remittance_id": row["id"]} for shipment_id in ids
        ]))
        if handover_ids is not None:
            await database.update(courier_cash_handovers, {"status": "matched"}, courier_cash_handovers.c.id == data.source)
    await audit(actor, f"shipping.cod.{row['status']}", "cod_remittance", row["id"])
    return row


@router.get("/admin/cod-remittances")
async def list_remittances(actor: Principal = Depends(ADMIN)):
    return {"items": await database.fetch_all(cod_remittances, order_by=(cod_remittances.c.created_at.desc(),), limit=100)}


@router.get("/shipping/cod-remittances")
async def seller_remittances(actor: Principal = Depends(require("order.fulfill"))):
    statement = select(shipments.c.id, shipments.c.order_id, shipments.c.cod_amount, cod_remittance_items.c.remittance_id,
                       cod_remittances.c.period).outerjoin(cod_remittance_items).outerjoin(cod_remittances).where(
        shipments.c.seller_id == actor.id, shipments.c.status == "delivered", shipments.c.cod_amount > 0,
    ).order_by(shipments.c.created_at.desc()).limit(100)
    return {"items": [dict(row) for row in (await database.execute(statement)).mappings()]}


class HandoverInput(BaseModel):
    shift_date: date
    handed_over: Money


@router.post("/courier/cash-handovers")
@database.transactional
async def submit_handover(data: HandoverInput, actor: Principal = Depends(COURIER)):
    courier = await database.fetch_one(couriers, couriers.c.user_id == actor.id)
    if not courier or data.shift_date > utcnow().astimezone(VN_TIME).date():
        raise HTTPException(422, "Ca giao hàng không hợp lệ")
    start = datetime.combine(data.shift_date, time.min, tzinfo=VN_TIME)
    condition = (courier_cash_handovers.c.courier_id == actor.id, courier_cash_handovers.c.hub_id == courier["hub_id"],
                 courier_cash_handovers.c.shift_date == data.shift_date.isoformat())
    existing = await database.fetch_one(courier_cash_handovers, *condition)
    if existing and existing["status"] == "matched":
        raise HTTPException(409, "Ca đã được đối soát")
    delivered = await database.fetch_all(
        shipments, shipments.c.id.in_(select(courier_tasks.c.shipment_id).where(courier_tasks.c.courier_id == actor.id)),
        shipments.c.hub_id == courier["hub_id"], shipments.c.delivered_at >= start,
        shipments.c.delivered_at < start + timedelta(days=1), shipments.c.cod_amount > 0,
        shipments.c.id.not_in(select(cod_remittance_items.c.shipment_id)),
    )
    if not delivered:
        raise HTTPException(422, "Ca không có vận đơn COD cần nộp tiền")
    values = {"courier_id": actor.id, "hub_id": courier["hub_id"], "shift_date": data.shift_date.isoformat(),
              "shipment_ids": [row["id"] for row in delivered], "expected_cod": sum(row["cod_amount"] for row in delivered),
              "handed_over": data.handed_over, "status": "submitted"}
    return await upsert(courier_cash_handovers, courier_cash_handovers.c.id,
                        existing["id"] if existing else generate_id(), values)


@router.get("/admin/courier/cash-handovers")
async def admin_handovers(actor: Principal = Depends(ADMIN)):
    return {"items": await database.fetch_all(courier_cash_handovers,
                                              order_by=(courier_cash_handovers.c.shift_date.desc(),), limit=100)}
