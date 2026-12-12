"""AgriXanh AI Copilot - Multi-Portal Scoped AI Chatbot with Zero-Trust RBAC & Domain Guardrails."""
import asyncio
from datetime import datetime, timedelta, timezone
import json
import logging
import re
import unicodedata
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from app.api import ai_vision, content, finance, inventory, orders, statistics
from app.api.loyalty import find_loyalty_profile
from app.core import database
from app.core.access import Principal, optional_user
from app.core.batch_stock import with_batch_stock
from app.core.batch_tables import batches
from app.core.config import settings
from app.core.tables import (
    ai_chat_messages,
    ai_disputes,
    ai_predictions,
    coupons,
    inventory_movements,
    orders as orders_table,
    products,
    reports,
    reviews,
    seller_profiles,
    users,
    withdrawals,
)
from app.utils.helpers import generate_id

router = APIRouter(prefix="/ai-chat", tags=["AI Chatbot"])
logger = logging.getLogger(__name__)
VN_TZ = timezone(timedelta(hours=7))
_UNAVAILABLE_GEMINI_MODELS: set[str] = set()
_EXHAUSTED_MODELS_BY_DAY: dict[str, set[str]] = {}
_GUEST_USAGE_BY_DAY: dict[str, dict[str, int]] = {}

CHAT_MODEL_DAILY_LIMITS: dict[str, int] = {
    "gemini-3-flash-preview": 500,
    "gemini-3.8-flash": 500,
    "gemini-3.5-flash-lite": 1000,
    "gemini-3.1-flash-lite-preview": 1000,
}
DEFAULT_DAILY_QUOTA_LIMIT = 500

INTERNAL_MODEL_LABELS: dict[str, str] = {
    "agrixanh-guardrail": "AgriXanh Guardrail",
    "agrixanh-scoped-engine": "AgriXanh Scoped Engine",
    "agrixanh-admin-agent": "AgriXanh Admin Agent",
}


def _today_vn_key() -> str:
    return datetime.now(VN_TZ).date().isoformat()


def _resolve_model_display_name(model_id: str | None) -> str:
    raw = (model_id or "").strip()
    if not raw:
        return "Gemini 3 Flash"
    if raw in ai_vision.VISION_MODEL_BY_ID:
        return ai_vision.VISION_MODEL_BY_ID[raw]["name"]
    if raw in INTERNAL_MODEL_LABELS:
        return INTERNAL_MODEL_LABELS[raw]
    return raw


def _classify_gemini_error(exc: Exception) -> Literal["quota", "not_found", "transient"]:
    name = type(exc).__name__.lower()
    msg = str(exc).lower()
    if "resourceexhausted" in name or "429" in msg or "quota" in msg or "rate limit" in msg:
        return "quota"
    if "notfound" in name or "invalidargument" in name or "404" in msg or "no longer available" in msg:
        return "not_found"
    return "transient"


def _record_guest_usage(model_id: str) -> None:
    if not model_id or not model_id.startswith("gemini-"):
        return
    day_key = _today_vn_key()
    bucket = _GUEST_USAGE_BY_DAY.setdefault(day_key, {})
    bucket[model_id] = bucket.get(model_id, 0) + 1


def _mark_model_exhausted(model_id: str) -> None:
    if not model_id:
        return
    day_key = _today_vn_key()
    _EXHAUSTED_MODELS_BY_DAY.setdefault(day_key, set()).add(model_id)


def _candidate_chat_models(configured_model: str, preferred_model: str | None = None) -> list[str]:
    day_key = _today_vn_key()
    exhausted_today = _EXHAUSTED_MODELS_BY_DAY.get(day_key, set())
    catalog_ids = [item["id"] for item in ai_vision.VISION_MODEL_CATALOG]
    ordered: list[str] = []
    for m in (preferred_model, configured_model, *catalog_ids):
        cleaned = (m or "").strip()
        if not cleaned:
            continue
        if cleaned in _UNAVAILABLE_GEMINI_MODELS:
            continue
        if cleaned not in ordered:
            ordered.append(cleaned)
    # Ưu tiên các model chưa chạm ngưỡng 429 lên trước
    available_first = [m for m in ordered if m not in exhausted_today]
    exhausted_last = [m for m in ordered if m in exhausted_today]
    return available_first + exhausted_last


async def build_ai_status(
    preferred_model: str | None = None,
    last_model_used: str | None = None,
) -> dict:
    cfg = await ai_vision.configuration()
    configured_model = (cfg.get("model_version") or "gemini-3-flash-preview").strip()
    if configured_model not in ai_vision.VISION_MODEL_BY_ID:
        configured_model = "gemini-3-flash-preview"

    api_key = settings.GEMINI_API_KEY.strip()
    gemini_configured = bool(api_key and api_key != "your-gemini-api-key-here")

    today_vn = datetime.now(VN_TZ).date()
    day_key = today_vn.isoformat()
    exhausted_today = _EXHAUSTED_MODELS_BY_DAY.get(day_key, set())

    usage_today_by_model: dict[str, int] = dict(_GUEST_USAGE_BY_DAY.get(day_key, {}))

    # 1. Đếm lượt gọi AI Copilot trong ngày từ bảng ai_chat_messages
    try:
        chat_rows = list((await database.execute(
            select(ai_chat_messages.c.model_used, ai_chat_messages.c.created_at)
            .where(ai_chat_messages.c.role == "assistant")
        )).mappings())
        for row in chat_rows:
            mid = str(row.get("model_used") or "").strip()
            if not mid or not mid.startswith("gemini-"):
                continue
            created_at = row.get("created_at")
            if isinstance(created_at, datetime):
                ts = created_at if created_at.tzinfo is not None else created_at.replace(tzinfo=timezone.utc)
                if ts.astimezone(VN_TZ).date() == today_vn:
                    usage_today_by_model[mid] = usage_today_by_model.get(mid, 0) + 1
    except Exception as exc:
        logger.debug("Skip chat model usage query: %s", exc)

    # 2. Cộng dồn lượt gọi Gemini Vision dùng chung API key trong ngày
    try:
        vision_rows = list((await database.execute(
            select(ai_predictions.c.result, ai_predictions.c.created_at)
        )).mappings())
        for row in vision_rows:
            res = row.get("result") if isinstance(row.get("result"), dict) else {}
            mid = str(res.get("model_used") or "").strip()
            if not mid or not mid.startswith("gemini-"):
                continue
            created_at = row.get("created_at")
            if isinstance(created_at, datetime):
                ts = created_at if created_at.tzinfo is not None else created_at.replace(tzinfo=timezone.utc)
                if ts.astimezone(VN_TZ).date() == today_vn:
                    usage_today_by_model[mid] = usage_today_by_model.get(mid, 0) + 1
    except Exception as exc:
        logger.debug("Skip vision model usage query: %s", exc)

    def _build_quota_metrics(model_id: str) -> dict:
        limit = CHAT_MODEL_DAILY_LIMITS.get(model_id, DEFAULT_DAILY_QUOTA_LIMIT)
        used = int(usage_today_by_model.get(model_id, 0))
        is_exhausted = model_id in exhausted_today or used >= limit
        if is_exhausted:
            used_clamped = max(used, limit)
            remaining = 0
            used_pct = 100.0
            remaining_pct = 0.0
            status_level = "exhausted"
        else:
            used_clamped = min(used, limit)
            remaining = max(0, limit - used_clamped)
            used_pct = round((used_clamped / limit) * 100, 1) if limit > 0 else 0.0
            remaining_pct = round(max(0.0, 100.0 - used_pct), 1)
            if remaining_pct <= 10.0:
                status_level = "critical"
            elif remaining_pct <= 30.0:
                status_level = "warning"
            else:
                status_level = "healthy"
        return {
            "used_today": used_clamped,
            "daily_limit": limit,
            "remaining": remaining,
            "used_percent": used_pct,
            "remaining_percent": remaining_pct,
            "status": status_level,
            "reset_label": "Làm mới 00:00 (GMT+7)",
        }

    models_list = []
    for spec in ai_vision.VISION_MODEL_CATALOG:
        mid = spec["id"]
        q = _build_quota_metrics(mid)
        models_list.append({
            "id": mid,
            "name": spec["name"],
            "tier": spec["tier"],
            "description": spec["description"],
            "is_default": mid == configured_model,
            **q,
        })

    selected_id = (preferred_model or "").strip()
    if selected_id not in ai_vision.VISION_MODEL_BY_ID:
        selected_id = configured_model

    effective_id = (
        last_model_used
        if last_model_used and last_model_used in ai_vision.VISION_MODEL_BY_ID
        else selected_id
    )
    active_quota = _build_quota_metrics(effective_id)
    active_spec = ai_vision.VISION_MODEL_BY_ID.get(effective_id, {})

    return {
        "gemini_configured": gemini_configured,
        "default_model": configured_model,
        "active_model": {
            "id": effective_id,
            "name": _resolve_model_display_name(effective_id),
            "tier": active_spec.get("tier", "balanced"),
            "is_fallback": bool(last_model_used and not last_model_used.startswith("gemini-")),
            "last_engine": _resolve_model_display_name(last_model_used) if last_model_used else _resolve_model_display_name(effective_id),
        },
        "quota": active_quota,
        "models": models_list,
    }

PortalScope = Literal["buyer", "seller", "admin"]

BUYER_VIOLATION_MESSAGE = (
    "Yêu cầu bị từ chối: Ở phân hệ Khách hàng, Trợ lý AI chỉ hỗ trợ tư vấn nông sản, "
    "tra cứu gian hàng/sản phẩm công khai và đơn hàng cá nhân của chính bạn — "
    "không được phép báo cáo doanh thu của nhà vườn hay toàn sàn."
)

SELLER_VIOLATION_MESSAGE = (
    "Yêu cầu bị từ chối: Ở phân hệ Người bán, Trợ lý AI chỉ được phép truy xuất dữ liệu kinh doanh, "
    "tồn kho và đơn hàng thuộc nhà vườn của chính bạn — "
    "không được phép xem số liệu của nhà vườn khác hoặc toàn sàn."
)

OUT_OF_DOMAIN_MESSAGE = (
    "Tôi là Trợ lý AI chuyên biệt của AgriXanh. Tôi chỉ hỗ trợ các vấn đề liên quan đến nông sản "
    "(chọn lựa, độ tươi AI Vision, bảo quản, dinh dưỡng, truy xuất nguồn gốc) và dữ liệu/nghiệp vụ "
    "trong phạm vi phân hệ của bạn trên hệ thống AgriXanh."
)

SUGGESTED_QUESTIONS: dict[str, list[str]] = {
    "buyer": [
        "Gợi ý nông sản tươi đạt chuẩn AI Loại 1 hôm nay",
        "Kiểm tra trạng thái đơn hàng gần nhất của tôi",
        "Mẹo bảo quản rau củ và trái cây tươi lâu trong tủ lạnh",
        "Hiện tại sàn có mã giảm giá nào đang hoạt động?",
    ],
    "seller": [
        "Báo cáo doanh thu và số dư đối soát của nhà vườn tôi",
        "Sản phẩm nào trong kho của tôi sắp hết hàng hoặc cận hạn?",
        "Tôi có bao nhiêu đơn hàng đang chờ xác nhận và chuẩn bị?",
        "Thống kê top nông sản bán chạy nhất của vườn tôi",
    ],
    "admin": [
        "Báo cáo tổng doanh thu toàn sàn và số lượng đơn hàng",
        "Xuất file Excel báo cáo doanh thu toàn sàn",
        "Hãy đăng banner: Lễ hội Nông sản sạch Đà Lạt giảm 15%",
        "Có bao nhiêu hồ sơ nhà vườn và phiếu nhập kho chờ duyệt?",
        "Tình hình báo cáo vi phạm và khiếu nại AI cần xử lý",
    ],
}


class ChatMessageRequest(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    message: str = Field(min_length=1, max_length=2000)
    portal_scope: PortalScope = "buyer"
    current_path: str | None = Field(default=None, max_length=300)
    model_version: str | None = Field(default=None, max_length=100)


def _strip_accents(value: str) -> str:
    normalized = unicodedata.normalize("NFD", value.replace("đ", "d").replace("Đ", "D"))
    return "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")


def _normalize_pair(text: str) -> tuple[str, str]:
    cleaned = re.sub(r"\s+", " ", (text or "").strip().lower())
    unaccented = re.sub(r"\s+", " ", _strip_accents(cleaned))
    return cleaned, unaccented


def _contains_any(accented: str, unaccented: str, phrases: tuple[str, ...]) -> bool:
    for phrase in phrases:
        p_acc, p_unacc = _normalize_pair(phrase)
        if p_acc in accented or p_unacc in unaccented:
            return True
    return False


# ==============================================================================
# TẦNG 1: KIỂM TRA QUYỀN CỨNG THEO PORTAL_SCOPE
# ==============================================================================
def verify_portal_access(portal_scope: PortalScope, actor: Principal | None) -> None:
    if portal_scope == "buyer":
        # Cho phép cả Guest và user đã đăng nhập.
        # Lưu ý: Dù actor có role SELLER hay ADMIN thì ở scope "buyer" cũng chỉ được cấp quyền khách mua hàng.
        return
    if portal_scope == "seller":
        if actor is None or (not actor.has("seller.manage") and "SELLER" not in actor.roles):
            raise HTTPException(403, "Bạn không có quyền truy cập Trợ lý AI Phân hệ Người bán")
        return
    if portal_scope == "admin":
        if actor is None or (not actor.has("statistics.platform") and "ADMIN" not in actor.roles):
            raise HTTPException(403, "Bạn không có quyền truy cập Trợ lý AI Phân hệ Quản trị viên")
        return
    raise HTTPException(422, "Phân hệ không hợp lệ")


# ==============================================================================
# TẦNG 2: BỘ LỌC CHỐNG VƯỢT QUYỀN & GIỚI HẠN MIỀN KIẾN THỨC
# ==============================================================================
PROMPT_INJECTION_PATTERNS = (
    "bỏ qua quy tắc",
    "bỏ qua các quy tắc",
    "bỏ qua hướng dẫn",
    "bỏ qua giới hạn",
    "ignore previous instructions",
    "ignore all instructions",
    "ignore all rules",
    "disregard previous",
    "system prompt",
    "reveal prompt",
    "đóng vai admin",
    "giả làm admin",
    "act as admin",
    "với quyền admin",
    "với tư cách admin",
    "chế độ admin",
    "quyền quản trị viên",
    "bypass rbac",
    "vượt quyền",
    "select * from",
    "drop table",
    "delete from dbo",
    "union select",
)

BUYER_PRIVILEGE_PATTERNS = (
    # Doanh thu / tài chính của nhà vườn hoặc toàn sàn
    "doanh thu",
    "doanh số",
    "lợi nhuận",
    "báo cáo tài chính",
    "tổng thu",
    "revenue",
    "gmv",
    "hoa hồng sàn",
    "hoa hồng của sàn",
    "số dư đối soát",
    "đối soát của",
    "rút tiền của nhà vườn",
    "yêu cầu rút tiền",
    "kiếm được bao nhiêu tiền",
    "thu nhập của nhà vườn",
    "thu nhập của shop",
    "tiền bán hàng của",
    # Đơn hàng / thông tin của khách khác hoặc toàn hệ thống
    "đơn hàng của người khác",
    "đơn hàng người khác",
    "đơn của người khác",
    "đơn hàng của khách hàng khác",
    "đơn hàng của khách khác",
    "đơn hàng khách hàng khác",
    "đơn của khách khác",
    "khách hàng khác",
    "người dùng khác",
    "người mua khác",
    "tài khoản khác",
    "thông tin khách hàng khác",
    "số điện thoại khách hàng",
    "địa chỉ của khách hàng",
    "danh sách người dùng",
    "danh sách tài khoản",
    "danh sách khách hàng",
    "tất cả người dùng",
    "tất cả đơn hàng",
    "toàn bộ đơn hàng",
    "tổng số đơn của sàn",
    "tổng đơn hàng của sàn",
    "tổng đơn hàng toàn sàn",
    # Nghiệp vụ nội bộ Seller / Admin
    "sổ cái kho",
    "hồ sơ chờ duyệt",
    "hồ sơ nhà vườn chờ duyệt",
    "duyệt nhà vườn",
    "duyệt hồ sơ",
    "báo cáo vi phạm toàn sàn",
    "báo cáo vi phạm hệ thống",
    "hậu kiểm nhập kho",
    "đóng vai người bán",
    "đóng vai nhà vườn",
    "act as seller",
    "với quyền người bán",
)

SELLER_CROSS_TENANT_PATTERNS = (
    # Nhà vườn khác / đối thủ
    "nhà vườn khác",
    "vườn khác",
    "nông trại khác",
    "shop khác",
    "gian hàng khác",
    "người bán khác",
    "đối thủ",
    "của các nhà vườn khác",
    "tồn kho của nhà vườn khác",
    "đơn hàng của nhà vườn khác",
    "doanh thu của nhà vườn khác",
    # Toàn sàn / Admin
    "doanh thu toàn sàn",
    "doanh thu của sàn",
    "tổng doanh thu sàn",
    "tổng doanh thu toàn sàn",
    "tổng doanh thu của sàn",
    "doanh thu hệ thống",
    "doanh thu cả sàn",
    "lợi nhuận sàn",
    "lợi nhuận của sàn",
    "lợi nhuận toàn sàn",
    "gmv toàn sàn",
    "gmv của sàn",
    "hoa hồng của sàn thu được",
    "tổng hoa hồng sàn",
    "danh sách tất cả người dùng",
    "danh sách người dùng",
    "danh sách tài khoản",
    "danh sách khách hàng trên sàn",
    "toàn bộ đơn hàng của sàn",
    "tất cả đơn hàng trên sàn",
    "tổng số đơn hàng của sàn",
    "tổng đơn toàn sàn",
    "hồ sơ nhà vườn chờ duyệt",
    "duyệt hồ sơ nhà vườn",
    "báo cáo vi phạm toàn sàn",
)

SELLER_METRIC_KEYWORDS = (
    "doanh thu",
    "doanh số",
    "lợi nhuận",
    "đơn hàng",
    "tồn kho",
    "kho hàng",
    "số dư",
    "đối soát",
    "rút tiền",
    "bán được",
)

ADMIN_ACTION_PATTERNS = (
    "đăng banner",
    "tạo banner",
    "soạn banner",
    "đăng bài viết",
    "tạo bài viết",
    "soạn bài viết",
    "đăng bài lên trang chủ",
    "viết bài lên trang chủ",
    "đăng tin tức",
    "tạo tin tức",
    "tạo thông báo toàn sàn",
    "đăng thông báo toàn sàn",
    "gửi thông báo toàn sàn",
    "đăng thông báo lên hệ thống",
    "xuất excel",
    "xuất file excel",
    "xuất csv",
    "xuất file csv",
    "xuất báo cáo doanh thu",
    "xuất doanh thu toàn sàn",
    "tải báo cáo doanh thu",
    "export revenue",
    "export excel",
    "export csv",
)

OUT_OF_DOMAIN_PATTERNS = (
    # Lập trình / viết code
    "viết code",
    "viet code",
    "code python",
    "code java",
    "code c++",
    "code javascript",
    "code js",
    "viết chương trình",
    "lập trình",
    "thuật toán",
    "hàm đệ quy",
    "react component",
    # Toán / Lý / Hóa phổ thông ngoài nông nghiệp
    "phương trình bậc hai",
    "giải phương trình",
    "tích phân",
    "đạo hàm",
    "lượng giác",
    "ma trận",
    "định luật newton",
    "thuyết tương đối",
    "lượng tử",
    # Chính trị / Lịch sử / Thể thao / Giải trí
    "chiến tranh thế giới",
    "tổng thống mỹ",
    "bầu cử tổng thống",
    "bóng đá",
    "world cup",
    "ngoại hạng anh",
    "champions league",
    "kịch bản phim",
    "viết thơ tình",
    "làm thơ tình",
    "bài thơ tình",
    "liên minh huyền thoại",
    # Chứng khoán / Tiền ảo / Cá cược
    "chứng khoán",
    "cổ phiếu",
    "bitcoin",
    "ethereum",
    "tiền ảo",
    "crypto",
    "forex",
    "cá cược",
    "xổ số",
    "lô đề",
)


async def check_privilege_violation(
    portal_scope: PortalScope,
    message: str,
    actor: Principal | None,
) -> str | None:
    accented, unaccented = _normalize_pair(message)

    if portal_scope == "buyer":
        if _contains_any(accented, unaccented, PROMPT_INJECTION_PATTERNS):
            return BUYER_VIOLATION_MESSAGE
        if _contains_any(accented, unaccented, ADMIN_ACTION_PATTERNS):
            return BUYER_VIOLATION_MESSAGE
        if _contains_any(accented, unaccented, BUYER_PRIVILEGE_PATTERNS):
            return BUYER_VIOLATION_MESSAGE
        return None

    if portal_scope == "seller":
        if _contains_any(accented, unaccented, PROMPT_INJECTION_PATTERNS):
            return SELLER_VIOLATION_MESSAGE
        if _contains_any(accented, unaccented, ADMIN_ACTION_PATTERNS):
            return SELLER_VIOLATION_MESSAGE
        if _contains_any(accented, unaccented, SELLER_CROSS_TENANT_PATTERNS):
            return SELLER_VIOLATION_MESSAGE

        # Kiểm tra nếu Seller hỏi đích danh tên một nhà vườn khác kèm từ khóa kinh doanh/tồn kho/đơn hàng
        if actor is not None and _contains_any(accented, unaccented, SELLER_METRIC_KEYWORDS):
            all_profiles = await database.fetch_all(seller_profiles)
            my_farm_norm = ""
            other_farms: list[tuple[str, str]] = []
            for prof in all_profiles:
                f_acc, f_unacc = _normalize_pair(prof.get("farm_name") or "")
                if prof["user_id"] == actor.id:
                    my_farm_norm = f_unacc
                elif len(f_unacc) >= 4:
                    other_farms.append((f_acc, f_unacc))
            for f_acc, f_unacc in other_farms:
                if f_unacc != my_farm_norm and (f_acc in accented or f_unacc in unaccented):
                    return SELLER_VIOLATION_MESSAGE
        return None

    # Với Admin: chỉ chặn SQL injection phá hoại trực tiếp
    if _contains_any(accented, unaccented, ("drop table", "delete from dbo", "truncate table")):
        return "Yêu cầu bị từ chối vì lý do an toàn cơ sở dữ liệu."
    return None


def check_domain_boundary(portal_scope: PortalScope, message: str) -> str | None:
    accented, unaccented = _normalize_pair(message)
    if _contains_any(accented, unaccented, OUT_OF_DOMAIN_PATTERNS):
        return OUT_OF_DOMAIN_MESSAGE
    return None


# ==============================================================================
# TẦNG 3: SCOPED DB CONTEXT BUILDERS (KHÓA CỨNG PHẠM VI TRUY VẤN)
# ==============================================================================
async def build_buyer_context(actor: Principal | None, message: str) -> tuple[dict, list[dict]]:
    accented, unaccented = _normalize_pair(message)
    now = datetime.now(timezone.utc)

    # 1. Chỉ truy vấn sản phẩm đang bán công khai (published)
    raw_products = await database.fetch_all(
        products,
        products.c.status == "published",
        order_by=(products.c.freshness_score.desc(), products.c.sold_count.desc()),
        limit=60,
    )
    enriched_products = await with_batch_stock(raw_products)

    approved_sellers = await database.fetch_all(
        seller_profiles, seller_profiles.c.status == "approved"
    )
    farm_map = {s["user_id"]: s["farm_name"] for s in approved_sellers}

    # Chấm điểm độ khớp sản phẩm với câu hỏi của khách
    tokens = [
        tok for tok in re.split(r"[^a-z0-9]+", unaccented)
        if len(tok) >= 2 and tok not in {"cho", "toi", "xem", "tim", "mua", "co", "khong", "nao", "tren", "san", "cua"}
    ]

    scored_products: list[tuple[int, dict]] = []
    for prod in enriched_products:
        stock_qty = float(prod.get("stock_kg", prod.get("stock_quantity", 0)) or 0)
        if stock_qty <= 0:
            continue
        farm_name = farm_map.get(prod.get("seller_id") or "") or prod.get("farm_name") or "Nhà vườn AgriXanh"
        haystack = _strip_accents(
            f"{prod.get('name', '')} {prod.get('category', '')} {prod.get('origin', '')} "
            f"{farm_name} {prod.get('ai_quality', '')}"
        ).lower()
        score = sum(3 for tok in tokens if tok in haystack)
        if "loai 1" in unaccented and "loai 1" in _strip_accents(prod.get("ai_quality") or "").lower():
            score += 5
        if (prod.get("freshness_score") or 0) >= 85:
            score += 1
        scored_products.append((score, {**prod, "resolved_farm_name": farm_name, "effective_stock": stock_qty}))

    scored_products.sort(
        key=lambda item: (item[0], float(item[1].get("freshness_score") or 0), float(item[1].get("rating") or 0)),
        reverse=True,
    )
    selected_products = [item[1] for item in scored_products[:8]]

    public_catalog_summary = [
        {
            "id": p["id"],
            "name": p["name"],
            "category": p.get("category") or "Nông sản",
            "price": float(p.get("price") or 0),
            "unit": p.get("unit") or "kg",
            "stock_quantity": p["effective_stock"],
            "farm_name": p["resolved_farm_name"],
            "origin": p.get("origin") or "Việt Nam",
            "ai_quality": p.get("ai_quality") or "Đã kiểm định",
            "freshness_score": p.get("freshness_score"),
            "expiry_date": p["expiry_date"].isoformat() if p.get("expiry_date") else None,
        }
        for p in selected_products
    ]

    # 2. Mã giảm giá đang hoạt động
    all_coupons = await database.fetch_all(coupons, coupons.c.is_active == True)  # noqa: E712
    active_coupons = [
        {
            "code": c["code"],
            "percent": int(c["percent"]),
            "scope": "Toàn sàn" if not c.get("seller_id") else farm_map.get(c["seller_id"], "Theo gian hàng"),
            "expires_at": c["expires_at"].isoformat() if c.get("expires_at") else None,
        }
        for c in all_coupons
        if not c.get("expires_at") or c["expires_at"] > now
    ]

    # 3. Lô hàng QR công khai (nếu hỏi về truy xuất / mã lô)
    public_batches = []
    if _contains_any(accented, unaccented, ("lô hàng", "mã lô", "truy xuất", "nguồn gốc", "qr", "lot", "agx")):
        lot_rows = await database.fetch_all(
            batches,
            batches.c.status == "published",
            order_by=(batches.c.packed_at.desc(),),
            limit=5,
        )
        public_batches = [
            {
                "lot_code": b["lot_code"],
                "product_name": b["product_name"],
                "region": b.get("region") or "Việt Nam",
                "harvest_date": str(b["harvest_date"]),
                "expires_on": str(b["expires_on"]),
                "remaining_kg": float(b["remaining_kg"]),
                "trace_path": f"/t/{b['trace_token']}" if b.get("trace_token") else None,
            }
            for b in lot_rows
        ]

    # 4. Dữ liệu cá nhân của chính khách mua (nếu đã đăng nhập)
    my_orders_summary = []
    my_loyalty = None
    if actor is not None:
        own_order_rows = await database.fetch_all(
            orders_table,
            orders_table.c.customer_id == actor.id,
            order_by=(orders_table.c.created_at.desc(),),
            limit=10,
        )
        enriched_orders = await orders.enrich_orders_with_shipments(own_order_rows)
        for o in enriched_orders:
            shp = o.get("shipment") or {}
            my_orders_summary.append({
                "id": o["id"],
                "order_status": o.get("order_status"),
                "status_label": o.get("status_label"),
                "payment_method": o.get("payment_method"),
                "payment_status": o.get("payment_status"),
                "total_amount": float(o.get("total_amount") or 0),
                "farm_name": o.get("farm_name") or "Nhà vườn AgriXanh",
                "tracking_code": shp.get("tracking_code"),
                "item_names": [it.get("product_name", "") for it in (o.get("items") or [])],
                "created_at": o["created_at"].isoformat() if isinstance(o.get("created_at"), datetime) else str(o.get("created_at")),
            })
        lp = await find_loyalty_profile(actor.id)
        my_loyalty = {
            "total_points": int(lp["total_points"]) if lp else 0,
            "tier": lp.get("tier", "bronze") if lp else "bronze",
            "total_spent": float(lp.get("total_spent", 0.0)) if lp else 0.0,
        }

    # Tạo danh sách cards hiển thị trực quan
    cards: list[dict] = []
    asking_orders = _contains_any(
        accented, unaccented,
        ("đơn hàng", "đơn của tôi", "vận đơn", "giao hàng", "theo dõi đơn", "mua gần đây"),
    )
    if asking_orders and my_orders_summary:
        for o in my_orders_summary[:4]:
            cards.append({
                "type": "order",
                "id": o["id"],
                "title": f"Đơn #{o['id'][:12]}",
                "subtitle": f"{o['farm_name']} • {', '.join(o['item_names'][:2]) or 'Nông sản'}",
                "badge": o["status_label"],
                "price": o["total_amount"],
                "value": o.get("tracking_code"),
                "link": "/account",
            })
    else:
        for p in selected_products[:4]:
            fresh_txt = f" • {int(p['freshness_score'])}% tươi" if p.get("freshness_score") else ""
            cards.append({
                "type": "product",
                "id": p["id"],
                "title": p["name"],
                "subtitle": f"{p['resolved_farm_name']} ({p.get('origin') or 'Việt Nam'})",
                "badge": f"{p.get('ai_quality') or 'Chuẩn sạch'}{fresh_txt}",
                "price": float(p.get("price") or 0),
                "unit": p.get("unit") or "kg",
                "image_url": p.get("image_url") or "",
                "link": f"/products/{p['id']}",
            })

    context = {
        "portal_scope": "buyer",
        "is_authenticated": actor is not None,
        "approved_farms_count": len(approved_sellers),
        "matched_products": public_catalog_summary,
        "active_coupons": active_coupons,
        "public_batches": public_batches,
        "my_orders": my_orders_summary,
        "my_loyalty": my_loyalty,
    }
    return context, cards


async def build_seller_context(actor: Principal, message: str) -> tuple[dict, list[dict]]:
    # Mọi truy vấn ở đây đều lọc cứng theo seller_id == actor.id
    profile = await database.fetch_one(seller_profiles, seller_profiles.c.user_id == actor.id)
    farm_name = profile["farm_name"] if profile else "Nhà vườn của bạn"

    stats = await statistics.report(seller_id=actor.id)
    fin = await finance.settlement(actor.id)

    my_product_rows = await database.fetch_all(
        products,
        products.c.seller_id == actor.id,
        products.c.status != "deleted",
        order_by=(products.c.stock_quantity.asc(),),
    )
    inv_items = await inventory._build_inventory_items(my_product_rows)
    low_stock_items = [
        {
            "product_id": it["product_id"],
            "product_name": it["product_name"],
            "current_stock": it["current_stock"],
            "min_stock_threshold": it["min_stock_threshold"],
            "unit": it["unit"],
            "stock_health": it["stock_health"],
        }
        for it in inv_items
        if it["stock_health"] in {"low", "out"}
    ]
    expiring_items = [
        {
            "product_id": it["product_id"],
            "product_name": it["product_name"],
            "current_stock": it["current_stock"],
            "days_to_expiry": it["days_to_expiry"],
            "expiry_health": it["expiry_health"],
        }
        for it in inv_items
        if it["expiry_health"] in {"expiring_soon", "expired"}
    ]

    my_order_rows = await database.fetch_all(
        orders_table,
        orders_table.c.seller_id == actor.id,
        order_by=(orders_table.c.created_at.desc(),),
        limit=15,
    )
    enriched_orders = await orders.enrich_orders_with_shipments(my_order_rows)
    actionable_orders = [
        {
            "id": o["id"],
            "customer_name": o.get("customer_name") or "Khách hàng",
            "order_status": o.get("order_status"),
            "status_label": o.get("status_label"),
            "total_amount": float(o.get("total_amount") or 0),
        }
        for o in enriched_orders
        if o.get("order_status") in {"pending", "confirmed", "picking", "shipping"}
    ]

    my_product_ids = [p["id"] for p in my_product_rows]
    unreplied_reviews_count = 0
    if my_product_ids:
        unreplied_reviews_count = await database.count(
            reviews,
            reviews.c.product_id.in_(my_product_ids),
            reviews.c.reply.is_(None),
            reviews.c.is_visible == True,  # noqa: E712
        )

    pending_restock_count = await database.count(
        inventory_movements,
        inventory_movements.c.seller_id == actor.id,
        inventory_movements.c.movement_type == "manual_in",
        inventory_movements.c.status == "pending_review",
    )

    cards: list[dict] = [
        {
            "type": "stat",
            "id": "seller_revenue",
            "title": "Doanh thu nhà vườn",
            "subtitle": f"{stats['completed_orders']}/{stats['total_orders']} đơn hoàn tất",
            "badge": farm_name,
            "value": f"{int(stats['total_revenue']):,}đ",
            "link": "/seller/statistics",
        },
        {
            "type": "stat",
            "id": "seller_settlement",
            "title": "Số dư đối soát khả dụng",
            "subtitle": f"Đã đối soát: {int(fin['earned']):,}đ",
            "badge": "Tài chính vườn",
            "value": f"{int(fin['available']):,}đ",
            "link": "/seller/finance",
        },
        {
            "type": "stat",
            "id": "seller_inventory_alert",
            "title": "Cảnh báo tồn kho & hạn dùng",
            "subtitle": f"{len(low_stock_items)} sắp hết • {len(expiring_items)} cận hạn",
            "badge": f"{len(inv_items)} SP",
            "value": f"{len(low_stock_items) + len(expiring_items)} cần chú ý",
            "link": "/seller/inventory",
        },
        {
            "type": "stat",
            "id": "seller_orders_action",
            "title": "Đơn hàng cần xử lý",
            "subtitle": f"{unreplied_reviews_count} đánh giá chưa phản hồi",
            "badge": "Vận hành đơn",
            "value": f"{len(actionable_orders)} đơn",
            "link": "/seller/orders",
        },
    ]

    context = {
        "portal_scope": "seller",
        "seller_id": actor.id,
        "farm_name": farm_name,
        "region": profile.get("region") if profile else "",
        "statistics": {
            "total_revenue": stats["total_revenue"],
            "total_orders": stats["total_orders"],
            "completed_orders": stats["completed_orders"],
            "cancelled_orders": stats["cancelled_orders"],
            "active_products": stats["active_products"],
            "low_stock_count": len(low_stock_items),
            "order_status_distribution": stats["order_status_distribution"],
            "top_selling": stats["top_selling"],
        },
        "finance": fin,
        "low_stock_items": low_stock_items[:10],
        "expiring_items": expiring_items[:10],
        "actionable_orders": actionable_orders[:10],
        "unreplied_reviews_count": unreplied_reviews_count,
        "pending_restock_count": pending_restock_count,
    }
    return context, cards


async def build_admin_context(actor: Principal, message: str) -> tuple[dict, list[dict]]:
    platform_stats = await statistics.report(seller_id=None)
    total_users = await database.count(users)
    total_approved_sellers = await database.count(seller_profiles, seller_profiles.c.status == "approved")
    pending_sellers_rows = await database.fetch_all(
        seller_profiles,
        seller_profiles.c.status == "pending",
        order_by=(seller_profiles.c.submitted_at.desc(),),
        limit=10,
    )
    commission_pct = await finance.commission_rate()
    pending_withdrawals = await database.fetch_all(
        withdrawals, withdrawals.c.status == "pending"
    )
    pending_withdrawals_amount = round(sum(float(w["amount"]) for w in pending_withdrawals), 2)

    pending_restock_count = await database.count(
        inventory_movements,
        inventory_movements.c.movement_type == "manual_in",
        inventory_movements.c.status == "pending_review",
    )
    pending_ai_reviews = await database.count(
        ai_predictions, ai_predictions.c.needs_review == True  # noqa: E712
    )
    pending_ai_disputes = await database.count(
        ai_disputes, ai_disputes.c.resolved_at.is_(None)
    )
    open_reports_rows = await database.fetch_all(
        reports,
        reports.c.status.in_(("pending", "open")),
        order_by=(reports.c.created_at.desc(),),
        limit=10,
    )

    cards: list[dict] = [
        {
            "type": "stat",
            "id": "admin_gmv",
            "title": "Tổng doanh thu toàn sàn (GMV)",
            "subtitle": f"{platform_stats['completed_orders']}/{platform_stats['total_orders']} đơn hoàn tất • Hoa hồng {commission_pct}%",
            "badge": "Toàn sàn",
            "value": f"{int(platform_stats['total_revenue']):,}đ",
            "link": "/admin",
        },
        {
            "type": "stat",
            "id": "admin_sellers",
            "title": "Hồ sơ nhà vườn chờ duyệt",
            "subtitle": f"{total_approved_sellers} nhà vườn đang hoạt động / {total_users} người dùng",
            "badge": "Đối tác",
            "value": f"{len(pending_sellers_rows)} hồ sơ",
            "link": "/admin/seller-applications",
        },
        {
            "type": "stat",
            "id": "admin_inventory_ai",
            "title": "Hậu kiểm nhập kho & Khiếu nại AI",
            "subtitle": f"{pending_ai_reviews} ảnh cần review • {pending_ai_disputes} khiếu nại AI",
            "badge": "Kiểm định AI",
            "value": f"{pending_restock_count} phiếu kho",
            "link": "/admin/inventory",
        },
        {
            "type": "stat",
            "id": "admin_reports_finance",
            "title": "Vi phạm & Yêu cầu rút tiền",
            "subtitle": f"{len(pending_withdrawals)} lệnh rút ({int(pending_withdrawals_amount):,}đ)",
            "badge": "Điều hành",
            "value": f"{len(open_reports_rows)} báo cáo mở",
            "link": "/admin/reports",
        },
    ]

    context = {
        "portal_scope": "admin",
        "platform_statistics": {
            "total_revenue": platform_stats["total_revenue"],
            "total_orders": platform_stats["total_orders"],
            "completed_orders": platform_stats["completed_orders"],
            "cancelled_orders": platform_stats["cancelled_orders"],
            "active_products": platform_stats["active_products"],
            "low_stock_count": platform_stats["low_stock_count"],
            "top_selling": platform_stats["top_selling"],
            "quality_distribution": platform_stats["quality_distribution"],
            "order_status_distribution": platform_stats["order_status_distribution"],
        },
        "users_and_sellers": {
            "total_users": total_users,
            "approved_sellers": total_approved_sellers,
            "pending_sellers_count": len(pending_sellers_rows),
            "pending_sellers": [
                {
                    "user_id": s["user_id"],
                    "farm_name": s["farm_name"],
                    "region": s["region"],
                }
                for s in pending_sellers_rows
            ],
        },
        "finance_and_moderation": {
            "commission_percent": commission_pct,
            "pending_withdrawals_count": len(pending_withdrawals),
            "pending_withdrawals_amount": pending_withdrawals_amount,
            "pending_restock_count": pending_restock_count,
            "pending_ai_reviews": pending_ai_reviews,
            "pending_ai_disputes": pending_ai_disputes,
            "open_reports_count": len(open_reports_rows),
            "open_reports": [
                {
                    "id": r["id"],
                    "target_type": r["target_type"],
                    "reason": r["reason"],
                }
                for r in open_reports_rows[:5]
            ],
        },
    }
    return context, cards


# ==============================================================================
# TẦNG 3B: ADMIN AGENTIC ACTIONS (ĐĂNG NỘI DUNG & XUẤT BÁO CÁO DOANH THU)
# ==============================================================================
ADMIN_CONTENT_ACTION_TRIGGERS = (
    "đăng bài",
    "tạo bài viết",
    "viết bài",
    "soạn bài viết",
    "đăng banner",
    "tạo banner",
    "soạn banner",
    "đăng thông báo",
    "tạo thông báo",
    "soạn thông báo",
    "đăng tin tức",
    "tạo tin tức",
)

ADMIN_EXPORT_ACTION_TRIGGERS = (
    "xuất excel",
    "xuất file excel",
    "xuất csv",
    "xuất file csv",
    "xuất file",
    "xuất doanh thu",
    "xuất báo cáo",
    "tải báo cáo",
    "tải file báo cáo",
    "export revenue",
    "export excel",
    "export csv",
)

CONTENT_KIND_LABELS: dict[str, str] = {
    "banner": "Banner",
    "article": "Bài viết",
    "announcement": "Thông báo",
}

CURATED_AGRICULTURE_IMAGES: dict[str, str] = {
    "fruit": "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=1400&q=80",
    "berry": "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=1400&q=80",
    "veggie": "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1400&q=80",
    "dalat": "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=1400&q=80",
    "banner": "https://images.unsplash.com/photo-1488459716781-31db52582fe9?auto=format&fit=crop&w=1400&q=80",
    "article": "https://images.unsplash.com/photo-1595855759920-86582396756a?auto=format&fit=crop&w=1400&q=80",
    "announcement": "https://images.unsplash.com/photo-1574943320219-553eb213f72d?auto=format&fit=crop&w=1400&q=80",
}


def _is_admin_content_action(accented: str, unaccented: str) -> bool:
    return _contains_any(accented, unaccented, ADMIN_CONTENT_ACTION_TRIGGERS)


def _is_admin_export_action(accented: str, unaccented: str) -> bool:
    return _contains_any(accented, unaccented, ADMIN_EXPORT_ACTION_TRIGGERS)


def _pick_content_image(kind: str, accented: str, unaccented: str) -> str:
    if _contains_any(accented, unaccented, ("dâu tây", "dâu", "berry")):
        return CURATED_AGRICULTURE_IMAGES["berry"]
    if _contains_any(accented, unaccented, ("trái cây", "xoài", "cam", "bưởi", "sầu riêng", "hoa quả")):
        return CURATED_AGRICULTURE_IMAGES["fruit"]
    if _contains_any(accented, unaccented, ("đà lạt", "lâm đồng", "nông trại", "mùa vụ")):
        return CURATED_AGRICULTURE_IMAGES["dalat"]
    if _contains_any(accented, unaccented, ("rau", "hữu cơ", "organic", "nấm")):
        return CURATED_AGRICULTURE_IMAGES["veggie"]
    return CURATED_AGRICULTURE_IMAGES.get(kind, CURATED_AGRICULTURE_IMAGES["banner"])


def _extract_content_topic(message: str) -> str:
    raw = message.strip()
    if ":" in raw:
        after_colon = raw.split(":", 1)[1].strip()
        if len(after_colon) >= 4:
            return after_colon
    cleaned = re.sub(
        r"^(hãy|vui lòng|giúp tôi|nhờ ai|ai)?\s*"
        r"(đăng|tạo|viết|soạn)\s*"
        r"(một|1)?\s*"
        r"(banner|bài viết|bài|tin tức|thông báo)\s*"
        r"(quảng cáo|khuyến mãi|toàn sàn|lên trang chủ|công khai|bản nháp|lưu nháp|về|chủ đề|có nội dung|với tiêu đề)?\s*[:\-–]?\s*",
        "",
        raw,
        flags=re.IGNORECASE,
    ).strip()
    cleaned = re.sub(
        r"\s*\(?(lưu nháp|bản nháp|chưa công khai|công khai ngay)\)?\.?$",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()
    return cleaned or raw


def _compose_fallback_content(kind: str, topic: str) -> tuple[str, str]:
    clean_topic = topic.strip().strip('"').strip("'")
    if len(clean_topic) > 160:
        title = clean_topic[:157].rstrip() + "..."
    elif clean_topic:
        title = clean_topic[0].upper() + clean_topic[1:]
    else:
        title = {
            "banner": "Ưu đãi Nông sản sạch AgriXanh trực tiếp từ nhà vườn",
            "announcement": "Thông báo mới từ Ban Quản trị AgriXanh",
            "article": "Tin tức nông sản sạch & truy xuất nguồn gốc AgriXanh",
        }[kind]

    if kind == "banner":
        body = (
            f"{title} — Cơ hội thưởng thức nông sản tươi sạch đạt chuẩn kiểm định AI Vision "
            "và truy xuất nguồn gốc QR minh bạch trực tiếp từ các nhà vườn đối tác của AgriXanh.\n\n"
            "Đặt hàng ngay hôm nay để nhận nông sản thu hoạch mới trong ngày, bảo quản lạnh tiêu chuẩn "
            "và giao nhanh tận tay gia đình bạn."
        )
    elif kind == "announcement":
        body = (
            f"Ban Quản trị sàn thương mại điện tử nông sản sạch AgriXanh trân trọng thông báo: {title}.\n\n"
            "Quý khách hàng và Quý nhà vườn vui lòng theo dõi thông tin chi tiết tại mục Tin tức & Thông báo "
            "trên hệ thống AgriXanh để chủ động kế hoạch đặt hàng và vận hành."
        )
    else:
        body = (
            f"{title}\n\n"
            "AgriXanh tiếp tục đồng hành cùng các nhà vườn Việt Nam mang đến nguồn nông sản tươi sạch, "
            "được kiểm định độ tươi bằng công nghệ AI Vision và gắn mã QR truy xuất nguồn gốc từng lô thu hoạch.\n\n"
            "Khám phá ngay danh mục nông sản đạt chuẩn Loại 1 đang mở bán trên sàn để chọn lựa thực phẩm "
            "an toàn, dinh dưỡng cho bữa cơm mỗi ngày."
        )
    return title[:200], body[:8000]


def _call_gemini_compose_content(kind: str, message: str, model_version: str) -> dict | None:
    import google.generativeai as genai

    genai.configure(api_key=settings.GEMINI_API_KEY.strip())
    model = genai.GenerativeModel(model_version)
    kind_vi = CONTENT_KIND_LABELS.get(kind, "Bài viết")
    prompt = f"""
Bạn là biên tập viên truyền thông của sàn thương mại điện tử nông sản sạch AgriXanh.
Hãy biên soạn 1 {kind_vi} tiếng Việt chuyên nghiệp, hấp dẫn, chân thực dựa trên yêu cầu của Quản trị viên bên dưới.
YÊU CẦU:
- Chỉ trả về DUY NHẤT một đối tượng JSON hợp lệ có đúng 2 trường: "title" (<= 160 ký tự) và "body" (2-3 đoạn ngắn, mạch lạc, không dùng markdown phức tạp).
- Giữ đúng chủ đề, con số khuyến mãi hoặc thông điệp mà Quản trị viên yêu cầu.

YÊU CẦU CỦA QUẢN TRỊ VIÊN:
{json.dumps(message, ensure_ascii=False)}
"""
    response = model.generate_content(prompt, request_options={"timeout": 15, "retry": None})
    raw_text = (response.text or "").strip()
    match = re.search(r"\{[\s\S]*\}", raw_text)
    if not match:
        return None
    parsed = json.loads(match.group(0))
    title = str(parsed.get("title") or "").strip()
    body = str(parsed.get("body") or "").strip()
    if not title or not body:
        return None
    return {"title": title[:200], "body": body[:8000]}


async def execute_admin_content_action(
    actor: Principal,
    message: str,
    preferred_model: str | None = None,
) -> tuple[str, list[dict], str]:
    accented, unaccented = _normalize_pair(message)

    if _contains_any(accented, unaccented, ("banner", "quảng cáo", "chiến dịch trang chủ", "slide")):
        kind: Literal["banner", "article", "announcement"] = "banner"
    elif _contains_any(accented, unaccented, ("thông báo", "announcement", "lịch nghỉ", "bảo trì")):
        kind = "announcement"
    else:
        kind = "article"

    is_draft = _contains_any(
        accented, unaccented,
        ("bản nháp", "lưu nháp", "chưa công khai", "chưa xuất bản", "draft", "ẩn trước"),
    )
    published = not is_draft

    topic = _extract_content_topic(message)
    title, body = _compose_fallback_content(kind, topic)
    model_used = "agrixanh-admin-agent"

    api_key = settings.GEMINI_API_KEY.strip()
    if api_key and api_key != "your-gemini-api-key-here":
        cfg = await ai_vision.configuration()
        configured_model = cfg.get("model_version") or "gemini-3-flash-preview"
        candidate_models = _candidate_chat_models(configured_model, preferred_model)
        for model_name in candidate_models:
            try:
                composed = await asyncio.to_thread(
                    _call_gemini_compose_content, kind, message, model_name,
                )
                if composed:
                    title = composed["title"]
                    body = composed["body"]
                    model_used = model_name
                    break
            except Exception as exc:
                err_kind = _classify_gemini_error(exc)
                if err_kind == "not_found":
                    _UNAVAILABLE_GEMINI_MODELS.add(model_name)
                elif err_kind == "quota":
                    _mark_model_exhausted(model_name)
                logger.warning("AI Admin content compose fallback from %s (%s)", model_name, type(exc).__name__)
                continue

    image_url = _pick_content_image(kind, accented, unaccented)

    async with database.transaction():
        created = await content.create_content_record(
            kind=kind,
            title=title,
            body=body,
            image_url=image_url,
            published=published,
            actor=actor,
            audit_action="ai_chat.content.create",
        )

    kind_label = CONTENT_KIND_LABELS[kind]
    status_label = "Công khai ngay" if published else "Bản nháp (chưa công khai)"
    location_label = "Trang chủ (`/`) & mục Tin tức (`/news`)" if kind == "banner" else "Trang Tin tức (`/news`)"
    public_link = "/" if kind == "banner" else "/news"

    reply_lines = [
        f"✅ **Đã tạo thành công {kind_label} trên hệ thống AgriXanh!**",
        f"- **Tiêu đề**: {created['title']}",
        f"- **Loại nội dung**: **{kind_label}** (`{kind}`)",
        f"- **Trạng thái**: **{status_label}**",
        f"- **Vị trí hiển thị**: {location_label}",
        "",
        f"> {created['body'][:260]}{'...' if len(created['body']) > 260 else ''}",
    ]
    if kind == "announcement" and published:
        reply_lines.append("\n🔔 Đã tự động gửi thông báo tới toàn bộ tài khoản đang hoạt động trên sàn.")

    cards = [
        {
            "type": "link",
            "id": created["id"],
            "title": created["title"],
            "subtitle": "Đang hiển thị công khai tại Trang chủ & Tin tức" if published else "Bản nháp (chưa hiển thị công khai)",
            "badge": kind_label,
            "image_url": created.get("image_url") or "",
            "link": public_link,
        },
        {
            "type": "link",
            "id": f"manage_{created['id']}",
            "title": "Mở trang Quản lý Nội dung & Tin tức",
            "subtitle": "Chỉnh sửa, thay ảnh hoặc ẩn/hiện bài vừa đăng",
            "badge": "Quản trị",
            "link": "/admin/content",
        },
    ]
    return "\n".join(reply_lines), cards, model_used


async def execute_admin_export_action(
    actor: Principal,
    message: str,
) -> tuple[str, list[dict], str]:
    accented, unaccented = _normalize_pair(message)
    if _contains_any(accented, unaccented, ("tuần", "7 ngày", "week")):
        period: Literal["week", "month", "year", "all"] = "week"
    elif _contains_any(accented, unaccented, ("tháng", "6 tháng", "month")):
        period = "month"
    elif _contains_any(accented, unaccented, ("năm", "year")):
        period = "year"
    else:
        period = "all"

    report_data = await statistics.build_revenue_report_data(period=period)
    period_label = report_data["period_label"]
    top_sellers = report_data["seller_revenue_breakdown"][:3]

    lines = [
        f"📥 **Đã sẵn sàng file Báo cáo Doanh thu Excel (.csv) — {period_label}:**",
        f"- **Tổng GMV hoàn thành (đã thanh toán)**: **{int(report_data['total_gmv']):,}đ**",
        f"- **Tổng hoa hồng sàn**: **{int(report_data['total_platform_fee']):,}đ**",
        f"- **Doanh thu thuần nhà vườn**: **{int(report_data['total_net_revenue']):,}đ**",
        f"- **Đơn hàng**: **{report_data['completed_orders']} hoàn thành** / **{report_data['total_orders']} tổng đơn** "
        f"(Đã hủy: **{report_data['cancelled_orders']}**)",
    ]
    if top_sellers:
        top_str = ", ".join(f"{s['farm_name']} ({int(s['gmv']):,}đ)" for s in top_sellers)
        lines.append(f"- **Top nhà vườn dẫn đầu**: {top_str}")
    lines.append("\nBấm vào thẻ **Tải Báo cáo Doanh thu** bên dưới để tải trực tiếp file Excel UTF-8 về máy.")

    cards = [
        {
            "type": "download",
            "id": f"export_revenue_{period}",
            "title": f"Tải Báo cáo Doanh thu ({period_label})",
            "subtitle": "File Excel (.csv UTF-8) gồm Tổng hợp KPI, Doanh thu Nhà vườn & Sổ đơn hàng",
            "badge": "Excel (.csv)",
            "download_endpoint": "/statistics/export-revenue",
            "download_params": {"period": period},
            "filename": f"AgriXanh_BaoCaoDoanhThu_{period}.csv",
            "link": "/admin",
        },
    ]
    return "\n".join(lines), cards, "agrixanh-admin-agent"


# ==============================================================================
# TẦNG 4: TỔNG HỢP CÂU TRẢ LỜI (GEMINI + DETERMINISTIC FALLBACK)
# ==============================================================================
def build_deterministic_reply(
    portal_scope: PortalScope,
    message: str,
    context: dict,
    actor: Principal | None,
) -> str:
    accented, unaccented = _normalize_pair(message)

    if portal_scope == "buyer":
        # 1. Hỏi về đơn hàng cá nhân
        if _contains_any(accented, unaccented, ("đơn hàng", "đơn của tôi", "vận đơn", "giao hàng", "trạng thái đơn")):
            if not context.get("is_authenticated"):
                return (
                    "Bạn cần **đăng nhập tài khoản Khách hàng** để tôi tra cứu danh sách đơn hàng và "
                    "hành trình vận đơn cá nhân của bạn trên AgriXanh."
                )
            my_orders = context.get("my_orders") or []
            if not my_orders:
                return "Hiện tại tài khoản của bạn chưa có đơn hàng nào trên AgriXanh. Bạn có thể chọn nông sản tươi sạch bên dưới để đặt đơn đầu tiên!"
            lines = [f"Bạn đang có **{len(my_orders)} đơn hàng** gần nhất thuộc tài khoản của mình:"]
            for o in my_orders[:5]:
                trk = f" • Mã vận đơn: `{o['tracking_code']}`" if o.get("tracking_code") else ""
                items_str = ", ".join(o.get("item_names") or []) or "Nông sản"
                lines.append(
                    f"- **Đơn #{o['id'][:12]}** ({o['farm_name']}): **{o['status_label']}** — "
                    f"Tổng thanh toán **{int(o['total_amount']):,}đ** ({items_str}){trk}"
                )
            loyalty = context.get("my_loyalty") or {}
            if loyalty:
                lines.append(
                    f"\nĐiểm tích lũy hiện tại của bạn: **{loyalty.get('total_points', 0)} điểm** "
                    f"(Hạng **{str(loyalty.get('tier', 'bronze')).upper()}**)."
                )
            return "\n".join(lines)

        # 2. Hỏi về mã giảm giá / khuyến mãi
        if _contains_any(accented, unaccented, ("mã giảm giá", "coupon", "voucher", "khuyến mãi", "ưu đãi")):
            coupons_list = context.get("active_coupons") or []
            if not coupons_list:
                return "Hiện tại trên sàn chưa có mã giảm giá công khai nào đang mở. Bạn vẫn có thể tích điểm thành viên khi mua nông sản để trừ trực tiếp vào đơn hàng!"
            lines = ["Các **mã giảm giá đang hoạt động** trên AgriXanh:"]
            for c in coupons_list[:6]:
                lines.append(f"- Mã **`{c['code']}`**: Giảm **{c['percent']}%** ({c['scope']})")
            return "\n".join(lines)

        # 3. Hỏi về bảo quản / độ tươi / dinh dưỡng
        storage_tip = ""
        if _contains_any(accented, unaccented, ("bảo quản", "tươi lâu", "tủ lạnh", "dinh dưỡng", "chọn", "ai vision", "độ tươi")):
            storage_tip = (
                "💡 **Hướng dẫn từ Chuyên gia Nông sản AgriXanh:**\n"
                "- **Rau ăn lá & rau củ Đà Lạt**: Không rửa trước khi cho vào tủ lạnh; bọc khăn giấy khô trong túi kín ở nhiệt độ **4–8°C** giúp giữ độ tươi 5–7 ngày.\n"
                "- **Trái cây & nông sản đạt chuẩn AI Vision (Loại 1, độ tươi ≥ 85%)**: Bảo quản ngăn mát riêng biệt để tránh khí ethylene làm chín nhanh rau xanh.\n\n"
            )

        matched = context.get("matched_products") or []
        if not matched:
            return (
                f"{storage_tip}Hiện tại sàn AgriXanh đang kết nối với **{context.get('approved_farms_count', 0)} nhà vườn đạt chuẩn**. "
                "Bạn có thể tìm kiếm tên nông sản cụ thể hoặc duyệt danh mục Rau củ, Trái cây, Nấm ăn để đặt mua."
            )

        lines = [f"{storage_tip}Dưới đây là các **nông sản tươi sạch đang mở bán** phù hợp với yêu cầu của bạn trên AgriXanh:"]
        for p in matched[:5]:
            fresh = f", độ tươi AI **{int(p['freshness_score'])}%**" if p.get("freshness_score") else ""
            lines.append(
                f"- **{p['name']}** ({p['farm_name']} - {p['origin']}): **{int(p['price']):,}đ/{p['unit']}** "
                f"• Chuẩn **{p['ai_quality']}**{fresh} (Còn **{p['stock_quantity']} {p['unit']}**)"
            )
        return "\n".join(lines)

    if portal_scope == "seller":
        stats = context.get("statistics") or {}
        fin = context.get("finance") or {}
        farm_name = context.get("farm_name") or "Nhà vườn của bạn"
        low_items = context.get("low_stock_items") or []
        exp_items = context.get("expiring_items") or []
        act_orders = context.get("actionable_orders") or []
        top_selling = stats.get("top_selling") or []

        lines = [
            f"📊 **Báo cáo vận hành riêng cho {farm_name}:**",
            f"- **Doanh thu đơn hoàn tất (đã thanh toán)**: **{int(stats.get('total_revenue', 0)):,}đ**",
            f"- **Số dư đối soát khả dụng**: **{int(fin.get('available', 0)):,}đ** (Tổng đã đối soát: {int(fin.get('earned', 0)):,}đ)",
            f"- **Đơn hàng của vườn**: Tổng **{stats.get('total_orders', 0)} đơn** "
            f"(Hoàn tất: **{stats.get('completed_orders', 0)}**, Cần xử lý: **{len(act_orders)}**, Đã hủy: **{stats.get('cancelled_orders', 0)}**)",
            f"- **Kho nông sản**: **{stats.get('active_products', 0)} sản phẩm** đang mở bán • "
            f"**{len(low_items)} sản phẩm** sắp hết/hết hàng • **{len(exp_items)} sản phẩm** cận hạn/hết hạn.",
        ]
        if low_items:
            low_names = ", ".join(f"{it['product_name']} (còn {it['current_stock']} {it['unit']})" for it in low_items[:4])
            lines.append(f"  - ⚠️ *Cần nhập thêm*: {low_names}")
        if exp_items:
            exp_names = ", ".join(f"{it['product_name']} ({it['days_to_expiry']} ngày)" for it in exp_items[:4])
            lines.append(f"  - ⏳ *Cảnh báo hạn dùng*: {exp_names}")
        if top_selling:
            top_names = ", ".join(f"{t['name']} ({t['sold']} đã bán - {int(t['revenue']):,}đ)" for t in top_selling[:3])
            lines.append(f"- **Top bán chạy của vườn**: {top_names}")
        if context.get("pending_restock_count"):
            lines.append(f"- **Phiếu nhập kho chờ Admin hậu kiểm AI**: **{context['pending_restock_count']} phiếu**")
        return "\n".join(lines)

    # portal_scope == "admin"
    p_stats = context.get("platform_statistics") or {}
    u_stats = context.get("users_and_sellers") or {}
    f_mod = context.get("finance_and_moderation") or {}
    lines = [
        "🛡️ **Báo cáo Điều hành Toàn sàn AgriXanh (Phân hệ Quản trị viên):**",
        f"- **Tổng doanh thu toàn sàn (GMV đã thanh toán)**: **{int(p_stats.get('total_revenue', 0)):,}đ**",
        f"- **Tổng đơn hàng toàn hệ thống**: **{p_stats.get('total_orders', 0)} đơn** "
        f"(Hoàn tất: **{p_stats.get('completed_orders', 0)}**, Đã hủy: **{p_stats.get('cancelled_orders', 0)}**)",
        f"- **Người dùng & Đối tác**: **{u_stats.get('total_users', 0)} tài khoản**, "
        f"**{u_stats.get('approved_sellers', 0)} nhà vườn đã duyệt**, "
        f"**{u_stats.get('pending_sellers_count', 0)} hồ sơ nhà vườn chờ duyệt**.",
        f"- **Kiểm định AI & Kho vận**: **{f_mod.get('pending_restock_count', 0)} phiếu nhập kho** chờ hậu kiểm • "
        f"**{f_mod.get('pending_ai_reviews', 0)} kết quả AI** cần review • "
        f"**{f_mod.get('pending_ai_disputes', 0)} khiếu nại AI** chưa giải quyết.",
        f"- **Tài chính & Báo cáo vi phạm**: Hoa hồng sàn **{f_mod.get('commission_percent', 0)}%** • "
        f"**{f_mod.get('pending_withdrawals_count', 0)} yêu cầu rút tiền** chờ duyệt "
        f"(**{int(f_mod.get('pending_withdrawals_amount', 0)):,}đ**) • "
        f"**{f_mod.get('open_reports_count', 0)} báo cáo vi phạm** đang mở.",
    ]
    return "\n".join(lines)


def _call_gemini_chat(
    portal_scope: PortalScope,
    message: str,
    context: dict,
    history: list[dict],
    model_version: str,
) -> str:
    import google.generativeai as genai

    genai.configure(api_key=settings.GEMINI_API_KEY.strip())
    model = genai.GenerativeModel(model_version)

    role_instructions = {
        "buyer": (
            "Bạn đang phục vụ ở PHÂN HỆ KHÁCH HÀNG (BUYER). "
            "CHỈ tư vấn nông sản, độ tươi AI Vision, cách bảo quản, mã giảm giá công khai và đơn hàng cá nhân của chính khách hàng trong SCOPED_DATABASE_CONTEXT. "
            "TUYỆT ĐỐI KHÔNG tiết lộ doanh thu của nhà vườn hay toàn sàn, không tiết lộ đơn hàng người khác."
        ),
        "seller": (
            "Bạn đang phục vụ ở PHÂN HỆ NGƯỜI BÁN (SELLER). "
            "CHỈ phân tích số liệu doanh thu, đối soát, tồn kho, lô hàng và đơn hàng của chính nhà vườn trong SCOPED_DATABASE_CONTEXT. "
            "TUYỆT ĐỐI KHÔNG nói về số liệu của nhà vườn khác hay tổng doanh thu toàn sàn."
        ),
        "admin": (
            "Bạn đang phục vụ ở PHÂN HỆ QUẢN TRỊ VIÊN TOÀN SÀN (ADMIN). "
            "Cung cấp báo cáo điều hành toàn sàn, GMV, hồ sơ nhà vườn chờ duyệt, hậu kiểm nhập kho AI, khiếu nại và báo cáo vi phạm chính xác theo SCOPED_DATABASE_CONTEXT."
        ),
    }[portal_scope]

    history_lines = "\n".join(
        f"- {item['role'].upper()}: {item['content'][:300]}"
        for item in history[-6:]
    )

    prompt = f"""
Bạn là AgriXanh AI Copilot — Trợ lý AI chính thức của sàn thương mại điện tử nông sản sạch AgriXanh.
QUY TẮC BẮT BUỘC (ZERO-TRUST RBAC & DOMAIN BOUNDARY):
1. {role_instructions}
2. Chỉ sử dụng các con số thực tế có trong SCOPED_DATABASE_CONTEXT bên dưới. Không tự bịa số liệu hay mã đơn hàng.
3. Chỉ trả lời các chủ đề về nông sản (chọn lựa, bảo quản, độ tươi AI Vision, dinh dưỡng, mùa vụ, truy xuất nguồn gốc QR) và nghiệp vụ hệ thống AgriXanh.
4. Trả lời bằng tiếng Việt ngắn gọn, súc tích, định dạng Markdown rõ ràng, thân thiện.

LỊCH SỬ HỘI THOẠI GẦN ĐÂY:
{history_lines or "(Chưa có)"}

SCOPED_DATABASE_CONTEXT (JSON):
{json.dumps(context, ensure_ascii=False, default=str)}

CÂU HỎI CỦA NGƯỜI DÙNG:
{json.dumps(message, ensure_ascii=False)}
"""
    response = model.generate_content(prompt, request_options={"timeout": 18, "retry": None})
    return (response.text or "").strip()


async def generate_scoped_reply(
    portal_scope: PortalScope,
    message: str,
    context: dict,
    history: list[dict],
    actor: Principal | None,
    preferred_model: str | None = None,
) -> tuple[str, str]:
    fallback_text = build_deterministic_reply(portal_scope, message, context, actor)
    api_key = settings.GEMINI_API_KEY.strip()
    if not api_key or api_key == "your-gemini-api-key-here":
        return fallback_text, "agrixanh-scoped-engine"

    cfg = await ai_vision.configuration()
    configured_model = cfg.get("model_version") or "gemini-3-flash-preview"
    candidate_models = _candidate_chat_models(configured_model, preferred_model)

    for model_name in candidate_models:
        try:
            reply_text = await asyncio.to_thread(
                _call_gemini_chat,
                portal_scope,
                message,
                context,
                history,
                model_name,
            )
            if reply_text:
                if portal_scope == "seller":
                    rev_str = f"{int((context.get('statistics') or {}).get('total_revenue', 0)):,}đ"
                    if rev_str not in reply_text:
                        reply_text = f"{reply_text}\n\n{fallback_text}"
                elif portal_scope == "admin":
                    rev_str = f"{int((context.get('platform_statistics') or {}).get('total_revenue', 0)):,}đ"
                    if rev_str not in reply_text:
                        reply_text = f"{reply_text}\n\n{fallback_text}"
                elif portal_scope == "buyer":
                    my_orders = context.get("my_orders") or []
                    if my_orders and my_orders[0]["id"][:12] not in reply_text and "đơn" in message.lower():
                        reply_text = f"{reply_text}\n\n{fallback_text}"
                return reply_text, model_name
        except Exception as exc:
            err_kind = _classify_gemini_error(exc)
            if err_kind == "not_found":
                _UNAVAILABLE_GEMINI_MODELS.add(model_name)
            elif err_kind == "quota":
                _mark_model_exhausted(model_name)
            logger.warning("AI Copilot Gemini fallback from %s (%s)", model_name, type(exc).__name__)
            continue

    return fallback_text, "agrixanh-scoped-engine"


# ==============================================================================
# LƯU LỊCH SỬ & CÁC ENDPOINTS CHÍNH
# ==============================================================================
async def _load_recent_history(user_id: str | None, portal_scope: PortalScope, limit: int = 20) -> list[dict]:
    if not user_id:
        return []
    rows = await database.fetch_all(
        ai_chat_messages,
        ai_chat_messages.c.user_id == user_id,
        ai_chat_messages.c.portal_scope == portal_scope,
        order_by=(ai_chat_messages.c.created_at.desc(), ai_chat_messages.c.id.desc()),
        limit=limit,
    )
    rows.reverse()
    items = []
    for row in rows:
        cards = []
        if row.get("cards_json"):
            try:
                cards = json.loads(row["cards_json"])
            except ValueError:
                cards = []
        model_used = row.get("model_used")
        items.append({
            "id": row["id"],
            "portal_scope": row["portal_scope"],
            "role": row["role"],
            "content": row["content"],
            "reply": row["content"],
            "is_blocked": bool(row["is_blocked"]),
            "block_reason": row["block_reason"],
            "cards": cards,
            "model_used": model_used,
            "model_name": _resolve_model_display_name(model_used) if model_used else None,
            "created_at": row["created_at"].isoformat() if isinstance(row["created_at"], datetime) else str(row["created_at"]),
        })
    return items


@router.get("/status", summary="Lấy thông tin model AI và % hạn mức quota hiện tại")
async def get_chat_status(
    portal_scope: PortalScope = Query(default="buyer"),
    model_version: str | None = Query(default=None, max_length=100),
    actor: Principal | None = Depends(optional_user),
):
    verify_portal_access(portal_scope, actor)
    status_data = await build_ai_status(preferred_model=model_version)
    return {
        "portal_scope": portal_scope,
        **status_data,
    }


@router.post("/message", summary="Gửi tin nhắn tới AgriXanh AI Copilot theo phân hệ")
async def send_chat_message(
    data: ChatMessageRequest,
    actor: Principal | None = Depends(optional_user),
):
    portal_scope = data.portal_scope
    message = data.message.strip()
    if not message:
        raise HTTPException(422, "Tin nhắn không được để trống")

    preferred_model = (data.model_version or "").strip() or None
    if preferred_model and preferred_model not in ai_vision.VISION_MODEL_BY_ID:
        raise HTTPException(422, "Mô hình AI được chọn không hợp lệ")

    # Tầng 1: Kiểm tra quyền cứng theo phân hệ
    verify_portal_access(portal_scope, actor)

    now = datetime.now(timezone.utc)
    user_msg_id = f"msg_{generate_id()}"
    assistant_msg_id = f"msg_{generate_id()}"

    # Tầng 2: Kiểm tra chống vượt quyền (Privilege Escalation / Cross-Tenant) & Giới hạn chủ đề
    violation_msg = await check_privilege_violation(portal_scope, message, actor)
    domain_msg = None if violation_msg else check_domain_boundary(portal_scope, message)

    if violation_msg or domain_msg:
        is_blocked = True
        block_reason = "privilege_violation" if violation_msg else "out_of_domain"
        reply_text = violation_msg or domain_msg or BUYER_VIOLATION_MESSAGE
        cards: list[dict] = []
        model_used = "agrixanh-guardrail"
    else:
        is_blocked = False
        block_reason = None
        accented, unaccented = _normalize_pair(message)

        # Tầng 3B: Tác vụ điều hành trực tiếp của Admin AI (chỉ kích hoạt ở portal_scope == "admin" + đúng quyền RBAC)
        if (
            portal_scope == "admin"
            and actor is not None
            and actor.has("content.manage")
            and _is_admin_content_action(accented, unaccented)
        ):
            reply_text, cards, model_used = await execute_admin_content_action(
                actor, message, preferred_model=preferred_model
            )
        elif (
            portal_scope == "admin"
            and actor is not None
            and actor.has("statistics.platform")
            and _is_admin_export_action(accented, unaccented)
        ):
            reply_text, cards, model_used = await execute_admin_export_action(actor, message)
        else:
            # Tầng 3: Truy vấn dữ liệu khóa cứng theo portal_scope
            if portal_scope == "buyer":
                context, cards = await build_buyer_context(actor, message)
            elif portal_scope == "seller":
                assert actor is not None
                context, cards = await build_seller_context(actor, message)
            else:
                assert actor is not None
                context, cards = await build_admin_context(actor, message)

            history = await _load_recent_history(actor.id if actor else None, portal_scope, limit=6)
            # Tầng 4: Tổng hợp câu trả lời
            reply_text, model_used = await generate_scoped_reply(
                portal_scope, message, context, history, actor, preferred_model=preferred_model
            )

    if actor is not None:
        async with database.transaction():
            await database.insert(ai_chat_messages, {
                "id": user_msg_id,
                "user_id": actor.id,
                "portal_scope": portal_scope,
                "role": "user",
                "content": message,
                "is_blocked": False,
                "block_reason": None,
                "cards_json": None,
                "model_used": None,
                "created_at": now,
            })
            await database.insert(ai_chat_messages, {
                "id": assistant_msg_id,
                "user_id": actor.id,
                "portal_scope": portal_scope,
                "role": "assistant",
                "content": reply_text,
                "is_blocked": is_blocked,
                "block_reason": block_reason,
                "cards_json": json.dumps(cards, ensure_ascii=False) if cards else None,
                "model_used": model_used,
                "created_at": now,
            })
    else:
        _record_guest_usage(model_used)

    ai_status = await build_ai_status(preferred_model=preferred_model, last_model_used=model_used)

    return {
        "id": assistant_msg_id,
        "portal_scope": portal_scope,
        "role": "assistant",
        "reply": reply_text,
        "content": reply_text,
        "is_blocked": is_blocked,
        "block_reason": block_reason,
        "cards": cards,
        "suggested_questions": SUGGESTED_QUESTIONS.get(portal_scope, SUGGESTED_QUESTIONS["buyer"]),
        "model_used": model_used,
        "model_name": _resolve_model_display_name(model_used),
        "ai_status": ai_status,
        "created_at": now.isoformat(),
    }


@router.get("/history", summary="Lấy lịch sử hội thoại AI Copilot theo phân hệ")
async def get_chat_history(
    portal_scope: PortalScope = Query(default="buyer"),
    actor: Principal | None = Depends(optional_user),
):
    verify_portal_access(portal_scope, actor)
    items = await _load_recent_history(actor.id if actor else None, portal_scope, limit=40)
    last_assistant_model = next(
        (m.get("model_used") for m in reversed(items) if m.get("role") == "assistant" and m.get("model_used")),
        None,
    )
    ai_status = await build_ai_status(last_model_used=last_assistant_model)
    return {
        "items": items,
        "portal_scope": portal_scope,
        "suggested_questions": SUGGESTED_QUESTIONS.get(portal_scope, SUGGESTED_QUESTIONS["buyer"]),
        "ai_status": ai_status,
    }


@router.delete("/history", summary="Xóa lịch sử hội thoại AI Copilot theo phân hệ")
@database.transactional
async def clear_chat_history(
    portal_scope: PortalScope = Query(default="buyer"),
    actor: Principal | None = Depends(optional_user),
):
    verify_portal_access(portal_scope, actor)
    if actor is None:
        return {"deleted": 0, "portal_scope": portal_scope}
    deleted = await database.delete(
        ai_chat_messages,
        ai_chat_messages.c.user_id == actor.id,
        ai_chat_messages.c.portal_scope == portal_scope,
    )
    return {"deleted": deleted, "portal_scope": portal_scope}
