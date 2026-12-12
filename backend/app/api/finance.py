"""Storefront settlement and manual payout recording."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select

from app.core import database
from app.core.access import Principal, audit, notify, require
from app.core.tables import finance_settings, orders, seller_profiles, users, withdrawals
from app.core.shipping_tables import cod_remittance_items, delivery_issues, shipments, shipping_quotes
from app.utils.helpers import generate_id

router = APIRouter(prefix="/finance", tags=["Finance"])
SELLER = require("finance.shop")
ADMIN = require("finance.platform")


class CommissionInput(BaseModel):
    percent: float = Field(ge=0, le=100, allow_inf_nan=False)


class WithdrawalInput(BaseModel):
    amount: int = Field(gt=0, le=1_000_000_000_000)


class WithdrawalDecision(BaseModel):
    status: Literal["paid", "rejected"]
    reference: str = Field(default="", max_length=180)


async def commission_rate():
    row = await database.fetch_one(finance_settings, finance_settings.c.key == "commission_percent")
    return row["value"] if row else 0.0


async def settlement(seller_id: str):
    earned_query = select(func.coalesce(func.sum(
        orders.c.total_amount - func.coalesce(orders.c.shipping_fee, 0) - func.coalesce(orders.c.platform_fee, 0)
        - func.coalesce(shipping_quotes.c.seller_subsidy, 0),
    ), 0)).select_from(
        orders.outerjoin(shipping_quotes, orders.c.id == shipping_quotes.c.order_id)
        .outerjoin(shipments, orders.c.id == shipments.c.order_id)
        .outerjoin(cod_remittance_items, shipments.c.id == cod_remittance_items.c.shipment_id),
    ).where(
        orders.c.seller_id == seller_id, orders.c.order_status == "delivered", orders.c.payment_status == "paid",
        or_(orders.c.checkout_id.is_(None), orders.c.payment_method != "cod",
            cod_remittance_items.c.shipment_id.is_not(None), shipments.c.cod_amount == 0),
    )
    refunds_query = select(func.coalesce(func.sum(delivery_issues.c.refund_amount), 0)).select_from(
        shipments.join(delivery_issues).join(orders),
    ).where(shipments.c.seller_id == seller_id, delivery_issues.c.status == "resolved",
            delivery_issues.c.liable_party == "seller", orders.c.order_status == "delivered")
    used_query = select(func.coalesce(func.sum(withdrawals.c.amount), 0)).where(
        withdrawals.c.seller_id == seller_id, withdrawals.c.status.in_(("pending", "paid")),
    )
    earned = (await database.execute(earned_query)).scalar_one() - (await database.execute(refunds_query)).scalar_one()
    used = (await database.execute(used_query)).scalar_one()
    return {"earned": round(earned, 2), "allocated": round(used, 2), "available": round(earned - used, 2)}


@router.get("/settlement")
async def own_settlement(actor: Principal = Depends(SELLER)):
    return {**await settlement(actor.id), "items": await database.fetch_all(
        withdrawals, withdrawals.c.seller_id == actor.id, order_by=(withdrawals.c.created_at.desc(),), limit=100,
    )}


@router.get("/withdrawals")
async def platform_withdrawals(actor: Principal = Depends(ADMIN)):
    rows = await database.fetch_all(
        withdrawals, order_by=(withdrawals.c.created_at.desc(),), limit=100,
    )
    seller_ids = {row["seller_id"] for row in rows if row.get("seller_id")}
    farms_by_id = {}
    users_by_id = {}
    if seller_ids:
        farm_rows = await database.fetch_all(
            seller_profiles, seller_profiles.c.user_id.in_(seller_ids),
        )
        farms_by_id = {f["user_id"]: f for f in farm_rows}
        user_rows = await database.fetch_all(
            users, users.c.id.in_(seller_ids),
        )
        users_by_id = {u["id"]: u for u in user_rows}

    items = []
    for row in rows:
        sid = row.get("seller_id")
        farm = farms_by_id.get(sid) or {}
        user = users_by_id.get(sid) or {}
        items.append({
            **row,
            "farm_name": farm.get("farm_name") or "",
            "farm_region": farm.get("region") or "",
            "seller_name": user.get("full_name") or "",
        })
    return {"percent": await commission_rate(), "items": items}


@router.put("/commission")
@database.transactional
async def set_commission(data: CommissionInput, actor: Principal = Depends(ADMIN)):
    key = "commission_percent"
    if not await database.update(finance_settings, {"value": data.percent}, finance_settings.c.key == key):
        await database.insert(finance_settings, {"key": key, "value": data.percent})
    await audit(actor, "finance.commission", "finance", key)
    return {"percent": data.percent}


@router.post("/withdrawals", status_code=201)
@database.transactional
async def request_withdrawal(data: WithdrawalInput, actor: Principal = Depends(SELLER)):
    volume = await settlement(actor.id)
    if data.amount > volume["available"]:
        raise HTTPException(409, "Số tiền yêu cầu vượt số dư đối soát")
    row = {"id": generate_id(), "seller_id": actor.id, "amount": data.amount,
           "status": "pending", "created_at": datetime.now(timezone.utc)}
    await database.insert(withdrawals, row)
    await audit(actor, "finance.withdrawal", "withdrawal", row["id"])
    return row


@router.patch("/withdrawals/{withdrawal_id}")
@database.transactional
async def decide_withdrawal(withdrawal_id: str, data: WithdrawalDecision, actor: Principal = Depends(ADMIN)):
    row = await database.fetch_one(withdrawals, withdrawals.c.id == withdrawal_id, withdrawals.c.status == "pending")
    if not row:
        raise HTTPException(404, "Không tìm thấy yêu cầu chờ xử lý")
    if data.status == "paid":
        if not data.reference.strip():
            raise HTTPException(422, "Cần mã giao dịch đã chuyển tiền")
        if (await settlement(row["seller_id"]))["available"] < 0:
            raise HTTPException(409, "Số dư thay đổi sau khi đối soát. Kiểm tra các đơn đổi trả")
    await database.update(withdrawals, {"status": data.status, "payout_reference": data.reference.strip() or None,
                                      "reviewed_by": actor.id, "reviewed_at": datetime.now(timezone.utc)},
                          withdrawals.c.id == withdrawal_id)
    await notify(row["seller_id"], "Yêu cầu rút tiền đã được xử lý", "/seller/finance")
    await audit(actor, f"finance.{data.status}", "withdrawal", withdrawal_id)
    return {"status": data.status}
