"""AgriXanh - API quản lý kho hàng, sổ kho, kiểm định nhập kho AI và duyệt yêu cầu."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import case, func, select

from app.api.ai_vision import configuration, predict_image, read_image, store_prediction
from app.api.products import management_scope, remove_accents
from app.core import database
from app.core.access import Principal, audit, notify, require
from app.core.batch_stock import VN_TIME, local_today, published_stock, with_batch_stock
from app.core.batch_tables import batches
from app.core.inventory_ledger import record_inventory_movement
from app.core.seller_trust import get_seller_trust_status
from app.core.tables import (
    ai_predictions, inventory_movements, products, seller_profiles, user_roles, users,
)

router = APIRouter(prefix="/inventory", tags=["Inventory"])

GRADE_RANKS = {
    "loại 1": 4,
    "loại 2": 3,
    "hàng chế biến": 2,
    "loại 3": 2,
    "hàng loại bỏ": 1,
}


class StockAdjustInput(BaseModel):
    quantity: int | None = Field(default=None, ge=0)
    mode: Literal["set", "out"] = "set"
    note: str = Field(default="", max_length=500)
    expiry_date: str | None = None


class ThresholdInput(BaseModel):
    min_stock_threshold: int = Field(ge=0, le=10000)


class RestockReviewInput(BaseModel):
    decision: Literal["approve", "reject"]
    review_note: str = Field(default="", max_length=500)


def _grade_rank(label: str | None) -> int | None:
    if not label:
        return None
    normalized = label.strip().lower()
    for prefix, rank in GRADE_RANKS.items():
        if normalized.startswith(prefix):
            return rank
    return None


def _parse_expiry_date(raw: str | None, *, require_future: bool = True) -> datetime | None:
    if raw is None or not raw.strip():
        return None
    text_val = raw.strip()
    parsed: datetime
    try:
        if len(text_val) == 10 and text_val[4] == "-" and text_val[7] == "-":
            parsed_date = date.fromisoformat(text_val)
            parsed = datetime.combine(parsed_date, time(23, 59, 59), VN_TIME)
        else:
            parsed = datetime.fromisoformat(text_val.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=VN_TIME)
    except ValueError as exc:
        raise HTTPException(422, "Định dạng hạn sử dụng không hợp lệ") from exc
    if require_future and parsed <= datetime.now(timezone.utc):
        raise HTTPException(422, "Hạn sử dụng phải lớn hơn thời điểm hiện tại")
    return parsed


def _compute_expiry_status(expiry_date: datetime | None) -> tuple[int | None, str]:
    if expiry_date is None:
        return None, "none"
    exp_vn = (
        expiry_date.astimezone(VN_TIME)
        if expiry_date.tzinfo
        else expiry_date.replace(tzinfo=timezone.utc).astimezone(VN_TIME)
    )
    now_vn = datetime.now(VN_TIME)
    delta_days = (exp_vn.date() - now_vn.date()).days
    if exp_vn <= now_vn or delta_days <= 0:
        return min(0, delta_days), "expired"
    if delta_days <= 7:
        return delta_days, "expiring_soon"
    return delta_days, "normal"


def _batch_visible_status(row: dict) -> str:
    if row["revoked_at"]:
        return "revoked"
    if row["expires_on"] < local_today():
        return "expired"
    return row["status"]


def _inventory_item(
    product: dict,
    *,
    farm_name: str | None = None,
    lots: list[dict] | None = None,
    pending_restock_count: int = 0,
    last_updated: datetime | None = None,
) -> dict:
    current_stock = product.get("stock_kg", product["stock_quantity"])
    threshold = int(product["min_stock_threshold"]) if product.get("min_stock_threshold") is not None else 10
    days_to_expiry, expiry_health = _compute_expiry_status(product.get("expiry_date"))

    if current_stock <= 0:
        stock_health = "out"
    elif current_stock <= threshold:
        stock_health = "low"
    else:
        stock_health = "healthy"

    lot_list = lots or []
    return {
        "product_id": product["id"],
        "product_name": product["name"],
        "unit": product.get("unit") or "kg",
        "category": product.get("category") or "",
        "status": product.get("status") or "published",
        "seller_id": product.get("seller_id"),
        "farm_name": farm_name or product.get("farm_name") or product.get("farm") or "Nông trại",
        "image_url": product.get("image_url") or "",
        "price": float(product.get("price") or 0),
        "sold_count": int(product.get("sold_count") or 0),
        "current_stock": current_stock,
        "min_stock_threshold": threshold,
        "batch_managed": bool(product.get("batch_managed", False)),
        "lot_count": len(lot_list),
        "nearest_lot_code": lot_list[0]["lot_code"] if lot_list else None,
        "expiry_date": product.get("expiry_date"),
        "days_to_expiry": days_to_expiry,
        "stock_health": stock_health,
        "expiry_health": expiry_health,
        "pending_restock_count": int(pending_restock_count),
        "last_updated": last_updated or product.get("created_at") or datetime.now(timezone.utc),
    }


async def _build_inventory_items(rows: list[dict]) -> list[dict]:
    if not rows:
        return []
    enriched_rows = await with_batch_stock(rows)
    product_ids = [row["id"] for row in enriched_rows]
    seller_ids = list({row["seller_id"] for row in enriched_rows if row.get("seller_id")})

    lot_map = await published_stock(product_ids)

    farm_map: dict[str, str] = {}
    for start in range(0, len(seller_ids), 1000):
        chunk = seller_ids[start:start + 1000]
        profiles = await database.fetch_all(seller_profiles, seller_profiles.c.user_id.in_(chunk))
        for profile in profiles:
            farm_map[profile["user_id"]] = profile["farm_name"]

    pending_map: dict[str, int] = {}
    latest_map: dict[str, datetime] = {}
    for start in range(0, len(product_ids), 1000):
        chunk = product_ids[start:start + 1000]
        stmt = (
            select(
                inventory_movements.c.product_id,
                func.sum(
                    case(
                        (
                            (inventory_movements.c.movement_type == "manual_in")
                            & (inventory_movements.c.status == "pending_review"),
                            1,
                        ),
                        else_=0,
                    )
                ).label("pending_count"),
                func.max(inventory_movements.c.created_at).label("latest_at"),
            )
            .where(inventory_movements.c.product_id.in_(chunk))
            .group_by(inventory_movements.c.product_id)
        )
        for stat_row in (await database.execute(stmt)).mappings():
            pid = stat_row["product_id"]
            pending_map[pid] = int(stat_row["pending_count"] or 0)
            if stat_row["latest_at"] is not None:
                latest_map[pid] = stat_row["latest_at"]

    return [
        _inventory_item(
            row,
            farm_name=farm_map.get(row.get("seller_id") or ""),
            lots=lot_map.get(row["id"], []),
            pending_restock_count=pending_map.get(row["id"], 0),
            last_updated=latest_map.get(row["id"]),
        )
        for row in enriched_rows
    ]


async def _notify_admins(message: str, link: str = "/admin/inventory"):
    stmt = (
        select(user_roles.c.user_id)
        .select_from(user_roles.join(users, users.c.id == user_roles.c.user_id))
        .where(user_roles.c.role_code == "ADMIN", users.c.is_active == True)  # noqa: E712
        .distinct()
    )
    for row in (await database.execute(stmt)).scalars():
        await notify(row, message, link)


@router.get("", include_in_schema=False)
@router.get("/", summary="Danh sách tồn kho")
async def get_inventory(
    search: str | None = None,
    category: str | None = None,
    health: Literal["all", "out", "low", "expiring", "expired", "batch"] = "all",
    seller_id: str | None = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(100, ge=1, le=200),
    actor: Principal = Depends(require("inventory.manage", "inventory.read_all")),
):
    conditions = [*management_scope(actor), products.c.status != "deleted"]
    if seller_id and actor.has("inventory.read_all"):
        conditions.append(products.c.seller_id == seller_id)
    rows = await database.fetch_all(products, *conditions, order_by=(products.c.id,))
    all_items = await _build_inventory_items(rows)

    summary = {
        "total_products": len(all_items),
        "total_volume": round(sum(float(item["current_stock"]) for item in all_items), 3),
        "low_count": sum(1 for item in all_items if item["stock_health"] == "low"),
        "out_count": sum(1 for item in all_items if item["stock_health"] == "out"),
        "expiring_count": sum(1 for item in all_items if item["expiry_health"] == "expiring_soon"),
        "expired_count": sum(1 for item in all_items if item["expiry_health"] == "expired"),
        "batch_count": sum(1 for item in all_items if item["batch_managed"]),
        "pending_restock_count": sum(item["pending_restock_count"] for item in all_items),
    }

    filtered = all_items
    if search and search.strip():
        needle = remove_accents(search.strip())
        filtered = [
            item for item in filtered
            if needle in remove_accents(item["product_name"])
            or needle in remove_accents(item["category"])
            or needle in remove_accents(item["farm_name"])
            or needle in remove_accents(item["nearest_lot_code"] or "")
        ]
    if category and category not in {"All", "Tất cả"}:
        cat_norm = remove_accents(category.strip())
        filtered = [item for item in filtered if remove_accents(item["category"]) == cat_norm]
    if health == "out":
        filtered = [item for item in filtered if item["stock_health"] == "out"]
    elif health == "low":
        filtered = [item for item in filtered if item["stock_health"] == "low"]
    elif health == "expiring":
        filtered = [item for item in filtered if item["expiry_health"] == "expiring_soon"]
    elif health == "expired":
        filtered = [item for item in filtered if item["expiry_health"] == "expired"]
    elif health == "batch":
        filtered = [item for item in filtered if item["batch_managed"]]

    total = len(filtered)
    start = (page - 1) * per_page
    return {
        "items": filtered[start:start + per_page],
        "total": total,
        "page": page,
        "per_page": per_page,
        "summary": summary,
    }


@router.get("/low-stock", summary="Sản phẩm sắp hết hàng")
async def get_low_stock(actor: Principal = Depends(require("inventory.manage", "inventory.read_all"))):
    rows = await database.fetch_all(products, *management_scope(actor), products.c.status != "deleted")
    items = await _build_inventory_items(rows)
    low = sorted(
        (item for item in items if item["current_stock"] <= item["min_stock_threshold"]),
        key=lambda item: item["current_stock"],
    )
    return {"items": low[:50], "count": len(low)}


@router.get("/expiring", summary="Sản phẩm sắp hết hạn hoặc đã hết hạn")
async def get_expiring(actor: Principal = Depends(require("inventory.manage", "inventory.read_all"))):
    rows = await database.fetch_all(products, *management_scope(actor), products.c.status != "deleted")
    items = await _build_inventory_items(rows)
    expiring = sorted(
        (item for item in items if item["expiry_health"] in {"expiring_soon", "expired"}),
        key=lambda item: item["days_to_expiry"] if item["days_to_expiry"] is not None else 9999,
    )
    return {"items": expiring, "count": len(expiring)}


@router.get("/movements", summary="Lịch sử sổ kho")
async def get_inventory_movements(
    product_id: str | None = None,
    movement_type: str | None = None,
    status: str | None = None,
    seller_id: str | None = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
    actor: Principal = Depends(require("inventory.manage", "inventory.read_all")),
):
    conditions = []
    if actor.has("inventory.read_all"):
        if seller_id:
            conditions.append(inventory_movements.c.seller_id == seller_id)
    else:
        conditions.append(inventory_movements.c.seller_id == actor.id)
    if product_id:
        conditions.append(inventory_movements.c.product_id == product_id)
    if movement_type and movement_type != "all":
        conditions.append(inventory_movements.c.movement_type == movement_type)
    if status and status != "all":
        conditions.append(inventory_movements.c.status == status)

    total = await database.count(inventory_movements, *conditions)
    rows = await database.fetch_all(
        inventory_movements, *conditions,
        order_by=(inventory_movements.c.created_at.desc(), inventory_movements.c.id.desc()),
        offset=(page - 1) * per_page,
        limit=per_page,
    )
    if not rows:
        return {"items": [], "total": total, "page": page, "per_page": per_page}

    prod_ids = list({r["product_id"] for r in rows})
    seller_ids = list({r["seller_id"] for r in rows if r["seller_id"]})
    actor_ids = list({r["actor_id"] for r in rows if r["actor_id"]})
    pred_ids = list({r["ai_prediction_id"] for r in rows if r["ai_prediction_id"]})

    prod_map = {
        p["id"]: p
        for p in await database.fetch_all(products, products.c.id.in_(prod_ids))
    } if prod_ids else {}
    farm_map = {
        sp["user_id"]: sp["farm_name"]
        for sp in await database.fetch_all(seller_profiles, seller_profiles.c.user_id.in_(seller_ids))
    } if seller_ids else {}
    user_map = {
        u["id"]: u["full_name"]
        for u in await database.fetch_all(users, users.c.id.in_(actor_ids))
    } if actor_ids else {}
    pred_map = {
        pr["id"]: pr
        for pr in await database.fetch_all(ai_predictions, ai_predictions.c.id.in_(pred_ids))
    } if pred_ids else {}

    items = []
    for row in rows:
        prod = prod_map.get(row["product_id"], {})
        pred = pred_map.get(row["ai_prediction_id"]) if row["ai_prediction_id"] else None
        pred_grade = None
        if pred:
            pred_grade = pred["final_label"] or pred["result"].get("quality_grade")
        items.append({
            **row,
            "product_name": prod.get("name", ""),
            "unit": prod.get("unit") or "kg",
            "farm_name": farm_map.get(row["seller_id"], prod.get("farm_name") or ""),
            "actor_name": user_map.get(row["actor_id"], row["actor_id"]),
            "ai_quality": pred_grade,
            "ai_image_url": f"/api/v1/ai/predictions/{row['ai_prediction_id']}/image" if row["ai_prediction_id"] else None,
        })
    return {"items": items, "total": total, "page": page, "per_page": per_page}


@router.get("/restock-requests", summary="Danh sách yêu cầu nhập kho cần Admin duyệt")
async def get_restock_requests(
    status: str = Query(default="pending_review"),
    actor: Principal = Depends(require("inventory.read_all")),
):
    conditions = [inventory_movements.c.movement_type == "manual_in"]
    if status and status != "all":
        conditions.append(inventory_movements.c.status == status)
    else:
        conditions.append(inventory_movements.c.ai_prediction_id.is_not(None))

    rows = await database.fetch_all(
        inventory_movements, *conditions,
        order_by=(inventory_movements.c.created_at.desc(), inventory_movements.c.id.desc()),
        limit=100,
    )
    if not rows:
        return {"items": [], "total": 0}

    prod_ids = list({r["product_id"] for r in rows})
    seller_ids = list({r["seller_id"] for r in rows if r["seller_id"]})
    pred_ids = list({r["ai_prediction_id"] for r in rows if r["ai_prediction_id"]})

    prod_map = {
        p["id"]: p
        for p in await database.fetch_all(products, products.c.id.in_(prod_ids))
    } if prod_ids else {}
    farm_map = {
        sp["user_id"]: sp["farm_name"]
        for sp in await database.fetch_all(seller_profiles, seller_profiles.c.user_id.in_(seller_ids))
    } if seller_ids else {}
    pred_map = {
        pr["id"]: pr
        for pr in await database.fetch_all(ai_predictions, ai_predictions.c.id.in_(pred_ids))
    } if pred_ids else {}

    items = []
    for row in rows:
        prod = prod_map.get(row["product_id"], {})
        pred = pred_map.get(row["ai_prediction_id"]) if row["ai_prediction_id"] else None
        ai_summary = None
        if pred:
            res = pred["result"] or {}
            ai_summary = {
                "id": pred["id"],
                "predicted_label": res.get("quality_grade"),
                "final_label": pred["final_label"],
                "confidence": res.get("confidence"),
                "freshness_score": res.get("freshness_score"),
                "details": res.get("details"),
                "color_assessment": res.get("color_assessment"),
                "shape_assessment": res.get("shape_assessment"),
                "surface_condition": res.get("surface_condition"),
                "needs_review": pred["needs_review"],
                "image_url": f"/api/v1/ai/predictions/{pred['id']}/image",
            }
        items.append({
            **row,
            "product_name": prod.get("name", ""),
            "unit": prod.get("unit") or "kg",
            "current_ai_quality": prod.get("ai_quality"),
            "current_stock": int(prod["stock_quantity"]) if "stock_quantity" in prod else 0,
            "farm_name": farm_map.get(row["seller_id"], prod.get("farm_name") or ""),
            "ai_prediction": ai_summary,
        })
    return {"items": items, "total": len(items)}


@router.patch("/restock-requests/{movement_id}", summary="Admin duyệt hoặc từ chối yêu cầu nhập kho")
@database.transactional
async def review_restock_request(
    movement_id: str,
    data: RestockReviewInput,
    actor: Principal = Depends(require("inventory.read_all")),
):
    movement = await database.fetch_one(
        inventory_movements,
        inventory_movements.c.id == movement_id,
        inventory_movements.c.movement_type == "manual_in",
    )
    if not movement:
        raise HTTPException(404, "Không tìm thấy yêu cầu nhập kho")
    if movement["status"] != "pending_review":
        raise HTTPException(409, "Yêu cầu nhập kho này đã được xử lý")

    product = await database.fetch_one(
        products, products.c.id == movement["product_id"], products.c.status != "deleted",
    )
    if not product:
        raise HTTPException(404, "Không tìm thấy sản phẩm liên quan")

    now = datetime.now(timezone.utc)
    note_clean = data.review_note.strip()

    if data.decision == "reject":
        if not note_clean:
            raise HTTPException(422, "Vui lòng nhập lý do từ chối yêu cầu nhập kho")
        changes = {
            "status": "rejected",
            "reviewed_by": actor.id,
            "reviewed_at": now,
            "review_note": note_clean[:500],
        }
        await database.update(inventory_movements, changes, inventory_movements.c.id == movement_id)
        await audit(actor, "inventory.restock.reject", "inventory_movement", movement_id)
        await notify(
            movement["seller_id"],
            f"Yêu cầu nhập kho {product['name']} bị từ chối: {note_clean}",
            "/seller/inventory",
        )
        return {
            "status": "rejected",
            "message": "Đã từ chối yêu cầu nhập kho",
            "movement": {**movement, **changes},
        }

    # approve
    if movement["product_id"] in await published_stock([movement["product_id"]]):
        raise HTTPException(409, "Sản phẩm theo lô QR không thể cộng tồn kho thủ công")
    current_stock = int(product["stock_quantity"])
    new_stock = current_stock + int(movement["delta"])
    product_updates: dict = {"stock_quantity": new_stock}
    if movement.get("new_expiry_date") is not None:
        product_updates["expiry_date"] = movement["new_expiry_date"]
    await database.update(products, product_updates, products.c.id == product["id"])

    changes = {
        "status": "applied",
        "stock_before": current_stock,
        "stock_after": new_stock,
        "reviewed_by": actor.id,
        "reviewed_at": now,
        "review_note": note_clean[:500] if note_clean else None,
    }
    await database.update(inventory_movements, changes, inventory_movements.c.id == movement_id)

    if movement.get("ai_prediction_id"):
        pred = await database.fetch_one(ai_predictions, ai_predictions.c.id == movement["ai_prediction_id"])
        if pred:
            pred_updates: dict = {"needs_review": False}
            if not pred.get("final_label"):
                pred_updates["final_label"] = (pred.get("result") or {}).get("quality_grade")
            await database.update(ai_predictions, pred_updates, ai_predictions.c.id == pred["id"])

    await audit(actor, "inventory.restock.approve", "inventory_movement", movement_id)
    await notify(
        movement["seller_id"],
        f"Yêu cầu nhập +{movement['delta']} {product['name']} đã được duyệt vào kho",
        "/seller/inventory",
    )
    return {
        "status": "applied",
        "message": "Đã duyệt nhập kho và cộng tồn kho",
        "new_stock": new_stock,
        "movement": {**movement, **changes},
    }


@router.post("/{product_id}/restock", summary="Nhập thêm hàng kèm kiểm định chất lượng AI")
async def restock_product(
    product_id: str,
    quantity: int = Form(gt=0, le=100000),
    expiry_date: str | None = Form(default=None),
    note: str = Form(default="", max_length=500),
    image: UploadFile = File(),
    actor: Principal = Depends(require("inventory.manage")),
):
    existing = await database.fetch_one(
        products, products.c.id == product_id,
        products.c.seller_id == actor.id, products.c.status != "deleted",
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")
    if product_id in await published_stock([product_id]):
        raise HTTPException(409, "Sản phẩm theo lô QR phải tạo và kiểm định lô mới tại trang Lô hàng")

    parsed_expiry = _parse_expiry_date(expiry_date, require_future=True)
    image_bytes, mime = await read_image(image)
    cfg = await configuration()
    prediction = await predict_image(image_bytes, existing["name"], existing.get("category"))

    existing_rank = _grade_rank(existing.get("ai_quality"))
    new_rank = _grade_rank(prediction.get("quality_grade"))
    downgraded = existing_rank is not None and new_rank is not None and new_rank < existing_rank
    min_confidence = float(cfg.get("min_confidence", 0.7))
    low_confidence = float(prediction.get("confidence", 0)) < min_confidence
    trust = await get_seller_trust_status(actor.id)
    auto_approve_revoked = bool(trust.get("ai_auto_approve_revoked"))
    needs_review = (
        bool(prediction.get("needs_review"))
        or downgraded
        or low_confidence
        or auto_approve_revoked
    )

    prediction_to_store = {
        **prediction,
        "needs_review": needs_review,
        "auto_approved": not needs_review,
        "auto_approval_blocked_reason": (
            trust.get("ai_auto_approve_revoked_reason")
            or "Quyền tự duyệt AI của nhà vườn đang bị tạm khóa."
            if auto_approve_revoked
            else None
        ),
    }

    async with database.transaction():
        existing = await database.fetch_one(
            products, products.c.id == product_id,
            products.c.seller_id == actor.id, products.c.status != "deleted",
        )
        if not existing:
            raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")
        if product_id in await published_stock([product_id]):
            raise HTTPException(409, "Sản phẩm theo lô QR phải tạo và kiểm định lô mới tại trang Lô hàng")

        await store_prediction(prediction_to_store, image_bytes, mime, actor)
        await database.update(
            ai_predictions, {"product_id": product_id}, ai_predictions.c.id == prediction_to_store["id"],
        )

        current_stock = int(existing["stock_quantity"])
        clean_note = note.strip()

        if not needs_review:
            new_stock = current_stock + quantity
            product_updates: dict = {"stock_quantity": new_stock}
            if parsed_expiry is not None:
                product_updates["expiry_date"] = parsed_expiry
            await database.update(products, product_updates, products.c.id == product_id)
            movement = await record_inventory_movement(
                product_id=product_id,
                seller_id=actor.id,
                actor_id=actor.id,
                movement_type="manual_in",
                status="applied",
                delta=quantity,
                stock_before=current_stock,
                stock_after=new_stock,
                new_expiry_date=parsed_expiry,
                ai_prediction_id=prediction_to_store["id"],
                note=clean_note or f"Nhập kho kèm kiểm định AI ({prediction_to_store['quality_grade']})",
            )
            await audit(actor, "inventory.restock.applied", "product", product_id)
            return {
                "status": "applied",
                "message": f"Đã nhập thêm {quantity} vào kho (AI đạt chuẩn {prediction_to_store['quality_grade']})",
                "new_stock": new_stock,
                "movement": movement,
                "ai_result": prediction_to_store,
            }

        if auto_approve_revoked:
            revoked_suffix = "Quyền tự duyệt AI đang bị tạm khóa — yêu cầu quản trị viên duyệt nhập kho"
            pending_note = (
                f"{clean_note} ({revoked_suffix})"[:500]
                if clean_note
                else f"Yêu cầu nhập +{quantity} ({prediction_to_store['quality_grade']}) — {revoked_suffix}"[:500]
            )
            pending_message = (
                "Quyền tự duyệt AI của nhà vườn đang bị tạm khóa. "
                "Yêu cầu nhập kho đã được chuyển quản trị viên duyệt thủ công."
            )
        else:
            pending_note = clean_note or f"Yêu cầu nhập +{quantity} ({prediction_to_store['quality_grade']})"
            pending_message = "Chất lượng ảnh đợt nhập cần quản trị viên xác nhận trước khi cộng vào tồn kho."

        movement = await record_inventory_movement(
            product_id=product_id,
            seller_id=actor.id,
            actor_id=actor.id,
            movement_type="manual_in",
            status="pending_review",
            delta=quantity,
            stock_before=current_stock,
            stock_after=current_stock,
            new_expiry_date=parsed_expiry,
            ai_prediction_id=prediction_to_store["id"],
            note=pending_note,
        )
        await audit(actor, "inventory.restock.pending", "product", product_id)
        await _notify_admins(
            f"Yêu cầu duyệt nhập kho sản phẩm {existing['name']} (+{quantity})",
            "/admin/inventory",
        )
        return {
            "status": "pending_review",
            "message": pending_message,
            "movement": movement,
            "ai_result": prediction_to_store,
        }


@router.patch("/{product_id}/stock", summary="Xuất hao hụt / Giảm tồn hoặc cập nhật hạn dùng")
@database.transactional
async def update_stock(
    product_id: str,
    quantity: int | None = Query(default=None, ge=0),
    mode: Literal["set", "out"] = Query(default="set"),
    note: str = Query(default="", max_length=500),
    expiry_date: str | None = Query(default=None),
    body: StockAdjustInput | None = Body(default=None),
    actor: Principal = Depends(require("inventory.manage")),
):
    owned = await database.fetch_one(
        products, products.c.id == product_id,
        products.c.seller_id == actor.id, products.c.status != "deleted",
    )
    if not owned:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")
    if product_id in await published_stock([product_id]):
        raise HTTPException(409, "Tồn kho của sản phẩm được tính theo các lô đã mở bán")

    eff_qty = body.quantity if (body is not None and body.quantity is not None) else quantity
    eff_mode = body.mode if body is not None else mode
    eff_note = (body.note if (body is not None and body.note) else note).strip()
    eff_expiry_raw = body.expiry_date if (body is not None and body.expiry_date is not None) else expiry_date

    current_qty = int(owned["stock_quantity"])
    if eff_mode == "out":
        if eff_qty is None or eff_qty <= 0:
            raise HTTPException(422, "Số lượng xuất hao hụt phải lớn hơn 0")
        if eff_qty > current_qty:
            raise HTTPException(422, "Số lượng xuất hao hụt vượt quá tồn kho hiện tại")
        new_qty = current_qty - eff_qty
    else:
        new_qty = current_qty if eff_qty is None else eff_qty

    if new_qty > current_qty:
        raise HTTPException(422, "Khi nhập thêm hàng mới cần tải ảnh kiểm định chất lượng qua chức năng Nhập kho")

    parsed_expiry = _parse_expiry_date(eff_expiry_raw, require_future=True)
    if new_qty == current_qty and parsed_expiry is None:
        raise HTTPException(422, "Chưa có thay đổi tồn kho hoặc hạn sử dụng")

    updates: dict = {}
    if new_qty != current_qty:
        updates["stock_quantity"] = new_qty
    if parsed_expiry is not None:
        updates["expiry_date"] = parsed_expiry
    await database.update(products, updates, products.c.id == product_id)

    delta = new_qty - current_qty
    movement_type = "manual_out" if delta < 0 else "manual_adjust"
    default_note = (
        f"Xuất hao hụt / điều chỉnh giảm {abs(delta)}"
        if delta < 0
        else "Cập nhật hạn sử dụng sản phẩm"
    )
    movement = await record_inventory_movement(
        product_id=product_id,
        seller_id=actor.id,
        actor_id=actor.id,
        movement_type=movement_type,
        status="applied",
        delta=delta,
        stock_before=current_qty,
        stock_after=new_qty,
        new_expiry_date=parsed_expiry,
        note=eff_note or default_note,
    )
    await audit(actor, "inventory.update", "product", product_id)
    return {
        "message": "Đã cập nhật tồn kho",
        "product_id": product_id,
        "new_stock": new_qty,
        "expiry_date": parsed_expiry or owned["expiry_date"],
        "movement": movement,
    }


@router.patch("/{product_id}/threshold", summary="Cập nhật ngưỡng cảnh báo tồn kho tối thiểu")
@database.transactional
async def update_threshold(
    product_id: str,
    data: ThresholdInput,
    actor: Principal = Depends(require("inventory.manage")),
):
    owned = await database.fetch_one(
        products, products.c.id == product_id,
        products.c.seller_id == actor.id, products.c.status != "deleted",
    )
    if not owned:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")
    await database.update(
        products, {"min_stock_threshold": data.min_stock_threshold}, products.c.id == product_id,
    )
    await audit(actor, "inventory.threshold", "product", product_id)
    return {
        "message": "Đã cập nhật ngưỡng cảnh báo tồn kho",
        "product_id": product_id,
        "min_stock_threshold": data.min_stock_threshold,
    }


@router.get("/{product_id}/lots", summary="Xem nhanh danh sách lô hàng của sản phẩm")
async def get_product_lots(
    product_id: str,
    actor: Principal = Depends(require("inventory.manage", "inventory.read_all")),
):
    product = await database.fetch_one(
        products, products.c.id == product_id, *management_scope(actor), products.c.status != "deleted",
    )
    if not product:
        raise HTTPException(404, "Không tìm thấy sản phẩm")
    rows = await database.fetch_all(
        batches, batches.c.product_id == product_id,
        order_by=(batches.c.expires_on.asc(), batches.c.packed_at.desc()),
    )
    items = [
        {
            "id": row["id"],
            "lot_code": row["lot_code"],
            "region": row["region"],
            "harvest_date": row["harvest_date"],
            "packed_at": row["packed_at"],
            "expires_on": row["expires_on"],
            "quantity_kg": float(row["quantity_kg"]),
            "remaining_kg": float(row["remaining_kg"]),
            "status": _batch_visible_status(row),
            "trace_token": row["trace_token"],
            "trace_path": f"/t/{row['trace_token']}" if row["trace_token"] else None,
            "review_reason": row["review_reason"],
        }
        for row in rows
    ]
    return {"product_id": product_id, "product_name": product["name"], "items": items, "total": len(items)}
