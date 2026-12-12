"""Quote and verify routes using server-side product and address data."""

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
from math import ceil
from uuid import uuid4

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import true

from app.core import database
from app.core.batch_stock import expiry_instant
from app.core.config import settings
from app.core.shipping_directory import (
    OUTSIDE_REGION_MESSAGE, get_province, get_ward, hub_id_for_province,
    inter_province_metrics, is_supported_province,
)
from app.core.shipping_tables import (
    delivery_zones, fleet_hubs, product_shipping_profiles, shipments, shipping_pickup_points, shipping_policies,
    shipping_quotes,
)
from app.core.tables import products, seller_profiles
from app.models.shipping import Destination

VN_TIME = timezone(timedelta(hours=7))
QUOTE_LIFETIME = timedelta(minutes=20)


def utcnow():
    return datetime.now(timezone.utc)


def group_items(items):
    groups = defaultdict(list)
    for row in items:
        groups[row["seller_id"]].append(row)
    return dict(sorted(groups.items()))


DESTINATION_FIELD_ERRORS = {
    "phone": "Số điện thoại không hợp lệ (cần 10 số bắt đầu bằng 0 hoặc +84, ví dụ: 0901234567)",
    "recipient_name": "Tên người nhận cần từ 2 đến 100 ký tự",
    "address_line": "Số nhà và tên đường cần từ 5 ký tự",
    "province_code": "Vui lòng chọn Tỉnh/thành và Phường/xã hợp lệ",
    "ward_code": "Vui lòng chọn Tỉnh/thành và Phường/xã hợp lệ",
}


def _format_destination_error(exc: ValidationError) -> str:
    messages: list[str] = []
    for err in exc.errors():
        loc = err.get("loc") or ()
        field = str(loc[-1]) if loc else ""
        msg = DESTINATION_FIELD_ERRORS.get(field)
        if msg and msg not in messages:
            messages.append(msg)
    return "; ".join(messages) if messages else "Hãy chọn tỉnh, xã/phường và nhập đủ thông tin giao hàng"


def destination(value):
    try:
        return Destination.model_validate(value).model_dump()
    except ValidationError as exc:
        raise HTTPException(422, _format_destination_error(exc)) from exc


async def canonical_address(value):
    address = destination(value)
    province = get_province(address["province_code"])
    if province is None:
        raise HTTPException(422, OUTSIDE_REGION_MESSAGE)
    ward = get_ward(province["code"], address["ward_code"])
    if ward is None:
        raise HTTPException(422, "Xã/phường không thuộc tỉnh/thành đã chọn")
    return {
        **address,
        "province": province["name"],
        "ward": ward["name"],
        "district": ward["district"],
        "full_text": ", ".join((address["address_line"], ward["name"], province["name"])),
    }


def _address_fingerprint_key(address: dict) -> dict:
    return {
        "recipient_name": address["recipient_name"],
        "phone": address["phone"],
        "address_line": address["address_line"],
        "province_code": address["province_code"],
        "ward_code": address["ward_code"],
    }


def fingerprint(items, address, payment):
    values = []
    for item in items:
        value = (item["product_id"], item["quantity"], item["unit_price"])
        if allocations := item.get("batch_allocations"):
            value += ([(lot["batch_id"], lot["quantity_kg"]) for lot in allocations],)
        values.append(value)
    return sha256(json.dumps([sorted(values), _address_fingerprint_key(address), payment], sort_keys=True).encode()).hexdigest()


def remaining_hours(eta):
    return (datetime.fromisoformat(eta) - utcnow()).total_seconds() / 3600


def shift_bounds(now):
    local = now.astimezone(VN_TIME)
    start = local.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=1)


async def available_hub(hub_id, address, cold):
    if not hub_id:
        return None
    hub = await database.fetch_one(fleet_hubs, fleet_hubs.c.id == hub_id, fleet_hubs.c.is_active == true())
    if not hub or hub["province_code"] != address["province_code"] or (cold and not hub["has_cold_storage"]):
        return None
    if not await database.fetch_one(delivery_zones, delivery_zones.c.hub_id == hub_id,
                                    delivery_zones.c.ward_code == address["ward_code"]):
        return None
    start, end = shift_bounds(utcnow())
    used = await database.count(
        shipments, shipments.c.hub_id == hub_id, shipments.c.created_at >= start, shipments.c.created_at < end,
        shipments.c.status != "cancelled",
    )
    return hub if used < hub["capacity_per_shift"] else None


async def find_active_hub(province_code, address, cold):
    default_id = hub_id_for_province(province_code)
    preferred = await available_hub(default_id, address, cold)
    if preferred:
        return preferred
    candidates = await database.fetch_all(
        fleet_hubs,
        fleet_hubs.c.province_code == province_code,
        fleet_hubs.c.is_active == true(),
        order_by=(fleet_hubs.c.id,),
    )
    for row in candidates:
        if row["id"] == default_id:
            continue
        hub = await available_hub(row["id"], address, cold)
        if hub:
            return hub
    return None


async def build_context(items, address, pickup, payment):
    ids = [item["product_id"] for item in items]
    profiles = {row["product_id"]: row for row in await database.fetch_all(
        product_shipping_profiles, product_shipping_profiles.c.product_id.in_(ids),
    )}
    catalog = {row["id"]: row for row in await database.fetch_all(products, products.c.id.in_(ids))}
    expires_at = utcnow() + timedelta(days=365)
    contents = []
    cold = False
    groups = set()
    for item in items:
        product = catalog[item["product_id"]]
        profile = profiles.get(product["id"])
        if not profile:
            if not settings.SHIPPING_DEMO:
                raise HTTPException(422, f"Nhà vườn chưa khai báo quy cách giao hàng cho {product['name']}")
            profile = {"weight_g": 1000 if item["unit"] == "kg" else 500,
                       "length_cm": 20, "width_cm": 14, "height_cm": 10,
                       "shelf_life_hours": 72, "shipping_group": "durable", "requires_cold": False}
        groups.add(profile["shipping_group"])
        cold |= profile["requires_cold"]
        expiry = utcnow() + timedelta(hours=profile["shelf_life_hours"])
        if allocations := item.get("batch_allocations"):
            earliest = min(date.fromisoformat(lot["expires_on"]) for lot in allocations)
            expiry = min(expiry, expiry_instant(earliest))
        elif product["expiry_date"]:
            expiry = min(expiry, product["expiry_date"])
        expires_at = min(expires_at, expiry)
        contents.append({
            "code": product["id"], "name": product["name"][:512], "quantity": item["quantity"],
            "price": round(item["unit_price"]), "weight": profile["weight_g"],
            "length": profile["length_cm"], "width": profile["width_cm"], "height": profile["height_cm"],
        })
    parcel = {
        "weight": sum(row["weight"] * row["quantity"] for row in contents),
        "length": max(row["length"] for row in contents),
        "width": max(row["width"] for row in contents),
        "height": sum(row["height"] * row["quantity"] for row in contents),
    }
    volumetric = ceil(parcel["length"] * parcel["width"] * parcel["height"] / 5)
    subtotal = round(sum(item["unit_price"] * item["quantity"] for item in items))
    return {"parcel": parcel, "chargeable_weight_g": max(parcel["weight"], volumetric), "items": contents,
            "origin": pickup["address"], "destination": address, "expires_at": expires_at.isoformat(),
            "cold": cold, "groups": sorted(groups), "quote_cod": subtotal if payment == "cod" else 0,
            "inbound_method": pickup["inbound_method"], "inbound_hours": pickup["inbound_hours"]}


async def offers_for(seller_id, items, address, payment, tier_perks):
    pickup = await database.fetch_one(shipping_pickup_points, shipping_pickup_points.c.seller_id == seller_id)
    shop = await database.fetch_one(seller_profiles, seller_profiles.c.user_id == seller_id)
    name = shop["farm_name"] if shop else seller_id
    if not pickup:
        raise HTTPException(422, f"{name} chưa cấu hình địa chỉ lấy hàng")
    src_province = pickup["address"].get("province_code")
    dst_province = address.get("province_code")
    if not is_supported_province(src_province) or not is_supported_province(dst_province):
        raise HTTPException(422, OUTSIDE_REGION_MESSAGE)
    context = await build_context(items, address, pickup, payment)
    hours = remaining_hours(context["expires_at"])
    options = []
    if src_province == dst_province:
        hub = (
            await available_hub(pickup["hub_id"], address, context["cold"])
            if pickup.get("hub_id")
            else await find_active_hub(dst_province, address, context["cold"])
        )
        if hub and hub["eta_hours"] + pickup["inbound_hours"] <= hours:
            options.append({
                "fulfillment_type": "own_fleet", "carrier_code": None, "service_code": "local",
                "name": f"Đội giao AgriXanh · {hub['name']}", "hub_id": hub["id"], "source_hub_id": hub["id"],
                "reason": "hub_available",
                "cost": hub["fee"] + (hub["cold_surcharge"] if context["cold"] else 0),
                "eta_hours": hub["eta_hours"] + pickup["inbound_hours"], "context": context,
            })
    else:
        src_hub = await database.fetch_one(
            fleet_hubs,
            fleet_hubs.c.id == pickup["hub_id"],
            fleet_hubs.c.province_code == src_province,
            fleet_hubs.c.is_active == true(),
        ) if pickup.get("hub_id") else await database.fetch_one(
            fleet_hubs,
            fleet_hubs.c.province_code == src_province,
            fleet_hubs.c.is_active == true(),
        )
        dest_hub = await find_active_hub(dst_province, address, context["cold"])
        if src_hub and dest_hub:
            linehaul_fee, transit_hours = inter_province_metrics(src_province, dst_province)
            total_eta = dest_hub["eta_hours"] + transit_hours + pickup["inbound_hours"]
            if total_eta <= hours:
                src_name = get_province(src_province)["name"]
                dst_name = get_province(dst_province)["name"]
                options.append({
                    "fulfillment_type": "own_fleet", "carrier_code": None, "service_code": "inter_province",
                    "name": f"Đội giao AgriXanh · Liên tỉnh ({src_name} → {dst_name})",
                    "hub_id": dest_hub["id"], "source_hub_id": src_hub["id"], "reason": "inter_hub_route",
                    "cost": dest_hub["fee"] + (dest_hub["cold_surcharge"] if context["cold"] else 0) + linehaul_fee,
                    "eta_hours": total_eta, "context": context,
                })
    if not options:
        raise HTTPException(422, f"{name}: chưa có tuyến đội giao AgriXanh phù hợp với xã/phường, công suất hub, hạn sử dụng hoặc yêu cầu giữ lạnh")
    subtotal = sum(item["quantity"] * item["unit_price"] for item in items)
    policies = {row["id"]: row for row in await database.fetch_all(
        shipping_policies, shipping_policies.c.id.in_([seller_id, "platform"]),
    )}
    platform = policies.get("platform", {"minimum_subtotal": 300_000, "subsidy": 1_000_000_000})
    shop_policy = policies.get(seller_id)
    # Preserve the platform's existing loyalty and minimum-order shipping benefits.
    for option in options:
        cost = option["cost"]
        platform_subsidy = min(cost, platform["subsidy"]) if subtotal >= platform["minimum_subtotal"] else 0
        if tier_perks.get("free_shipping"):
            platform_subsidy = cost
        seller_subsidy = min(cost - platform_subsidy, shop_policy["subsidy"]) if (
            shop_policy and subtotal >= shop_policy["minimum_subtotal"]
        ) else 0
        option.update(fee=cost - platform_subsidy - seller_subsidy, seller_subsidy=seller_subsidy)
    return name, options


async def save_quotes(buyer_id, items, address, payment, tier_perks):
    groups = group_items(items)
    rows = []
    result = []
    now = utcnow()
    for seller_id, products_for_seller in groups.items():
        name, options = await offers_for(seller_id, products_for_seller, address, payment, tier_perks)
        fallback = next((route for route in options if route["fulfillment_type"] == "carrier"), None)
        customer_options = []
        for route in options:
            quote_id = uuid4().hex
            has_fallback = route["fulfillment_type"] == "own_fleet" and fallback
            rows.append({
                "id": quote_id, "buyer_id": buyer_id, "seller_id": seller_id, "route": route,
                "fingerprint": fingerprint(products_for_seller, destination(address), payment),
                "fee": route["fee"], "seller_subsidy": route["seller_subsidy"],
                "fallback": fallback if has_fallback else None, "created_at": now, "expires_at": now + QUOTE_LIFETIME,
            })
            customer_options.append({
                "id": quote_id, "name": route["name"], "fee": route["fee"], "eta_hours": route["eta_hours"],
                "fallback_eta_hours": fallback["eta_hours"] if has_fallback else None,
                "chargeable_weight_g": route["context"]["chargeable_weight_g"],
            })
        result.append({"seller_id": seller_id, "seller_name": name, "options": customer_options})
    async with database.transaction():
        await database.delete(shipping_quotes, shipping_quotes.c.order_id.is_(None),
                              shipping_quotes.c.expires_at < now)
        await database.execute(shipping_quotes.insert().values(rows))
    return {"groups": result, "expires_at": now + QUOTE_LIFETIME}


async def selected_quotes(ids, buyer_id, items_by_seller, address, payment):
    if len(set(ids)) != len(ids) or len(ids) != len(items_by_seller) or any(len(id_) > 64 for id_ in ids):
        raise HTTPException(422, "Hãy chọn dịch vụ giao hàng cho từng nhà vườn")
    rows = await database.fetch_all(shipping_quotes, shipping_quotes.c.id.in_(ids),
                                    shipping_quotes.c.buyer_id == buyer_id)
    by_seller = {row["seller_id"]: row for row in rows}
    if set(by_seller) != set(items_by_seller):
        raise HTTPException(409, "Báo giá không còn phù hợp. Hãy tính lại phí giao hàng")
    for seller_id, row in by_seller.items():
        if row["fingerprint"] != fingerprint(items_by_seller[seller_id], destination(address), payment):
            raise HTTPException(409, "Giỏ hàng, thanh toán hoặc địa chỉ đã thay đổi. Hãy tính lại phí giao hàng")
        if not row["order_id"] and row["expires_at"] <= utcnow():
            raise HTTPException(409, "Báo giá đã hết hạn. Hãy tính lại phí giao hàng")
    return by_seller


async def route_at_confirmation(quote):
    route = quote["route"]
    context = route["context"]
    if route["hub_id"] and not await available_hub(route["hub_id"], context["destination"], context["cold"]):
        route = quote["fallback"]
        if not route:
            raise HTTPException(409, "Hub đã kín hoặc ngừng phục vụ và tuyến này chưa có dịch vụ dự phòng")
        route = {**route, "reason": "hub_unavailable_fallback"}
    if route["eta_hours"] > remaining_hours(context["expires_at"]):
        raise HTTPException(409, "Tuyến giao hiện không kịp hạn dùng của nông sản")
    if route["carrier_code"] == "ghn" and "fresh" in context["groups"] and not settings.GHN_ACCEPTS_FRESH:
        raise HTTPException(409, "GHN hiện chưa nhận nhóm hàng tươi của vận đơn")
    return route
