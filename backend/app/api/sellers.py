"""Seller applications, private verification documents and public storefronts."""
from datetime import datetime, timezone
from io import BytesIO
from pathlib import PurePath
from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field, HttpUrl
from sqlalchemy import Float, case, cast, func, or_, select

from app.core import database
from app.core.access import (
    Principal, audit, current_user, grant_role, get_roles, notify, optional_user, primary_role, require,
)
from app.core.seller_trust import get_seller_trust_status
from app.core.tables import (
    orders, products, reports, reviews, seller_documents, seller_follows, seller_profiles, user_roles, users,
)
from app.utils.helpers import generate_id

router = APIRouter(prefix="/sellers", tags=["Sellers"])
MAX_DOCUMENT = 5 * 1024 * 1024


class SellerProfileUpdate(BaseModel):
    farm_name: str = Field(min_length=2, max_length=180)
    region: str = Field(min_length=2, max_length=180)
    description: str = Field(default="", max_length=4000)
    image_url: HttpUrl | None = None


class SellerDecision(BaseModel):
    status: Literal["approved", "rejected"]
    reason: str = Field(default="", max_length=2000)


class AutoApprovalUpdate(BaseModel):
    revoked: bool
    reason: str = Field(default="", max_length=500)


async def application(user_id: str):
    profile = await database.fetch_one(seller_profiles, seller_profiles.c.user_id == user_id)
    if not profile:
        return None
    statement = select(
        seller_documents.c.id, seller_documents.c.doc_type, seller_documents.c.filename,
    ).where(seller_documents.c.seller_id == user_id)
    documents = [dict(row) for row in (await database.execute(statement)).mappings()]
    trust = await get_seller_trust_status(user_id)
    return {
        **profile,
        "documents": documents,
        "trust_score": trust["trust_score"],
        "mismatch_strikes": trust["mismatch_strikes"],
        "avg_accuracy_rating": trust["avg_accuracy_rating"],
        "accuracy_review_count": trust["accuracy_review_count"],
        "ai_auto_approve_revoked": trust["ai_auto_approve_revoked"],
        "ai_auto_approve_revoked_reason": trust["ai_auto_approve_revoked_reason"],
        "ai_auto_approve_revoked_at": trust["ai_auto_approve_revoked_at"],
    }


@router.get("/me")
async def own_application(actor: Principal = Depends(require("seller.apply", "seller.manage"))):
    return await application(actor.id)


def identify_document(content: bytes) -> str:
    if content.startswith(b"%PDF-"):
        return "application/pdf"
    try:
        with Image.open(BytesIO(content)) as image:
            mime = {"PNG": "image/png", "JPEG": "image/jpeg"}.get(image.format)
            image.verify()
            if mime:
                return mime
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError):
        pass
    raise HTTPException(422, "Giấy tờ phải là PDF, JPEG hoặc PNG")


@router.post("/applications", status_code=201)
async def submit_application(
    farm_name: str = Form(min_length=2, max_length=180),
    region: str = Form(min_length=2, max_length=180),
    description: str = Form(default="", max_length=4000),
    identity: UploadFile = File(),
    certification: UploadFile | None = File(default=None),
    certification_type: Literal["vietgap", "organic"] = Form(default="vietgap"),
    actor: Principal = Depends(require("seller.apply")),
):
    now = datetime.now(timezone.utc)
    documents = []
    for doc_type, upload in (("identity", identity), (certification_type, certification)):
        if upload is None or not upload.filename:
            continue
        content = await upload.read(MAX_DOCUMENT + 1)
        if len(content) > MAX_DOCUMENT:
            raise HTTPException(413, "Mỗi giấy tờ tối đa 5 MB")
        documents.append({
            "id": generate_id(), "seller_id": actor.id, "doc_type": doc_type,
            "filename": PurePath(upload.filename.replace("\\", "/")).name[:220],
            "mime_type": identify_document(content), "file_data": content, "uploaded_at": now,
        })
    if not any(doc["doc_type"] == "identity" for doc in documents):
        raise HTTPException(422, "Cần giấy tờ xác minh danh tính")
    if len(farm_name.strip()) < 2 or len(region.strip()) < 2:
        raise HTTPException(422, "Cần nhập tên nhà vườn và vùng trồng")
    async with database.transaction():
        existing = await database.fetch_one(seller_profiles, seller_profiles.c.user_id == actor.id)
        if existing and existing["status"] != "rejected":
            raise HTTPException(409, "Hồ sơ đã được gửi hoặc đã được duyệt")
        values = {"farm_name": farm_name.strip(), "region": region.strip(), "description": description,
                  "status": "pending", "submitted_at": now, "reviewed_at": None,
                  "reviewed_by": None, "reject_reason": None}
        if existing:
            await database.update(seller_profiles, values, seller_profiles.c.user_id == actor.id)
            await database.delete(seller_documents, seller_documents.c.seller_id == actor.id)
        else:
            await database.insert(seller_profiles, {**values, "user_id": actor.id})
        for document in documents:
            await database.insert(seller_documents, document)
    return await application(actor.id)


@router.get("/applications")
async def list_applications(
    status: Literal["pending", "approved", "rejected"] = "pending",
    actor: Principal = Depends(require("seller.review")),
):
    rows = await database.fetch_all(seller_profiles, seller_profiles.c.status == status,
                                    order_by=(seller_profiles.c.submitted_at.desc(),), limit=100)
    return {"items": [await application(row["user_id"]) for row in rows]}


@router.patch("/applications/{user_id}")
@database.transactional
async def decide_application(user_id: str, decision: SellerDecision, actor: Principal = Depends(require("seller.review"))):
    if decision.status == "rejected" and not decision.reason.strip():
        raise HTTPException(422, "Cần nhập lý do từ chối")
    updated = await database.update(seller_profiles, {
        "status": decision.status, "reviewed_by": actor.id, "reviewed_at": datetime.now(timezone.utc),
        "reject_reason": decision.reason.strip() if decision.status == "rejected" else None,
    }, seller_profiles.c.user_id == user_id, seller_profiles.c.status == "pending")
    if not updated:
        raise HTTPException(409, "Hồ sơ không còn chờ duyệt")
    if decision.status == "approved":
        await grant_role(user_id, "SELLER")
        await database.update(users, {"role": primary_role(await get_roles(user_id))}, users.c.id == user_id)
    await audit(actor, f"seller.{decision.status}", "seller", user_id)
    return await application(user_id)


@router.get("/documents/{document_id}")
async def read_document(document_id: str, actor: Principal = Depends(current_user)):
    scoped = [seller_documents.c.id == document_id]
    if not actor.has("seller.review"):
        scoped.append(seller_documents.c.seller_id == actor.id)
    document = await database.fetch_one(seller_documents, *scoped)
    if not document:
        raise HTTPException(404, "Không tìm thấy giấy tờ")
    return Response(document["file_data"], media_type=document["mime_type"], headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(document['filename'], safe='')}",
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    })


@router.put("/{user_id}")
@database.transactional
async def update_seller(user_id: str, data: SellerProfileUpdate,
                        actor: Principal = Depends(require("seller.manage", "seller.review"))):
    if not actor.has("seller.review") and actor.id != user_id:
        raise HTTPException(404, "Không tìm thấy nhà vườn")
    if not await database.update(seller_profiles, data.model_dump(mode="json"),
                                 seller_profiles.c.user_id == user_id, seller_profiles.c.status == "approved"):
        raise HTTPException(404, "Không tìm thấy nhà vườn")
    await audit(actor, "seller.profile", "seller", user_id)
    return await public_seller(user_id, actor_id=actor.id)


async def public_seller(user_id: str, actor_id: str | None = None):
    statement = select(*(seller_profiles.c[key] for key in (
        "user_id", "farm_name", "region", "description", "image_url",
    ))).where(seller_profiles.c.user_id == user_id, seller_profiles.c.status == "approved",
              seller_profiles.c.user_id.in_(select(users.c.id).where(users.c.is_active == 1)),
              seller_profiles.c.user_id.in_(select(user_roles.c.user_id).where(user_roles.c.role_code == "SELLER")))
    row = (await database.execute(statement)).mappings().first()
    if not row:
        raise HTTPException(404, "Không tìm thấy nhà vườn")

    follower_count = await database.count(seller_follows, seller_follows.c.seller_id == user_id)
    is_following = (
        bool(await database.fetch_one(
            seller_follows,
            seller_follows.c.seller_id == user_id,
            seller_follows.c.user_id == actor_id,
        ))
        if actor_id
        else False
    )
    product_count = await database.count(
        products, products.c.seller_id == user_id, products.c.status == "published",
    )
    review_stmt = (
        select(
            func.count(reviews.c.id).label("cnt"),
            func.avg(cast(reviews.c.rating, Float)).label("avg_rating"),
        )
        .select_from(reviews.join(products, products.c.id == reviews.c.product_id))
        .where(products.c.seller_id == user_id, reviews.c.is_visible == 1)
    )
    review_stats = (await database.execute(review_stmt)).mappings().first()
    review_count = int(review_stats["cnt"] or 0) if review_stats else 0
    avg_rating = (
        round(float(review_stats["avg_rating"]), 1)
        if review_stats and review_stats["avg_rating"] is not None
        else 0.0
    )
    completed_orders = await database.count(
        orders, orders.c.seller_id == user_id, orders.c.order_status == "delivered",
    )
    trust = await get_seller_trust_status(user_id)

    return {
        **dict(row),
        "follower_count": follower_count,
        "is_following": is_following,
        "product_count": product_count,
        "review_count": review_count,
        "avg_rating": avg_rating,
        "completed_orders": completed_orders,
        "trust_score": trust["trust_score"],
        "mismatch_strikes": trust["mismatch_strikes"],
        "avg_accuracy_rating": trust["avg_accuracy_rating"],
        "accuracy_review_count": trust["accuracy_review_count"],
        "ai_auto_approve_revoked": trust["ai_auto_approve_revoked"],
        "ai_auto_approve_revoked_reason": trust["ai_auto_approve_revoked_reason"],
    }


@router.get("/{user_id}/trust")
async def get_seller_trust(user_id: str, actor: Principal = Depends(current_user)):
    if actor.id != user_id and not actor.has("seller.review"):
        raise HTTPException(403, "Bạn không có quyền xem thông tin uy tín nhà vườn này")
    trust = await get_seller_trust_status(user_id)
    stmt = (
        select(
            reports.c.id,
            reports.c.order_id,
            reports.c.target_id,
            reports.c.reason,
            reports.c.status,
            reports.c.claimed_grade,
            reports.c.delivered_grade,
            reports.c.delivered_freshness,
            reports.c.grade_drop_levels,
            reports.c.ai_mismatch_detected,
            reports.c.mismatch_confirmed,
            reports.c.resolution,
            reports.c.created_at,
            case((reports.c.evidence_image.is_not(None), True), else_=False).label("has_evidence_image"),
        )
        .where(
            reports.c.seller_id == user_id,
            or_(
                reports.c.ai_mismatch_detected == True,  # noqa: E712
                reports.c.mismatch_confirmed == True,  # noqa: E712
            ),
        )
        .order_by(reports.c.created_at.desc())
        .limit(20)
    )
    mismatch_rows = [dict(r) for r in (await database.execute(stmt)).mappings()]
    recent_mismatches = [
        {
            "id": r["id"],
            "order_id": r["order_id"],
            "product_id": r["target_id"],
            "reason": r["reason"],
            "status": r["status"],
            "claimed_grade": r["claimed_grade"],
            "delivered_grade": r["delivered_grade"],
            "delivered_freshness": r["delivered_freshness"],
            "grade_drop_levels": r["grade_drop_levels"],
            "ai_mismatch_detected": r["ai_mismatch_detected"],
            "mismatch_confirmed": r["mismatch_confirmed"],
            "resolution": r["resolution"],
            "created_at": r["created_at"],
            "has_evidence_image": bool(r["has_evidence_image"]),
            "evidence_image_url": f"/api/v1/reports/{r['id']}/evidence" if r["has_evidence_image"] else None,
        }
        for r in mismatch_rows
    ]
    return {**trust, "recent_mismatches": recent_mismatches}


@router.patch("/{user_id}/auto-approval")
@database.transactional
async def update_seller_auto_approval(
    user_id: str,
    data: AutoApprovalUpdate,
    actor: Principal = Depends(require("seller.review")),
):
    profile = await database.fetch_one(seller_profiles, seller_profiles.c.user_id == user_id)
    if not profile:
        raise HTTPException(404, "Không tìm thấy hồ sơ nhà vườn")

    clean_reason = data.reason.strip()
    if data.revoked:
        reason_text = (clean_reason or "Quản trị viên tạm khóa quyền tự duyệt AI.")[:500]
        await database.update(
            seller_profiles,
            {
                "ai_auto_approve_revoked": True,
                "ai_auto_approve_revoked_reason": reason_text,
                "ai_auto_approve_revoked_at": datetime.now(timezone.utc),
            },
            seller_profiles.c.user_id == user_id,
        )
        await audit(actor, "seller.auto_approval.revoke", "seller", user_id)
        if await database.fetch_one(users, users.c.id == user_id):
            await notify(
                user_id,
                f"Quản trị viên đã tạm khóa quyền tự duyệt AI của nhà vườn: {reason_text}",
                "/seller/products",
            )
    else:
        await database.update(
            seller_profiles,
            {
                "ai_auto_approve_revoked": False,
                "ai_auto_approve_revoked_reason": None,
                "ai_auto_approve_revoked_at": None,
            },
            seller_profiles.c.user_id == user_id,
        )
        await audit(actor, "seller.auto_approval.restore", "seller", user_id)
        if await database.fetch_one(users, users.c.id == user_id):
            msg = (
                f"Quản trị viên đã khôi phục quyền tự duyệt AI cho nhà vườn: {clean_reason}"
                if clean_reason
                else "Quản trị viên đã khôi phục quyền tự duyệt AI cho nhà vườn."
            )
            await notify(user_id, msg, "/seller/products")

    return await get_seller_trust_status(user_id)


@router.get("/{user_id}")
async def get_public_seller(user_id: str, actor: Principal | None = Depends(optional_user)):
    return await public_seller(user_id, actor_id=actor.id if actor else None)
