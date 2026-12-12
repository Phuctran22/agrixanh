import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { communityAPI } from '../../services/api';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MIN_REASON_LENGTH = 5;

function extractErrorMessage(err, fallback) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item?.msg).filter(Boolean).join('; ') || fallback;
  }
  return fallback;
}

function formatOrderCode(orderId) {
  if (!orderId) return '';
  return String(orderId).replace(/^ord_/i, '').slice(0, 8).toUpperCase();
}

function getAuditNotes(aiAuditResult) {
  if (!aiAuditResult) return [];
  if (typeof aiAuditResult === 'string') {
    const trimmed = aiAuditResult.trim();
    return trimmed ? [{ label: 'Nhận định AI', value: trimmed }] : [];
  }
  if (typeof aiAuditResult !== 'object') return [];
  const entries = [
    { label: 'Bề mặt thực tế', value: aiAuditResult.surface_condition },
    { label: 'Màu sắc & Độ chín', value: aiAuditResult.color_assessment },
    { label: 'Hình dáng', value: aiAuditResult.shape_assessment },
    { label: 'Tóm tắt đối chiếu', value: aiAuditResult.summary || aiAuditResult.reason || aiAuditResult.note },
  ];
  return entries.filter((entry) => typeof entry.value === 'string' && entry.value.trim());
}

export default function QualityAuditReportModal({
  open = true,
  onClose,
  orderId,
  productId,
  productName,
  onSubmitted,
}) {
  const titleId = useId();
  const reasonErrorId = useId();
  const imageErrorId = useId();
  const fileInputRef = useRef(null);
  const objectUrlRef = useRef('');

  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [reason, setReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState({ image: '', reason: '' });
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [auditResult, setAuditResult] = useState(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = '';
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const revokePreview = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = '';
    }
  };

  const selectFile = (file) => {
    if (!file) return;
    setSubmitError('');
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      const msg = 'Vui lòng chọn ảnh định dạng PNG, JPG hoặc WebP.';
      setFieldErrors((prev) => ({ ...prev, image: msg }));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      const msg = 'Dung lượng ảnh vượt quá 5 MB. Hãy chọn ảnh nhẹ hơn.';
      setFieldErrors((prev) => ({ ...prev, image: msg }));
      return;
    }

    revokePreview();
    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    setImageFile(file);
    setPreviewUrl(nextUrl);
    setFieldErrors((prev) => ({ ...prev, image: '' }));
  };

  const clearImage = () => {
    revokePreview();
    setImageFile(null);
    setPreviewUrl('');
    setFieldErrors((prev) => ({ ...prev, image: '' }));
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    selectFile(file);
    event.target.value = '';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    const file = event.dataTransfer?.files?.[0];
    selectFile(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedReason = reason.trim();
    const nextErrors = { image: '', reason: '' };

    if (!imageFile) {
      nextErrors.image = 'Vui lòng chụp hoặc tải lên ảnh nông sản thực tế bạn nhận được.';
    }
    if (trimmedReason.length < MIN_REASON_LENGTH) {
      nextErrors.reason = `Mô tả vấn đề cần tối thiểu ${MIN_REASON_LENGTH} ký tự để Quản trị viên và AI đối chiếu.`;
    }

    if (nextErrors.image || nextErrors.reason) {
      setFieldErrors(nextErrors);
      setSubmitError('Vui lòng bổ sung đầy đủ ảnh thực nhận và mô tả tình trạng nông sản.');
      return;
    }

    setFieldErrors({ image: '', reason: '' });
    setSubmitError('');
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('order_id', String(orderId || ''));
      formData.append('product_id', String(productId || ''));
      formData.append('reason', trimmedReason);
      formData.append('image', imageFile);

      const { data } = await communityAPI.reportQualityAudit(formData);
      setAuditResult(data);
      onSubmitted?.(data);
      toast.success(
        data?.ai_mismatch_detected
          ? 'AI phát hiện sai hạng chất lượng — báo cáo đã được chuyển ưu tiên Quản trị viên.'
          : 'Đã gửi báo cáo kèm kết quả đối chiếu AI cho Quản trị viên xem xét.'
      );
    } catch (err) {
      const msg = extractErrorMessage(
        err,
        'Không thể gửi báo cáo đối chiếu AI lúc này. Vui lòng thử lại.'
      );
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const isMismatch = Boolean(auditResult?.ai_mismatch_detected);
  const dropLevels = Number(auditResult?.grade_drop_levels ?? 0);
  const deliveredFreshness =
    auditResult?.delivered_freshness != null && Number.isFinite(Number(auditResult.delivered_freshness))
      ? Math.round(Number(auditResult.delivered_freshness))
      : null;
  const auditNotes = getAuditNotes(auditResult?.ai_audit_result);
  const orderCode = formatOrderCode(orderId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-['Raleway','Be_Vietnam_Pro',sans-serif]"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-2xl text-[#14532D]"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#BBF7D0] bg-[#F0FDF4] px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-300 bg-amber-50 text-[#A16207]">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3
                id={titleId}
                className="font-['Lora',Georgia,serif] text-base sm:text-lg font-bold text-[#14532D] leading-snug"
              >
                Khiếu nại sai chất lượng &amp; AI đối chiếu
              </h3>
              <p className="mt-0.5 text-xs text-[#475569] truncate">
                {productName || 'Sản phẩm trong đơn'}
                {orderCode ? ` · Đơn #${orderCode}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!submitting) onClose?.();
            }}
            disabled={submitting}
            aria-label="Đóng hộp thoại khiếu nại sai chất lượng"
            className="cursor-pointer rounded-lg p-1.5 text-[#475569] transition-colors hover:bg-white hover:text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4">
          {auditResult ? (
            <div className="space-y-4">
              {/* Verdict Banner */}
              {isMismatch ? (
                <div
                  role="status"
                  className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DC2626] px-3 py-1 text-xs font-bold text-white tabular-nums">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Phát hiện sai hạng chất lượng
                      {dropLevels > 0 ? ` (Tụt ${dropLevels} bậc)` : ''}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#991B1B] leading-relaxed">
                    Ảnh thực nhận có chất lượng thấp hơn hạng nhà vườn cam kết khi mở bán. Báo cáo đã được gắn cờ ưu tiên chuyển Quản trị viên xử lý và cập nhật hồ sơ uy tín nhà vườn.
                  </p>
                </div>
              ) : (
                <div
                  role="status"
                  className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D]">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      AI không phát hiện tụt hạng rõ rệt
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#14532D] leading-relaxed">
                    Ảnh thực nhận chưa ghi nhận tụt bậc chất lượng so với hạng cam kết, nhưng khiếu nại và ảnh bằng chứng của bạn vẫn đã được lưu đầy đủ để Quản trị viên xem xét trực tiếp.
                  </p>
                </div>
              )}

              {/* 2-Column Grade Comparison Ledger */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-1.5">
                  <span className="block text-xs font-semibold text-[#475569]">
                    Hạng nhà vườn cam kết
                  </span>
                  <strong className="block font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D]">
                    {auditResult.claimed_grade || 'Chưa ghi nhận'}
                  </strong>
                  <span className="block text-[11px] text-[#475569]">
                    Hạng chất lượng ghi nhận khi mở bán sản phẩm
                  </span>
                </div>

                <div
                  className={`rounded-xl border p-4 space-y-1.5 ${
                    isMismatch
                      ? 'border-red-300 bg-red-50/60'
                      : 'border-[#BBF7D0] bg-white'
                  }`}
                >
                  <span className="block text-xs font-semibold text-[#475569]">
                    Hạng AI chấm từ ảnh thực nhận
                  </span>
                  <strong
                    className={`block font-['Lora',Georgia,serif] text-xl font-bold ${
                      isMismatch ? 'text-[#DC2626]' : 'text-[#15803D]'
                    }`}
                  >
                    {auditResult.delivered_grade || 'Chưa xác định'}
                  </strong>
                  {deliveredFreshness != null && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-[#14532D]">
                      <Sparkles
                        className={`h-3.5 w-3.5 ${isMismatch ? 'text-[#DC2626]' : 'text-[#15803D]'}`}
                        aria-hidden="true"
                      />
                      Độ tươi ước tính: {deliveredFreshness}/100
                    </span>
                  )}
                </div>
              </div>

              {/* Submitted Evidence Preview & AI Observations */}
              <div className="rounded-xl border border-[#BBF7D0] bg-white p-3.5 flex flex-col sm:flex-row gap-3.5 items-start">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={`Ảnh thực nhận của ${productName || 'sản phẩm'}`}
                    className="h-24 w-24 shrink-0 rounded-lg border border-[#BBF7D0] object-cover"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                  <p className="font-bold text-[#14532D]">
                    Mã phiếu báo cáo: <span className="tabular-nums text-[#15803D]">{auditResult.id}</span>
                  </p>
                  {auditNotes.length > 0 ? (
                    <dl className="space-y-1 text-[#475569]">
                      {auditNotes.map((note) => (
                        <div key={note.label}>
                          <dt className="inline font-semibold text-[#14532D]">{note.label}: </dt>
                          <dd className="inline">{note.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-[#475569] leading-relaxed">
                      Ảnh bằng chứng thực tế đã được lưu an toàn trong hệ thống để phục vụ đối soát.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => onClose?.()}
                  className="cursor-pointer inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#15803D] px-5 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Đóng hộp thoại
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Product & Order Summary Strip */}
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/80 px-3.5 py-2.5 text-xs text-[#475569] leading-relaxed">
                Chụp rõ nông sản thực tế bạn vừa nhận (bề mặt vỏ, vết dập, màu sắc hoặc độ héo). AgriXanh AI sẽ chấm hạng trực tiếp để đối chiếu với hạng nhà vườn đã cam kết.
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Image Upload Area */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-[#14532D]">
                  Ảnh nông sản thực tế đã nhận <span className="text-[#DC2626]">*</span>
                </span>

                <input
                  ref={fileInputRef}
                  id="quality-audit-image-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  disabled={submitting}
                  aria-describedby={fieldErrors.image ? imageErrorId : undefined}
                  className="sr-only"
                />

                {previewUrl ? (
                  <div className="relative overflow-hidden rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]">
                    <img
                      src={previewUrl}
                      alt="Xem trước ảnh nông sản thực nhận"
                      className="h-52 w-full object-cover"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BBF7D0] bg-white px-3 py-2 text-xs">
                      <span className="truncate font-semibold text-[#14532D]">
                        {imageFile?.name || 'Ảnh đã chọn'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => fileInputRef.current?.click()}
                          className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1 text-xs font-bold text-[#15803D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50"
                        >
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                          Đổi ảnh
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={clearImage}
                          className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-bold text-[#DC2626] transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Xóa ảnh
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                      dragActive
                        ? 'border-[#15803D] bg-[#DCFCE7]/60'
                        : fieldErrors.image
                          ? 'border-red-300 bg-red-50/40'
                          : 'border-[#BBF7D0] bg-[#F0FDF4]/60 hover:border-[#15803D]'
                    }`}
                  >
                    <div className="mx-auto mb-2.5 grid h-12 w-12 place-items-center rounded-xl border border-[#BBF7D0] bg-white text-[#15803D]">
                      <Camera className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-bold text-[#14532D]">
                      Kéo thả ảnh vào đây hoặc chọn từ thiết bị
                    </p>
                    <p className="mt-1 text-[11px] text-[#475569]">
                      Hỗ trợ PNG, JPG, WebP dung lượng tối đa 5 MB
                    </p>
                    <div className="mt-3">
                      <label
                        htmlFor="quality-audit-image-input"
                        className="cursor-pointer inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#15803D] bg-white px-3.5 py-1.5 text-xs font-bold text-[#15803D] transition-colors hover:bg-[#F0FDF4] focus-within:ring-2 focus-within:ring-[#15803D]"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        Chọn ảnh thực nhận
                      </label>
                    </div>
                  </div>
                )}

                {fieldErrors.image && (
                  <p id={imageErrorId} className="text-xs font-semibold text-[#DC2626]">
                    {fieldErrors.image}
                  </p>
                )}
              </div>

              {/* Reason Textarea */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="quality-audit-reason" className="text-xs font-bold text-[#14532D]">
                    Mô tả vấn đề chất lượng thực tế <span className="text-[#DC2626]">*</span>
                  </label>
                  <span className="text-[11px] text-[#475569] tabular-nums">
                    {reason.trim().length}/1000 ký tự
                  </span>
                </div>
                <textarea
                  id="quality-audit-reason"
                  rows={3}
                  minLength={MIN_REASON_LENGTH}
                  maxLength={1000}
                  disabled={submitting}
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value);
                    if (fieldErrors.reason && event.target.value.trim().length >= MIN_REASON_LENGTH) {
                      setFieldErrors((prev) => ({ ...prev, reason: '' }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.reason)}
                  aria-describedby={fieldErrors.reason ? reasonErrorId : undefined}
                  placeholder="Ví dụ: Đặt mua Loại 1 nhưng khi nhận nhiều quả bị dập vỏ, héo cuống và kích cỡ không đồng đều..."
                  className={`w-full rounded-xl border bg-white p-3 text-xs sm:text-sm text-[#14532D] placeholder:text-[#475569]/70 leading-relaxed transition-colors focus:outline-none focus:ring-2 ${
                    fieldErrors.reason
                      ? 'border-red-300 focus:border-[#DC2626] focus:ring-red-200'
                      : 'border-[#BBF7D0] focus:border-[#15803D] focus:ring-[#15803D]/20'
                  }`}
                />
                {fieldErrors.reason && (
                  <p id={reasonErrorId} className="text-xs font-semibold text-[#DC2626]">
                    {fieldErrors.reason}
                  </p>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#DCFCE7] pt-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onClose?.()}
                  className="cursor-pointer min-h-10 rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition-colors hover:bg-[#F0FDF4] hover:text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#A16207] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#854D0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      <span>Đang chấm AI đối chiếu…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>Gửi &amp; Chạy AI đối chiếu chất lượng</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
