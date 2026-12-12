"""Buyer interactions, private conversations and moderation."""
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import case, exists, func, or_, select

from app.api import ai_vision
from app.api.ai_vision import read_image
from app.api.orders import get_order
from app.api.products import public_products
from app.api.sellers import public_seller
from app.core import database
from app.core.access import Principal, audit, current_user, notify, optional_user, require, get_roles
from app.core.ai_hybrid_engine import normalize_grade_label
from app.core.seller_trust import (
    compare_quality_grades,
    get_seller_trust_status,
    recalculate_seller_trust,
)
from app.core.tables import (
    favorites, messages, notifications, orders, products, reports, review_photos, review_votes, reviews,
    seller_follows, seller_profiles, users,
)
from app.core.shipping_tables import shipments
from app.utils.helpers import generate_id

router = APIRouter(tags=["Community"])
BUYER = require("order.buy")
CHAT = require("chat.buy", "chat.sell")


class ReviewInput(BaseModel):
    order_id: str = Field(max_length=64)
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=1, max_length=2000)
    freshness_rating: int | None = Field(default=None, ge=1, le=5)
    packaging_rating: int | None = Field(default=None, ge=1, le=5)
    accuracy_rating: int | None = Field(default=None, ge=1, le=5)
    photo_ids: list[str] = Field(default_factory=list, max_length=4)


class ReviewEdit(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=1, max_length=2000)
    freshness_rating: int | None = Field(default=None, ge=1, le=5)
    packaging_rating: int | None = Field(default=None, ge=1, le=5)
    accuracy_rating: int | None = Field(default=None, ge=1, le=5)
    photo_ids: list[str] | None = Field(default=None, max_length=4)


class TextInput(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


class ReportInput(BaseModel):
    target_type: Literal["product", "seller", "review", "ai_quality"]
    target_id: str = Field(max_length=64)
    order_id: str | None = Field(default=None, max_length=64)
    reason: str = Field(min_length=5, max_length=2000)


class ReportResolveInput(BaseModel):
    text: str = Field(min_length=2, max_length=2000)
    confirm_mismatch: bool | None = None


class ChatInput(BaseModel):
    buyer_id: str = Field(max_length=64)
    seller_id: str = Field(max_length=64)
    text: str = Field(min_length=1, max_length=2000)
    product_id: str | None = Field(default=None, max_length=64)
    order_id: str | None = Field(default=None, max_length=64)

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nội dung tin nhắn không được để trống")
        if len(cleaned) > 2000:
            raise ValueError("Nội dung tin nhắn tối đa 2000 ký tự")
        return cleaned


class ReadThreadInput(BaseModel):
    buyer_id: str = Field(max_length=64)
    seller_id: str = Field(max_length=64)


def now():
    return datetime.now(timezone.utc)


@router.get("/favorites")
async def list_favorites(actor: Principal = Depends(BUYER)):
    return {"items": await database.fetch_all(
        products, *public_products(),
        products.c.id.in_(select(favorites.c.product_id).where(favorites.c.user_id == actor.id)),
    )}


@router.put("/favorites/{product_id}")
@database.transactional
async def save_favorite(product_id: str, active: bool, actor: Principal = Depends(BUYER)):
    scope = (favorites.c.product_id == product_id, favorites.c.user_id == actor.id)
    if active:
        if not await database.fetch_one(products, products.c.id == product_id, *public_products()):
            raise HTTPException(404, "Không tìm thấy sản phẩm")
        if not await database.fetch_one(favorites, *scope):
            await database.insert(favorites, {"user_id": actor.id, "product_id": product_id})
    else:
        await database.delete(favorites, *scope)
    return {"active": active}


@router.get("/follows")
async def list_follows(actor: Principal = Depends(BUYER)):
    rows = await database.fetch_all(seller_follows, seller_follows.c.user_id == actor.id)
    if not rows:
        return {"items": []}
    seller_ids = [row["seller_id"] for row in rows]
    profile_rows = await database.fetch_all(
        seller_profiles, seller_profiles.c.user_id.in_(seller_ids),
    )
    profiles_by_id = {row["user_id"]: row for row in profile_rows}

    prod_counts_stmt = (
        select(products.c.seller_id, func.count(products.c.id).label("cnt"))
        .where(products.c.seller_id.in_(seller_ids), products.c.status == "published")
        .group_by(products.c.seller_id)
    )
    prod_counts = {
        row["seller_id"]: int(row["cnt"])
        for row in (await database.execute(prod_counts_stmt)).mappings()
    }

    follow_counts_stmt = (
        select(seller_follows.c.seller_id, func.count(seller_follows.c.user_id).label("cnt"))
        .where(seller_follows.c.seller_id.in_(seller_ids))
        .group_by(seller_follows.c.seller_id)
    )
    follow_counts = {
        row["seller_id"]: int(row["cnt"])
        for row in (await database.execute(follow_counts_stmt)).mappings()
    }

    items = []
    for row in rows:
        sid = row["seller_id"]
        prof = profiles_by_id.get(sid) or {}
        items.append({
            "user_id": row["user_id"],
            "seller_id": sid,
            "farm_name": prof.get("farm_name") or "",
            "region": prof.get("region") or "",
            "description": prof.get("description") or "",
            "image_url": prof.get("image_url"),
            "product_count": prod_counts.get(sid, 0),
            "follower_count": follow_counts.get(sid, 0),
        })
    return {"items": items}


@router.put("/follows/{seller_id}")
@database.transactional
async def follow_seller(seller_id: str, active: bool, actor: Principal = Depends(BUYER)):
    scope = (seller_follows.c.seller_id == seller_id, seller_follows.c.user_id == actor.id)
    if active:
        await public_seller(seller_id)
        if not await database.fetch_one(seller_follows, *scope):
            await database.insert(seller_follows, {"user_id": actor.id, "seller_id": seller_id})
    else:
        await database.delete(seller_follows, *scope)
    return {"active": active}


REVIEW_EDIT_DAYS = 7
MAX_REVIEW_PHOTOS = 4
MAX_ORPHAN_PHOTOS = 20
REVIEW_SORTS = ("newest", "helpful", "rating_high", "rating_low")


def _aware(value):
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def _can_edit(review: dict, actor: Principal | None) -> bool:
    if not actor or review["buyer_id"] != actor.id or not review["is_visible"]:
        return False
    return now() - _aware(review["created_at"]) <= timedelta(days=REVIEW_EDIT_DAYS)


async def _review_extras(review_ids: list[str], actor: Principal | None):
    """Photos, helpful counts and viewer votes for many reviews in 3 grouped queries."""
    photos: dict[str, list[str]] = {}
    helpful: dict[str, int] = {}
    voted: set[str] = set()
    if not review_ids:
        return photos, helpful, voted
    photo_rows = (await database.execute(
        select(review_photos.c.id, review_photos.c.review_id)
        .where(review_photos.c.review_id.in_(review_ids)).order_by(review_photos.c.created_at, review_photos.c.id)
    )).mappings()
    for row in photo_rows:
        photos.setdefault(row["review_id"], []).append(f"/api/v1/review-photos/{row['id']}")
    vote_rows = (await database.execute(
        select(review_votes.c.review_id, func.count().label("cnt"))
        .where(review_votes.c.review_id.in_(review_ids)).group_by(review_votes.c.review_id)
    )).mappings()
    helpful = {row["review_id"]: int(row["cnt"]) for row in vote_rows}
    if actor:
        voted = {row["review_id"] for row in (await database.execute(
            select(review_votes.c.review_id)
            .where(review_votes.c.review_id.in_(review_ids), review_votes.c.user_id == actor.id)
        )).mappings()}
    return photos, helpful, voted


async def _purchase_times(order_ids: list[str]) -> dict[str, datetime]:
    if not order_ids:
        return {}
    times = {row["id"]: row["created_at"] for row in (await database.execute(
        select(orders.c.id, orders.c.created_at).where(orders.c.id.in_(order_ids))
    )).mappings()}
    for row in (await database.execute(
        select(shipments.c.order_id, shipments.c.delivered_at)
        .where(shipments.c.order_id.in_(order_ids), shipments.c.delivered_at.is_not(None))
    )).mappings():
        times[row["order_id"]] = row["delivered_at"]
    return times


def _criteria(review: dict) -> dict:
    return {"freshness": review.get("freshness_rating"), "packaging": review.get("packaging_rating"),
            "accuracy": review.get("accuracy_rating")}


def _criteria_avg(rows: list[dict], field: str):
    values = [row[field] for row in rows if row.get(field) is not None]
    return round(sum(values) / len(values), 1) if values else None


@router.get("/reviews/eligible/{product_id}")
async def eligible_review_orders(product_id: str, actor: Principal = Depends(require("review.create"))):
    delivered = [
        row for row in await database.fetch_all(
            orders, orders.c.customer_id == actor.id, orders.c.order_status == "delivered",
        )
        if any(isinstance(item, dict) and item.get("product_id") == product_id for item in (row["items"] or []))
    ]
    if not delivered:
        return {"orders": [], "reason": "not_purchased"}
    ids = [row["id"] for row in delivered]
    reviewed = {row["order_id"] for row in await database.fetch_all(
        reviews, reviews.c.product_id == product_id, reviews.c.buyer_id == actor.id, reviews.c.order_id.in_(ids),
    )}
    times = await _purchase_times(ids)
    available = [{"order_id": row["id"], "delivered_at": times.get(row["id"], row["created_at"])}
                 for row in delivered if row["id"] not in reviewed]
    return {"orders": available, "reason": None if available else "already_reviewed"}


@router.post("/review-photos", status_code=201)
@database.transactional
async def upload_review_photo(file: UploadFile = File(), actor: Principal = Depends(require("review.create"))):
    data, mime = await read_image(file)
    pending = await database.count(review_photos, review_photos.c.uploader_id == actor.id,
                                   review_photos.c.review_id.is_(None))
    if pending >= MAX_ORPHAN_PHOTOS:
        raise HTTPException(429, f"Bạn có tối đa {MAX_ORPHAN_PHOTOS} ảnh chưa gắn vào đánh giá")
    photo_id = generate_id()
    await database.insert(review_photos, {
        "id": photo_id, "uploader_id": actor.id, "review_id": None, "content_type": mime,
        "data": data, "created_at": now(),
    })
    return {"id": photo_id, "url": f"/api/v1/review-photos/{photo_id}"}


@router.get("/review-photos/{photo_id}")
async def review_photo(photo_id: str):
    photo = await database.fetch_one(review_photos, review_photos.c.id == photo_id)
    if not photo:
        raise HTTPException(404, "Không tìm thấy ảnh")
    return Response(photo["data"], media_type=photo["content_type"], headers={
        "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff",
    })


async def _validate_photos(photo_ids: list[str], actor: Principal, review_id: str | None = None) -> list[str]:
    """Photos must belong to the actor and be free (or already on this review)."""
    ids = list(dict.fromkeys(photo_ids))
    if len(ids) > MAX_REVIEW_PHOTOS:
        raise HTTPException(422, f"Tối đa {MAX_REVIEW_PHOTOS} ảnh cho mỗi đánh giá")
    if not ids:
        return ids
    rows = {row["id"]: row for row in (await database.execute(
        select(review_photos.c.id, review_photos.c.uploader_id, review_photos.c.review_id)
        .where(review_photos.c.id.in_(ids))
    )).mappings()}
    for photo_id in ids:
        row = rows.get(photo_id)
        if not row:
            raise HTTPException(422, "Ảnh đánh giá không tồn tại")
        if row["uploader_id"] != actor.id:
            raise HTTPException(403, "Không thể dùng ảnh của người khác")
        if row["review_id"] not in (None, review_id):
            raise HTTPException(422, "Ảnh đã được dùng cho đánh giá khác")
    return ids


async def _claim_photos(photo_ids: list[str], actor: Principal, review_id: str):
    ids = await _validate_photos(photo_ids, actor, review_id)
    if ids:
        await database.update(review_photos, {"review_id": review_id}, review_photos.c.id.in_(ids))


@router.get("/reviews/{product_id}")
async def list_reviews(
    product_id: str,
    sort: Literal["newest", "helpful", "rating_high", "rating_low"] = "newest",
    rating: int | None = Query(default=None, ge=1, le=5),
    with_photo: bool = False,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    actor: Principal | None = Depends(optional_user),
):
    if not await database.fetch_one(products, products.c.id == product_id, *public_products()):
        raise HTTPException(404, "Không tìm thấy sản phẩm")
    query = select(reviews, users.c.full_name.label("buyer_name")).join(
        users, users.c.id == reviews.c.buyer_id,
    ).where(reviews.c.product_id == product_id, reviews.c.is_visible == 1)
    rows = [dict(row) for row in (await database.execute(query)).mappings()]
    photos, helpful, voted = await _review_extras([row["id"] for row in rows], actor)

    ratings = [row["rating"] for row in rows]
    summary = {
        "avg_rating": round(sum(ratings) / len(ratings), 1) if ratings else 0.0,
        "total": len(rows),
        "distribution": {str(star): ratings.count(star) for star in range(1, 6)},
        "with_photo": sum(1 for row in rows if photos.get(row["id"])),
        "criteria_avg": {
            "freshness": _criteria_avg(rows, "freshness_rating"),
            "packaging": _criteria_avg(rows, "packaging_rating"),
            "accuracy": _criteria_avg(rows, "accuracy_rating"),
        },
    }

    filtered = [row for row in rows if (rating is None or row["rating"] == rating)
                and (not with_photo or photos.get(row["id"]))]
    filtered.sort(key=lambda row: _aware(row["created_at"]), reverse=True)
    if sort == "helpful":
        filtered.sort(key=lambda row: helpful.get(row["id"], 0), reverse=True)
    elif sort == "rating_high":
        filtered.sort(key=lambda row: row["rating"], reverse=True)
    elif sort == "rating_low":
        filtered.sort(key=lambda row: row["rating"])
    start = (page - 1) * limit
    page_rows = filtered[start:start + limit]
    times = await _purchase_times(list({row["order_id"] for row in page_rows}))
    items = [{
        "id": row["id"], "rating": row["rating"], "comment": row["comment"], "reply": row["reply"],
        "created_at": row["created_at"], "updated_at": row["updated_at"], "edited": row["updated_at"] is not None,
        "buyer_name": row["buyer_name"], "verified_purchase": True,
        "purchased_at": times.get(row["order_id"]),
        "helpful_count": helpful.get(row["id"], 0), "voted": row["id"] in voted,
        "photos": photos.get(row["id"], []), "criteria": _criteria(row),
        "is_mine": bool(actor and row["buyer_id"] == actor.id), "can_edit": _can_edit(row, actor),
    } for row in page_rows]
    return {"items": items, "summary": summary, "page": page, "limit": limit,
            "has_more": start + limit < len(filtered)}


@router.post("/reviews/{product_id}", status_code=201)
@database.transactional
async def create_review(product_id: str, data: ReviewInput, actor: Principal = Depends(require("review.create"))):
    order = await get_order(data.order_id, actor)
    if order["customer_id"] != actor.id or order["order_status"] != "delivered" or not any(
        item["product_id"] == product_id for item in order["items"]
    ):
        raise HTTPException(403, "Chỉ đánh giá sản phẩm đã mua và nhận hàng")
    product = await database.fetch_one(products, products.c.id == product_id)
    if not product:
        raise HTTPException(404, "Không tìm thấy sản phẩm")
    if await database.fetch_one(reviews, reviews.c.order_id == data.order_id,
                                reviews.c.product_id == product_id):
        raise HTTPException(409, "Bạn đã đánh giá sản phẩm trong đơn này")
    await _validate_photos(data.photo_ids, actor)
    review = {**data.model_dump(exclude={"photo_ids"}), "id": generate_id(), "buyer_id": actor.id,
              "product_id": product_id, "is_visible": True, "created_at": now()}
    await database.insert(reviews, review)
    await _claim_photos(data.photo_ids, actor, review["id"])
    if product.get("seller_id"):
        seller_exists = bool(await database.fetch_one(users, users.c.id == product["seller_id"]))
        if seller_exists:
            await notify(
                product["seller_id"],
                f"Sản phẩm {product['name']} vừa nhận đánh giá {data.rating} sao mới",
                f"/products/{product_id}#product-reviews",
            )
        if data.accuracy_rating is not None:
            trust = await recalculate_seller_trust(product["seller_id"], auto_revoke=True)
            if trust.get("newly_revoked") and seller_exists:
                await notify(
                    product["seller_id"],
                    f"Quyền tự duyệt AI của nhà vườn đã bị tạm khóa tự động: "
                    f"{trust.get('ai_auto_approve_revoked_reason') or 'Điểm đúng mô tả dưới ngưỡng cho phép.'}",
                    "/seller/products",
                )
    return {"id": review["id"]}


async def _owned_review(review_id: str, actor: Principal) -> dict:
    review = await database.fetch_one(reviews, reviews.c.id == review_id)
    if not review:
        raise HTTPException(404, "Không tìm thấy đánh giá")
    if review["buyer_id"] != actor.id:
        raise HTTPException(403, "Bạn không phải chủ đánh giá này")
    return review


@router.put("/reviews/{review_id}")
@database.transactional
async def edit_review(review_id: str, data: ReviewEdit, actor: Principal = Depends(require("review.create"))):
    review = await _owned_review(review_id, actor)
    if not review["is_visible"]:
        raise HTTPException(403, "Đánh giá đã bị ẩn, không thể chỉnh sửa")
    if now() - _aware(review["created_at"]) > timedelta(days=REVIEW_EDIT_DAYS):
        raise HTTPException(403, "Đã quá 7 ngày, không thể sửa đánh giá")
    values = {"rating": data.rating, "comment": data.comment, "updated_at": now()}
    for field in ("freshness_rating", "packaging_rating", "accuracy_rating"):
        if field in data.model_fields_set:
            values[field] = getattr(data, field)
    if data.photo_ids is not None:
        keep = await _validate_photos(data.photo_ids, actor, review_id)
        await _claim_photos(keep, actor, review_id)
        await database.delete(review_photos, review_photos.c.review_id == review_id,
                              review_photos.c.id.not_in(keep) if keep else review_photos.c.id.is_not(None))
    await database.update(reviews, values, reviews.c.id == review_id)
    if "accuracy_rating" in data.model_fields_set and data.accuracy_rating is not None:
        product = await database.fetch_one(products, products.c.id == review["product_id"])
        if product and product.get("seller_id"):
            trust = await recalculate_seller_trust(product["seller_id"], auto_revoke=True)
            if trust.get("newly_revoked") and await database.fetch_one(users, users.c.id == product["seller_id"]):
                await notify(
                    product["seller_id"],
                    f"Quyền tự duyệt AI của nhà vườn đã bị tạm khóa tự động: "
                    f"{trust.get('ai_auto_approve_revoked_reason') or 'Điểm đúng mô tả dưới ngưỡng cho phép.'}",
                    "/seller/products",
                )
    return {"id": review_id, "updated_at": values["updated_at"]}


@router.delete("/reviews/{review_id}")
@database.transactional
async def delete_review(review_id: str, actor: Principal = Depends(require("review.create"))):
    await _owned_review(review_id, actor)
    await database.delete(review_votes, review_votes.c.review_id == review_id)
    await database.delete(review_photos, review_photos.c.review_id == review_id)
    await database.delete(reviews, reviews.c.id == review_id)
    return {"deleted": True}


@router.post("/reviews/{review_id}/helpful")
@database.transactional
async def toggle_helpful(review_id: str, actor: Principal = Depends(require("catalog.read"))):
    review = await database.fetch_one(reviews, reviews.c.id == review_id, reviews.c.is_visible == 1)
    if not review:
        raise HTTPException(404, "Không tìm thấy đánh giá")
    if review["buyer_id"] == actor.id:
        raise HTTPException(403, "Không thể bình chọn đánh giá của chính mình")
    scope = (review_votes.c.review_id == review_id, review_votes.c.user_id == actor.id)
    if await database.fetch_one(review_votes, *scope):
        await database.delete(review_votes, *scope)
        voted = False
    else:
        await database.insert(review_votes, {"review_id": review_id, "user_id": actor.id, "created_at": now()})
        voted = True
    return {"helpful_count": await database.count(review_votes, review_votes.c.review_id == review_id),
            "voted": voted}


@router.get("/seller/reviews")
async def list_seller_reviews(
    rating: int | None = Query(default=None, ge=1, le=5),
    product_id: str | None = None,
    with_photo: bool = False,
    unanswered: bool = False,
    actor: Principal = Depends(require("seller.manage")),
):
    conditions = [products.c.seller_id == actor.id, reviews.c.is_visible == 1]
    if rating is not None:
        conditions.append(reviews.c.rating == rating)
    if product_id:
        conditions.append(reviews.c.product_id == product_id)
    if with_photo:
        conditions.append(exists().where(review_photos.c.review_id == reviews.c.id))
    if unanswered:
        conditions.append(reviews.c.reply.is_(None))
    stmt = (
        select(
            reviews.c.id,
            reviews.c.order_id,
            reviews.c.product_id,
            reviews.c.buyer_id,
            reviews.c.rating,
            reviews.c.comment,
            reviews.c.reply,
            reviews.c.is_visible,
            reviews.c.created_at,
            reviews.c.updated_at,
            reviews.c.freshness_rating,
            reviews.c.packaging_rating,
            reviews.c.accuracy_rating,
            products.c.name.label("product_name"),
            products.c.image_url.label("product_image_url"),
            users.c.full_name.label("buyer_name"),
        )
        .select_from(
            reviews
            .join(products, products.c.id == reviews.c.product_id)
            .join(users, users.c.id == reviews.c.buyer_id)
        )
        .where(*conditions)
        .order_by(
            case((reviews.c.reply.is_(None), 0), else_=1),
            reviews.c.created_at.desc(),
        )
    )
    rows = [dict(row) for row in (await database.execute(stmt)).mappings()]
    photos, helpful, _ = await _review_extras([row["id"] for row in rows], None)
    for row in rows:
        row["photos"] = photos.get(row["id"], [])
        row["criteria"] = _criteria(row)
        row["helpful_count"] = helpful.get(row["id"], 0)
        row["verified_purchase"] = True
        row["edited"] = row["updated_at"] is not None
    return {"items": rows}


@router.patch("/reviews/{review_id}/reply")
@database.transactional
async def reply_review(review_id: str, data: TextInput, actor: Principal = Depends(require("review.reply"))):
    conditions = [reviews.c.id == review_id, reviews.c.is_visible == 1]
    if not actor.has("product.moderate"):
        conditions.append(reviews.c.product_id.in_(select(products.c.id).where(products.c.seller_id == actor.id)))
    if not await database.update(reviews, {"reply": data.text}, *conditions):
        raise HTTPException(404, "Không tìm thấy đánh giá")
    review = await database.fetch_one(reviews, reviews.c.id == review_id)
    if review:
        await notify(
            review["buyer_id"],
            "Nhà vườn đã phản hồi đánh giá của bạn",
            f"/products/{review['product_id']}#product-reviews",
        )
    await audit(actor, "review.reply", "review", review_id)
    return {"reply": data.text}


@router.patch("/reviews/{review_id}/visibility")
@database.transactional
async def review_visibility(review_id: str, visible: bool, actor: Principal = Depends(require("report.resolve"))):
    if not await database.update(reviews, {"is_visible": visible}, reviews.c.id == review_id):
        raise HTTPException(404, "Không tìm thấy đánh giá")
    await audit(actor, "review.visibility", "review", review_id)
    return {"is_visible": visible}


@router.post("/reports", status_code=201)
@database.transactional
async def create_report(data: ReportInput, actor: Principal = Depends(require("report.create"))):
    extra: dict = {}
    if data.target_type == "ai_quality":
        if not actor.has("order.buy") or not data.order_id:
            raise HTTPException(403, "Báo cáo chất lượng cần đơn hàng của bạn")
        order = await get_order(data.order_id, actor)
        if order["customer_id"] != actor.id or order["order_status"] not in {"delivered", "returned"} or not any(
            item["product_id"] == data.target_id for item in order["items"]
        ):
            raise HTTPException(403, "Sản phẩm không thuộc đơn hàng đã nhận")
        product = await database.fetch_one(products, products.c.id == data.target_id)
        if product:
            extra["seller_id"] = product.get("seller_id")
            extra["claimed_grade"] = normalize_grade_label(product.get("ai_quality"))
    elif data.target_type == "seller":
        await public_seller(data.target_id)
        extra["seller_id"] = data.target_id
    elif data.target_type == "product":
        product = await database.fetch_one(products, products.c.id == data.target_id, *public_products())
        if not product:
            raise HTTPException(404, "Không tìm thấy sản phẩm")
        extra["seller_id"] = product.get("seller_id")
    elif not await database.fetch_one(reviews, reviews.c.id == data.target_id, reviews.c.is_visible == 1):
        raise HTTPException(404, "Không tìm thấy đánh giá")
    report_id = generate_id()
    await database.insert(reports, {
        **data.model_dump(exclude={"order_id"}),
        **extra,
        "id": report_id,
        "reporter_id": actor.id,
        "order_id": data.order_id if data.target_type == "ai_quality" else None,
        "status": "pending",
        "created_at": now(),
    })
    return {"id": report_id, "status": "pending"}


@router.post("/reports/quality-audit", status_code=201)
async def create_quality_audit_report(
    order_id: str = Form(min_length=1, max_length=64),
    product_id: str = Form(min_length=1, max_length=64),
    reason: str = Form(min_length=5, max_length=2000),
    image: UploadFile = File(),
    actor: Principal = Depends(require("report.create")),
):
    if not actor.has("order.buy"):
        raise HTTPException(403, "Báo cáo chất lượng cần đơn hàng của bạn")
    order = await get_order(order_id, actor)
    if (
        order["customer_id"] != actor.id
        or order["order_status"] not in {"delivered", "returned"}
        or not any(
            isinstance(item, dict) and item.get("product_id") == product_id
            for item in (order.get("items") or [])
        )
    ):
        raise HTTPException(403, "Sản phẩm không thuộc đơn hàng đã nhận")

    product = await database.fetch_one(products, products.c.id == product_id)
    if not product:
        raise HTTPException(404, "Không tìm thấy sản phẩm")

    image_bytes, mime = await ai_vision.read_image(image)
    audit_pred = await ai_vision.predict_image(image_bytes, product["name"], product.get("category"))

    claimed_grade = normalize_grade_label(product.get("ai_quality")) or "Loại 1"
    delivered_grade = (
        normalize_grade_label(audit_pred.get("quality_grade")) or audit_pred.get("quality_grade")
    )
    cmp = compare_quality_grades(claimed_grade, delivered_grade)

    fuzzy = audit_pred.get("fuzzy_assessment") or {}
    ai_audit_result = {
        "quality_grade": delivered_grade,
        "freshness_score": audit_pred.get("freshness_score"),
        "fuzzy_score": fuzzy.get("fuzzy_score") if isinstance(fuzzy, dict) else None,
        "defect_area_percent": audit_pred.get("defect_area_percent"),
        "defects": audit_pred.get("defects") or [],
        "early_decay_risk": audit_pred.get("early_decay_risk"),
        "is_rejected_quality": bool(audit_pred.get("is_rejected_quality")),
        "details": audit_pred.get("details"),
        "model_used": audit_pred.get("model_used"),
    }

    report_id = generate_id()
    seller_id = product.get("seller_id")
    delivered_freshness = audit_pred.get("freshness_score")

    async with database.transaction():
        await database.insert(reports, {
            "id": report_id,
            "reporter_id": actor.id,
            "target_type": "ai_quality",
            "target_id": product_id,
            "order_id": order_id,
            "reason": reason.strip(),
            "status": "pending",
            "seller_id": seller_id,
            "evidence_image": image_bytes,
            "evidence_mime": mime,
            "claimed_grade": cmp["claimed_grade"],
            "delivered_grade": cmp["delivered_grade"],
            "delivered_freshness": delivered_freshness,
            "grade_drop_levels": cmp["grade_drop_levels"],
            "ai_mismatch_detected": cmp["ai_mismatch_detected"],
            "ai_audit_result": ai_audit_result,
            "mismatch_confirmed": None,
            "created_at": now(),
        })
        if (
            cmp["ai_mismatch_detected"]
            and seller_id
            and await database.fetch_one(users, users.c.id == seller_id)
        ):
            await notify(
                seller_id,
                f"Cảnh báo AI đối chiếu khiếu nại: sản phẩm {product['name']} (đơn #{order_id[:8]}) "
                f"bị phát hiện dấu hiệu giao sai hạng ({cmp['claimed_grade']} -> {cmp['delivered_grade']}). "
                "Quản trị viên sẽ xem xét và xác minh.",
                "/seller/orders",
            )

    return {
        "id": report_id,
        "status": "pending",
        "order_id": order_id,
        "product_id": product_id,
        "seller_id": seller_id,
        "claimed_grade": cmp["claimed_grade"],
        "delivered_grade": cmp["delivered_grade"],
        "delivered_freshness": delivered_freshness,
        "grade_drop_levels": cmp["grade_drop_levels"],
        "ai_mismatch_detected": cmp["ai_mismatch_detected"],
        "ai_audit_result": ai_audit_result,
        "evidence_image_url": f"/api/v1/reports/{report_id}/evidence",
    }


@router.get("/reports/{report_id}/evidence")
async def report_evidence(report_id: str, actor: Principal = Depends(current_user)):
    report = await database.fetch_one(reports, reports.c.id == report_id)
    if not report:
        raise HTTPException(404, "Không tìm thấy báo cáo")
    is_allowed = (
        actor.has("report.resolve")
        or report.get("reporter_id") == actor.id
        or (bool(report.get("seller_id")) and report.get("seller_id") == actor.id)
    )
    if not is_allowed:
        raise HTTPException(403, "Bạn không có quyền xem ảnh bằng chứng này")
    if not report.get("evidence_image"):
        raise HTTPException(404, "Báo cáo không có ảnh bằng chứng")
    return Response(
        report["evidence_image"],
        media_type=report.get("evidence_mime") or "image/jpeg",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/reports")
async def list_reports(actor: Principal = Depends(require("report.resolve"))):
    stmt = (
        select(
            reports.c.id,
            reports.c.reporter_id,
            reports.c.target_type,
            reports.c.target_id,
            reports.c.order_id,
            reports.c.reason,
            reports.c.status,
            reports.c.handled_by,
            reports.c.resolution,
            reports.c.seller_id,
            reports.c.evidence_mime,
            reports.c.claimed_grade,
            reports.c.delivered_grade,
            reports.c.delivered_freshness,
            reports.c.grade_drop_levels,
            reports.c.ai_mismatch_detected,
            reports.c.ai_audit_result,
            reports.c.mismatch_confirmed,
            reports.c.created_at,
            case((reports.c.evidence_image.is_not(None), True), else_=False).label("has_evidence_image"),
        )
        .order_by(reports.c.created_at.desc())
        .limit(100)
    )
    rows = [dict(row) for row in (await database.execute(stmt)).mappings()]
    if not rows:
        return {"items": []}

    reporter_ids = {r["reporter_id"] for r in rows if r.get("reporter_id")}
    product_ids = {
        r["target_id"]
        for r in rows
        if r.get("target_type") in {"product", "ai_quality"} and r.get("target_id")
    }
    seller_ids = {
        r["target_id"] for r in rows if r.get("target_type") == "seller" and r.get("target_id")
    } | {r["seller_id"] for r in rows if r.get("seller_id")}
    review_ids = {
        r["target_id"] for r in rows if r.get("target_type") == "review" and r.get("target_id")
    }
    order_ids = {
        r["target_id"] for r in rows if r.get("target_type") == "order" and r.get("target_id")
    }

    reviews_by_id = {}
    if review_ids:
        rev_rows = await database.fetch_all(reviews, reviews.c.id.in_(review_ids))
        reviews_by_id = {rev["id"]: rev for rev in rev_rows}
        product_ids |= {rev["product_id"] for rev in rev_rows if rev.get("product_id")}

    products_by_id = {}
    if product_ids:
        prod_rows = await database.fetch_all(products, products.c.id.in_(product_ids))
        products_by_id = {p["id"]: p for p in prod_rows}
        seller_ids |= {p["seller_id"] for p in prod_rows if p.get("seller_id")}

    all_user_ids = reporter_ids | seller_ids
    users_by_id = {}
    if all_user_ids:
        user_rows = await database.fetch_all(users, users.c.id.in_(all_user_ids))
        users_by_id = {u["id"]: u for u in user_rows}

    farms_by_id = {}
    if seller_ids:
        farm_rows = await database.fetch_all(seller_profiles, seller_profiles.c.user_id.in_(seller_ids))
        farms_by_id = {f["user_id"]: f for f in farm_rows}

    orders_by_id = {}
    if order_ids:
        ord_rows = await database.fetch_all(orders, orders.c.id.in_(order_ids))
        orders_by_id = {o["id"]: o for o in ord_rows}

    trust_by_seller: dict[str, dict] = {}
    for sid in seller_ids:
        trust_by_seller[sid] = await get_seller_trust_status(sid)

    enriched = []
    for row in rows:
        reporter = users_by_id.get(row.get("reporter_id")) or {}
        reporter_name = reporter.get("full_name") or ""
        target_type = row.get("target_type")
        target_id = row.get("target_id") or ""
        resolved_seller_id = row.get("seller_id")

        if target_type in {"product", "ai_quality"}:
            prod = products_by_id.get(target_id)
            target_name = prod["name"] if prod else f"Sản phẩm #{target_id[:8]}"
            target_link = f"/products/{target_id}"
            if not resolved_seller_id and prod:
                resolved_seller_id = prod.get("seller_id")
        elif target_type == "seller":
            farm = farms_by_id.get(target_id)
            target_name = farm["farm_name"] if farm else f"Nhà vườn #{target_id[:8]}"
            target_link = f"/farms/{target_id}"
            if not resolved_seller_id:
                resolved_seller_id = target_id
        elif target_type == "review":
            rev = reviews_by_id.get(target_id)
            if rev:
                comment_text = (rev.get("comment") or "").strip()
                snippet = f"{comment_text[:60]}..." if len(comment_text) > 60 else comment_text
                prod = products_by_id.get(rev.get("product_id"))
                prod_name = prod["name"] if prod else "Sản phẩm"
                target_name = f"Đánh giá \"{snippet}\" — {prod_name}"
                target_link = f"/products/{rev['product_id']}#product-reviews"
                if not resolved_seller_id and prod:
                    resolved_seller_id = prod.get("seller_id")
            else:
                target_name = f"Đánh giá #{target_id[:8]}"
                target_link = "/admin/reports"
        elif target_type == "order":
            ord_ = orders_by_id.get(target_id)
            customer_suffix = f" ({ord_['customer_name']})" if ord_ and ord_.get("customer_name") else ""
            target_name = f"Đơn hàng #{target_id[:12]}{customer_suffix}"
            target_link = "/admin/orders"
        else:
            target_name = target_id
            target_link = "/admin/reports"

        farm_info = farms_by_id.get(resolved_seller_id) if resolved_seller_id else None
        seller_user = users_by_id.get(resolved_seller_id) if resolved_seller_id else None
        seller_name = (
            (farm_info.get("farm_name") if farm_info else None)
            or (seller_user.get("full_name") if seller_user else None)
            or None
        )
        has_evidence = bool(row.get("has_evidence_image"))

        enriched.append({
            **row,
            "seller_id": resolved_seller_id,
            "seller_name": seller_name,
            "seller_trust": trust_by_seller.get(resolved_seller_id) if resolved_seller_id else None,
            "has_evidence_image": has_evidence,
            "evidence_image_url": f"/api/v1/reports/{row['id']}/evidence" if has_evidence else None,
            "reporter_name": reporter_name,
            "target_name": target_name,
            "target_link": target_link,
        })
    return {"items": enriched}


@router.patch("/reports/{report_id}")
@database.transactional
async def resolve_report(
    report_id: str,
    data: ReportResolveInput,
    actor: Principal = Depends(require("report.resolve")),
):
    existing = await database.fetch_one(
        reports, reports.c.id == report_id, reports.c.status == "pending",
    )
    if not existing:
        raise HTTPException(404, "Không tìm thấy báo cáo đang chờ xử lý")

    resolved_seller_id = existing.get("seller_id")
    if not resolved_seller_id:
        if existing.get("target_type") in {"product", "ai_quality"} and existing.get("target_id"):
            prod = await database.fetch_one(products, products.c.id == existing["target_id"])
            if prod:
                resolved_seller_id = prod.get("seller_id")
        elif existing.get("target_type") == "seller" and existing.get("target_id"):
            resolved_seller_id = existing["target_id"]

    updates: dict = {
        "status": "resolved",
        "handled_by": actor.id,
        "resolution": data.text,
    }
    if data.confirm_mismatch is not None:
        updates["mismatch_confirmed"] = data.confirm_mismatch
    if resolved_seller_id and not existing.get("seller_id"):
        updates["seller_id"] = resolved_seller_id

    if not await database.update(
        reports, updates, reports.c.id == report_id, reports.c.status == "pending",
    ):
        raise HTTPException(404, "Không tìm thấy báo cáo đang chờ xử lý")

    seller_trust = None
    if data.confirm_mismatch is True and resolved_seller_id:
        seller_trust = await recalculate_seller_trust(resolved_seller_id, auto_revoke=True)
        if seller_trust.get("newly_revoked") and await database.fetch_one(users, users.c.id == resolved_seller_id):
            await notify(
                resolved_seller_id,
                f"Quyền tự duyệt AI của nhà vườn đã bị tạm khóa tự động: "
                f"{seller_trust.get('ai_auto_approve_revoked_reason') or 'Xác nhận giao sai hạng chất lượng.'} "
                "Các sản phẩm mới sẽ cần quản trị viên duyệt thủ công.",
                "/seller/products",
            )
    elif resolved_seller_id and data.confirm_mismatch is False:
        seller_trust = await get_seller_trust_status(resolved_seller_id)

    await notify(existing["reporter_id"], f"Báo cáo đã được xử lý: {data.text}")
    await audit(actor, "report.resolve", "report", report_id)
    final_confirmed = (
        data.confirm_mismatch
        if data.confirm_mismatch is not None
        else existing.get("mismatch_confirmed")
    )
    return {
        "status": "resolved",
        "mismatch_confirmed": final_confirmed,
        "seller_trust": seller_trust,
    }


@router.get("/notifications")
async def list_notifications(actor: Principal = Depends(require("account.manage"))):
    return {"items": await database.fetch_all(notifications, notifications.c.user_id == actor.id,
                                               order_by=(notifications.c.created_at.desc(),), limit=100)}


@router.patch("/notifications/{notification_id}")
@database.transactional
async def mark_read(notification_id: str, actor: Principal = Depends(require("account.manage"))):
    if not await database.update(notifications, {"is_read": True}, notifications.c.id == notification_id,
                                 notifications.c.user_id == actor.id):
        raise HTTPException(404, "Không tìm thấy thông báo")
    return {"is_read": True}


def _chat_scope(actor: Principal):
    scopes = []
    if actor.has("chat.buy"):
        scopes.append(messages.c.buyer_id == actor.id)
    if actor.has("chat.sell"):
        scopes.append(messages.c.seller_id == actor.id)
    return or_(*scopes)


async def _chat_lookups(
    user_ids: set[str],
    seller_ids: set[str],
    product_ids: set[str],
    order_ids: set[str],
):
    users_by_id = {}
    if user_ids:
        user_rows = await database.fetch_all(users, users.c.id.in_(user_ids))
        users_by_id = {row["id"]: row for row in user_rows}

    farms_by_id = {}
    if seller_ids:
        farm_rows = await database.fetch_all(seller_profiles, seller_profiles.c.user_id.in_(seller_ids))
        farms_by_id = {row["user_id"]: row for row in farm_rows}

    products_by_id = {}
    if product_ids:
        product_rows = await database.fetch_all(products, products.c.id.in_(product_ids))
        products_by_id = {row["id"]: row for row in product_rows}

    orders_by_id = {}
    if order_ids:
        order_rows = await database.fetch_all(orders, orders.c.id.in_(order_ids))
        orders_by_id = {row["id"]: row for row in order_rows}

    return users_by_id, farms_by_id, products_by_id, orders_by_id


def _format_message(
    row: dict,
    users_by_id: dict,
    farms_by_id: dict,
    products_by_id: dict,
    orders_by_id: dict,
) -> dict:
    buyer_name = (users_by_id.get(row["buyer_id"]) or {}).get("full_name") or ""
    seller_name = (users_by_id.get(row["seller_id"]) or {}).get("full_name") or ""
    farm = farms_by_id.get(row["seller_id"]) or {}
    prod = products_by_id.get(row.get("product_id")) if row.get("product_id") else None
    ord_ = orders_by_id.get(row.get("order_id")) if row.get("order_id") else None
    return {
        **row,
        "is_read": bool(row.get("is_read")),
        "buyer_name": buyer_name,
        "seller_name": seller_name,
        "farm_name": farm.get("farm_name") or seller_name,
        "farm_region": farm.get("region") or "",
        "farm_image_url": farm.get("image_url"),
        "product_name": prod.get("name") if prod else None,
        "product_price": prod.get("price") if prod else None,
        "product_unit": prod.get("unit") if prod else None,
        "product_image_url": prod.get("image_url") if prod else None,
        "order_status": ord_.get("order_status") if ord_ else None,
        "order_total": ord_.get("total_amount") if ord_ else None,
    }


@router.get("/messages")
async def list_messages(
    buyer_id: str | None = None,
    seller_id: str | None = None,
    limit: int = Query(default=200, ge=1, le=500),
    actor: Principal = Depends(CHAT),
):
    base_scope = _chat_scope(actor)
    conditions = [base_scope]
    if buyer_id:
        conditions.append(messages.c.buyer_id == buyer_id)
    if seller_id:
        conditions.append(messages.c.seller_id == seller_id)

    filtered_rows = await database.fetch_all(
        messages, *conditions, order_by=(messages.c.created_at.desc(),), limit=limit,
    )
    all_actor_rows = await database.fetch_all(
        messages, base_scope, order_by=(messages.c.created_at.desc(),),
    )

    combined = filtered_rows + all_actor_rows
    user_ids = {r["buyer_id"] for r in combined} | {r["seller_id"] for r in combined}
    seller_ids = {r["seller_id"] for r in combined}
    product_ids = {r["product_id"] for r in filtered_rows if r.get("product_id")}
    order_ids = {r["order_id"] for r in filtered_rows if r.get("order_id")}

    users_by_id, farms_by_id, products_by_id, orders_by_id = await _chat_lookups(
        user_ids, seller_ids, product_ids, order_ids,
    )

    items = [
        _format_message(row, users_by_id, farms_by_id, products_by_id, orders_by_id)
        for row in filtered_rows
    ]

    conv_map: dict[tuple[str, str], dict] = {}
    for row in all_actor_rows:
        key = (row["buyer_id"], row["seller_id"])
        is_unread = row["sender_id"] != actor.id and not bool(row.get("is_read"))
        if key not in conv_map:
            buyer_name = (users_by_id.get(row["buyer_id"]) or {}).get("full_name") or ""
            seller_name = (users_by_id.get(row["seller_id"]) or {}).get("full_name") or ""
            farm = farms_by_id.get(row["seller_id"]) or {}
            conv_map[key] = {
                "buyer_id": row["buyer_id"],
                "seller_id": row["seller_id"],
                "buyer_name": buyer_name,
                "seller_name": seller_name,
                "farm_name": farm.get("farm_name") or seller_name,
                "farm_region": farm.get("region") or "",
                "farm_image_url": farm.get("image_url"),
                "last_message": row["body"],
                "last_sender_id": row["sender_id"],
                "last_message_at": row["created_at"],
                "unread_count": 1 if is_unread else 0,
            }
        elif is_unread:
            conv_map[key]["unread_count"] += 1

    conversations = sorted(conv_map.values(), key=lambda c: c["last_message_at"], reverse=True)
    total_unread = sum(c["unread_count"] for c in conversations)
    return {"items": items, "conversations": conversations, "unread_count": total_unread}


@router.get("/messages/unread-count")
async def unread_messages_count(actor: Principal = Depends(CHAT)):
    total_unread = await database.count(
        messages,
        _chat_scope(actor),
        messages.c.sender_id != actor.id,
        messages.c.is_read == False,
    )
    return {"unread_count": total_unread}


@router.patch("/messages/read")
@database.transactional
async def mark_thread_read(data: ReadThreadInput, actor: Principal = Depends(CHAT)):
    is_buyer = actor.has("chat.buy") and actor.id == data.buyer_id
    is_seller = actor.has("chat.sell") and actor.id == data.seller_id
    if not (is_buyer or is_seller):
        raise HTTPException(403, "Bạn không thuộc cuộc trò chuyện này")
    updated = await database.update(
        messages,
        {"is_read": True, "read_at": now()},
        messages.c.buyer_id == data.buyer_id,
        messages.c.seller_id == data.seller_id,
        messages.c.sender_id != actor.id,
        messages.c.is_read == False,
    )
    return {"updated": updated}


@router.post("/messages", status_code=201)
@database.transactional
async def send_message(data: ChatInput, actor: Principal = Depends(CHAT)):
    if data.buyer_id == data.seller_id:
        raise HTTPException(422, "Chọn người nhận khác tài khoản của bạn")
    is_buyer = actor.has("chat.buy") and actor.id == data.buyer_id
    is_seller = actor.has("chat.sell") and actor.id == data.seller_id
    if not (is_buyer or is_seller):
        raise HTTPException(403, "Bạn không thuộc cuộc trò chuyện này")
    await public_seller(data.seller_id)
    buyer = await database.fetch_one(users, users.c.id == data.buyer_id, users.c.is_active == 1)
    if not buyer or "BUYER" not in await get_roles(data.buyer_id):
        raise HTTPException(404, "Không tìm thấy người mua")
    if is_seller:
        has_message = await database.fetch_one(
            messages, messages.c.buyer_id == data.buyer_id, messages.c.seller_id == data.seller_id,
        )
        has_order = await database.fetch_one(
            orders, orders.c.customer_id == data.buyer_id, orders.c.seller_id == data.seller_id,
        )
        if not has_message and not has_order:
            raise HTTPException(403, "Người mua cần mở cuộc trò chuyện trước")

    product_id = (data.product_id or "").strip() or None
    if product_id:
        product = await database.fetch_one(products, products.c.id == product_id)
        if not product:
            raise HTTPException(404, "Không tìm thấy sản phẩm")
        if product["seller_id"] != data.seller_id:
            raise HTTPException(422, "Sản phẩm không thuộc nhà vườn này")

    order_id = (data.order_id or "").strip() or None
    if order_id:
        order_row = await database.fetch_one(orders, orders.c.id == order_id)
        if not order_row:
            raise HTTPException(404, "Không tìm thấy đơn hàng")
        if order_row["customer_id"] != data.buyer_id or order_row["seller_id"] != data.seller_id:
            raise HTTPException(403, "Đơn hàng không thuộc cuộc trò chuyện này")

    row = {
        "id": generate_id(),
        "buyer_id": data.buyer_id,
        "seller_id": data.seller_id,
        "sender_id": actor.id,
        "body": data.text,
        "product_id": product_id,
        "order_id": order_id,
        "is_read": False,
        "read_at": None,
        "created_at": now(),
    }
    await database.insert(messages, row)
    await notify(
        data.seller_id if is_buyer else data.buyer_id,
        "Bạn có tin nhắn mới",
        f"/messages?buyer={data.buyer_id}&seller={data.seller_id}",
    )
    users_by_id, farms_by_id, products_by_id, orders_by_id = await _chat_lookups(
        {data.buyer_id, data.seller_id},
        {data.seller_id},
        {product_id} if product_id else set(),
        {order_id} if order_id else set(),
    )
    return _format_message(row, users_by_id, farms_by_id, products_by_id, orders_by_id)
