import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Send, Star, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { communityAPI } from '../../services/api';
import { CRITERIA, photoSrc } from './reviewUtils';

const MAX_PHOTOS = 4;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SUGGESTIONS = [
  'Tươi ngon, đúng mô tả.',
  'Đóng gói kỹ lưỡng.',
  'Giao nhanh, hàng còn mới.',
  'Sẽ ủng hộ nhà vườn lần sau.',
];

const inputClass =
  'w-full min-h-11 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] placeholder:text-[#475569]/70 transition-colors duration-200 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20';

const errorText = (err, fallback) =>
  typeof err?.response?.data?.detail === 'string' ? err.response.data.detail : fallback;

const photoId = (url) => (url || '').split('/').filter(Boolean).pop();

export function StarPicker({ value, onChange, label, size = 'h-8 w-8', allowClear = false }) {
  const refs = useRef([]);
  const move = (event, current) => {
    let next = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(5, current + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(1, current - 1);
    else if (event.key === 'Home') next = 1;
    else if (event.key === 'End') next = 5;
    if (next) {
      event.preventDefault();
      onChange(next);
      refs.current[next - 1]?.focus();
    }
  };
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          ref={(el) => (refs.current[n - 1] = el)}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} sao`}
          tabIndex={value === n || (!value && n === 1) ? 0 : -1}
          onClick={() => onChange(allowClear && value === n ? 0 : n)}
          onKeyDown={(e) => move(e, value || 0)}
          className="flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#15803D]"
        >
          <Star
            className={`${size} transition-colors duration-150 ${
              n <= value ? 'fill-[#A16207] text-[#A16207]' : 'text-[#BBF7D0]'
            }`}
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
}

export default function ReviewForm({ productId, orders = [], review = null, onDone, onCancel }) {
  const editing = Boolean(review);
  const [orderId, setOrderId] = useState(orders[0]?.order_id || '');
  const [rating, setRating] = useState(review?.rating || 0);
  const [criteria, setCriteria] = useState({
    freshness: review?.criteria?.freshness || 0,
    packaging: review?.criteria?.packaging || 0,
    accuracy: review?.criteria?.accuracy || 0,
  });
  const [comment, setComment] = useState(review?.comment || '');
  const [photos, setPhotos] = useState(() =>
    (review?.photos || []).map((url) => ({ key: url, id: photoId(url), url }))
  );
  const [uploading, setUploading] = useState(0);
  const [photoError, setPhotoError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  async function addFiles(fileList) {
    setPhotoError('');
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const room = MAX_PHOTOS - photos.length - uploading;
    if (files.length > room) {
      setPhotoError(`Chỉ đăng tối đa ${MAX_PHOTOS} ảnh. Bạn còn có thể thêm ${Math.max(room, 0)} ảnh.`);
    }
    const accepted = [];
    for (const file of files.slice(0, Math.max(room, 0))) {
      if (!TYPES.includes(file.type)) {
        setPhotoError(`"${file.name}" không đúng định dạng. Hãy chọn ảnh JPEG, PNG hoặc WebP.`);
      } else if (file.size > MAX_BYTES) {
        setPhotoError(`"${file.name}" lớn hơn 5MB. Hãy chọn ảnh nhỏ hơn.`);
      } else accepted.push(file);
    }
    if (!accepted.length) return;
    setUploading((n) => n + accepted.length);
    await Promise.all(
      accepted.map(async (file) => {
        try {
          const { data } = await communityAPI.uploadReviewPhoto(file);
          setPhotos((list) => [...list, { key: data.id, id: data.id, url: data.url }]);
        } catch (err) {
          setPhotoError(errorText(err, `Không tải được "${file.name}". Hãy thử lại.`));
        } finally {
          setUploading((n) => n - 1);
        }
      })
    );
    if (fileRef.current) fileRef.current.value = '';
  }

  const insertSuggestion = (text) =>
    setComment((current) => {
      if (current.includes(text)) return current;
      const next = current.trim() ? `${current.trim()} ${text}` : text;
      return next.slice(0, 2000);
    });

  const canSubmit =
    rating > 0 && comment.trim() && uploading === 0 && !busy && (editing || orderId);

  async function submit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    const payload = {
      rating,
      comment: comment.trim(),
      photo_ids: photos.map((p) => p.id),
    };
    CRITERIA.forEach((c) => {
      if (criteria[c.key]) payload[`${c.key}_rating`] = criteria[c.key];
    });
    try {
      if (editing) await communityAPI.editReview(review.id, payload);
      else await communityAPI.review(productId, { ...payload, order_id: orderId });
      toast.success(editing ? 'Đã lưu thay đổi đánh giá' : 'Đã đăng đánh giá của bạn');
      onDone?.();
    } catch (err) {
      toast.error(errorText(err, editing ? 'Không thể lưu đánh giá. Hãy thử lại.' : 'Không thể gửi đánh giá. Hãy thử lại.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-5 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-5 sm:p-6"
      aria-label={editing ? 'Sửa đánh giá' : 'Viết đánh giá'}
    >
      <h3 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D] sm:text-lg">
        {editing ? 'Sửa đánh giá của bạn' : 'Chia sẻ trải nghiệm của bạn về nông sản này'}
      </h3>

      {!editing && orders.length > 1 && (
        <label className="block space-y-1.5">
          <span className="block text-xs font-bold text-[#14532D]">Đơn hàng đã nhận</span>
          <select
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            className={`${inputClass} cursor-pointer`}
          >
            {orders.map((o) => (
              <option key={o.order_id} value={o.order_id}>
                {o.order_id}
                {o.delivered_at
                  ? ` · nhận ${new Date(o.delivered_at).toLocaleDateString('vi-VN')}`
                  : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="space-y-1">
        <span id="rf-rating" className="block text-xs font-bold text-[#14532D]">
          Chất lượng chung <span className="text-[#DC2626]">*</span>
        </span>
        <StarPicker value={rating} onChange={setRating} label="Chất lượng chung" />
        {rating === 0 && <p className="text-xs text-[#475569]">Chọn số sao để gửi đánh giá.</p>}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-bold text-[#14532D]">Chấm theo tiêu chí (không bắt buộc)</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {CRITERIA.map((c) => (
            <div key={c.key} className="rounded-xl border border-[#BBF7D0] bg-white px-3 py-2">
              <span className="block text-xs font-semibold text-[#475569]">{c.label}</span>
              <StarPicker
                size="h-5 w-5"
                allowClear
                value={criteria[c.key]}
                label={c.label}
                onChange={(n) => setCriteria((cur) => ({ ...cur, [c.key]: n }))}
              />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <label htmlFor="rf-comment" className="block text-xs font-bold text-[#14532D]">
          Nhận xét <span className="text-[#DC2626]">*</span>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => insertSuggestion(s)}
              className="min-h-9 cursor-pointer rounded-full border border-[#BBF7D0] bg-white px-3 text-xs font-semibold text-[#15803D] transition-colors duration-200 hover:bg-[#DCFCE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
            >
              {s.replace(/\.$/, '')}
            </button>
          ))}
        </div>
        <textarea
          id="rf-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Độ tươi ngon, quy cách đóng gói và thời gian giao hàng…"
          className={inputClass}
        />
        <p className="text-right text-[11px] tabular-nums text-[#475569]" aria-live="polite">
          {comment.length}/2000
        </p>
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-bold text-[#14532D]">
          Ảnh thực tế ({photos.length}/{MAX_PHOTOS})
        </span>
        <ul className="flex flex-wrap gap-2">
          {photos.map((p) => (
            <li key={p.key} className="relative">
              <img
                src={photoSrc(p.url)}
                alt="Ảnh bạn đã chọn"
                className="h-20 w-20 rounded-xl border border-[#BBF7D0] object-cover"
              />
              <button
                type="button"
                onClick={() => setPhotos((list) => list.filter((x) => x.key !== p.key))}
                aria-label="Gỡ ảnh này"
                className="absolute -right-2 -top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#14532D] text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
          {Array.from({ length: uploading }).map((_, i) => (
            <li
              key={`up-${i}`}
              role="status"
              aria-label="Đang tải ảnh lên"
              className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-[#15803D] bg-white"
            >
              <Loader2 className="h-5 w-5 animate-spin text-[#15803D] motion-reduce:animate-none" aria-hidden="true" />
            </li>
          ))}
          {photos.length + uploading < MAX_PHOTOS && (
            <li>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#15803D] bg-white text-[11px] font-bold text-[#15803D] transition-colors duration-200 hover:bg-[#DCFCE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
              >
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
                Thêm ảnh
              </button>
            </li>
          )}
        </ul>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label="Chọn ảnh đánh giá"
          onChange={(e) => addFiles(e.target.files)}
        />
        <p className="text-[11px] text-[#475569]">JPEG, PNG hoặc WebP, mỗi ảnh tối đa 5MB.</p>
        {photoError && (
          <p role="alert" className="text-xs font-semibold text-[#DC2626]">
            {photoError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-[#15803D] bg-white px-4 text-sm font-bold text-[#15803D] transition-colors duration-200 hover:bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Hủy
          </button>
        )}
        <button
          type="submit"
          disabled={!canSubmit}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A16207] px-5 text-sm font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#854D0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          {busy ? 'Đang gửi…' : editing ? 'Lưu thay đổi' : 'Đăng đánh giá'}
        </button>
      </div>
    </form>
  );
}
