import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  ImagePlus,
  Layers,
  Loader2,
  PackageMinus,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { inventoryAPI, productsAPI } from '../../services/api';
import {
  InventoryMovementsModal,
  ModalShell,
  PaginationBar,
  ProductLotsModal,
  ProductThumbnail,
} from '../../components/inventory/InventoryShared';
import {
  PRODUCT_STATUS_META,
  extractApiError,
  getExpiryBadgeInfo,
  getStockBadgeInfo,
  toDateInputValue,
  todayDateInputVN,
} from '../../utils/inventory';

const PER_PAGE = 20;
const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const OUT_REASON_PRESETS = [
  'Hao hụt bảo quản',
  'Hư hỏng dập úng',
  'Kiểm kê lại',
  'Cập nhật hạn sử dụng',
];

function RestockAiModal({ open, product, onClose, onCompleted }) {
  const [quantity, setQuantity] = useState('10');
  const [expiryDate, setExpiryDate] = useState(() => toDateInputValue(product?.expiry_date));
  const [note, setNote] = useState('');
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [aiError, setAiError] = useState('');
  const [resultPayload, setResultPayload] = useState(null);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl]
  );

  const handleFileChange = (event) => {
    const selected = event.target.files?.[0];
    setAiError('');
    if (!selected) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(selected.type)) {
      setAiError('Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WebP.');
      event.target.value = '';
      return;
    }
    if (selected.size > MAX_IMAGE_BYTES) {
      setAiError('Dung lượng ảnh vượt quá giới hạn 5MB. Vui lòng chọn ảnh nhẹ hơn.');
      event.target.value = '';
      return;
    }
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(selected);
    });
    setFile(selected);
    setResultPayload(null);
  };

  const clearSelectedImage = () => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setFile(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!product) return;

    const qtyNum = Number(quantity);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setAiError('Số lượng nhập thêm phải là số nguyên lớn hơn 0.');
      return;
    }
    if (!file) {
      setAiError('Bắt buộc tải ảnh chụp thực tế đợt hàng mới để AI kiểm định chất lượng.');
      return;
    }

    const formData = new FormData();
    formData.append('quantity', String(qtyNum));
    if (expiryDate.trim()) formData.append('expiry_date', expiryDate.trim());
    if (note.trim()) formData.append('note', note.trim());
    formData.append('image', file);

    setSubmitting(true);
    setAiError('');
    try {
      const { data } = await inventoryAPI.restock(product.product_id, formData);
      setResultPayload(data);
      if (data?.status === 'applied') {
        toast.success(data.message || `Đã nhập thêm ${qtyNum} ${product.unit || 'kg'} vào kho`);
      } else {
        toast(data?.message || 'Yêu cầu nhập kho đang chờ Admin kiểm duyệt', { icon: '⏳' });
      }
      onCompleted();
    } catch (err) {
      const msg = extractApiError(err, 'Không thể kiểm định ảnh đợt hàng. Vui lòng thử lại.');
      setAiError(msg);
      if (err?.response?.status !== 422) {
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const aiResult = resultPayload?.ai_result;
  const isApplied = resultPayload?.status === 'applied';
  const isPendingReview = resultPayload?.status === 'pending_review';
  const minDate = todayDateInputVN();

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      busy={submitting}
      maxWidth="max-w-xl"
      title={`Nhập kho & Kiểm định AI — ${product?.product_name || ''}`}
      subtitle={`Tồn hiện tại: ${product?.current_stock ?? 0} ${product?.unit || 'kg'} · Chỉ chấp nhận ảnh chụp thật của đợt hàng mới`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {aiError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-[#DC2626]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <strong className="block font-bold">Ảnh kiểm định chưa đạt yêu cầu</strong>
              <p className="leading-relaxed">{aiError}</p>
            </div>
          </div>
        )}

        {isApplied && (
          <div
            role="status"
            className="space-y-2.5 rounded-xl border border-[#86EFAC] bg-[#F0FDF4] p-4 text-xs text-[#14532D]"
          >
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
              <div>
                <strong className="block text-sm font-bold text-[#15803D]">
                  {resultPayload.message || 'Đã nhập kho thành công'}
                </strong>
                <span className="text-[#475569]">
                  Tồn kho mới:{' '}
                  <strong className="text-[#14532D]">
                    {resultPayload.new_stock} {product?.unit || 'kg'}
                  </strong>
                </span>
              </div>
            </div>
            {aiResult && <AiResultSummaryCard aiResult={aiResult} />}
          </div>
        )}

        {isPendingReview && (
          <div
            role="status"
            className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-[#92400E]"
          >
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#A16207]" aria-hidden="true" />
              <div>
                <strong className="block text-sm font-bold text-[#78350F]">
                  Đợt nhập đang chờ Admin kiểm duyệt do hạng AI thấp hơn hạng đang bán hoặc cần hậu kiểm
                </strong>
                <p className="mt-0.5">
                  Tồn kho hiện tại vẫn giữ nguyên ({product?.current_stock ?? 0} {product?.unit || 'kg'}) cho đến khi quản trị viên duyệt.
                </p>
              </div>
            </div>
            {aiResult && <AiResultSummaryCard aiResult={aiResult} />}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#14532D]">
              Số lượng nhập thêm ({product?.unit || 'kg'}) <span className="text-[#DC2626]">*</span>
            </span>
            <input
              type="number"
              min={1}
              max={100000}
              step={1}
              required
              disabled={submitting || Boolean(resultPayload)}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-sm font-semibold tabular-nums text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:bg-slate-50"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#14532D]">
              Hạn sử dụng mới (tùy chọn)
            </span>
            <input
              type="date"
              min={minDate}
              disabled={submitting || Boolean(resultPayload)}
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-sm text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:bg-slate-50"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">Ghi chú đợt nhập</span>
          <input
            type="text"
            maxLength={500}
            disabled={submitting || Boolean(resultPayload)}
            placeholder="Ví dụ: Thu hoạch sáng nay tại vườn Đà Lạt, đã phân loại sơ bộ"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:bg-slate-50"
          />
        </label>

        {/* Required Real Photo Upload */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#14532D]">
            Ảnh thực tế đợt hàng mới <span className="text-[#DC2626]">*</span>
            <span className="ml-1.5 font-normal text-[#475569]">(PNG, JPG, WebP tối đa 5MB)</span>
          </span>

          {previewUrl ? (
            <div className="relative overflow-hidden rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]">
              <img
                src={previewUrl}
                alt={`Xem trước ảnh nhập kho ${product?.product_name || ''}`}
                className="h-52 w-full object-cover"
              />
              {!resultPayload && (
                <div className="flex items-center justify-between gap-2 border-t border-[#DCFCE7] bg-white/95 px-3 py-2 text-xs">
                  <span className="truncate font-medium text-[#14532D]">{file?.name}</span>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={clearSelectedImage}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-[#DC2626] hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Chọn ảnh khác
                  </button>
                </div>
              )}
            </div>
          ) : (
            <label className="cursor-pointer flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#86EFAC] bg-[#F0FDF4]/60 px-4 py-7 text-center transition-colors hover:bg-[#DCFCE7]/50 focus-within:ring-2 focus-within:ring-[#15803D]">
              <ImagePlus className="h-7 w-7 text-[#15803D]" aria-hidden="true" />
              <div className="space-y-0.5">
                <span className="block text-xs font-semibold text-[#14532D]">
                  Chọn ảnh chụp đợt nông sản mới
                </span>
                <span className="block text-[11px] text-[#475569]">
                  Chụp rõ bề mặt, màu sắc nông sản dưới ánh sáng tự nhiên để AI chấm chính xác
                </span>
              </div>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#DCFCE7] pt-3">
          {resultPayload ? (
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            >
              Hoàn tất &amp; Đóng
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#A16207] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#854D0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    AI đang kiểm định ảnh…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Gửi ảnh &amp; Nhập kho
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </form>
    </ModalShell>
  );
}

function AiResultSummaryCard({ aiResult }) {
  const confidencePct =
    aiResult.confidence != null ? Math.round(Number(aiResult.confidence) * 100) : null;
  return (
    <div className="rounded-xl border border-[#BBF7D0] bg-white p-3 text-xs text-[#14532D] space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 font-bold text-[#14532D]">
          <Sparkles className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
          {aiResult.quality_grade || 'Đã phân tích'}
        </span>
        {confidencePct != null && (
          <span className="rounded-full bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 font-semibold tabular-nums">
            Độ tin cậy: {confidencePct}%
          </span>
        )}
        {aiResult.freshness_score != null && (
          <span className="rounded-full bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 font-semibold tabular-nums">
            Độ tươi: {aiResult.freshness_score}/100
          </span>
        )}
      </div>
      {aiResult.details && <p className="text-[#475569] leading-relaxed">{aiResult.details}</p>}
    </div>
  );
}

function StockOutModal({ open, product, onClose, onCompleted }) {
  const currentStock = Number(product?.current_stock ?? 0);
  const [mode, setMode] = useState(() => (currentStock > 0 ? 'out' : 'set'));
  const [quantity, setQuantity] = useState(() => (currentStock > 0 ? '1' : '0'));
  const [note, setNote] = useState('');
  const [expiryDate, setExpiryDate] = useState(() => toDateInputValue(product?.expiry_date));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const minDate = todayDateInputVN();

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!product) return;
    setError('');

    const qtyNum = quantity === '' ? null : Number(quantity);
    if (mode === 'out') {
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setError('Số lượng xuất hao hụt phải là số nguyên lớn hơn 0.');
        return;
      }
      if (qtyNum > currentStock) {
        setError(`Số lượng xuất vượt quá tồn kho hiện tại (${currentStock} ${product.unit || 'kg'}).`);
        return;
      }
    } else if (qtyNum !== null) {
      if (!Number.isInteger(qtyNum) || qtyNum < 0) {
        setError('Số lượng tồn mới phải là số nguyên từ 0 trở lên.');
        return;
      }
      if (qtyNum > currentStock) {
        setError('Không thể tăng tồn kho tại đây. Vui lòng dùng nút Nhập thêm hàng (AI).');
        return;
      }
    }

    const cleanNote = note.trim();
    if (!cleanNote) {
      setError('Vui lòng nhập lý do xuất hao hụt hoặc điều chỉnh hạn dùng.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        mode,
        note: cleanNote,
        ...(qtyNum !== null ? { quantity: qtyNum } : {}),
        ...(expiryDate.trim() ? { expiry_date: expiryDate.trim() } : {}),
      };
      const { data } = await inventoryAPI.updateStock(product.product_id, payload);
      toast.success(data?.message || 'Đã cập nhật tồn kho & sổ kho');
      onCompleted();
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'Không thể cập nhật xuất kho / hạn dùng.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      busy={submitting}
      maxWidth="max-w-lg"
      title={`Xuất hao hụt / Hạn dùng — ${product?.product_name || ''}`}
      subtitle={`Tồn kho hiện tại: ${currentStock} ${product?.unit || 'kg'}. Chỉ cho phép giảm tồn hoặc gia hạn sử dụng.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Chế độ điều chỉnh">
          <button
            type="button"
            disabled={currentStock <= 0}
            onClick={() => {
              setMode('out');
              setQuantity('1');
            }}
            className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-45 ${
              mode === 'out'
                ? 'border-[#15803D] bg-[#F0FDF4] text-[#14532D]'
                : 'border-[#BBF7D0] bg-white text-[#475569] hover:bg-[#F0FDF4]'
            }`}
          >
            Xuất giảm số lượng
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('set');
              setQuantity(String(currentStock));
            }}
            className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
              mode === 'set'
                ? 'border-[#15803D] bg-[#F0FDF4] text-[#14532D]'
                : 'border-[#BBF7D0] bg-white text-[#475569] hover:bg-[#F0FDF4]'
            }`}
          >
            Đặt tồn thực tế / Sửa hạn
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#14532D]">
              {mode === 'out'
                ? `Số lượng xuất giảm (${product?.unit || 'kg'})`
                : `Số tồn thực tế <= ${currentStock} (${product?.unit || 'kg'})`}
            </span>
            <input
              type="number"
              min={mode === 'out' ? 1 : 0}
              max={currentStock}
              step={1}
              required
              disabled={submitting}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-sm font-semibold tabular-nums text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#14532D]">
              Cập nhật hạn sử dụng (tùy chọn)
            </span>
            <input
              type="date"
              min={minDate}
              disabled={submitting}
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-sm text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            />
          </label>
        </div>

        <div className="space-y-2">
          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#14532D]">
              Lý do điều chỉnh <span className="text-[#DC2626]">*</span>
            </span>
            <input
              type="text"
              maxLength={500}
              required
              disabled={submitting}
              placeholder="Ví dụ: Hao hụt bảo quản, hư hỏng dập úng, kiểm kê lại..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {OUT_REASON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNote(preset)}
                className="cursor-pointer rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-medium text-[#14532D] transition-colors hover:bg-[#DCFCE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#DCFCE7] pt-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Lưu điều chỉnh
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ThresholdModal({ open, product, onClose, onCompleted }) {
  const [threshold, setThreshold] = useState(() => String(product?.min_stock_threshold ?? 10));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!product) return;
    const val = Number(threshold);
    if (!Number.isInteger(val) || val < 0 || val > 10000) {
      setError('Ngưỡng cảnh báo phải là số nguyên từ 0 đến 10.000.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const { data } = await inventoryAPI.updateThreshold(product.product_id, val);
      toast.success(data?.message || 'Đã cập nhật ngưỡng cảnh báo tồn kho');
      onCompleted();
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'Không thể cập nhật ngưỡng cảnh báo.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      busy={submitting}
      maxWidth="max-w-md"
      title="Ngưỡng cảnh báo tồn kho"
      subtitle={`Khi tồn kho của ${product?.product_name || 'mặt hàng'} nhỏ hơn hoặc bằng ngưỡng này, hệ thống sẽ cảnh báo Sắp hết.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#DC2626]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">
            Ngưỡng tối thiểu ({product?.unit || 'kg'})
          </span>
          <input
            type="number"
            min={0}
            max={10000}
            step={1}
            required
            disabled={submitting}
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-sm font-semibold tabular-nums text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          />
        </label>

        <div className="flex justify-end gap-2 border-t border-[#DCFCE7] pt-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Lưu ngưỡng
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export default function SellerInventory() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({
    total_products: 0,
    total_volume: 0,
    low_count: 0,
    out_count: 0,
    expiring_count: 0,
    expired_count: 0,
    batch_count: 0,
    pending_restock_count: 0,
  });
  const [lowStockItems, setLowStockItems] = useState([]);
  const [expiringItems, setExpiringItems] = useState([]);
  const [categories, setCategories] = useState([]);

  const [healthFilter, setHealthFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal & Drawer state
  const [restockProduct, setRestockProduct] = useState(null);
  const [stockOutProduct, setStockOutProduct] = useState(null);
  const [thresholdProduct, setThresholdProduct] = useState(null);
  const [lotsProduct, setLotsProduct] = useState(null);
  const [movementsTarget, setMovementsTarget] = useState({ open: false, product: null });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    productsAPI
      .getCategories()
      .then(({ data }) => setCategories(data?.categories || []))
      .catch(() => {});
  }, []);

  const [reloadTick, setReloadTick] = useState(0);

  const loadInventory = useCallback(() => {
    return Promise.all([
      inventoryAPI.getAll({
        health: healthFilter,
        category: categoryFilter !== 'All' ? categoryFilter : undefined,
        search: debouncedSearch || undefined,
        page,
        per_page: PER_PAGE,
      }),
      inventoryAPI.getLowStock().catch(() => ({ data: { items: [] } })),
      inventoryAPI.getExpiring().catch(() => ({ data: { items: [] } })),
    ]);
  }, [healthFilter, categoryFilter, debouncedSearch, page]);

  useEffect(() => {
    let active = true;
    loadInventory()
      .then(([invRes, lowRes, expRes]) => {
        if (!active) return;
        const data = invRes.data || {};
        setItems(data.items || []);
        setTotal(Number(data.total || 0));
        if (data.summary) setSummary(data.summary);
        setLowStockItems(lowRes.data?.items || []);
        setExpiringItems(expRes.data?.items || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        const msg = extractApiError(err, 'Không thể tải dữ liệu tồn kho');
        setItems([]);
        setTotal(0);
        setError(msg);
        toast.error(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadInventory, reloadTick]);

  const fetchInventory = useCallback(() => {
    setLoading(true);
    setError('');
    setReloadTick((t) => t + 1);
  }, []);

  const categoryOptions = useMemo(() => {
    const set = new Set(categories.filter(Boolean));
    items.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [categories, items]);

  const lowAndOutCount = summary.low_count + summary.out_count;
  const expiringAndExpiredCount = summary.expiring_count + summary.expired_count;

  const filterTabs = [
    { id: 'all', label: 'Tất cả', count: summary.total_products },
    { id: 'out', label: 'Hết hàng', count: summary.out_count },
    { id: 'low', label: 'Sắp hết', count: summary.low_count },
    { id: 'expiring', label: 'Sắp hết hạn', count: summary.expiring_count },
    { id: 'expired', label: 'Quá hạn', count: summary.expired_count },
    { id: 'batch', label: 'Theo lô QR', count: summary.batch_count },
  ];

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-5 pb-12 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[#BBF7D0] pb-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Quản lý tồn kho &amp; Kiểm định nhập hàng
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Theo dõi tồn kho theo ngưỡng riêng từng nông sản, hạn sử dụng, lô QR truy xuất và sổ kho biến động.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMovementsTarget({ open: true, product: null })}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          >
            <BookOpen className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            Sổ kho gian hàng
          </button>
          <Link
            to="/seller/batches"
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#15803D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          >
            <QrCode className="h-4 w-4" aria-hidden="true" />
            Quản lý lô QR
          </Link>
          <button
            type="button"
            onClick={fetchInventory}
            disabled={loading}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
        </div>
      </header>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Tổng mặt hàng</span>
            <Layers className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-1.5 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {summary.total_products}
          </strong>
          <span className="text-[11px] text-[#475569] tabular-nums">
            Tổng lượng tồn: {Number(summary.total_volume || 0).toLocaleString('vi-VN')} đơn vị
          </span>
        </div>

        <div
          className={`rounded-2xl border bg-white p-4 shadow-xs ${
            lowAndOutCount > 0 ? 'border-amber-300' : 'border-[#BBF7D0]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Sắp hết / Hết hàng</span>
            <AlertTriangle
              className={`h-4 w-4 ${lowAndOutCount > 0 ? 'text-[#A16207]' : 'text-[#15803D]'}`}
              aria-hidden="true"
            />
          </div>
          <strong
            className={`mt-1.5 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums ${
              summary.out_count > 0
                ? 'text-[#DC2626]'
                : lowAndOutCount > 0
                  ? 'text-[#A16207]'
                  : 'text-[#15803D]'
            }`}
          >
            {lowAndOutCount}
          </strong>
          <span className="text-[11px] text-[#475569] tabular-nums">
            Hết hàng: {summary.out_count} · Dưới ngưỡng riêng: {summary.low_count}
          </span>
        </div>

        <div
          className={`rounded-2xl border bg-white p-4 shadow-xs ${
            summary.expired_count > 0
              ? 'border-red-300'
              : expiringAndExpiredCount > 0
                ? 'border-amber-300'
                : 'border-[#BBF7D0]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Cận hạn / Quá hạn</span>
            <CalendarClock
              className={`h-4 w-4 ${
                summary.expired_count > 0
                  ? 'text-[#DC2626]'
                  : expiringAndExpiredCount > 0
                    ? 'text-[#A16207]'
                    : 'text-[#15803D]'
              }`}
              aria-hidden="true"
            />
          </div>
          <strong
            className={`mt-1.5 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums ${
              summary.expired_count > 0
                ? 'text-[#DC2626]'
                : expiringAndExpiredCount > 0
                  ? 'text-[#A16207]'
                  : 'text-[#15803D]'
            }`}
          >
            {expiringAndExpiredCount}
          </strong>
          <span className="text-[11px] text-[#475569] tabular-nums">
            Quá hạn: {summary.expired_count} · Cận hạn (&lt;= 7 ngày): {summary.expiring_count}
          </span>
        </div>

        <div
          className={`rounded-2xl border bg-white p-4 shadow-xs ${
            summary.pending_restock_count > 0 ? 'border-amber-300' : 'border-[#BBF7D0]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Chờ duyệt nhập kho AI</span>
            <Clock
              className={`h-4 w-4 ${
                summary.pending_restock_count > 0 ? 'text-[#A16207]' : 'text-[#15803D]'
              }`}
              aria-hidden="true"
            />
          </div>
          <strong
            className={`mt-1.5 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums ${
              summary.pending_restock_count > 0 ? 'text-[#A16207]' : 'text-[#14532D]'
            }`}
          >
            {summary.pending_restock_count}
          </strong>
          <span className="text-[11px] text-[#475569] tabular-nums">
            Quản lý theo lô QR: {summary.batch_count} mặt hàng
          </span>
        </div>
      </div>

      {/* Warning Banners */}
      <div className="space-y-2.5">
        {expiringItems.length > 0 && (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
              summary.expired_count > 0
                ? 'border-red-300 bg-red-50/90 text-[#991B1B]'
                : 'border-amber-300 bg-amber-50/90 text-[#92400E]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <CalendarClock
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  summary.expired_count > 0 ? 'text-[#DC2626]' : 'text-[#A16207]'
                }`}
                aria-hidden="true"
              />
              <div>
                <strong className="block text-sm font-bold">
                  Cảnh báo hạn sử dụng ({expiringItems.length} mặt hàng)
                </strong>
                <p className="mt-0.5">
                  {expiringItems
                    .slice(0, 3)
                    .map((i) => i.product_name)
                    .join(', ')}
                  {expiringItems.length > 3 ? ` và ${expiringItems.length - 3} mặt hàng khác` : ''}.
                  Kiểm tra để xuất hủy hàng hư hỏng hoặc cập nhật hạn dùng lô mới.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {summary.expired_count > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHealthFilter('expired');
                    setPage(1);
                  }}
                  className="cursor-pointer rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-[#DC2626] transition-colors hover:bg-red-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                >
                  Xem quá hạn ({summary.expired_count})
                </button>
              )}
              {summary.expiring_count > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHealthFilter('expiring');
                    setPage(1);
                  }}
                  className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-[#A16207] transition-colors hover:bg-amber-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                >
                  Xem sắp hết hạn ({summary.expiring_count})
                </button>
              )}
            </div>
          </div>
        )}

        {lowStockItems.length > 0 && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/85 px-4 py-3 text-xs text-[#92400E]"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#A16207]" aria-hidden="true" />
              <div>
                <strong className="block text-sm font-bold text-[#14532D]">
                  Có {lowStockItems.length} mặt hàng chạm ngưỡng cảnh báo hoặc đã hết hàng
                </strong>
                <p className="mt-0.5 text-[#475569]">
                  {lowStockItems
                    .slice(0, 3)
                    .map((i) => `${i.product_name} (${i.current_stock} ${i.unit || 'kg'})`)
                    .join(', ')}
                  {lowStockItems.length > 3 ? ` và ${lowStockItems.length - 3} mặt hàng khác` : ''}.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setHealthFilter((prev) => (prev === 'low' ? 'all' : 'low'));
                setPage(1);
              }}
              className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-[#A16207] transition-colors hover:bg-amber-100/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            >
              {healthFilter === 'low' ? 'Hiện tất cả' : 'Lọc hàng sắp hết'}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#DC2626]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Inventory Table & Filter Card */}
      <div className="overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-xs">
        <div className="space-y-3 border-b border-[#DCFCE7] p-4">
          {/* Health Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lọc tình trạng kho">
            {filterTabs.map((tab) => {
              const active = healthFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setHealthFilter(tab.id);
                    setPage(1);
                  }}
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                    active
                      ? 'bg-[#15803D] text-white'
                      : 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-[#14532D]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Category + Search */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#475569]">
              <span>Danh mục:</span>
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="cursor-pointer h-9 rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs font-medium text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              >
                <option value="All">Tất cả danh mục</option>
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="relative w-full sm:w-80">
              <span className="sr-only">Tìm nông sản theo tên, danh mục hoặc mã lô</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder="Tìm tên nông sản, danh mục, mã lô…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#BBF7D0] bg-white pl-9 pr-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              />
            </label>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-6" role="status" aria-label="Đang tải tồn kho">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-[#F0FDF4] animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="space-y-2.5 p-12 text-center">
            <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-['Lora',Georgia,serif] text-base font-semibold text-[#14532D]">
              Không có mặt hàng nào khớp bộ lọc
            </h2>
            <p className="text-xs text-[#475569]">
              Thử chuyển về tab Tất cả hoặc xóa từ khóa tìm kiếm để xem toàn bộ kho.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]">
                    <th className="px-4 py-3 font-semibold">Nông sản &amp; Niêm yết</th>
                    <th className="px-4 py-3 font-semibold">Tồn kho &amp; Ngưỡng</th>
                    <th className="px-4 py-3 font-semibold">Hạn sử dụng</th>
                    <th className="px-4 py-3 font-semibold">Lô QR / Chờ duyệt</th>
                    <th className="px-4 py-3 text-right font-semibold">Thao tác kho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCFCE7]">
                  {items.map((item) => {
                    const pid = item.product_id;
                    const stockBadge = getStockBadgeInfo(item);
                    const expiryBadge = getExpiryBadgeInfo(item);
                    const productStatus = PRODUCT_STATUS_META[item.status] || {
                      label: item.status || '—',
                      badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
                    };
                    const unit = item.unit || 'kg';

                    return (
                      <tr key={pid} className="align-middle transition-colors hover:bg-[#F0FDF4]/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <ProductThumbnail imageUrl={item.image_url} name={item.product_name} />
                            <div className="min-w-0">
                              <strong className="block truncate text-sm font-semibold text-[#14532D]">
                                {item.product_name}
                              </strong>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {item.category && (
                                  <span className="rounded-md bg-[#F0FDF4] border border-[#DCFCE7] px-1.5 py-0.5 text-[11px] font-medium text-[#475569]">
                                    {item.category}
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${productStatus.badgeClass}`}
                                >
                                  {productStatus.label}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <strong
                                className={`font-['Lora',Georgia,serif] text-base font-bold tabular-nums ${stockBadge.qtyClass}`}
                              >
                                {item.current_stock} {unit}
                              </strong>
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${stockBadge.badgeClass}`}
                              >
                                {stockBadge.label}
                              </span>
                            </div>
                            <span className="block text-[11px] text-[#475569] tabular-nums">
                              Ngưỡng cảnh báo: {item.min_stock_threshold} {unit}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            <span className="block font-medium text-[#14532D] tabular-nums">
                              {expiryBadge.dateText}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${expiryBadge.badgeClass}`}
                            >
                              {expiryBadge.label}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {item.batch_managed || item.lot_count > 0 ? (
                              <div className="text-[11px]">
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 font-semibold text-[#15803D]">
                                  <QrCode className="h-3 w-3" aria-hidden="true" />
                                  {item.lot_count} lô QR
                                </span>
                                {item.nearest_lot_code && (
                                  <span className="mt-1 block font-mono text-[11px] text-[#475569]">
                                    Gần nhất: {item.nearest_lot_code}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#475569]">Kho chuẩn (không lô)</span>
                            )}

                            {item.pending_restock_count > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {item.pending_restock_count} yêu cầu chờ duyệt
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {item.batch_managed ? (
                              <button
                                type="button"
                                onClick={() => setLotsProduct(item)}
                                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#A16207] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#854D0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                              >
                                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                Xem các lô QR
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setRestockProduct(item)}
                                  className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#A16207] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#854D0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Nhập thêm hàng (AI)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setStockOutProduct(item)}
                                  className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                                >
                                  <PackageMinus className="h-3.5 w-3.5 text-[#A16207]" aria-hidden="true" />
                                  Xuất hao hụt / Hạn dùng
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setThresholdProduct(item)}
                                  title="Chỉnh ngưỡng cảnh báo tồn kho"
                                  className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#475569] transition-colors hover:bg-[#F0FDF4] hover:text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                                  Ngưỡng cảnh báo
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setMovementsTarget({ open: true, product: item })}
                              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1.5 text-xs font-semibold text-[#15803D] transition-colors hover:bg-[#DCFCE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                            >
                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              Sổ kho
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-[#DCFCE7]">
              {items.map((item) => {
                const pid = item.product_id;
                const stockBadge = getStockBadgeInfo(item);
                const expiryBadge = getExpiryBadgeInfo(item);
                const productStatus = PRODUCT_STATUS_META[item.status] || {
                  label: item.status || '—',
                  badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
                };
                const unit = item.unit || 'kg';

                return (
                  <div key={pid} className="space-y-3 p-4">
                    <div className="flex items-start gap-3">
                      <ProductThumbnail imageUrl={item.image_url} name={item.product_name} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <strong className="text-sm font-semibold text-[#14532D]">
                            {item.product_name}
                          </strong>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${productStatus.badgeClass}`}
                          >
                            {productStatus.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          {item.category || 'Nông sản'} · Đơn vị: {unit}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/60 p-2.5 text-xs">
                      <div>
                        <span className="block text-[11px] text-[#475569]">Tồn hiện tại</span>
                        <strong
                          className={`font-['Lora',Georgia,serif] text-base font-bold tabular-nums ${stockBadge.qtyClass}`}
                        >
                          {item.current_stock} {unit}
                        </strong>
                        <span className="block text-[11px] text-[#475569]">
                          Ngưỡng: {item.min_stock_threshold} {unit}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#475569]">Hạn sử dụng</span>
                        <strong className="block text-xs font-semibold text-[#14532D]">
                          {expiryBadge.dateText}
                        </strong>
                        <span
                          className={`mt-1 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${expiryBadge.badgeClass}`}
                        >
                          {expiryBadge.label}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${stockBadge.badgeClass}`}
                      >
                        {stockBadge.label}
                      </span>
                      {(item.batch_managed || item.lot_count > 0) && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 font-semibold text-[#15803D]">
                          <QrCode className="h-3 w-3" aria-hidden="true" />
                          {item.lot_count} lô {item.nearest_lot_code ? `(${item.nearest_lot_code})` : ''}
                        </span>
                      )}
                      {item.pending_restock_count > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 font-semibold text-[#92400E]">
                          {item.pending_restock_count} chờ duyệt
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {item.batch_managed ? (
                        <button
                          type="button"
                          onClick={() => setLotsProduct(item)}
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#A16207] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          Xem các lô QR
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setRestockProduct(item)}
                            className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#A16207] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            Nhập thêm hàng (AI)
                          </button>
                          <button
                            type="button"
                            onClick={() => setStockOutProduct(item)}
                            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14532D]"
                          >
                            <PackageMinus className="h-3.5 w-3.5 text-[#A16207]" aria-hidden="true" />
                            Xuất hao hụt / Hạn dùng
                          </button>
                          <button
                            type="button"
                            onClick={() => setThresholdProduct(item)}
                            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#475569]"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            Ngưỡng cảnh báo
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setMovementsTarget({ open: true, product: item })}
                        className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1.5 text-xs font-semibold text-[#15803D]"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        Sổ kho
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <PaginationBar
              page={page}
              perPage={PER_PAGE}
              total={total}
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          </>
        )}
      </div>

      {/* Modals & Drawer */}
      {restockProduct && (
        <RestockAiModal
          key={restockProduct.product_id}
          open
          product={restockProduct}
          onClose={() => setRestockProduct(null)}
          onCompleted={fetchInventory}
        />
      )}

      {stockOutProduct && (
        <StockOutModal
          key={stockOutProduct.product_id}
          open
          product={stockOutProduct}
          onClose={() => setStockOutProduct(null)}
          onCompleted={fetchInventory}
        />
      )}

      {thresholdProduct && (
        <ThresholdModal
          key={thresholdProduct.product_id}
          open
          product={thresholdProduct}
          onClose={() => setThresholdProduct(null)}
          onCompleted={fetchInventory}
        />
      )}

      <ProductLotsModal
        open={Boolean(lotsProduct)}
        product={lotsProduct}
        onClose={() => setLotsProduct(null)}
        manageBatchesLink="/seller/batches"
      />

      <InventoryMovementsModal
        open={movementsTarget.open}
        product={movementsTarget.product}
        onClose={() => setMovementsTarget({ open: false, product: null })}
      />
    </section>
  );
}
