"""Shared inventory ledger helpers for recording stock movements."""
from datetime import datetime, timezone

from app.core import database
from app.core.tables import inventory_movements
from app.utils.helpers import generate_id


async def record_inventory_movement(
    *,
    product_id: str,
    seller_id: str,
    actor_id: str,
    movement_type: str,
    delta: int,
    stock_before: int,
    stock_after: int,
    status: str = "applied",
    new_expiry_date: datetime | None = None,
    ai_prediction_id: str | None = None,
    ref_id: str | None = None,
    note: str | None = None,
    review_note: str | None = None,
    reviewed_by: str | None = None,
    reviewed_at: datetime | None = None,
    created_at: datetime | None = None,
    movement_id: str | None = None,
) -> dict:
    """Insert a movement entry into dbo.inventory_movements inside the active transaction."""
    row = {
        "id": movement_id or f"inv_{generate_id()}",
        "product_id": product_id,
        "seller_id": seller_id or "",
        "actor_id": actor_id,
        "movement_type": movement_type,
        "status": status,
        "delta": int(delta),
        "stock_before": int(stock_before),
        "stock_after": int(stock_after),
        "new_expiry_date": new_expiry_date,
        "ai_prediction_id": ai_prediction_id,
        "ref_id": ref_id,
        "note": note[:500] if note else None,
        "review_note": review_note[:500] if review_note else None,
        "reviewed_by": reviewed_by,
        "reviewed_at": reviewed_at,
        "created_at": created_at or datetime.now(timezone.utc),
    }
    await database.insert(inventory_movements, row)
    return row
