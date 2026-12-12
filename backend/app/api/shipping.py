"""Checkout quotes, shipment tracking and carrier callbacks."""

from datetime import timedelta, timezone
from hmac import compare_digest
from pathlib import PurePath
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import select, true

from app.api.ai_vision import read_image
from app.api.orders import ORDER_READ, _get_user_loyalty, get_order, order_items, transition_order
from app.core import database
from app.core.access import Principal, require
from app.core.carriers import carrier, locations
from app.core.config import settings
from app.core.fulfillment import (
    GHN_STATES, attach_evidence_shipment, auto_assign_courier, cancel_for_order, carrier_can_advance,
    save_event, shipment_for_order,
)
from app.core.routing import canonical_address, remaining_hours, route_at_confirmation, save_quotes, utcnow
from app.core.shipping_directory import hub_id_for_province
from app.core.shipping_tables import (
    courier_tasks, couriers, delivery_issues, fleet_hubs, shipment_events, shipment_evidences,
    shipments, shipping_pickup_points, shipping_quotes,
)
from app.core.tables import orders, users
from app.models.loyalty import TIER_PERKS, TierLevel
from app.models.schemas import OrderStatus
from app.models.shipping import IssueInput, QuoteRequest, ShipmentCreate, ShipmentUpdate
from app.utils.helpers import generate_id

router = APIRouter(tags=["Shipping"])
BUYER = require("order.buy", "order.admin")
FULFILL = require("order.fulfill", "order.admin")
ADMIN = require("order.admin")
EVIDENCE_UPLOADER = require("order.fulfill", "order.admin", "courier.work")
EVIDENCE_READER = require("order.buy", "order.fulfill", "order.admin", "courier.work")


def summary(shipment):
    return {key: shipment[key] for key in (
        "id", "order_id", "seller_id", "tracking_code", "status", "fee", "cod_amount",
        "packaging_type", "fulfillment_type", "carrier_code", "hub_id", "source_hub_id",
        "handover_method", "pickup_slot", "routing_reason", "created_at", "delivered_at", "retry_count",
    )} | {"service_name": shipment["route"]["name"], "eta_hours": shipment["route"]["eta_hours"]}


async def hydrate_shipments(
    rows: list[dict],
    orders_by_id: dict[str, dict] | None = None,
    *,
    include_order: bool = False,
) -> list[dict]:
    if not rows:
        return []
    hub_ids = {
        hid for row in rows for hid in (row.get("hub_id"), row.get("source_hub_id")) if hid
    }
    hubs_by_id: dict[str, dict] = {}
    if hub_ids:
        for hub in await database.fetch_all(fleet_hubs, fleet_hubs.c.id.in_(hub_ids)):
            hubs_by_id[hub["id"]] = {
                "id": hub["id"],
                "name": hub["name"],
                "address": hub["address"],
                "province_code": hub["province_code"],
            }

    shipment_ids = [row["id"] for row in rows]
    courier_by_shipment: dict[str, dict] = {}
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

    order_map = dict(orders_by_id or {})
    if include_order:
        missing_order_ids = [row["order_id"] for row in rows if row["order_id"] not in order_map]
        if missing_order_ids:
            for ord_row in await database.fetch_all(orders, orders.c.id.in_(missing_order_ids)):
                order_map[ord_row["id"]] = ord_row

    result = []
    for row in rows:
        item = {
            **summary(row),
            "source_hub": hubs_by_id.get(row.get("source_hub_id")),
            "dest_hub": hubs_by_id.get(row.get("hub_id")),
            "assigned_courier": courier_by_shipment.get(row["id"]),
        }
        if include_order:
            ord_row = order_map.get(row["order_id"])
            addr = (ord_row.get("shipping_address") or {}) if ord_row else {}
            if not isinstance(addr, dict):
                addr = {}
            item["order"] = {
                "id": ord_row["id"],
                "items": ord_row.get("items") or [],
                "recipient_name": addr.get("recipient_name") or ord_row.get("customer_name") or "",
                "phone": addr.get("phone") or ord_row.get("phone") or "",
                "full_text": addr.get("full_text") or "",
                "customer_name": ord_row.get("customer_name") or "",
                "payment_method": ord_row.get("payment_method") or "cod",
                "order_status": ord_row.get("order_status") or "",
                "note": ord_row.get("note") or "",
            } if ord_row else None
            item["origin"] = (row.get("route") or {}).get("context", {}).get("origin")
        result.append(item)
    return result


async def resolve_source_hub_id(route: dict, seller_id: str) -> str | None:
    if route.get("source_hub_id"):
        return route["source_hub_id"]
    if route.get("service_code") == "local" and route.get("hub_id"):
        return route["hub_id"]
    pickup = await database.fetch_one(shipping_pickup_points, shipping_pickup_points.c.seller_id == seller_id)
    if pickup and pickup.get("hub_id"):
        return pickup["hub_id"]
    src_province = (route.get("context", {}).get("origin") or {}).get("province_code")
    if src_province:
        default_hub = await database.fetch_one(
            fleet_hubs, fleet_hubs.c.id == hub_id_for_province(src_province), fleet_hubs.c.is_active == true(),
        )
        if default_hub:
            return default_hub["id"]
        any_hub = await database.fetch_one(
            fleet_hubs, fleet_hubs.c.province_code == src_province, fleet_hubs.c.is_active == true(),
        )
        if any_hub:
            return any_hub["id"]
        return hub_id_for_province(src_province)
    return route.get("hub_id")


@router.post("/shipments/evidence", status_code=201)
async def upload_shipment_evidence(
    image: UploadFile = File(),
    shipment_id: str | None = Form(default=None, max_length=64),
    actor: Principal = Depends(EVIDENCE_UPLOADER),
):
    image_bytes, mime = await read_image(image)
    filename = PurePath((image.filename or "evidence.jpg").replace("\\", "/")).name[:255] or "evidence.jpg"
    ev_id = f"ev_{uuid4().hex}"
    async with database.transaction():
        target_shipment_id = None
        if shipment_id:
            shp = await database.fetch_one(shipments, shipments.c.id == shipment_id)
            if not shp:
                raise HTTPException(404, "Không tìm thấy vận đơn")
            if not actor.has("order.admin") and shp["seller_id"] != actor.id:
                task = await database.fetch_one(
                    courier_tasks,
                    courier_tasks.c.shipment_id == shipment_id,
                    courier_tasks.c.courier_id == actor.id,
                )
                if not task:
                    raise HTTPException(404, "Không tìm thấy vận đơn")
            target_shipment_id = shipment_id
        await database.insert(shipment_evidences, {
            "id": ev_id,
            "shipment_id": target_shipment_id,
            "uploaded_by": actor.id,
            "content_type": mime,
            "filename": filename,
            "data": image_bytes,
            "created_at": utcnow(),
        })
    return {
        "id": ev_id,
        "url": f"/api/v1/shipments/evidences/{ev_id}",
        "content_type": mime,
        "filename": filename,
    }


@router.get("/shipments/evidences/{evidence_id}")
async def read_shipment_evidence(evidence_id: str, actor: Principal = Depends(EVIDENCE_READER)):
    row = await database.fetch_one(shipment_evidences, shipment_evidences.c.id == evidence_id)
    if not row:
        raise HTTPException(404, "Không tìm thấy bằng chứng")
    allowed = actor.has("order.admin") or row["uploaded_by"] == actor.id
    if not allowed and row["shipment_id"]:
        shp = await database.fetch_one(shipments, shipments.c.id == row["shipment_id"])
        if shp:
            order = await database.fetch_one(orders, orders.c.id == shp["order_id"])
            if order and (order["customer_id"] == actor.id or order["seller_id"] == actor.id):
                allowed = True
            elif actor.has("courier.work"):
                task = await database.fetch_one(
                    courier_tasks,
                    courier_tasks.c.shipment_id == shp["id"],
                    courier_tasks.c.courier_id == actor.id,
                )
                if task:
                    allowed = True
    if not allowed:
        raise HTTPException(404, "Không tìm thấy bằng chứng")
    return Response(
        row["data"],
        media_type=row["content_type"],
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


async def get_shipment(shipment_id, actor):
    row = await database.fetch_one(shipments, shipments.c.id == shipment_id)
    if not row:
        raise HTTPException(404, "Không tìm thấy vận đơn")
    return row, await get_order(row["order_id"], actor)


@router.get("/shipping/locations")
async def list_locations(province_code: str | None = Query(None, max_length=32),
                         actor: Principal = Depends(ORDER_READ)):
    return {"items": await locations(province_code)}


@router.post("/shipping/quotes")
async def quote_checkout(data: QuoteRequest, actor: Principal = Depends(BUYER)):
    items, _ = await order_items(data.items)
    address = await canonical_address(data.shipping_address)
    profile = await _get_user_loyalty(actor.id)
    return await save_quotes(actor.id, items, address, data.payment_method.value, TIER_PERKS[TierLevel(profile["tier"])])


async def order_for_fulfillment(order_id, actor):
    order = await get_order(order_id, actor)
    if not actor.has("order.admin") and order["seller_id"] != actor.id:
        raise HTTPException(404, "Không tìm thấy đơn của gian hàng")
    return order


@router.post("/routing/decide")
async def decide_route(data: ShipmentCreate, actor: Principal = Depends(FULFILL)):
    await order_for_fulfillment(data.order_id, actor)
    quote = await database.fetch_one(shipping_quotes, shipping_quotes.c.order_id == data.order_id)
    if not quote:
        raise HTTPException(404, "Đơn hàng chưa có báo giá")
    route = await route_at_confirmation(quote)
    return {key: route[key] for key in ("fulfillment_type", "carrier_code", "hub_id", "reason", "eta_hours")}


@router.post("/shipments", status_code=201)
async def create_shipment(data: ShipmentCreate, actor: Principal = Depends(FULFILL)):
    async with database.transaction():
        order = await order_for_fulfillment(data.order_id, actor)
        shipment = await shipment_for_order(data.order_id)
        if shipment and shipment["status"] != "creating":
            return (await hydrate_shipments([shipment], {order["id"]: order}))[0]
        if not shipment:
            quote = await database.fetch_one(shipping_quotes, shipping_quotes.c.order_id == data.order_id)
            if not quote or order["order_status"] != "confirmed":
                raise HTTPException(409, "Đơn hàng cần được xác nhận trước khi chuẩn bị và tạo vận đơn")
            if order["payment_method"] != "cod" and order["payment_status"] != "paid":
                raise HTTPException(409, "Cần xác nhận thanh toán trước khi tạo vận đơn")
            if data.handover_method == "pickup" and not data.pickup_slot.strip():
                raise HTTPException(422, "Vui lòng chọn khung giờ hẹn Shipper lấy hàng")
            route = await route_at_confirmation(quote)
            if route["context"]["cold"] and data.packaging_type not in {"gel_ice", "insulated"}:
                raise HTTPException(422, "Hàng giữ lạnh cần đóng gói cách nhiệt hoặc dùng đá gel")
            if not data.evidence_urls:
                raise HTTPException(422, "Cần ít nhất một ảnh hoặc liên kết bằng chứng đóng gói")
            source_hub_id = await resolve_source_hub_id(route, order["seller_id"])
            cod = round(order["total_amount"]) if order["payment_method"] == "cod" else 0
            if route["carrier_code"] == "ghn":
                context = {**route["context"], "quote_cod": cod}
                actual_fee, actual_eta = await carrier("ghn").quote(context)
                if actual_eta > remaining_hours(context["expires_at"]):
                    raise HTTPException(409, "ETA hiện tại của GHN vượt hạn sử dụng")
                route = {**route, "eta_hours": actual_eta, "cost": actual_fee}
            now = utcnow()
            evidence_list = [str(url) for url in data.evidence_urls]
            shipment = {
                "id": f"shp_{uuid4().hex}", "order_id": order["id"], "seller_id": order["seller_id"],
                "fulfillment_type": route["fulfillment_type"], "carrier_code": route["carrier_code"],
                "service_code": route["service_code"], "hub_id": route["hub_id"],
                "source_hub_id": source_hub_id, "handover_method": data.handover_method,
                "pickup_slot": data.pickup_slot.strip() if data.handover_method == "pickup" else None,
                "status": "creating", "routing_reason": route["reason"], "route": route,
                "fee": quote["fee"], "cod_amount": cod, "packaging_type": data.packaging_type,
                "packaging_evidence": evidence_list, "retry_count": 0,
                "tracking_code": None, "delivered_at": None, "created_at": now, "status_at": now,
            }
            await database.insert(shipments, shipment)
            await attach_evidence_shipment(evidence_list, shipment["id"])
    # GHN accepts the same client_order_code after an uncertain network response.
    code = shipment["carrier_code"]
    tracking = await carrier(code).create(shipment["route"]["context"], shipment["id"], shipment["cod_amount"]) if (
        code
    ) else f"AGX{shipment['id'][4:12].upper()}"
    async with database.transaction():
        current = await shipment_for_order(data.order_id)
        if current["status"] == "creating":
            await database.update(shipments, {"tracking_code": tracking}, shipments.c.id == current["id"])
            order = await transition_order(order, OrderStatus.picking, actor)
            pickup_note = (
                f"Đã chuẩn bị hàng, chờ Shipper đến lấy ({current['pickup_slot'] or 'trong ngày'})"
                if current["handover_method"] == "pickup"
                else "Đã chuẩn bị hàng, nhà vườn tự mang kiện hàng ra Hub nguồn"
            )
            await save_event(
                {**current, "tracking_code": tracking}, "pending_pickup", source="created",
                note=pickup_note, order_actor=actor,
            )
            current = await shipment_for_order(data.order_id)
            if current["fulfillment_type"] == "own_fleet" and current["handover_method"] == "pickup":
                await auto_assign_courier(
                    current,
                    current.get("source_hub_id") or current.get("hub_id"),
                    "pickup",
                )
        return (await hydrate_shipments([current], {order["id"]: order}))[0]


@router.get("/shipments/{shipment_id}/tracking")
async def tracking(shipment_id: str, actor: Principal = Depends(ORDER_READ)):
    shipment, order = await get_shipment(shipment_id, actor)
    events = await database.fetch_all(
        shipment_events, shipment_events.c.shipment_id == shipment_id, shipment_events.c.applied == true(),
        order_by=(shipment_events.c.occurred_at, shipment_events.c.id),
    )
    issues = await database.fetch_all(delivery_issues, delivery_issues.c.shipment_id == shipment_id,
                                       order_by=(delivery_issues.c.created_at.desc(),))
    hydrated = (await hydrate_shipments([shipment], {order["id"]: order}, include_order=True))[0]
    return {**hydrated, "events": events, "issues": issues,
            "packaging_evidence": shipment["packaging_evidence"],
            "ai_prediction_ids": list({item["ai_result_id"] for item in order["items"] if item.get("ai_result_id")})
            if actor.has("order.admin") else []}


@router.post("/shipments/{shipment_id}/cancel")
@database.transactional
async def cancel_shipment(shipment_id: str, actor: Principal = Depends(ORDER_READ)):
    _, order = await get_shipment(shipment_id, actor)
    await cancel_for_order(order, actor)
    return summary(await shipment_for_order(order["id"]))


class GHNEvent(BaseModel):
    ShopID: int
    OrderCode: str = Field(min_length=1, max_length=64)
    ClientOrderCode: str = Field(default="", max_length=64)
    Time: AwareDatetime
    Type: str = Field(min_length=1, max_length=40)
    Status: str = Field(max_length=48)
    Reason: str = Field(default="", max_length=1500)
    PodURL: str = Field(default="", max_length=2083)
    IsPartialReturn: bool = False


@router.post("/webhooks/carriers/{code}")
@database.transactional
async def carrier_webhook(code: Literal["ghn"], data: GHNEvent,
                          secret: str = Header(default="", alias="X-AgriXanh-Webhook-Secret")):
    expected = settings.GHN_WEBHOOK_SECRET
    if (len(expected) < 32 or not compare_digest(secret.encode(), expected.encode())
            or data.ShopID != settings.GHN_SHOP_ID or not settings.GHN_SHOP_ID):
        raise HTTPException(401, "Webhook không hợp lệ")
    if data.Type.lower() not in {"create", "switch_status"} or data.IsPartialReturn:
        return {"ok": True}
    internal = GHN_STATES.get(data.Status)
    if not internal:
        return {"ok": True}
    shipment = await database.fetch_one(shipments, shipments.c.carrier_code == code,
                                        shipments.c.tracking_code == data.OrderCode)
    if not shipment:
        candidate = await database.fetch_one(shipments, shipments.c.id == data.ClientOrderCode,
                                             shipments.c.carrier_code == code)
        if candidate and candidate["status"] == "creating":
            raise HTTPException(503, "Vận đơn đang được lưu. Hãy gửi lại sự kiện")
        return {"ok": True}
    if data.Time > utcnow() + timedelta(minutes=5):
        raise HTTPException(422, "Thời gian sự kiện không hợp lệ")
    # Permit the first remote event even if it predates the local confirmation by seconds.
    floor = shipment["created_at"] if shipment["status"] == "pending_pickup" else shipment["status_at"]
    applied = await save_event(
        shipment, internal, source=data.Status,
        source_id=f"{data.OrderCode}:{data.Type.lower()}:{data.Time.astimezone(timezone.utc).isoformat()}",
        note=data.Reason, when=data.Time,
        evidence=[data.PodURL] if data.PodURL.startswith(("https://", "http://")) else [],
        apply=data.Time >= floor and carrier_can_advance(shipment["status"], internal),
    )
    return {"ok": True, "applied": applied}


@router.get("/admin/shipments")
async def list_shipments(status: str | None = Query(None, max_length=24),
                         carrier_code: str | None = Query(None, max_length=24),
                         fulfillment_type: str | None = Query(None, max_length=24),
                         page: int = Query(1, ge=1, le=1000), actor: Principal = Depends(ADMIN)):
    conditions = []
    if status:
        conditions.append(shipments.c.status == status)
    if fulfillment_type:
        conditions.append(shipments.c.fulfillment_type == fulfillment_type)
    if carrier_code == "own_fleet":
        conditions.append(shipments.c.fulfillment_type == "own_fleet")
    elif carrier_code:
        conditions.append(shipments.c.carrier_code == carrier_code)
    rows = await database.fetch_all(shipments, *conditions, order_by=(shipments.c.created_at.desc(), shipments.c.id),
                                    offset=(page - 1) * 50, limit=50)
    return {"items": await hydrate_shipments(rows, include_order=True), "total": await database.count(shipments, *conditions)}


@router.post("/admin/shipments/{shipment_id}/demo-status")
@database.transactional
async def demo_status(shipment_id: str, data: ShipmentUpdate, actor: Principal = Depends(ADMIN)):
    shipment, _ = await get_shipment(shipment_id, actor)
    if not settings.SHIPPING_DEMO or shipment["carrier_code"] != "demo":
        raise HTTPException(404, "Không tìm thấy vận đơn mô phỏng")
    if not carrier_can_advance(shipment["status"], data.status):
        raise HTTPException(409, "Trạng thái giao hàng không hợp lệ")
    await save_event(shipment, data.status, source="demo", note=data.note,
                     evidence=[str(url) for url in data.evidence_urls], order_actor=actor)
    return summary(await shipment_for_order(shipment["order_id"]))


@router.post("/delivery-issues", status_code=201)
@database.transactional
async def report_issue(data: IssueInput, actor: Principal = Depends(require("order.buy", "order.fulfill"))):
    shipment, _ = await get_shipment(data.shipment_id, actor)
    if shipment["status"] in {"creating", "cancelled", "pending_pickup"}:
        raise HTTPException(409, "Vận đơn chưa đi giao")
    if data.type in {"damaged", "wrong_quality"}:
        deadline = shipment["delivered_at"]
        if deadline is None or utcnow() > deadline + timedelta(hours=settings.SHIPPING_DAMAGE_WINDOW_HOURS):
            raise HTTPException(409, "Chưa nhận hàng hoặc đã hết thời gian gửi bằng chứng")
        if not data.evidence_urls:
            raise HTTPException(422, "Cần liên kết ảnh hoặc video khi báo hư hỏng")
    elif data.type == "failed" and shipment["status"] not in {"delivery_failed", "returning", "returned"}:
        raise HTTPException(409, "Vận đơn chưa ghi nhận giao thất bại")
    elif data.type == "lost" and shipment["status"] in {"delivered", "returned"}:
        raise HTTPException(409, "Vận đơn đã giao hoặc hoàn hàng")
    duplicate = await database.fetch_one(delivery_issues, delivery_issues.c.shipment_id == shipment["id"],
                                        delivery_issues.c.type == data.type, delivery_issues.c.reported_by == actor.id,
                                        delivery_issues.c.status == "open")
    if duplicate:
        return duplicate
    row = {"id": generate_id(), "shipment_id": shipment["id"], "reported_by": actor.id,
           "type": data.type, "status": "open", "note": data.note,
           "evidence_urls": [str(url) for url in data.evidence_urls], "created_at": utcnow()}
    await database.insert(delivery_issues, row)
    return row
