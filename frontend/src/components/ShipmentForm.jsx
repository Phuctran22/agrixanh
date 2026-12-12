import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Clock, Package, Truck } from 'lucide-react';
import { shippingAPI } from '../services/api';
import { shippingError } from './ShippingAddress';
import { EvidenceImage, EvidenceUploader, isValidEvidenceInput } from './EvidenceMedia';

export { EvidenceImage };

const TIME_SLOTS = ['08:00 - 12:00', '13:00 - 17:00', '17:00 - 20:00'];

function formatShortDate(offsetDays) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const label = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  return offsetDays === 0 ? `Hôm nay (${label})` : `Ngày mai (${label})`;
}

const selectControlClass =
  'w-full min-h-11 rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-sm text-[#14532D] transition-colors duration-200 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 cursor-pointer';

export function ShipmentForm({ order, onCreated }) {
  const [handoverMethod, setHandoverMethod] = useState('pickup');
  const [pickupDay, setPickupDay] = useState('today');
  const [pickupTime, setPickupTime] = useState(TIME_SLOTS[0]);
  const [packagingType, setPackagingType] = useState('carton');
  const [evidenceUrls, setEvidenceUrls] = useState([]);
  const [urlDraft, setUrlDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const dayOptions = useMemo(() => ([
    { value: 'today', label: formatShortDate(0) },
    { value: 'tomorrow', label: formatShortDate(1) },
  ]), []);

  if (order.shipment_id && order.shipment_status !== 'creating') {
    return (
      <Link
        className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#15803D] bg-white px-4 py-2 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-xs font-bold text-[#15803D] transition-colors duration-200 hover:bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
        to={'/tracking/' + order.shipment_id}
      >
        <Truck className="h-4 w-4" />
        Theo dõi vận đơn
      </Link>
    );
  }
  if (!order.checkout_id || order.order_status !== 'confirmed') return null;
  if (order.payment_method !== 'cod' && order.payment_status !== 'paid') {
    return (
      <p className="font-['Raleway','Be_Vietnam_Pro',sans-serif] text-xs font-semibold text-[#A16207] bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
        Chờ xác nhận thanh toán để tạo vận đơn.
      </p>
    );
  }

  const retry = order.shipment_status === 'creating';

  async function submit(event) {
    event.preventDefault();
    setError('');

    let finalEvidence = [...evidenceUrls];
    const trimmedDraft = urlDraft.trim();
    if (trimmedDraft) {
      if (!isValidEvidenceInput(trimmedDraft)) {
        setError('Liên kết bằng chứng chưa hợp lệ. Cần bắt đầu bằng http:// hoặc https://');
        return;
      }
      if (!finalEvidence.includes(trimmedDraft)) {
        finalEvidence = [...finalEvidence, trimmedDraft];
      }
    }

    if (!retry && finalEvidence.length === 0) {
      setError('Vui lòng tải lên ít nhất 1 ảnh đóng gói hoặc dán liên kết bằng chứng.');
      return;
    }

    const dayLabel = dayOptions.find((d) => d.value === pickupDay)?.label || formatShortDate(0);
    const pickupSlot = handoverMethod === 'pickup' ? `${dayLabel} · ${pickupTime}` : '';

    setBusy(true);
    try {
      await shippingAPI.create({
        order_id: order.id,
        packaging_type: packagingType,
        handover_method: handoverMethod,
        pickup_slot: pickupSlot,
        evidence_urls: finalEvidence,
      });
      setUrlDraft('');
      await onCreated?.();
    } catch (err) {
      setError(shippingError(err, 'Không thể chuẩn bị hàng và tạo vận đơn'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4 font-['Raleway','Be_Vietnam_Pro',sans-serif]" onSubmit={submit}>
      {!retry && (
        <>
          <div className="space-y-2">
            <span className="block text-xs font-bold text-[#14532D]">
              Hình thức bàn giao hàng
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setHandoverMethod('pickup')}
                className={`cursor-pointer text-left rounded-2xl border p-3.5 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
                  handoverMethod === 'pickup'
                    ? 'border-[#15803D] bg-white ring-2 ring-[#15803D]/20 shadow-xs'
                    : 'border-[#BBF7D0] bg-[#F0FDF4]/60 hover:bg-[#F0FDF4]'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-[#14532D]">
                  <Truck className="w-4 h-4 text-[#15803D]" />
                  Shipper đến lấy tận nơi
                </div>
                <p className="text-[11px] text-[#475569] mt-1 leading-relaxed">
                  Điều phối Shipper Hub nguồn tới địa chỉ nhà vườn theo lịch hẹn.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setHandoverMethod('dropoff')}
                className={`cursor-pointer text-left rounded-2xl border p-3.5 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
                  handoverMethod === 'dropoff'
                    ? 'border-[#15803D] bg-white ring-2 ring-[#15803D]/20 shadow-xs'
                    : 'border-[#BBF7D0] bg-[#F0FDF4]/60 hover:bg-[#F0FDF4]'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-[#14532D]">
                  <Building2 className="w-4 h-4 text-[#15803D]" />
                  Nhà vườn tự mang ra Hub
                </div>
                <p className="text-[11px] text-[#475569] mt-1 leading-relaxed">
                  Chủ động mang kiện hàng đã đóng gói đến Hub nguồn gần nhất.
                </p>
              </button>
            </div>
          </div>

          {handoverMethod === 'pickup' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/50 p-3.5">
              <label className="block space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                  <Clock className="w-3.5 h-3.5 text-[#15803D]" /> Ngày hẹn lấy
                </span>
                <select
                  value={pickupDay}
                  onChange={(e) => setPickupDay(e.target.value)}
                  className={selectControlClass}
                >
                  {dayOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="block text-xs font-bold text-[#14532D]">Khung giờ hẹn lấy</span>
                <select
                  value={pickupTime}
                  onChange={(e) => setPickupTime(e.target.value)}
                  className={selectControlClass}
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-[#14532D] leading-relaxed">
              <strong className="text-[#A16207]">Hướng dẫn gửi hàng tại Hub:</strong> Sau khi tạo vận đơn, vui lòng in phiếu giao hàng dán lên kiện và mang kiện tới <strong>Hub nguồn của khu vực</strong> để nhân viên quét xác nhận nhập kho.
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
              <Package className="w-3.5 h-3.5 text-[#15803D]" /> Quy cách bao bì đóng gói
            </span>
            <select
              value={packagingType}
              onChange={(e) => setPackagingType(e.target.value)}
              className={selectControlClass}
            >
              <option value="carton">Thùng carton</option>
              <option value="foam">Thùng xốp</option>
              <option value="gel_ice">Thùng giữ lạnh với đá gel</option>
              <option value="insulated">Thùng cách nhiệt</option>
            </select>
            <small className="block text-[11px] text-[#475569]">
              Hàng tươi yêu cầu giữ lạnh cần chọn Thùng giữ lạnh với đá gel hoặc Thùng cách nhiệt.
            </small>
          </label>

          <EvidenceUploader
            value={evidenceUrls}
            onChange={setEvidenceUrls}
            urlDraft={urlDraft}
            onUrlDraftChange={setUrlDraft}
            label="Bằng chứng đóng gói kiện hàng"
            helperText="Chụp rõ kiện hàng và tem nhãn trước khi bàn giao (tối đa 5 MB) hoặc dán URL ảnh/video."
            required
            disabled={busy}
          />
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A16207] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#854D0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy
            ? 'Đang tạo vận đơn…'
            : retry
              ? 'Thử lại tạo vận đơn'
              : 'Xác nhận chuẩn bị hàng & Tạo vận đơn'}
        </button>
      </div>

      {error && (
        <p className="text-xs font-semibold text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
