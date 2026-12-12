"""
AgriXanh - API Products: Quản lý sản phẩm nông sản
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from app.core.access import Principal, require, audit
from typing import Optional, List
from pydantic import BaseModel, Field
from fastapi.responses import Response
from sqlalchemy import Float, cast, func, select, or_
from typing import Literal
from app.core import database
from app.core.batch_stock import published_stock, with_batch_stock
from app.api.ai_vision import attach_prediction, prediction_auto_approved, prediction_matches_product, require_reviewed_prediction
from app.core.tables import ai_labels, ai_predictions, categories, products, reviews, seller_profiles, user_roles, users
from app.utils.helpers import generate_id
from datetime import datetime, timezone
import unicodedata

router = APIRouter(prefix="/products", tags=["Products"])


def public_products():
    disabled_sellers = select(seller_profiles.c.user_id).join(
        users, users.c.id == seller_profiles.c.user_id,
    ).where(or_(users.c.is_active == 0, seller_profiles.c.user_id.not_in(
        select(user_roles.c.user_id).where(user_roles.c.role_code == "SELLER"),
    )))
    return products.c.status == "published", or_(
        products.c.seller_id.is_(None), products.c.seller_id.not_in(disabled_sellers),
    )


class ProductInput(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    price: float = Field(ge=0, allow_inf_nan=False)
    stock_quantity: int = Field(default=0, ge=0)
    unit: str = Field(default="kg", min_length=1, max_length=50)
    category: str = Field(default="Rau củ", min_length=1, max_length=200)
    origin: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=8000)
    image_url: str = Field(default="", max_length=5_600_000)
    season: str | None = Field(default=None, max_length=100)
    ai_result_id: str | None = Field(default=None, max_length=64)


class ProductEdit(ProductInput):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    price: float | None = Field(default=None, ge=0, allow_inf_nan=False)


class ProductModeration(BaseModel):
    status: Literal["published", "hidden", "rejected"]


def management_scope(actor: Principal):
    return () if actor.has("product.moderate") else (products.c.seller_id == actor.id,)



def remove_accents(input_str: str) -> str:
    if not input_str:
        return ""
    nfkd = unicodedata.normalize('NFKD', input_str)
    res = "".join([c for c in nfkd if not unicodedata.combining(c)])
    return res.replace("đ", "d").replace("Đ", "D").lower()

def _to_response(p: dict) -> dict:
    d = {key: value for key, value in p.items() if value is not None}
    d.setdefault("farm_name", d.get("farm") or "Green Valley Farm")
    d.setdefault("origin", "Đà Lạt, Lâm Đồng")
    d.setdefault("ai_quality", "Chưa phân loại")
    d.setdefault("rating", 4.8)
    d.setdefault("sold_count", 120)
    d.setdefault("stock_quantity", 50)
    d.setdefault("seller_id", "user_seller_001")
    d.setdefault("created_at", datetime.now(timezone.utc))
    return d


async def with_ratings(items: list[dict]) -> list[dict]:
    """Attach rating_avg/rating_count (visible reviews only) with a single grouped query."""
    ids = [item["id"] for item in items if item.get("id")]
    stats = {}
    if ids:
        query = select(
            reviews.c.product_id, func.count(reviews.c.id).label("cnt"),
            func.avg(cast(reviews.c.rating, Float)).label("avg"),
        ).where(reviews.c.product_id.in_(ids), reviews.c.is_visible == 1).group_by(reviews.c.product_id)
        for row in (await database.execute(query)).mappings():
            stats[row["product_id"]] = (int(row["cnt"]), float(row["avg"] or 0))
    for item in items:
        count, avg = stats.get(item.get("id"), (0, 0.0))
        item["rating_count"] = count
        item["rating_avg"] = round(avg, 1) if count else 0.0
    return items


@router.get("", include_in_schema=False)
@router.get("/", summary="Lấy danh sách sản phẩm với bộ lọc & tìm kiếm nâng cao")
async def get_products(
    category: Optional[str] = None,
    search: Optional[str] = None,
    seller_id: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    ai_quality: Optional[str] = None,
    origin: Optional[str] = None,
    in_stock: Optional[bool] = None,
    min_rating: Optional[float] = None,
    sort_by: Optional[str] = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(12, ge=1, le=50),
):
    rows = await database.fetch_all(products, *public_products())
    items = await with_ratings([_to_response(row) for row in await with_batch_stock(rows)])
    if min_rating is not None:
        items = [p for p in items if p["rating_avg"] >= min_rating]

    # Category filter
    if category and category not in ["All", "Tất cả"]:
        cat_norm = remove_accents(category)
        items = [
            p for p in items
            if cat_norm in remove_accents(p.get("category", ""))
            or (cat_norm == "rau cu" and ("rau" in remove_accents(p.get("category", "")) or "cu" in remove_accents(p.get("category", ""))))
        ]
        
    # Search keyword (Vietnamese diacritics + case insensitive)
    if search and search.strip():
        raw_q = search.strip().lower()
        norm_q = remove_accents(raw_q)
        def _match_search(p):
            text_corpus = " ".join([
                str(p.get("name", "")),
                str(p.get("description", "")),
                str(p.get("farm_name", "")),
                str(p.get("farm", "")),
                str(p.get("origin", "")),
                str(p.get("category", "")),
            ]).lower()
            text_norm = remove_accents(text_corpus)
            return raw_q in text_corpus or norm_q in text_norm

        items = [p for p in items if _match_search(p)]

    # Seller ID filter
    if seller_id:
        items = [p for p in items if p.get("seller_id") == seller_id]

    # Price range
    if min_price is not None:
        items = [p for p in items if p.get("price", 0) >= min_price]
    if max_price is not None:
        items = [p for p in items if p.get("price", 0) <= max_price]

    # AI Quality filter
    if ai_quality and ai_quality not in ["All", "Tất cả"]:
        q_norm = remove_accents(ai_quality)
        items = [p for p in items if q_norm in remove_accents(p.get("ai_quality", ""))]

    # Origin filter
    if origin and origin not in ["All", "Tất cả"]:
        orig_norm = remove_accents(origin)
        items = [p for p in items if orig_norm in remove_accents(p.get("origin", ""))]

    # In stock filter
    if in_stock:
        items = [p for p in items if p.get("stock_quantity", 0) > 0]

    # Sorting
    if sort_by == "popular":
        items.sort(key=lambda x: x.get("sold_count", 0), reverse=True)
    elif sort_by == "rating_desc":
        items.sort(key=lambda x: x.get("rating", 0.0), reverse=True)
    elif sort_by == "price_asc":
        items.sort(key=lambda x: x.get("price", 0.0))
    elif sort_by == "price_desc":
        items.sort(key=lambda x: x.get("price", 0.0), reverse=True)
    elif sort_by == "newest":
        items.sort(key=lambda x: x.get("created_at") or datetime.min, reverse=True)
    else:
        # Default sort: popularity / rating
        items.sort(key=lambda x: (x.get("rating", 0.0), x.get("sold_count", 0)), reverse=True)

    total = len(items)
    start = (page - 1) * per_page
    items = items[start:start + per_page]

    return {
        "items": items,
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": (total + per_page - 1) // per_page if total > 0 else 1,
    }


@router.get("/categories", summary="Danh mục sản phẩm")
async def get_categories():
    rows = await database.fetch_all(categories, order_by=(categories.c.name,))
    return {"categories": [row["name"] for row in rows]}


@router.post("/categories", status_code=201, summary="Tạo danh mục sản phẩm")
@database.transactional
async def add_category(data: dict, actor: Principal = Depends(require("category.manage"))):
    name = data.get("name")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 200:
        raise HTTPException(status_code=422, detail="Tên danh mục cần từ 1 đến 200 ký tự")
    name = name.strip()
    if await database.fetch_one(categories, categories.c.name == name):
        raise HTTPException(status_code=409, detail="Danh mục đã tồn tại")
    await database.insert(categories, {"name": name})
    await audit(actor, "category.create", "category", name)
    return {"name": name}


@router.delete("/categories/{name}", summary="Xóa danh mục sản phẩm")
@database.transactional
async def delete_category(name: str, actor: Principal = Depends(require("category.manage"))):
    await database.delete(ai_labels, ai_labels.c.category == name)
    if not await database.delete(categories, categories.c.name == name):
        raise HTTPException(status_code=404, detail="Không tìm thấy danh mục")
    await audit(actor, "category.delete", "category", name)
    return {"message": "Đã xóa danh mục"}


@router.get("/origins", summary="Danh sách xuất xứ / vùng trồng đối tác")
async def get_origins():
    origins = [
        "Đà Lạt, Lâm Đồng",
        "Mộc Châu, Sơn La",
        "Bảo Lộc, Lâm Đồng",
        "Hàm Yên, Tuyên Quang",
        "Bến Tre",
        "Vĩnh Long",
        "Sapa, Lào Cai",
        "Lý Sơn, Quảng Ngãi",
        "Sóc Trăng",
        "Bình Phước",
        "Cái Bè, Tiền Giang",
        "Bình Thuận",
    ]
    return {"origins": origins}


@router.get("/tags", summary="Gợi ý từ khóa tìm kiếm phổ biến")
async def get_tags():
    tags = [
        "Cà chua Đà Lạt",
        "Bơ sáp 034",
        "Dâu tây Hana",
        "Cam sành",
        "Bưởi da xanh",
        "Gạo ST25",
        "Cải Kale",
        "Nấm đùi gà",
        "Tỏi Lý Sơn",
        "Rau hữu cơ",
    ]
    return {"tags": tags}


@router.get("/featured", summary="Sản phẩm nổi bật tuần này")
async def get_featured(limit: int = Query(4, ge=1, le=100)):
    rows = await database.fetch_all(
        products, *public_products(), order_by=(products.c.sold_count.desc(), products.c.id), limit=limit,
    )
    return {"items": await with_ratings([_to_response(row) for row in await with_batch_stock(rows)])}


@router.get("/{product_id}/related", summary="Sản phẩm tương tự cùng danh mục")
async def get_related_products(product_id: str, limit: int = Query(4, ge=1, le=100)):
    target = await database.fetch_one(products, products.c.id == product_id, *public_products())
    rows = await database.fetch_all(products, products.c.id != product_id, *public_products(), order_by=(products.c.id,))
    if target:
        rows.sort(key=lambda row: row["category"] != target["category"])
    return {"items": await with_ratings([_to_response(row) for row in await with_batch_stock(rows[:limit])])}


@router.get("/{product_id}/image")
async def public_product_image(product_id: str):
    product = await database.fetch_one(products, products.c.id == product_id, *public_products())
    if not product or not product["ai_result_id"]:
        raise HTTPException(404, "Không tìm thấy ảnh sản phẩm")
    prediction = await database.fetch_one(ai_predictions, ai_predictions.c.id == product["ai_result_id"])
    if not prediction:
        raise HTTPException(404, "Không tìm thấy ảnh sản phẩm")
    return Response(prediction["image"], media_type=prediction["mime_type"],
                    headers={"X-Content-Type-Options": "nosniff"})


@router.get("/{product_id}", summary="Chi tiết sản phẩm")
async def get_product(product_id: str):
    product = await database.fetch_one(products, products.c.id == product_id, *public_products())
    if product is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")
    return (await with_ratings([_to_response((await with_batch_stock([product]))[0])]))[0]


@router.get("/management/catalog")
async def manage_catalog(
    actor: Principal = Depends(require("product.manage", "product.moderate")),
    seller_id: str | None = None,
):
    scope = list(management_scope(actor))
    if seller_id:
        scope.append(products.c.seller_id == seller_id)
    query = select(
        products, ai_predictions.c.id.label("linked_prediction_id"),
        ai_predictions.c.needs_review.label("prediction_needs_review"),
    ).outerjoin(ai_predictions, ai_predictions.c.id == products.c.ai_result_id).where(
        *scope, products.c.status != "deleted",
    ).order_by(products.c.created_at.desc())
    items = []
    rows = [dict(row) for row in (await database.execute(query)).mappings()]
    for row in await with_batch_stock(rows):
        product = dict(row)
        prediction_id = product.pop("linked_prediction_id")
        needs_review = product.pop("prediction_needs_review")
        if not product["ai_result_id"]:
            review_status = "not_linked"
        elif not prediction_id:
            review_status = "missing"
        else:
            review_status = "pending" if needs_review else "ready"
        items.append({**_to_response(product), "ai_review_status": review_status})
    return {"items": items, "total": len(items)}


@router.post("", status_code=201, include_in_schema=False)
@router.post("/", status_code=201, summary="Tạo sản phẩm mới (Người bán)")
@database.transactional
async def create_product(data: ProductInput, actor: Principal = Depends(require("product.manage"))):
    seller = await database.fetch_one(seller_profiles, seller_profiles.c.user_id == actor.id,
                                      seller_profiles.c.status == "approved")
    if not seller:
        raise HTTPException(403, "Cần hồ sơ nhà vườn đã được duyệt")
    product = {
        **data.model_dump(exclude={"ai_result_id"}), "id": f"prod_{generate_id()}", "seller_id": actor.id,
        "farm_name": seller["farm_name"], "status": "pending", "rating": 0, "sold_count": 0,
        "created_at": datetime.now(timezone.utc),
    }
    await database.insert(products, product)
    if data.ai_result_id:
        product.update(await attach_prediction(data.ai_result_id, product["id"], actor,
                                               product_name=data.name, category=data.category))
    await audit(actor, "product.create", "product", product["id"])
    return _to_response(product)


@router.put("/{product_id}", summary="Cập nhật sản phẩm")
@database.transactional
async def update_product(product_id: str, data: ProductEdit,
                         actor: Principal = Depends(require("product.manage"))):
    values = data.model_dump(exclude={"ai_result_id"}, exclude_unset=True, exclude_none=True)
    scoped = (products.c.id == product_id, products.c.seller_id == actor.id, products.c.status != "deleted")
    existing = await database.fetch_one(products, *scoped)
    if not existing:
        raise HTTPException(404, "Không tìm thấy sản phẩm")
    if product_id in await published_stock([product_id]):
        if "stock_quantity" in values or values.get("unit", "kg").strip().lower() != "kg":
            raise HTTPException(409, "Sản phẩm tính tồn kho theo lô và bán theo kg")
    if "image_url" in values and values["image_url"] != existing["image_url"] and not data.ai_result_id:
        values.update(dict.fromkeys(("ai_result_id", "ai_quality", "ai_confidence", "ai_details",
                                     "ai_color", "ai_shape", "ai_surface", "freshness_score")))
    if data.ai_result_id:
        values.update(await attach_prediction(data.ai_result_id, product_id, actor,
                                              product_name=values.get("name", existing["name"]),
                                              category=values.get("category", existing["category"])))
    if values:
        # A new eligible AI result can approve the edited listing; other edits need review.
        if values.keys() - {"price", "stock_quantity"}:
            values.setdefault("status", "pending")
        await database.update(products, values, *scoped)
        await audit(actor, "product.update", "product", product_id)
    product = await database.fetch_one(products, *scoped)
    return _to_response((await with_batch_stock([product]))[0])


@router.patch("/{product_id}/visibility")
@database.transactional
async def product_visibility(product_id: str, hidden: bool,
                             actor: Principal = Depends(require("product.manage"))):
    scoped = (products.c.id == product_id, products.c.seller_id == actor.id, products.c.status != "deleted")
    row = await database.fetch_one(products, *scoped)
    if not row:
        raise HTTPException(404, "Không tìm thấy sản phẩm")
    if row["status"] == "rejected":
        raise HTTPException(409, "Sản phẩm cần sửa và gửi kiểm duyệt lại")
    status = "hidden" if hidden else "pending"
    if not hidden and row["ai_result_id"]:
        prediction = await database.fetch_one(ai_predictions, ai_predictions.c.id == row["ai_result_id"])
        if (prediction and prediction_auto_approved(prediction)
                and prediction_matches_product(prediction["result"], row["name"], row["category"])):
            status = "published"
    await database.update(products, {"status": status}, *scoped)
    await audit(actor, f"product.{status}", "product", product_id)
    return {"status": status}


@router.patch("/{product_id}/moderation")
@database.transactional
async def moderate_product(product_id: str, decision: ProductModeration,
                           actor: Principal = Depends(require("product.moderate"))):
    scoped = (products.c.id == product_id, products.c.status != "deleted")
    product = await database.fetch_one(products, *scoped)
    if not product:
        raise HTTPException(404, "Không tìm thấy sản phẩm")
    if decision.status == "published" and product["ai_result_id"]:
        await require_reviewed_prediction(product["ai_result_id"])
    await database.update(products, {"status": decision.status}, *scoped)
    await audit(actor, f"product.{decision.status}", "product", product_id)
    return {"status": decision.status}


@router.delete("/{product_id}", summary="Xóa sản phẩm")
@database.transactional
async def delete_product(product_id: str, actor: Principal = Depends(require("product.manage", "product.moderate"))):
    if not await database.update(products, {"status": "deleted"}, products.c.id == product_id,
                                 products.c.status != "deleted", *management_scope(actor)):
        raise HTTPException(404, "Không tìm thấy sản phẩm")
    await audit(actor, "product.delete", "product", product_id)
    return {"message": "Đã xóa sản phẩm thành công"}
