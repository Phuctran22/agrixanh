"""Persistence for checkout quotes and fulfillment."""

from sqlalchemy import JSON, BigInteger, Boolean, Column, ForeignKey, Index, Integer, LargeBinary, Table, UniqueConstraint, Unicode, text
from sqlalchemy.dialects.mssql import DATETIMEOFFSET

from app.core.tables import metadata


def key(name="id", **kwargs):
    return Column(name, Unicode(64), **kwargs)


product_shipping_profiles = Table(
    "product_shipping_profiles", metadata,
    Column("product_id", ForeignKey("dbo.products.id"), primary_key=True),
    Column("weight_g", Integer, nullable=False),
    Column("length_cm", Integer, nullable=False),
    Column("width_cm", Integer, nullable=False),
    Column("height_cm", Integer, nullable=False),
    Column("shelf_life_hours", Integer, nullable=False),
    Column("shipping_group", Unicode(20), nullable=False),
    Column("requires_cold", Boolean, nullable=False),
)

shipping_pickup_points = Table(
    "shipping_pickup_points", metadata,
    Column("seller_id", ForeignKey("dbo.users.id"), primary_key=True),
    Column("address", JSON, nullable=False),
    key("hub_id", nullable=True),
    Column("inbound_method", Unicode(24), nullable=False),
    Column("inbound_hours", Integer, nullable=False),
)

shipping_policies = Table(
    "shipping_policies", metadata,
    key(primary_key=True),
    Column("minimum_subtotal", Integer, nullable=False),
    Column("subsidy", Integer, nullable=False),
)

fleet_hubs = Table(
    "fleet_hubs", metadata,
    key(primary_key=True),
    Column("name", Unicode(180), nullable=False),
    Column("province_code", Unicode(32), nullable=False),
    Column("address", Unicode(300), nullable=False),
    Column("capacity_per_shift", Integer, nullable=False),
    Column("has_cold_storage", Boolean, nullable=False),
    Column("is_active", Boolean, nullable=False),
    Column("fee", Integer, nullable=False),
    Column("cold_surcharge", Integer, nullable=False),
    Column("eta_hours", Integer, nullable=False),
)

delivery_zones = Table(
    "delivery_zones", metadata,
    Column("hub_id", ForeignKey("dbo.fleet_hubs.id"), primary_key=True),
    Column("ward_code", Unicode(32), primary_key=True),
)

shipping_quotes = Table(
    "shipping_quotes", metadata,
    key(primary_key=True),
    Column("buyer_id", ForeignKey("dbo.users.id"), nullable=False),
    key("seller_id", nullable=False),
    Column("order_id", ForeignKey("dbo.orders.id")),
    Column("fingerprint", Unicode(64), nullable=False),
    Column("route", JSON, nullable=False),
    Column("fallback", JSON),
    Column("fee", Integer, nullable=False),
    Column("seller_subsidy", Integer, nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Column("expires_at", DATETIMEOFFSET, nullable=False),
    Index("ix_shipping_quotes_order", "order_id", unique=True, mssql_where=text("order_id IS NOT NULL")),
    Index("ix_shipping_quotes_expiry", "expires_at"),
)

shipments = Table(
    "shipments", metadata,
    key(primary_key=True),
    Column("order_id", ForeignKey("dbo.orders.id"), nullable=False, unique=True),
    key("seller_id", nullable=False),
    Column("fulfillment_type", Unicode(16), nullable=False),
    Column("carrier_code", Unicode(24)),
    Column("service_code", Unicode(40), nullable=False),
    key("hub_id", nullable=True),
    key("source_hub_id", nullable=True),
    Column("handover_method", Unicode(16), nullable=False, server_default="pickup"),
    Column("pickup_slot", Unicode(64), nullable=True),
    Column("tracking_code", Unicode(64)),
    Column("status", Unicode(24), nullable=False),
    Column("routing_reason", Unicode(48), nullable=False),
    Column("route", JSON, nullable=False),
    Column("fee", Integer, nullable=False),
    Column("cod_amount", Integer, nullable=False),
    Column("packaging_type", Unicode(24), nullable=False),
    Column("packaging_evidence", JSON, nullable=False),
    Column("retry_count", Integer, nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Column("status_at", DATETIMEOFFSET, nullable=False),
    Column("delivered_at", DATETIMEOFFSET),
    Index("ix_shipments_tracking", "carrier_code", "tracking_code", unique=True,
          mssql_where=text("carrier_code IS NOT NULL AND tracking_code IS NOT NULL")),
    Index("ix_shipments_hub_created", "hub_id", "created_at"),
)

shipment_events = Table(
    "shipment_events", metadata,
    key(primary_key=True),
    Column("shipment_id", ForeignKey("dbo.shipments.id"), nullable=False),
    Column("source_status", Unicode(48), nullable=False),
    Column("internal_status", Unicode(24), nullable=False),
    Column("note", Unicode(1500), nullable=False),
    Column("evidence_urls", JSON, nullable=False),
    Column("applied", Boolean, nullable=False),
    Column("occurred_at", DATETIMEOFFSET, nullable=False),
    Index("ix_shipment_events_timeline", "shipment_id", "occurred_at"),
)

delivery_issues = Table(
    "delivery_issues", metadata,
    key(primary_key=True),
    Column("shipment_id", ForeignKey("dbo.shipments.id"), nullable=False, index=True),
    key("reported_by", nullable=True),
    key("resolved_by", nullable=True),
    Column("type", Unicode(24), nullable=False),
    Column("status", Unicode(20), nullable=False),
    Column("note", Unicode(2000), nullable=False),
    Column("evidence_urls", JSON, nullable=False),
    Column("liable_party", Unicode(24)),
    Column("resolution", Unicode(2000)),
    Column("refund_amount", Integer),
    Column("refund_reference", Unicode(180)),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

couriers = Table(
    "couriers", metadata,
    Column("user_id", ForeignKey("dbo.users.id"), primary_key=True),
    Column("hub_id", ForeignKey("dbo.fleet_hubs.id"), nullable=False),
    Column("vehicle_type", Unicode(40), nullable=False),
    Column("status", Unicode(16), nullable=False),
)

courier_tasks = Table(
    "courier_tasks", metadata,
    key(primary_key=True),
    Column("shipment_id", ForeignKey("dbo.shipments.id"), nullable=False, unique=True),
    Column("courier_id", ForeignKey("dbo.couriers.user_id"), nullable=False, index=True),
    Column("type", Unicode(16), nullable=False),
    Column("status", Unicode(16), nullable=False),
    Column("assigned_at", DATETIMEOFFSET, nullable=False),
    Column("completed_at", DATETIMEOFFSET),
)

cod_remittances = Table(
    "cod_remittances", metadata,
    key(primary_key=True),
    Column("source", Unicode(64), nullable=False),
    Column("period", Unicode(80), nullable=False),
    Column("total_cod", BigInteger, nullable=False),
    Column("total_fee", BigInteger, nullable=False),
    Column("details", JSON, nullable=False),
    Column("status", Unicode(20), nullable=False),
    key("reconciled_by", nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    UniqueConstraint("source", "period"),
)

cod_remittance_items = Table(
    "cod_remittance_items", metadata,
    Column("shipment_id", ForeignKey("dbo.shipments.id"), primary_key=True),
    Column("remittance_id", ForeignKey("dbo.cod_remittances.id"), nullable=False),
)

courier_cash_handovers = Table(
    "courier_cash_handovers", metadata,
    key(primary_key=True),
    Column("courier_id", ForeignKey("dbo.couriers.user_id"), nullable=False),
    Column("hub_id", ForeignKey("dbo.fleet_hubs.id"), nullable=False),
    Column("shift_date", Unicode(10), nullable=False),
    Column("shipment_ids", JSON, nullable=False),
    Column("expected_cod", BigInteger, nullable=False),
    Column("handed_over", BigInteger, nullable=False),
    Column("status", Unicode(20), nullable=False),
    UniqueConstraint("courier_id", "hub_id", "shift_date"),
)

shipment_evidences = Table(
    "shipment_evidences", metadata,
    key(primary_key=True),
    Column("shipment_id", ForeignKey("dbo.shipments.id"), nullable=True, index=True),
    key("uploaded_by", nullable=False),
    Column("content_type", Unicode(64), nullable=False),
    Column("filename", Unicode(255), nullable=False),
    Column("data", LargeBinary, nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)
