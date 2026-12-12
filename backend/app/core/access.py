"""Database-backed roles and authorization shared by the API routers."""
from dataclasses import dataclass
from datetime import datetime, timezone

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, text

from app.core import database
from app.core.security import decode_token
from app.core.tables import audit_logs, notifications, permissions, role_permissions, roles, seller_profiles, user_roles, users
from app.utils.helpers import generate_id

ROLE_NAMES = {"GUEST": "Khách", "BUYER": "Người mua", "SELLER": "Người bán", "ADMIN": "Quản trị viên",
              "SHIPPER": "Nhân viên giao hàng"}
ROLE_PERMISSIONS = {
    "GUEST": {"catalog.read", "auth.register", "auth.login", "auth.recover"},
    "SHIPPER": {"courier.work"},
    "BUYER": {"catalog.read", "account.manage", "order.buy", "seller.apply", "review.create", "report.create", "chat.buy"},
    "SELLER": {"catalog.read", "account.manage", "seller.manage", "product.manage", "inventory.manage",
               "order.fulfill", "ai.analyze", "ai.appeal", "statistics.seller", "review.reply", "report.create", "chat.sell",
               "coupon.shop", "finance.shop"},
    "ADMIN": {"catalog.read", "account.manage", "users.manage", "seller.review", "category.manage",
              "product.moderate", "inventory.read_all", "order.admin", "payment.confirm",
              "ai.analyze", "ai.manage", "statistics.platform", "review.reply", "report.resolve", "coupon.platform",
              "content.manage", "finance.platform"},
}
LEGACY_ROLES = {"customer": ("BUYER",), "seller": ("BUYER", "SELLER"), "admin": ("ADMIN",)}
bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class Principal:
    id: str
    roles: frozenset[str]
    permissions: frozenset[str]

    def has(self, permission: str) -> bool:
        return permission in self.permissions


async def get_roles(user_id: str) -> list[str]:
    memberships = await database.fetch_all(user_roles, user_roles.c.user_id == user_id)
    return sorted(row["role_code"] for row in memberships)


async def grant_role(user_id: str, role_code: str):
    if role_code not in await get_roles(user_id):
        await database.insert(user_roles, {
            "user_id": user_id, "role_code": role_code, "assigned_at": datetime.now(timezone.utc),
        })


def primary_role(codes) -> str:
    if "ADMIN" in codes:
        return "admin"
    if "SELLER" in codes:
        return "seller"
    return "shipper" if "SHIPPER" in codes and "BUYER" not in codes else "customer"


async def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> Principal:
    if credentials is None:
        raise HTTPException(401, "Vui lòng đăng nhập", headers={"WWW-Authenticate": "Bearer"})
    claims = decode_token(credentials.credentials)
    user_id = claims.get("sub")
    if not isinstance(user_id, str) or len(user_id) > 64:
        raise HTTPException(401, "Phiên đăng nhập không hợp lệ")
    user = await database.fetch_one(users, users.c.id == user_id)
    if not user or not user["is_active"]:
        raise HTTPException(401, "Tài khoản đã bị khóa hoặc không còn tồn tại")
    issued_at = claims.get("iat", 0)
    if user["password_changed_at"] and (
        not isinstance(issued_at, (int, float)) or issued_at < user["password_changed_at"].timestamp()
    ):
        raise HTTPException(401, "Mật khẩu đã thay đổi. Vui lòng đăng nhập lại")
    statement = select(user_roles.c.role_code, role_permissions.c.permission_code).join(
        role_permissions, role_permissions.c.role_code == user_roles.c.role_code,
    ).where(user_roles.c.user_id == user_id)
    rows = (await database.execute(statement)).all()
    return Principal(user_id, frozenset(row.role_code for row in rows),
                     frozenset(row.permission_code for row in rows))


async def optional_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> Principal | None:
    if credentials is None:
        return None
    try:
        return await current_user(credentials)
    except HTTPException:
        return None


def require(*permissions: str):
    async def check(user: Principal = Depends(current_user)) -> Principal:
        if user.permissions.isdisjoint(permissions):
            raise HTTPException(403, "Bạn không có quyền thực hiện chức năng này")
        return user
    return check


async def audit(user: Principal, action: str, entity: str, entity_id: str):
    await database.insert(audit_logs, {
        "id": generate_id(), "user_id": user.id, "action": action, "entity": entity,
        "entity_id": entity_id, "created_at": datetime.now(timezone.utc),
    })


async def notify(user_id: str, message: str, link: str | None = None):
    await database.insert(notifications, {
        "id": generate_id(), "user_id": user_id, "message": message,
        "link": link, "created_at": datetime.now(timezone.utc),
    })


async def initialize_access(new_roles: bool):
    for code, label in ROLE_NAMES.items():
        if not await database.fetch_one(roles, roles.c.code == code):
            await database.insert(roles, {"code": code, "name": label})
    existing_permissions = {row["code"] for row in await database.fetch_all(permissions)}
    existing_links = {(r["role_code"], r["permission_code"]) for r in await database.fetch_all(role_permissions)}
    for code, grant in existing_links:
        if code in ROLE_PERMISSIONS and grant not in ROLE_PERMISSIONS[code]:
            await database.delete(role_permissions, role_permissions.c.role_code == code,
                                  role_permissions.c.permission_code == grant)
    for code, grants in ROLE_PERMISSIONS.items():
        for grant in grants:
            if grant not in existing_permissions:
                await database.insert(permissions, {"code": grant, "module": grant.split(".")[0]})
                existing_permissions.add(grant)
            if (code, grant) not in existing_links:
                await database.insert(role_permissions, {"role_code": code, "permission_code": grant})

    # Import the previous role column once. Subsequent role changes use user_roles.
    if new_roles:
        for user in await database.fetch_all(users):
            for code in LEGACY_ROLES.get(user["role"], ("BUYER",)):
                await grant_role(user["id"], code)
            if user["role"] == "seller":
                await database.insert(seller_profiles, {
                    "user_id": user["id"], "farm_name": user["full_name"][:180],
                    "region": (user["address"] or "")[:180], "description": "",
                    "status": "approved", "submitted_at": user["created_at"],
                })


async def migrate_products():
    await database.execute(text("""
        IF COL_LENGTH('dbo.products', 'status') IS NULL
            ALTER TABLE dbo.products ADD status nvarchar(24) NOT NULL DEFAULT N'published';
        IF COL_LENGTH('dbo.products', 'season') IS NULL
            ALTER TABLE dbo.products ADD season nvarchar(100) NULL;
        IF COL_LENGTH('dbo.products', 'ai_result_id') IS NULL
            ALTER TABLE dbo.products ADD ai_result_id nvarchar(64) NULL;
        IF COL_LENGTH('dbo.orders', 'coupon_code') IS NULL
            ALTER TABLE dbo.orders ADD coupon_code nvarchar(40) NULL;
        IF COL_LENGTH('dbo.orders', 'platform_fee') IS NULL
            ALTER TABLE dbo.orders ADD platform_fee float NULL;
        IF COL_LENGTH('dbo.orders', 'checkout_id') IS NULL
            ALTER TABLE dbo.orders ADD checkout_id nvarchar(64) NULL;
        IF COL_LENGTH('dbo.addresses', 'province_code') IS NULL
            ALTER TABLE dbo.addresses ADD province_code nvarchar(32) NULL;
        IF COL_LENGTH('dbo.addresses', 'ward_code') IS NULL
            ALTER TABLE dbo.addresses ADD ward_code nvarchar(32) NULL;
        IF COL_LENGTH('dbo.users', 'password_changed_at') IS NULL
            ALTER TABLE dbo.users ADD password_changed_at datetimeoffset NULL;
    """))
