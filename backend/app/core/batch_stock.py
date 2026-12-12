"""Availability and order allocations for products selling from harvest batches."""

from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select

from app.core import database
from app.core.batch_tables import batches

VN_TIME = timezone(timedelta(hours=7))


def local_today():
    return datetime.now(VN_TIME).date()


def expiry_instant(day):
    if day == date.max:
        return datetime.combine(day, time.max, VN_TIME)
    return datetime.combine(day + timedelta(days=1), time.min, VN_TIME)


async def published_stock(product_ids):
    """An empty list means the product has published lots but no sellable stock."""
    by_product = defaultdict(list)
    ids = list(dict.fromkeys(product_ids))
    today = local_today()
    # SQL Server bounds the number of parameters in one statement.
    for start in range(0, len(ids), 1000):
        statement = select(
            batches.c.id, batches.c.product_id, batches.c.lot_code, batches.c.expires_on,
            batches.c.remaining_kg, batches.c.status, batches.c.ai_prediction_id,
            batches.c.revoked_at,
        ).where(batches.c.product_id.in_(ids[start:start + 1000]), batches.c.trace_token.is_not(None))
        statement = statement.order_by(batches.c.expires_on, batches.c.packed_at, batches.c.id)
        for row in (await database.execute(statement)).mappings():
            available = by_product[row["product_id"]]
            if (row["status"] == "published" and not row["revoked_at"]
                    and row["expires_on"] >= today and row["remaining_kg"] > 0):
                available.append(row)
    return by_product


async def with_batch_stock(products):
    stock = await published_stock(row["id"] for row in products)
    result = []
    for row in products:
        lots = stock.get(row["id"])
        if lots is not None:
            total = sum(lot["remaining_kg"] for lot in lots)
            row = {**row, "stock_quantity": int(total), "stock_kg": float(total), "batch_managed": True,
                   "expiry_date": expiry_instant(lots[0]["expires_on"]) if lots else None}
        result.append(row)
    return result


def allocate_batches(lots, quantity, product_name):
    remaining = Decimal(quantity)
    allocations = []
    for lot in lots:
        take = min(lot["remaining_kg"], remaining)
        allocations.append({
            "batch_id": lot["id"], "lot_code": lot["lot_code"], "quantity_kg": str(take),
            "expires_on": lot["expires_on"].isoformat(), "ai_result_id": lot["ai_prediction_id"],
        })
        remaining -= take
        if not remaining:
            return allocations
    raise HTTPException(409, f"Sản phẩm {product_name} không đủ tồn kho theo lô")


async def reserve_batches(allocations):
    for allocation in allocations:
        amount = Decimal(allocation["quantity_kg"])
        row = await database.fetch_one(batches, batches.c.id == allocation["batch_id"],
                                       batches.c.status == "published", batches.c.revoked_at.is_(None),
                                       batches.c.expires_on >= local_today(), batches.c.remaining_kg >= amount)
        if not row:
            raise HTTPException(409, "Lô hàng vừa thay đổi. Hãy kiểm tra lại giỏ hàng")
        remaining = row["remaining_kg"] - amount
        await database.update(batches, {"remaining_kg": remaining, "status": "published" if remaining else "sold_out"},
                              batches.c.id == row["id"])


async def restore_batches(allocations):
    for allocation in allocations:
        amount = Decimal(allocation["quantity_kg"])
        row = await database.fetch_one(batches, batches.c.id == allocation["batch_id"])
        if row:
            changes = {"remaining_kg": row["remaining_kg"] + amount}
            if row["status"] == "sold_out":
                changes["status"] = "published"
            await database.update(batches, changes, batches.c.id == row["id"])
