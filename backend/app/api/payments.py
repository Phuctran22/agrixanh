"""
AgriXanh - API Payments: Thanh toán
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.models.schemas import PaymentMethod
from app.core import database
from app.core.tables import orders, payments
from app.core.access import Principal, audit, require
from app.api.orders import ORDER_READ, get_order, order_scope
from sqlalchemy import select
from app.utils.helpers import generate_id
from datetime import datetime, timezone

router = APIRouter(prefix="/payments", tags=["Payments"])

class PaymentCreate(BaseModel):
    order_id: str
    amount: float
    method: PaymentMethod


@router.get("", include_in_schema=False)
@router.get("/", summary="Danh sách giao dịch")
async def get_payments(actor: Principal = Depends(ORDER_READ)):
    rows = await database.fetch_all(payments, payments.c.order_id.in_(select(orders.c.id).where(*order_scope(actor))), order_by=(payments.c.created_at.desc(),), limit=100)
    return {"items": rows}


@router.get("/{payment_id}", summary="Chi tiết giao dịch")
async def get_payment(payment_id: str, actor: Principal = Depends(ORDER_READ)):
    payment = await database.fetch_one(payments, payments.c.id == payment_id,
                                       payments.c.order_id.in_(select(orders.c.id).where(*order_scope(actor))))
    if payment is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy giao dịch")
    return payment


@router.post("", status_code=201, include_in_schema=False)
@router.post("/", status_code=201, summary="Tạo giao dịch thanh toán")
@database.transactional
async def create_payment(data: PaymentCreate, actor: Principal = Depends(require("order.buy"))):
    order = await get_order(data.order_id, actor)
    if order["customer_id"] != actor.id:
        raise HTTPException(404, "Không tìm thấy đơn hàng")
    if order["payment_status"] != "pending" or order["order_status"] in {"cancelled", "returned"}:
        raise HTTPException(409, "Đơn hàng không còn chờ thanh toán")
    if data.amount != order["total_amount"] or data.method.value != order["payment_method"]:
        raise HTTPException(422, "Số tiền hoặc phương thức thanh toán không khớp đơn")
    existing = await database.fetch_one(payments, payments.c.order_id == order["id"])
    if existing:
        return existing
    new_id = f"pay_{generate_id()}"
    payment = {
        "id": new_id,
        "order_id": data.order_id,
        "amount": data.amount,
        "method": data.method.value,
        "status": "pending",
        "transaction_id": None,
        "created_at": datetime.now(timezone.utc),
        "payment_url": None,
    }
    # Simulate payment gateway URL generation
    if data.method == PaymentMethod.vnpay:
        payment["payment_url"] = f"https://sandbox.vnpayment.vn/pay?amount={int(data.amount)}&order={data.order_id}"
    elif data.method == PaymentMethod.momo:
        payment["payment_url"] = f"https://test-payment.momo.vn/pay?amount={int(data.amount)}&ref={new_id}"
    elif data.method == PaymentMethod.zalopay:
        payment["payment_url"] = f"https://sandbox.zalopay.vn/pay?amount={int(data.amount)}&ref={new_id}"

    await database.insert(payments, payment)
    return payment


@router.patch("/{payment_id}/confirm", summary="Xác nhận thanh toán thành công")
@database.transactional
async def confirm_payment(payment_id: str, transaction_id: str = "MOCK_TXN",
                          actor: Principal = Depends(require("payment.confirm"))):
    payment = await get_payment(payment_id, actor)
    order = await get_order(payment["order_id"], actor)
    if order.get("checkout_id") and order["payment_method"] == "cod":
        raise HTTPException(409, "Vận đơn cập nhật thanh toán COD khi giao thành công")
    if order["order_status"] in {"cancelled", "returned"}:
        raise HTTPException(409, "Đơn hàng đã hủy hoặc trả lại")
    update = {"status": "paid", "transaction_id": transaction_id}
    if not await database.update(payments, update, payments.c.id == payment_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy giao dịch")
    payment = await get_payment(payment_id, actor)
    await database.update(orders, {"payment_status": "paid"}, orders.c.id == payment["order_id"])
    await audit(actor, "payment.confirm", "payment", payment_id)
    return {"message": "Xác nhận thanh toán thành công", **payment}


@router.patch("/{payment_id}/refund")
@database.transactional
async def record_refund(payment_id: str, transaction_id: str,
                        actor: Principal = Depends(require("payment.confirm"))):
    if not transaction_id.strip() or len(transaction_id) > 180:
        raise HTTPException(422, "Cần mã giao dịch xác nhận đã hoàn tiền")
    payment = await get_payment(payment_id, actor)
    order = await get_order(payment["order_id"], actor)
    if order["order_status"] not in {"returned", "cancelled"} or payment["status"] != "paid":
        raise HTTPException(409, "Chỉ ghi nhận hoàn tiền cho giao dịch đã trả của đơn đã hủy hoặc trả lại")
    await database.update(payments, {"status": "refunded", "transaction_id": transaction_id.strip()},
                          payments.c.id == payment_id)
    await database.update(orders, {"payment_status": "refunded"}, orders.c.id == order["id"])
    await audit(actor, "payment.refund", "payment", payment_id)
    return {"status": "refunded"}
