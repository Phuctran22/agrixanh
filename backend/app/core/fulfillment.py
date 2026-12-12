"""Shipment lifecycle shared by carriers, couriers and the order API."""

from hashlib import sha256
import re

from fastapi import HTTPException
from sqlalchemy import func, select, true

from app.core import database
from app.core.access import Principal, notify
from app.core.carriers import carrier
from app.core.routing import utcnow
from app.core.shipping_tables import (
    courier_tasks, couriers, delivery_issues, shipment_events, shipment_evidences, shipments,
)
from app.core.tables import orders, user_roles, users
from app.models.schemas import OrderStatus
from app.utils.helpers import generate_id

EVIDENCE_PATH_RE = re.compile(r"^/api/v1/shipments/evidences/(ev_[A-Za-z0-9_-]{8,64})$")

SYSTEM = Principal("shipping-system", frozenset(), frozenset({"order.admin"}))
TERMINAL = {"delivered", "cancelled", "returned", "lost_or_damaged"}
PRE_PICKUP = {"pending_pickup"}
PROGRESS = {
    status: rank for rank, status in enumerate((
        "pending_pickup", "picked_up", "at_hub", "assigned", "in_transit",
        "out_for_delivery", "delivery_failed", "returning", "returned",
    ))
}

GHN_STATES = {
    "ready_to_pick": "pending_pickup", "picking": "pending_pickup", "money_collect_picking": "pending_pickup",
    "picked": "picked_up", "storing": "in_transit", "sorting": "in_transit", "transporting": "in_transit",
    "delivering": "out_for_delivery", "money_collect_delivering": "out_for_delivery",
    "delivered": "delivered", "delivery_fail": "delivery_failed", "waiting_to_return": "delivery_failed",
    "return": "returning", "return_transporting": "returning", "return_sorting": "returning",
    "returning": "returning", "return_fail": "returning", "returned": "returned",
    "cancel": "cancelled", "exception": "lost_or_damaged", "lost": "lost_or_damaged",
    "damage": "lost_or_damaged", "scrap": "lost_or_damaged",
}


async def shipment_for_order(order_id):
    return await database.fetch_one(shipments, shipments.c.order_id == order_id)


def event_id(shipment_id, external_id):
    return sha256(f"{shipment_id}:{external_id}".encode()).hexdigest()


def carrier_can_advance(current, incoming):
    if current not in PROGRESS or current in TERMINAL or current == incoming:
        return False
    if incoming == "cancelled":
        return current in PRE_PICKUP
    if incoming == "delivered":
        return current != "returning"
    if incoming == "lost_or_damaged":
        return True
    if current == "delivery_failed" and incoming == "out_for_delivery":
        return True
    return PROGRESS.get(incoming, -1) > PROGRESS[current]


async def attach_evidence_shipment(urls: list[str] | None, shipment_id: str):
    if not urls:
        return
    evidence_ids = []
    for url in urls:
        match = EVIDENCE_PATH_RE.fullmatch(str(url).strip())
        if match:
            evidence_ids.append(match.group(1))
    if evidence_ids:
        await database.update(
            shipment_evidences,
            {"shipment_id": shipment_id},
            shipment_evidences.c.id.in_(evidence_ids),
            shipment_evidences.c.shipment_id.is_(None),
        )


async def auto_assign_courier(shipment: dict, hub_id: str | None, task_type: str = "pickup", *, message: str | None = None):
    """Tự động chọn Shipper đang on_shift ít task active nhất tại hub_id."""
    if not hub_id:
        return None
    active_counts = (
        select(
            courier_tasks.c.courier_id.label("courier_id"),
            func.count(courier_tasks.c.id).label("active_count"),
        )
        .where(courier_tasks.c.status == "active")
        .group_by(courier_tasks.c.courier_id)
        .subquery()
    )
    stmt = (
        select(
            couriers.c.user_id,
            func.coalesce(active_counts.c.active_count, 0).label("active_count"),
        )
        .select_from(
            couriers
            .join(users, couriers.c.user_id == users.c.id)
            .join(user_roles, user_roles.c.user_id == users.c.id)
            .outerjoin(active_counts, active_counts.c.courier_id == couriers.c.user_id)
        )
        .where(
            couriers.c.hub_id == hub_id,
            couriers.c.status == "on_shift",
            users.c.is_active == true(),
            user_roles.c.role_code == "SHIPPER",
        )
        .order_by(func.coalesce(active_counts.c.active_count, 0).asc(), couriers.c.user_id.asc())
        .limit(1)
    )
    chosen = (await database.execute(stmt)).mappings().first()
    if not chosen:
        return None
    courier_id = chosen["user_id"]
    now = utcnow()
    existing = await database.fetch_one(courier_tasks, courier_tasks.c.shipment_id == shipment["id"])
    values = {
        "courier_id": courier_id,
        "type": task_type,
        "status": "active",
        "assigned_at": now,
        "completed_at": None,
    }
    if existing:
        await database.update(courier_tasks, values, courier_tasks.c.id == existing["id"])
    else:
        await database.insert(courier_tasks, {"id": generate_id(), "shipment_id": shipment["id"], **values})
    code = shipment.get("tracking_code") or shipment["id"]
    default_msg = (
        f"Có đơn mới cần lấy tại nhà vườn ({code})"
        if task_type == "pickup"
        else f"Bạn có nhiệm vụ giao hàng mới ({code})"
    )
    await notify(courier_id, message or default_msg, "/courier")
    return await database.fetch_one(courier_tasks, courier_tasks.c.shipment_id == shipment["id"])


async def save_event(shipment, status, *, source, source_id=None, note="", evidence=None, when=None, apply=True,
                     order_actor=SYSTEM):
    timestamp = when or utcnow()
    key = event_id(shipment["id"], source_id) if source_id else generate_id()
    if source_id and await database.fetch_one(shipment_events, shipment_events.c.id == key):
        return False
    await database.insert(shipment_events, {
        "id": key, "shipment_id": shipment["id"], "source_status": source, "internal_status": status,
        "note": note, "evidence_urls": evidence or [], "occurred_at": timestamp, "applied": apply,
    })
    if evidence:
        await attach_evidence_shipment(evidence, shipment["id"])
    if not apply:
        return False

    changes = {"status": status, "status_at": max(timestamp, shipment["status_at"])}
    if status == "delivered":
        changes["delivered_at"] = timestamp
    await database.update(shipments, changes, shipments.c.id == shipment["id"])
    order = await database.fetch_one(orders, orders.c.id == shipment["order_id"])
    if status in TERMINAL:
        await database.update(courier_tasks, {
            "status": "completed" if status == "delivered" else "closed", "completed_at": timestamp,
        }, courier_tasks.c.shipment_id == shipment["id"])
    if status == "lost_or_damaged":
        await database.insert(delivery_issues, {
            "id": generate_id(), "shipment_id": shipment["id"],
            "type": "damaged" if source == "damage" else "lost", "status": "open", "note": note,
            "evidence_urls": evidence or [], "created_at": utcnow(),
        })

    from app.api.orders import transition_order

    if status == "cancelled" and order["order_status"] in {"pending", "confirmed", "picking"}:
        await transition_order(order, OrderStatus.cancelled, order_actor, cancel_reason=note or None)
    elif status == "returned" and order["order_status"] in {"confirmed", "picking", "shipping"}:
        await transition_order(order, OrderStatus.returned, order_actor, approved_return=True)
    elif status not in {"pending_pickup", "cancelled"}:
        if order["order_status"] in {"confirmed", "picking"}:
            order = await transition_order(order, OrderStatus.shipping, order_actor)
        if status == "delivered" and order["order_status"] == "shipping":
            await transition_order(order, OrderStatus.delivered, order_actor)
    await notify(order["customer_id"], f"Vận đơn {shipment['tracking_code'] or shipment['id']} vừa cập nhật",
                 f"/tracking/{shipment['id']}")
    return True


async def cancel_for_order(order, actor, *, reason: str | None = None):
    shipment = await shipment_for_order(order["id"])
    if shipment is None:
        return False
    if shipment["status"] == "cancelled":
        return True
    if shipment["status"] not in PRE_PICKUP:
        raise HTTPException(409, "Vận đơn đang được tạo hoặc hàng đã được lấy")
    if shipment["carrier_code"]:
        await carrier(shipment["carrier_code"]).cancel(shipment["tracking_code"])
    await save_event(shipment, "cancelled", source="cancelled", note=reason or "", order_actor=actor)
    return True
