"""Seller batch capture, moderation and public traceability."""

import asyncio
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import hmac
from io import BytesIO
import secrets
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, HTTPException, Path, Request, UploadFile
from fastapi.responses import Response
from PIL import Image, ImageDraw, ImageOps
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.api.ai_vision import (
    GRADES,
    confirm_prediction_label,
    is_rejected_grade,
    normalize_grade_label,
    predict_image,
    read_image,
    require_real_prediction,
    store_prediction,
)
from app.core import database
from app.core.access import Principal, audit, require
from app.core.batch_stock import expiry_instant, local_today, published_stock
from app.core.batch_tables import batch_photos, batches, capture_sessions, trace_scans
from app.core.config import settings
from app.core.inventory_ledger import record_inventory_movement
from app.core.tables import ai_labels, ai_predictions, seller_profiles, products

router = APIRouter(tags=["Harvest batches"])
SELLER = require("product.manage")
MODERATOR = require("ai.manage")
PHOTO_READER = require("product.manage", "ai.manage")
SESSION_TTL = timedelta(minutes=30)
Angle = Literal["overview", "closeup", "scale", "label"]
TraceToken = Annotated[str, Path(pattern=r"^[a-f0-9]{36}$")]
ANGLES = ("overview", "closeup", "scale", "label")
TRACE_STATES = {"published", "sold_out", "expired", "revoked"}
PRIVATE_HEADERS = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}


class BatchInput(BaseModel):
    product_id: str = Field(min_length=1, max_length=64)
    harvest_date: date
    expires_on: date
    quantity_kg: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    region: str | None = Field(default=None, max_length=180)


class BatchReview(BaseModel):
    approve: bool
    label: str | None = Field(default=None, min_length=1, max_length=100)


def visible_status(row: dict) -> str:
    if row["revoked_at"]:
        return "revoked"
    if row["expires_on"] < local_today():
        return "expired"
    return row["status"]


def private_session(session: dict | None) -> dict | None:
    if session is None:
        return None
    return {key: session[key] for key in ("id", "challenge_code", "expires_at", "status")}


async def current_session(batch_id: str):
    rows = await database.fetch_all(
        capture_sessions, capture_sessions.c.batch_id == batch_id,
        order_by=(capture_sessions.c.issued_at.desc(),), limit=1,
    )
    return rows[0] if rows else None


async def photo_angles(session_id: str):
    result = await database.execute(select(batch_photos.c.angle).where(batch_photos.c.session_id == session_id))
    available = set(result.scalars())
    return [angle for angle in ANGLES if angle in available]


async def prediction_summary(prediction_id: str | None, *, public=False):
    if prediction_id is None:
        return None
    result = await database.execute(select(
        ai_predictions.c.id, ai_predictions.c.result, ai_predictions.c.final_label, ai_predictions.c.needs_review,
        ai_predictions.c.prev_hash, ai_predictions.c.record_hash, ai_predictions.c.image_sha256,
    ).where(ai_predictions.c.id == prediction_id))
    row = result.mappings().one()
    raw = row["result"]
    summary = {key: raw[key] for key in ("quality_grade", "confidence", "model_used", "analyzed_at")}
    for extra_key in (
        "freshness_score", "defects", "defect_area_percent", "maturity_stage", "maturity_label",
        "early_decay_risk", "estimated_shelf_life_days", "physical_metrics", "fuzzy_assessment",
        "criteria_evaluation", "matched_produce_code", "integrity", "is_rejected_quality",
    ):
        if extra_key in raw:
            summary[extra_key] = raw[extra_key]
    if "integrity" not in summary and row["record_hash"]:
        summary["integrity"] = {
            "prev_hash": row["prev_hash"],
            "record_hash": row["record_hash"],
            "image_sha256": row["image_sha256"],
            "algorithm": "SHA-256-CHAIN-V1",
        }
    if public and row["final_label"]:
        summary["quality_grade"] = row["final_label"]
    if public and summary["model_used"] == "demo":
        summary["confidence"] = None
    effective_grade = normalize_grade_label(row["final_label"] or raw.get("quality_grade"))
    is_rejected = bool(raw.get("is_rejected_quality") is True or effective_grade == GRADES[3])
    return {
        **summary,
        "id": row["id"],
        "final_label": row["final_label"],
        "needs_review": row["needs_review"],
        "is_rejected_quality": is_rejected,
        "auto_approved": raw.get("auto_approved", False) and not row["needs_review"] and not is_rejected,
    }


async def batch_summary(row: dict) -> dict:
    session = await current_session(row["id"])
    angles = await photo_angles(session["id"]) if session else []
    token = row["trace_token"]
    return {
        **{key: row[key] for key in (
            "id", "product_id", "product_name", "lot_code", "region", "harvest_date", "packed_at", "expires_on",
            "quantity_kg", "remaining_kg", "review_reason", "trace_token",
        )},
        "status": visible_status(row),
        "session": private_session(session),
        "photos": [{"angle": angle, "image_path": f"/api/v1/batches/{row['id']}/photos/{angle}"} for angle in angles],
        "prediction": await prediction_summary(row["ai_prediction_id"]),
        "trace_path": f"/t/{token}" if token else None,
    }


async def private_batch(batch_id: str, actor: Principal, *, moderate=False):
    conditions = [batches.c.id == batch_id]
    if not moderate:
        conditions.append(batches.c.seller_id == actor.id)
    row = await database.fetch_one(batches, *conditions)
    if row is None:
        raise HTTPException(404, "Không tìm thấy lô hàng")
    return row


@router.get("/batches")
async def list_batches(actor: Principal = Depends(SELLER)):
    rows = await database.fetch_all(
        batches, batches.c.seller_id == actor.id,
        order_by=(batches.c.packed_at.desc(),), limit=100,
    )
    return {"items": [await batch_summary(row) for row in rows]}


@router.post("/batches", status_code=201)
@database.transactional
async def create_batch(data: BatchInput, actor: Principal = Depends(SELLER)):
    product = await database.fetch_one(
        products, products.c.id == data.product_id, products.c.seller_id == actor.id, products.c.status != "deleted",
    )
    if not product:
        raise HTTPException(404, "Không tìm thấy sản phẩm của nhà vườn")
    if (product["unit"] or "kg").strip().lower() != "kg":
        raise HTTPException(422, "Chỉ tạo lô cho sản phẩm bán theo kg")
    today = local_today()
    if data.harvest_date > today or data.expires_on < today:
        raise HTTPException(422, "Ngày thu hoạch không được ở tương lai và hạn dùng không được ở quá khứ")
    row = {
        "id": secrets.token_hex(16),
        "seller_id": actor.id,
        "product_id": product["id"],
        "product_name": product["name"][:200],
        "lot_code": f"LO-{secrets.token_hex(6).upper()}",
        "region": (data.region or "").strip() or None,
        "harvest_date": data.harvest_date,
        "packed_at": datetime.now(timezone.utc),
        "expires_on": data.expires_on,
        "quantity_kg": data.quantity_kg,
        "remaining_kg": data.quantity_kg,
        "status": "draft",
        "ai_prediction_id": None,
        "trace_token": None,
        "revoked_at": None,
        "review_reason": None,
    }
    await database.insert(batches, row)
    await audit(actor, "batch.create", "batch", row["id"])
    return await batch_summary(row)


@router.get("/batches/review")
async def review_queue(actor: Principal = Depends(MODERATOR)):
    rows = await database.fetch_all(
        batches, batches.c.status.in_(("needs_review", "classified", "published", "sold_out", "revoked")),
        order_by=(batches.c.packed_at.desc(),), limit=100,
    )
    items = []
    for row in rows:
        item = await batch_summary(row)
        item["seller_id"] = row["seller_id"]
        if row["trace_token"]:
            query = select(
                func.count().label("scans"),
                func.count(func.distinct(trace_scans.c.ip_hash + trace_scans.c.user_agent_hash)).label("clients"),
            ).where(trace_scans.c.batch_id == row["id"])
            scans, clients = (await database.execute(query)).one()
            item.update(scan_count=scans, distinct_scan_clients=clients,
                        scan_alert=clients >= settings.TRACE_DEVICE_ALERT_THRESHOLD)
        if row["status"] == "needs_review":
            result = await database.execute(select(ai_predictions.c.result).where(
                ai_predictions.c.id == row["ai_prediction_id"],
            ))
            category = result.scalar_one().get("category")
            labels = await database.fetch_all(ai_labels, ai_labels.c.category == category) if category else []
            item["review_labels"] = [label["name"] for label in labels] or list(GRADES)
        items.append(item)
    return {"items": items}


@router.get("/batches/{batch_id}")
async def read_batch(batch_id: str, actor: Principal = Depends(PHOTO_READER)):
    return await batch_summary(await private_batch(batch_id, actor, moderate=actor.has("ai.manage")))


@router.post("/batches/{batch_id}/capture-sessions", status_code=201)
@database.transactional
async def open_capture(batch_id: str, actor: Principal = Depends(SELLER)):
    row = await private_batch(batch_id, actor)
    if visible_status(row) != "draft":
        raise HTTPException(409, "Chỉ mở phiên chụp cho lô đang tạo còn hạn")
    now = datetime.now(timezone.utc)
    session = await current_session(batch_id)
    if session and session["status"] == "active" and session["expires_at"] > now:
        return private_session(session)
    if session and session["status"] == "active":
        await database.update(capture_sessions, {"status": "expired"}, capture_sessions.c.id == session["id"])
    session = {
        "id": secrets.token_hex(16),
        "seller_id": actor.id,
        "batch_id": batch_id,
        "challenge_code": f"{secrets.randbelow(10000):04d}",
        "issued_at": now,
        "expires_at": now + SESSION_TTL,
        "status": "active",
    }
    await database.insert(capture_sessions, session)
    return private_session(session)


def fingerprint(image_bytes: bytes):
    try:
        with Image.open(BytesIO(image_bytes)) as source:
            source.load()
            thumbnail = ImageOps.exif_transpose(source).convert("L").resize((9, 8), Image.Resampling.LANCZOS)
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(422, "Tệp ảnh không hợp lệ")
    pixels = list(thumbnail.getdata())
    value = 0
    for row in range(8):
        offset = row * 9
        for col in range(8):
            value = (value << 1) | (pixels[offset + col] > pixels[offset + col + 1])
    return hashlib.sha256(image_bytes).hexdigest(), f"{value:016x}"


@router.put("/batches/{batch_id}/capture-sessions/{session_id}/photos/{angle}")
async def capture_photo(batch_id: str, session_id: str, angle: Angle, image: UploadFile = File(),
                        actor: Principal = Depends(SELLER)):
    await private_batch(batch_id, actor)
    session = await current_session(batch_id)
    if not session or session["id"] != session_id:
        raise HTTPException(404, "Không tìm thấy phiên chụp")
    image_bytes, mime = await read_image(image)
    sha256, phash = await asyncio.to_thread(fingerprint, image_bytes)
    photo_scope = (batch_photos.c.session_id == session_id, batch_photos.c.angle == angle)

    async with database.transaction():
        row = await private_batch(batch_id, actor)
        session = await current_session(batch_id)
        if not session or session["id"] != session_id:
            raise HTTPException(409, "Phiên chụp đã thay đổi")
        if await database.count(batch_photos, *photo_scope, batch_photos.c.sha256 == sha256):
            return await batch_summary(row)
        now = datetime.now(timezone.utc)
        if visible_status(row) != "draft" or session["status"] != "active" or now >= session["expires_at"]:
            raise HTTPException(409, "Phiên chụp đã hết hạn hoặc lô đã hoàn tất chụp")
        if angle != "overview" and not await database.count(
            batch_photos, batch_photos.c.session_id == session_id, batch_photos.c.angle == "overview",
        ):
            raise HTTPException(409, "Chụp ảnh tổng thể có mã thử thách trước")
        if await database.count(batch_photos, batch_photos.c.sha256 == sha256):
            raise HTTPException(409, "Ảnh này đã được dùng. Vui lòng chụp ảnh mới")
        values = {"image": image_bytes, "mime_type": mime, "sha256": sha256, "perceptual_hash": phash, "taken_at": now}
        if not await database.update(batch_photos, values, *photo_scope):
            await database.insert(batch_photos, {**values, "session_id": session_id, "angle": angle})
        if len(await photo_angles(session_id)) == len(ANGLES):
            await database.update(capture_sessions, {"status": "complete"}, capture_sessions.c.id == session_id)
            await database.update(batches, {"status": "captured"}, batches.c.id == batch_id)
            row["status"] = "captured"
        return await batch_summary(row)


async def repeated_angles(session_id: str):
    previous = batch_photos.alias("previous")
    own = batch_photos.alias("own")
    old = capture_sessions.alias("old_session")
    current = capture_sessions.alias("current_session")
    own_hashes = select(own.c.angle, own.c.perceptual_hash).where(own.c.session_id == session_id)
    photos = (await database.execute(own_hashes)).all()
    history = select(previous.c.perceptual_hash).select_from(
        previous.join(old, old.c.id == previous.c.session_id).join(
            current, (current.c.id == session_id) & (current.c.batch_id != old.c.batch_id),
        ),
    ).where(old.c.status == "complete").distinct()
    older = [int(value, 16) for value in (await database.execute(history)).scalars()]
    return [
        angle for angle, value in photos
        if any((int(value, 16) ^ historic).bit_count() <= 5 for historic in older)
    ]


async def can_retry_demo(row: dict) -> bool:
    if not row["ai_prediction_id"] or visible_status(row) not in {"needs_review", "classified"}:
        return False
    prediction = await database.fetch_one(ai_predictions, ai_predictions.c.id == row["ai_prediction_id"])
    return bool(prediction and prediction["result"].get("model_used") == "demo")


@router.post("/batches/{batch_id}/classify")
async def classify_batch(batch_id: str, actor: Principal = Depends(SELLER)):
    row = await private_batch(batch_id, actor)
    retry_demo = await can_retry_demo(row)
    if row["ai_prediction_id"] and not retry_demo:
        return await batch_summary(row)
    if visible_status(row) != "captured" and not retry_demo:
        raise HTTPException(409, "Cần chụp đủ bốn góc trước khi phân loại")
    session = await current_session(batch_id)
    product = await database.fetch_one(products, products.c.id == row["product_id"])
    photo = await database.fetch_one(batch_photos, batch_photos.c.session_id == session["id"],
                                     batch_photos.c.angle == "overview")
    result = await predict_image(photo["image"], row["product_name"], product["category"])
    result["id"] = f"ailog_{secrets.token_hex(16)}"
    reasons = []
    if result.get("is_rejected_quality"):
        reasons.append(
            "Nông sản thuộc nhóm Hàng loại bỏ — không đạt tiêu chuẩn bán tươi hoặc chế biến. Cần loại bỏ lô hỏng."
        )
    elif result["needs_review"]:
        reasons.append("Chưa đạt điều kiện tự duyệt: độ tươi từ 75/100 và chất lượng Loại 1 hoặc Loại 2. Cần xét duyệt hồ sơ và bộ ảnh.")
    async with database.transaction():
        row = await private_batch(batch_id, actor)
        retry_demo = await can_retry_demo(row)
        if row["ai_prediction_id"] and not retry_demo:
            return await batch_summary(row)
        if visible_status(row) != "captured" and not retry_demo:
            raise HTTPException(409, "Lô không còn ở trạng thái chờ phân loại")
        if await repeated_angles(session["id"]):
            reasons.append("Có ảnh gần giống với ảnh của lô khác.")
            result["needs_review"] = True
            result["auto_approved"] = False
        await store_prediction(result, photo["image"], photo["mime_type"], actor)
        updated = {"ai_prediction_id": result["id"],
                   "status": "needs_review" if result["needs_review"] else "classified",
                   "review_reason": " ".join(reasons) or None,
                   "reviewed_by": None, "reviewed_at": None if result["needs_review"] else datetime.now(timezone.utc)}
        await database.update(batches, updated, batches.c.id == batch_id)
        await audit(actor, "batch.classify", "batch", batch_id)
        if result["auto_approved"]:
            await audit(actor, "batch.auto_approve", "batch", batch_id)
        return await batch_summary({**row, **updated})


@router.patch("/batches/{batch_id}/review")
@database.transactional
async def decide_batch(batch_id: str, data: BatchReview, actor: Principal = Depends(MODERATOR)):
    row = await private_batch(batch_id, actor, moderate=True)
    if visible_status(row) != "needs_review":
        raise HTTPException(409, "Lô không chờ kiểm duyệt hoặc đã hết hạn")
    updated = {"reviewed_by": actor.id, "reviewed_at": datetime.now(timezone.utc)}
    if data.approve:
        if not data.label:
            raise HTTPException(422, "Chọn hạng cho lô hàng")
        if is_rejected_grade(data.label):
            raise HTTPException(422, "Không thể duyệt bán lô hàng thuộc nhóm Hàng loại bỏ. Vui lòng chọn từ chối lô.")
        await confirm_prediction_label(row["ai_prediction_id"], data.label, actor)
        updated.update(status="classified", review_reason=None)
    else:
        updated.update(status="rejected", review_reason="Ảnh hoặc mã thử thách chưa đạt yêu cầu. Vui lòng tạo lô mới.")
    await database.update(batches, updated, batches.c.id == batch_id)
    await audit(actor, "batch.approve" if data.approve else "batch.reject", "batch", batch_id)
    return await batch_summary({**row, **updated})


@router.post("/batches/{batch_id}/publish")
@database.transactional
async def publish_batch(batch_id: str, actor: Principal = Depends(SELLER)):
    row = await private_batch(batch_id, actor)
    if row["status"] in {"published", "sold_out"}:
        return await batch_summary(row)
    if visible_status(row) != "classified":
        raise HTTPException(409, "Chỉ công khai lô đã được kiểm duyệt và còn hạn")
    prediction = await database.fetch_one(ai_predictions, ai_predictions.c.id == row["ai_prediction_id"])
    if not prediction:
        raise HTTPException(409, "Lô chưa có kết quả phân hạng")
    require_real_prediction(prediction)
    product = await database.fetch_one(
        products, products.c.id == row["product_id"], products.c.seller_id == actor.id,
        products.c.status == "published",
    )
    if not product:
        raise HTTPException(409, "Sản phẩm của lô cần được duyệt bán trước khi công khai lô")
    if (product["unit"] or "kg").strip().lower() != "kg":
        raise HTTPException(409, "Chỉ công khai lô cho sản phẩm bán theo kg")
    lots_before = (await published_stock([row["product_id"]])).get(row["product_id"], [])
    stock_before = int(sum(lot["remaining_kg"] for lot in lots_before))
    updated = {"status": "published", "trace_token": secrets.token_hex(18)}
    await database.update(batches, updated, batches.c.id == batch_id)
    lots_after = (await published_stock([row["product_id"]])).get(row["product_id"], [])
    stock_after = int(sum(lot["remaining_kg"] for lot in lots_after))
    delta_kg = int(row["quantity_kg"]) if row["quantity_kg"] >= 1 else 1
    await record_inventory_movement(
        product_id=row["product_id"], seller_id=row["seller_id"], actor_id=actor.id,
        movement_type="batch_publish", status="applied", delta=delta_kg,
        stock_before=stock_before, stock_after=stock_after, ref_id=row["id"],
        new_expiry_date=expiry_instant(row["expires_on"]),
        ai_prediction_id=row["ai_prediction_id"],
        note=f"Mở bán lô {row['lot_code']} ({row['quantity_kg']} kg)",
    )
    await audit(actor, "batch.publish", "batch", batch_id)
    return await batch_summary({**row, **updated})


@router.post("/batches/{batch_id}/revoke")
@database.transactional
async def revoke_batch(batch_id: str, actor: Principal = Depends(MODERATOR)):
    row = await private_batch(batch_id, actor, moderate=True)
    if row["revoked_at"]:
        return await batch_summary(row)
    if not row["trace_token"]:
        raise HTTPException(409, "Lô chưa có mã truy xuất để thu hồi")
    updated = {"status": "revoked", "revoked_at": datetime.now(timezone.utc)}
    await database.update(batches, updated, batches.c.id == batch_id)
    await audit(actor, "batch.revoke", "batch", batch_id)
    return await batch_summary({**row, **updated})


async def lookup_photo(batch_id: str, angle: Angle):
    session = await current_session(batch_id)
    row = await database.fetch_one(
        batch_photos, batch_photos.c.session_id == session["id"], batch_photos.c.angle == angle,
    ) if session else None
    if row is None:
        raise HTTPException(404, "Không tìm thấy ảnh của lô")
    return row


@router.get("/batches/{batch_id}/photos/{angle}")
async def private_photo(batch_id: str, angle: Angle, actor: Principal = Depends(PHOTO_READER)):
    await private_batch(batch_id, actor, moderate=actor.has("ai.manage"))
    photo = await lookup_photo(batch_id, angle)
    return Response(photo["image"], media_type=photo["mime_type"], headers=PRIVATE_HEADERS)


async def traced_batch(token: str):
    row = await database.fetch_one(batches, batches.c.trace_token == token, batches.c.status.in_(TRACE_STATES))
    if row is None:
        raise HTTPException(404, "Không tìm thấy mã truy xuất")
    return row


def scan_hash(kind: str, value: str):
    return hmac.new(settings.SECRET_KEY.encode(), f"trace:{kind}:{value}".encode(), hashlib.sha256).hexdigest()


@router.get("/trace/{token}")
async def public_trace(token: TraceToken, request: Request, response: Response):
    row = await traced_batch(token)
    response.headers["Cache-Control"] = "no-store"
    await database.insert(trace_scans, {
        "id": secrets.token_hex(16),
        "batch_id": row["id"],
        "scanned_at": datetime.now(timezone.utc),
        "ip_hash": scan_hash("ip", request.client.host if request.client else ""),
        "user_agent_hash": scan_hash("ua", request.headers.get("User-Agent", "")[:512]),
    })
    status = visible_status(row)
    minimal = {"status": status, "lot_code": row["lot_code"], "expires_on": row["expires_on"]}
    if status in {"revoked", "expired"}:
        return minimal
    profile = await database.fetch_one(seller_profiles, seller_profiles.c.user_id == row["seller_id"])
    session = await current_session(row["id"])
    return {
        **minimal,
        **{key: row[key] for key in ("product_id", "product_name", "harvest_date", "packed_at", "region")},
        "farm_name": profile["farm_name"] if profile else None,
        "farm_image_url": profile["image_url"] if profile else None,
        "prediction": await prediction_summary(row["ai_prediction_id"], public=True),
        "photos": [
            {"angle": angle, "image_path": f"/api/v1/trace/{token}/photos/{angle}"}
            for angle in await photo_angles(session["id"])
        ],
        "certificates": [],
    }


def metadata_free_jpeg(image: bytes):
    output = BytesIO()
    with Image.open(BytesIO(image)) as source:
        rendered = ImageOps.exif_transpose(source).convert("RGB")
        rendered.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        rendered.save(output, format="JPEG", quality=88)
    return output.getvalue()


@router.get("/trace/{token}/photos/{angle}")
async def public_photo(token: TraceToken, angle: Angle):
    row = await traced_batch(token)
    if visible_status(row) in {"revoked", "expired"}:
        raise HTTPException(404, "Ảnh truy xuất không còn công khai")
    photo = await lookup_photo(row["id"], angle)
    content = await asyncio.to_thread(metadata_free_jpeg, photo["image"])
    return Response(content, media_type="image/jpeg", headers=PRIVATE_HEADERS)


def make_label(trace_url: str, lot_code: str, expires_on: date):
    import qrcode

    qr = qrcode.QRCode(box_size=7, border=4)
    qr.add_data(trace_url)
    qr.make(fit=True)
    image = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    label = Image.new("RGB", (image.width, image.height + 56), "white")
    label.paste(image, (0, 0))
    draw = ImageDraw.Draw(label)
    draw.text((image.width // 2, image.height), lot_code, fill="black", anchor="mt", font_size=18)
    draw.text((image.width // 2, image.height + 26), f"HSD: {expires_on:%d/%m/%Y}",
              fill="black", anchor="mt", font_size=15)
    output = BytesIO()
    label.save(output, format="PDF", resolution=180)
    return output.getvalue()


@router.get("/batches/{batch_id}/label.pdf")
async def label_pdf(batch_id: str, actor: Principal = Depends(SELLER)):
    row = await private_batch(batch_id, actor)
    if visible_status(row) not in {"published", "sold_out"}:
        raise HTTPException(409, "Chỉ tải tem QR của lô đã công khai và còn hạn")
    trace_url = f"{settings.PUBLIC_APP_URL.rstrip('/')}/t/{row['trace_token']}"
    pdf = await asyncio.to_thread(make_label, trace_url, row["lot_code"], row["expires_on"])
    return Response(pdf, media_type="application/pdf", headers={
        **PRIVATE_HEADERS, "Content-Disposition": f'attachment; filename="{row["lot_code"]}.pdf"',
    })
