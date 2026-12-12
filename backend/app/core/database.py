"""SQL Server connection pool and database operations."""

from contextlib import asynccontextmanager
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone
from functools import wraps
import logging

from sqlalchemy import URL, func, inspect, select, text
from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine

from app.core import batch_tables, shipping_tables, tables
from app.core.config import settings

logger = logging.getLogger(__name__)


def _odbc_value(value: str) -> str:
    return "{" + value.replace("}", "}}") + "}"


def _database_url() -> URL:
    trust_certificate = "yes" if settings.SQL_TRUST_SERVER_CERTIFICATE else "no"
    connection_string = (
        f"DRIVER={_odbc_value(settings.SQL_ODBC_DRIVER)};"
        f"SERVER={_odbc_value(settings.SQL_SERVER)};"
        f"DATABASE={_odbc_value(settings.DB_NAME)};"
        f"Trusted_Connection=yes;Encrypt=yes;TrustServerCertificate={trust_certificate};"
        "LongAsMax=yes;"
    )
    return URL.create("mssql+aioodbc", query={"odbc_connect": connection_string})


engine = create_async_engine(
    _database_url(), pool_pre_ping=True, connect_args={"timeout": 5},
    deprecate_large_types=True,
)
_transaction_connection: ContextVar[AsyncConnection | None] = ContextVar(
    "transaction_connection", default=None,
)


@asynccontextmanager
async def transaction():
    if _transaction_connection.get() is not None:
        yield
        return

    async with engine.begin() as connection:
        # Serialize writes across workers so multi-table updates cannot interleave.
        result = await connection.execute(text("""
            SET NOCOUNT ON;
            DECLARE @result int;
            EXEC @result = sys.sp_getapplock
                @Resource = N'AgriXanh writes', @LockMode = 'Exclusive',
                @LockOwner = 'Transaction', @LockTimeout = 10000;
            SELECT @result;
            SET NOCOUNT OFF;
        """))
        if result.scalar_one() < 0:
            raise RuntimeError("Không lấy được khóa ghi SQL Server cho AgriXanh")
        token = _transaction_connection.set(connection)
        try:
            yield
        finally:
            _transaction_connection.reset(token)


def transactional(endpoint):
    @wraps(endpoint)
    async def wrapped(*args, **kwargs):
        async with transaction():
            return await endpoint(*args, **kwargs)
    return wrapped


async def execute(statement):
    connection = _transaction_connection.get()
    if connection is not None:
        return await connection.execute(statement)
    async with engine.begin() as connection:
        return await connection.execute(statement)


async def fetch_all(table, *conditions, order_by=(), limit=None, offset=0):
    statement = select(table).where(*conditions).order_by(*order_by)
    if offset:
        statement = statement.offset(offset)
    if limit is not None:
        statement = statement.limit(limit)
    result = await execute(statement)
    return [dict(row) for row in result.mappings()]


async def fetch_one(table, *conditions):
    rows = await fetch_all(table, *conditions, limit=1)
    return rows[0] if rows else None


async def count(table, *conditions):
    result = await execute(select(func.count()).select_from(table).where(*conditions))
    return result.scalar_one()


async def insert(table, values):
    await execute(table.insert().values(values))


async def update(table, values, *conditions):
    if not values:
        return await count(table, *conditions)
    result = await execute(table.update().where(*conditions).values(values))
    return result.rowcount


async def delete(table, *conditions):
    result = await execute(table.delete().where(*conditions))
    return result.rowcount


DEMO_CATEGORIES = (
    "Rau củ", "Trái cây", "Gia vị", "Thực phẩm khô", "Gạo & Ngũ cốc", "Nấm ăn",
)


async def seed_demo_data():
    from app.utils.mock_data import MOCK_ORDERS, MOCK_PRODUCTS, MOCK_USERS

    now = datetime.now(timezone.utc)
    demo_groups = (
        (tables.users, MOCK_USERS),
        (tables.products, MOCK_PRODUCTS),
        (tables.orders, MOCK_ORDERS),
        (tables.categories, [{"name": name} for name in DEMO_CATEGORIES]),
    )
    for table, _ in demo_groups:
        if await count(table):
            return False
    for table, records in demo_groups:
        for record in records:
            values = dict(record)
            if "_id" in values:
                values["id"] = values.pop("_id")
            for key, value in values.items():
                if isinstance(value, datetime) and value.tzinfo is None:
                    values[key] = value.replace(tzinfo=timezone.utc)
            if table is tables.products:
                days = 5 if values["stock_quantity"] < 10 else 30
                values["expiry_date"] = now + timedelta(days=days)
            if table is tables.orders:
                values["seller_id"] = "user_seller_001"
                values["points_awarded"] = values["order_status"] == "delivered"
            await insert(table, values)
    return True


async def migrate_addresses():
    connection = _transaction_connection.get()
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("addresses", schema="dbo")}
    )
    if "latitude" not in cols:
        await execute(text("ALTER TABLE dbo.addresses ADD latitude float NULL;"))
    if "longitude" not in cols:
        await execute(text("ALTER TABLE dbo.addresses ADD longitude float NULL;"))


async def migrate_shipments():
    connection = _transaction_connection.get()
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("shipments", schema="dbo")}
    )
    if "source_hub_id" not in cols:
        await execute(text("ALTER TABLE dbo.shipments ADD source_hub_id nvarchar(64) NULL;"))
    if "handover_method" not in cols:
        await execute(text("ALTER TABLE dbo.shipments ADD handover_method nvarchar(16) NOT NULL DEFAULT N'pickup';"))
        await execute(text("UPDATE dbo.shipments SET handover_method = N'pickup' WHERE handover_method IS NULL;"))
    if "pickup_slot" not in cols:
        await execute(text("ALTER TABLE dbo.shipments ADD pickup_slot nvarchar(64) NULL;"))


async def migrate_orders():
    connection = _transaction_connection.get()
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("orders", schema="dbo")}
    )
    if "cancel_reason" not in cols:
        await execute(text("ALTER TABLE dbo.orders ADD cancel_reason nvarchar(500) NULL;"))


async def migrate_inventory():
    connection = _transaction_connection.get()
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("products", schema="dbo")}
    )
    if "min_stock_threshold" not in cols:
        await execute(text(
            "ALTER TABLE dbo.products ADD min_stock_threshold INT NOT NULL CONSTRAINT DF_products_min_stock_threshold DEFAULT 10;"
        ))


async def migrate_messages():
    connection = _transaction_connection.get()
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("messages", schema="dbo")}
    )
    if "product_id" not in cols:
        await execute(text("ALTER TABLE dbo.messages ADD product_id nvarchar(64) NULL;"))
    if "order_id" not in cols:
        await execute(text("ALTER TABLE dbo.messages ADD order_id nvarchar(64) NULL;"))
    if "is_read" not in cols:
        await execute(text(
            "ALTER TABLE dbo.messages ADD is_read bit NOT NULL CONSTRAINT DF_messages_is_read DEFAULT 0;"
        ))
    if "read_at" not in cols:
        await execute(text("ALTER TABLE dbo.messages ADD read_at datetimeoffset NULL;"))


async def migrate_ai_chat_messages():
    connection = _transaction_connection.get()
    has_table = await connection.run_sync(
        lambda conn: inspect(conn).has_table("ai_chat_messages", schema="dbo")
    )
    if not has_table:
        return
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("ai_chat_messages", schema="dbo")}
    )
    if "is_blocked" not in cols:
        await execute(text(
            "ALTER TABLE dbo.ai_chat_messages ADD is_blocked bit NOT NULL CONSTRAINT DF_ai_chat_messages_is_blocked DEFAULT 0;"
        ))
    if "block_reason" not in cols:
        await execute(text("ALTER TABLE dbo.ai_chat_messages ADD block_reason nvarchar(64) NULL;"))
    if "cards_json" not in cols:
        await execute(text("ALTER TABLE dbo.ai_chat_messages ADD cards_json nvarchar(max) NULL;"))
    if "portal_scope" not in cols:
        await execute(text(
            "ALTER TABLE dbo.ai_chat_messages ADD portal_scope nvarchar(16) NOT NULL CONSTRAINT DF_ai_chat_messages_scope DEFAULT N'buyer';"
        ))
    if "model_used" not in cols:
        await execute(text(
            "ALTER TABLE dbo.ai_chat_messages ADD model_used nvarchar(100) NULL;"
        ))



async def migrate_reviews():
    connection = _transaction_connection.get()
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("reviews", schema="dbo")}
    )
    for name in ("freshness_rating", "packaging_rating", "accuracy_rating"):
        if name not in cols:
            await execute(text(f"ALTER TABLE dbo.reviews ADD {name} int NULL;"))
    if "updated_at" not in cols:
        await execute(text("ALTER TABLE dbo.reviews ADD updated_at datetimeoffset NULL;"))


async def migrate_ai_predictions():
    connection = _transaction_connection.get()
    has_table = await connection.run_sync(
        lambda conn: inspect(conn).has_table("ai_predictions", schema="dbo")
    )
    if not has_table:
        return
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("ai_predictions", schema="dbo")}
    )
    for col_name in ("prev_hash", "record_hash", "image_sha256"):
        if col_name not in cols:
            await execute(text(f"ALTER TABLE dbo.ai_predictions ADD {col_name} nvarchar(64) NULL;"))


async def migrate_reports():
    connection = _transaction_connection.get()
    has_table = await connection.run_sync(
        lambda conn: inspect(conn).has_table("reports", schema="dbo")
    )
    if not has_table:
        return
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("reports", schema="dbo")}
    )
    additions = (
        ("seller_id", "nvarchar(64) NULL"),
        ("evidence_image", "varbinary(max) NULL"),
        ("evidence_mime", "nvarchar(32) NULL"),
        ("claimed_grade", "nvarchar(60) NULL"),
        ("delivered_grade", "nvarchar(60) NULL"),
        ("delivered_freshness", "int NULL"),
        ("grade_drop_levels", "int NULL"),
        ("ai_mismatch_detected", "bit NULL"),
        ("ai_audit_result", "nvarchar(max) NULL"),
        ("mismatch_confirmed", "bit NULL"),
    )
    for col_name, col_ddl in additions:
        if col_name not in cols:
            await execute(text(f"ALTER TABLE dbo.reports ADD {col_name} {col_ddl};"))
    await execute(text(
        "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_dbo_reports_seller_id' "
        "AND object_id = OBJECT_ID(N'dbo.reports')) "
        "CREATE INDEX ix_dbo_reports_seller_id ON dbo.reports (seller_id);"
    ))


async def migrate_seller_profiles():
    connection = _transaction_connection.get()
    has_table = await connection.run_sync(
        lambda conn: inspect(conn).has_table("seller_profiles", schema="dbo")
    )
    if not has_table:
        return
    cols = await connection.run_sync(
        lambda conn: {col["name"] for col in inspect(conn).get_columns("seller_profiles", schema="dbo")}
    )
    if "trust_score" not in cols:
        await execute(text(
            "ALTER TABLE dbo.seller_profiles ADD trust_score float NULL CONSTRAINT DF_seller_profiles_trust_score DEFAULT 100;"
        ))
        await execute(text("UPDATE dbo.seller_profiles SET trust_score = 100 WHERE trust_score IS NULL;"))
    if "mismatch_strikes" not in cols:
        await execute(text(
            "ALTER TABLE dbo.seller_profiles ADD mismatch_strikes int NULL CONSTRAINT DF_seller_profiles_mismatch_strikes DEFAULT 0;"
        ))
        await execute(text("UPDATE dbo.seller_profiles SET mismatch_strikes = 0 WHERE mismatch_strikes IS NULL;"))
    if "ai_auto_approve_revoked" not in cols:
        await execute(text(
            "ALTER TABLE dbo.seller_profiles ADD ai_auto_approve_revoked bit NULL CONSTRAINT DF_seller_profiles_ai_auto_approve_revoked DEFAULT 0;"
        ))
        await execute(text("UPDATE dbo.seller_profiles SET ai_auto_approve_revoked = 0 WHERE ai_auto_approve_revoked IS NULL;"))
    if "ai_auto_approve_revoked_reason" not in cols:
        await execute(text("ALTER TABLE dbo.seller_profiles ADD ai_auto_approve_revoked_reason nvarchar(500) NULL;"))
    if "ai_auto_approve_revoked_at" not in cols:
        await execute(text("ALTER TABLE dbo.seller_profiles ADD ai_auto_approve_revoked_at datetimeoffset NULL;"))


async def seed_shipping_network():
    from app.core.access import grant_role
    from app.core.security import hash_password
    from app.core.shipping_directory import HUB_DEFAULTS, PROVINCES_BY_CODE, WARDS_BY_PROVINCE

    # 1. Idempotent 10-hub network and delivery zones (batch insert)
    for province_code, meta in HUB_DEFAULTS.items():
        hub_id = meta["id"]
        if not await fetch_one(shipping_tables.fleet_hubs, shipping_tables.fleet_hubs.c.id == hub_id):
            await insert(shipping_tables.fleet_hubs, {
                "id": hub_id,
                "name": meta["name"],
                "province_code": province_code,
                "address": meta["address"],
                "capacity_per_shift": 200,
                "has_cold_storage": True,
                "is_active": True,
                "fee": meta["fee"],
                "cold_surcharge": meta["cold_surcharge"],
                "eta_hours": meta["eta_hours"],
            })
        if await count(shipping_tables.delivery_zones, shipping_tables.delivery_zones.c.hub_id == hub_id) == 0:
            zone_rows = [
                {"hub_id": hub_id, "ward_code": ward["code"]}
                for ward in WARDS_BY_PROVINCE.get(province_code, [])
            ]
            for start in range(0, len(zone_rows), 500):
                await execute(shipping_tables.delivery_zones.insert().values(zone_rows[start:start + 500]))

    if not settings.SQL_SEED_DEMO_DATA:
        return

    # 2. Demo seller pickup point in Lâm Đồng (hub_ld)
    seller_id = "user_seller_001"
    if await fetch_one(tables.users, tables.users.c.id == seller_id):
        if not await fetch_one(
            shipping_tables.shipping_pickup_points,
            shipping_tables.shipping_pickup_points.c.seller_id == seller_id,
        ):
            ld_prov = PROVINCES_BY_CODE["LD"]
            ld_wards = WARDS_BY_PROVINCE["LD"]
            ld_ward = next((w for w in ld_wards if "Đà Lạt" in w["district"]), ld_wards[0])
            address_line = "12 Phù Đổng Thiên Vương"
            await insert(shipping_tables.shipping_pickup_points, {
                "seller_id": seller_id,
                "hub_id": "hub_ld",
                "inbound_method": "seller_dropoff",
                "inbound_hours": 1,
                "address": {
                    "recipient_name": "Green Valley Farm",
                    "phone": "0912345678",
                    "address_line": address_line,
                    "province_code": "LD",
                    "ward_code": ld_ward["code"],
                    "province": ld_prov["name"],
                    "ward": ld_ward["name"],
                    "district": ld_ward["district"],
                    "latitude": ld_prov["lat"],
                    "longitude": ld_prov["lng"],
                    "full_text": f"{address_line}, {ld_ward['name']}, {ld_prov['name']}",
                },
            })

    # 3. Demo product shipping profiles
    existing_profiles = {
        row["product_id"]
        for row in await fetch_all(shipping_tables.product_shipping_profiles)
    }
    demo_products = await fetch_all(tables.products)
    new_profiles = []
    for prod in demo_products:
        if not prod["id"].startswith("prod_") or prod["id"] in existing_profiles:
            continue
        is_fresh = prod.get("category") in ("Rau củ", "Trái cây", "Nấm ăn")
        unit_text = (prod.get("unit") or "").lower()
        weight_g = 5000 if "5kg" in unit_text else (1400 if "1.4kg" in unit_text else 1000)
        new_profiles.append({
            "product_id": prod["id"],
            "weight_g": weight_g,
            "length_cm": 25 if is_fresh else 20,
            "width_cm": 18 if is_fresh else 14,
            "height_cm": 12 if is_fresh else 10,
            "shelf_life_hours": 72 if is_fresh else 168,
            "shipping_group": "fresh" if is_fresh else "durable",
            "requires_cold": is_fresh,
        })
    for start in range(0, len(new_profiles), 200):
        await execute(shipping_tables.product_shipping_profiles.insert().values(new_profiles[start:start + 200]))

    # 4. Demo shipper account and courier profile
    shipper_email = "shipper@agrixanh.vn"
    shipper_user = await fetch_one(tables.users, tables.users.c.email == shipper_email)
    if not shipper_user:
        shipper_id = "user_shipper_001"
        if await fetch_one(tables.users, tables.users.c.id == shipper_id):
            shipper_id = "user_shipper_demo"
        await insert(tables.users, {
            "id": shipper_id,
            "email": shipper_email,
            "full_name": "Lê Văn Giao",
            "phone": "0934567890",
            "address": "TP. Hồ Chí Minh",
            "role": "shipper",
            "hashed_password": hash_password("shipper123"),
            "is_active": True,
            "created_at": datetime.now(timezone.utc),
        })
    else:
        shipper_id = shipper_user["id"]
    await grant_role(shipper_id, "SHIPPER")
    if not await fetch_one(shipping_tables.couriers, shipping_tables.couriers.c.user_id == shipper_id):
        await insert(shipping_tables.couriers, {
            "user_id": shipper_id,
            "hub_id": "hub_hcm",
            "vehicle_type": "Xe tải lạnh nhẹ",
            "status": "on_shift",
        })


async def connect_db():
    from app.core.access import initialize_access, migrate_products

    try:
        async with transaction():
            connection = _transaction_connection.get()
            existing_roles = await connection.run_sync(lambda conn: inspect(conn).has_table("user_roles", schema="dbo"))
            await connection.run_sync(tables.metadata.create_all)
            await migrate_products()
            await migrate_inventory()
            await migrate_addresses()
            await migrate_shipments()
            await migrate_orders()
            await migrate_messages()
            await migrate_ai_chat_messages()
            await migrate_reviews()
            await migrate_ai_predictions()
            await migrate_reports()
            await migrate_seller_profiles()
            seeded = settings.SQL_SEED_DEMO_DATA and await seed_demo_data()
            await initialize_access(new_roles=not existing_roles or seeded)
            await seed_shipping_network()
    except Exception:
        await engine.dispose()
        raise
    logger.info("Đã kết nối SQL Server database %s", settings.DB_NAME)


async def disconnect_db():
    await engine.dispose()


async def ping_db():
    await execute(select(1))
