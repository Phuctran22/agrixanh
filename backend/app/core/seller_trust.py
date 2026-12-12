"""Seller trust scoring, grade mismatch comparison and AI auto-approval revocation."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Float, cast, func, select

from app.core import database
from app.core.ai_hybrid_engine import normalize_grade_label
from app.core.tables import products, reports, reviews, seller_profiles

GRADE_TIER_RANK: dict[str, int] = {
    "Loại 1": 1,
    "Loại 2": 2,
    "Hàng chế biến": 3,
    "Hàng loại bỏ": 4,
}

AUTO_REVOKE_MISMATCH_THRESHOLD = 2
AUTO_REVOKE_ACCURACY_MIN = 3.5
AUTO_REVOKE_MIN_REVIEWS = 3
AUTO_REVOKE_TRUST_MIN = 60.0


def grade_rank(label: str | None) -> int | None:
    """Return canonical numeric tier rank (1 = highest, 4 = lowest), or None if unrecognized."""
    if not label:
        return None
    normalized = normalize_grade_label(label)
    if normalized in GRADE_TIER_RANK:
        return GRADE_TIER_RANK[normalized]
    lowered = (normalized or str(label)).strip().lower()
    if lowered.startswith("loại 1"):
        return 1
    if lowered.startswith("loại 2"):
        return 2
    if lowered.startswith("hàng chế biến") or lowered.startswith("loại 3"):
        return 3
    if lowered.startswith("hàng loại bỏ"):
        return 4
    return None


def compare_quality_grades(
    claimed_grade: str | None,
    delivered_grade: str | None,
) -> dict[str, Any]:
    """Compare claimed product grade vs AI-audited delivered grade to detect bait-and-switch."""
    norm_claimed = normalize_grade_label(claimed_grade)
    norm_delivered = normalize_grade_label(delivered_grade)
    claimed_rank = grade_rank(norm_claimed)
    delivered_rank = grade_rank(norm_delivered)
    if claimed_rank is not None and delivered_rank is not None:
        grade_drop_levels = max(0, delivered_rank - claimed_rank)
    else:
        grade_drop_levels = 0
    return {
        "claimed_grade": norm_claimed,
        "delivered_grade": norm_delivered,
        "claimed_rank": claimed_rank,
        "delivered_rank": delivered_rank,
        "grade_drop_levels": grade_drop_levels,
        "ai_mismatch_detected": bool(grade_drop_levels >= 1),
    }


def _compute_trust_score(
    strikes: int,
    avg_accuracy_rating: float | None,
    accuracy_review_count: int,
) -> float:
    if (
        accuracy_review_count >= AUTO_REVOKE_MIN_REVIEWS
        and avg_accuracy_rating is not None
        and avg_accuracy_rating < 4.5
    ):
        accuracy_penalty = (4.5 - avg_accuracy_rating) * 15.0
    else:
        accuracy_penalty = 0.0
    return max(0.0, min(100.0, round(100.0 - 25.0 * strikes - accuracy_penalty, 1)))


def _serialize_dt(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


async def _fetch_trust_metrics(seller_id: str) -> tuple[int, float | None, int]:
    """Count confirmed mismatch reports and compute buyer accuracy_rating stats for a seller."""
    strikes = await database.count(
        reports,
        reports.c.seller_id == seller_id,
        reports.c.mismatch_confirmed == True,  # noqa: E712
    )
    stmt = (
        select(
            func.count(reviews.c.id).label("cnt"),
            func.avg(cast(reviews.c.accuracy_rating, Float)).label("avg_acc"),
        )
        .select_from(reviews.join(products, products.c.id == reviews.c.product_id))
        .where(
            products.c.seller_id == seller_id,
            reviews.c.is_visible == 1,
            reviews.c.accuracy_rating.is_not(None),
        )
    )
    row = (await database.execute(stmt)).mappings().first()
    accuracy_review_count = int(row["cnt"] or 0) if row else 0
    avg_accuracy_rating = (
        round(float(row["avg_acc"]), 2)
        if row and row["avg_acc"] is not None and accuracy_review_count > 0
        else None
    )
    return int(strikes), avg_accuracy_rating, accuracy_review_count


async def get_seller_trust_status(seller_id: str) -> dict[str, Any]:
    """Return seller trust score, confirmed mismatch strikes, accuracy stats and revocation status."""
    profile = await database.fetch_one(
        seller_profiles,
        seller_profiles.c.user_id == seller_id,
    )
    if not profile:
        return {
            "seller_id": seller_id,
            "trust_score": 100.0,
            "mismatch_strikes": 0,
            "avg_accuracy_rating": None,
            "accuracy_review_count": 0,
            "ai_auto_approve_revoked": False,
            "ai_auto_approve_revoked_reason": None,
            "ai_auto_approve_revoked_at": None,
        }

    strikes, avg_accuracy_rating, accuracy_review_count = await _fetch_trust_metrics(seller_id)
    trust_score = _compute_trust_score(strikes, avg_accuracy_rating, accuracy_review_count)
    return {
        "seller_id": seller_id,
        "trust_score": trust_score,
        "mismatch_strikes": strikes,
        "avg_accuracy_rating": avg_accuracy_rating,
        "accuracy_review_count": accuracy_review_count,
        "ai_auto_approve_revoked": bool(profile.get("ai_auto_approve_revoked")),
        "ai_auto_approve_revoked_reason": profile.get("ai_auto_approve_revoked_reason"),
        "ai_auto_approve_revoked_at": _serialize_dt(profile.get("ai_auto_approve_revoked_at")),
    }


async def recalculate_seller_trust(
    seller_id: str,
    *,
    auto_revoke: bool = True,
) -> dict[str, Any]:
    """Recompute trust metrics for seller_id, persist to seller_profiles and auto-revoke AI privilege if thresholds breached."""
    profile = await database.fetch_one(
        seller_profiles,
        seller_profiles.c.user_id == seller_id,
    )
    strikes, avg_accuracy_rating, accuracy_review_count = await _fetch_trust_metrics(seller_id)
    trust_score = _compute_trust_score(strikes, avg_accuracy_rating, accuracy_review_count)

    was_revoked = bool(profile.get("ai_auto_approve_revoked")) if profile else False
    revoked = was_revoked
    reason = profile.get("ai_auto_approve_revoked_reason") if profile else None
    revoked_at = profile.get("ai_auto_approve_revoked_at") if profile else None
    newly_revoked = False

    if auto_revoke:
        triggers: list[str] = []
        if strikes >= AUTO_REVOKE_MISMATCH_THRESHOLD:
            triggers.append(
                f"xác nhận giao hàng sai hạng chất lượng {strikes} lần "
                f"(ngưỡng tối đa {AUTO_REVOKE_MISMATCH_THRESHOLD})"
            )
        if (
            accuracy_review_count >= AUTO_REVOKE_MIN_REVIEWS
            and avg_accuracy_rating is not None
            and avg_accuracy_rating < AUTO_REVOKE_ACCURACY_MIN
        ):
            triggers.append(
                f"điểm đánh giá đúng mô tả thấp ({avg_accuracy_rating:.1f}/5 từ "
                f"{accuracy_review_count} đánh giá, ngưỡng tối thiểu {AUTO_REVOKE_ACCURACY_MIN:.1f}/5)"
            )
        if trust_score < AUTO_REVOKE_TRUST_MIN:
            triggers.append(
                f"điểm uy tín giảm còn {trust_score:.1f}/100 (dưới ngưỡng {AUTO_REVOKE_TRUST_MIN:.0f}/100)"
            )
        if triggers:
            revoked = True
            auto_reason = "Tự động tạm khóa quyền tự duyệt AI do " + "; ".join(triggers) + "."
            if not was_revoked:
                newly_revoked = True
                reason = auto_reason[:500]
                revoked_at = datetime.now(timezone.utc)
            else:
                reason = reason or auto_reason[:500]
                revoked_at = revoked_at or datetime.now(timezone.utc)

    if profile:
        await database.update(
            seller_profiles,
            {
                "trust_score": trust_score,
                "mismatch_strikes": strikes,
                "ai_auto_approve_revoked": revoked,
                "ai_auto_approve_revoked_reason": reason,
                "ai_auto_approve_revoked_at": revoked_at,
            },
            seller_profiles.c.user_id == seller_id,
        )

    return {
        "seller_id": seller_id,
        "trust_score": trust_score,
        "mismatch_strikes": strikes,
        "avg_accuracy_rating": avg_accuracy_rating,
        "accuracy_review_count": accuracy_review_count,
        "ai_auto_approve_revoked": revoked,
        "ai_auto_approve_revoked_reason": reason,
        "ai_auto_approve_revoked_at": _serialize_dt(revoked_at),
        "newly_revoked": newly_revoked,
    }
