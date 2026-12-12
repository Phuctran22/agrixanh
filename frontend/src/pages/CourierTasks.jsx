import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Phone,
  QrCode,
  RefreshCw,
  RotateCcw,
  Truck,
  Wallet,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { shippingAPI } from '../services/api';
import { shippingError } from '../components/ShippingAddress';
import { EvidenceUploader, isValidEvidenceInput } from '../components/EvidenceMedia';
import { shipmentLabels } from './ShippingTracking';

const currency = (value) => Number(value || 0).toLocaleString('vi-VN') + ' ₫';

const TASK_TYPE_CONFIG = {
  pickup: {
    badge: 'LẤY HÀNG TẠI NHÀ VƯỜN',
    color: 'bg-amber-50 text-[#A16207] border-amber-300',
    accent: 'border-l-4 border-l-[#A16207]',
    Icon: Package,
  },
  delivery: {
    badge: 'GIAO HÀNG CHO KHÁCH',
    color: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    accent: 'border-l-4 border-l-[#15803D]',
    Icon: Truck,
  },
  return: {
    badge: 'HOÀN HÀNG',
    color: 'bg-red-50 text-[#DC2626] border-red-300',
    accent: 'border-l-4 border-l-[#DC2626]',
    Icon: RotateCcw,
  },
};

const PACKAGING_LABELS = {
  carton: 'Thùng carton',
  foam: 'Thùng xốp',
  gel_ice: 'Thùng giữ lạnh (đá gel)',
  insulated: 'Thùng cách nhiệt',
};

const EVIDENCE_REQUIRED_STATUSES = new Set([
  'at_hub',
  'delivered',
  'delivery_failed',
  'lost_or_damaged',
]);

const inputControlClass =
  'w-full min-h-11 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-sm text-[#14532D] placeholder:text-[#475569]/70 transition-colors duration-200 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20';

function CourierTaskCard({ task, busy, onSubmitStatus }) {
  const [status, setStatus] = useState(task.next_statuses[0] || '');
  const [trackingCode, setTrackingCode] = useState('');
  const [note, setNote] = useState('');
  const [evidenceUrls, setEvidenceUrls] = useState([]);
  const [urlDraft, setUrlDraft] = useState('');
  const [localError, setLocalError] = useState('');

  const typeCfg = TASK_TYPE_CONFIG[task.type] || {
    badge: String(task.type || '').toUpperCase(),
    color: 'bg-slate-100 text-slate-800 border-slate-300',
    accent: 'border-l-4 border-l-slate-400',
    Icon: Truck,
  };
  const TypeIcon = typeCfg.Icon;
  const needsEvidence = EVIDENCE_REQUIRED_STATUSES.has(status);
  const isSimplePickupConfirm =
    task.shipment_status === 'pending_pickup' && status === 'picked_up';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLocalError('');

    if (!status) return;
    if (trackingCode.trim() !== (task.tracking_code || '')) {
      setLocalError('Mã vận đơn nhập vào chưa khớp với mã trên kiện hàng.');
      return;
    }

    let finalEvidence = [...evidenceUrls];
    const trimmedDraft = urlDraft.trim();
    if (trimmedDraft) {
      if (!isValidEvidenceInput(trimmedDraft)) {
        setLocalError('Liên kết bằng chứng chưa hợp lệ. Cần bắt đầu bằng http:// hoặc https://');
        return;
      }
      if (!finalEvidence.includes(trimmedDraft)) {
        finalEvidence = [...finalEvidence, trimmedDraft];
      }
    }

    if (needsEvidence && finalEvidence.length === 0) {
      setLocalError('Trạng thái này yêu cầu ít nhất 1 ảnh hoặc liên kết bằng chứng xác nhận.');
      return;
    }

    const ok = await onSubmitStatus(task.id, {
      status,
      note: note.trim(),
      tracking_code: trackingCode.trim(),
      evidence_urls: finalEvidence,
    });
    if (ok) {
      setTrackingCode('');
      setNote('');
      setEvidenceUrls([]);
      setUrlDraft('');
    }
  };

  return (
    <article
      className={`rounded-2xl border border-[#BBF7D0] bg-white p-5 sm:p-6 shadow-xs space-y-4 transition-colors duration-200 hover:border-[#15803D] ${typeCfg.accent}`}
    >
      {/* Task Card Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-[#BBF7D0]/60">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold tracking-wide ${typeCfg.color}`}
          >
            <TypeIcon className="h-3.5 w-3.5" />
            {typeCfg.badge}
          </span>
          <strong className="font-['Lora',Georgia,serif] font-bold text-base sm:text-lg text-[#14532D] break-all">
            {task.tracking_code}
          </strong>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-bold text-[#15803D]">
          <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
          {shipmentLabels[task.shipment_status] || task.shipment_status}
        </span>
      </div>

      {/* Route & Schedule Metadata */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-4 text-xs">
        <div className="space-y-1.5">
          <p className="font-semibold text-[#14532D] flex flex-wrap items-center gap-1.5">
            <Building2 className="w-4 h-4 text-[#15803D] shrink-0" />
            <span>Tuyến Hub:</span>
            <span className="inline-flex items-center gap-1 font-extrabold text-[#14532D]">
              {task.source_hub_id || 'Hub nguồn'}
              <ArrowRight className="h-3.5 w-3.5 text-[#15803D]" />
              {task.hub_id || 'Hub đích'}
            </span>
          </p>
          {task.is_inter_province && (
            <p className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#A16207] border border-amber-200">
              Chặng liên tỉnh (bàn giao qua xe trung chuyển)
            </p>
          )}
          <p className="text-[#475569] flex items-center gap-1.5">
            <Package className="w-4 h-4 text-[#15803D] shrink-0" />
            Bao bì:{' '}
            <strong className="text-[#14532D]">
              {PACKAGING_LABELS[task.packaging_type] || task.packaging_type}
            </strong>
          </p>
        </div>

        <div className="space-y-1.5 sm:text-right flex flex-col justify-center">
          <p className="text-sm font-extrabold text-[#15803D] flex sm:justify-end items-center gap-1.5">
            <Banknote className="h-4 w-4 shrink-0" />
            Thu hộ (COD):{' '}
            <span className={task.cod_amount > 0 ? 'text-[#A16207]' : 'text-[#15803D]'}>
              {task.cod_amount > 0 ? currency(task.cod_amount) : '0 ₫ (Đã thanh toán)'}
            </span>
          </p>
          {task.pickup_slot && (
            <p className="text-[#14532D] font-semibold flex sm:justify-end items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#A16207] shrink-0" />
              Khung giờ lấy: {task.pickup_slot}
            </p>
          )}
        </div>
      </div>

      {/* Contact Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {task.origin && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#A16207]">
              <MapPin className="h-3.5 w-3.5 text-[#A16207]" />
              {task.type === 'return'
                ? 'Địa chỉ hoàn hàng về Nhà vườn'
                : 'Điểm lấy hàng (Nhà vườn)'}
            </span>
            <p className="font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D]">
              {task.origin.recipient_name}
            </p>
            <p className="text-[#14532D] flex items-center gap-1.5 font-semibold">
              <Phone className="w-3.5 h-3.5 text-[#15803D]" /> {task.origin.phone}
            </p>
            <p className="text-[#475569] flex items-start gap-1.5 leading-relaxed">
              <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#475569]" />
              <span>{task.origin.full_text}</span>
            </p>
          </div>
        )}

        {task.type !== 'return' && task.destination && (
          <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/70 p-4 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#15803D]">
              <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
              Người nhận hàng
            </span>
            <p className="font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D]">
              {task.destination.recipient_name}
            </p>
            <p className="text-[#14532D] flex items-center gap-1.5 font-semibold">
              <Phone className="w-3.5 h-3.5 text-[#15803D]" /> {task.destination.phone}
            </p>
            <p className="text-[#475569] flex items-start gap-1.5 leading-relaxed">
              <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#475569]" />
              <span>{task.destination.full_text}</span>
            </p>
          </div>
        )}
      </div>

      {/* Update Form */}
      {task.next_statuses.length > 0 ? (
        <form
          className="grid gap-3.5 pt-3.5 border-t border-[#BBF7D0]/60"
          onSubmit={handleSubmit}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="block text-xs font-bold text-[#14532D]">Cập nhật trạng thái</span>
              <select
                value={status}
                onChange={(e) => {
                  setLocalError('');
                  setStatus(e.target.value);
                }}
                className={`${inputControlClass} cursor-pointer`}
                required
              >
                {task.next_statuses.map((st) => (
                  <option key={st} value={st}>
                    {shipmentLabels[st] || st}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <label className="block space-y-1.5">
                <span className="flex items-center justify-between text-xs font-bold text-[#14532D]">
                  <span>Quét hoặc nhập mã vận đơn</span>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError('');
                      setTrackingCode(task.tracking_code || '');
                    }}
                    className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-bold text-[#15803D] hover:underline rounded px-1 focus-visible:outline-2 focus-visible:outline-[#15803D]"
                  >
                    <QrCode className="h-3 w-3" />
                    Khớp mã nhanh
                  </button>
                </span>
                <input
                  value={trackingCode}
                  onChange={(e) => {
                    setLocalError('');
                    setTrackingCode(e.target.value);
                  }}
                  placeholder={`Nhập ${task.tracking_code}`}
                  autoComplete="off"
                  className={inputControlClass}
                  required
                />
              </label>
            </div>
          </div>

          {isSimplePickupConfirm ? (
            <p className="text-xs text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-3.5 py-2.5 leading-relaxed">
              Xác nhận bàn giao từ Nhà vườn: chỉ cần nhập hoặc quét đúng mã vận đơn{' '}
              <strong className="text-[#15803D]">{task.tracking_code}</strong> rồi bấm{' '}
              <strong>Lưu trạng thái</strong>.
            </p>
          ) : (
            <EvidenceUploader
              value={evidenceUrls}
              onChange={setEvidenceUrls}
              urlDraft={urlDraft}
              onUrlDraftChange={setUrlDraft}
              shipmentId={task.shipment_id}
              label={
                needsEvidence
                  ? 'Ảnh / liên kết bằng chứng (Bắt buộc)'
                  : 'Ảnh / liên kết bằng chứng (Tùy chọn)'
              }
              helperText={
                needsEvidence
                  ? 'Chụp ảnh kiện hàng tại Hub / lúc giao hoặc dán URL bằng chứng.'
                  : 'Có thể đính kèm ảnh chụp hoặc bỏ qua ở bước này.'
              }
              required={needsEvidence}
              disabled={busy}
            />
          )}

          <label className="block space-y-1.5">
            <span className="block text-xs font-bold text-[#14532D]">Ghi chú giao nhận</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1500}
              placeholder="Ví dụ: Đã nhận đủ kiện từ nhà vườn / Khách hẹn giao lại…"
              className={inputControlClass}
            />
          </label>

          {localError && (
            <p
              role="alert"
              className="flex items-center gap-2 text-xs font-semibold text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {localError}
            </p>
          )}

          <div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A16207] px-6 py-2.5 text-xs font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#854D0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {busy ? 'Đang cập nhật…' : 'Lưu trạng thái'}
            </button>
          </div>
        </form>
      ) : (
        <p className="text-xs font-medium text-[#475569] bg-[#F0FDF4]/60 border border-[#BBF7D0]/60 rounded-xl px-3.5 py-2.5">
          Chặng này đã hoàn tất hoặc đang chờ Hub xử lý bước tiếp theo.
        </p>
      )}
    </article>
  );
}

export default function CourierTasks() {
  const [tasks, setTasks] = useState(null);
  const [filterType, setFilterType] = useState('all');
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const res = await shippingAPI.tasks();
    setTasks(res.data.items || []);
  };

  useEffect(() => {
    refresh().catch((err) => setError(shippingError(err, 'Không tải được nhiệm vụ')));
  }, []);

  async function run(action) {
    setError('');
    setBusy(true);
    try {
      await action();
      await refresh();
      return true;
    } catch (err) {
      const msg = shippingError(err);
      setError(msg);
      toast.error(msg);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const handleUpdateTaskStatus = async (taskId, payload) => {
    return run(async () => {
      await shippingAPI.taskStatus(taskId, payload);
      toast.success('Đã cập nhật trạng thái nhiệm vụ');
    });
  };

  const pickupCount = tasks?.filter((t) => t.type === 'pickup').length || 0;
  const deliveryCount = tasks?.filter((t) => t.type === 'delivery').length || 0;
  const returnCount = tasks?.filter((t) => t.type === 'return').length || 0;
  const totalCod =
    tasks?.reduce((acc, cur) => acc + Number(cur.cod_amount || 0), 0) || 0;

  const visibleTasks = useMemo(() => {
    if (!tasks) return [];
    if (filterType === 'all') return tasks;
    return tasks.filter((t) => t.type === filterType);
  }, [tasks, filterType]);

  return (
    <section className="content max-w-4xl pb-12 space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      {/* Shipper Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#BBF7D0] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] mb-1">
            <Truck className="h-4 w-4" />
            Bàn làm việc Điều vận & Giao nhận
          </span>
          <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            Nhiệm vụ Shipper
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            Danh sách đơn lấy hàng tại nhà vườn, giao cho khách và hoàn hàng trong ca làm việc
          </p>
        </div>
        <button
          type="button"
          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#15803D] bg-white px-4 py-2 text-xs font-bold text-[#15803D] transition-colors duration-200 hover:bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy}
          onClick={() => run(async () => {})}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Làm mới
        </button>
      </div>

      {/* Shift Summary KPI Strip */}
      {tasks && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
            <span className="text-[11px] font-bold text-[#475569]">Lấy tại nhà vườn</span>
            <strong className="mt-1 block font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#A16207]">
              {pickupCount} đơn
            </strong>
          </div>
          <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
            <span className="text-[11px] font-bold text-[#475569]">Giao cho khách</span>
            <strong className="mt-1 block font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#15803D]">
              {deliveryCount} đơn
            </strong>
          </div>
          <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
            <span className="text-[11px] font-bold text-[#475569]">Chặng hoàn hàng</span>
            <strong className="mt-1 block font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#DC2626]">
              {returnCount} đơn
            </strong>
          </div>
          <div className="rounded-2xl border border-[#15803D] bg-gradient-to-br from-[#14532D] to-[#15803D] p-4 text-white shadow-sm">
            <span className="text-[11px] font-bold text-[#BBF7D0]">Tổng COD trong ca</span>
            <strong className="mt-1 block font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold">
              {currency(totalCod)}
            </strong>
          </div>
        </div>
      )}

      {/* Task Type Quick Filter */}
      {tasks && tasks.length > 0 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo loại nhiệm vụ">
          {[
            { key: 'all', label: `Tất cả (${tasks.length})` },
            { key: 'pickup', label: `Lấy tại nhà vườn (${pickupCount})` },
            { key: 'delivery', label: `Giao cho khách (${deliveryCount})` },
            { key: 'return', label: `Hoàn hàng (${returnCount})` },
          ].map((tab) => {
            const active = filterType === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterType(tab.key)}
                className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
                  active
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'border border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 text-xs font-semibold text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-4 py-3"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      {!tasks && !error && (
        <div
          role="status"
          className="rounded-2xl border border-[#BBF7D0] bg-white p-6 flex items-center gap-3 text-sm text-[#475569]"
        >
          <Clock className="h-4 w-4 animate-spin text-[#15803D]" />
          <span>Đang tải nhiệm vụ…</span>
        </div>
      )}

      {tasks?.length === 0 && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white flex flex-col items-center justify-center text-center py-12 px-4 space-y-2.5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
            <Truck className="h-7 w-7" />
          </div>
          <p className="font-['Lora',Georgia,serif] font-bold text-[#14532D] text-base">
            Chưa có nhiệm vụ đang thực hiện.
          </p>
          <p className="text-xs text-[#475569] max-w-sm">
            Kiểm tra trạng thái ca làm việc hoặc bấm Làm mới khi có đơn mới được phân công.
          </p>
        </div>
      )}

      {tasks && tasks.length > 0 && visibleTasks.length === 0 && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-8 text-center text-xs font-medium text-[#475569]">
          Không có nhiệm vụ nào thuộc nhóm đã chọn.
        </div>
      )}

      <div className="space-y-4">
        {visibleTasks.map((task) => (
          <CourierTaskCard
            key={`${task.id}-${task.shipment_status}`}
            task={task}
            busy={busy}
            onSubmitStatus={handleUpdateTaskStatus}
          />
        ))}
      </div>

      {/* COD Shift Handover Form */}
      <form
        className="rounded-2xl border border-[#BBF7D0] bg-gradient-to-br from-white to-[#F0FDF4] p-5 sm:p-6 shadow-xs grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          run(async () => {
            const res = await shippingAPI.submitHandover({
              shift_date: form.get('shift_date'),
              handed_over: Number(form.get('handed_over')),
            });
            setReceipt(res.data);
            toast.success('Đã gửi phiếu nộp tiền thu hộ');
          });
        }}
      >
        <div className="flex items-center gap-3 border-b border-[#BBF7D0]/60 pb-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#15803D] text-white shadow-xs">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-['Lora',Georgia,serif] font-bold text-base sm:text-lg text-[#14532D]">
              Nộp tiền thu hộ (COD) theo ca
            </h2>
            <p className="text-xs text-[#475569]">
              Kết thúc ca giao hàng, lập phiếu bàn giao tiền mặt COD cho bộ phận kế toán tại Hub.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="block text-xs font-bold text-[#14532D]">Ngày giao</span>
            <input name="shift_date" type="date" required className={inputControlClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs font-bold text-[#14532D]">Số tiền nộp (₫)</span>
            <input
              name="handed_over"
              type="number"
              min="0"
              placeholder="VD: 1250000"
              required
              className={inputControlClass}
            />
          </label>
        </div>

        <div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A16207] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#854D0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            Gửi phiếu nộp tiền
          </button>
        </div>

        {receipt && (
          <p
            role="status"
            className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#15803D] bg-white border border-[#BBF7D0] rounded-xl px-4 py-3"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Phiếu #{receipt.id} — Dự kiến {currency(receipt.expected_cod)}, Đã nộp{' '}
              {currency(receipt.handed_over)}
            </span>
          </p>
        )}
      </form>
    </section>
  );
}
