"""Harvest batches, capture evidence and privacy-preserving trace scans."""

from sqlalchemy import CheckConstraint, Column, Date, ForeignKey, Index, LargeBinary, Numeric, Table, Unicode, text
from sqlalchemy.dialects.mssql import DATETIMEOFFSET

from app.core.tables import metadata


batches = Table(
    "batches", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("seller_id", ForeignKey("dbo.users.id"), nullable=False),
    Column("product_id", ForeignKey("dbo.products.id"), nullable=False),
    Column("product_name", Unicode(200), nullable=False),
    Column("lot_code", Unicode(32), nullable=False, unique=True),
    Column("region", Unicode(180)),
    Column("harvest_date", Date, nullable=False),
    Column("packed_at", DATETIMEOFFSET, nullable=False),
    Column("expires_on", Date, nullable=False),
    Column("quantity_kg", Numeric(12, 3), nullable=False),
    Column("remaining_kg", Numeric(12, 3), nullable=False),
    Column("status", Unicode(24), nullable=False),
    Column("ai_prediction_id", ForeignKey("dbo.ai_predictions.id")),
    Column("trace_token", Unicode(36)),
    Column("revoked_at", DATETIMEOFFSET),
    Column("reviewed_by", ForeignKey("dbo.users.id")),
    Column("reviewed_at", DATETIMEOFFSET),
    Column("review_reason", Unicode(1000)),
    CheckConstraint("quantity_kg > 0 AND remaining_kg >= 0 AND remaining_kg <= quantity_kg",
                    name="ck_batches_quantity"),
    Index("ix_batches_seller", "seller_id", "packed_at"),
    Index("ix_batches_stock", "product_id", "status", "expires_on"),
    Index("ux_batches_trace_token", "trace_token", unique=True, mssql_where=text("trace_token IS NOT NULL")),
)

capture_sessions = Table(
    "capture_sessions", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("seller_id", ForeignKey("dbo.users.id"), nullable=False),
    Column("batch_id", ForeignKey("dbo.batches.id"), nullable=False),
    Column("challenge_code", Unicode(4), nullable=False),
    Column("issued_at", DATETIMEOFFSET, nullable=False),
    Column("expires_at", DATETIMEOFFSET, nullable=False),
    Column("status", Unicode(20), nullable=False),
    Index("ix_capture_sessions_batch", "batch_id", "issued_at"),
)

batch_photos = Table(
    "batch_photos", metadata,
    Column("session_id", ForeignKey("dbo.capture_sessions.id"), primary_key=True),
    Column("angle", Unicode(12), primary_key=True),
    Column("image", LargeBinary, nullable=False),
    Column("mime_type", Unicode(32), nullable=False),
    Column("sha256", Unicode(64), nullable=False),
    Column("perceptual_hash", Unicode(16), nullable=False),
    Column("taken_at", DATETIMEOFFSET, nullable=False),
    Index("ix_batch_photos_sha256", "sha256"),
)

trace_scans = Table(
    "trace_scans", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("batch_id", ForeignKey("dbo.batches.id"), nullable=False),
    Column("scanned_at", DATETIMEOFFSET, nullable=False),
    Column("ip_hash", Unicode(64), nullable=False),
    Column("user_agent_hash", Unicode(64), nullable=False),
    Index("ix_trace_scans_batch", "batch_id", "scanned_at"),
)
