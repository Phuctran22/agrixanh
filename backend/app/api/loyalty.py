"""
AgriXanh – Loyalty Program Router (FastAPI)
Routes: /api/v1/loyalty/...  |  /api/v1/users/...
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from app.core.access import Principal, require
from app.core import database
from app.core.shipping_directory import OUTSIDE_REGION_MESSAGE, get_province, get_ward
from app.core.tables import addresses, loyalty_profiles, loyalty_transactions, users
from app.models.loyalty import (
    AddressCreate, AddressUpdate, AddressResponse,
    ProfileUpdate, ProfileResponse,
    LoyaltyTransactionCreate, LoyaltyTransactionResponse, LoyaltySummary,
    RedeemRequest, RedeemResponse,
    PointSource, TierLevel,
    TIER_PERKS, EARN_RATE, REDEEM_RATE,
    compute_tier, compute_progress,
)
from app.utils.helpers import generate_id
from datetime import datetime, timedelta, timezone

router = APIRouter(prefix="/loyalty", tags=["Loyalty & Account"])
async def _get_user_doc(user_id: str) -> dict:
    user = await database.fetch_one(users, users.c.id == user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng")
    return user


async def find_loyalty_profile(user_id: str) -> dict | None:
    return await database.fetch_one(loyalty_profiles, loyalty_profiles.c.user_id == user_id)


async def _get_loyalty_doc(user_id: str) -> dict:
    profile = await find_loyalty_profile(user_id)
    if profile:
        return profile
    async with database.transaction():
        profile = await find_loyalty_profile(user_id)
        if profile:
            return profile
        profile = {
            "id": f"lp_{generate_id()}",
            "user_id": user_id,
            "total_points": 0,
            "total_spent": 0.0,
            "tier": TierLevel.bronze.value,
            "created_at": datetime.now(timezone.utc),
        }
        await database.insert(loyalty_profiles, profile)
        return profile


async def record_loyalty_transaction(entry: dict, profile_update: dict):
    await _get_loyalty_doc(entry["user_id"])
    await database.insert(loyalty_transactions, entry)
    await database.update(
        loyalty_profiles, profile_update, loyalty_profiles.c.user_id == entry["user_id"],
    )


# ─────────────────────────── 1. PROFILE ──────────────────────────────────

@router.get("/profile", summary="Lấy hồ sơ cá nhân đầy đủ", response_model=ProfileResponse)
async def get_profile(actor: Principal = Depends(require("account.manage"))):
    user_id = actor.id
    user = await _get_user_doc(user_id)
    uid = user["id"]
    addresses = await _list_addresses_raw(uid)
    return ProfileResponse(
        id          = uid,
        email       = user["email"],
        full_name   = user.get("full_name", ""),
        phone       = user.get("phone", ""),
        birth_date  = user.get("birth_date"),
        avatar_url  = user.get("avatar_url", ""),
        role        = user.get("role", "customer"),
        is_active   = user.get("is_active", True),
        created_at  = user.get("created_at", datetime.now(timezone.utc)),
        addresses   = [AddressResponse(**a) for a in addresses],
    )


@router.put("/profile", summary="Cập nhật hồ sơ cá nhân")
@database.transactional
async def update_profile(
    data: ProfileUpdate,
    actor: Principal = Depends(require("account.manage")),
):
    user_id = actor.id
    update_fields = {k: v for k, v in data.model_dump().items() if v is not None}

    await database.update(users, update_fields, users.c.id == user_id)
    user = await _get_user_doc(user_id)

    uid = user["id"]
    addresses = await _list_addresses_raw(uid)
    return ProfileResponse(
        id          = uid,
        email       = user["email"],
        full_name   = user.get("full_name", ""),
        phone       = user.get("phone", ""),
        birth_date  = user.get("birth_date"),
        avatar_url  = user.get("avatar_url", ""),
        role        = user.get("role", "customer"),
        is_active   = user.get("is_active", True),
        created_at  = user.get("created_at", datetime.now(timezone.utc)),
        addresses   = [AddressResponse(**a) for a in addresses],
    )


@router.post("/profile/avatar", summary="Upload ảnh đại diện (base64 URL)")
@database.transactional
async def upload_avatar(
    avatar_url: str,
    actor: Principal = Depends(require("account.manage")),
):
    """
    Nhận avatar_url (có thể là URL Cloudinary, S3, hay data:image base64).
    Trong production hãy gọi API upload lên cloud storage trước, rồi lưu URL.
    """
    user_id = actor.id

    if not await database.update(users, {"avatar_url": avatar_url}, users.c.id == user_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng")

    return {"message": "Cập nhật ảnh đại diện thành công", "avatar_url": avatar_url}


# ─────────────────────────── 2. SỔ ĐỊA CHỈ ──────────────────────────────

async def _list_addresses_raw(user_id: str) -> list[dict]:
    return await database.fetch_all(
        addresses, addresses.c.user_id == user_id, order_by=(addresses.c.created_at, addresses.c.id), limit=20,
    )


async def _clear_default_address(user_id: str):
    await database.update(addresses, {"is_default": False}, addresses.c.user_id == user_id, addresses.c.is_default == 1)


@router.get("", include_in_schema=False)
@router.get("/addresses", summary="Danh sách địa chỉ")
async def list_addresses(actor: Principal = Depends(require("account.manage"))):
    user_id = actor.id
    items = await _list_addresses_raw(user_id)
    return {"items": items}


def _canonical_saved_address(province_code: str | None, ward_code: str | None) -> tuple[dict, dict]:
    province = get_province(province_code)
    if province is None:
        raise HTTPException(status_code=422, detail=OUTSIDE_REGION_MESSAGE)
    ward = get_ward(province["code"], ward_code)
    if ward is None:
        raise HTTPException(status_code=422, detail="Xã/phường không thuộc tỉnh/thành đã chọn")
    return province, ward


@router.post("/addresses", status_code=201, summary="Thêm địa chỉ mới")
@database.transactional
async def add_address(
    data: AddressCreate,
    actor: Principal = Depends(require("account.manage")),
):
    user_id = actor.id
    province, ward = _canonical_saved_address(data.province_code, data.ward_code)

    new_addr = {
        "id":             f"addr_{generate_id()}",
        "user_id":        user_id,
        "recipient_name": data.recipient_name,
        "phone":          data.phone,
        "address_line":   data.address_line,
        "ward":           ward["name"],
        "district":       ward["district"],
        "province":       province["name"],
        "province_code":  province["code"],
        "ward_code":      ward["code"],
        "latitude":       data.latitude,
        "longitude":      data.longitude,
        "is_default":     data.is_default,
        "created_at":     datetime.now(timezone.utc),
    }

    if data.is_default:
        await _clear_default_address(user_id)
    await database.insert(addresses, new_addr)

    return AddressResponse(**new_addr)


@router.put("/addresses/{address_id}", summary="Cập nhật địa chỉ")
@database.transactional
async def update_address(
    address_id: str,
    data: AddressUpdate,
    actor: Principal = Depends(require("account.manage")),
):
    user_id = actor.id
    conditions = (addresses.c.id == address_id, addresses.c.user_id == user_id)
    existing = await database.fetch_one(addresses, *conditions)
    if not existing:
        raise HTTPException(status_code=404, detail="Không tìm thấy địa chỉ")

    update_fields = {k: v for k, v in data.model_dump().items() if v is not None}
    province_code = update_fields.get("province_code", existing["province_code"])
    ward_code = update_fields.get("ward_code", existing["ward_code"])
    province, ward = _canonical_saved_address(province_code, ward_code)
    update_fields.update({
        "province_code": province["code"],
        "ward_code": ward["code"],
        "province": province["name"],
        "ward": ward["name"],
        "district": ward["district"],
    })

    if data.is_default:
        await _clear_default_address(user_id)
    await database.update(addresses, update_fields, *conditions)
    return await database.fetch_one(addresses, *conditions)


@router.delete("/addresses/{address_id}", summary="Xóa địa chỉ")
@database.transactional
async def delete_address(
    address_id: str,
    actor: Principal = Depends(require("account.manage")),
):
    user_id = actor.id

    if not await database.delete(addresses, addresses.c.id == address_id, addresses.c.user_id == user_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy địa chỉ")

    return {"message": "Đã xóa địa chỉ"}


@router.patch("/addresses/{address_id}/default", summary="Đặt địa chỉ mặc định")
@database.transactional
async def set_default_address(
    address_id: str,
    actor: Principal = Depends(require("account.manage")),
):
    user_id = actor.id

    await _clear_default_address(user_id)
    updated = await database.update(
        addresses, {"is_default": True}, addresses.c.id == address_id, addresses.c.user_id == user_id,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy địa chỉ")

    return {"message": "Đã đặt địa chỉ mặc định"}


# ─────────────────────────── 3. LOYALTY PROGRAM ──────────────────────────

@router.get("/points", summary="Tổng quan điểm & hạng thành viên")
async def get_loyalty_summary(actor: Principal = Depends(require("account.manage"))):
    user_id = actor.id

    lp = await _get_loyalty_doc(user_id)
    total_points = lp.get("total_points", 0)
    total_spent  = float(lp.get("total_spent", 0))
    tier         = compute_tier(total_spent)
    progress     = compute_progress(total_spent, tier)
    perks        = TIER_PERKS[tier]

    recent_txns = await _list_transactions(user_id, 10)

    return {
        "user_id":       user_id,
        "total_points":  total_points,
        "total_spent":   total_spent,
        "tier":          tier,
        "tier_label":    perks["label"],
        "tier_emoji":    perks["emoji"],
        "tier_color":    perks["color"],
        "progress_pct":  progress["progress_pct"],
        "spent_to_next": progress.get("spent_to_next"),
        "perks":         perks,
        "recent_txns":   recent_txns,
    }


@router.post("/points/earn", status_code=201, summary="Cộng điểm tích lũy")
@database.transactional
async def earn_points(
    data: LoyaltyTransactionCreate,
    actor: Principal = Depends(require("users.manage")),
):
    """
    Endpoint nội bộ – gọi sau khi đơn hàng hoàn tất hoặc user đánh giá sản phẩm.
    source: 'purchase' → tính từ ref order amount  |  'review' → cộng cố định 5 điểm.
    """
    lp = await _get_loyalty_doc(data.user_id)
    current_points = lp.get("total_points", 0)
    current_spent  = float(lp.get("total_spent", 0))

    # Tính điểm theo nguồn
    points_to_add = data.points
    if data.source == PointSource.purchase and data.points == 0:
        # Auto-calc: yêu cầu caller truyền order_amount trong ref_id field
        points_to_add = 0   # sẽ tính ở order hook
    if data.source == PointSource.review:
        points_to_add = max(data.points, 5)   # tối thiểu 5 điểm cho review

    # Nhân hệ số theo tier
    tier  = compute_tier(current_spent)
    multi = TIER_PERKS[tier]["bonus_points"]
    if data.source == PointSource.purchase:
        points_to_add = int(points_to_add * multi)

    new_balance = current_points + points_to_add
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=365)

    txn = {
        "id":          f"txn_{generate_id()}",
        "user_id":      data.user_id,
        "source":       data.source,
        "points":       points_to_add,
        "ref_id":       data.ref_id,
        "note":         data.note,
        "balance_after": new_balance,
        "expires_at":   expires_at,
        "created_at":   now,
    }

    # Cập nhật tổng chi tiêu nếu là mua hàng
    new_spent = current_spent
    if data.source == PointSource.purchase and data.ref_id:
        # ref_id truyền order amount vào note hoặc tách riêng; giả sử data.note có amount
        try:
            order_amount = float(data.note or 0)
            new_spent += order_amount
        except (ValueError, TypeError):
            pass

    await record_loyalty_transaction(txn, {
        "total_points": new_balance, "total_spent": new_spent, "tier": compute_tier(new_spent).value,
    })

    return {**txn, "message": f"Đã cộng {points_to_add} điểm", "new_balance": new_balance}


@router.post("/points/redeem", summary="Tính toán đổi điểm (preview)")
async def redeem_preview(
    data: RedeemRequest,
    actor: Principal = Depends(require("account.manage")),
):
    """
    Preview (chưa trừ điểm) – dùng để hiển thị giá trị giảm trước khi xác nhận thanh toán.
    Để thực sự trừ điểm, gọi /redeem/confirm sau khi tạo order thành công.
    """
    user_id = actor.id

    lp = await _get_loyalty_doc(user_id)
    available = int(lp.get("total_points", 0))
    points_to_use = min(data.points_to_use, available)

    discount = points_to_use * REDEEM_RATE
    discount = min(discount, data.order_amount * 0.50)   # Tối đa giảm 50% hóa đơn
    actual_points_used = int(discount / REDEEM_RATE)

    return RedeemResponse(
        original_amount  = data.order_amount,
        points_used      = actual_points_used,
        discount_amount  = discount,
        final_amount     = data.order_amount - discount,
        remaining_points = available - actual_points_used,
    )


@router.get("/tiers", summary="Thông tin các cấp hạng thành viên")
async def get_tiers():
    """Trả về đầy đủ thông tin các hạng thành viên để hiển thị trên Frontend."""
    return {
        "earn_rate":   EARN_RATE,
        "redeem_rate": REDEEM_RATE,
        "tiers": [
            {
                "level":       tier.value,
                "min_spent":   min_spent,
                **TIER_PERKS[tier],
            }
            for tier, min_spent in [
                (TierLevel.bronze,  0),
                (TierLevel.silver,  2_000_000),
                (TierLevel.gold,    5_000_000),
                (TierLevel.diamond, 15_000_000),
            ]
        ],
    }


async def _list_transactions(user_id: str, limit: int) -> list[dict]:
    return await database.fetch_all(
        loyalty_transactions, loyalty_transactions.c.user_id == user_id,
        order_by=(loyalty_transactions.c.created_at.desc(), loyalty_transactions.c.id), limit=limit,
    )


@router.get("/transactions", summary="Lịch sử giao dịch điểm")
async def list_transactions(
    limit: int = Query(20, ge=1, le=100),
    actor: Principal = Depends(require("account.manage")),
):
    user_id = actor.id
    items = await _list_transactions(user_id, limit)
    return {"items": items, "total": len(items)}
