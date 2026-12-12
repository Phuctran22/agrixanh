import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  User,
  MapPin,
  Crown,
  LogOut,
  Plus,
  Trash2,
  Edit2,
  Check,
  ChevronRight,
  Phone,
  Sparkles,
  Gift,
  Calendar,
  X,
  Save,
  Camera,
  Truck,
  ShoppingBag,
  RotateCcw,
  AlertTriangle,
  Award,
  Medal,
  Gem,
  MessageSquare,
  Store,
} from 'lucide-react';
import { getUser, setAuth, clearAuth, addToCart, hasRole } from '../store/authStore';
import { loyaltyAPI, ordersAPI } from '../services/api';
import { AddressFields, isSupportedAddress, shippingError } from '../components/ShippingAddress';
import QualityAuditReportModal from '../components/reports/QualityAuditReportModal';
import toast from 'react-hot-toast';

const TIER_CONFIG = {
  bronze: {
    label: 'Đồng',
    icon: Award,
    color: '#A16207',
    bg: 'bg-[#FEFCE8]',
    border: 'border-[#FDE68A]',
    badge: 'bg-[#FEFCE8] text-[#A16207] border border-[#FDE68A]',
  },
  silver: {
    label: 'Bạc',
    icon: Medal,
    color: '#475569',
    bg: 'bg-slate-50',
    border: 'border-slate-200',
    badge: 'bg-slate-100 text-slate-700 border border-slate-300',
  },
  gold: {
    label: 'Vàng',
    icon: Crown,
    color: '#A16207',
    bg: 'bg-[#FEFCE8]',
    border: 'border-[#FDE68A]',
    badge: 'bg-amber-100 text-[#A16207] border border-amber-300',
  },
  diamond: {
    label: 'Kim Cương',
    icon: Gem,
    color: '#15803D',
    bg: 'bg-[#F0FDF4]',
    border: 'border-[#BBF7D0]',
    badge: 'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]',
  },
};

const TIER_THRESHOLDS = { bronze: 0, silver: 2_000_000, gold: 5_000_000, diamond: 15_000_000 };
const TIER_ORDER = ['bronze', 'silver', 'gold', 'diamond'];

const fmt = (n) => Number(n || 0).toLocaleString('vi-VN') + ' đ';
const fmtPts = (n) => Number(n || 0).toLocaleString('vi-VN') + ' điểm';

function AvatarEl({ user, size = 'lg', onClick }) {
  const initials = (user?.full_name || user?.email || 'U')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const sizeMap = {
    lg: 'w-20 h-20 text-2xl',
    md: 'w-12 h-12 text-base',
    sm: 'w-8 h-8 text-xs',
  };
  return user?.avatar_url ? (
    <img
      src={user.avatar_url}
      alt={user.full_name || 'Ảnh đại diện người dùng'}
      onClick={onClick}
      className={`${sizeMap[size]} rounded-2xl object-cover border-2 border-[#BBF7D0] shadow-sm cursor-pointer`}
    />
  ) : (
    <button
      type="button"
      onClick={onClick}
      aria-label="Đổi ảnh đại diện"
      className={`${sizeMap[size]} rounded-2xl grid place-items-center font-bold cursor-pointer bg-[#15803D] text-white shadow-sm`}
    >
      {initials}
    </button>
  );
}

function TierProgressBar({ loyalty }) {
  if (!loyalty) return null;
  const tier = loyalty.tier || 'bronze';
  const cfg = TIER_CONFIG[tier] || TIER_CONFIG.bronze;
  const TierIcon = cfg.icon;
  const idx = TIER_ORDER.indexOf(tier);
  const pct = loyalty.progress_pct ?? 0;
  const nextTierLabel =
    idx < TIER_ORDER.length - 1 ? TIER_CONFIG[TIER_ORDER[idx + 1]].label : null;

  return (
    <div className={`rounded-2xl border p-5 ${cfg.bg} ${cfg.border}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white border border-[#BBF7D0] flex items-center justify-center shrink-0">
            <TierIcon className="w-5 h-5" style={{ color: cfg.color }} aria-hidden="true" />
          </div>
          <div>
            <span className="text-xs font-semibold text-[#475569] block">Hạng thành viên</span>
            <h3
              className="font-['Lora',Georgia,serif] text-lg font-bold"
              style={{ color: cfg.color }}
            >
              {cfg.label}
            </h3>
          </div>
        </div>
        <div className="text-right">
          <span className="text-xs text-[#475569] block">Điểm hiện có</span>
          <strong className="text-xl font-extrabold text-[#14532D] tabular-nums">
            {fmtPts(loyalty.total_points)}
          </strong>
        </div>
      </div>

      {tier !== 'diamond' ? (
        <>
          <div className="flex justify-between text-xs text-[#475569] mb-1.5">
            <span>{cfg.label}</span>
            <span className="font-bold text-[#14532D]">{pct.toFixed(0)}%</span>
            <span>{nextTierLabel}</span>
          </div>
          <div className="h-2.5 bg-white rounded-full overflow-hidden border border-[#BBF7D0]">
            <div
              className="h-full rounded-full transition-all duration-700 ease-out"
              style={{ width: `${pct}%`, backgroundColor: cfg.color }}
            />
          </div>
          <p className="text-xs text-[#475569] mt-2">
            Chi thêm <strong className="text-[#14532D]">{fmt(loyalty.spent_to_next)}</strong> để lên
            hạng{' '}
            <strong style={{ color: TIER_CONFIG[TIER_ORDER[idx + 1]]?.color }}>
              {nextTierLabel}
            </strong>
          </p>
        </>
      ) : (
        <p className="text-xs font-bold text-[#15803D] mt-1 inline-flex items-center gap-1.5">
          <Gem className="w-4 h-4" aria-hidden="true" />
          <span>Bạn đang ở hạng thành viên cao nhất.</span>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 mt-4">
        <div className="bg-white rounded-xl border border-[#BBF7D0] p-3 text-center">
          <span className="text-xs font-semibold text-[#475569] block">Tổng chi tiêu</span>
          <strong className="text-sm font-extrabold text-[#15803D] mt-0.5 block tabular-nums">
            {fmt(loyalty.total_spent)}
          </strong>
        </div>
        <div className="bg-white rounded-xl border border-[#BBF7D0] p-3 text-center">
          <span className="text-xs font-semibold text-[#475569] block">Giá trị quy đổi</span>
          <strong className="text-sm font-extrabold text-[#15803D] mt-0.5 block tabular-nums">
            {fmt((loyalty.total_points || 0) * 100)}
          </strong>
        </div>
      </div>
    </div>
  );
}

function PerksCard({ perks, tierLabel }) {
  if (!perks) return null;
  const items = [
    { key: 'free_shipping', label: 'Miễn phí vận chuyển', icon: Truck },
    { key: 'priority_support', label: 'Hỗ trợ ưu tiên 24/7', icon: Phone },
    { key: 'exclusive_deals', label: 'Ưu đãi độc quyền thành viên', icon: Gift },
  ];
  return (
    <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5">
      <h4 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D] mb-3">
        Đặc quyền hạng {tierLabel}
      </h4>
      <div className="space-y-2.5">
        {items.map(({ key, label }) => (
          <div
            key={key}
            className={`flex items-center gap-2.5 text-sm font-medium ${
              perks[key] ? 'text-[#15803D]' : 'text-[#94A3B8] line-through'
            }`}
          >
            {perks[key] ? (
              <Check className="w-4 h-4 text-[#22C55E] shrink-0" aria-hidden="true" />
            ) : (
              <X className="w-4 h-4 text-[#CBD5E1] shrink-0" aria-hidden="true" />
            )}
            <span>{label}</span>
          </div>
        ))}
        <div className="pt-3 border-t border-[#F0FDF4] grid grid-cols-2 gap-2.5 mt-2">
          <div className="text-xs text-center bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-2.5">
            <span className="text-[11px] text-[#475569] block">Hệ số điểm</span>
            <strong className="font-extrabold text-[#15803D] text-sm">
              ×{perks.bonus_points ?? 1}
            </strong>
          </div>
          <div className="text-xs text-center bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-2.5">
            <span className="text-[11px] text-[#475569] block">Hoàn tiền thêm</span>
            <strong className="font-extrabold text-[#15803D] text-sm">
              {perks.cashback_rate ?? 0}%
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function TierStepper({ currentTier }) {
  return (
    <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5">
      <h4 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D] mb-4">
        Lộ trình thăng hạng
      </h4>
      <div className="relative flex justify-between">
        <div className="absolute top-4 left-0 right-0 h-0.5 bg-[#DCFCE7] z-0" />
        {TIER_ORDER.map((t, i) => {
          const cfg = TIER_CONFIG[t];
          const Icon = cfg.icon;
          const done = TIER_ORDER.indexOf(currentTier) >= i;
          const isCur = t === currentTier;
          return (
            <div key={t} className="relative z-10 flex flex-col items-center gap-1.5 text-center flex-1">
              <div
                className={`w-8 h-8 rounded-full border-2 grid place-items-center transition-all ${
                  done
                    ? 'border-transparent text-white shadow-sm'
                    : 'bg-white border-[#BBF7D0] text-[#94A3B8]'
                } ${isCur ? 'ring-4 ring-[#BBF7D0]' : ''}`}
                style={done ? { background: cfg.color } : {}}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>
              <span
                className={`text-[11px] font-bold ${isCur ? '' : 'text-[#475569]'}`}
                style={isCur ? { color: cfg.color } : {}}
              >
                {cfg.label}
              </span>
              <span className="text-[10px] text-[#64748B]">{fmt(TIER_THRESHOLDS[t])}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AddressCard({ addr, onEdit, onDelete, onSetDefault }) {
  const supported = isSupportedAddress(addr);
  return (
    <div
      className={`rounded-2xl border p-4 transition-colors ${
        addr.is_default
          ? 'border-[#15803D] bg-[#F0FDF4]'
          : 'border-[#BBF7D0] bg-white hover:border-[#15803D]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <p className="font-bold text-sm text-[#14532D] truncate">{addr.recipient_name}</p>
            {addr.is_default && (
              <span className="text-[11px] font-bold px-2 py-0.5 bg-[#DCFCE7] text-[#15803D] rounded-full shrink-0">
                Mặc định
              </span>
            )}
            {!supported && (
              <span className="text-[11px] font-bold px-2 py-0.5 bg-red-50 text-[#DC2626] border border-red-200 rounded-full shrink-0">
                Ngoài 10 tỉnh hỗ trợ
              </span>
            )}
          </div>
          <p className="text-xs text-[#475569] flex items-center gap-1">
            <Phone className="w-3 h-3 text-[#15803D]" aria-hidden="true" />
            <span>{addr.phone}</span>
          </p>
          <p className="text-xs text-[#475569] mt-1 leading-relaxed">
            {[addr.address_line, addr.ward, addr.province].filter(Boolean).join(', ')}
          </p>
        </div>
        <div className="flex gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(addr)}
            aria-label={`Sửa địa chỉ ${addr.recipient_name}`}
            className="cursor-pointer p-1.5 rounded-lg hover:bg-[#F0FDF4] text-[#475569] hover:text-[#15803D] transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(addr.id || addr._id)}
            aria-label={`Xóa địa chỉ ${addr.recipient_name}`}
            className="cursor-pointer p-1.5 rounded-lg hover:bg-red-50 text-[#475569] hover:text-[#DC2626] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      {!addr.is_default && (
        <button
          type="button"
          onClick={() => onSetDefault(addr.id || addr._id)}
          className="cursor-pointer mt-2.5 text-xs font-bold text-[#15803D] hover:underline"
        >
          Đặt làm mặc định
        </button>
      )}
    </div>
  );
}

function AddressModal({ addr, onClose, onSave }) {
  const isEdit = !!addr?.id;
  const [form, setForm] = useState({
    recipient_name: addr?.recipient_name || '',
    phone: addr?.phone || '',
    address_line: addr?.address_line || '',
    ward: addr?.ward || '',
    district: addr?.district || '',
    province: addr?.province || '',
    province_code: addr?.province_code || '',
    ward_code: addr?.ward_code || '',
    latitude: addr?.latitude ?? null,
    longitude: addr?.longitude ?? null,
    is_default: addr?.is_default || false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.recipient_name.trim() || !form.phone.trim() || !form.address_line.trim()) {
      toast.error('Vui lòng điền đầy đủ thông tin bắt buộc');
      return;
    }
    if (!form.province_code || !form.ward_code) {
      toast.error('Vui lòng chọn Tỉnh/thành và Xã/phường trong 10 tỉnh hỗ trợ');
      return;
    }
    setSaving(true);
    try {
      await onSave(form, addr?.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Chỉnh sửa địa chỉ' : 'Thêm địa chỉ mới'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-[#BBF7D0] shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-[#F0FDF4] sticky top-0 bg-[#F0FDF4] z-10">
          <h3 className="font-['Lora',Georgia,serif] font-bold text-[#14532D] text-base">
            {isEdit ? 'Chỉnh sửa địa chỉ' : 'Thêm địa chỉ mới'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="cursor-pointer p-1.5 rounded-lg hover:bg-white text-[#475569]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          <AddressFields value={form} onChange={setForm} />
          <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-[#14532D]">
            <input
              type="checkbox"
              checked={form.is_default}
              onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
              className="rounded accent-[#15803D] cursor-pointer"
            />
            <span>Đặt làm địa chỉ mặc định</span>
          </label>
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer flex-1 rounded-xl border border-[#BBF7D0] bg-white hover:bg-[#F0FDF4] text-[#475569] py-2.5 text-xs font-bold transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white py-2.5 text-xs font-bold transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Đang lưu...' : 'Lưu địa chỉ'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TxnItem({ txn }) {
  const isPlus = txn.points > 0;
  const srcLabel = {
    purchase: 'Mua hàng',
    review: 'Đánh giá',
    redeem: 'Đổi thưởng',
    expire: 'Hết hạn',
    bonus: 'Thưởng',
  };
  return (
    <div className="flex items-center justify-between py-3 border-b border-[#F0FDF4] last:border-0">
      <div className="flex items-center gap-3">
        <div
          className={`w-8 h-8 rounded-xl grid place-items-center ${
            isPlus ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-red-50 text-[#DC2626]'
          }`}
        >
          {isPlus ? <Plus className="w-4 h-4" /> : <X className="w-4 h-4" />}
        </div>
        <div>
          <p className="text-xs font-bold text-[#14532D]">{srcLabel[txn.source] || txn.source}</p>
          <p className="text-[11px] text-[#475569]">{txn.note || txn.ref_id || ''}</p>
          <p className="text-[10px] text-[#64748B]">
            {txn.created_at ? new Date(txn.created_at).toLocaleDateString('vi-VN') : ''}
          </p>
        </div>
      </div>
      <div className="text-right">
        <p className={`text-sm font-extrabold tabular-nums ${isPlus ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
          {isPlus ? '+' : ''}
          {Number(txn.points).toLocaleString('vi-VN')} điểm
        </p>
        <p className="text-[11px] text-[#475569]">
          Số dư: {Number(txn.balance_after || 0).toLocaleString('vi-VN')}
        </p>
      </div>
    </div>
  );
}

const ORDER_STATUS_MAP = {
  pending: { label: 'Chờ xác nhận', color: 'bg-[#FEFCE8] text-[#A16207] border-[#FDE68A]' },
  confirmed: {
    label: 'Đã xác nhận · Chờ chuẩn bị',
    color: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  picking: {
    label: 'Đang chuẩn bị · Chờ bàn giao Shipper',
    color: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  shipping: {
    label: 'Đang vận chuyển',
    color: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
  },
  delivered: {
    label: 'Giao thành công',
    color: 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]',
  },
  cancelled: { label: 'Đã hủy', color: 'bg-red-50 text-[#DC2626] border-red-200' },
  returned: { label: 'Hoàn trả', color: 'bg-slate-100 text-slate-700 border-slate-300' },
};

function OrderStatusBadge({ status }) {
  const cfg = ORDER_STATUS_MAP[status] || {
    label: status || 'Chờ xác nhận',
    color: 'bg-slate-100 text-slate-700 border-slate-300',
  };
  return (
    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${cfg.color}`}>
      {cfg.label}
    </span>
  );
}

function OrderTimelineStepper({ status, cancelReason }) {
  if (status === 'cancelled') {
    return (
      <div
        role="alert"
        className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2 text-xs text-[#DC2626]"
      >
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-bold">
            Đơn hàng đã được hủy. Số lượng tồn kho và điểm đổi (nếu có) đã được hoàn trả.
          </p>
          {cancelReason && <p className="mt-1">Lý do: {cancelReason}</p>}
        </div>
      </div>
    );
  }

  if (status === 'returned') {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-2 text-xs text-slate-700">
        <RotateCcw className="w-4 h-4 shrink-0 text-slate-600" aria-hidden="true" />
        <span>Đơn hàng đã hoàn trả theo yêu cầu.</span>
      </div>
    );
  }

  const steps = [
    { key: 'pending', label: 'Chờ xác nhận' },
    { key: 'confirmed', label: 'Chờ chuẩn bị' },
    { key: 'picking', label: 'Chờ lấy hàng' },
    { key: 'shipping', label: 'Đang vận chuyển' },
    { key: 'delivered', label: 'Giao thành công' },
  ];

  const orderIndexMap = {
    pending: 0,
    confirmed: 1,
    picking: 2,
    shipping: 3,
    delivered: 4,
  };

  const currentIndex = orderIndexMap[status] ?? 0;

  return (
    <div className="py-2">
      <div className="relative flex items-center justify-between gap-1">
        <div className="absolute left-0 top-3 h-1 bg-[#DCFCE7] w-full z-0" />
        <div
          className="absolute left-0 top-3 h-1 bg-[#15803D] z-0 transition-all duration-500"
          style={{ width: `${(currentIndex / (steps.length - 1)) * 100}%` }}
        />
        {steps.map((st, idx) => {
          const isDone = idx <= currentIndex;
          const isCurrent = idx === currentIndex;
          return (
            <div key={st.key} className="relative z-10 flex flex-col items-center text-center">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                  isDone
                    ? 'bg-[#15803D] text-white ring-4 ring-[#F0FDF4]'
                    : 'bg-white border-2 border-[#BBF7D0] text-[#475569]'
                } ${isCurrent ? 'scale-110 shadow-xs' : ''}`}
              >
                {isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : idx + 1}
              </div>
              <span
                className={`text-[10px] mt-1.5 font-bold leading-tight max-w-[74px] ${
                  isDone ? 'text-[#14532D]' : 'text-[#64748B]'
                }`}
              >
                {st.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AccountPage() {
  const navigate = useNavigate();
  const fileRef = useRef();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'profile';
  const [tab, setTab] = useState(initialTab);
  const [user, setUser] = useState(getUser());
  const [loyalty, setLoyalty] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [transactions, setTxns] = useState([]);
  const [loading, setLoading] = useState(true);

  // Orders state
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderFilter, setOrderFilter] = useState('all');
  const [cancelOrderTarget, setCancelOrderTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [qualityAuditTarget, setQualityAuditTarget] = useState(null);

  // Profile edit
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    birth_date: user?.birth_date || '',
    avatar_url: user?.avatar_url || '',
  });
  const [saving, setSaving] = useState(false);

  // Address modal
  const [showAddrModal, setShowAddrModal] = useState(false);
  const [editingAddr, setEditingAddr] = useState(null);

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!cancelOrderTarget) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setCancelOrderTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cancelOrderTarget]);

  const fetchOrders = async () => {
    setLoadingOrders(true);
    try {
      const res = await ordersAPI.getAll({ customer_id: user?.id, per_page: 50 });
      if (res.data?.items) {
        setOrders(res.data.items);
      }
    } catch (e) {
      console.warn('Orders fetch error:', e);
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [profRes, loyRes, addrRes, txnRes, orderRes] = await Promise.allSettled([
        loyaltyAPI.getProfile(),
        loyaltyAPI.getPoints(),
        loyaltyAPI.listAddresses(),
        loyaltyAPI.listTransactions(15),
        ordersAPI.getAll({ customer_id: user?.id, per_page: 50 }),
      ]);
      if (profRes.status === 'fulfilled') {
        const p = profRes.value.data;
        setUser(p);
        setForm({
          full_name: p.full_name,
          phone: p.phone || '',
          birth_date: p.birth_date || '',
          avatar_url: p.avatar_url || '',
        });
      }
      if (loyRes.status === 'fulfilled') setLoyalty(loyRes.value.data);
      if (addrRes.status === 'fulfilled') setAddresses(addrRes.value.data.items || []);
      if (txnRes.status === 'fulfilled') setTxns(txnRes.value.data.items || []);
      if (orderRes.status === 'fulfilled') setOrders(orderRes.value.data.items || []);
    } catch (e) {
      console.warn('Load account data error:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await loyaltyAPI.updateProfile(form);
      const token = localStorage.getItem('agrixanh_token');
      setAuth(token, res.data);
      setUser(res.data);
      toast.success('Đã cập nhật hồ sơ thành công');
    } catch (err) {
      toast.error(shippingError(err, 'Không thể cập nhật hồ sơ. Kiểm tra lại thông tin đã nhập.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      try {
        await loyaltyAPI.uploadAvatar(dataUrl);
      } catch {
        // Fallback to local state if avatar endpoint unavailable
      }
      setForm((f) => ({ ...f, avatar_url: dataUrl }));
      const token = localStorage.getItem('agrixanh_token');
      setAuth(token, { ...user, avatar_url: dataUrl });
      toast.success('Đã cập nhật ảnh đại diện');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAddress = async (data, id) => {
    try {
      if (id) {
        const res = await loyaltyAPI.updateAddress(id, data);
        const saved = res.data;
        setAddresses((prev) =>
          prev.map((a) => {
            if (a.id === id) return saved;
            return saved.is_default ? { ...a, is_default: false } : a;
          })
        );
        toast.success('Đã cập nhật địa chỉ');
      } else {
        const res = await loyaltyAPI.addAddress(data);
        const saved = res.data;
        setAddresses((prev) =>
          (saved.is_default ? prev.map((a) => ({ ...a, is_default: false })) : prev).concat(saved)
        );
        toast.success('Đã thêm địa chỉ mới');
      }
      setShowAddrModal(false);
      setEditingAddr(null);
    } catch (err) {
      toast.error(shippingError(err, 'Không thể lưu địa chỉ'));
    }
  };

  const handleDeleteAddress = async (id) => {
    if (!window.confirm('Xóa địa chỉ này?')) return;
    try {
      await loyaltyAPI.deleteAddress(id);
      setAddresses((prev) => prev.filter((a) => a.id !== id && a._id !== id));
      toast.success('Đã xóa địa chỉ');
    } catch (err) {
      toast.error(shippingError(err, 'Không thể xóa địa chỉ'));
    }
  };

  const handleSetDefault = async (id) => {
    try {
      await loyaltyAPI.setDefaultAddr(id);
      setAddresses((prev) =>
        prev.map((a) => ({ ...a, is_default: a.id === id || a._id === id }))
      );
      toast.success('Đã đặt địa chỉ mặc định');
    } catch (err) {
      toast.error(shippingError(err, 'Không thể đặt địa chỉ mặc định'));
    }
  };

  const handleLogout = () => {
    clearAuth();
    toast.success('Đã đăng xuất tài khoản');
    navigate('/login');
  };

  const handleCancelOrder = async (e) => {
    e.preventDefault();
    if (!cancelOrderTarget) return;
    const oId = cancelOrderTarget.id || cancelOrderTarget._id;
    setCancellingOrder(true);
    try {
      const { data } = await ordersAPI.cancel(oId, cancelReason.trim() || undefined);
      toast.success(
        data.request_status === 'pending'
          ? 'Đã gửi yêu cầu hủy cho nhà vườn'
          : 'Đã hủy và hoàn tồn kho, điểm đã dùng'
      );
      setCancelOrderTarget(null);
      setCancelReason('');
      fetchOrders();
      try {
        const loyRes = await loyaltyAPI.getPoints();
        if (loyRes.data) setLoyalty(loyRes.data);
      } catch {
        // Ignore silent loyalty refresh error
      }
    } catch (err) {
      const msg = err.response?.data?.detail || 'Không thể hủy đơn hàng lúc này';
      toast.error(msg);
    } finally {
      setCancellingOrder(false);
    }
  };

  const requestReturn = async (id) => {
    const reason = window.prompt('Nhập lý do đổi trả hoặc hoàn tiền');
    if (!reason?.trim()) return;
    try {
      await ordersAPI.requestReturn(id, reason);
      toast.success('Đã gửi yêu cầu đổi trả');
    } catch (err) {
      toast.error(
        typeof err.response?.data?.detail === 'string'
          ? err.response.data.detail
          : 'Không gửi được yêu cầu'
      );
    }
  };

  const handleReBuy = (order) => {
    if (!order.items || order.items.length === 0) return;
    if (!hasRole(getUser(), 'BUYER')) {
      toast.error('Đăng nhập bằng tài khoản người mua để thêm vào giỏ');
      return;
    }
    order.items.forEach((item) => {
      addToCart(
        {
          id: item.product_id,
          name: item.product_name,
          price: item.unit_price,
          seller_id: item.seller_id,
          unit: item.unit,
          image_url: item.image_url,
        },
        item.quantity
      );
    });
    toast.success('Đã thêm các mặt hàng vào giỏ hàng');
    navigate('/cart');
  };

  const TABS = [
    { id: 'profile', label: 'Hồ sơ cá nhân', icon: User },
    { id: 'orders', label: 'Đơn hàng của tôi', icon: ShoppingBag },
    { id: 'addresses', label: 'Sổ địa chỉ', icon: MapPin },
    { id: 'loyalty', label: 'Thành viên & Điểm', icon: Crown },
  ];

  const tierCfg = loyalty ? TIER_CONFIG[loyalty.tier] || TIER_CONFIG.bronze : TIER_CONFIG.bronze;
  const TierBadgeIcon = tierCfg.icon;

  return (
    <div className="bg-[#F0FDF4] text-[#14532D] font-['Raleway','Be_Vietnam_Pro',sans-serif] min-h-[75vh]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {/* Page Heading */}
        <div className="mb-6">
          <span className="text-xs font-bold text-[#15803D]">Tài khoản của bạn</span>
          <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] mt-1">
            Quản lý tài khoản
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Hồ sơ cá nhân, theo dõi đơn hàng, sổ địa chỉ 10 tỉnh và chương trình khách hàng thân thiết
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
          {/* SIDEBAR */}
          <aside className="space-y-4">
            <div className="bg-white rounded-2xl border border-[#BBF7D0] p-5 shadow-xs">
              <div className="flex flex-col items-center gap-3">
                <div className="relative">
                  <AvatarEl
                    user={{ ...user, avatar_url: form.avatar_url }}
                    size="lg"
                    onClick={() => fileRef.current?.click()}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    aria-label="Tải ảnh đại diện mới"
                    className="cursor-pointer absolute -bottom-1 -right-1 w-7 h-7 bg-[#15803D] rounded-full grid place-items-center shadow-md hover:bg-[#166534] transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5 text-white" />
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarChange}
                  />
                </div>
                <div className="text-center">
                  <p className="font-bold text-[#14532D]">{user?.full_name || 'Người dùng'}</p>
                  <p className="text-xs text-[#475569]">{user?.email}</p>
                </div>
                {loyalty && (
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${tierCfg.badge}`}
                  >
                    <TierBadgeIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hạng {tierCfg.label}</span>
                  </span>
                )}
              </div>
            </div>

            <nav
              aria-label="Danh mục quản lý tài khoản"
              className="bg-white rounded-2xl border border-[#BBF7D0] p-2 space-y-1 shadow-xs"
            >
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`cursor-pointer w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-left transition-colors ${
                      active
                        ? 'bg-[#15803D] text-white'
                        : 'text-[#14532D] hover:bg-[#F0FDF4]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
              <div className="pt-1 mt-1 border-t border-[#F0FDF4]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="cursor-pointer w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-left text-[#DC2626] hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </nav>

            {loyalty && tab !== 'loyalty' && (
              <button
                type="button"
                onClick={() => setTab('loyalty')}
                className={`w-full text-left rounded-2xl border p-4 cursor-pointer hover:shadow-md transition-shadow ${tierCfg.bg} ${tierCfg.border}`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-[#475569]">Điểm thưởng</span>
                  <ChevronRight className="w-4 h-4 text-[#475569]" aria-hidden="true" />
                </div>
                <p className="text-xl font-extrabold tabular-nums" style={{ color: tierCfg.color }}>
                  {fmtPts(loyalty.total_points)}
                </p>
                <div className="h-1.5 bg-white rounded-full mt-2 overflow-hidden border border-[#BBF7D0]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${loyalty.progress_pct ?? 0}%`, background: tierCfg.color }}
                  />
                </div>
              </button>
            )}
          </aside>

          {/* MAIN CONTENT */}
          <main className="min-w-0">
            {loading ? (
              <div
                role="status"
                aria-label="Đang tải dữ liệu tài khoản"
                className="bg-white rounded-2xl border border-[#BBF7D0] p-12 flex justify-center items-center"
              >
                <div className="w-8 h-8 border-2 border-[#15803D] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : tab === 'profile' ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-[#BBF7D0] p-6 shadow-xs">
                  <div className="flex items-center gap-3 pb-4 border-b border-[#F0FDF4] mb-4">
                    <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0">
                      <User className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                        Thông tin cá nhân
                      </h2>
                      <p className="text-xs text-[#475569]">
                        Cập nhật họ tên, ngày sinh và số điện thoại
                      </p>
                    </div>
                  </div>
                  <form onSubmit={handleSaveProfile} className="space-y-3.5">
                    {[
                      { label: 'Họ và tên', key: 'full_name', type: 'text' },
                      { label: 'Số điện thoại', key: 'phone', type: 'tel' },
                      { label: 'Ngày sinh', key: 'birth_date', type: 'date' },
                    ].map(({ label, key, type }) => (
                      <label key={key} className="block">
                        <span className="block text-xs font-bold text-[#14532D] mb-1.5">
                          {label}
                        </span>
                        <input
                          type={type}
                          value={form[key]}
                          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                          className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                        />
                      </label>
                    ))}
                    <label className="block">
                      <span className="block text-xs font-bold text-[#14532D] mb-1.5">
                        Email đăng nhập
                      </span>
                      <input
                        type="email"
                        disabled
                        value={user?.email || ''}
                        className="w-full rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-sm text-[#475569] cursor-not-allowed"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs font-bold text-[#14532D] mb-1.5">
                        Vai trò tài khoản
                      </span>
                      <input
                        type="text"
                        disabled
                        value={
                          {
                            customer: 'Khách hàng',
                            seller: 'Người bán',
                            admin: 'Quản trị viên',
                          }[user?.role] || user?.role || ''
                        }
                        className="w-full rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-sm text-[#475569] cursor-not-allowed"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-xs font-bold text-[#14532D] mb-1.5">
                        Ảnh đại diện (URL hoặc tải lên)
                      </span>
                      <input
                        type="text"
                        placeholder="https://..."
                        value={form.avatar_url}
                        onChange={(e) => setForm({ ...form, avatar_url: e.target.value })}
                        className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={saving}
                      className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white py-3 text-sm font-bold transition-colors disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" aria-hidden="true" />
                      <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                    </button>
                  </form>
                </div>

                <div className="space-y-4">
                  {loyalty && <TierProgressBar loyalty={loyalty} />}
                  {loyalty && <PerksCard perks={loyalty.perks} tierLabel={tierCfg.label} />}

                  <div className="bg-white rounded-2xl border border-[#BBF7D0] p-5 shadow-xs">
                    <div className="flex items-center gap-2 mb-3">
                      <Calendar className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                      <h4 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                        Thông tin tài khoản
                      </h4>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-[#475569]">Thành viên từ</span>
                        <span className="font-bold text-[#14532D]">
                          {user?.created_at
                            ? new Date(user.created_at).toLocaleDateString('vi-VN')
                            : 'Chưa cập nhật'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#475569]">Trạng thái</span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#15803D]">
                          <Check className="w-4 h-4" aria-hidden="true" />
                          <span>Đang hoạt động</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : tab === 'addresses' ? (
              <div className="bg-white rounded-2xl border border-[#BBF7D0] p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                      Sổ địa chỉ
                    </h2>
                    <p className="text-xs text-[#475569]">{addresses.length} địa chỉ đã lưu</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAddr(null);
                      setShowAddrModal(true);
                    }}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-4 py-2.5 text-xs font-bold transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Thêm địa chỉ</span>
                  </button>
                </div>

                {addresses.length === 0 ? (
                  <div className="text-center py-12 text-[#475569]">
                    <MapPin className="w-10 h-10 mx-auto mb-3 text-[#BBF7D0]" aria-hidden="true" />
                    <p className="font-bold text-[#14532D]">Chưa có địa chỉ nào</p>
                    <p className="text-xs mt-1">Thêm địa chỉ để thanh toán nhanh hơn</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {addresses.map((addr) => (
                      <AddressCard
                        key={addr.id || addr._id}
                        addr={addr}
                        onEdit={(a) => {
                          setEditingAddr(a);
                          setShowAddrModal(true);
                        }}
                        onDelete={handleDeleteAddress}
                        onSetDefault={handleSetDefault}
                      />
                    ))}
                  </div>
                )}

                {showAddrModal && (
                  <AddressModal
                    addr={editingAddr}
                    onClose={() => {
                      setShowAddrModal(false);
                      setEditingAddr(null);
                    }}
                    onSave={handleSaveAddress}
                  />
                )}
              </div>
            ) : tab === 'orders' ? (
              (() => {
                const matchesOrderTab = (ord) => {
                  const st = ord.order_status || 'pending';
                  if (orderFilter === 'all') return true;
                  if (orderFilter === 'to_pickup') return st === 'confirmed' || st === 'picking';
                  if (orderFilter === 'cancelled') return st === 'cancelled' || st === 'returned';
                  return st === orderFilter;
                };
                const visibleOrders = orders.filter(matchesOrderTab);

                return (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-[#BBF7D0] shadow-xs">
                      <div>
                        <h2 className="font-['Lora',Georgia,serif] font-bold text-[#14532D] text-lg">
                          Đơn hàng của tôi
                        </h2>
                        <p className="text-xs text-[#475569]">
                          Theo dõi trạng thái chuẩn bị hàng, vận chuyển và lịch sử mua nông sản
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                        {[
                          { key: 'all', label: 'Tất cả' },
                          { key: 'pending', label: 'Chờ xác nhận' },
                          { key: 'to_pickup', label: 'Chờ lấy hàng' },
                          { key: 'shipping', label: 'Đang vận chuyển' },
                          { key: 'delivered', label: 'Giao thành công' },
                          { key: 'cancelled', label: 'Đã hủy' },
                        ].map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setOrderFilter(f.key)}
                            className={`cursor-pointer px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                              orderFilter === f.key
                                ? 'bg-[#15803D] text-white'
                                : 'bg-[#F0FDF4] text-[#475569] hover:text-[#14532D] border border-[#BBF7D0]'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {loadingOrders ? (
                      <div
                        role="status"
                        className="bg-white rounded-2xl border border-[#BBF7D0] p-10 text-center text-sm text-[#475569]"
                      >
                        Đang tải danh sách đơn hàng...
                      </div>
                    ) : visibleOrders.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-[#BBF7D0] p-10 text-center shadow-xs">
                        <div className="w-12 h-12 bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl flex items-center justify-center mx-auto mb-3 text-[#15803D]">
                          <ShoppingBag className="w-6 h-6" aria-hidden="true" />
                        </div>
                        <h3 className="font-['Lora',Georgia,serif] font-bold text-[#14532D] text-base mb-1">
                          Chưa có đơn hàng nào
                        </h3>
                        <p className="text-xs text-[#475569] max-w-xs mx-auto mb-4">
                          Bạn chưa có đơn hàng nào trong mục này. Hãy ghé danh mục nông sản để chọn rau củ tươi sạch.
                        </p>
                        <Link
                          to="/products"
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white text-xs py-2.5 px-5 font-bold transition-colors"
                        >
                          <span>Khám phá nông sản</span>
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {visibleOrders.map((ord) => {
                          const oId = ord.id || ord._id;
                          const displayCode = oId
                            ? oId.replace('ord_', '').slice(0, 8).toUpperCase()
                            : 'AGX-2048';
                          const addr =
                            typeof ord.shipping_address === 'object'
                              ? ord.shipping_address
                              : { address_line: ord.shipping_address };
                          const shp = ord.shipment;
                          const canCancel =
                            ord.order_status === 'pending' ||
                            ord.order_status === 'confirmed' ||
                            (ord.order_status === 'picking' &&
                              (!ord.checkout_id || ord.shipment_status === 'pending_pickup'));

                          return (
                            <div
                              key={oId}
                              className="bg-white rounded-2xl border border-[#BBF7D0] p-5 shadow-xs space-y-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F0FDF4]">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-extrabold text-[#14532D] text-sm">
                                    #{displayCode}
                                  </span>
                                  {ord.seller_id && (
                                    <Link
                                      to={`/farms/${encodeURIComponent(ord.seller_id)}`}
                                      className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 text-xs font-bold text-[#15803D] hover:bg-[#DCFCE7] transition-colors"
                                    >
                                      <Store className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                      <span>{ord.farm_name || 'Nhà vườn đối tác'}</span>
                                    </Link>
                                  )}
                                  <span className="text-xs text-[#475569]">
                                    {new Date(ord.created_at || Date.now()).toLocaleDateString(
                                      'vi-VN',
                                      {
                                        day: '2-digit',
                                        month: '2-digit',
                                        year: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      }
                                    )}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#14532D] px-2 py-0.5 rounded font-bold uppercase">
                                    {ord.payment_method || 'COD'}
                                  </span>
                                  <OrderStatusBadge status={ord.order_status} />
                                </div>
                              </div>

                              <OrderTimelineStepper
                                status={ord.order_status}
                                cancelReason={ord.cancel_reason}
                              />

                              {(ord.shipment_id || shp) && (
                                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[#475569]">Mã vận đơn:</span>
                                      <strong className="font-mono text-[#14532D] bg-white px-2 py-0.5 rounded border border-[#BBF7D0]">
                                        {shp?.tracking_code || ord.shipment_id}
                                      </strong>
                                    </div>
                                    {shp?.assigned_courier && (
                                      <p className="text-[#15803D] font-semibold">
                                        Shipper phụ trách: {shp.assigned_courier.full_name} ·{' '}
                                        {shp.assigned_courier.phone} (
                                        {shp.assigned_courier.vehicle_type})
                                      </p>
                                    )}
                                    {shp?.pickup_slot &&
                                      ord.order_status === 'picking' &&
                                      shp.handover_method !== 'dropoff' && (
                                        <p className="text-[#475569]">
                                          Lịch nhà vườn hẹn lấy: {shp.pickup_slot}
                                        </p>
                                      )}
                                  </div>
                                  {ord.shipment_id && (
                                    <Link
                                      className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border-2 border-[#15803D] bg-white hover:bg-[#DCFCE7] text-[#15803D] px-3.5 py-2 text-xs font-bold shrink-0 transition-colors"
                                      to={'/tracking/' + ord.shipment_id}
                                    >
                                      <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Theo dõi vận đơn</span>
                                    </Link>
                                  )}
                                </div>
                              )}

                              <div className="divide-y divide-[#BBF7D0]/50 bg-[#F0FDF4]/60 rounded-xl p-3 border border-[#BBF7D0]">
                                {(ord.items || []).map((it, idx) => (
                                  <div
                                    key={idx}
                                    className="py-2.5 first:pt-0 last:pb-0 flex items-center gap-3"
                                  >
                                    <img
                                      src={
                                        it.image_url ||
                                        'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=200'
                                      }
                                      alt={it.product_name}
                                      className="w-12 h-12 rounded-lg object-cover border border-[#BBF7D0] shrink-0"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <p className="font-bold text-xs text-[#14532D] truncate">
                                        {it.product_name}
                                      </p>
                                      {it.batch_allocations?.map((lot) => (
                                        <p key={lot.batch_id} className="text-xs text-[#15803D]">
                                          {lot.lot_code} ·{' '}
                                          {Number(lot.quantity_kg).toLocaleString('vi-VN')} kg
                                        </p>
                                      ))}
                                      <p className="text-[11px] text-[#475569]">
                                        {it.quantity} {it.unit || 'kg'} ×{' '}
                                        {Number(it.unit_price).toLocaleString('vi-VN')} đ
                                      </p>
                                    </div>
                                    <span className="font-extrabold text-xs text-[#15803D] tabular-nums shrink-0">
                                      {(it.quantity * it.unit_price).toLocaleString('vi-VN')} đ
                                    </span>
                                  </div>
                                ))}
                              </div>

                              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1 text-xs">
                                <div className="text-[#475569] max-w-md">
                                  <p className="flex items-center gap-1 font-bold text-[#14532D]">
                                    <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                                    <span>
                                      {addr.recipient_name || ord.customer_name} (
                                      {addr.phone || ord.phone})
                                    </span>
                                  </p>
                                  <p className="text-[11px] mt-0.5 text-[#475569] line-clamp-1">
                                    {addr.full_text ||
                                      [addr.address_line, addr.ward, addr.district, addr.province]
                                        .filter(Boolean)
                                        .join(', ')}
                                  </p>
                                </div>

                                <div className="text-right shrink-0 space-y-1">
                                  {ord.discount_amount > 0 && (
                                    <p className="text-[11px] text-[#A16207] font-bold">
                                      Đã giảm từ Loyalty: -
                                      {Number(ord.discount_amount).toLocaleString('vi-VN')} đ
                                    </p>
                                  )}
                                  <div className="flex items-baseline justify-end gap-2">
                                    <span className="text-[#475569]">Tổng thanh toán:</span>
                                    <strong className="text-base font-extrabold text-[#15803D] tabular-nums">
                                      {Number(ord.total_amount).toLocaleString('vi-VN')} đ
                                    </strong>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F0FDF4]">
                                {ord.seller_id && (
                                  <Link
                                    to={`/messages?seller=${encodeURIComponent(ord.seller_id)}&order=${encodeURIComponent(oId)}`}
                                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#A16207]/40 bg-[#FEFCE8] hover:bg-amber-100 text-[#A16207] px-3 py-1.5 text-xs font-bold transition-colors"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Nhắn tin nhà vườn</span>
                                  </Link>
                                )}
                                {ord.order_status === 'delivered' && (
                                  <button
                                    type="button"
                                    onClick={() => requestReturn(oId)}
                                    className="cursor-pointer rounded-xl border border-[#BBF7D0] bg-white hover:bg-[#F0FDF4] text-[#14532D] px-3 py-1.5 text-xs font-bold transition-colors"
                                  >
                                    Yêu cầu đổi trả
                                  </button>
                                )}
                                {ord.order_status === 'delivered' &&
                                  ord.items?.map((item) => (
                                    <button
                                      type="button"
                                      key={item.product_id}
                                      className="cursor-pointer rounded-xl border border-[#FDE68A] bg-[#FEFCE8] hover:bg-amber-100 text-[#A16207] px-3 py-1.5 text-xs font-bold transition-colors"
                                      onClick={() =>
                                        setQualityAuditTarget({
                                          orderId: oId,
                                          productId: item.product_id,
                                          productName: item.product_name,
                                        })
                                      }
                                    >
                                      Báo sai chất lượng: {item.product_name}
                                    </button>
                                  ))}
                                {canCancel && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancelOrderTarget(ord);
                                      setCancelReason('');
                                    }}
                                    className="cursor-pointer px-3 py-1.5 rounded-xl border border-red-200 text-[#DC2626] hover:bg-red-50 text-xs font-bold transition-colors"
                                  >
                                    Hủy đơn hàng
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleReBuy(ord)}
                                  className="cursor-pointer px-3.5 py-1.5 rounded-xl bg-[#15803D] text-white hover:bg-[#166534] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Mua lại đơn này</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {cancelOrderTarget && (
                      <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Xác nhận hủy đơn hàng"
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
                        onClick={() => setCancelOrderTarget(null)}
                      >
                        <div
                          className="bg-white rounded-2xl border border-[#BBF7D0] shadow-2xl w-full max-w-md overflow-hidden"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0FDF4] bg-[#F0FDF4]">
                            <h3 className="font-['Lora',Georgia,serif] font-bold text-[#14532D] text-sm">
                              Hủy đơn hàng #
                              {(cancelOrderTarget.id || '')
                                .replace('ord_', '')
                                .slice(0, 8)
                                .toUpperCase()}
                            </h3>
                            <button
                              type="button"
                              onClick={() => setCancelOrderTarget(null)}
                              aria-label="Đóng hộp thoại hủy đơn"
                              className="cursor-pointer p-1.5 rounded-lg hover:bg-white text-[#475569]"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <form onSubmit={handleCancelOrder} className="p-5 space-y-3 text-xs">
                            <p className="text-[#475569] leading-relaxed">
                              Đơn hàng đang ở trạng thái chưa bàn giao Shipper. Bạn có thể hủy ngay và hệ thống sẽ hoàn tồn kho, điểm đã dùng (nếu có).
                            </p>
                            <label className="block">
                              <span className="block font-bold text-[#14532D] mb-1.5">
                                Lý do hủy đơn (không bắt buộc)
                              </span>
                              <textarea
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                maxLength={500}
                                rows={3}
                                placeholder="Ví dụ: Đổi địa chỉ giao hàng hoặc thay đổi sản phẩm..."
                                className="w-full rounded-xl border border-[#BBF7D0] bg-white p-3 text-xs text-[#14532D] focus:outline-none focus:border-[#15803D]"
                              />
                            </label>
                            <div className="flex justify-end gap-2 pt-2">
                              <button
                                type="button"
                                onClick={() => setCancelOrderTarget(null)}
                                className="cursor-pointer rounded-xl border border-[#BBF7D0] bg-white hover:bg-[#F0FDF4] text-[#475569] px-4 py-2 text-xs font-bold"
                              >
                                Quay lại
                              </button>
                              <button
                                type="submit"
                                disabled={cancellingOrder}
                                className="cursor-pointer px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white font-bold text-xs disabled:opacity-50"
                              >
                                {cancellingOrder ? 'Đang hủy...' : 'Xác nhận hủy đơn'}
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>
                    )}

                    {qualityAuditTarget && (
                      <QualityAuditReportModal
                        open
                        orderId={qualityAuditTarget.orderId}
                        productId={qualityAuditTarget.productId}
                        productName={qualityAuditTarget.productName}
                        onClose={() => setQualityAuditTarget(null)}
                      />
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  <div className="space-y-4">
                    {loyalty && <TierProgressBar loyalty={loyalty} />}
                    {loyalty && <TierStepper currentTier={loyalty.tier || 'bronze'} />}
                  </div>
                  <div className="space-y-4">
                    {loyalty && <PerksCard perks={loyalty.perks} tierLabel={tierCfg.label} />}
                    <RedeemCalculator loyaltyPoints={loyalty?.total_points || 0} />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#BBF7D0] p-5 shadow-xs">
                  <h4 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D] mb-3">
                    Lịch sử giao dịch điểm
                  </h4>
                  {transactions.length === 0 ? (
                    <p className="text-sm text-[#475569] text-center py-6">
                      Chưa có giao dịch điểm nào
                    </p>
                  ) : (
                    <div>
                      {transactions.map((txn, i) => (
                        <TxnItem key={i} txn={txn} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

function RedeemCalculator({ loyaltyPoints }) {
  const [orderAmount, setOrderAmount] = useState('');
  const [pointsToUse, setPointsToUse] = useState('');
  const [result, setResult] = useState(null);

  const REDEEM_RATE = 100;

  const handleCalc = async (e) => {
    e.preventDefault();
    const amt = Number(orderAmount);
    const pts = Math.min(Number(pointsToUse), loyaltyPoints);
    if (!amt || !pts) {
      toast.error('Vui lòng nhập hóa đơn và số điểm');
      return;
    }
    try {
      const res = await loyaltyAPI.redeemPreview(amt, pts);
      setResult(res.data);
    } catch {
      const discount = Math.min(pts * REDEEM_RATE, amt * 0.5);
      const actualPts = Math.floor(discount / REDEEM_RATE);
      setResult({
        original_amount: amt,
        points_used: actualPts,
        discount_amount: actualPts * REDEEM_RATE,
        final_amount: amt - actualPts * REDEEM_RATE,
        remaining_points: loyaltyPoints - actualPts,
      });
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#BBF7D0] p-5 shadow-xs">
      <div className="flex items-center gap-2 mb-2">
        <Gift className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
        <h4 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
          Tính toán đổi điểm
        </h4>
      </div>
      <p className="text-xs text-[#475569] mb-3">
        Bạn có{' '}
        <strong className="text-[#14532D]">{loyaltyPoints.toLocaleString('vi-VN')} điểm</strong> · 1
        điểm = 100 đ giảm trừ
      </p>
      <form onSubmit={handleCalc} className="space-y-3">
        <label className="block">
          <span className="block text-xs font-bold text-[#14532D] mb-1">Giá trị hóa đơn (đ)</span>
          <input
            type="number"
            min="0"
            value={orderAmount}
            onChange={(e) => setOrderAmount(e.target.value)}
            placeholder="Ví dụ: 250000"
            className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
          />
        </label>
        <label className="block">
          <span className="block text-xs font-bold text-[#14532D] mb-1">Điểm muốn dùng</span>
          <input
            type="number"
            min="0"
            max={loyaltyPoints}
            value={pointsToUse}
            onChange={(e) => setPointsToUse(e.target.value)}
            placeholder={`Tối đa ${loyaltyPoints}`}
            className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
          />
        </label>
        <button
          type="submit"
          className="cursor-pointer w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] py-2.5 text-xs font-bold transition-colors"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>Tính toán</span>
        </button>
      </form>
      {result && (
        <div className="mt-4 bg-[#F0FDF4] rounded-xl p-4 space-y-1.5 text-sm border border-[#BBF7D0]">
          <div className="flex justify-between">
            <span className="text-[#475569]">Hóa đơn gốc</span>
            <strong className="tabular-nums">{result.original_amount?.toLocaleString('vi-VN')} đ</strong>
          </div>
          <div className="flex justify-between text-[#DC2626]">
            <span>Trừ điểm ({result.points_used} điểm)</span>
            <strong className="tabular-nums">-{result.discount_amount?.toLocaleString('vi-VN')} đ</strong>
          </div>
          <div className="flex justify-between text-[#15803D] font-extrabold text-base border-t border-[#BBF7D0] pt-1.5 mt-1">
            <span>Thanh toán</span>
            <strong className="tabular-nums">{result.final_amount?.toLocaleString('vi-VN')} đ</strong>
          </div>
          <p className="text-xs text-[#475569]">
            Còn lại: {result.remaining_points?.toLocaleString('vi-VN')} điểm
          </p>
        </div>
      )}
    </div>
  );
}
