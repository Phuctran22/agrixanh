import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { shippingAPI } from '../services/api';
import { getUser, hasRole } from '../store/authStore';
import { shippingError } from '../components/ShippingAddress';
import { EvidenceImage } from '../components/EvidenceMedia';

export const shipmentLabels = {
  creating: 'Đang tạo vận đơn',
  pending_pickup: 'Chờ lấy hàng',
  picked_up: 'Đã lấy hàng',
  at_hub: 'Đã kiểm tra tại hub',
  assigned: 'Đã phân công shipper',
  in_transit: 'Đang trung chuyển',
  out_for_delivery: 'Đang giao đến người nhận',
  delivered: 'Đã giao thành công',
  delivery_failed: 'Giao thất bại',
  returning: 'Đang hoàn hàng',
  returned: 'Đã hoàn hàng',
  cancelled: 'Đã hủy',
  lost_or_damaged: 'Thất lạc hoặc hư hỏng',
};

const packagingLabels = {
  carton: 'Thùng carton',
  foam: 'Thùng xốp',
  gel_ice: 'Thùng giữ lạnh với đá gel',
  insulated: 'Thùng cách nhiệt',
};

const issueLabels = {
  failed: 'Giao thất bại',
  damaged: 'Hàng hư hỏng',
  lost: 'Thất lạc',
  wrong_quality: 'Sai chất lượng',
};

const STEPPER_STAGES = [
  { key: 'pickup_wait', label: 'Chờ lấy hàng', icon: Clock, match: ['creating', 'pending_pickup'] },
  { key: 'picked_up', label: 'Đã lấy từ vườn', icon: Package, match: ['picked_up'] },
  {
    key: 'hub_process',
    label: 'Xử lý tại Hub',
    icon: Building2,
    match: ['at_hub', 'assigned', 'in_transit'],
  },
  { key: 'delivering', label: 'Đang giao hàng', icon: Truck, match: ['out_for_delivery'] },
  { key: 'delivered', label: 'Giao thành công', icon: CheckCircle2, match: ['delivered'] },
];

const getStageIndex = (status) => {
  const idx = STEPPER_STAGES.findIndex((s) => s.match.includes(status));
  return idx >= 0 ? idx : 0;
};

const money = (value) => Number(value || 0).toLocaleString('vi-VN') + ' đ';
const time = (value) => new Date(value).toLocaleString('vi-VN');

export function IssueForm({ onSubmit, busy }) {
  const [type, setType] = useState('damaged');
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        onSubmit({
          type,
          note: form.get('note'),
          evidence_urls: form.get('evidence') ? [form.get('evidence')] : [],
        });
      }}
    >
      <div className="flex items-center gap-3 border-b border-[#F0FDF4] pb-3.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEFCE8] border border-[#FDE68A] text-[#A16207] shrink-0">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
            Báo sự cố giao hàng
          </h2>
          <p className="text-xs text-[#475569]">
            Gửi phản ánh kèm hình ảnh hoặc video thực tế để sàn đối soát trách nhiệm bảo hiểm nông sản.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="block text-xs font-bold text-[#14532D] mb-1.5">Loại sự cố</span>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="cursor-pointer w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
          >
            {Object.entries(issueLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block text-xs font-bold text-[#14532D] mb-1.5">
            Liên kết ảnh hoặc video
          </span>
          <input
            type="url"
            name="evidence"
            placeholder="https://..."
            required={['damaged', 'wrong_quality'].includes(type)}
            className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
          />
        </label>
      </div>

      <label className="block">
        <span className="block text-xs font-bold text-[#14532D] mb-1.5">Mô tả</span>
        <textarea
          name="note"
          rows={3}
          maxLength={2000}
          placeholder="Mô tả chi tiết tình trạng kiện hàng khi nhận..."
          className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
        />
      </label>

      <div>
        <button
          type="submit"
          disabled={busy}
          className="cursor-pointer inline-flex items-center gap-2 min-h-10 rounded-xl border-2 border-[#A16207] bg-[#FEFCE8] hover:bg-amber-100 text-[#A16207] px-4 text-xs font-bold transition-colors disabled:opacity-50"
        >
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          <span>Gửi sự cố</span>
        </button>
      </div>
    </form>
  );
}

export default function ShippingTracking() {
  const { shipmentId } = useParams();
  const [shipment, setShipment] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const user = getUser();
  const isAdmin = hasRole(user, 'ADMIN');
  const canReport = hasRole(user, 'BUYER') || hasRole(user, 'SELLER');

  const load = async () => setShipment((await shippingAPI.tracking(shipmentId)).data);

  useEffect(() => {
    let active = true;
    shippingAPI
      .tracking(shipmentId)
      .then(({ data }) => {
        if (active) setShipment(data);
      })
      .catch((err) => {
        if (active) setError(shippingError(err, 'Không tải được vận đơn'));
      });
    return () => {
      active = false;
    };
  }, [shipmentId]);

  async function run(operation) {
    setBusy(true);
    setError('');
    try {
      await operation();
      await load();
    } catch (err) {
      setError(shippingError(err));
    } finally {
      setBusy(false);
    }
  }

  const stageIdx = shipment ? getStageIndex(shipment.status) : 0;
  const isExceptionStatus =
    shipment &&
    ['delivery_failed', 'returning', 'returned', 'cancelled', 'lost_or_damaged'].includes(
      shipment.status
    );

  return (
    <div className="bg-[#F0FDF4] text-[#14532D] font-['Raleway','Be_Vietnam_Pro',sans-serif] min-h-[75vh]">
      <section className="mx-auto max-w-4xl px-4 sm:px-6 py-8 pb-14 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] mb-1">
              <Truck className="h-4 w-4" aria-hidden="true" />
              <span>Điều phối chuỗi cung ứng tươi sống</span>
            </span>
            <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D]">
              Theo dõi vận đơn
            </h1>
          </div>
          {shipment && (
            <button
              type="button"
              className="cursor-pointer inline-flex items-center gap-1.5 min-h-10 rounded-xl border-2 border-[#15803D] bg-white hover:bg-[#DCFCE7] text-[#15803D] px-4 text-xs font-bold transition-colors disabled:opacity-50"
              disabled={busy}
              onClick={() => run(async () => {})}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#DC2626]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        {!shipment && !error && (
          <div
            role="status"
            className="rounded-2xl border border-[#BBF7D0] bg-white p-6 flex items-center gap-3 text-sm text-[#475569]"
          >
            <Clock className="h-4 w-4 animate-spin text-[#15803D]" aria-hidden="true" />
            <span>Đang tải vận đơn...</span>
          </div>
        )}

        {shipment && (
          <>
            {/* Overview & 5-Stage Stepper */}
            <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5 sm:p-6 shadow-xs space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F0FDF4] pb-4">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-[#475569] block">
                    Mã vận đơn định danh
                  </span>
                  <strong className="block font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#14532D] break-all">
                    {shipment.tracking_code || shipment.id}
                  </strong>
                  <p className="text-xs font-medium text-[#475569]">{shipment.service_name}</p>
                </div>

                <span
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold ${
                    isExceptionStatus
                      ? 'border-red-200 bg-red-50 text-[#DC2626]'
                      : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isExceptionStatus
                        ? 'bg-[#DC2626]'
                        : shipment.status === 'delivered'
                          ? 'bg-[#15803D]'
                          : 'bg-[#22C55E]'
                    }`}
                  />
                  <span>{shipmentLabels[shipment.status] || shipment.status}</span>
                </span>
              </div>

              {/* 5-Stage Progress Stepper */}
              {!isExceptionStatus && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {STEPPER_STAGES.map((stage, idx) => {
                    const Icon = stage.icon;
                    const done = idx < stageIdx || shipment.status === 'delivered';
                    const current = idx === stageIdx && shipment.status !== 'delivered';
                    return (
                      <div
                        key={stage.key}
                        className={`flex flex-col items-center rounded-2xl border p-3 text-center transition-colors ${
                          current
                            ? 'border-[#15803D] bg-[#F0FDF4] ring-1 ring-[#15803D]'
                            : done
                              ? 'border-[#BBF7D0] bg-[#F0FDF4]/60'
                              : 'border-[#BBF7D0]/60 bg-white opacity-65'
                        }`}
                      >
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-full ${
                            current || done
                              ? 'bg-[#15803D] text-white'
                              : 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#475569]'
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <span className="mt-2 text-xs font-bold text-[#14532D]">{stage.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Hub Route & Assigned Shipper Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-2.5 text-xs text-[#475569]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#15803D]">
                      Lộ trình Hub và kiện hàng
                    </span>
                    <Building2 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  </div>

                  <p>
                    Đơn hàng: <strong className="text-[#14532D]">#{shipment.order_id}</strong> · Phí{' '}
                    <strong className="text-[#14532D]">{money(shipment.fee)}</strong> · Dự kiến{' '}
                    <strong className="text-[#14532D]">{shipment.eta_hours} giờ</strong>
                  </p>

                  {(shipment.source_hub ||
                    shipment.dest_hub ||
                    shipment.source_hub_id ||
                    shipment.hub_id) && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-[#14532D] font-semibold">
                      <Building2 className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                      <span className="truncate inline-flex items-center gap-1.5">
                        <span>
                          Tuyến Hub:{' '}
                          {shipment.source_hub?.name || shipment.source_hub_id || 'Hub nguồn'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                        <span>{shipment.dest_hub?.name || shipment.hub_id || 'Hub đích'}</span>
                      </span>
                    </div>
                  )}

                  <p className="flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                    <span>
                      Bao bì: {packagingLabels[shipment.packaging_type] || shipment.packaging_type}
                    </span>
                  </p>
                </div>

                <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-2.5 text-xs text-[#475569]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#15803D]">
                      Điều phối và Shipper phụ trách
                    </span>
                    <UserCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  </div>

                  <p>
                    Hình thức bàn giao:{' '}
                    <strong className="text-[#14532D]">
                      {shipment.handover_method === 'dropoff'
                        ? 'Nhà vườn tự mang ra Hub'
                        : 'Shipper đến lấy tận nơi'}
                    </strong>
                  </p>

                  {shipment.pickup_slot && shipment.handover_method !== 'dropoff' && (
                    <p className="flex items-center gap-1.5 text-[#14532D]">
                      <Clock className="w-3.5 h-3.5 text-[#A16207] shrink-0" aria-hidden="true" />
                      <span>
                        Khung giờ lấy hàng: <strong>{shipment.pickup_slot}</strong>
                      </span>
                    </p>
                  )}

                  <div className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3 py-2">
                    <UserCheck className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                    <div>
                      <span className="text-[#475569]">Shipper phụ trách: </span>
                      {shipment.assigned_courier ? (
                        <strong className="text-[#15803D]">
                          {shipment.assigned_courier.full_name} ·{' '}
                          {shipment.assigned_courier.phone} ({shipment.assigned_courier.vehicle_type})
                        </strong>
                      ) : (
                        <span className="text-[#475569]">Đang chờ phân công</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {(shipment.status === 'pending_pickup' ||
                (isAdmin && shipment.status === 'delivery_failed')) && (
                <div className="flex flex-wrap gap-2.5 border-t border-[#F0FDF4] pt-4">
                  {shipment.status === 'pending_pickup' && (
                    <button
                      type="button"
                      className="cursor-pointer inline-flex items-center gap-1.5 min-h-10 rounded-xl border border-red-200 px-4 text-xs font-bold text-[#DC2626] hover:bg-red-50 transition-colors disabled:opacity-50"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm('Hủy vận đơn và đơn hàng tương ứng?')) {
                          run(() => shippingAPI.cancel(shipmentId));
                        }
                      }}
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Hủy vận đơn</span>
                    </button>
                  )}
                  {isAdmin && shipment.status === 'delivery_failed' && (
                    <>
                      <button
                        type="button"
                        className="cursor-pointer inline-flex items-center gap-1.5 min-h-10 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-4 text-xs font-bold transition-colors disabled:opacity-50"
                        disabled={busy}
                        onClick={() => run(() => shippingAPI.retry(shipmentId))}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Yêu cầu giao lại</span>
                      </button>
                      <button
                        type="button"
                        className="cursor-pointer inline-flex items-center gap-1.5 min-h-10 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] px-4 text-xs font-bold transition-colors disabled:opacity-50"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Yêu cầu hoàn vận đơn về nhà vườn?')) {
                            run(() => shippingAPI.returnShipment(shipmentId));
                          }
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Yêu cầu hoàn hàng</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Detailed Timeline Log */}
            <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#F0FDF4] pb-3">
                <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                  Hành trình vận chuyển
                </h2>
                <span className="text-xs font-semibold text-[#475569]">
                  {shipment.events.length} mốc cập nhật
                </span>
              </div>

              <ol className="relative border-l-2 border-[#BBF7D0] ml-3 pl-6 space-y-4">
                {[...shipment.events].reverse().map((event, idx) => {
                  const isLatest = idx === 0;
                  return (
                    <li key={event.id} className="relative space-y-1.5">
                      <span
                        className={`absolute -left-[31px] top-1.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white ${
                          isLatest ? 'bg-[#15803D] ring-4 ring-[#F0FDF4]' : 'bg-[#22C55E]'
                        }`}
                      />
                      <div
                        className={`rounded-2xl border p-3.5 ${
                          isLatest
                            ? 'border-[#BBF7D0] bg-[#F0FDF4]'
                            : 'border-[#BBF7D0]/60 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-sm font-bold text-[#14532D]">
                            {shipmentLabels[event.internal_status] || event.internal_status}
                          </strong>
                          <time
                            className="rounded-lg bg-white px-2.5 py-0.5 text-xs font-medium text-[#475569] border border-[#BBF7D0]"
                            dateTime={event.occurred_at}
                          >
                            {time(event.occurred_at)}
                          </time>
                        </div>
                        {event.note && (
                          <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                            {event.note}
                          </p>
                        )}
                        {event.evidence_urls?.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2.5">
                            {event.evidence_urls.map((url) => (
                              <EvidenceImage
                                key={url}
                                src={url}
                                alt="Bằng chứng giao nhận"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {shipment.packaging_evidence?.length > 0 && (
                <div className="pt-4 border-t border-[#F0FDF4] space-y-2.5">
                  <h3 className="text-xs font-bold text-[#15803D]">
                    Bằng chứng đóng gói tại nhà vườn
                  </h3>
                  <div className="flex flex-wrap gap-2.5">
                    {shipment.packaging_evidence.map((url) => (
                      <EvidenceImage key={url} src={url} alt="Bằng chứng đóng gói" />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {canReport && !['creating', 'pending_pickup', 'cancelled'].includes(shipment.status) && (
              <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5 sm:p-6 shadow-xs">
                <IssueForm
                  busy={busy}
                  onSubmit={(data) =>
                    run(() => shippingAPI.issue({ ...data, shipment_id: shipmentId }))
                  }
                />
              </div>
            )}

            {shipment.issues.map((issue) => (
              <div
                className="rounded-2xl border border-[#FDE68A] bg-[#FEFCE8]/70 p-5 sm:p-6 shadow-xs space-y-4"
                key={issue.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FDE68A] pb-3">
                  <strong className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                    {issueLabels[issue.type]} ·{' '}
                    {issue.status === 'open' ? 'Đang xử lý' : 'Đã xử lý'}
                  </strong>
                  <span
                    className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                      issue.status === 'open'
                        ? 'bg-amber-100 text-[#A16207]'
                        : 'bg-[#DCFCE7] text-[#15803D]'
                    }`}
                  >
                    {issue.status === 'open' ? 'Đang xử lý' : 'Đã xử lý'}
                  </span>
                </div>

                {issue.note && <p className="text-xs text-[#475569]">{issue.note}</p>}

                {issue.evidence_urls?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {issue.evidence_urls.map((url) => (
                      <EvidenceImage key={url} src={url} alt="Bằng chứng sự cố" />
                    ))}
                  </div>
                )}

                {isAdmin && issue.status === 'open' && (
                  <form
                    className="grid gap-3 rounded-2xl border border-[#BBF7D0] bg-white p-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const fields = new FormData(event.currentTarget);
                      run(() =>
                        shippingAPI.resolve(issue.id, {
                          ...Object.fromEntries(fields),
                          refund_amount: Number(fields.get('refund_amount')),
                        })
                      );
                    }}
                  >
                    {shipment.ai_prediction_ids?.length > 0 && (
                      <div className="rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] p-3 text-xs">
                        <Link
                          to="/admin/ai-logs"
                          className="cursor-pointer inline-flex items-center gap-1 font-bold text-[#15803D] underline"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tra cứu kết quả kiểm định AI</span>
                        </Link>
                        <p className="mt-1 font-mono text-[11px] break-all text-[#475569]">
                          {shipment.ai_prediction_ids.join(', ')}
                        </p>
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="block">
                        <span className="block text-xs font-bold text-[#14532D] mb-1">
                          Bên chịu trách nhiệm
                        </span>
                        <select
                          name="liable_party"
                          className="cursor-pointer w-full rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-xs text-[#14532D]"
                        >
                          <option value="seller">Nhà vườn</option>
                          <option value="carrier">Đơn vị vận chuyển</option>
                          <option value="platform">Sàn</option>
                          <option value="buyer">Người mua</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="block text-xs font-bold text-[#14532D] mb-1">
                          Số tiền đã hoàn
                        </span>
                        <input
                          name="refund_amount"
                          type="number"
                          min="0"
                          defaultValue={0}
                          required
                          className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-xs text-[#14532D]"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-xs font-bold text-[#14532D] mb-1">
                          Mã tham chiếu hoàn tiền
                        </span>
                        <input
                          name="refund_reference"
                          maxLength={180}
                          className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-xs text-[#14532D]"
                        />
                      </label>
                    </div>

                    <label className="block">
                      <span className="block text-xs font-bold text-[#14532D] mb-1">Kết luận</span>
                      <textarea
                        name="resolution"
                        required
                        minLength={3}
                        maxLength={2000}
                        rows={3}
                        className="w-full rounded-xl border border-[#BBF7D0] bg-white p-3 text-xs text-[#14532D]"
                      />
                    </label>

                    <button
                      type="submit"
                      className="cursor-pointer inline-flex items-center gap-1.5 min-h-10 w-fit rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-5 text-xs font-bold transition-colors disabled:opacity-50"
                      disabled={busy}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Lưu kết luận</span>
                    </button>
                  </form>
                )}

                {issue.resolution && (
                  <div className="rounded-xl border border-[#BBF7D0] bg-white p-3 text-xs text-[#14532D]">
                    <strong className="block text-[#15803D] mb-0.5">Kết luận xử lý:</strong>
                    <p>{issue.resolution}</p>
                  </div>
                )}

                {issue.refund_amount > 0 && (
                  <p className="text-xs font-bold text-[#15803D]">
                    Đã hoàn {money(issue.refund_amount)}
                  </p>
                )}
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
