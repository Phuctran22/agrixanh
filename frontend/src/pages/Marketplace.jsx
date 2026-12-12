import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Globe,
  Heart,
  Image as ImageIcon,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Newspaper,
  Package,
  Percent,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
  Store,
  TicketPercent,
  Trash2,
  TrendingUp,
  Unlock,
  User,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  authAPI,
  communityAPI,
  contentAPI,
  couponsAPI,
  financeAPI,
  ordersAPI,
  productsAPI,
  sellersAPI,
} from '../services/api';
import { getUser, hasRole } from '../store/authStore';
import toast from 'react-hot-toast';
import ProductReviewsView from '../components/reviews/ProductReviewsView';

const message = (err, fallback) =>
  typeof err.response?.data?.detail === 'string' ? err.response.data.detail : fallback;

const inputClass =
  'w-full min-h-11 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] placeholder:text-[#475569]/70 transition-colors duration-200 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20';

const primaryGoldButton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A16207] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#854D0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';

const primaryLeafButton =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors duration-200 hover:bg-[#14532D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';

const secondaryLeafButton =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#15803D] bg-white px-3.5 py-2 text-xs font-bold text-[#15803D] transition-colors duration-200 hover:bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';

export function PasswordRecovery({ reset = false }) {
  const [params] = useSearchParams();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const token = params.get('token');

  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = reset
        ? await authAPI.resetPassword({ token, new_password: data.get('password') })
        : await authAPI.forgotPassword(data.get('email'));
      if (reset) {
        toast.success(response.data.message);
        navigate('/login', { replace: true });
      } else setNotice(response.data.message);
    } catch (err) {
      setError(message(err, 'Không thể xử lý yêu cầu'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="content max-w-lg font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="rounded-2xl border border-[#BBF7D0] bg-white p-6 sm:p-7 shadow-xs space-y-5">
        <div className="flex items-start gap-3.5 border-b border-[#BBF7D0]/60 pb-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
            {reset ? <KeyRound className="h-6 w-6" /> : <Mail className="h-6 w-6" />}
          </div>
          <div>
            <h1 className="font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#14532D]">
              {reset ? 'Đặt lại mật khẩu' : 'Quên mật khẩu'}
            </h1>
            <p className="mt-1 text-xs text-[#475569] leading-relaxed">
              {reset
                ? 'Nhập mật khẩu mới tối thiểu 8 ký tự để khôi phục quyền truy cập tài khoản.'
                : 'Nhập địa chỉ email đã đăng ký để nhận liên kết đặt lại mật khẩu an toàn.'}
            </p>
          </div>
        </div>

        <form className="space-y-4" onSubmit={submit}>
          {reset ? (
            <label className="block space-y-1.5">
              <span className="block text-xs font-bold text-[#14532D]">Mật khẩu mới</span>
              <input
                name="password"
                type="password"
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                placeholder="Tối thiểu 8 ký tự"
                className={inputClass}
                required
              />
            </label>
          ) : (
            <label className="block space-y-1.5">
              <span className="block text-xs font-bold text-[#14532D]">Email tài khoản</span>
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="ban@example.com"
                className={inputClass}
                required
              />
            </label>
          )}

          {(error || (reset && !token)) && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error || 'Liên kết thiếu mã đặt lại mật khẩu'}
            </p>
          )}

          {notice && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs font-semibold text-[#15803D]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {notice}
            </p>
          )}

          <button
            className={`${primaryGoldButton} w-full`}
            disabled={busy || (reset && !token)}
          >
            {busy ? 'Đang gửi…' : reset ? 'Lưu mật khẩu' : 'Gửi liên kết'}
          </button>
        </form>
      </div>
    </section>
  );
}

export function CouponManagement() {
  const [items, setItems] = useState(null);
  const refresh = async () => setItems((await couponsAPI.list()).data.items);

  useEffect(() => {
    refresh().catch(() => toast.error('Không tải được mã giảm giá'));
  }, []);

  async function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await couponsAPI.create({
        code: data.get('code').trim(),
        percent: Number(data.get('percent')),
        expires_at: new Date(data.get('expires')).toISOString(),
      });
      form.reset();
      await refresh();
    } catch (err) {
      toast.error(message(err, 'Không thể tạo mã'));
    }
  }

  return (
    <section className="content space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#BBF7D0] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] mb-1">
            <TicketPercent className="h-4 w-4" />
            Ưu đãi mùa vụ &amp; Kích cầu nông sản
          </span>
          <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            Mã giảm giá
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            Thiết lập mã voucher giảm trực tiếp theo phần trăm cho đơn hàng nông sản tươi.
          </p>
        </div>
      </div>

      {/* Create Coupon Card */}
      <form
        className="rounded-2xl border border-[#BBF7D0] bg-gradient-to-br from-white to-[#F0FDF4] p-5 sm:p-6 shadow-xs grid gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end"
        onSubmit={create}
      >
        <label className="block space-y-1.5">
          <span className="block text-xs font-bold text-[#14532D]">Mã</span>
          <input
            name="code"
            required
            pattern="[a-zA-Z0-9_\-]{3,40}"
            placeholder="VD: DALAT15"
            className={`${inputClass} uppercase font-bold tracking-wider`}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs font-bold text-[#14532D]">Mức giảm (%)</span>
          <input
            name="percent"
            type="number"
            min={1}
            max={100}
            required
            placeholder="15"
            className={inputClass}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs font-bold text-[#14532D]">Hết hạn</span>
          <input name="expires" type="datetime-local" required className={inputClass} />
        </label>
        <button className={primaryGoldButton}>
          <TicketPercent className="h-4 w-4" />
          Tạo mã
        </button>
      </form>

      {/* Ticket Stub Voucher Grid */}
      {items?.length === 0 && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white flex flex-col items-center justify-center py-12 px-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] mb-3">
            <TicketPercent className="h-7 w-7" />
          </div>
          <p className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
            Chưa có mã giảm giá.
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Điền thông tin mã, phần trăm ưu đãi và thời hạn ở khung trên để phát hành voucher đầu tiên.
          </p>
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items?.map((item) => (
          <li
            key={item.code}
            className={`relative flex overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors duration-200 ${
              item.is_active ? 'border-[#BBF7D0] hover:border-[#15803D]' : 'border-slate-200 opacity-75'
            }`}
          >
            {/* Left Ticket Stub */}
            <div
              className={`relative flex w-28 shrink-0 flex-col items-center justify-center border-r-2 border-dashed p-4 text-center text-white ${
                item.is_active
                  ? 'border-[#BBF7D0]/60 bg-gradient-to-b from-[#15803D] to-[#14532D]'
                  : 'border-white/40 bg-[#475569]'
              }`}
            >
              <span className="absolute -left-2.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-[#F0FDF4]" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#BBF7D0]">
                Voucher
              </span>
              <span className="font-['Lora',Georgia,serif] text-2xl font-bold leading-none mt-1">
                {item.percent}%
              </span>
              <span className="mt-1 text-[10px] text-[#F0FDF4]/90">Giảm giá</span>
            </div>

            {/* Right Voucher Details */}
            <div className="flex flex-1 flex-col justify-between p-4 min-w-0">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="rounded-lg border border-dashed border-[#15803D]/50 bg-[#F0FDF4] px-2.5 py-0.5 text-sm font-extrabold tracking-wide text-[#14532D] break-all">
                    {item.code}
                  </strong>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      item.is_active
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : 'bg-slate-100 text-[#475569]'
                    }`}
                  >
                    {item.is_active ? 'Đang bật' : 'Đã tắt'}
                  </span>
                </div>

                <p className="sr-only">
                  {item.code} giảm {item.percent}% ({item.is_active ? 'Đang bật' : 'Đã tắt'})
                </p>

                {item.expires_at && (
                  <p className="flex items-center gap-1.5 text-[11px] text-[#475569]">
                    <CalendarClock className="h-3.5 w-3.5 text-[#15803D] shrink-0" />
                    <span>Hạn dùng: {new Date(item.expires_at).toLocaleDateString('vi-VN')}</span>
                  </p>
                )}
              </div>

              <div className="mt-3 flex justify-end border-t border-[#BBF7D0]/60 pt-2.5">
                <button
                  type="button"
                  className={`cursor-pointer inline-flex min-h-9 items-center justify-center rounded-xl border px-3 text-xs font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
                    item.is_active
                      ? 'border-amber-300 bg-amber-50 text-[#A16207] hover:bg-amber-100'
                      : 'border-[#15803D] bg-white text-[#15803D] hover:bg-[#F0FDF4]'
                  }`}
                  onClick={async () => {
                    try {
                      await couponsAPI.status(item.code, !item.is_active);
                      await refresh();
                    } catch (err) {
                      toast.error(message(err, 'Không thể đổi trạng thái'));
                    }
                  }}
                >
                  {item.is_active ? 'Tắt mã' : 'Bật mã'}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function reportTarget(targetType, targetId, orderId) {
  const reason = window.prompt('Mô tả nội dung cần báo cáo');
  if (!reason?.trim()) return;
  try {
    await communityAPI.report({
      target_type: targetType,
      target_id: targetId,
      order_id: orderId,
      reason,
    });
    toast.success('Đã gửi báo cáo');
  } catch (err) {
    toast.error(message(err, 'Không thể gửi báo cáo'));
  }
}

const REPORT_TARGET_LABELS = {
  product: 'Sản phẩm',
  seller: 'Nhà vườn',
  review: 'Đánh giá',
  order: 'Đơn hàng',
  ai_quality: 'Chất lượng AI',
};

export function MarketplaceList({ kind }) {
  const methods = {
    favorites: ['Sản phẩm yêu thích', communityAPI.favorites],
    follows: ['Nhà vườn đang theo dõi', communityAPI.follows],
    notifications: ['Thông báo', communityAPI.notifications],
    reports: ['Báo cáo vi phạm', communityAPI.reports],
  };
  const [title, load] = methods[kind];
  const [items, setItems] = useState(null);
  const [reportFilter, setReportFilter] = useState('all');
  const [error, setError] = useState('');
  const [evidenceModal, setEvidenceModal] = useState(null);
  const evidenceUrlRef = useRef('');
  const [autoApprovalModal, setAutoApprovalModal] = useState(null);
  const [autoApprovalReason, setAutoApprovalReason] = useState('');
  const [autoApprovalBusy, setAutoApprovalBusy] = useState(false);

  const closeEvidenceModal = useCallback(() => {
    if (evidenceUrlRef.current) {
      URL.revokeObjectURL(evidenceUrlRef.current);
      evidenceUrlRef.current = '';
    }
    setEvidenceModal(null);
  }, []);

  useEffect(() => {
    return () => {
      if (evidenceUrlRef.current) {
        URL.revokeObjectURL(evidenceUrlRef.current);
        evidenceUrlRef.current = '';
      }
    };
  }, []);

  useEffect(() => {
    if (!evidenceModal && !autoApprovalModal) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (evidenceModal) {
        closeEvidenceModal();
      } else if (autoApprovalModal && !autoApprovalBusy) {
        setAutoApprovalModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [evidenceModal, autoApprovalModal, autoApprovalBusy, closeEvidenceModal]);

  async function openEvidencePreview(reportItem) {
    if (evidenceUrlRef.current) {
      URL.revokeObjectURL(evidenceUrlRef.current);
      evidenceUrlRef.current = '';
    }
    setEvidenceModal({
      reportId: reportItem.id,
      title: reportItem.target_name || reportItem.target_id,
      claimedGrade: reportItem.claimed_grade,
      deliveredGrade: reportItem.delivered_grade,
      loading: true,
      url: '',
      error: '',
    });
    try {
      const { data } = await communityAPI.reportEvidence(reportItem.id);
      const nextUrl = URL.createObjectURL(data);
      evidenceUrlRef.current = nextUrl;
      setEvidenceModal((prev) =>
        prev && prev.reportId === reportItem.id
          ? { ...prev, loading: false, url: nextUrl, error: '' }
          : prev
      );
    } catch (err) {
      setEvidenceModal((prev) =>
        prev && prev.reportId === reportItem.id
          ? {
              ...prev,
              loading: false,
              error: message(err, 'Không tải được ảnh bằng chứng từ máy chủ.'),
            }
          : prev
      );
    }
  }

  function openAutoApprovalModal(reportItem) {
    const currentlyRevoked = Boolean(reportItem.seller_trust?.ai_auto_approve_revoked);
    const nextRevoked = !currentlyRevoked;
    setAutoApprovalModal({
      sellerId: reportItem.seller_id,
      sellerName: reportItem.seller_name || `Nhà vườn ${reportItem.seller_id}`,
      nextRevoked,
    });
    setAutoApprovalReason(
      nextRevoked
        ? 'Tạm khóa quyền tự duyệt AI do phát hiện dấu hiệu giao nông sản sai hạng chất lượng.'
        : 'Khôi phục quyền tự duyệt AI sau khi Quản trị viên rà soát lại uy tín nhà vườn.'
    );
  }

  async function submitAutoApprovalChange(event) {
    event.preventDefault();
    if (!autoApprovalModal) return;
    const trimmed = autoApprovalReason.trim();
    if (trimmed.length < 5) {
      toast.error('Vui lòng nhập lý do tối thiểu 5 ký tự.');
      return;
    }
    setAutoApprovalBusy(true);
    try {
      await sellersAPI.setAutoApproval(autoApprovalModal.sellerId, {
        revoked: autoApprovalModal.nextRevoked,
        reason: trimmed,
      });
      toast.success(
        autoApprovalModal.nextRevoked
          ? `Đã tạm khóa quyền tự duyệt AI của ${autoApprovalModal.sellerName}`
          : `Đã khôi phục quyền tự duyệt AI cho ${autoApprovalModal.sellerName}`
      );
      setAutoApprovalModal(null);
      setItems((await load()).data.items);
    } catch (err) {
      toast.error(message(err, 'Không thể cập nhật quyền tự duyệt AI'));
    } finally {
      setAutoApprovalBusy(false);
    }
  }

  useEffect(() => {
    let active = true;
    load()
      .then(({ data }) => {
        if (active) setItems(data.items);
      })
      .catch(() => {
        if (active) setError('Không tải được dữ liệu');
      });
    return () => {
      active = false;
    };
  }, [load]);

  async function update(operation) {
    try {
      await operation();
      setItems((await load()).data.items);
    } catch (err) {
      setError(message(err, 'Không thể cập nhật'));
    }
  }

  const reportCounts =
    kind === 'reports' && Array.isArray(items)
      ? {
          all: items.length,
          pending: items.filter((i) => i.status === 'pending').length,
          resolved: items.filter((i) => i.status !== 'pending').length,
          mismatch: items.filter((i) => i.ai_mismatch_detected === true).length,
        }
      : null;

  const visibleItems =
    kind === 'reports' && Array.isArray(items)
      ? items.filter((i) => {
          if (reportFilter === 'pending') return i.status === 'pending';
          if (reportFilter === 'resolved') return i.status !== 'pending';
          if (reportFilter === 'mismatch') return i.ai_mismatch_detected === true;
          return true;
        })
      : items;

  const KindIcon =
    kind === 'favorites'
      ? Heart
      : kind === 'follows'
        ? Store
        : kind === 'notifications'
          ? Bell
          : ShieldAlert;

  return (
    <section className="content space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#BBF7D0] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
            <KindIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
              {title}
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              {kind === 'favorites' && 'Các mặt hàng nông sản tươi bạn đã lưu để đặt mua nhanh.'}
              {kind === 'follows' && 'Danh sách nhà vườn bạn đang theo dõi mùa vụ thu hoạch.'}
              {kind === 'notifications' && 'Cập nhật mới nhất về đơn hàng, vận đơn và lô hàng.'}
              {kind === 'reports' && 'Trung tâm tiếp nhận và giải quyết phản ánh từ cộng đồng.'}
            </p>
          </div>
        </div>
        {items && (
          <span className="rounded-full bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-1 text-xs font-bold tabular-nums text-[#14532D]">
            {visibleItems?.length ?? items.length} mục
          </span>
        )}
      </div>

      {kind === 'reports' && reportCounts && (
        <div
          role="tablist"
          aria-label="Lọc trạng thái báo cáo vi phạm"
          className="flex flex-wrap items-center gap-2"
        >
          {[
            { id: 'all', label: 'Tất cả', count: reportCounts.all },
            { id: 'pending', label: 'Chờ xử lý', count: reportCounts.pending },
            { id: 'resolved', label: 'Đã xử lý', count: reportCounts.resolved },
            { id: 'mismatch', label: 'Nghi vấn sai hạng AI', count: reportCounts.mismatch, alert: true },
          ].map((tab) => {
            const active = reportFilter === tab.id;
            const activeClass = tab.alert
              ? 'border-[#DC2626] bg-[#DC2626] text-white'
              : 'border-[#15803D] bg-[#15803D] text-white';
            const idleClass =
              tab.alert && tab.count > 0
                ? 'border-red-300 bg-red-50/70 text-[#DC2626] hover:bg-red-100/70'
                : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4]';
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setReportFilter(tab.id)}
                className={`cursor-pointer inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
                  active ? activeClass : idleClass
                }`}
              >
                {tab.alert && <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : tab.alert && tab.count > 0
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-[#F0FDF4] text-[#15803D]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {!items && !error && (
        <div
          role="status"
          className="rounded-2xl border border-[#BBF7D0] bg-white p-6 flex items-center gap-3 text-sm text-[#475569]"
        >
          <Clock className="h-4 w-4 animate-spin text-[#15803D]" aria-hidden="true" />
          <span>Đang tải…</span>
        </div>
      )}

      {visibleItems?.length === 0 && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white flex flex-col items-center justify-center py-12 px-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] mb-3">
            <KindIcon className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
            {kind === 'reports' && reportFilter !== 'all'
              ? 'Không có báo cáo nào thuộc trạng thái này.'
              : 'Chưa có mục nào.'}
          </p>
          <p className="mt-1 max-w-sm text-xs text-[#475569] leading-relaxed">
            {kind === 'favorites' &&
              'Khi duyệt chợ nông sản, hãy bấm lưu những mặt hàng yêu thích để dễ dàng đặt lại.'}
            {kind === 'follows' &&
              'Theo dõi các nhà vườn Đà Lạt, Mộc Châu để không bỏ lỡ các đợt thu hoạch mới.'}
            {kind === 'notifications' && 'Bạn sẽ nhận được thông báo ngay khi đơn hàng có cập nhật.'}
            {kind === 'reports' &&
              (reportFilter !== 'all'
                ? 'Chuyển sang bộ lọc Tất cả để xem toàn bộ lịch sử tiếp nhận phản ánh.'
                : 'Hiện tại không có báo cáo vi phạm nào cần xử lý.')}
          </p>
          {kind !== 'reports' && (
            <Link to="/products" className={`${primaryGoldButton} mt-4`}>
              <Sprout className="h-4 w-4" aria-hidden="true" />
              Khám phá nông sản tươi
            </Link>
          )}
        </div>
      )}

      <ul className={kind === 'follows' ? 'grid gap-4 md:grid-cols-2' : 'space-y-3'}>
        {visibleItems?.map((item) => (
          <li
            className={`rounded-2xl border border-[#BBF7D0] p-4 sm:p-5 shadow-xs transition-colors duration-200 ${
              kind === 'notifications' && !item.is_read
                ? 'border-l-4 border-l-[#15803D] bg-[#F0FDF4]'
                : kind === 'follows'
                  ? 'bg-white flex flex-col justify-between gap-4 hover:border-[#15803D]'
                  : 'bg-white'
            }`}
            key={item.id || item.seller_id}
          >
            {kind === 'favorites' && (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
                    <Heart className="h-5 w-5 fill-[#15803D]" />
                  </div>
                  <div>
                    <Link
                      className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D] hover:text-[#15803D] underline focus-visible:outline-2 focus-visible:outline-[#15803D]"
                      to={'/products/' + item.id}
                    >
                      {item.name}
                    </Link>
                    {item.price != null && (
                      <p className="text-xs font-bold text-[#15803D] mt-0.5">
                        {Number(item.price).toLocaleString('vi-VN')} ₫
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 text-xs font-bold text-[#DC2626] transition-colors duration-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-[#15803D]"
                  onClick={() => update(() => communityAPI.favorite(item.id, false))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Bỏ lưu
                </button>
              </div>
            )}

            {kind === 'follows' && (
              <>
                <div className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl rounded-bl-xs bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.farm_name || 'Ảnh nhà vườn'}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <Store className="h-6 w-6" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        className="font-['Lora',Georgia,serif] text-base sm:text-lg font-bold text-[#14532D] hover:text-[#15803D] transition-colors line-clamp-1 focus-visible:outline-2 focus-visible:outline-[#15803D]"
                        to={'/farms/' + encodeURIComponent(item.seller_id)}
                      >
                        {item.farm_name || `Nhà vườn ${item.seller_id}`}
                      </Link>
                      {item.region && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#475569]">
                          <MapPin className="h-3.5 w-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                          <span className="truncate">{item.region}</span>
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 text-[#15803D] tabular-nums">
                          <Sprout className="h-3 w-3" aria-hidden="true" />
                          {Number(item.product_count ?? 0)} sản phẩm đang bán
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 text-[#14532D] tabular-nums">
                          <Users className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                          {Number(item.follower_count ?? 0)} người theo dõi
                        </span>
                      </div>
                    </div>
                  </div>

                  {item.description && (
                    <p className="text-xs text-[#475569] leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#BBF7D0]/60 pt-3">
                  <Link
                    to={'/farms/' + encodeURIComponent(item.seller_id)}
                    className={primaryLeafButton}
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    Xem gian hàng
                  </Link>
                  <Link
                    to={'/messages?seller=' + encodeURIComponent(item.seller_id)}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#A16207] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors duration-200 hover:bg-[#854D0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    Nhắn tin
                  </Link>
                  <button
                    type="button"
                    className={`${secondaryLeafButton} ml-auto`}
                    onClick={() =>
                      update(async () => {
                        await communityAPI.follow(item.seller_id, false);
                        toast.success('Đã bỏ theo dõi nhà vườn');
                      })
                    }
                  >
                    Bỏ theo dõi
                  </button>
                </div>
              </>
            )}

            {kind === 'notifications' && (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      item.is_read
                        ? 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#475569]'
                        : 'bg-[#15803D] text-white'
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.is_read && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#A16207] px-2 py-0.5 text-[10px] font-extrabold text-white">
                          Mới
                        </span>
                      )}
                      <p className="text-sm font-semibold text-[#14532D]">{item.message}</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {item.link && (
                    <Link
                      className="text-xs font-bold text-[#15803D] underline hover:text-[#14532D] focus-visible:outline-2 focus-visible:outline-[#15803D]"
                      to={item.link}
                    >
                      Xem chi tiết
                    </Link>
                  )}
                  {!item.is_read && (
                    <button
                      type="button"
                      className={secondaryLeafButton}
                      onClick={() => update(() => communityAPI.read(item.id))}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đánh dấu đã đọc
                    </button>
                  )}
                </div>
              </div>
            )}

            {kind === 'reports' && (() => {
              const targetLabel = REPORT_TARGET_LABELS[item.target_type] || item.target_type;
              const inspectLink =
                item.target_link ||
                (item.target_type === 'product'
                  ? `/products/${item.target_id}`
                  : item.target_type === 'seller'
                    ? `/farms/${encodeURIComponent(item.target_id)}`
                    : null);
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#BBF7D0]/60 pb-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Flag className="h-4 w-4 text-[#DC2626] shrink-0" aria-hidden="true" />
                        <span className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 text-xs font-bold text-[#15803D]">
                          {targetLabel}
                        </span>
                        <strong className="font-['Lora',Georgia,serif] text-sm sm:text-base font-bold text-[#14532D] break-words">
                          {item.target_name || item.target_id}
                        </strong>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                        {item.reporter_name && (
                          <span className="inline-flex items-center gap-1">
                            <User className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                            <span>Người báo cáo: <strong className="text-[#14532D]">{item.reporter_name}</strong></span>
                          </span>
                        )}
                        {item.target_name && item.target_id && (
                          <span className="text-[11px] text-[#475569]">Mã: {item.target_id}</span>
                        )}
                        {item.created_at && (
                          <time className="text-[11px] text-[#475569]">
                            {new Date(item.created_at).toLocaleString('vi-VN')}
                          </time>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {inspectLink && (
                        <Link
                          to={inspectLink}
                          className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#15803D] bg-white px-2.5 py-1 text-xs font-bold text-[#15803D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-[#15803D]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Kiểm tra đối tượng</span>
                        </Link>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          item.status === 'pending'
                            ? 'bg-amber-50 text-[#A16207] border border-amber-200'
                            : 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                        }`}
                      >
                        {item.status === 'pending' ? 'Chờ xử lý' : 'Đã xử lý'}
                      </span>
                    </div>
                  </div>

                  <p className="rounded-xl bg-[#F0FDF4]/60 p-3 text-sm text-[#14532D] leading-relaxed">
                    {item.reason}
                  </p>

                  {/* Post-Delivery AI Quality Audit Panel */}
                  {(item.claimed_grade ||
                    item.delivered_grade ||
                    item.has_evidence_image ||
                    item.evidence_image_url ||
                    item.seller_trust) && (() => {
                    const hasAuditData = Boolean(
                      item.claimed_grade ||
                        item.delivered_grade ||
                        item.has_evidence_image ||
                        item.evidence_image_url
                    );
                    const isMismatch = Boolean(item.ai_mismatch_detected);
                    const dropLevels = Number(item.grade_drop_levels ?? 0);
                    const freshness =
                      item.delivered_freshness != null &&
                      Number.isFinite(Number(item.delivered_freshness))
                        ? Math.round(Number(item.delivered_freshness))
                        : null;
                    const sellerTrust = item.seller_trust || null;
                    const isRevoked = Boolean(sellerTrust?.ai_auto_approve_revoked);
                    const hasEvidence = Boolean(item.has_evidence_image || item.evidence_image_url);

                    return (
                      <div
                        className={`rounded-xl border p-4 space-y-3 ${
                          isMismatch
                            ? 'border-red-300 bg-red-50/50'
                            : 'border-[#BBF7D0] bg-[#F0FDF4]/50'
                        }`}
                      >
                        {hasAuditData && (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                                  <Sparkles
                                    className={`h-4 w-4 ${isMismatch ? 'text-[#DC2626]' : 'text-[#15803D]'}`}
                                    aria-hidden="true"
                                  />
                                  Đối chiếu AI Hậu kiểm (Post-Delivery Audit)
                                </span>
                                {isMismatch && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    Tụt {dropLevels} bậc · Nghi vấn giao sai hạng
                                  </span>
                                )}
                                {item.mismatch_confirmed && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#DC2626]">
                                    <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    Đã xác nhận vi phạm sai hạng
                                  </span>
                                )}
                              </div>

                              {hasEvidence && (
                                <button
                                  type="button"
                                  onClick={() => openEvidencePreview(item)}
                                  className="cursor-pointer inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#15803D] bg-white px-3 py-1 text-xs font-bold text-[#15803D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                                >
                                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                  Xem ảnh bằng chứng của khách
                                </button>
                              )}
                            </div>

                            {/* Grade Comparison Row */}
                            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-xl border border-[#BBF7D0]/80 bg-white p-3">
                              <div className="space-y-0.5">
                                <span className="block text-[11px] font-semibold text-[#475569]">
                                  Hạng cam kết mở bán
                                </span>
                                <strong className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                                  {item.claimed_grade || 'Chưa ghi nhận'}
                                </strong>
                              </div>
                              <div className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-[#475569]">
                                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                              </div>
                              <div className="space-y-0.5">
                                <span className="block text-[11px] font-semibold text-[#475569]">
                                  Hạng AI chấm thực nhận
                                </span>
                                <div className="flex flex-wrap items-baseline gap-2">
                                  <strong
                                    className={`font-['Lora',Georgia,serif] text-base font-bold ${
                                      isMismatch ? 'text-[#DC2626]' : 'text-[#15803D]'
                                    }`}
                                  >
                                    {item.delivered_grade || 'Chưa xác định'}
                                  </strong>
                                  {freshness != null && (
                                    <span className="text-xs font-bold tabular-nums text-[#475569]">
                                      (Độ tươi {freshness}/100)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </>
                        )}

                        {/* Seller Trust Summary + Admin Quick Toggle */}
                        {(sellerTrust || item.seller_name) && (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-xs">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
                              <span className="inline-flex items-center gap-1.5 font-bold text-[#14532D]">
                                <Store className="h-3.5 w-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                                <span>{item.seller_name || `Nhà vườn ${item.seller_id}`}</span>
                              </span>
                              {sellerTrust && (
                                <>
                                  <span className="text-[#475569] tabular-nums">
                                    Uy tín:{' '}
                                    <strong
                                      className={
                                        Number(sellerTrust.trust_score ?? 100) < 70
                                          ? 'text-[#DC2626]'
                                          : 'text-[#15803D]'
                                      }
                                    >
                                      {Number(sellerTrust.trust_score ?? 100)}/100
                                    </strong>
                                  </span>
                                  <span className="text-[#475569] tabular-nums">
                                    Vi phạm sai hạng:{' '}
                                    <strong
                                      className={
                                        Number(sellerTrust.mismatch_strikes ?? 0) > 0
                                          ? 'text-[#DC2626]'
                                          : 'text-[#14532D]'
                                      }
                                    >
                                      {Number(sellerTrust.mismatch_strikes ?? 0)} vụ
                                    </strong>
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                      isRevoked
                                        ? 'border-red-300 bg-red-50 text-[#DC2626]'
                                        : 'border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D]'
                                    }`}
                                  >
                                    {isRevoked ? (
                                      <>
                                        <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                                        Đang bị khóa tự duyệt AI
                                      </>
                                    ) : (
                                      <>
                                        <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                                        Tự duyệt AI đang bật
                                      </>
                                    )}
                                  </span>
                                </>
                              )}
                            </div>

                            {item.seller_id && sellerTrust && (
                              <button
                                type="button"
                                onClick={() => openAutoApprovalModal(item)}
                                className={`cursor-pointer inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                                  isRevoked
                                    ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7]'
                                    : 'border-red-300 bg-white text-[#DC2626] hover:bg-red-50'
                                }`}
                              >
                                {isRevoked ? (
                                  <>
                                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                                    Khôi phục quyền tự duyệt AI
                                  </>
                                ) : (
                                  <>
                                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                    Tạm khóa tự duyệt AI
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {item.status === 'pending' ? (
                    <form
                      className="space-y-3 pt-1"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const text = String(
                          new FormData(event.currentTarget).get('resolution') || ''
                        ).trim();
                        if (!text) return;
                        const submitterAction = event.nativeEvent?.submitter?.value;
                        const isAiQuality = item.target_type === 'ai_quality';
                        const payload = isAiQuality
                          ? { text, confirm_mismatch: submitterAction === 'confirm_mismatch' }
                          : text;
                        update(async () => {
                          await communityAPI.resolve(item.id, payload);
                          toast.success(
                            isAiQuality && submitterAction === 'confirm_mismatch'
                              ? 'Đã xác nhận giao sai hạng & ghi nhận vi phạm cho nhà vườn'
                              : 'Đã ghi nhận kết quả xử lý báo cáo'
                          );
                        });
                      }}
                    >
                      <label className="block space-y-1.5">
                        <span className="block text-xs font-bold text-[#14532D]">
                          Kết quả xử lý
                        </span>
                        <textarea
                          name="resolution"
                          required
                          maxLength={2000}
                          placeholder="Ghi rõ biện pháp xử lý của quản trị viên…"
                          className={inputClass}
                        />
                      </label>

                      {item.target_type === 'ai_quality' ? (
                        <div className="space-y-2">
                          <p className="text-[11px] text-[#475569]">
                            Xác nhận vi phạm sẽ cộng 1 vụ giao sai hạng và trừ điểm uy tín của nhà vườn; khi đạt đủ 2 vụ, hệ thống tự động khóa quyền tự duyệt AI.
                          </p>
                          <div className="flex flex-wrap gap-2.5">
                            <button
                              type="submit"
                              name="action"
                              value="confirm_mismatch"
                              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors duration-200 hover:bg-[#B91C1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626]"
                            >
                              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                              Xác nhận giao sai hạng &amp; Ghi nhận vi phạm
                            </button>
                            <button
                              type="submit"
                              name="action"
                              value="resolve_only"
                              className={secondaryLeafButton}
                            >
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              Giải quyết (Không ghi nhận sai hạng)
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2.5">
                          <button type="submit" className={primaryLeafButton}>
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Giải quyết
                          </button>
                          {item.target_type === 'review' && (
                            <button
                              type="button"
                              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 text-xs font-bold text-[#DC2626] transition-colors duration-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-[#15803D]"
                              onClick={() =>
                                update(async () => {
                                  await communityAPI.moderateReview(item.target_id, false);
                                  toast.success('Đã ẩn đánh giá vi phạm');
                                })
                              }
                            >
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                              Ẩn đánh giá
                            </button>
                          )}
                        </div>
                      )}
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#15803D]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Đã xử lý: {item.resolution}</span>
                    </div>
                  )}
                </div>
              );
            })()}
          </li>
        ))}
      </ul>

      {/* Evidence Image Lightbox Modal */}
      {evidenceModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-evidence-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={closeEvidenceModal}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#BBF7D0] bg-[#F0FDF4] px-5 py-3.5">
              <div className="min-w-0">
                <h2
                  id="report-evidence-dialog-title"
                  className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D] truncate"
                >
                  Ảnh bằng chứng thực nhận · {evidenceModal.title}
                </h2>
                {(evidenceModal.claimedGrade || evidenceModal.deliveredGrade) && (
                  <p className="text-xs text-[#475569] mt-0.5">
                    Cam kết: <strong className="text-[#14532D]">{evidenceModal.claimedGrade || '—'}</strong>
                    {' · '}
                    AI chấm thực nhận:{' '}
                    <strong className="text-[#DC2626]">{evidenceModal.deliveredGrade || '—'}</strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeEvidenceModal}
                aria-label="Đóng ảnh bằng chứng"
                className="cursor-pointer rounded-lg p-1.5 text-[#475569] transition-colors hover:bg-white hover:text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 flex items-center justify-center bg-[#F0FDF4]/40 min-h-60">
              {evidenceModal.loading ? (
                <div role="status" className="flex items-center gap-2.5 text-sm font-semibold text-[#15803D]">
                  <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>Đang tải ảnh bằng chứng…</span>
                </div>
              ) : evidenceModal.error ? (
                <p
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#DC2626]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{evidenceModal.error}</span>
                </p>
              ) : (
                <img
                  src={evidenceModal.url}
                  alt={`Ảnh bằng chứng khách hàng gửi cho ${evidenceModal.title}`}
                  className="max-h-[65vh] w-auto rounded-xl border border-[#BBF7D0] object-contain bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Seller AI Auto-Approval Toggle Modal */}
      {autoApprovalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="seller-auto-approval-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => {
            if (!autoApprovalBusy) setAutoApprovalModal(null);
          }}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#BBF7D0] bg-[#F0FDF4] px-5 py-3.5">
              <h2
                id="seller-auto-approval-dialog-title"
                className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]"
              >
                {autoApprovalModal.nextRevoked
                  ? 'Tạm khóa quyền tự duyệt AI'
                  : 'Khôi phục quyền tự duyệt AI'}
              </h2>
              <button
                type="button"
                disabled={autoApprovalBusy}
                onClick={() => setAutoApprovalModal(null)}
                aria-label="Đóng hộp thoại cập nhật quyền tự duyệt AI"
                className="cursor-pointer rounded-lg p-1.5 text-[#475569] transition-colors hover:bg-white hover:text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-40"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={submitAutoApprovalChange} className="p-5 space-y-4 text-xs">
              <p className="text-[#475569] leading-relaxed">
                Nhà vườn áp dụng:{' '}
                <strong className="text-[#14532D]">{autoApprovalModal.sellerName}</strong>.{' '}
                {autoApprovalModal.nextRevoked
                  ? 'Khi khóa quyền tự duyệt, mọi sản phẩm mới của nhà vườn sẽ phải chờ Quản trị viên duyệt thủ công.'
                  : 'Khi khôi phục, sản phẩm đạt Loại 1 hoặc Loại 2 với độ tươi từ 75/100 sẽ được mở bán tự động trở lại.'}
              </p>

              <label className="block space-y-1.5">
                <span className="block text-xs font-bold text-[#14532D]">
                  Lý do điều chỉnh <span className="text-[#DC2626]">*</span>
                </span>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={500}
                  disabled={autoApprovalBusy}
                  value={autoApprovalReason}
                  onChange={(event) => setAutoApprovalReason(event.target.value)}
                  className={inputClass}
                />
              </label>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={autoApprovalBusy}
                  onClick={() => setAutoApprovalModal(null)}
                  className="cursor-pointer min-h-9 rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={autoApprovalBusy}
                  className={`cursor-pointer inline-flex min-h-9 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 ${
                    autoApprovalModal.nextRevoked
                      ? 'bg-[#DC2626] hover:bg-[#B91C1C] focus-visible:ring-[#DC2626]'
                      : 'bg-[#15803D] hover:bg-[#14532D] focus-visible:ring-[#15803D]'
                  }`}
                >
                  {autoApprovalBusy && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  )}
                  {autoApprovalModal.nextRevoked ? 'Xác nhận tạm khóa' : 'Xác nhận khôi phục'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

const ORDER_STATUS_VI = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  picking: 'Đang chuẩn bị',
  shipping: 'Đang giao',
  delivered: 'Hoàn thành',
  returned: 'Trả hàng',
  cancelled: 'Đã hủy',
};

const BUYER_QUICK_REPLIES = [
  'Nông sản này thu hoạch hôm nào ạ?',
  'Còn hàng gửi giao hôm nay không?',
  'Tư vấn giúp mình cách bảo quản',
];

const SELLER_QUICK_REPLIES = [
  'Vườn đã thu hoạch và đang đóng gói đơn hàng',
  'Đơn dự kiến bàn giao vận chuyển trong hôm nay',
  'Xác nhận giúp vườn khung giờ nhận hàng nhé',
];

function getInitials(name, fallback = 'AX') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function formatChatTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  return sameDay
    ? date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export function Inbox() {
  const user = getUser();
  const [params, setParams] = useSearchParams();
  const paramSeller = params.get('seller');
  const paramBuyer = params.get('buyer');
  const paramProduct = params.get('product');
  const paramOrder = params.get('order');

  const seller =
    paramSeller || (paramBuyer && hasRole(user, 'SELLER') && paramBuyer !== user?.id ? user.id : null);
  const buyer = paramBuyer || (seller ? user?.id : null);

  const [items, setItems] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const [productState, setProductState] = useState({ id: null, data: null });
  const [orderState, setOrderState] = useState({ id: null, data: null });
  const [farmState, setFarmState] = useState({ id: null, data: null });
  const [detachedProductId, setDetachedProductId] = useState(null);
  const [detachedOrderId, setDetachedOrderId] = useState(null);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const markingRef = useRef('');
  const prevThreadMetaRef = useRef({ key: '', count: 0 });

  const isViewingAsBuyer = Boolean(buyer && user?.id && buyer === user.id);

  const refresh = useCallback(
    async (silent = false) => {
      try {
        const query = buyer && seller ? { buyer_id: buyer, seller_id: seller } : undefined;
        const { data } = await communityAPI.messages(query);
        setItems(data.items || []);
        setConversations(data.conversations || []);
        setTotalUnread(Number(data.unread_count || 0));
      } catch (err) {
        if (!silent) toast.error(message(err, 'Không tải được tin nhắn'));
      } finally {
        setLoading(false);
      }
    },
    [buyer, seller]
  );

  useEffect(() => {
    refresh(false);
    const timer = setInterval(() => {
      refresh(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);

  // Fetch attached product context when ?product=... is present
  useEffect(() => {
    if (!paramProduct || detachedProductId === paramProduct) return undefined;
    let active = true;
    productsAPI
      .getById(paramProduct)
      .then(({ data }) => {
        if (active) setProductState({ id: paramProduct, data });
      })
      .catch(() => {
        if (active) setProductState({ id: paramProduct, data: null });
      });
    return () => {
      active = false;
    };
  }, [paramProduct, detachedProductId]);

  // Fetch attached order context when ?order=... is present
  useEffect(() => {
    if (!paramOrder || detachedOrderId === paramOrder) return undefined;
    let active = true;
    ordersAPI
      .getById(paramOrder)
      .then(({ data }) => {
        if (active) setOrderState({ id: paramOrder, data });
      })
      .catch(() => {
        if (active) setOrderState({ id: paramOrder, data: null });
      });
    return () => {
      active = false;
    };
  }, [paramOrder, detachedOrderId]);

  // Fetch seller profile for header when buyer initiates a brand-new chat
  useEffect(() => {
    if (!seller || !isViewingAsBuyer) return undefined;
    let active = true;
    sellersAPI
      .get(seller)
      .then(({ data }) => {
        if (active) setFarmState({ id: seller, data });
      })
      .catch(() => {
        if (active) setFarmState({ id: seller, data: null });
      });
    return () => {
      active = false;
    };
  }, [seller, isViewingAsBuyer]);

  const productContext =
    paramProduct && detachedProductId !== paramProduct && productState.id === paramProduct
      ? productState.data
      : null;
  const orderContext =
    paramOrder && detachedOrderId !== paramOrder && orderState.id === paramOrder
      ? orderState.data
      : null;
  const partnerFarm =
    seller && isViewingAsBuyer && farmState.id === seller ? farmState.data : null;

  const clearProductContext = () => {
    setDetachedProductId(paramProduct);
    setProductState({ id: null, data: null });
  };
  const clearOrderContext = () => {
    setDetachedOrderId(paramOrder);
    setOrderState({ id: null, data: null });
  };

  const thread = items
    .filter((item) => item.buyer_id === buyer && item.seller_id === seller)
    .slice()
    .reverse();

  const activeConv = conversations.find(
    (c) => c.buyer_id === buyer && c.seller_id === seller
  );

  // Auto mark thread as read when viewing unread messages from partner
  useEffect(() => {
    if (!buyer || !seller || !user?.id) return;
    const threadKey = `${buyer}:${seller}`;
    const hasUnreadInItems = items.some(
      (m) =>
        m.buyer_id === buyer &&
        m.seller_id === seller &&
        m.sender_id !== user.id &&
        !m.is_read
    );
    const hasUnread = Boolean((activeConv?.unread_count || 0) > 0 || hasUnreadInItems);
    if (!hasUnread || markingRef.current === threadKey) return;

    markingRef.current = threadKey;
    communityAPI
      .markThreadRead(buyer, seller)
      .then(() => {
        setItems((prev) =>
          prev.map((m) =>
            m.buyer_id === buyer && m.seller_id === seller && m.sender_id !== user.id
              ? { ...m, is_read: true }
              : m
          )
        );
        setConversations((prev) => {
          const next = prev.map((c) =>
            c.buyer_id === buyer && c.seller_id === seller ? { ...c, unread_count: 0 } : c
          );
          setTotalUnread(next.reduce((sum, c) => sum + Number(c.unread_count || 0), 0));
          return next;
        });
        window.dispatchEvent(new Event('agrixanh-messages-read'));
      })
      .catch(() => {})
      .finally(() => {
        if (markingRef.current === threadKey) markingRef.current = '';
      });
  }, [buyer, seller, user?.id, activeConv?.unread_count, items]);

  // Smooth scroll when switching thread or receiving/sending new messages
  useEffect(() => {
    const key = `${buyer || ''}:${seller || ''}`;
    const prev = prevThreadMetaRef.current;
    if (thread.length > 0 && (prev.key !== key || thread.length > prev.count)) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevThreadMetaRef.current = { key, count: thread.length };
  }, [buyer, seller, thread.length]);

  const activeThreadSample = thread[0];
  const partnerName = isViewingAsBuyer
    ? activeConv?.farm_name ||
      activeThreadSample?.farm_name ||
      partnerFarm?.farm_name ||
      activeConv?.seller_name ||
      'Nhà vườn AgriXanh'
    : activeConv?.buyer_name ||
      activeThreadSample?.buyer_name ||
      orderContext?.customer_name ||
      orderContext?.shipping_address?.recipient_name ||
      'Khách hàng AgriXanh';

  const partnerSub = isViewingAsBuyer
    ? activeConv?.farm_region ||
      activeThreadSample?.farm_region ||
      partnerFarm?.region ||
      'Nhà vườn đối tác AgriXanh'
    : 'Người mua trên AgriXanh';

  const partnerAvatarUrl = isViewingAsBuyer
    ? activeConv?.farm_image_url ||
      activeThreadSample?.farm_image_url ||
      partnerFarm?.image_url
    : null;

  const quickReplies = isViewingAsBuyer ? BUYER_QUICK_REPLIES : SELLER_QUICK_REPLIES;

  async function send(event) {
    event?.preventDefault();
    const cleaned = text.trim();
    if (!cleaned || !buyer || !seller || sending) return;
    setSending(true);
    try {
      const payload = {
        buyer_id: buyer,
        seller_id: seller,
        text: cleaned,
      };
      if (productContext?.id) payload.product_id = productContext.id;
      if (orderContext?.id) payload.order_id = orderContext.id;

      await communityAPI.send(payload);
      setText('');
      if (paramProduct || paramOrder) {
        setParams({ buyer, seller }, { replace: true });
      }
      setProductState({ id: null, data: null });
      setOrderState({ id: null, data: null });
      await refresh(true);
      window.dispatchEvent(new Event('agrixanh-messages-read'));
    } catch (err) {
      toast.error(message(err, 'Không gửi được tin nhắn'));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="content space-y-5 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#BBF7D0] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] mb-1">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            Kết nối trực tiếp Nhà vườn &amp; Người mua
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
              Tin nhắn
            </h1>
            {totalUnread > 0 && (
              <span
                role="status"
                aria-atomic="true"
                className="inline-flex items-center rounded-full bg-[#A16207] px-3 py-0.5 text-xs font-bold text-white"
              >
                {totalUnread} tin chưa đọc
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-[310px_1fr] items-start">
        {/* Left Sidebar: Conversations List */}
        <aside
          className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs flex flex-col justify-between space-y-4"
          aria-label="Các cuộc trò chuyện"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#BBF7D0]/60 pb-3">
              <strong className="font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D]">
                Hội thoại ({conversations.length})
              </strong>
              <button
                type="button"
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 text-xs font-bold text-[#15803D] transition-colors duration-200 hover:bg-[#DCFCE7] focus-visible:outline-2 focus-visible:outline-[#15803D]"
                onClick={() => refresh(false)}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Làm mới
              </button>
            </div>

            {loading && conversations.length === 0 && (
              <div className="space-y-2" role="status" aria-label="Đang tải hội thoại">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="h-16 rounded-xl agx-skeleton" />
                ))}
              </div>
            )}

            {!loading && conversations.length === 0 && (
              <div className="py-8 text-center space-y-2">
                <MessageSquare className="mx-auto h-7 w-7 text-[#15803D]/50" aria-hidden="true" />
                <p className="text-xs font-semibold text-[#475569]">Chưa có cuộc trò chuyện.</p>
                <p className="text-[11px] text-[#475569]/80">
                  Mở trang một nhà vườn hoặc đơn hàng để bắt đầu trao đổi.
                </p>
              </div>
            )}

            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-0.5">
              {conversations.map((item) => {
                const asBuyer = item.buyer_id === user?.id;
                const displayName = asBuyer
                  ? item.farm_name || item.seller_name || 'Nhà vườn AgriXanh'
                  : item.buyer_name || 'Khách hàng AgriXanh';
                const avatarUrl = asBuyer ? item.farm_image_url : null;
                const isSelected = item.buyer_id === buyer && item.seller_id === seller;
                const unread = Number(item.unread_count || 0);
                const previewPrefix = item.last_sender_id === user?.id ? 'Bạn: ' : '';

                return (
                  <button
                    key={`${item.buyer_id}:${item.seller_id}`}
                    type="button"
                    onClick={() => setParams({ buyer: item.buyer_id, seller: item.seller_id })}
                    className={`cursor-pointer flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[#15803D] ${
                      isSelected
                        ? 'border-[#15803D] bg-[#F0FDF4] text-[#14532D] shadow-xs'
                        : unread > 0
                          ? 'border-[#A16207]/50 bg-[#FEFCE8]/50 hover:bg-[#F0FDF4]'
                          : 'border-[#BBF7D0]/70 bg-white hover:bg-[#F0FDF4]/60'
                    }`}
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={displayName}
                        className="h-10 w-10 shrink-0 rounded-xl rounded-bl-xs object-cover border border-[#BBF7D0]"
                      />
                    ) : (
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl rounded-bl-xs text-xs font-extrabold ${
                          isSelected
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]'
                        }`}
                      >
                        {getInitials(displayName, asBuyer ? 'NV' : 'KH')}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="block truncate text-xs font-bold text-[#14532D]">
                          {displayName}
                        </strong>
                        {item.last_message_at && (
                          <span className="shrink-0 text-[10px] font-medium text-[#475569] tabular-nums">
                            {formatChatTime(item.last_message_at)}
                          </span>
                        )}
                      </div>
                      {asBuyer && item.farm_region && (
                        <span className="block truncate text-[10px] font-semibold text-[#15803D]">
                          {item.farm_region}
                        </span>
                      )}
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={`block truncate text-[11px] ${
                            unread > 0 ? 'font-bold text-[#14532D]' : 'text-[#475569]'
                          }`}
                        >
                          {previewPrefix}
                          {item.last_message || ''}
                        </span>
                        {unread > 0 && (
                          <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-[#A16207] text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Panel: Chat Window */}
        <div className="rounded-2xl border border-[#BBF7D0] bg-white shadow-xs flex min-h-[520px] flex-col justify-between overflow-hidden">
          {!seller || !buyer ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] mb-3">
                <MessageSquare className="h-7 w-7" aria-hidden="true" />
              </div>
              <p className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                Chọn một cuộc trò chuyện hoặc mở trang nhà vườn để gửi tin nhắn.
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#475569] leading-relaxed">
                Trao đổi trực tiếp với chủ vườn về lịch thu hoạch, quy cách đóng gói và đơn hàng sỉ/lẻ.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#BBF7D0] bg-[#F0FDF4]/80 px-5 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  {partnerAvatarUrl ? (
                    <img
                      src={partnerAvatarUrl}
                      alt={partnerName}
                      className="h-11 w-11 shrink-0 rounded-xl rounded-bl-xs object-cover border border-[#BBF7D0]"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl rounded-bl-xs bg-[#15803D] text-xs font-extrabold text-white">
                      {getInitials(partnerName, isViewingAsBuyer ? 'NV' : 'KH')}
                    </div>
                  )}
                  <div className="min-w-0">
                    <strong className="block truncate font-['Lora',Georgia,serif] text-sm sm:text-base font-bold text-[#14532D]">
                      {partnerName}
                    </strong>
                    <span className="flex items-center gap-1 text-[11px] text-[#15803D] font-semibold truncate">
                      {isViewingAsBuyer && (
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{partnerSub}</span>
                    </span>
                  </div>
                </div>
                {isViewingAsBuyer && (
                  <Link
                    to={`/farms/${encodeURIComponent(seller)}`}
                    className={secondaryLeafButton}
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    Xem gian hàng
                  </Link>
                )}
              </div>

              {/* Message Thread */}
              <ul
                className="flex-1 space-y-3 overflow-y-auto bg-[#F0FDF4]/40 p-5 max-h-[420px]"
                aria-label="Nội dung trò chuyện"
              >
                {thread.length === 0 && (
                  <li className="py-12 text-center text-xs text-[#475569]">
                    Bắt đầu cuộc trò chuyện bằng cách chọn gợi ý hoặc nhập tin nhắn bên dưới.
                  </li>
                )}
                {thread.map((item) => {
                  const isMine = item.sender_id === user?.id;
                  const shortOrderCode = item.order_id
                    ? item.order_id.replace('ord_', '').slice(0, 8).toUpperCase()
                    : '';
                  return (
                    <li
                      key={item.id}
                      className={`flex flex-col ${isMine ? 'items-end text-right' : 'items-start text-left'}`}
                    >
                      <div
                        className={`max-w-[84%] sm:max-w-[72%] space-y-2 rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs ${
                          isMine
                            ? 'rounded-tr-xs bg-[#15803D] text-white'
                            : 'rounded-tl-xs border border-[#BBF7D0] bg-white text-[#14532D]'
                        }`}
                      >
                        {/* Attached Product Mini Card */}
                        {item.product_id && item.product_name && (
                          <Link
                            to={`/products/${encodeURIComponent(item.product_id)}`}
                            className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${
                              isMine
                                ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                                : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]'
                            }`}
                          >
                            {item.product_image_url ? (
                              <img
                                src={item.product_image_url}
                                alt={item.product_name}
                                className="h-11 w-11 shrink-0 rounded-lg object-cover border border-white/30"
                              />
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/80 text-[#15803D]">
                                <Sprout className="h-5 w-5" aria-hidden="true" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <span
                                className={`block text-[10px] font-bold ${
                                  isMine ? 'text-[#BBF7D0]' : 'text-[#15803D]'
                                }`}
                              >
                                Sản phẩm đính kèm
                              </span>
                              <strong className="block truncate text-xs font-bold">
                                {item.product_name}
                              </strong>
                              {item.product_price != null && (
                                <span className="block text-[11px] font-extrabold tabular-nums">
                                  {Number(item.product_price).toLocaleString('vi-VN')} ₫
                                  {item.product_unit ? ` / ${item.product_unit}` : ''}
                                </span>
                              )}
                            </div>
                          </Link>
                        )}

                        {/* Attached Order Mini Card */}
                        {item.order_id && (item.order_status || item.order_total != null) && (
                          <div
                            className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left ${
                              isMine
                                ? 'border-white/25 bg-white/10 text-white'
                                : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]'
                            }`}
                          >
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                isMine ? 'bg-white/20 text-white' : 'bg-white text-[#15803D]'
                              }`}
                            >
                              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1 text-xs">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-[10px] font-bold ${
                                    isMine ? 'text-[#BBF7D0]' : 'text-[#15803D]'
                                  }`}
                                >
                                  Đơn hàng #{shortOrderCode}
                                </span>
                                {item.order_status && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      isMine
                                        ? 'bg-white/20 text-white'
                                        : 'bg-white text-[#14532D] border border-[#BBF7D0]'
                                    }`}
                                  >
                                    {ORDER_STATUS_VI[item.order_status] || item.order_status}
                                  </span>
                                )}
                              </div>
                              {item.order_total != null && (
                                <strong className="block text-xs font-extrabold tabular-nums mt-0.5">
                                  Tổng tiền: {Number(item.order_total).toLocaleString('vi-VN')} ₫
                                </strong>
                              )}
                            </div>
                          </div>
                        )}

                        <p className="whitespace-pre-wrap break-words text-left">{item.body}</p>
                      </div>

                      <div className="mt-1 flex items-center gap-1 text-[10px] text-[#475569]">
                        {item.created_at && (
                          <time>
                            {new Date(item.created_at).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </time>
                        )}
                        {isMine && (
                          <span
                            className={item.is_read ? 'text-[#15803D]' : 'text-[#475569]/70'}
                            title={item.is_read ? 'Đã xem' : 'Đã gửi'}
                          >
                            {item.is_read ? (
                              <CheckCheck className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Check className="h-3 w-3" aria-hidden="true" />
                            )}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
                <li ref={messagesEndRef} aria-hidden="true" />
              </ul>

              {/* Context Banners + Quick Replies + Chat Input Bar */}
              <form
                onSubmit={send}
                className="border-t border-[#BBF7D0] bg-white p-4 space-y-3"
              >
                {/* Product Context Banner */}
                {productContext && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {productContext.image_url ? (
                        <img
                          src={productContext.image_url}
                          alt={productContext.name}
                          className="h-11 w-11 shrink-0 rounded-lg object-cover border border-[#BBF7D0]"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-[#15803D] border border-[#BBF7D0]">
                          <Sprout className="h-5 w-5" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="block text-[10px] font-bold text-[#15803D]">
                          Ngữ cảnh sản phẩm đính kèm
                        </span>
                        <strong className="block truncate text-xs font-bold text-[#14532D]">
                          {productContext.name}
                        </strong>
                        <span className="text-[11px] font-bold text-[#A16207] tabular-nums">
                          {Number(productContext.price || 0).toLocaleString('vi-VN')} ₫ /{' '}
                          {productContext.unit || 'kg'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearProductContext}
                      aria-label="Gỡ đính kèm sản phẩm"
                      className="cursor-pointer rounded-lg p-1.5 text-[#475569] hover:bg-white hover:text-[#DC2626] transition-colors"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Order Context Banner */}
                {orderContext && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#15803D] border border-[#BBF7D0]">
                        <Package className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 text-xs">
                        <span className="block text-[10px] font-bold text-[#15803D]">
                          Ngữ cảnh đơn hàng đính kèm
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="font-mono text-[#14532D]">
                            #{(orderContext.id || '').replace('ord_', '').slice(0, 8).toUpperCase()}
                          </strong>
                          <span className="rounded-full bg-white border border-[#BBF7D0] px-2 py-0.5 text-[10px] font-bold text-[#14532D]">
                            {orderContext.status_label ||
                              ORDER_STATUS_VI[orderContext.order_status] ||
                              orderContext.order_status}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-[#A16207] tabular-nums">
                          Tổng đơn: {Number(orderContext.total_amount || 0).toLocaleString('vi-VN')} ₫
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearOrderContext}
                      aria-label="Gỡ đính kèm đơn hàng"
                      className="cursor-pointer rounded-lg p-1.5 text-[#475569] hover:bg-white hover:text-[#DC2626] transition-colors"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Quick Reply Chips */}
                <div className="flex flex-wrap items-center gap-1.5" aria-label="Gợi ý câu hỏi nhanh">
                  {quickReplies.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        setText(suggestion);
                        inputRef.current?.focus();
                      }}
                      className="cursor-pointer rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-[11px] font-semibold text-[#14532D] transition-colors duration-200 hover:border-[#15803D] hover:bg-[#DCFCE7] focus-visible:outline-2 focus-visible:outline-[#15803D]"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>

                <label className="block">
                  <span className="sr-only">Tin nhắn</span>
                  <textarea
                    ref={inputRef}
                    name="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    maxLength={2000}
                    rows={2}
                    placeholder="Nhập nội dung tin nhắn gửi tới đối tác…"
                    className={inputClass}
                  />
                </label>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#475569]">
                    Nhấn Enter để gửi, Shift + Enter để xuống dòng
                  </span>
                  <button
                    type="submit"
                    disabled={!text.trim() || sending}
                    className={primaryGoldButton}
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {sending ? 'Đang gửi…' : 'Gửi tin nhắn'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export function ProductReviews({ product }) {
  return <ProductReviewsView product={product} onReport={(id) => reportTarget('review', id)} />;
}

const contentLabels = { banner: 'Banner', article: 'Bài viết', announcement: 'Thông báo' };

const contentPlacementHints = {
  banner: 'Hiển thị tại Banner Chiến dịch nổi bật trên Trang chủ (/) và đầu trang Tin tức (/news)',
  article: 'Hiển thị tại mục Tin tức (/news) và khu vực Bản tin Mùa vụ trên Trang chủ (/)',
  announcement: 'Gửi thông báo tới toàn bộ tài khoản và ghim đầu trang Tin tức (/news)',
};

const contentTargetPaths = {
  banner: { to: '/', label: 'Trang chủ (/)' },
  article: { to: '/news', label: 'Trang Tin tức (/news)' },
  announcement: { to: '/news', label: 'Đầu trang Tin tức (/news)' },
};

function ContentEditorForm({ selected, onSubmit, onCancel, saving }) {
  const [kind, setKind] = useState(selected?.kind || 'article');
  const [imageUrl, setImageUrl] = useState(selected?.image_url || '');
  const [previewError, setPreviewError] = useState(false);

  const trimmedPreview = imageUrl.trim();

  return (
    <form
      className="rounded-2xl border border-[#BBF7D0] bg-gradient-to-br from-white to-[#F0FDF4] p-5 sm:p-6 shadow-xs space-y-4"
      onSubmit={onSubmit}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BBF7D0]/60 pb-3">
        <h2 className="font-['Lora',Georgia,serif] text-base sm:text-lg font-bold text-[#14532D]">
          {selected ? `Chỉnh sửa: ${selected.title}` : 'Soạn thảo bài viết / banner / thông báo mới'}
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-white px-3 py-1 text-[11px] font-semibold text-[#15803D]">
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{contentTargetPaths[kind]?.label}</span>
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="block text-xs font-bold text-[#14532D]">Loại nội dung</span>
          <select
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className={`${inputClass} cursor-pointer`}
          >
            {Object.entries(contentLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5 sm:col-span-2">
          <span className="block text-xs font-bold text-[#14532D]">Tiêu đề</span>
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={selected?.title || ''}
            placeholder="Nhập tiêu đề banner, bài viết hoặc thông báo…"
            className={inputClass}
          />
        </label>
      </div>

      {/* Placement Hint */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs text-[#14532D]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
        <div>
          <strong className="font-bold text-[#15803D]">Vị trí hiển thị: </strong>
          <span>{contentPlacementHints[kind]}</span>
        </div>
      </div>

      <label className="block space-y-1.5">
        <span className="block text-xs font-bold text-[#14532D]">Nội dung</span>
        <textarea
          name="body"
          required
          maxLength={8000}
          rows={4}
          defaultValue={selected?.body || ''}
          placeholder="Nhập nội dung chi tiết cho bài viết, mô tả chiến dịch banner hoặc thông báo sàn…"
          className={inputClass}
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2 items-start">
        <div className="space-y-2.5">
          <label className="block space-y-1.5">
            <span className="block text-xs font-bold text-[#14532D]">URL hình ảnh (tùy chọn)</span>
            <input
              type="url"
              name="image_url"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setPreviewError(false);
              }}
              placeholder="https://images.unsplash.com/..."
              className={inputClass}
            />
          </label>

          <label className="flex items-center gap-2.5 pt-1 text-sm font-bold text-[#14532D] cursor-pointer">
            <input
              name="published"
              type="checkbox"
              defaultChecked={selected ? Boolean(selected.published) : true}
              className="h-4 w-4 cursor-pointer rounded border-[#BBF7D0] accent-[#15803D]"
            />
            <span>Công khai (Hiển thị ngay trên sàn)</span>
          </label>
        </div>

        {/* Live Image Preview */}
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
            <ImageIcon className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            <span>Xem trước hình ảnh</span>
          </span>
          {trimmedPreview ? (
            previewError ? (
              <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-amber-300 bg-amber-50/70 px-4 text-center text-xs font-semibold text-[#A16207]">
                Không thể tải ảnh từ đường dẫn này. Kiểm tra lại URL hình ảnh.
              </div>
            ) : (
              <div className="h-36 w-full overflow-hidden rounded-xl border border-[#BBF7D0] bg-white">
                <img
                  src={trimmedPreview}
                  alt="Xem trước hình ảnh nội dung"
                  onError={() => setPreviewError(true)}
                  className="h-full w-full object-cover"
                />
              </div>
            )
          ) : (
            <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[#BBF7D0] bg-white/70 px-4 text-center text-xs text-[#475569]">
              Dán URL hình ảnh để xem trước giao diện banner hoặc ảnh bìa bài viết.
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button disabled={saving} className={primaryGoldButton}>
          {saving ? 'Đang lưu…' : selected ? 'Lưu chỉnh sửa' : 'Đăng nội dung'}
        </button>
        {selected && (
          <button
            className={secondaryLeafButton}
            type="button"
            disabled={saving}
            onClick={onCancel}
          >
            Hủy chỉnh sửa
          </button>
        )}
      </div>
    </form>
  );
}

export function News({ manage = false }) {
  const [items, setItems] = useState(null);
  const [selected, setSelected] = useState(null);
  const [readingItem, setReadingItem] = useState(null);
  const [kindFilter, setKindFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [bannerIndex, setBannerIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [error, setError] = useState('');
  const formContainerRef = useRef(null);

  const reload = useCallback(
    () => (manage ? contentAPI.manage() : contentAPI.list()).then(({ data }) => setItems(data.items)),
    [manage]
  );

  useEffect(() => {
    reload().catch(() => setError('Không tải được nội dung'));
  }, [reload]);

  useEffect(() => {
    if (!readingItem) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setReadingItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readingItem]);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setSaving(true);
    setError('');
    try {
      await contentAPI.save(selected?.id, {
        ...data,
        published: data.published === 'on',
        image_url: data.image_url?.trim() || null,
      });
      form.reset();
      setSelected(null);
      await reload();
      toast.success(selected ? 'Đã lưu chỉnh sửa nội dung' : 'Đã tạo nội dung mới');
    } catch (err) {
      setError(message(err, 'Không thể lưu nội dung'));
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(item) {
    setTogglingId(item.id);
    setError('');
    try {
      const nextPublished = !item.published;
      await contentAPI.setPublished(item.id, nextPublished);
      await reload();
      toast.success(nextPublished ? 'Đã công khai nội dung trên sàn' : 'Đã ẩn nội dung về bản nháp');
    } catch (err) {
      toast.error(message(err, 'Không thể cập nhật trạng thái công khai'));
    } finally {
      setTogglingId(null);
    }
  }

  const allItems = Array.isArray(items) ? items : [];
  const kindCounts = {
    all: allItems.length,
    banner: allItems.filter((i) => i.kind === 'banner').length,
    article: allItems.filter((i) => i.kind === 'article').length,
    announcement: allItems.filter((i) => i.kind === 'announcement').length,
  };
  const statusCounts = {
    all: allItems.length,
    published: allItems.filter((i) => Boolean(i.published)).length,
    draft: allItems.filter((i) => !i.published).length,
  };

  const filteredItems = allItems.filter((item) => {
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    if (manage) {
      if (statusFilter === 'published' && !item.published) return false;
      if (statusFilter === 'draft' && item.published) return false;
    }
    return true;
  });

  // Public structured zones (used when !manage && kindFilter === 'all')
  const publicBanners = !manage ? allItems.filter((i) => i.kind === 'banner') : [];
  const publicAnnouncements = !manage ? allItems.filter((i) => i.kind === 'announcement') : [];
  const publicArticles = !manage ? allItems.filter((i) => i.kind === 'article') : [];
  const activeBanner =
    publicBanners.length > 0 ? publicBanners[bannerIndex % publicBanners.length] : null;

  const getBadgeMeta = (kind) => {
    if (kind === 'announcement') {
      return { style: 'bg-amber-50 text-[#A16207] border-amber-200', Icon: Megaphone };
    }
    if (kind === 'banner') {
      return { style: 'bg-[#14532D] text-white border-[#14532D]', Icon: Sparkles };
    }
    return { style: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]', Icon: Newspaper };
  };

  const renderContentCard = (item, idx, listLength) => {
    const isLead = !manage && idx === 0 && listLength >= 2;
    const { style: badgeStyle, Icon: BadgeIcon } = getBadgeMeta(item.kind);
    const targetInfo = contentTargetPaths[item.kind] || contentTargetPaths.article;

    return (
      <article
        className={`rounded-2xl border border-[#BBF7D0] bg-white shadow-xs flex flex-col justify-between overflow-hidden transition-colors duration-200 hover:border-[#15803D] ${
          isLead ? 'md:col-span-2' : ''
        }`}
        key={item.id}
      >
        <div className={isLead && item.image_url ? 'grid md:grid-cols-[1.1fr_1fr]' : ''}>
          {item.image_url && (
            <div className={`${isLead ? 'h-64 md:h-full' : 'h-52'} w-full overflow-hidden bg-[#F0FDF4]`}>
              <img
                className="h-full w-full object-cover"
                src={item.image_url}
                alt={item.title}
                loading="lazy"
              />
            </div>
          )}

          <div className="space-y-3 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${badgeStyle}`}
              >
                <BadgeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {contentLabels[item.kind] || 'Bài viết'}
              </span>

              {manage ? (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    item.published
                      ? 'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]'
                      : 'bg-slate-100 text-[#475569] border border-slate-200'
                  }`}
                >
                  {item.published ? 'Đang công khai' : 'Bản nháp'}
                </span>
              ) : (
                item.updated_at && (
                  <time className="text-xs text-[#475569]">
                    {new Date(item.updated_at).toLocaleDateString('vi-VN')}
                  </time>
                )
              )}
            </div>

            <h2 className="font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#14532D] leading-snug">
              {item.title}
            </h2>
            <p className="max-w-[70ch] whitespace-pre-line text-sm text-[#475569] leading-relaxed line-clamp-4">
              {item.body}
            </p>

            {manage ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BBF7D0]/80 bg-[#F0FDF4]/70 px-3 py-2 text-xs">
                <span className="text-[#475569]">
                  Hiển thị tại: <strong className="text-[#14532D]">{targetInfo.label}</strong>
                </span>
                <Link
                  to={targetInfo.to}
                  className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#15803D] hover:underline focus-visible:outline-2 focus-visible:outline-[#15803D]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xem tại vị trí hiển thị</span>
                </Link>
              </div>
            ) : (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setReadingItem(item)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#15803D] hover:text-[#14532D] focus-visible:outline-2 focus-visible:outline-[#15803D]"
                >
                  <span>Đọc toàn văn</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        {manage && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#BBF7D0]/60 bg-[#F0FDF4]/50 px-6 py-3.5">
            <button
              type="button"
              disabled={togglingId === item.id}
              onClick={() => togglePublished(item)}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50 ${
                item.published
                  ? 'border-amber-300 bg-amber-50 text-[#A16207] hover:bg-amber-100'
                  : 'border-[#15803D] bg-[#15803D] text-white hover:bg-[#14532D]'
              }`}
            >
              {item.published ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ẩn về nháp</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Công khai ngay</span>
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={secondaryLeafButton}
                onClick={() => {
                  setSelected(item);
                  formContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                Chỉnh sửa
              </button>
              <button
                type="button"
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 text-xs font-bold text-[#DC2626] transition-colors duration-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-[#15803D]"
                onClick={async () => {
                  if (!window.confirm('Xóa nội dung này?')) return;
                  try {
                    await contentAPI.remove(item.id);
                    await reload();
                    toast.success('Đã xóa nội dung');
                  } catch {
                    setError('Không thể xóa nội dung');
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Xóa
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <section className="content space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#BBF7D0] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] mb-1">
            <Newspaper className="h-4 w-4" aria-hidden="true" />
            Bản tin Mùa vụ &amp; Thông báo Sàn
          </span>
          <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            {manage ? 'Quản lý nội dung' : 'Tin tức AgriXanh'}
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            {manage
              ? 'Đăng tải banner chiến dịch trang chủ, bản tin mùa vụ và thông báo vận hành tới toàn sàn.'
              : 'Cập nhật kiến thức bảo quản nông sản sạch, câu chuyện nhà vườn và thông báo vận hành.'}
          </p>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {manage && (
        <div ref={formContainerRef}>
          <ContentEditorForm
            key={selected?.id || 'new'}
            selected={selected}
            onSubmit={save}
            onCancel={() => setSelected(null)}
            saving={saving}
          />
        </div>
      )}

      {/* Filter Bars */}
      {items && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Lọc theo loại nội dung"
            className="flex flex-wrap items-center gap-2"
          >
            {[
              { id: 'all', label: 'Tất cả', count: kindCounts.all },
              { id: 'banner', label: 'Banner', count: kindCounts.banner },
              { id: 'article', label: 'Bài viết', count: kindCounts.article },
              { id: 'announcement', label: 'Thông báo', count: kindCounts.announcement },
            ].map((tab) => {
              const active = kindFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setKindFilter(tab.id)}
                  className={`cursor-pointer inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
                    active
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[#F0FDF4] text-[#15803D]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {manage && (
            <div
              role="group"
              aria-label="Lọc theo trạng thái hiển thị"
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#BBF7D0] bg-white p-1"
            >
              {[
                { id: 'all', label: 'Tất cả', count: statusCounts.all },
                { id: 'published', label: 'Đang công khai', count: statusCounts.published },
                { id: 'draft', label: 'Bản nháp', count: statusCounts.draft },
              ].map((st) => {
                const active = statusFilter === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors duration-150 ${
                      active
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#475569] hover:bg-[#F0FDF4] hover:text-[#14532D]'
                    }`}
                  >
                    <span>{st.label}</span>
                    <span className="tabular-nums opacity-80">({st.count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!items && !error && (
        <div
          role="status"
          className="rounded-2xl border border-[#BBF7D0] bg-white p-6 flex items-center gap-3 text-sm text-[#475569]"
        >
          <Clock className="h-4 w-4 animate-spin text-[#15803D]" aria-hidden="true" />
          <span>Đang tải…</span>
        </div>
      )}

      {items && filteredItems.length === 0 && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white flex flex-col items-center justify-center py-12 px-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] mb-3">
            <Newspaper className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
            {allItems.length === 0
              ? 'Chưa có nội dung nào được đăng tải.'
              : 'Không có nội dung phù hợp với bộ lọc hiện tại.'}
          </p>
          {(kindFilter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setKindFilter('all');
                setStatusFilter('all');
              }}
              className={`${secondaryLeafButton} mt-4`}
            >
              Xem tất cả nội dung
            </button>
          )}
        </div>
      )}

      {/* Public /news Structured View (when kindFilter === 'all') */}
      {!manage && items && kindFilter === 'all' && allItems.length > 0 && (
        <div className="space-y-8">
          {/* 1. Featured Campaign Banner Carousel */}
          {activeBanner && (
            <section
              aria-label="Banner chiến dịch nổi bật"
              className="relative overflow-hidden rounded-3xl border border-[#BBF7D0] bg-[#14532D] text-white shadow-sm"
            >
              <div className="grid md:grid-cols-12">
                {activeBanner.image_url && (
                  <div className="relative h-60 md:h-auto md:min-h-[300px] md:col-span-5 bg-[#15803D]/30">
                    <img
                      src={activeBanner.image_url}
                      alt={activeBanner.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div
                  className={`p-6 sm:p-8 flex flex-col justify-between gap-4 ${
                    activeBanner.image_url ? 'md:col-span-7' : 'md:col-span-12'
                  }`}
                >
                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-xs font-bold text-[#DCFCE7]">
                      <Sparkles className="h-3.5 w-3.5 text-[#86EFAC]" aria-hidden="true" />
                      <span>Chiến dịch nổi bật</span>
                    </span>
                    <h2 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold leading-snug text-white">
                      {activeBanner.title}
                    </h2>
                    <p className="max-w-[65ch] text-sm text-white/90 leading-relaxed line-clamp-3 whitespace-pre-line">
                      {activeBanner.body}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setReadingItem(activeBanner)}
                        className="cursor-pointer inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#A16207] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#854D0E] focus-visible:outline-2 focus-visible:outline-white"
                      >
                        <span>Xem chi tiết chiến dịch</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <Link
                        to="/products"
                        className="cursor-pointer inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-white/20"
                      >
                        <Sprout className="h-4 w-4" aria-hidden="true" />
                        <span>Khám phá nông sản</span>
                      </Link>
                    </div>

                    {publicBanners.length > 1 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setBannerIndex((prev) => (prev - 1 + publicBanners.length) % publicBanners.length)
                          }
                          aria-label="Banner trước"
                          className="cursor-pointer grid h-9 w-9 place-items-center rounded-xl border border-white/25 bg-white/10 text-white hover:bg-white/20 transition-colors"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <span className="text-xs font-bold tabular-nums text-white/90">
                          {(bannerIndex % publicBanners.length) + 1}/{publicBanners.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setBannerIndex((prev) => (prev + 1) % publicBanners.length)}
                          aria-label="Banner tiếp theo"
                          className="cursor-pointer grid h-9 w-9 place-items-center rounded-xl border border-white/25 bg-white/10 text-white hover:bg-white/20 transition-colors"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 2. Platform Announcements Strip */}
          {publicAnnouncements.length > 0 && (
            <section
              aria-label="Thông báo từ sàn AgriXanh"
              className="rounded-2xl border border-amber-300 bg-[#FEFCE8] p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#A16207]">
                <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Thông báo quan trọng từ AgriXanh</span>
              </div>
              <ul className="divide-y divide-amber-200/80">
                {publicAnnouncements.map((ann) => (
                  <li key={ann.id} className="py-2.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setReadingItem(ann)}
                      className="group flex w-full cursor-pointer items-start justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-[#15803D] rounded-lg"
                    >
                      <div className="min-w-0">
                        <strong className="block text-sm font-bold text-[#14532D] group-hover:text-[#15803D] transition-colors">
                          {ann.title}
                        </strong>
                        <p className="mt-0.5 text-xs text-[#475569] line-clamp-2">{ann.body}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#A16207]">
                        <span>Chi tiết</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 3. Articles Editorial Grid */}
          {publicArticles.length > 0 && (
            <section aria-label="Bản tin mùa vụ và bài viết" className="space-y-4">
              <h2 className="font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D]">
                Bài viết &amp; Cẩm nang nông sản
              </h2>
              <div className="grid gap-6 md:grid-cols-2">
                {publicArticles.map((item, idx) => renderContentCard(item, idx, publicArticles.length))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Manage Mode OR Filtered Public View */}
      {(manage || kindFilter !== 'all') && filteredItems.length > 0 && (
        <div className="grid gap-6 md:grid-cols-2">
          {filteredItems.map((item, idx) => renderContentCard(item, idx, filteredItems.length))}
        </div>
      )}

      {/* Full Article Reading Modal */}
      {readingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="agx-news-modal-title"
          onClick={() => setReadingItem(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#BBF7D0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {readingItem.image_url && (
              <div className="h-56 sm:h-64 w-full overflow-hidden bg-[#F0FDF4]">
                <img
                  src={readingItem.image_url}
                  alt={readingItem.title}
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-xs font-bold text-[#15803D]">
                    {contentLabels[readingItem.kind] || 'Bài viết'}
                  </span>
                  {readingItem.updated_at && (
                    <time className="text-xs text-[#475569]">
                      Cập nhật: {new Date(readingItem.updated_at).toLocaleDateString('vi-VN')}
                    </time>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setReadingItem(null)}
                  aria-label="Đóng cửa sổ đọc bài viết"
                  className="cursor-pointer grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D] transition-colors hover:bg-[#DCFCE7] focus-visible:outline-2 focus-visible:outline-[#15803D]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <h2
                id="agx-news-modal-title"
                className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] leading-snug"
              >
                {readingItem.title}
              </h2>

              <div className="border-t border-[#BBF7D0]/70 pt-4 text-sm sm:text-[15px] text-[#14532D]/90 leading-relaxed whitespace-pre-line max-w-[70ch]">
                {readingItem.body}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#BBF7D0]/70 pt-4">
                <Link
                  to="/products"
                  onClick={() => setReadingItem(null)}
                  className={primaryLeafButton}
                >
                  <Sprout className="h-4 w-4" aria-hidden="true" />
                  <span>Khám phá nông sản sạch</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setReadingItem(null)}
                  className={secondaryLeafButton}
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function Settlement({ manage = false }) {
  const [data, setData] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [payingId, setPayingId] = useState(null);
  const [payoutRef, setPayoutRef] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      (manage ? financeAPI.withdrawals() : financeAPI.settlement()).then(({ data: summary }) =>
        setData(summary)
      ),
    [manage]
  );

  useEffect(() => {
    load().catch(() => setError('Không tải được dữ liệu đối soát'));
  }, [load]);

  async function run(operation, successText) {
    setBusy(true);
    setError('');
    try {
      await operation();
      await load();
      if (successText) toast.success(successText);
    } catch (err) {
      setError(message(err, 'Không thể cập nhật đối soát'));
    } finally {
      setBusy(false);
    }
  }

  const allItems = Array.isArray(data?.items) ? data.items : [];
  const statusCounts = {
    all: allItems.length,
    pending: allItems.filter((i) => i.status === 'pending').length,
    paid: allItems.filter((i) => i.status === 'paid').length,
    rejected: allItems.filter((i) => i.status === 'rejected').length,
  };
  const filteredItems = allItems.filter((i) => (statusFilter === 'all' ? true : i.status === statusFilter));

  const pendingTotal =
    allItems
      .filter((i) => i.status === 'pending')
      .reduce((acc, cur) => acc + Number(cur.amount || 0), 0) || 0;

  return (
    <section className="content space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#BBF7D0] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] mb-1">
            <Wallet className="h-4 w-4" aria-hidden="true" />
            Tài chính &amp; Thanh quyết toán minh bạch
          </span>
          <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            {manage ? 'Hoa hồng và xét duyệt rút tiền' : 'Đối soát gian hàng'}
          </h1>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {!data && !error && (
        <div
          role="status"
          className="rounded-2xl border border-[#BBF7D0] bg-white p-6 flex items-center gap-3 text-sm text-[#475569]"
        >
          <Clock className="h-4 w-4 animate-spin text-[#15803D]" aria-hidden="true" />
          <span>Đang tải đối soát…</span>
        </div>
      )}

      {data && (
        <>
          {/* KPI Cards */}
          {!manage ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#475569]">Doanh thu ròng</span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-3 font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
                  {data.earned.toLocaleString('vi-VN')} ₫
                </p>
                <p className="mt-1 text-xs text-[#475569]">Tổng thu sau khấu trừ phí sàn</p>
              </div>

              <div className="rounded-2xl border border-[#15803D] bg-gradient-to-br from-[#14532D] to-[#15803D] p-5 text-white shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#BBF7D0]">Số dư khả dụng</span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white">
                    <Wallet className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <strong className="mt-3 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums">
                  {Math.max(0, data.available).toLocaleString('vi-VN')} ₫
                </strong>
                <span className="mt-1 block text-xs text-[#F0FDF4]/90">
                  Sẵn sàng tạo lệnh rút về tài khoản
                </span>
              </div>

              <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#475569]">Đang chờ giải ngân</span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-[#A16207]">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-3 font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
                  {pendingTotal.toLocaleString('vi-VN')} ₫
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  {statusCounts.pending} lệnh đang chờ duyệt
                </p>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#15803D]">Mức phí vận hành sàn</span>
                  <Percent className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
                </div>
                <p className="mt-2 font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
                  {data.percent}%
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  Áp dụng tự động trên các đơn hàng giao thành công
                </p>
              </div>
              <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#475569]">Yêu cầu rút tiền chờ duyệt</span>
                  <Clock className="h-5 w-5 text-[#A16207]" aria-hidden="true" />
                </div>
                <p className="mt-2 font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
                  {pendingTotal.toLocaleString('vi-VN')} ₫
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  {statusCounts.pending} yêu cầu đang chờ trong tổng số {allItems.length} lịch sử
                </p>
              </div>
            </div>
          )}

          {/* Action Form */}
          <form
            className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs flex flex-wrap items-end gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const value = Number(new FormData(event.currentTarget).get('value'));
              run(
                () => (manage ? financeAPI.commission(value) : financeAPI.request(value)),
                manage ? 'Đã cập nhật tỷ lệ hoa hồng sàn' : 'Đã gửi yêu cầu rút tiền'
              );
            }}
          >
            <label className="block space-y-1.5 flex-1 min-w-[220px]">
              <span className="block text-xs font-bold text-[#14532D]">
                {manage ? 'Hoa hồng sàn (%)' : 'Số tiền yêu cầu (₫)'}
              </span>
              <input
                name="value"
                type="number"
                min={manage ? 0 : 1}
                step={manage ? '0.1' : '1'}
                max={manage ? 100 : Math.max(0, Math.floor(data.available))}
                defaultValue={manage ? data.percent : undefined}
                placeholder={manage ? 'VD: 5' : 'Nhập số tiền muốn rút về tài khoản…'}
                className={inputClass}
                required
              />
            </label>
            <button
              disabled={busy || (!manage && data.available < 1)}
              className={primaryGoldButton}
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              {manage ? 'Lưu hoa hồng' : 'Gửi yêu cầu rút tiền'}
            </button>
          </form>

          {/* Withdrawal History List */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-['Lora',Georgia,serif] text-base sm:text-lg font-bold text-[#14532D]">
                Lịch sử yêu cầu rút tiền
              </h2>

              {/* Status Filter Tabs */}
              <div
                role="tablist"
                aria-label="Lọc trạng thái yêu cầu rút tiền"
                className="flex flex-wrap items-center gap-1.5"
              >
                {[
                  { id: 'all', label: 'Tất cả', count: statusCounts.all },
                  { id: 'pending', label: 'Chờ xử lý', count: statusCounts.pending },
                  { id: 'paid', label: 'Đã chuyển', count: statusCounts.paid },
                  { id: 'rejected', label: 'Từ chối', count: statusCounts.rejected },
                ].map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.id)}
                      className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#15803D] ${
                        active
                          ? 'border-[#15803D] bg-[#15803D] text-white'
                          : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-[#F0FDF4] text-[#15803D]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredItems.length === 0 && (
              <div className="rounded-2xl border border-[#BBF7D0] bg-white py-10 px-4 text-center text-sm text-[#475569]">
                {allItems.length === 0
                  ? 'Chưa có yêu cầu rút tiền.'
                  : 'Không có yêu cầu rút tiền nào thuộc trạng thái này.'}
              </div>
            )}

            <ul className="space-y-3">
              {filteredItems.map((item) => {
                const statusBadge =
                  item.status === 'paid'
                    ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                    : item.status === 'rejected'
                      ? 'bg-red-50 text-[#DC2626] border-red-200'
                      : 'bg-amber-50 text-[#A16207] border-amber-200';
                const statusText = {
                  pending: 'Chờ xử lý',
                  paid: 'Đã chuyển tiền',
                  rejected: 'Từ chối',
                }[item.status];
                const farmDisplayName = item.farm_name || item.seller_name || item.seller_id;
                const isPaying = payingId === item.id;

                return (
                  <li
                    key={item.id}
                    className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <strong className="font-['Lora',Georgia,serif] text-lg font-bold tabular-nums text-[#14532D]">
                            {Number(item.amount || 0).toLocaleString('vi-VN')} ₫
                          </strong>
                          <span
                            className={`rounded-full border px-3 py-0.5 text-xs font-bold ${statusBadge}`}
                          >
                            {statusText}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#475569]">
                          {manage && (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#14532D]">
                              <Store className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                              <span>{farmDisplayName}</span>
                            </span>
                          )}
                          {manage && item.farm_region && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              <span>{item.farm_region}</span>
                            </span>
                          )}
                          {item.payout_reference && (
                            <span className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 font-mono text-xs text-[#15803D]">
                              Mã GD: {item.payout_reference}
                            </span>
                          )}
                          {item.created_at && (
                            <time className="text-[11px] text-[#475569]">
                              {new Date(item.created_at).toLocaleString('vi-VN')}
                            </time>
                          )}
                        </div>
                      </div>

                      {manage && item.status === 'pending' && !isPaying && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            className={primaryLeafButton}
                            onClick={() => {
                              setPayingId(item.id);
                              setPayoutRef('');
                            }}
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Ghi nhận đã chuyển tiền
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 text-xs font-bold text-[#DC2626] transition-colors duration-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                            onClick={() =>
                              run(
                                () => financeAPI.decide(item.id, 'rejected', ''),
                                'Đã từ chối yêu cầu rút tiền'
                              )
                            }
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Từ chối
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inline Payout Reference Form */}
                    {manage && item.status === 'pending' && isPaying && (
                      <form
                        className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/80 p-4 flex flex-wrap items-end gap-3"
                        onSubmit={async (event) => {
                          event.preventDefault();
                          const trimmed = payoutRef.trim();
                          if (!trimmed) {
                            toast.error('Vui lòng nhập mã giao dịch chuyển khoản');
                            return;
                          }
                          await run(
                            () => financeAPI.decide(item.id, 'paid', trimmed),
                            'Đã xác nhận chuyển tiền và lưu mã giao dịch'
                          );
                          setPayingId(null);
                          setPayoutRef('');
                        }}
                      >
                        <label className="block flex-1 min-w-[220px] space-y-1.5">
                          <span className="block text-xs font-bold text-[#14532D]">
                            Mã giao dịch chuyển khoản ngân hàng
                          </span>
                          <input
                            type="text"
                            name="payout_reference"
                            value={payoutRef}
                            onChange={(e) => setPayoutRef(e.target.value)}
                            required
                            maxLength={180}
                            autoFocus
                            placeholder="VD: VCB2026111900123"
                            className={inputClass}
                          />
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="submit"
                            disabled={busy || !payoutRef.trim()}
                            className={primaryLeafButton}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            Xác nhận đã chuyển
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setPayingId(null);
                              setPayoutRef('');
                            }}
                            className={secondaryLeafButton}
                          >
                            Hủy
                          </button>
                        </div>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
