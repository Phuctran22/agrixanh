import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  FileWarning,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Truck,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ordersAPI, paymentsAPI } from '../../services/api';
import { ShipmentForm } from '../../components/ShipmentForm';
import OrderRequests from '../../components/OrderRequests';

const transitions = {
  pending: [
    ['confirmed', 'Xác nhận'],
    ['cancelled', 'Hủy đơn'],
  ],
  confirmed: [
    ['picking', 'Chuẩn bị hàng'],
    ['shipping', 'Giao hàng'],
    ['cancelled', 'Hủy đơn'],
  ],
  picking: [
    ['shipping', 'Giao hàng'],
    ['cancelled', 'Hủy đơn'],
  ],
  shipping: [['delivered', 'Đã giao']],
};

const ORDER_STATUS_STYLE = {
  pending: 'bg-amber-50 text-[#92400E] border-amber-300',
  confirmed: 'bg-sky-50 text-sky-800 border-sky-200',
  picking: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  shipping: 'bg-purple-50 text-purple-800 border-purple-200',
  delivered: 'bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]',
  returned: 'bg-stone-100 text-stone-700 border-stone-300',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
};

const PAYMENT_STATUS_BADGE = {
  paid: { label: 'Đã thanh toán', style: 'bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]' },
  pending: { label: 'Chờ thanh toán', style: 'bg-amber-50 text-[#92400E] border-amber-200' },
  refunded: { label: 'Đã hoàn tiền', style: 'bg-slate-100 text-slate-700 border-slate-300' },
};

const PAYMENT_METHOD_LABEL = {
  cod: 'Thu hộ COD',
  bank_transfer: 'Chuyển khoản ngân hàng',
  vnpay: 'VNPay',
  momo: 'Ví MoMo',
};

export default function AdminOrders() {
  const [orders, setOrders] = useState(null);
  const [payments, setPayments] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const [ordersResult, paymentsResult] = await Promise.all([
        ordersAPI.getAll({ per_page: 100 }),
        paymentsAPI.getAll(),
      ]);
      setOrders(ordersResult.data.items || []);
      setPayments(paymentsResult.data.items || []);
    } catch {
      setError('Không tải được danh sách đơn hàng.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function execute(orderId, operation, successMessage) {
    setBusyOrderId(orderId);
    try {
      await operation();
      if (successMessage) toast.success(successMessage);
      await refresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể cập nhật đơn hàng');
    } finally {
      setBusyOrderId('');
    }
  }

  const stats = useMemo(() => {
    const list = orders || [];
    const total = list.length;
    const pendingPay = list.filter((o) => {
      const orderPay = payments.find((p) => p.order_id === o.id);
      const st = orderPay?.status || o.payment_status || 'pending';
      return st === 'pending' && !['cancelled', 'returned'].includes(o.order_status);
    }).length;
    const inTransit = list.filter((o) =>
      ['confirmed', 'picking', 'shipping'].includes(o.order_status)
    ).length;
    const completed = list.filter((o) => o.order_status === 'delivered').length;
    return { total, pendingPay, inTransit, completed };
  }, [orders, payments]);

  const filterPills = [
    { id: 'all', label: 'Tất cả đơn', count: stats.total },
    {
      id: 'pending',
      label: 'Chờ xác nhận',
      count: (orders || []).filter((o) => o.order_status === 'pending').length,
    },
    { id: 'in_transit', label: 'Đang vận chuyển', count: stats.inTransit },
    { id: 'delivered', label: 'Đã hoàn tất', count: stats.completed },
    {
      id: 'cancelled',
      label: 'Đã hủy / Đổi trả',
      count: (orders || []).filter((o) => ['cancelled', 'returned'].includes(o.order_status))
        .length,
    },
  ];

  const filteredOrders = useMemo(() => {
    if (!orders) return [];
    const needle = search.trim().toLowerCase();
    return orders.filter((item) => {
      const matchQuery = `${item.id} ${item.customer_name || ''}`.toLowerCase().includes(needle);
      if (!matchQuery) return false;
      if (statusFilter === 'pending') return item.order_status === 'pending';
      if (statusFilter === 'in_transit')
        return ['confirmed', 'picking', 'shipping'].includes(item.order_status);
      if (statusFilter === 'delivered') return item.order_status === 'delivered';
      if (statusFilter === 'cancelled')
        return ['cancelled', 'returned'].includes(item.order_status);
      return true;
    });
  }, [orders, search, statusFilter]);

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 pb-12 text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Cổng Quản trị viên / Đơn hàng &amp; dòng tiền
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Quản lý đơn hàng toàn sàn
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Giám sát trạng thái xử lý đơn, xác nhận thanh toán trực tuyến, ghi nhận hoàn tiền và giải quyết yêu cầu hủy hoặc đổi trả.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold tabular-nums text-[#15803D] shadow-xs">
            {filteredOrders.length} đơn hiển thị
          </span>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] shadow-xs transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#15803D] ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {/* Quick Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Tổng đơn toàn sàn</span>
            <ShoppingBag className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {stats.total}
          </strong>
          <span className="text-[11px] text-[#475569]">Đơn đặt nông sản được ghi nhận</span>
        </div>

        <div className="rounded-2xl border border-amber-300 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Chờ thanh toán</span>
            <Clock className="h-4 w-4 text-[#A16207]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#A16207]">
            {stats.pendingPay}
          </strong>
          <span className="text-[11px] text-[#475569]">Cần đối chiếu chuyển khoản hoặc thu COD</span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Đang vận chuyển</span>
            <Truck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {stats.inTransit}
          </strong>
          <span className="text-[11px] text-[#475569]">Đang chuẩn bị hàng hoặc trên tuyến giao</span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Đã hoàn tất</span>
            <CheckCircle2 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#15803D]">
            {stats.completed}
          </strong>
          <span className="text-[11px] text-[#475569]">Giao thành công tới người mua</span>
        </div>
      </div>

      {/* Filter Pills & Search Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs lg:flex-row lg:items-center">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Bộ lọc trạng thái đơn hàng"
        >
          {filterPills.map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(pill.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                  active
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'bg-[#F0FDF4] text-[#475569] hover:bg-[#DCFCE7] hover:text-[#14532D]'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-[#14532D]'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        <label className="relative w-full lg:max-w-sm">
          <span className="sr-only">Tìm đơn hàng</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
            aria-hidden="true"
          />
          <input
            type="search"
            placeholder="Tìm mã đơn hàng hoặc tên khách hàng…"
            aria-label="Tìm đơn hàng"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white pl-9 pr-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          />
        </label>
      </div>

      {/* Alerts & Loading */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!orders && !error && (
        <div
          className="rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]"
          role="status"
        >
          Đang tải danh sách đơn hàng…
        </div>
      )}

      {orders?.length === 0 && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]">
          Chưa có đơn hàng nào được ghi nhận trên hệ thống.
        </div>
      )}

      {orders && orders.length > 0 && filteredOrders.length === 0 && (
        <div className="space-y-2 rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]">
          <p className="font-semibold text-[#14532D]">Không tìm thấy đơn hàng khớp bộ lọc.</p>
          <button
            type="button"
            className="cursor-pointer rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2 text-xs font-semibold text-[#15803D] transition-colors hover:bg-[#DCFCE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            onClick={() => {
              setStatusFilter('all');
              setSearch('');
            }}
          >
            Xem tất cả đơn hàng
          </button>
        </div>
      )}

      {/* Orders List */}
      <div className="grid gap-4">
        {filteredOrders.map((item) => {
          const orderPayments = payments.filter((p) => p.order_id === item.id);
          const primaryPayment = orderPayments[0];
          const paymentMethod = primaryPayment?.method || item.payment_method || 'cod';
          const paymentStatus = primaryPayment?.status || item.payment_status || 'pending';
          const payBadge = PAYMENT_STATUS_BADGE[paymentStatus] || PAYMENT_STATUS_BADGE.pending;
          const orderStyle = ORDER_STATUS_STYLE[item.order_status] || ORDER_STATUS_STYLE.pending;
          const isBusy = busyOrderId === item.id;

          return (
            <article
              key={item.id}
              className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs transition-colors duration-150"
            >
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DCFCE7] pb-3.5">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="font-mono text-base font-bold text-[#14532D]">
                      #{item.id}
                    </strong>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${orderStyle}`}
                    >
                      {item.status_label || item.order_status}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${payBadge.style}`}
                    >
                      <CreditCard className="h-3 w-3" aria-hidden="true" />
                      <span>{payBadge.label}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#14532D]">
                      <User className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>{item.customer_name}</span>
                    </span>
                    <span className="rounded-lg border border-[#DCFCE7] bg-[#F0FDF4] px-2 py-0.5 font-medium text-[#14532D]">
                      {PAYMENT_METHOD_LABEL[paymentMethod] || paymentMethod}
                    </span>
                    {item.items?.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#475569]">
                        <Package className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                        <span>{item.items.length} mặt hàng</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <span className="block text-[11px] font-semibold text-[#475569]">
                    Tổng thanh toán
                  </span>
                  <strong className="font-['Lora',Georgia,serif] text-xl font-bold tabular-nums text-[#15803D]">
                    {Number(item.total_amount || 0).toLocaleString('vi-VN')} ₫
                  </strong>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center gap-2">
                {(transitions[item.order_status] || [])
                  .filter(
                    ([status]) =>
                      !item.checkout_id || ['picking', 'cancelled'].includes(status)
                  )
                  .map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        execute(
                          item.id,
                          () => ordersAPI.updateStatus(item.id, value),
                          `Đã chuyển trạng thái đơn #${item.id}`
                        )
                      }
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                        value === 'cancelled'
                          ? 'border-red-200 bg-white text-red-700 hover:bg-red-50 focus-visible:ring-red-600'
                          : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4] focus-visible:ring-[#15803D]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}

                {payments
                  .filter(
                    (payment) =>
                      payment.order_id === item.id &&
                      payment.status === 'pending' &&
                      !(item.checkout_id && payment.method === 'cod') &&
                      !['cancelled', 'returned'].includes(item.order_status)
                  )
                  .map((payment) => (
                    <button
                      key={payment.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        if (
                          window.confirm(
                            'Xác nhận đã đối chiếu và nhận được khoản thanh toán?'
                          )
                        ) {
                          execute(
                            item.id,
                            () => paymentsAPI.confirm(payment.id),
                            'Đã xác nhận thanh toán'
                          );
                        }
                      }}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#15803D] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Xác nhận đã nhận tiền</span>
                    </button>
                  ))}

                {payments
                  .filter(
                    (payment) =>
                      payment.order_id === item.id &&
                      payment.status === 'paid' &&
                      ['cancelled', 'returned'].includes(item.order_status)
                  )
                  .map((payment) => (
                    <button
                      key={payment.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        const reference = window.prompt(
                          'Nhập mã giao dịch sau khi đã hoàn tiền cho khách'
                        );
                        if (reference?.trim()) {
                          execute(
                            item.id,
                            () => paymentsAPI.refund(payment.id, reference),
                            'Đã ghi nhận hoàn tiền'
                          );
                        }
                      }}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-[#92400E] transition-colors duration-150 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A16207] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ghi nhận hoàn tiền</span>
                    </button>
                  ))}

                <button
                  type="button"
                  aria-expanded={expanded === item.id}
                  onClick={() => setExpanded(expanded === item.id ? null : item.id)}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                    expanded === item.id
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4]'
                  }`}
                >
                  <FileWarning className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Yêu cầu hủy và đổi trả</span>
                </button>

                <ShipmentForm order={item} onCreated={refresh} />
              </div>

              {/* Expanded Requests */}
              {expanded === item.id && (
                <div className="space-y-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-4">
                  <strong className="block text-xs font-bold text-[#14532D]">
                    Hồ sơ yêu cầu hủy &amp; đổi trả của đơn #{item.id}
                  </strong>
                  <OrderRequests orderId={item.id} onDecision={refresh} />
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
