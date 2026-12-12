import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Printer,
  Search,
  Send,
  Snowflake,
  Sprout,
  Star,
  ThumbsUp,
  Truck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { communityAPI, ordersAPI, shippingAPI } from '../../services/api';
import { getUser } from '../../store/authStore';
import { CriteriaChips, Lightbox, PhotoStrip } from '../../components/reviews/ReviewShared';
import { ShipmentForm } from '../../components/ShipmentForm';
import OrderRequests from '../../components/OrderRequests';
import { shippingError } from '../../components/ShippingAddress';

const STATUS_CONFIG = {
  pending: { label: 'Chờ xác nhận', color: 'bg-amber-50 text-[#A16207] border-amber-200' },
  confirmed: { label: 'Chờ chuẩn bị', color: 'bg-sky-50 text-sky-800 border-sky-200' },
  picking: { label: 'Chờ lấy hàng', color: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' },
  shipping: { label: 'Đang giao', color: 'bg-emerald-100/70 text-[#14532D] border-[#86EFAC]' },
  delivered: { label: 'Hoàn thành', color: 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]' },
  returned: { label: 'Trả hàng', color: 'bg-slate-100 text-[#475569] border-slate-300' },
  cancelled: { label: 'Đã hủy', color: 'bg-red-50 text-[#DC2626] border-red-200' },
};

const PACKAGING_LABELS = {
  carton: 'Thùng carton',
  foam: 'Thùng xốp',
  gel_ice: 'Thùng giữ lạnh (đá gel)',
  insulated: 'Thùng cách nhiệt',
};

const CANCEL_PRESETS = [
  'Hết hàng hoặc nông sản không đạt chất lượng thu hoạch',
  'Không thể giao trong khung giờ yêu cầu',
  'Khách hàng đề nghị hủy đơn',
];

const money = (value) => `${Number(value || 0).toLocaleString('vi-VN')} ₫`;

function formatAddress(addr) {
  if (!addr) return 'Chưa có địa chỉ';
  if (typeof addr === 'string') return addr;
  return (
    addr.full_text ||
    [addr.address_line, addr.ward, addr.district, addr.province].filter(Boolean).join(', ')
  );
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function TrackingBarcodeSvg({ code }) {
  const value = code || 'AGX000000';
  const bars = [];
  let x = 2;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charCodeAt(i);
    const pattern = [
      (ch % 3) + 1,
      ((ch >> 2) % 2) + 1,
      ((ch >> 4) % 3) + 1,
      ((ch >> 6) % 2) + 1,
    ];
    for (let j = 0; j < pattern.length; j += 1) {
      const w = pattern[j];
      if (j % 2 === 0) bars.push({ x, w });
      x += w + 1;
    }
  }
  return (
    <svg
      viewBox={`0 0 ${Math.max(x + 2, 120)} 36`}
      className="w-full max-w-[220px] h-9"
      role="img"
      aria-label={`Mã vạch vận đơn ${value}`}
    >
      <rect x="0" y="0" width={Math.max(x + 2, 120)} height="36" fill="#ffffff" />
      {bars.map((bar, idx) => (
        <rect key={idx} x={bar.x} y="2" width={bar.w} height="32" fill="#14532D" />
      ))}
    </svg>
  );
}

function TrackingQrSvg({ code }) {
  const value = code || 'AGX000000';
  const size = 21;
  const seedBase = hashString(value);
  const cells = [];

  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  const finderCell = (r, c) => {
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      let on = false;
      if (isFinder(r, c)) {
        on = finderCell(r, c);
      } else {
        const bit = hashString(`${seedBase}:${r}:${c}`) % 11;
        on = bit < 5;
      }
      if (on) cells.push({ r, c });
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-20 h-20 border border-[#BBF7D0] rounded p-1 bg-white shrink-0"
      role="img"
      aria-label={`Mã QR vận đơn ${value}`}
    >
      <rect x="0" y="0" width={size} height={size} fill="#ffffff" />
      {cells.map((cell, idx) => (
        <rect key={idx} x={cell.c} y={cell.r} width="1" height="1" fill="#14532D" />
      ))}
    </svg>
  );
}

function WaybillPrintModal({ order, user, onClose }) {
  const [trackingState, setTrackingState] = useState({ id: '', data: null, done: false });
  const loadingDetail =
    Boolean(order?.shipment_id) && !(trackingState.id === order?.shipment_id && trackingState.done);
  const trackingDetail = trackingState.id === order?.shipment_id ? trackingState.data : null;

  useEffect(() => {
    document.body.classList.add('printing-waybill');
    return () => {
      document.body.classList.remove('printing-waybill');
    };
  }, []);

  useEffect(() => {
    if (!order?.shipment_id) return undefined;
    let active = true;
    const shipmentId = order.shipment_id;
    shippingAPI
      .tracking(shipmentId)
      .then(({ data }) => {
        if (active) setTrackingState({ id: shipmentId, data, done: true });
      })
      .catch(() => {
        if (active) setTrackingState({ id: shipmentId, data: null, done: true });
      });
    return () => {
      active = false;
    };
  }, [order?.shipment_id]);

  const shp = trackingDetail || order?.shipment || {};
  const trackingCode = shp.tracking_code || order.shipment_id || order.id;
  const sourceHubLabel = trackingDetail?.source_hub?.name || shp.source_hub_id || 'Hub nguồn khu vực';
  const destHubLabel = trackingDetail?.dest_hub?.name || shp.hub_id || 'Hub đích khu vực';
  const codAmount = Number(shp.cod_amount ?? (order.payment_method === 'cod' ? order.total_amount : 0));
  const handover = shp.handover_method || 'pickup';
  const packaging = shp.packaging_type || 'carton';
  const isColdOrFresh = packaging === 'gel_ice' || packaging === 'insulated';
  const origin = trackingDetail?.origin;
  const senderName = origin?.recipient_name || user?.full_name || 'Nhà vườn AgriXanh';
  const senderPhone = origin?.phone || user?.phone || '';
  const senderAddress = origin?.full_text || 'Theo địa chỉ lấy hàng đã cấu hình của nhà vườn';
  const recipientName = order.shipping_address?.recipient_name || order.customer_name;
  const recipientPhone = order.shipping_address?.phone || order.phone;
  const recipientAddress = formatAddress(order.shipping_address);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#14532D]/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="In phiếu giao hàng AgriXanh Logistics"
    >
      <div className="bg-white rounded-2xl border border-[#BBF7D0] shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-[#DCFCE7] bg-[#F0FDF4]">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
            <strong className="font-['Lora',serif] text-sm font-bold text-[#14532D]">
              Phiếu giao hàng AgriXanh Logistics
            </strong>
            {loadingDetail && <span className="text-xs text-[#475569]">Đang đồng bộ tuyến Hub…</span>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer p-1.5 rounded-lg hover:bg-white text-[#475569] hover:text-[#14532D]"
            aria-label="Đóng phiếu giao hàng"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          <div className="print-waybill-sheet border-2 border-[#14532D] rounded-xl bg-white text-[#14532D] overflow-hidden">
            {/* Header row */}
            <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr] border-b-2 border-[#14532D]">
              <div className="p-3.5 bg-[#15803D] text-white flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold tracking-wider uppercase opacity-90">
                    AgriXanh Logistics
                  </span>
                  <h2 className="font-['Lora',serif] text-lg font-bold leading-tight mt-0.5">
                    Phiếu gửi hàng nông sản sạch
                  </h2>
                </div>
                <p className="text-xs mt-2 opacity-95">
                  Mã đơn: <strong className="font-mono">{order.id}</strong>
                </p>
              </div>
              <div className="p-3 flex items-center justify-between gap-3 bg-white">
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-[#475569] block">Mã vận đơn</span>
                  <strong className="text-sm font-extrabold font-mono break-all block mt-0.5 text-[#14532D]">
                    {trackingCode}
                  </strong>
                  <div className="mt-1.5">
                    <TrackingBarcodeSvg code={trackingCode} />
                  </div>
                </div>
                <TrackingQrSvg code={trackingCode} />
              </div>
            </div>

            {/* Route Hub strip */}
            <div className="px-3.5 py-2.5 bg-[#F0FDF4] border-b border-[#14532D] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#14532D]">
                <span className="px-2 py-0.5 rounded bg-white border border-[#BBF7D0]">
                  {sourceHubLabel}
                </span>
                <ArrowRight className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                <span className="px-2 py-0.5 rounded bg-white border border-[#BBF7D0]">
                  {destHubLabel}
                </span>
              </div>
              <span className="font-semibold text-[#15803D]">
                {handover === 'pickup' ? 'Shipper lấy tận nơi' : 'Nhà vườn mang ra Hub'}
              </span>
            </div>

            {/* Sender & Recipient */}
            <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-[#14532D] text-xs">
              <div className="p-3.5 sm:border-r border-b sm:border-b-0 border-[#14532D] space-y-1">
                <span className="text-[11px] font-bold text-[#475569] block">
                  Từ (Người gửi — Nhà vườn)
                </span>
                <p className="font-extrabold text-sm text-[#14532D]">{senderName}</p>
                {senderPhone && <p className="text-[#475569]">SĐT: {senderPhone}</p>}
                <p className="text-[#475569] leading-relaxed">{senderAddress}</p>
              </div>
              <div className="p-3.5 space-y-1">
                <span className="text-[11px] font-bold text-[#475569] block">Đến (Người nhận)</span>
                <p className="font-extrabold text-sm text-[#14532D]">{recipientName}</p>
                <p className="text-[#475569]">SĐT: {recipientPhone}</p>
                <p className="text-[#475569] leading-relaxed">{recipientAddress}</p>
              </div>
            </div>

            {/* Items */}
            <div className="p-3.5 border-b border-[#14532D] text-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-[#14532D]">
                  Nội dung hàng hóa ({(order.items || []).reduce((sum, it) => sum + (it.quantity || 1), 0)} sản phẩm)
                </span>
                <span className="text-[#475569] font-semibold">
                  Bao bì: {PACKAGING_LABELS[packaging] || packaging}
                </span>
              </div>
              <ul className="space-y-1 border-t border-dashed border-[#BBF7D0] pt-2">
                {(order.items || []).map((it, idx) => (
                  <li key={idx} className="flex justify-between gap-3">
                    <span className="font-medium text-[#14532D]">
                      {idx + 1}. {it.product_name}
                    </span>
                    <span className="font-bold shrink-0 tabular-nums">
                      SL: {it.quantity} {it.unit || 'kg'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* COD & Pickup / Fresh note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 text-xs">
              <div className="p-3.5 sm:border-r border-b sm:border-b-0 border-[#14532D]">
                <span className="text-[11px] font-bold text-[#475569] block">
                  Tiền thu hộ người nhận (COD)
                </span>
                <strong className="font-['Lora',serif] text-xl font-bold text-[#15803D] block mt-1 tabular-nums">
                  {codAmount > 0 ? money(codAmount) : '0 ₫ (Đã thanh toán)'}
                </strong>
              </div>
              <div className="p-3.5 space-y-1.5">
                <div>
                  <span className="text-[11px] font-bold text-[#475569] block">Lịch bàn giao</span>
                  <p className="font-bold text-[#14532D]">
                    {handover === 'pickup'
                      ? shp.pickup_slot || 'Shipper đến lấy trong ngày'
                      : 'Nhà vườn tự mang kiện ra Hub nguồn'}
                  </p>
                </div>
                {(isColdOrFresh || order.note) && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-[#A16207]">
                    {isColdOrFresh && (
                      <p className="font-bold flex items-center gap-1">
                        <Snowflake className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Hàng tươi sống / giữ lạnh — Ưu tiên giao nhanh, không đè nén
                      </p>
                    )}
                    {order.note && <p className="mt-0.5 text-[#14532D]">Ghi chú: {order.note}</p>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="no-print flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#DCFCE7] bg-[#F0FDF4]">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer px-4 py-2 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7]"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold"
          >
            <Printer className="w-4 h-4" aria-hidden="true" /> In phiếu giao hàng
          </button>
        </div>
      </div>
    </div>
  );
}

function CancelOrderModal({ order, busy, onConfirm, onClose }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 3) {
      setError('Vui lòng nhập lý do hủy đơn (tối thiểu 3 ký tự).');
      return;
    }
    onConfirm(order.id, reason.trim());
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#14532D]/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-order-title"
    >
      <div className="bg-white rounded-2xl border border-[#BBF7D0] shadow-2xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCFCE7] bg-[#F0FDF4]">
          <h3 id="cancel-order-title" className="font-['Lora',serif] font-bold text-[#14532D] text-sm flex items-center gap-2">
            <XCircle className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
            Hủy đơn hàng #{order.id?.replace('ord_', '').slice(0, 8).toUpperCase()}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại hủy đơn"
            className="cursor-pointer p-1 rounded-lg hover:bg-white text-[#475569]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <p className="text-[#475569] leading-relaxed">
            Thao tác này sẽ hủy đơn hàng, hoàn trả tồn kho và hoàn điểm tích lũy (nếu có) cho khách hàng.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {CANCEL_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setError('');
                  setReason(preset);
                }}
                className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] hover:border-[#15803D] text-[#14532D] text-[11px] font-medium text-left transition-colors"
              >
                {preset}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="cancel-reason-input" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Lý do hủy đơn
            </label>
            <textarea
              id="cancel-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => {
                setError('');
                setReason(e.target.value);
              }}
              maxLength={500}
              placeholder="Nhập lý do cụ thể gửi tới khách hàng…"
              required
              className="w-full p-3 rounded-lg border border-[#BBF7D0] text-xs text-[#14532D] focus:outline-none focus:border-[#15803D]"
            />
          </div>
          {error && (
            <p className="text-[#DC2626] font-semibold" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer px-4 py-2 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
            >
              Quay lại
            </button>
            <button
              type="submit"
              disabled={busy}
              className="cursor-pointer px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white font-semibold text-xs disabled:opacity-50"
            >
              {busy ? 'Đang hủy…' : 'Xác nhận hủy đơn'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function SellerOrders() {
  const user = getUser();
  const [activeView, setActiveView] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [pickupSubFilter, setPickupSubFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [printOrder, setPrintOrder] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [scrollToPrepare, setScrollToPrepare] = useState(false);
  const prepareSectionRef = useRef(null);

  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [replyingId, setReplyingId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  const [reviewFilters, setReviewFilters] = useState({
    rating: '',
    product_id: '',
    with_photo: false,
    unanswered: false,
  });
  const [reviewProducts, setReviewProducts] = useState({});
  const [unansweredTotal, setUnansweredTotal] = useState(0);
  const [reviewLightbox, setReviewLightbox] = useState(null);
  const reviewReq = useRef(0);

  const loadReviews = (filters = reviewFilters) => {
    const id = ++reviewReq.current;
    setLoadingReviews(true);
    const params = {
      rating: filters.rating || undefined,
      product_id: filters.product_id || undefined,
      with_photo: filters.with_photo || undefined,
      unanswered: filters.unanswered || undefined,
    };
    const noFilter = !Object.values(params).some(Boolean);
    return communityAPI
      .sellerReviews(params)
      .then((res) => {
        if (id !== reviewReq.current) return;
        const list = res.data?.items || [];
        setReviews(list);
        setReviewProducts((cur) => {
          const next = { ...cur };
          list.forEach((r) => {
            if (r.product_id) next[r.product_id] = r.product_name || r.product_id;
          });
          return next;
        });
        if (noFilter) setUnansweredTotal(list.filter((r) => !r.reply).length);
      })
      .catch(() => {
        if (id === reviewReq.current) setReviews([]);
      })
      .finally(() => {
        if (id === reviewReq.current) setLoadingReviews(false);
      });
  };

  const changeReviewFilters = (patch) => {
    const next = { ...reviewFilters, ...patch };
    setReviewFilters(next);
    loadReviews(next);
  };

  useEffect(() => {
    let active = true;
    communityAPI
      .sellerReviews()
      .then((res) => {
        if (!active) return;
        const list = res.data?.items || [];
        setReviews(list);
        setUnansweredTotal(list.filter((r) => !r.reply).length);
        setReviewProducts(
          Object.fromEntries(list.filter((r) => r.product_id).map((r) => [r.product_id, r.product_name || r.product_id]))
        );
      })
      .catch(() => {
        if (active) setReviews([]);
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);
  useEffect(() => {
    let active = true;
    ordersAPI
      .getAll({
        seller_id: user?.id || 'user_seller_001',
        per_page: 100,
      })
      .then((res) => {
        if (active) setOrders(res.data.items || []);
      })
      .catch((err) => {
        if (active) {
          setOrders([]);
          toast.error(shippingError(err, 'Không thể tải danh sách đơn hàng'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  const unansweredReviewCount = unansweredTotal;

  const handleSubmitReviewReply = async (event, reviewId) => {
    event.preventDefault();
    const cleaned = replyText.trim();
    if (!cleaned || replyBusy) return;
    setReplyBusy(true);
    try {
      await communityAPI.reply(reviewId, cleaned);
      toast.success('Đã gửi phản hồi đánh giá cho khách hàng');
      setReplyingId(null);
      setReplyText('');
      await loadReviews();
    } catch (err) {
      toast.error(shippingError(err, 'Không thể gửi phản hồi đánh giá'));
    } finally {
      setReplyBusy(false);
    }
  };

  useEffect(() => {
    if (selectedOrder && scrollToPrepare && prepareSectionRef.current) {
      prepareSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setScrollToPrepare(false);
    }
  }, [selectedOrder, scrollToPrepare]);

  const counts = useMemo(() => {
    const c = {
      all: orders.length,
      pending: 0,
      to_pickup: 0,
      confirmed: 0,
      picking: 0,
      shipping: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const o of orders) {
      const st = o.order_status || 'pending';
      if (st === 'pending') c.pending += 1;
      else if (st === 'confirmed') {
        c.to_pickup += 1;
        c.confirmed += 1;
      } else if (st === 'picking') {
        c.to_pickup += 1;
        c.picking += 1;
      } else if (st === 'shipping') c.shipping += 1;
      else if (st === 'delivered') c.delivered += 1;
      else if (st === 'cancelled' || st === 'returned') c.cancelled += 1;
    }
    return c;
  }, [orders]);

  const syncUpdatedOrder = (updated) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    if (selectedOrder?.id === updated.id) setSelectedOrder(updated);
  };

  const handleConfirmOrder = async (orderId) => {
    setBusyOrderId(orderId);
    try {
      const { data: updated } = await ordersAPI.confirm(orderId);
      toast.success('Đã xác nhận đơn hàng. Bạn có thể chuẩn bị hàng ngay.');
      syncUpdatedOrder(updated);
    } catch (err) {
      toast.error(shippingError(err, 'Không thể xác nhận đơn hàng'));
    } finally {
      setBusyOrderId('');
    }
  };

  const handleCancelConfirm = async (orderId, reason) => {
    setBusyOrderId(orderId);
    try {
      const { data: updated } = await ordersAPI.updateStatus(orderId, 'cancelled', reason);
      toast.success('Đã hủy đơn hàng');
      syncUpdatedOrder(updated);
      setCancelTarget(null);
    } catch (err) {
      toast.error(shippingError(err, 'Không thể hủy đơn hàng'));
    } finally {
      setBusyOrderId('');
    }
  };

  const openPrepareModal = (order) => {
    setSelectedOrder(order);
    setScrollToPrepare(true);
  };

  const getInitials = (name = '') =>
    name
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'KH';

  const filtered = orders.filter((o) => {
    const st = o.order_status || 'pending';
    if (statusFilter === 'pending' && st !== 'pending') return false;
    if (statusFilter === 'to_pickup') {
      if (st !== 'confirmed' && st !== 'picking') return false;
      if (pickupSubFilter !== 'all' && st !== pickupSubFilter) return false;
    }
    if (statusFilter === 'shipping' && st !== 'shipping') return false;
    if (statusFilter === 'delivered' && st !== 'delivered') return false;
    if (statusFilter === 'cancelled' && st !== 'cancelled' && st !== 'returned') return false;

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const code = (o.id || '').toLowerCase();
      const cust = (o.customer_name || '').toLowerCase();
      const phone = (o.phone || '').toLowerCase();
      const track = (o.shipment?.tracking_code || '').toLowerCase();
      return code.includes(q) || cust.includes(q) || phone.includes(q) || track.includes(q);
    }
    return true;
  });

  const tabs = [
    { id: 'all', label: 'Tất cả', count: counts.all },
    { id: 'pending', label: 'Chờ xác nhận', count: counts.pending },
    { id: 'to_pickup', label: 'Chờ lấy hàng', count: counts.to_pickup },
    { id: 'shipping', label: 'Đang giao', count: counts.shipping },
    { id: 'delivered', label: 'Hoàn thành', count: counts.delivered },
    { id: 'cancelled', label: 'Đã hủy / Trả hàng', count: counts.cancelled },
  ];

  const renderOrderActions = (o) => {
    const oId = o.id;
    const st = o.order_status || 'pending';
    const needsPayment = o.payment_method !== 'cod' && o.payment_status !== 'paid';
    const isBusy = busyOrderId === oId;

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {st === 'pending' && (
          <>
            <button
              type="button"
              disabled={isBusy || needsPayment}
              onClick={() => handleConfirmOrder(oId)}
              title={needsPayment ? 'Đơn thanh toán online chưa hoàn tất thanh toán' : 'Xác nhận đơn hàng'}
              className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {needsPayment ? 'Chờ xác nhận thanh toán' : isBusy ? 'Đang xác nhận…' : 'Xác nhận đơn'}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setCancelTarget(o)}
              className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-red-200 text-[#DC2626] hover:bg-red-50 text-xs font-semibold transition-colors"
            >
              Hủy đơn
            </button>
          </>
        )}

        {st === 'confirmed' && (
          <>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => openPrepareModal(o)}
              className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#A16207] hover:bg-[#854D0E] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <Package className="w-3.5 h-3.5" aria-hidden="true" />
              Chuẩn bị hàng
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setCancelTarget(o)}
              className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-red-200 text-[#DC2626] hover:bg-red-50 text-xs font-semibold transition-colors"
            >
              Hủy đơn
            </button>
          </>
        )}

        {st === 'picking' && (
          <>
            <button
              type="button"
              onClick={() => setPrintOrder(o)}
              className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In phiếu giao hàng
            </button>
            {o.shipment_id && (
              <Link
                to={`/tracking/${o.shipment_id}`}
                className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-[#15803D] hover:bg-[#F0FDF4] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                Theo dõi vận đơn
              </Link>
            )}
          </>
        )}

        {st === 'shipping' && o.shipment_id && (
          <Link
            to={`/tracking/${o.shipment_id}`}
            className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-[#15803D] hover:bg-[#F0FDF4] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
            Theo dõi vận đơn
          </Link>
        )}

        {o.customer_id && (
          <Link
            to={`/messages?buyer=${encodeURIComponent(o.customer_id)}&order=${encodeURIComponent(o.id)}`}
            className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-[#A16207]/40 bg-[#FEFCE8] text-[#A16207] hover:bg-amber-100 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            Nhắn tin khách hàng
          </Link>
        )}

        <button
          type="button"
          onClick={() => {
            setScrollToPrepare(false);
            setSelectedOrder(o);
          }}
          className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
        >
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          Chi tiết
        </button>
      </div>
    );
  };

  return (
    <section className="max-w-[1400px] mx-auto w-full space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D]">
      {/* Page Heading */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#BBF7D0]">
        <div>
          <h1 className="font-['Lora',serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            Xử lý &amp; Quản lý đơn hàng
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Xác nhận đơn, đóng gói, nhắn tin khách hàng và phản hồi đánh giá từ người mua.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div
            role="tablist"
            aria-label="Chế độ xem kênh đơn hàng nhà vườn"
            className="inline-flex rounded-xl border border-[#BBF7D0] bg-white p-1 shadow-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'orders'}
              onClick={() => setActiveView('orders')}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                activeView === 'orders'
                  ? 'bg-[#15803D] text-white shadow-xs'
                  : 'text-[#14532D] hover:bg-[#F0FDF4]'
              }`}
            >
              <Package className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đơn hàng</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  activeView === 'orders' ? 'bg-white/20 text-white' : 'bg-[#F0FDF4] text-[#15803D]'
                }`}
              >
                {orders.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'reviews'}
              onClick={() => setActiveView('reviews')}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                activeView === 'reviews'
                  ? 'bg-[#15803D] text-white shadow-xs'
                  : 'text-[#14532D] hover:bg-[#F0FDF4]'
              }`}
            >
              <Star className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đánh giá từ khách</span>
              {unansweredReviewCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                    activeView === 'reviews'
                      ? 'bg-[#A16207] text-white'
                      : 'bg-[#A16207] text-white'
                  }`}
                >
                  {unansweredReviewCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {activeView === 'orders' ? (
      <>
      {/* Shopee-style Tabs & Search */}
      <div className="rounded-xl border border-[#BBF7D0] bg-white overflow-hidden">
        <div className="p-4 border-b border-[#DCFCE7] space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Trạng thái đơn hàng">
              {tabs.map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setStatusFilter(tab.id);
                      if (tab.id !== 'to_pickup') setPickupSubFilter('all');
                    }}
                    className={`cursor-pointer px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#15803D] text-white shadow-xs'
                        : 'bg-[#F0FDF4] text-[#14532D] border border-[#BBF7D0] hover:bg-[#DCFCE7]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-white text-[#14532D]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative xl:w-72">
              <Search
                className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Tìm mã đơn, mã vận đơn, tên hoặc SĐT khách"
                placeholder="Tìm mã đơn, vận đơn, tên, SĐT…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#BBF7D0] bg-white text-xs text-[#14532D] placeholder:text-[#475569]/70 focus:outline-none focus:border-[#15803D]"
              />
            </div>
          </div>

          {statusFilter === 'to_pickup' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-semibold text-[#475569]">Lọc nhanh:</span>
              {[
                { id: 'all', label: `Tất cả chờ lấy (${counts.to_pickup})` },
                { id: 'confirmed', label: `Chưa chuẩn bị (${counts.confirmed})` },
                { id: 'picking', label: `Đã chuẩn bị · Chờ Shipper (${counts.picking})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setPickupSubFilter(pill.id)}
                  className={`cursor-pointer px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${
                    pickupSubFilter === pill.id
                      ? 'bg-[#DCFCE7] border-[#15803D] text-[#14532D]'
                      : 'bg-white border-[#BBF7D0] text-[#475569] hover:border-[#15803D]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-8 space-y-3" role="status">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 rounded-lg bg-[#F0FDF4] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-[#475569] space-y-3">
            <p className="font-['Lora',serif] text-base font-semibold text-[#14532D]">
              Không có đơn hàng nào trong mục này.
            </p>
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setPickupSubFilter('all');
                  setSearch('');
                }}
                className="cursor-pointer px-4 py-2 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4]"
              >
                Xem tất cả đơn hàng
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F0FDF4] border-b border-[#BBF7D0] text-xs font-semibold text-[#14532D]">
                    <th className="py-3 px-4">Mã đơn &amp; Vận đơn</th>
                    <th className="py-3 px-4">Khách hàng</th>
                    <th className="py-3 px-4">Nông sản &amp; Thanh toán</th>
                    <th className="py-3 px-4">Tổng thu</th>
                    <th className="py-3 px-4">Trạng thái &amp; Shipper</th>
                    <th className="py-3 px-4">Thao tác nhanh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCFCE7]">
                  {filtered.map((o) => {
                    const oId = o.id;
                    const displayCode = oId ? oId.replace('ord_', '').slice(0, 8).toUpperCase() : '';
                    const itemsCount = (o.items || []).reduce((sum, it) => sum + (it.quantity || 1), 0);
                    const st = o.order_status || 'pending';
                    const cfg = STATUS_CONFIG[st] || STATUS_CONFIG.pending;
                    const shp = o.shipment;
                    const courier = shp?.assigned_courier;

                    return (
                      <tr key={oId} className="hover:bg-[#F0FDF4]/50 transition-colors align-top">
                        <td className="py-3.5 px-4">
                          <strong className="font-mono font-bold text-[#14532D] block">
                            #{displayCode}
                          </strong>
                          <span className="text-xs text-[#475569] block mt-0.5">
                            {o.created_at
                              ? new Date(o.created_at).toLocaleDateString('vi-VN', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: 'numeric',
                                })
                              : '—'}
                          </span>
                          {shp?.tracking_code && (
                            <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[#F0FDF4] border border-[#BBF7D0] font-mono text-[11px] font-bold text-[#15803D]">
                              {shp.tracking_code}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-[#DCFCE7] border border-[#86EFAC] text-[#14532D] font-bold text-xs grid place-items-center shrink-0">
                              {getInitials(o.customer_name)}
                            </div>
                            <div>
                              <p className="font-semibold text-[#14532D] text-xs">
                                {o.customer_name || 'Khách hàng'}
                              </p>
                              <small className="text-[#475569] text-xs">{o.phone || ''}</small>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="text-xs text-[#14532D] font-semibold block">
                            {itemsCount} sản phẩm ({(o.items || []).length} loại)
                          </span>
                          <span className="text-xs text-[#475569] block mt-0.5">
                            {o.payment_method === 'cod'
                              ? 'Thu hộ (COD)'
                              : o.payment_status === 'paid'
                                ? 'Đã thanh toán online'
                                : 'Chờ thanh toán online'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <strong className="font-['Lora',serif] text-[#15803D] font-bold text-sm tabular-nums">
                            {money(o.total_amount)}
                          </strong>
                        </td>

                        <td className="py-3.5 px-4 space-y-1.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold whitespace-nowrap ${cfg.color}`}
                          >
                            {cfg.label}
                          </span>

                          {st === 'picking' && shp && (
                            <div className="text-xs text-[#475569] space-y-0.5">
                              {shp.handover_method === 'dropoff' ? (
                                <p className="font-medium text-[#A16207] flex items-center gap-1">
                                  <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  Tự mang ra Hub nguồn
                                </p>
                              ) : courier ? (
                                <p className="font-medium text-[#15803D] flex items-center gap-1">
                                  <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>
                                    {courier.full_name} ({courier.phone} · {courier.vehicle_type})
                                  </span>
                                </p>
                              ) : (
                                <p className="text-[#475569] flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  Đang chờ phân công Shipper
                                </p>
                              )}
                              {shp.pickup_slot && shp.handover_method === 'pickup' && (
                                <p className="text-[#475569]">Hẹn lấy: {shp.pickup_slot}</p>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">{renderOrderActions(o)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Order Cards */}
            <div className="lg:hidden divide-y divide-[#DCFCE7]">
              {filtered.map((o) => {
                const oId = o.id;
                const displayCode = oId ? oId.replace('ord_', '').slice(0, 8).toUpperCase() : '';
                const st = o.order_status || 'pending';
                const cfg = STATUS_CONFIG[st] || STATUS_CONFIG.pending;
                const shp = o.shipment;
                const courier = shp?.assigned_courier;

                return (
                  <div key={oId} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <strong className="font-mono font-bold text-sm text-[#14532D]">
                          #{displayCode}
                        </strong>
                        <p className="text-xs text-[#475569]">
                          {o.customer_name || 'Khách hàng'} {o.phone ? `— ${o.phone}` : ''}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold whitespace-nowrap ${cfg.color}`}
                      >
                        {cfg.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#475569]">
                        {(o.items || []).length} mặt hàng (
                        {o.payment_method === 'cod' ? 'COD' : o.payment_status === 'paid' ? 'Đã TT' : 'Chờ TT'})
                      </span>
                      <strong className="font-['Lora',serif] text-base font-bold text-[#15803D] tabular-nums">
                        {money(o.total_amount)}
                      </strong>
                    </div>

                    {st === 'picking' && shp && (
                      <div className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-3 py-2 text-xs text-[#14532D] space-y-0.5">
                        {shp.handover_method === 'dropoff' ? (
                          <p className="font-semibold text-[#A16207]">Tự mang ra Hub nguồn</p>
                        ) : courier ? (
                          <p className="font-semibold text-[#15803D]">
                            Shipper: {courier.full_name} ({courier.phone} · {courier.vehicle_type})
                          </p>
                        ) : (
                          <p className="text-[#475569]">Đang chờ phân công Shipper</p>
                        )}
                        {shp.pickup_slot && shp.handover_method === 'pickup' && (
                          <p className="text-[#475569]">Hẹn lấy: {shp.pickup_slot}</p>
                        )}
                      </div>
                    )}

                    {renderOrderActions(o)}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      </>
      ) : (
        /* Seller Reviews Management View */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-white p-4">
            <div>
              <h2 className="font-['Lora',serif] text-lg font-bold text-[#14532D]">
                Đánh giá từ khách hàng ({reviews.length})
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                {unansweredReviewCount > 0
                  ? `Còn ${unansweredReviewCount} đánh giá mới chưa có phản hồi từ nhà vườn.`
                  : 'Tất cả đánh giá của khách hàng đã được nhà vườn phản hồi.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadReviews()}
              className="cursor-pointer px-3.5 py-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-xs font-bold text-[#15803D] transition-colors"
            >
              Làm mới đánh giá
            </button>
          </div>

          <div
            className="flex flex-wrap items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white p-3"
            role="group"
            aria-label="Lọc đánh giá"
          >
            <label className="flex items-center gap-2 text-xs font-bold text-[#14532D]">
              Số sao
              <select
                value={reviewFilters.rating}
                onChange={(e) => changeReviewFilters({ rating: e.target.value })}
                className="cursor-pointer min-h-10 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-xs text-[#14532D] focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20"
              >
                <option value="">Tất cả</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} sao
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-[#14532D]">
              Sản phẩm
              <select
                value={reviewFilters.product_id}
                onChange={(e) => changeReviewFilters({ product_id: e.target.value })}
                className="cursor-pointer min-h-10 max-w-52 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-xs text-[#14532D] focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20"
              >
                <option value="">Tất cả sản phẩm</option>
                {Object.entries(reviewProducts).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {[
              { key: 'with_photo', label: 'Có ảnh', Icon: Camera },
              { key: 'unanswered', label: 'Chưa trả lời', Icon: MessageSquare },
            ].map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={reviewFilters[key]}
                onClick={() => changeReviewFilters({ [key]: !reviewFilters[key] })}
                className={`cursor-pointer inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
                  reviewFilters[key]
                    ? 'border-[#15803D] bg-[#15803D] text-white'
                    : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
            {(reviewFilters.rating ||
              reviewFilters.product_id ||
              reviewFilters.with_photo ||
              reviewFilters.unanswered) && (
              <button
                type="button"
                onClick={() =>
                  changeReviewFilters({ rating: '', product_id: '', with_photo: false, unanswered: false })
                }
                className="cursor-pointer min-h-10 px-2 text-xs font-bold text-[#DC2626] hover:underline"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>


          {reviewLightbox && (
            <Lightbox
              photos={reviewLightbox.photos}
              index={reviewLightbox.index}
              returnFocusTo={reviewLightbox.trigger}
              onIndex={(index) => setReviewLightbox((l) => ({ ...l, index }))}
              onClose={() => setReviewLightbox(null)}
            />
          )}

          {loadingReviews ? (
            <div className="space-y-3" role="status" aria-label="Đang tải đánh giá">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-28 rounded-xl bg-white border border-[#BBF7D0] animate-pulse" />
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-[#BBF7D0] bg-white p-12 text-center space-y-2">
              <Star className="w-8 h-8 mx-auto text-[#BBF7D0]" aria-hidden="true" />
              {reviewFilters.rating || reviewFilters.product_id || reviewFilters.with_photo || reviewFilters.unanswered ? (
                <p className="font-['Lora',serif] text-base font-bold text-[#14532D]">
                  Không có đánh giá nào khớp bộ lọc. Hãy bỏ bớt điều kiện lọc.
                </p>
              ) : (
                <>
                  <p className="font-['Lora',serif] text-base font-bold text-[#14532D]">
                    Chưa có đánh giá nào từ khách hàng.
                  </p>
                  <p className="text-xs text-[#475569]">
                    Khi khách nhận hàng thành công và gửi nhận xét, bạn có thể phản hồi trực tiếp tại đây.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((r) => {
                const isReplying = replyingId === r.id;
                return (
                  <article
                    key={r.id}
                    className={`rounded-2xl border p-5 shadow-xs space-y-3 transition-colors ${
                      !r.reply
                        ? 'border-[#A16207]/50 bg-[#FEFCE8]/40'
                        : 'border-[#BBF7D0] bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#BBF7D0]/60 pb-3">
                      <Link
                        to={`/products/${encodeURIComponent(r.product_id)}`}
                        className="flex items-center gap-3 min-w-0 group cursor-pointer"
                      >
                        {r.product_image_url ? (
                          <img
                            src={r.product_image_url}
                            alt={r.product_name}
                            className="w-12 h-12 rounded-xl object-cover border border-[#BBF7D0] shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0">
                            <Sprout className="w-5 h-5" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <strong className="block truncate font-['Lora',serif] text-sm font-bold text-[#14532D] group-hover:text-[#15803D]">
                            {r.product_name}
                          </strong>
                          <span className="block text-xs text-[#475569] mt-0.5">
                            Khách hàng: <strong className="text-[#14532D]">{r.buyer_name}</strong>
                            {r.order_id && (
                              <> · Đơn #{r.order_id.replace('ord_', '').slice(0, 8).toUpperCase()}</>
                            )}
                          </span>
                        </div>
                      </Link>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="flex items-center gap-0.5" aria-label={`${r.rating} trên 5 sao`}>
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`w-4 h-4 ${
                                idx < r.rating
                                  ? 'fill-[#A16207] text-[#A16207]'
                                  : 'text-[#BBF7D0]'
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            r.reply
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : 'bg-amber-100 text-[#A16207]'
                          }`}
                        >
                          {r.reply ? 'Đã phản hồi' : 'Chưa phản hồi'}
                        </span>
                        {r.created_at && (
                          <time className="text-[11px] text-[#475569]">
                            {new Date(r.created_at).toLocaleDateString('vi-VN')}
                          </time>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-[#14532D] leading-relaxed whitespace-pre-line">{r.comment}</p>
                    <CriteriaChips criteria={r.criteria} />
                    <PhotoStrip
                      photos={r.photos}
                      onOpen={(index, trigger) => setReviewLightbox({ photos: r.photos, index, trigger })}
                    />
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#475569]">
                      {r.verified_purchase && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 font-bold text-[#15803D]">
                          <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Đã mua hàng
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                        Hữu ích (<span className="tabular-nums">{r.helpful_count || 0}</span>)
                      </span>
                    </div>

                    {r.reply && !isReplying && (
                      <div className="rounded-xl border-l-4 border-[#15803D] bg-[#F0FDF4] p-3.5 text-xs text-[#14532D]">
                        <strong className="font-bold text-[#15803D]">Phản hồi của nhà vườn: </strong>
                        <span>{r.reply}</span>
                      </div>
                    )}

                    {isReplying ? (
                      <form
                        onSubmit={(event) => handleSubmitReviewReply(event, r.id)}
                        className="rounded-xl border border-[#BBF7D0] bg-white p-3.5 space-y-3"
                      >
                        <label className="block space-y-1.5">
                          <span className="block text-xs font-bold text-[#14532D]">
                            {r.reply ? 'Chỉnh sửa phản hồi' : 'Nhập phản hồi gửi khách hàng'}
                          </span>
                          <textarea
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            rows={3}
                            maxLength={2000}
                            required
                            autoFocus
                            placeholder="Cảm ơn khách hàng đã tin chọn nông sản của vườn…"
                            className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] placeholder:text-[#475569]/70 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20"
                          />
                        </label>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={replyBusy}
                            onClick={() => {
                              setReplyingId(null);
                              setReplyText('');
                            }}
                            className="cursor-pointer px-3.5 py-2 rounded-xl border border-[#BBF7D0] bg-white hover:bg-[#F0FDF4] text-xs font-bold text-[#475569]"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            disabled={!replyText.trim() || replyBusy}
                            className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" aria-hidden="true" />
                            {replyBusy ? 'Đang gửi…' : 'Gửi phản hồi'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingId(r.id);
                              setReplyText(r.reply || '');
                            }}
                            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#15803D] bg-white hover:bg-[#F0FDF4] text-[#15803D] px-3.5 py-2 text-xs font-bold transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            {r.reply ? 'Chỉnh sửa phản hồi' : 'Trả lời đánh giá'}
                          </button>
                          {r.buyer_id && (
                            <Link
                              to={`/messages?buyer=${encodeURIComponent(r.buyer_id)}${
                                r.order_id ? `&order=${encodeURIComponent(r.order_id)}` : ''
                              }`}
                              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#A16207]/40 bg-[#FEFCE8] hover:bg-amber-100 text-[#A16207] px-3.5 py-2 text-xs font-bold transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                              Nhắn tin khách hàng
                            </Link>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Detail & Prepare Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14532D]/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết đơn hàng"
        >
          <div className="bg-white rounded-2xl border border-[#BBF7D0] shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-[#DCFCE7] bg-[#F0FDF4]">
              <div className="flex items-center gap-2.5">
                <Package className="w-5 h-5 text-[#15803D]" aria-hidden="true" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-['Lora',serif] font-bold text-[#14532D] text-base">
                      Đơn hàng #{selectedOrder.id ? selectedOrder.id.replace('ord_', '').slice(0, 8).toUpperCase() : ''}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        (STATUS_CONFIG[selectedOrder.order_status] || STATUS_CONFIG.pending).color
                      }`}
                    >
                      {(STATUS_CONFIG[selectedOrder.order_status] || STATUS_CONFIG.pending).label}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569]">
                    Ngày đặt: {selectedOrder.created_at ? new Date(selectedOrder.created_at).toLocaleString('vi-VN') : '—'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="cursor-pointer p-1.5 rounded-lg hover:bg-white text-[#475569] transition-colors"
                aria-label="Đóng chi tiết đơn hàng"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs">
              {/* Customer & Shipping info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#F0FDF4]/60 p-4 rounded-xl border border-[#BBF7D0]">
                <div>
                  <h4 className="font-bold text-[#14532D] text-xs mb-1.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" /> Người nhận hàng
                  </h4>
                  <p className="font-bold text-sm text-[#14532D]">
                    {selectedOrder.shipping_address?.recipient_name || selectedOrder.customer_name}
                  </p>
                  <p className="text-[#475569] mt-0.5">
                    SĐT: {selectedOrder.shipping_address?.phone || selectedOrder.phone}
                  </p>
                </div>
                <div>
                  <h4 className="font-bold text-[#14532D] text-xs mb-1.5 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" /> Địa chỉ giao nông sản
                  </h4>
                  <p className="text-[#475569] leading-relaxed">
                    {formatAddress(selectedOrder.shipping_address)}
                  </p>
                </div>
              </div>

              {selectedOrder.cancel_reason && (
                <div className="bg-red-50 border border-red-200 p-3.5 rounded-xl text-[#DC2626] flex items-start gap-2">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <strong>Lý do hủy đơn:</strong> {selectedOrder.cancel_reason}
                  </div>
                </div>
              )}

              {selectedOrder.note && (
                <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-[#A16207] text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <strong>Ghi chú từ khách:</strong> {selectedOrder.note}
                  </div>
                </div>
              )}

              {/* Shipment summary */}
              {selectedOrder.shipment && (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-bold text-[#14532D] text-xs flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                      Thông tin vận đơn &amp; bàn giao
                    </h4>
                    <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-white border border-[#BBF7D0] text-[#14532D]">
                      {selectedOrder.shipment.tracking_code || selectedOrder.shipment.id}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#475569]">
                    <p>
                      Hình thức bàn giao:{' '}
                      <strong className="text-[#14532D]">
                        {selectedOrder.shipment.handover_method === 'dropoff'
                          ? 'Nhà vườn tự mang ra Hub'
                          : 'Shipper đến lấy tận nơi'}
                      </strong>
                    </p>
                    <p>
                      Bao bì:{' '}
                      <strong className="text-[#14532D]">
                        {PACKAGING_LABELS[selectedOrder.shipment.packaging_type] ||
                          selectedOrder.shipment.packaging_type}
                      </strong>
                    </p>
                    {selectedOrder.shipment.pickup_slot && (
                      <p>
                        Khung giờ lấy hàng:{' '}
                        <strong className="text-[#14532D]">{selectedOrder.shipment.pickup_slot}</strong>
                      </p>
                    )}
                    <p>
                      Shipper phụ trách:{' '}
                      {selectedOrder.shipment.assigned_courier ? (
                        <strong className="text-[#15803D]">
                          {selectedOrder.shipment.assigned_courier.full_name} (
                          {selectedOrder.shipment.assigned_courier.phone} ·{' '}
                          {selectedOrder.shipment.assigned_courier.vehicle_type})
                        </strong>
                      ) : (
                        <span className="text-[#475569]">Chưa phân công Shipper</span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPrintOrder(selectedOrder)}
                      className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" /> In phiếu giao hàng
                    </button>
                    {selectedOrder.shipment_id && (
                      <Link
                        to={`/tracking/${selectedOrder.shipment_id}`}
                        className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-[#15803D] hover:bg-[#DCFCE7] text-xs font-semibold"
                      >
                        Theo dõi vận đơn
                      </Link>
                    )}
                  </div>
                </div>
              )}

              <OrderRequests
                orderId={selectedOrder.id}
                onDecision={async () => {
                  const { data } = await ordersAPI.getById(selectedOrder.id);
                  syncUpdatedOrder(data);
                }}
              />

              {/* Items Table */}
              <div>
                <h4 className="font-['Lora',serif] font-bold text-sm text-[#14532D] mb-2.5">
                  Danh sách nông sản cần xuất kho &amp; đóng gói
                </h4>
                <div className="border border-[#BBF7D0] rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F0FDF4] text-[#14532D] font-bold">
                      <tr>
                        <th className="p-3 text-left">Nông sản</th>
                        <th className="p-3 text-center">Số lượng</th>
                        <th className="p-3 text-right">Đơn giá</th>
                        <th className="p-3 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCFCE7]">
                      {(selectedOrder.items || []).map((it, idx) => (
                        <tr key={idx}>
                          <td className="p-3">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={
                                  it.image_url ||
                                  'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=150'
                                }
                                alt={it.product_name}
                                className="w-9 h-9 rounded-lg object-cover border border-[#BBF7D0]"
                              />
                              <div>
                                <span className="font-bold text-[#14532D]">{it.product_name}</span>
                                {it.batch_allocations?.map((lot) => (
                                  <p key={lot.batch_id} className="text-xs text-[#15803D]">
                                    <Link
                                      className="underline"
                                      to={`/seller/batches?id=${encodeURIComponent(lot.batch_id)}`}
                                    >
                                      {lot.lot_code}
                                    </Link>{' '}
                                    ({Number(lot.quantity_kg).toLocaleString('vi-VN')} kg)
                                  </p>
                                ))}
                              </div>
                            </div>
                          </td>
                          <td className="p-3 text-center font-bold text-[#14532D] tabular-nums">
                            {it.quantity} {it.unit || 'kg'}
                          </td>
                          <td className="p-3 text-right text-[#475569] tabular-nums">
                            {money(it.unit_price)}
                          </td>
                          <td className="p-3 text-right font-bold text-[#15803D] tabular-nums">
                            {money(it.quantity * it.unit_price)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Total breakdown */}
              <div className="bg-[#F0FDF4]/60 p-4 rounded-xl border border-[#BBF7D0] space-y-1.5 text-right">
                <div className="flex justify-between text-[#475569]">
                  <span>Tạm tính hàng:</span>
                  <span className="tabular-nums">{money(selectedOrder.subtotal || selectedOrder.total_amount)}</span>
                </div>
                <div className="flex justify-between text-[#475569]">
                  <span>Phí vận chuyển:</span>
                  <span className="tabular-nums">{money(selectedOrder.shipping_fee || 0)}</span>
                </div>
                {selectedOrder.discount_amount > 0 && (
                  <div className="flex justify-between text-[#A16207] font-bold">
                    <span>Giảm giá từ Điểm tích lũy:</span>
                    <span className="tabular-nums">-{money(selectedOrder.discount_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2 border-t border-[#BBF7D0] text-sm">
                  <strong className="text-[#14532D]">Tổng giá trị đơn:</strong>
                  <strong className="font-['Lora',serif] text-lg font-bold text-[#15803D] tabular-nums">
                    {money(selectedOrder.total_amount)}
                  </strong>
                </div>
              </div>

              {/* Prepare / Actions Box */}
              {['pending', 'confirmed'].includes(selectedOrder.order_status) && (
                <div
                  ref={prepareSectionRef}
                  className="p-4 bg-[#F0FDF4] rounded-xl border border-[#BBF7D0] space-y-3"
                >
                  {selectedOrder.order_status === 'pending' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="text-[#14532D] block text-xs">
                          Bước tiếp theo: Xác nhận đơn hàng
                        </strong>
                        <span className="text-[11px] text-[#475569]">
                          Sau khi xác nhận, bạn có thể đóng gói, chọn lịch lấy hàng và tạo vận đơn.
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={
                          busyOrderId === selectedOrder.id ||
                          (selectedOrder.payment_method !== 'cod' && selectedOrder.payment_status !== 'paid')
                        }
                        onClick={() => handleConfirmOrder(selectedOrder.id)}
                        className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        {selectedOrder.payment_method !== 'cod' && selectedOrder.payment_status !== 'paid'
                          ? 'Chờ xác nhận thanh toán'
                          : 'Xác nhận đơn'}
                      </button>
                    </div>
                  )}

                  {selectedOrder.order_status === 'confirmed' && (
                    <div className="space-y-2">
                      <h4 className="font-['Lora',serif] font-bold text-[#14532D] text-sm">
                        Chuẩn bị hàng &amp; Hẹn bàn giao Shipper
                      </h4>
                      <ShipmentForm
                        key={selectedOrder.id}
                        order={selectedOrder}
                        onCreated={async () => {
                          const { data } = await ordersAPI.getById(selectedOrder.id);
                          syncUpdatedOrder(data);
                          toast.success('Đã tạo vận đơn thành công');
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-t border-[#DCFCE7] bg-[#F0FDF4]">
              <div className="flex flex-wrap gap-2">
                {selectedOrder.customer_id && (
                  <Link
                    to={`/messages?buyer=${encodeURIComponent(selectedOrder.customer_id)}&order=${encodeURIComponent(selectedOrder.id)}`}
                    className="cursor-pointer px-3.5 py-2 rounded-lg border border-[#A16207]/40 bg-[#FEFCE8] text-[#A16207] font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100 transition-colors text-xs"
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" /> Nhắn tin khách hàng
                  </Link>
                )}
                {selectedOrder.shipment_id && (
                  <button
                    type="button"
                    onClick={() => setPrintOrder(selectedOrder)}
                    className="cursor-pointer px-3.5 py-2 rounded-lg border border-[#BBF7D0] bg-white text-[#14532D] font-semibold inline-flex items-center gap-1.5 hover:bg-[#DCFCE7] transition-colors text-xs"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" /> In phiếu giao hàng
                  </button>
                )}
                {['pending', 'confirmed', 'picking'].includes(selectedOrder.order_status) && (
                  <button
                    type="button"
                    onClick={() => setCancelTarget(selectedOrder)}
                    className="cursor-pointer px-3.5 py-2 rounded-lg border border-red-200 bg-white text-[#DC2626] font-semibold hover:bg-red-50 transition-colors text-xs"
                  >
                    Hủy đơn hàng
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="cursor-pointer px-5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {printOrder && (
        <WaybillPrintModal order={printOrder} user={user} onClose={() => setPrintOrder(null)} />
      )}

      {cancelTarget && (
        <CancelOrderModal
          order={cancelTarget}
          busy={busyOrderId === cancelTarget.id}
          onConfirm={handleCancelConfirm}
          onClose={() => setCancelTarget(null)}
        />
      )}
    </section>
  );
}
