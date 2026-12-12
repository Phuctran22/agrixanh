"""Discount codes for individual storefronts and the platform."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, Field

from app.core import database
from app.core.access import Principal, audit, require
from app.core.tables import coupons

router = APIRouter(prefix="/coupons", tags=["Coupons"])
COUPON_ACCESS = require("coupon.shop", "coupon.platform")


class CouponInput(BaseModel):
    code: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    percent: int = Field(ge=1, le=100)
    expires_at: AwareDatetime


def scope(actor: Principal):
    return coupons.c.seller_id.is_(None) if actor.has("coupon.platform") else coupons.c.seller_id == actor.id


async def calculate_discount(code: str | None, seller_id: str, subtotal: float):
    if not code:
        return 0.0
    row = await database.fetch_one(coupons, coupons.c.code == code.strip().upper())
    if (not row or not row["is_active"] or row["expires_at"] <= datetime.now(timezone.utc)
            or row["seller_id"] not in (None, seller_id)):
        raise HTTPException(422, "Mã giảm giá hết hạn hoặc không áp dụng cho gian hàng này")
    return round(subtotal * row["percent"] / 100, 2)


@router.get("")
async def list_coupons(actor: Principal = Depends(COUPON_ACCESS)):
    return {"items": await database.fetch_all(coupons, scope(actor), order_by=(coupons.c.code,))}


@router.post("", status_code=201)
@database.transactional
async def create_coupon(data: CouponInput, actor: Principal = Depends(COUPON_ACCESS)):
    code = data.code.upper()
    if data.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(422, "Ngày hết hạn phải sau thời điểm hiện tại")
    if await database.fetch_one(coupons, coupons.c.code == code):
        raise HTTPException(409, "Mã giảm giá đã tồn tại")
    item = {**data.model_dump(), "code": code, "is_active": True,
            "seller_id": None if actor.has("coupon.platform") else actor.id}
    await database.insert(coupons, item)
    await audit(actor, "coupon.create", "coupon", code)
    return item


@router.patch("/{code}")
@database.transactional
async def coupon_status(code: str, active: bool, actor: Principal = Depends(COUPON_ACCESS)):
    if not await database.update(coupons, {"is_active": active}, coupons.c.code == code.upper(), scope(actor)):
        raise HTTPException(404, "Không tìm thấy mã giảm giá")
    await audit(actor, "coupon.status", "coupon", code.upper())
    return {"is_active": active}
