import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { ordersAPI } from '../services/api';
import toast from 'react-hot-toast';

const STATUS_BADGE = {
  pending: {
    label: 'Chờ xử lý',
    classes: 'border-amber-200 bg-amber-50 text-[#A16207]',
    Icon: Clock,
  },
  approved: {
    label: 'Đã chấp thuận',
    classes: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]',
    Icon: CheckCircle2,
  },
  rejected: {
    label: 'Đã từ chối',
    classes: 'border-red-200 bg-red-50 text-[#DC2626]',
    Icon: XCircle,
  },
};

export default function OrderRequests({ orderId, onDecision }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    ordersAPI
      .requests(orderId)
      .then(({ data }) => {
        if (active) setItems(data.items);
      })
      .catch(() => {
        if (active) setError('Không tải được yêu cầu của đơn hàng');
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  async function decide(kind, approve) {
    setBusy(true);
    try {
      await ordersAPI.decideRequest(orderId, kind, approve);
      setItems((current) =>
        current.map((item) =>
          item.kind === kind ? { ...item, status: approve ? 'approved' : 'rejected' } : item,
        ),
      );
      await onDecision?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không xử lý được yêu cầu');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <p
        role="alert"
        className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-xs font-semibold text-[#DC2626]"
      >
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </p>
    );
  }

  return items.map((item) => {
    const isCancel = item.kind === 'cancel';
    const badge = STATUS_BADGE[item.status] || STATUS_BADGE.pending;
    const StatusIcon = badge.Icon;

    return (
      <div
        className="rounded-2xl border border-[#BBF7D0] bg-white p-4 sm:p-5 shadow-xs space-y-3 font-['Raleway','Be_Vietnam_Pro',sans-serif]"
        key={item.kind}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BBF7D0]/60 pb-2.5">
          <div className="flex items-center gap-2 text-[#14532D]">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
              {isCancel ? <XCircle className="h-4 w-4 text-[#DC2626]" /> : <RotateCcw className="h-4 w-4" />}
            </span>
            <strong className="font-['Lora',Georgia,serif] text-sm sm:text-base font-bold text-[#14532D]">
              {isCancel ? 'Yêu cầu hủy đơn' : 'Yêu cầu đổi trả'}
            </strong>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge.classes}`}
          >
            <StatusIcon className="h-3.5 w-3.5" />
            {badge.label}
          </span>
        </div>

        <p className="rounded-xl bg-[#F0FDF4]/60 px-3.5 py-2.5 text-xs sm:text-sm text-[#14532D] leading-relaxed">
          {item.reason}
        </p>

        {item.status === 'pending' && onDecision ? (
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => decide(item.kind, true)}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors duration-200 hover:bg-[#14532D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Chấp thuận
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => decide(item.kind, false)}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-bold text-[#DC2626] transition-colors duration-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              Từ chối
            </button>
          </div>
        ) : (
          <p className="text-xs font-semibold text-[#475569]">
            Trạng thái: <span className="text-[#14532D]">{badge.label}</span>
          </p>
        )}
      </div>
    );
  });
}
