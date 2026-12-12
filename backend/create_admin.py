"""Create an administrator using an interactive password prompt."""

import asyncio
from datetime import datetime, timezone
from getpass import getpass

from pydantic import EmailStr, TypeAdapter

from app.core import database
from app.core.access import grant_role
from app.core.security import hash_password
from app.core.tables import users
from app.utils.helpers import generate_id


async def create_admin(email: str, password: str):
    await database.connect_db()
    try:
        async with database.transaction():
            if await database.fetch_one(users, users.c.email == email):
                raise SystemExit(f"Tài khoản {email} đã tồn tại.")
            user_id = f"user_admin_{generate_id()}"
            await database.insert(users, {
                "id": user_id,
                "email": email,
                "full_name": "Quản trị viên",
                "role": "admin",
                "hashed_password": hash_password(password),
                "is_active": True,
                "created_at": datetime.now(timezone.utc),
            })
            await grant_role(user_id, "ADMIN")
        print(f"Đã tạo tài khoản quản trị {email}.")
    finally:
        await database.disconnect_db()


if __name__ == "__main__":
    email = TypeAdapter(EmailStr).validate_python(input("Email quản trị: ").strip())
    password = getpass("Mật khẩu: ")
    if not password or password != getpass("Xác nhận mật khẩu: "):
        raise SystemExit("Mật khẩu trống hoặc xác nhận không khớp.")
    asyncio.run(create_admin(email, password))
