"""Public announcements, articles and banners managed by administrators."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select

from app.core import database
from app.core.access import Principal, audit, notify, require
from app.core.tables import site_content, users
from app.utils.helpers import generate_id

router = APIRouter(prefix="/content", tags=["Content"])
EDITOR = require("content.manage")
ContentKind = Literal["banner", "article", "announcement"]


class ContentInput(BaseModel):
    kind: ContentKind
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=8000)
    image_url: str | None = None
    published: bool = True

    @field_validator("image_url", mode="before")
    @classmethod
    def validate_image_url(cls, value):
        if value is None:
            return None
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned:
                return None
            if len(cleaned) > 1000:
                raise ValueError("URL hình ảnh tối đa 1000 ký tự")
            if not (
                cleaned.startswith("http://")
                or cleaned.startswith("https://")
                or cleaned.startswith("/")
            ):
                raise ValueError("URL hình ảnh phải bắt đầu bằng http://, https:// hoặc /")
            return cleaned
        raise ValueError("URL hình ảnh không hợp lệ")


class ContentPublishInput(BaseModel):
    published: bool


@router.get("")
async def public_content(kind: ContentKind | None = None):
    conditions = [site_content.c.published == 1]
    if kind is not None:
        conditions.append(site_content.c.kind == kind)
    return {"items": await database.fetch_all(
        site_content, *conditions,
        order_by=(site_content.c.updated_at.desc(),), limit=30,
    )}


@router.get("/manage")
async def manage_content(kind: ContentKind | None = None, actor: Principal = Depends(EDITOR)):
    conditions = []
    if kind is not None:
        conditions.append(site_content.c.kind == kind)
    return {"items": await database.fetch_all(
        site_content, *conditions,
        order_by=(site_content.c.updated_at.desc(),), limit=100,
    )}


async def announce(item: dict):
    if item["kind"] == "announcement" and item["published"]:
        user_ids = (await database.execute(select(users.c.id).where(users.c.is_active == 1))).scalars()
        for user_id in user_ids:
            await notify(user_id, item["title"], "/news")


async def create_content_record(
    kind: ContentKind,
    title: str,
    body: str,
    image_url: str | None,
    published: bool,
    actor: Principal,
    *,
    audit_action: str = "content.create",
) -> dict:
    validated = ContentInput(
        kind=kind,
        title=title,
        body=body,
        image_url=image_url,
        published=published,
    )
    item = {
        **validated.model_dump(mode="json"),
        "id": generate_id(),
        "updated_at": datetime.now(timezone.utc),
    }
    await database.insert(site_content, item)
    await announce(item)
    await audit(actor, audit_action, "content", item["id"])
    return item


@router.post("", status_code=201)
@database.transactional
async def create_content(data: ContentInput, actor: Principal = Depends(EDITOR)):
    return await create_content_record(
        data.kind,
        data.title,
        data.body,
        data.image_url,
        data.published,
        actor,
    )


@router.put("/{content_id}")
@database.transactional
async def update_content(content_id: str, data: ContentInput, actor: Principal = Depends(EDITOR)):
    scope = site_content.c.id == content_id
    existing = await database.fetch_one(site_content, scope)
    if not existing:
        raise HTTPException(404, "Không tìm thấy nội dung")
    item = {**data.model_dump(mode="json"), "updated_at": datetime.now(timezone.utc)}
    await database.update(site_content, item, scope)
    if not existing["published"]:
        await announce(item)
    await audit(actor, "content.update", "content", content_id)
    return {"id": content_id, **item}


@router.patch("/{content_id}/publish")
@database.transactional
async def toggle_publish_content(
    content_id: str,
    data: ContentPublishInput,
    actor: Principal = Depends(EDITOR),
):
    scope = site_content.c.id == content_id
    existing = await database.fetch_one(site_content, scope)
    if not existing:
        raise HTTPException(404, "Không tìm thấy nội dung")
    now_utc = datetime.now(timezone.utc)
    await database.update(
        site_content,
        {"published": data.published, "updated_at": now_utc},
        scope,
    )
    updated_item = {
        **existing,
        "published": data.published,
        "updated_at": now_utc,
    }
    if not existing["published"] and data.published:
        await announce(updated_item)
    await audit(actor, "content.publish", "content", content_id)
    return updated_item


@router.delete("/{content_id}")
@database.transactional
async def delete_content(content_id: str, actor: Principal = Depends(EDITOR)):
    if not await database.delete(site_content, site_content.c.id == content_id):
        raise HTTPException(404, "Không tìm thấy nội dung")
    await audit(actor, "content.delete", "content", content_id)
    return {"deleted": True}
