"""SQL Server tables used by the AgriXanh API."""

from sqlalchemy import (
    JSON, Boolean, Column, Float, ForeignKey, Index, Integer, MetaData, Table, Unicode, LargeBinary,
)
from sqlalchemy.dialects.mssql import DATETIMEOFFSET

metadata = MetaData(schema="dbo")

users = Table(
    "users", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("email", Unicode(320), nullable=False, unique=True),
    Column("full_name", Unicode, nullable=False),
    Column("phone", Unicode),
    Column("address", Unicode),
    Column("role", Unicode(20), nullable=False),
    Column("hashed_password", Unicode(255), nullable=False),
    Column("is_active", Boolean, nullable=False),
    Column("birth_date", Unicode),
    Column("avatar_url", Unicode),
    Column("password_changed_at", DATETIMEOFFSET),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

products = Table(
    "products", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("name", Unicode, nullable=False),
    Column("description", Unicode),
    Column("price", Float, nullable=False),
    Column("unit", Unicode),
    Column("category", Unicode),
    Column("origin", Unicode),
    Column("farm_name", Unicode),
    Column("farm", Unicode),
    Column("image_url", Unicode),
    Column("seller_id", Unicode(64)),
    Column("stock_quantity", Integer, nullable=False),
    Column("min_stock_threshold", Integer, nullable=False, server_default="10"),
    Column("sold_count", Integer, nullable=False),
    Column("rating", Float, nullable=False),
    Column("ai_quality", Unicode),
    Column("ai_details", Unicode),
    Column("ai_color", Unicode),
    Column("ai_shape", Unicode),
    Column("ai_surface", Unicode),
    Column("ai_confidence", Float),
    Column("freshness_score", Float),
    Column("status", Unicode(24), nullable=False, server_default="published"),
    Column("season", Unicode(100)),
    Column("ai_result_id", Unicode(64)),
    Column("expiry_date", DATETIMEOFFSET),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

categories = Table(
    "categories", metadata,
    Column("name", Unicode(200), primary_key=True),
)

orders = Table(
    "orders", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("customer_id", Unicode(64), nullable=False),
    Column("customer_name", Unicode),
    Column("phone", Unicode),
    Column("seller_id", Unicode(64)),
    Column("items", JSON, nullable=False),
    Column("shipping_address", JSON, nullable=False),
    Column("subtotal", Float),
    Column("discount_amount", Float),
    Column("points_used", Integer),
    Column("coupon_code", Unicode(40)),
    Column("checkout_id", Unicode(64)),
    Column("platform_fee", Float),
    Column("shipping_fee", Float),
    Column("total_amount", Float, nullable=False),
    Column("payment_method", Unicode(20), nullable=False),
    Column("payment_status", Unicode(20), nullable=False),
    Column("order_status", Unicode(20), nullable=False),
    Column("cancel_reason", Unicode(500), nullable=True),
    Column("note", Unicode),
    Column("points_awarded", Boolean),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Column("updated_at", DATETIMEOFFSET, nullable=False),
    Index("ix_orders_customer_created", "customer_id", "created_at"),
    Index("ix_orders_seller_created", "seller_id", "created_at"),
)

payments = Table(
    "payments", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("order_id", Unicode(64), nullable=False),
    Column("amount", Float, nullable=False),
    Column("method", Unicode(20), nullable=False),
    Column("status", Unicode(20), nullable=False),
    Column("transaction_id", Unicode),
    Column("payment_url", Unicode),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

addresses = Table(
    "addresses", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("user_id", Unicode(64), nullable=False, index=True),
    Column("recipient_name", Unicode, nullable=False),
    Column("phone", Unicode, nullable=False),
    Column("address_line", Unicode, nullable=False),
    Column("ward", Unicode),
    Column("district", Unicode),
    Column("province", Unicode),
    Column("province_code", Unicode(32)),
    Column("ward_code", Unicode(32)),
    Column("latitude", Float),
    Column("longitude", Float),
    Column("is_default", Boolean, nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

loyalty_profiles = Table(
    "loyalty_profiles", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("user_id", Unicode(64), nullable=False, unique=True),
    Column("total_points", Integer, nullable=False),
    Column("total_spent", Float, nullable=False),
    Column("tier", Unicode(20), nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

loyalty_transactions = Table(
    "loyalty_transactions", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("user_id", Unicode(64), nullable=False),
    Column("source", Unicode(20), nullable=False),
    Column("points", Integer, nullable=False),
    Column("ref_id", Unicode),
    Column("note", Unicode),
    Column("balance_after", Integer, nullable=False),
    Column("expires_at", DATETIMEOFFSET),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Index("ix_loyalty_transactions_user_created", "user_id", "created_at"),
)

roles = Table(
    "roles", metadata,
    Column("code", Unicode(20), primary_key=True),
    Column("name", Unicode(80), nullable=False),
)

permissions = Table(
    "permissions", metadata,
    Column("code", Unicode(80), primary_key=True),
    Column("module", Unicode(40), nullable=False),
)

user_roles = Table(
    "user_roles", metadata,
    Column("user_id", ForeignKey("dbo.users.id"), primary_key=True),
    Column("role_code", ForeignKey("dbo.roles.code"), primary_key=True),
    Column("assigned_at", DATETIMEOFFSET, nullable=False),
)

role_permissions = Table(
    "role_permissions", metadata,
    Column("role_code", ForeignKey("dbo.roles.code"), primary_key=True),
    Column("permission_code", ForeignKey("dbo.permissions.code"), primary_key=True),
)

seller_profiles = Table(
    "seller_profiles", metadata,
    Column("user_id", ForeignKey("dbo.users.id"), primary_key=True),
    Column("farm_name", Unicode(180), nullable=False),
    Column("region", Unicode(180), nullable=False),
    Column("description", Unicode, nullable=False),
    Column("image_url", Unicode),
    Column("status", Unicode(20), nullable=False),
    Column("submitted_at", DATETIMEOFFSET, nullable=False),
    Column("reviewed_by", ForeignKey("dbo.users.id")),
    Column("reviewed_at", DATETIMEOFFSET),
    Column("reject_reason", Unicode),
    Column("trust_score", Float, nullable=True, server_default="100"),
    Column("mismatch_strikes", Integer, nullable=True, server_default="0"),
    Column("ai_auto_approve_revoked", Boolean, nullable=True, server_default="0"),
    Column("ai_auto_approve_revoked_reason", Unicode(500), nullable=True),
    Column("ai_auto_approve_revoked_at", DATETIMEOFFSET, nullable=True),
)

seller_documents = Table(
    "seller_documents", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("seller_id", ForeignKey("dbo.seller_profiles.user_id"), nullable=False, index=True),
    Column("doc_type", Unicode(24), nullable=False),
    Column("filename", Unicode(220), nullable=False),
    Column("mime_type", Unicode(60), nullable=False),
    Column("file_data", LargeBinary, nullable=False),
    Column("uploaded_at", DATETIMEOFFSET, nullable=False),
)

audit_logs = Table(
    "audit_logs", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("user_id", ForeignKey("dbo.users.id"), nullable=False),
    Column("action", Unicode(80), nullable=False),
    Column("entity", Unicode(40), nullable=False),
    Column("entity_id", Unicode(200), nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False, index=True),
)

ai_predictions = Table(
    "ai_predictions", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("created_by", ForeignKey("dbo.users.id"), nullable=False, index=True),
    Column("product_id", ForeignKey("dbo.products.id"), index=True),
    Column("image", LargeBinary, nullable=False),
    Column("mime_type", Unicode(32), nullable=False),
    Column("result", JSON, nullable=False),
    Column("needs_review", Boolean, nullable=False),
    Column("final_label", Unicode(100)),
    Column("prev_hash", Unicode(64), nullable=True),
    Column("record_hash", Unicode(64), nullable=True, index=True),
    Column("image_sha256", Unicode(64), nullable=True),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

ai_disputes = Table(
    "ai_disputes", metadata,
    Column("prediction_id", ForeignKey("dbo.ai_predictions.id"), primary_key=True),
    Column("raised_by", ForeignKey("dbo.users.id"), nullable=False),
    Column("reason", Unicode, nullable=False),
    Column("resolved_by", ForeignKey("dbo.users.id")),
    Column("resolved_at", DATETIMEOFFSET),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

ai_settings = Table(
    "ai_settings", metadata,
    Column("key", Unicode(40), primary_key=True),
    Column("value", JSON, nullable=False),
)

ai_labels = Table(
    "ai_labels", metadata,
    Column("category", ForeignKey("dbo.categories.name"), primary_key=True),
    Column("code", Unicode(30), primary_key=True),
    Column("name", Unicode(100), nullable=False),
    Column("criteria", Unicode, nullable=False),
)

order_requests = Table(
    "order_requests", metadata,
    Column("order_id", ForeignKey("dbo.orders.id"), primary_key=True),
    Column("kind", Unicode(20), primary_key=True),
    Column("reason", Unicode, nullable=False),
    Column("status", Unicode(20), nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Column("resolved_at", DATETIMEOFFSET),
    Column("resolved_by", ForeignKey("dbo.users.id")),
)

coupons = Table(
    "coupons", metadata,
    Column("code", Unicode(40), primary_key=True),
    Column("seller_id", ForeignKey("dbo.users.id")),
    Column("percent", Integer, nullable=False),
    Column("expires_at", DATETIMEOFFSET, nullable=False),
    Column("is_active", Boolean, nullable=False),
)

favorites = Table(
    "favorites", metadata,
    Column("user_id", ForeignKey("dbo.users.id"), primary_key=True),
    Column("product_id", ForeignKey("dbo.products.id"), primary_key=True),
)

seller_follows = Table(
    "seller_follows", metadata,
    Column("user_id", ForeignKey("dbo.users.id"), primary_key=True),
    Column("seller_id", ForeignKey("dbo.seller_profiles.user_id"), primary_key=True),
)

reviews = Table(
    "reviews", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("order_id", ForeignKey("dbo.orders.id"), nullable=False),
    Column("product_id", ForeignKey("dbo.products.id"), nullable=False, index=True),
    Column("buyer_id", ForeignKey("dbo.users.id"), nullable=False),
    Column("rating", Integer, nullable=False),
    Column("comment", Unicode, nullable=False),
    Column("reply", Unicode),
    Column("is_visible", Boolean, nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Column("freshness_rating", Integer),
    Column("packaging_rating", Integer),
    Column("accuracy_rating", Integer),
    Column("updated_at", DATETIMEOFFSET),
)

review_photos = Table(
    "review_photos", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("uploader_id", ForeignKey("dbo.users.id"), nullable=False),
    Column("review_id", ForeignKey("dbo.reviews.id"), nullable=True, index=True),
    Column("content_type", Unicode(64), nullable=False),
    Column("data", LargeBinary, nullable=False),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

review_votes = Table(
    "review_votes", metadata,
    Column("review_id", ForeignKey("dbo.reviews.id"), primary_key=True),
    Column("user_id", ForeignKey("dbo.users.id"), primary_key=True),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

reports = Table(
    "reports", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("reporter_id", ForeignKey("dbo.users.id"), nullable=False),
    Column("target_type", Unicode(20), nullable=False),
    Column("target_id", Unicode(64), nullable=False),
    Column("order_id", ForeignKey("dbo.orders.id")),
    Column("reason", Unicode, nullable=False),
    Column("status", Unicode(24), nullable=False),
    Column("handled_by", ForeignKey("dbo.users.id")),
    Column("resolution", Unicode),
    Column("seller_id", Unicode(64), nullable=True, index=True),
    Column("evidence_image", LargeBinary, nullable=True),
    Column("evidence_mime", Unicode(32), nullable=True),
    Column("claimed_grade", Unicode(60), nullable=True),
    Column("delivered_grade", Unicode(60), nullable=True),
    Column("delivered_freshness", Integer, nullable=True),
    Column("grade_drop_levels", Integer, nullable=True),
    Column("ai_mismatch_detected", Boolean, nullable=True),
    Column("ai_audit_result", JSON, nullable=True),
    Column("mismatch_confirmed", Boolean, nullable=True),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

notifications = Table(
    "notifications", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("user_id", ForeignKey("dbo.users.id"), nullable=False, index=True),
    Column("message", Unicode, nullable=False),
    Column("link", Unicode(240)),
    Column("is_read", Boolean, nullable=False, server_default="0"),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

messages = Table(
    "messages", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("buyer_id", ForeignKey("dbo.users.id"), nullable=False, index=True),
    Column("seller_id", ForeignKey("dbo.users.id"), nullable=False, index=True),
    Column("sender_id", ForeignKey("dbo.users.id"), nullable=False),
    Column("body", Unicode, nullable=False),
    Column("product_id", ForeignKey("dbo.products.id"), nullable=True),
    Column("order_id", ForeignKey("dbo.orders.id"), nullable=True),
    Column("is_read", Boolean, nullable=False, server_default="0"),
    Column("read_at", DATETIMEOFFSET, nullable=True),
    Column("created_at", DATETIMEOFFSET, nullable=False),
)

password_resets = Table(
    "password_resets", metadata,
    Column("token_hash", Unicode(64), primary_key=True),
    Column("user_id", ForeignKey("dbo.users.id"), nullable=False, index=True),
    Column("expires_at", DATETIMEOFFSET, nullable=False),
)

site_content = Table(
    "site_content", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("kind", Unicode(20), nullable=False),
    Column("title", Unicode(200), nullable=False),
    Column("body", Unicode, nullable=False),
    Column("image_url", Unicode),
    Column("published", Boolean, nullable=False),
    Column("updated_at", DATETIMEOFFSET, nullable=False),
)

finance_settings = Table(
    "finance_settings", metadata,
    Column("key", Unicode(40), primary_key=True),
    Column("value", Float, nullable=False),
)

withdrawals = Table(
    "withdrawals", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("seller_id", ForeignKey("dbo.users.id"), nullable=False, index=True),
    Column("amount", Float, nullable=False),
    Column("status", Unicode(24), nullable=False),
    Column("payout_reference", Unicode(180)),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Column("reviewed_by", ForeignKey("dbo.users.id")),
    Column("reviewed_at", DATETIMEOFFSET),
)

inventory_movements = Table(
    "inventory_movements", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("product_id", ForeignKey("dbo.products.id"), nullable=False, index=True),
    Column("seller_id", Unicode(64), nullable=False, index=True),
    Column("actor_id", Unicode(64), nullable=False),
    Column("movement_type", Unicode(24), nullable=False),
    Column("status", Unicode(24), nullable=False, server_default="applied"),
    Column("delta", Integer, nullable=False),
    Column("stock_before", Integer, nullable=False),
    Column("stock_after", Integer, nullable=False),
    Column("new_expiry_date", DATETIMEOFFSET, nullable=True),
    Column("ai_prediction_id", Unicode(64), nullable=True),
    Column("ref_id", Unicode(64), nullable=True),
    Column("note", Unicode(500), nullable=True),
    Column("review_note", Unicode(500), nullable=True),
    Column("reviewed_by", Unicode(64), nullable=True),
    Column("reviewed_at", DATETIMEOFFSET, nullable=True),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Index("ix_inventory_movements_seller_created", "seller_id", "created_at"),
    Index("ix_inventory_movements_status_created", "status", "created_at"),
)

ai_chat_messages = Table(
    "ai_chat_messages", metadata,
    Column("id", Unicode(64), primary_key=True),
    Column("user_id", ForeignKey("dbo.users.id"), nullable=True, index=True),
    Column("portal_scope", Unicode(16), nullable=False),
    Column("role", Unicode(16), nullable=False),
    Column("content", Unicode, nullable=False),
    Column("is_blocked", Boolean, nullable=False, server_default="0"),
    Column("block_reason", Unicode(64), nullable=True),
    Column("cards_json", Unicode, nullable=True),
    Column("model_used", Unicode(100), nullable=True),
    Column("created_at", DATETIMEOFFSET, nullable=False),
    Index("ix_ai_chat_messages_user_scope_created", "user_id", "portal_scope", "created_at"),
)
