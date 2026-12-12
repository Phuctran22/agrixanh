"""
AgriXanh - API Auth: Đăng ký & Đăng nhập
"""
import asyncio
import hashlib
import secrets
import smtplib
from email.message import EmailMessage
from typing import Literal

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, EmailStr, Field
from app.models.schemas import UserCreate, UserLogin, UserResponse, Token
from app.core.security import hash_password, verify_password, create_access_token
from sqlalchemy import or_, select
from app.core import database
from app.core.tables import password_resets, users, user_roles, seller_profiles
from app.core.config import settings
from app.core.access import Principal, current_user, require, grant_role, get_roles, primary_role, audit, LEGACY_ROLES
from app.utils.helpers import generate_id
from datetime import datetime, timedelta, timezone

router = APIRouter(prefix="/auth", tags=["Authentication"])

async def _find_user_by_email_async(email: str):
    return await database.fetch_one(users, users.c.email == email)


async def _find_user_by_id_async(user_id: str):
    return await database.fetch_one(users, users.c.id == user_id)


async def user_response(user: dict) -> UserResponse:
    roles = await get_roles(user["id"])
    return UserResponse.model_validate({**user, "role": primary_role(roles), "roles": roles})


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=72)


class ForgotPassword(BaseModel):
    email: EmailStr


class ResetPassword(BaseModel):
    token: str = Field(min_length=32, max_length=128)
    new_password: str = Field(min_length=8, max_length=72)


def password_hash(password: str) -> str:
    if not 8 <= len(password.encode("utf-8")) <= 72 or "\x00" in password:
        raise HTTPException(422, "Mật khẩu cần từ 8 đến 72 byte")
    return hash_password(password)


def send_reset_email(email: str, token: str):
    message = EmailMessage()
    message["Subject"] = "Đặt lại mật khẩu AgriXanh"
    message["From"] = settings.SMTP_FROM
    message["To"] = email
    message.set_content(f"Liên kết hết hạn sau 30 phút: {settings.PUBLIC_APP_URL.rstrip('/')}/reset-password?token={token}")
    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
        server.starttls()
        if settings.SMTP_USER:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(message)


@router.post("/forgot-password")
async def forgot_password(data: ForgotPassword):
    if not settings.SMTP_HOST or not settings.SMTP_FROM:
        raise HTTPException(503, "Chức năng gửi email đặt lại mật khẩu chưa được cấu hình")
    async with database.transaction():
        user = await _find_user_by_email_async(data.email)
        token = None
        if user and user["is_active"]:
            now = datetime.now(timezone.utc)
            existing = await database.fetch_one(password_resets, password_resets.c.user_id == user["id"],
                                                password_resets.c.expires_at > now + timedelta(minutes=29))
            if not existing:
                token = secrets.token_urlsafe(32)
                await database.delete(password_resets, password_resets.c.user_id == user["id"])
                await database.insert(password_resets, {
                    "token_hash": hashlib.sha256(token.encode()).hexdigest(),
                    "user_id": user["id"], "expires_at": now + timedelta(minutes=30),
                })
    if token:
        try:
            await asyncio.to_thread(send_reset_email, data.email, token)
        except (OSError, smtplib.SMTPException):
            await database.delete(password_resets, password_resets.c.token_hash == hashlib.sha256(token.encode()).hexdigest())
    return {"message": "Nếu tài khoản tồn tại, bạn sẽ nhận được email đặt lại mật khẩu"}


@router.post("/reset-password")
@database.transactional
async def reset_password(data: ResetPassword):
    hashed = hashlib.sha256(data.token.encode()).hexdigest()
    row = await database.fetch_one(password_resets, password_resets.c.token_hash == hashed,
                                   password_resets.c.expires_at > datetime.now(timezone.utc))
    if not row or not await database.update(users, {"hashed_password": password_hash(data.new_password),
                                                    "password_changed_at": datetime.now(timezone.utc)},
                                            users.c.id == row["user_id"], users.c.is_active == 1):
        raise HTTPException(400, "Liên kết không hợp lệ hoặc đã hết hạn")
    await database.delete(password_resets, password_resets.c.user_id == row["user_id"])
    return {"message": "Đã đặt lại mật khẩu"}


@router.post("/register", response_model=Token, status_code=201)
@database.transactional
async def register(user_data: UserCreate):
    if user_data.role.value != "customer":
        raise HTTPException(403, "Tài khoản mới đăng ký với vai trò người mua")
    existing = await _find_user_by_email_async(user_data.email)
    if existing:
        raise HTTPException(status_code=400, detail="Email đã được đăng ký")

    new_id = f"user_{generate_id()}"
    new_user = {
        "id": new_id,
        "email": user_data.email,
        "full_name": user_data.full_name,
        "phone": user_data.phone or "",
        "address": user_data.address or "",
        "role": user_data.role.value,
        "hashed_password": password_hash(user_data.password),
        "is_active": True,
        "created_at": datetime.now(timezone.utc),
    }

    await database.insert(users, new_user)
    await grant_role(new_id, "BUYER")
    return Token(access_token=create_access_token({"sub": new_id}), user=await user_response(new_user))


@router.post("/login", response_model=Token)
async def login(credentials: UserLogin):
    user = await _find_user_by_email_async(credentials.email)
    if not user or not verify_password(credentials.password, user["hashed_password"]):
        raise HTTPException(status_code=401, detail="Email hoặc mật khẩu không đúng")
    if not user.get("is_active", True):
        raise HTTPException(status_code=403, detail="Tài khoản đã bị khóa")

    return Token(access_token=create_access_token({"sub": user["id"]}), user=await user_response(user))


@router.get("/me", response_model=UserResponse)
async def get_me(user: Principal = Depends(current_user)):
    return await user_response(await _find_user_by_id_async(user.id))


@router.put("/password")
@database.transactional
async def change_password(data: PasswordChange, user: Principal = Depends(require("account.manage"))):
    row = await _find_user_by_id_async(user.id)
    if not verify_password(data.current_password, row["hashed_password"]):
        raise HTTPException(400, "Mật khẩu hiện tại không đúng")
    await database.update(users, {"hashed_password": password_hash(data.new_password),
                                  "password_changed_at": datetime.now(timezone.utc)}, users.c.id == user.id)
    await database.delete(password_resets, password_resets.c.user_id == user.id)
    return {"message": "Đã đổi mật khẩu"}


@router.put("/profile", response_model=UserResponse, summary="Cập nhật hồ sơ người dùng")
@database.transactional
async def update_profile(data: dict, user: Principal = Depends(require("account.manage"))):
    user_id = user.id
    
    update_fields = {}
    if "full_name" in data and data["full_name"]:
        update_fields["full_name"] = data["full_name"]
    if "phone" in data:
        update_fields["phone"] = data["phone"]
    if "address" in data:
        update_fields["address"] = data["address"]

    await database.update(users, update_fields, users.c.id == user_id)
    user = await _find_user_by_id_async(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng")
    return await user_response(user)


@router.get("/users", summary="Danh sách người dùng toàn sàn (Admin)")
async def get_all_users(role: str = None, search: str = None, actor: Principal = Depends(require("users.manage"))):
    conditions = []
    if role:
        code = {"admin": "ADMIN", "seller": "SELLER", "customer": "BUYER"}.get(role.lower(), role.upper())
        conditions.append(users.c.id.in_(select(user_roles.c.user_id).where(user_roles.c.role_code == code)))
    if search:
        conditions.append(or_(
            users.c.full_name.icontains(search, autoescape=True),
            users.c.email.icontains(search, autoescape=True),
        ))
    rows = await database.fetch_all(users, *conditions, order_by=(users.c.created_at.desc(),), limit=100)
    items = [await user_response(user) for user in rows]
    return {"items": items, "total": len(items)}


class RoleAssignment(BaseModel):
    roles: set[Literal["BUYER", "SELLER", "ADMIN", "SHIPPER"]] = Field(min_length=1)


@router.put("/users/{user_id}/roles")
@database.transactional
async def assign_roles(user_id: str, data: RoleAssignment, actor: Principal = Depends(require("users.manage"))):
    if actor.id == user_id and "ADMIN" not in data.roles:
        raise HTTPException(400, "Không thể tự gỡ quyền quản trị")
    if not await _find_user_by_id_async(user_id):
        raise HTTPException(404, "Không tìm thấy người dùng")
    if "SELLER" in data.roles and not await database.fetch_one(
        seller_profiles, seller_profiles.c.user_id == user_id, seller_profiles.c.status == "approved",
    ):
        raise HTTPException(409, "Cần duyệt hồ sơ nhà vườn trước")
    await database.delete(user_roles, user_roles.c.user_id == user_id)
    for code in sorted(data.roles):
        await grant_role(user_id, code)
    role = primary_role(data.roles)
    await database.update(users, {"role": role}, users.c.id == user_id)
    await audit(actor, "users.role", "user", user_id)
    return {"message": "Thành công", "user_id": user_id, "role": role, "roles": sorted(data.roles)}


@router.patch("/users/{user_id}/status", summary="Khóa hoặc Mở khóa tài khoản (Admin)")
@database.transactional
async def toggle_user_status(user_id: str, is_active: bool, actor: Principal = Depends(require("users.manage"))):
    if actor.id == user_id and not is_active:
        raise HTTPException(400, "Không thể khóa tài khoản đang quản trị")
    if not await database.update(users, {"is_active": is_active}, users.c.id == user_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng")
    await audit(actor, "users.status", "user", user_id)
    return {"message": "Thành công", "user_id": user_id, "is_active": is_active}


@router.patch("/users/{user_id}/role", summary="Thay đổi quyền hạn tài khoản (Admin)")
@database.transactional
async def change_user_role(user_id: str, new_role: str, actor: Principal = Depends(require("users.manage"))):
    if new_role not in LEGACY_ROLES:
        raise HTTPException(400, "Quyền không hợp lệ")
    return await assign_roles(user_id, RoleAssignment(roles=set(LEGACY_ROLES[new_role])), actor)
