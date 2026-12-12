"""SQL Server sales and catalog statistics for the platform and individual shops."""
from collections import Counter
import csv
from datetime import date, datetime, timedelta, timezone
import io
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import select

from app.core import database
from app.core.access import Principal, require
from app.core.tables import (
    ai_disputes,
    ai_predictions,
    inventory_movements,
    orders,
    products,
    reports,
    reviews,
    seller_profiles,
    users,
    withdrawals,
)

router = APIRouter(prefix="/statistics", tags=["Statistics"])
VN_TIME = timezone(timedelta(hours=7))

PERIOD_LABELS: dict[str, str] = {
    "week": "7 ngày gần nhất",
    "month": "6 tháng gần nhất",
    "year": "Năm hiện tại",
    "all": "Toàn thời gian",
}

ORDER_STATUS_LABELS: dict[str, str] = {
    "pending": "Chờ xác nhận",
    "confirmed": "Đã xác nhận",
    "picking": "Đang chuẩn bị",
    "shipping": "Đang giao hàng",
    "delivered": "Đã giao hàng",
    "cancelled": "Đã hủy",
    "returned": "Đã hoàn trả",
}

PAYMENT_STATUS_LABELS: dict[str, str] = {
    "pending": "Chờ thanh toán",
    "paid": "Đã thanh toán",
    "failed": "Thất bại",
    "refunded": "Đã hoàn tiền",
}

PAYMENT_METHOD_LABELS: dict[str, str] = {
    "cod": "COD (Thanh toán khi nhận hàng)",
    "vnpay": "VNPay",
    "momo": "MoMo",
    "bank_transfer": "Chuyển khoản",
}


def _to_vn_datetime(value: datetime | None) -> datetime:
    if value is None:
        return datetime.now(VN_TIME)
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc).astimezone(VN_TIME)
    return value.astimezone(VN_TIME)


def _parse_iso_date(raw: str | None, field_name: str) -> date | None:
    if raw is None or not raw.strip():
        return None
    try:
        return date.fromisoformat(raw.strip())
    except ValueError as exc:
        raise HTTPException(422, f"Tham số {field_name} phải có định dạng YYYY-MM-DD") from exc


async def get_admin_pending_counts() -> dict[str, int]:
    return {
        "seller_applications": await database.count(
            seller_profiles, seller_profiles.c.status == "pending",
        ),
        "reports": await database.count(
            reports, reports.c.status.in_(("pending", "open")),
        ),
        "withdrawals": await database.count(
            withdrawals, withdrawals.c.status == "pending",
        ),
        "inventory_reviews": await database.count(
            inventory_movements, inventory_movements.c.status == "pending_review",
        ),
        "ai_disputes": await database.count(
            ai_disputes, ai_disputes.c.resolved_at.is_(None),
        ),
    }


async def build_revenue_report_data(
    *,
    period: Literal["week", "month", "year", "all"] = "all",
    date_from: str | None = None,
    date_to: str | None = None,
    seller_id: str | None = None,
) -> dict:
    parsed_from = _parse_iso_date(date_from, "date_from")
    parsed_to = _parse_iso_date(date_to, "date_to")
    if parsed_from and parsed_to and parsed_from > parsed_to:
        raise HTTPException(422, "date_from không được lớn hơn date_to")

    today = datetime.now(VN_TIME).date()
    if parsed_from is None and parsed_to is None:
        if period == "week":
            parsed_from = today - timedelta(days=6)
        elif period == "month":
            m_idx = today.year * 12 + (today.month - 1) - 5
            parsed_from = date(m_idx // 12, m_idx % 12 + 1, 1)
        elif period == "year":
            parsed_from = date(today.year, 1, 1)

    order_filters = () if not seller_id else (orders.c.seller_id == seller_id,)
    projection = select(
        orders.c.id,
        orders.c.created_at,
        orders.c.customer_name,
        orders.c.seller_id,
        orders.c["items"],
        orders.c.total_amount,
        orders.c.shipping_fee,
        orders.c.platform_fee,
        orders.c.payment_method,
        orders.c.payment_status,
        orders.c.order_status,
    ).where(*order_filters).order_by(orders.c.created_at.desc())
    all_orders = [dict(row) for row in (await database.execute(projection)).mappings()]

    filtered_orders: list[dict] = []
    for row in all_orders:
        order_date = _to_vn_datetime(row.get("created_at")).date()
        if parsed_from is not None and order_date < parsed_from:
            continue
        if parsed_to is not None and order_date > parsed_to:
            continue
        filtered_orders.append(row)

    profile_rows = await database.fetch_all(seller_profiles)
    profiles_by_id = {row["user_id"]: row for row in profile_rows}

    total_orders = len(filtered_orders)
    completed_orders = 0
    cancelled_orders = 0
    total_gmv = 0.0
    total_shipping_fee = 0.0
    total_platform_fee = 0.0
    total_net_revenue = 0.0

    seller_agg: dict[str, dict] = {}
    for row in filtered_orders:
        sid = row.get("seller_id") or "unknown"
        prof = profiles_by_id.get(sid) or {}
        bucket = seller_agg.setdefault(sid, {
            "seller_id": sid,
            "farm_name": prof.get("farm_name") or "Nhà vườn AgriXanh",
            "region": prof.get("region") or "",
            "order_count": 0,
            "completed_orders": 0,
            "gmv": 0.0,
            "platform_fee": 0.0,
            "net_revenue": 0.0,
        })
        bucket["order_count"] += 1

        status = row.get("order_status")
        if status == "delivered":
            completed_orders += 1
            bucket["completed_orders"] += 1
        elif status == "cancelled":
            cancelled_orders += 1

        if status == "delivered" and row.get("payment_status") == "paid":
            amount = float(row.get("total_amount") or 0.0)
            ship_fee = float(row.get("shipping_fee") or 0.0)
            plat_fee = float(row.get("platform_fee") or 0.0)
            net_rev = amount - ship_fee - plat_fee

            total_gmv += amount
            total_shipping_fee += ship_fee
            total_platform_fee += plat_fee
            total_net_revenue += net_rev

            bucket["gmv"] += amount
            bucket["platform_fee"] += plat_fee
            bucket["net_revenue"] += net_rev

    seller_breakdown = sorted(
        [
            {
                **entry,
                "gmv": round(entry["gmv"], 2),
                "platform_fee": round(entry["platform_fee"], 2),
                "net_revenue": round(entry["net_revenue"], 2),
            }
            for entry in seller_agg.values()
        ],
        key=lambda item: (item["gmv"], item["order_count"]),
        reverse=True,
    )

    if date_from or date_to:
        period_label = f"Từ {date_from or '...'} đến {date_to or today.isoformat()}"
    else:
        period_label = PERIOD_LABELS.get(period, "Toàn thời gian")

    return {
        "period": period,
        "period_label": period_label,
        "exported_date": today.isoformat(),
        "total_orders": total_orders,
        "completed_orders": completed_orders,
        "cancelled_orders": cancelled_orders,
        "total_gmv": round(total_gmv, 2),
        "total_shipping_fee": round(total_shipping_fee, 2),
        "total_platform_fee": round(total_platform_fee, 2),
        "total_net_revenue": round(total_net_revenue, 2),
        "seller_revenue_breakdown": seller_breakdown,
        "orders": filtered_orders,
        "profiles_by_id": profiles_by_id,
    }


def revenue_chart(rows: list[dict], period: str = "week"):
    today = datetime.now().date()
    if period == "week":
        buckets = [(today - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
        labels = [day[8:10] + "/" + day[5:7] for day in buckets]

        def bucket(date_val):
            return date_val.date().isoformat()
    elif period == "month":
        months = [today.year * 12 + today.month - 1 - i for i in range(5, -1, -1)]
        buckets = [f"{value // 12}-{value % 12 + 1:02}" for value in months]
        labels = buckets

        def bucket(date_val):
            return date_val.strftime("%Y-%m")
    else:
        buckets = [str(year) for year in range(today.year - 3, today.year + 1)]
        labels = buckets

        def bucket(date_val):
            return str(date_val.year)

    counts = Counter()
    revenues = Counter()
    for order in rows:
        key = bucket(order["created_at"])
        counts[key] += 1
        if order["order_status"] == "delivered" and order["payment_status"] == "paid":
            revenues[key] += order["total_amount"]
    return {"labels": labels, "orders": [counts[key] for key in buckets],
            "revenue": [round(revenues[key], 2) for key in buckets]}


async def report(seller_id: str | None = None):
    order_filters = () if seller_id is None else (orders.c.seller_id == seller_id,)
    product_filters = () if seller_id is None else (products.c.seller_id == seller_id,)
    projection = select(*(orders.c[key] for key in ("order_status", "created_at", "total_amount", "payment_status", "items")))
    sales = [dict(row) for row in (await database.execute(projection.where(*order_filters))).mappings()]
    catalog_query = select(products.c.id, products.c.category, products.c.ai_quality, products.c.origin,
                           products.c.stock_quantity).where(*product_filters, products.c.status == "published")
    catalog = (await database.execute(catalog_query)).mappings().all()
    completed = [row for row in sales if row["order_status"] == "delivered"]
    paid = [row for row in completed if row["payment_status"] == "paid"]
    top_products = {}
    for row in paid:
        for item in row["items"]:
            summary = top_products.setdefault(item["product_id"], {
                "name": item["product_name"], "sold": 0, "revenue": 0, "grade": item.get("grade_at_purchase"),
            })
            summary["sold"] += item["quantity"]
            summary["revenue"] += item["quantity"] * item["unit_price"]
    quality = Counter(row["ai_quality"] or "Chưa phân loại" for row in catalog)
    predictions_filter = () if seller_id is None else (ai_predictions.c.created_by == seller_id,)
    result = {
        "total_revenue": round(sum(row["total_amount"] for row in paid), 2),
        "total_orders": len(sales),
        "completed_orders": len(completed),
        "cancelled_orders": sum(row["order_status"] == "cancelled" for row in sales),
        "active_products": len(catalog),
        "low_stock_count": sum(row["stock_quantity"] <= 10 for row in catalog),
        "quality_distribution": dict(quality),
        "order_status_distribution": dict(Counter(row["order_status"] for row in sales)),
        "products_by_region": dict(Counter(row["origin"] or "Chưa khai báo" for row in catalog)),
        "revenue_chart": revenue_chart(sales),
        "top_selling": sorted(top_products.values(), key=lambda row: row["sold"], reverse=True)[:5],
        "ai_predictions": await database.count(ai_predictions, *predictions_filter),
        "review_count": await database.count(reviews, reviews.c.is_visible == 1,
                                              reviews.c.product_id.in_([row["id"] for row in catalog])),
    }
    return result


@router.get("/pending-counts")
async def get_pending_counts(actor: Principal = Depends(require("statistics.platform"))):
    return await get_admin_pending_counts()


@router.get("/dashboard")
async def get_dashboard(actor: Principal = Depends(require("statistics.platform"))):
    base = await report()
    revenue_data = await build_revenue_report_data(period="all")
    return {
        **base,
        "total_users": await database.count(users),
        "total_sellers": await database.count(seller_profiles, seller_profiles.c.status == "approved"),
        "total_platform_fee": revenue_data["total_platform_fee"],
        "seller_revenue_breakdown": revenue_data["seller_revenue_breakdown"],
        "pending_counts": await get_admin_pending_counts(),
    }


@router.get("/export-revenue")
async def export_revenue_csv(
    period: Literal["week", "month", "year", "all"] = "all",
    date_from: str | None = None,
    date_to: str | None = None,
    seller_id: str | None = None,
    actor: Principal = Depends(require("statistics.platform")),
):
    data = await build_revenue_report_data(
        period=period,
        date_from=date_from,
        date_to=date_to,
        seller_id=seller_id,
    )
    today = data["exported_date"]
    profiles_by_id = data["profiles_by_id"]

    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf, lineterminator="\r\n")

    # Phần 1: BẢNG TỔNG HỢP DOANH THU SÀN AGRIXANH
    writer.writerow(["BẢNG TỔNG HỢP DOANH THU SÀN AGRIXANH"])
    writer.writerow(["Chỉ tiêu", "Giá trị"])
    writer.writerow(["Kỳ báo cáo", data["period_label"]])
    writer.writerow(["Ngày xuất", today])
    writer.writerow(["Tổng số đơn", data["total_orders"]])
    writer.writerow(["Đơn hoàn thành", data["completed_orders"]])
    writer.writerow(["Đơn đã hủy", data["cancelled_orders"]])
    writer.writerow(["Tổng GMV hoàn thành", data["total_gmv"]])
    writer.writerow(["Tổng phí vận chuyển", data["total_shipping_fee"]])
    writer.writerow(["Tổng hoa hồng sàn", data["total_platform_fee"]])
    writer.writerow(["Doanh thu thuần nhà vườn", data["total_net_revenue"]])
    writer.writerow([])

    # Phần 2: DOANH THU THEO TỪNG NHÀ VƯỜN
    writer.writerow(["DOANH THU THEO TỪNG NHÀ VƯỜN"])
    writer.writerow([
        "Mã nhà vườn",
        "Tên nhà vườn",
        "Vùng trồng",
        "Tổng đơn",
        "Đơn hoàn thành",
        "Doanh thu GMV",
        "Hoa hồng sàn",
        "Doanh thu ròng nhà vườn",
    ])
    for item in data["seller_revenue_breakdown"]:
        writer.writerow([
            item["seller_id"],
            item["farm_name"],
            item["region"],
            item["order_count"],
            item["completed_orders"],
            item["gmv"],
            item["platform_fee"],
            item["net_revenue"],
        ])
    writer.writerow([])

    # Phần 3: SỔ CHI TIẾT ĐƠN HÀNG & ĐỐI SOÁT
    writer.writerow(["SỔ CHI TIẾT ĐƠN HÀNG & ĐỐI SOÁT"])
    writer.writerow([
        "Mã đơn",
        "Ngày tạo",
        "Khách hàng",
        "Nhà vườn",
        "Chi tiết nông sản",
        "Tổng tiền",
        "Phí vận chuyển",
        "Hoa hồng sàn",
        "Phương thức thanh toán",
        "Trạng thái thanh toán",
        "Trạng thái đơn hàng",
    ])
    for row in data["orders"]:
        sid = row.get("seller_id") or ""
        farm_name = (profiles_by_id.get(sid) or {}).get("farm_name") or "Nhà vườn AgriXanh"
        created_str = _to_vn_datetime(row.get("created_at")).strftime("%Y-%m-%d %H:%M")
        items_desc = "; ".join(
            f"{it.get('product_name', 'Nông sản')} x{it.get('quantity', 0)}"
            for it in (row.get("items") or [])
        )
        pay_method = PAYMENT_METHOD_LABELS.get(row.get("payment_method") or "", row.get("payment_method") or "")
        pay_status = PAYMENT_STATUS_LABELS.get(row.get("payment_status") or "", row.get("payment_status") or "")
        ord_status = ORDER_STATUS_LABELS.get(row.get("order_status") or "", row.get("order_status") or "")
        writer.writerow([
            row["id"],
            created_str,
            row.get("customer_name") or "",
            farm_name,
            items_desc,
            round(float(row.get("total_amount") or 0.0), 2),
            round(float(row.get("shipping_fee") or 0.0), 2),
            round(float(row.get("platform_fee") or 0.0), 2),
            pay_method,
            pay_status,
            ord_status,
        ])

    csv_bytes = buf.getvalue().encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="AgriXanh_BaoCaoDoanhThu_{period}_{today}.csv"',
        },
    )


@router.get("/revenue")
async def get_revenue(period: Literal["week", "month", "year"] = "week",
                      actor: Principal = Depends(require("statistics.platform"))):
    query = select(orders.c.order_status, orders.c.created_at, orders.c.total_amount, orders.c.payment_status)
    rows = (await database.execute(query)).mappings().all()
    return {"period": period, "data": revenue_chart(rows, period)}


@router.get("/seller/{seller_id}")
async def get_seller_statistics(seller_id: str, actor: Principal = Depends(require("statistics.seller"))):
    if seller_id != actor.id:
        raise HTTPException(404, "Không tìm thấy gian hàng")
    return {"seller_id": seller_id, **await report(seller_id)}
