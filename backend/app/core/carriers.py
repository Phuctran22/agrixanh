"""Carrier operations used by routing and fulfillment."""

from datetime import datetime, timezone
from math import ceil
from typing import Protocol

import httpx
from fastapi import HTTPException

from app.core.config import settings
from app.core.shipping_directory import list_provinces, list_wards


class Carrier(Protocol):
    async def quote(self, context: dict) -> tuple[int, int]: ...
    async def create(self, context: dict, reference: str, cod: int) -> str: ...
    async def cancel(self, tracking: str) -> None: ...
    async def track(self, tracking: str) -> dict: ...
    async def retry(self, tracking: str) -> None: ...
    async def return_to_sender(self, tracking: str) -> None: ...


def ghn_ready():
    return bool(settings.GHN_TOKEN and settings.GHN_SHOP_ID > 0)


class GHN:
    async def request(self, path, *, payload=None, params=None):
        host = "dev-online-gateway.ghn.vn" if settings.GHN_ENV == "staging" else "online-gateway.ghn.vn"
        try:
            async with httpx.AsyncClient(timeout=6) as client:
                response = await client.request(
                    "POST" if payload is not None else "GET",
                    f"https://{host}/shiip/public-api/{path}",
                    headers={"Token": settings.GHN_TOKEN, "ShopId": str(settings.GHN_SHOP_ID)},
                    json=payload, params=params,
                )
            body = response.json()
            if not isinstance(body, dict):
                raise ValueError("invalid GHN envelope")
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(502, "Không nhận được phản hồi hợp lệ từ GHN") from exc
        if not response.is_success or body.get("code") != 200:
            if response.status_code in {400, 404, 422} and "route not found" in str(body.get("message", "")).lower():
                raise HTTPException(422, "GHN chưa phục vụ tuyến này")
            raise HTTPException(502, "GHN từ chối yêu cầu. Kiểm tra cấu hình hoặc thử lại")
        return body.get("data")

    @staticmethod
    def payload(context, cod):
        parcel = context["parcel"]
        payload = {
            "payment_type_id": 1, "required_note": "CHOXEMHANGKHONGTHU",
            "cod_amount": cod, "service_type_id": 2 if parcel["weight"] < 20_000 else 5,
            **parcel, "items": context["items"],
        }
        for prefix, address in (("from", context["origin"]), ("to", context["destination"]),
                                ("return", context["origin"])):
            payload.update({
                f"is_new_{prefix}_address": True,
                f"{prefix}_name": address["recipient_name"],
                f"{prefix}_phone": address["phone"].replace("+84", "0", 1),
                f"{prefix}_address": address["address_line"],
                f"{prefix}_province_name": address["province"],
                f"{prefix}_ward_name": address["ward"],
            })
        return payload

    async def quote(self, context):
        data = await self.request("v2/shipping-order/preview", payload=self.payload(context, context["quote_cod"]))
        try:
            arrival = datetime.fromisoformat(data["expected_delivery_time"])
            fee = int(data["total_fee"])
            if fee < 0:
                raise ValueError
            return fee, max(1, ceil((arrival - datetime.now(timezone.utc)).total_seconds() / 3600))
        except (KeyError, TypeError, ValueError) as exc:
            raise HTTPException(502, "GHN chưa trả cước hoặc thời gian giao hợp lệ") from exc

    async def create(self, context, reference, cod):
        payload = self.payload(context, cod)
        payload["client_order_code"] = reference
        data = await self.request("v2/shipping-order/create", payload=payload)
        code = data.get("order_code") if isinstance(data, dict) else None
        if not code or len(code) > 64:
            raise HTTPException(502, "GHN chưa trả mã vận đơn")
        return code

    async def track(self, tracking):
        return await self.request("v2/shipping-order/detail", params={"order_code": tracking})

    async def switch(self, action, tracking):
        data = await self.request(f"v2/switch-status/{action}", payload={"order_codes": [tracking]})
        if not isinstance(data, list) or not any(
            row.get("order_code") == tracking and row.get("result") is True for row in data
        ):
            raise HTTPException(409, "GHN chưa chấp thuận thao tác cho vận đơn")

    async def cancel(self, tracking):
        try:
            await self.switch("cancel", tracking)
        except HTTPException:
            if (await self.track(tracking)).get("status") != "cancel":
                raise

    async def retry(self, tracking):
        await self.switch("storing", tracking)

    async def return_to_sender(self, tracking):
        await self.switch("return", tracking)


class DemoCarrier:
    async def quote(self, context):
        same_city = context["origin"]["province_code"] == context["destination"]["province_code"]
        weight = context["chargeable_weight_g"]
        return (25_000 if same_city else 35_000) + max(0, ceil(weight / 1000) - 1) * 4_000, 12 if same_city else 48

    async def create(self, context, reference, cod):
        return "DEMO-" + reference

    async def cancel(self, tracking):
        return None

    async def track(self, tracking):
        return {}

    async def retry(self, tracking):
        return None

    async def return_to_sender(self, tracking):
        return None


def carrier(code) -> Carrier:
    if code == "ghn" and ghn_ready():
        return GHN()
    if code == "demo" and settings.SHIPPING_DEMO:
        return DemoCarrier()
    raise HTTPException(503, "Đơn vị vận chuyển chưa được cấu hình")


async def locations(province_code=None):
    """Return the official 10-province directory directly without GHN or demo gating."""
    if province_code:
        return list_wards(province_code)
    return list_provinces()
