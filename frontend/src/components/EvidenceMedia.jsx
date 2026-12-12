import { useEffect, useId, useRef, useState } from 'react';
import { ExternalLink, ImagePlus, Link2, Loader2, RefreshCw, X } from 'lucide-react';
import { shippingAPI } from '../services/api';
import { shippingError } from './ShippingAddress';

const INTERNAL_EVIDENCE_PREFIX = '/api/v1/shipments/evidences/';
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function isInternalEvidenceUrl(url) {
  return typeof url === 'string' && url.trim().startsWith(INTERNAL_EVIDENCE_PREFIX);
}

export function isValidEvidenceInput(value) {
  const cleaned = (value || '').trim();
  if (!cleaned) return false;
  if (isInternalEvidenceUrl(cleaned)) return true;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function EvidenceImage({
  src,
  alt = 'Ảnh bằng chứng giao nhận',
  className = 'w-24 h-24 rounded-xl object-cover border border-[#BBF7D0]',
  compact = false,
}) {
  const internal = isInternalEvidenceUrl(src);
  const [blobState, setBlobState] = useState({ src: '', url: '', error: false });
  const [failedSrc, setFailedSrc] = useState('');
  const externalFailed = failedSrc === src;

  useEffect(() => {
    if (!internal) return undefined;
    const controller = new AbortController();
    let objectUrl = '';
    shippingAPI.evidenceBlob(src, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          objectUrl = URL.createObjectURL(data);
          setBlobState({ src, url: objectUrl, error: false });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setBlobState({ src, url: '', error: true });
        }
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, internal]);

  if (!src) return null;

  if (internal) {
    const loading = blobState.src !== src;
    if (loading) {
      return (
        <div
          className={`${className} flex items-center justify-center bg-[#F0FDF4] text-[#475569] text-xs`}
          role="status"
          aria-label="Đang tải ảnh bằng chứng"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#15803D]" />
        </div>
      );
    }
    if (blobState.error || !blobState.url) {
      return (
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-[#DC2626]">
          Không tải được ảnh bằng chứng
        </div>
      );
    }
    return (
      <a
        href={blobState.url}
        target="_blank"
        rel="noreferrer"
        title="Xem ảnh kích thước gốc"
        className="inline-block cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
      >
        <img src={blobState.url} alt={alt} className={className} />
      </a>
    );
  }

  if (externalFailed) {
    return (
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-xs font-semibold text-[#15803D] transition-colors duration-200 hover:bg-[#DCFCE7] break-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
      >
        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        {compact ? 'Mở liên kết' : src}
      </a>
    );
  }

  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      title="Mở bằng chứng ở tab mới"
      className="inline-block cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
    >
      <img
        src={src}
        alt={alt}
        className={className}
        onError={() => setFailedSrc(src)}
      />
    </a>
  );
}

export function EvidenceUploader({
  value = [],
  onChange,
  shipmentId = null,
  maxItems = 6,
  label = 'Ảnh bằng chứng',
  helperText = 'Tải ảnh chụp kiện hàng (PNG, JPG, WEBP tối đa 5 MB) hoặc dán liên kết ảnh/video.',
  required = false,
  disabled = false,
  urlDraft = '',
  onUrlDraftChange,
}) {
  const inputId = useId();
  const fileRef = useRef(null);
  const replaceIndexRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState('');
  const [internalDraft, setInternalDraft] = useState('');

  const draft = onUrlDraftChange ? urlDraft : internalDraft;
  const setDraft = onUrlDraftChange || setInternalDraft;

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const replaceIdx = replaceIndexRef.current;
    replaceIndexRef.current = null;
    if (!file) return;

    setLocalError('');
    if (!ALLOWED_MIME.has(file.type)) {
      setLocalError('Định dạng ảnh chưa hỗ trợ. Vui lòng chọn file PNG, JPG hoặc WEBP.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setLocalError('Ảnh vượt quá 5 MB. Vui lòng chọn ảnh nhẹ hơn.');
      return;
    }

    setUploading(true);
    try {
      const { data } = await shippingAPI.uploadEvidence(file, shipmentId);
      const uploadedUrl = data?.url;
      if (!uploadedUrl) throw new Error('missing_url');
      if (replaceIdx !== null && replaceIdx >= 0 && replaceIdx < value.length) {
        const next = value.map((item, idx) => (idx === replaceIdx ? uploadedUrl : item));
        onChange(next);
      } else {
        onChange([...value, uploadedUrl].slice(0, maxItems));
      }
    } catch (err) {
      setLocalError(shippingError(err, 'Không tải được ảnh lên máy chủ. Vui lòng thử lại.'));
    } finally {
      setUploading(false);
    }
  };

  const addDraftUrl = () => {
    setLocalError('');
    const cleaned = draft.trim();
    if (!cleaned) return;
    if (!isValidEvidenceInput(cleaned)) {
      setLocalError('Liên kết chưa hợp lệ. Cần bắt đầu bằng http:// hoặc https://');
      return;
    }
    if (value.includes(cleaned)) {
      setDraft('');
      return;
    }
    if (value.length >= maxItems) {
      setLocalError(`Tối đa ${maxItems} bằng chứng cho mỗi thao tác.`);
      return;
    }
    onChange([...value, cleaned]);
    setDraft('');
  };

  const removeAt = (index) => {
    setLocalError('');
    onChange(value.filter((_, idx) => idx !== index));
  };

  const triggerPick = (replaceIdx = null) => {
    replaceIndexRef.current = replaceIdx;
    fileRef.current?.click();
  };

  return (
    <div className="space-y-2.5 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-bold text-[#14532D]">
          {label} {required && <span className="text-[#DC2626]">*</span>}
        </label>
        <span className="rounded-full bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
          {value.length}/{maxItems} tệp
        </span>
      </div>

      <input
        ref={fileRef}
        id={inputId}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        disabled={disabled || uploading}
        onChange={handleFileChange}
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || uploading || value.length >= maxItems}
          onClick={() => triggerPick(null)}
          className="cursor-pointer px-3.5 py-2 rounded-xl border border-[#15803D] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] text-xs font-bold inline-flex items-center gap-1.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
          {uploading ? 'Đang tải ảnh…' : value.length > 0 ? 'Thêm ảnh từ máy' : 'Chọn ảnh từ máy'}
        </button>

        <div className="flex flex-1 min-w-[200px] items-center gap-1.5">
          <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3 h-9 transition-colors duration-200 focus-within:border-[#15803D] focus-within:ring-2 focus-within:ring-[#15803D]/20">
            <Link2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
            <input
              type="url"
              value={draft}
              disabled={disabled || uploading}
              onChange={(e) => {
                setLocalError('');
                setDraft(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDraftUrl();
                }
              }}
              placeholder="Hoặc dán URL ảnh/video (https://...)"
              className="w-full bg-transparent text-xs text-[#14532D] placeholder:text-[#475569]/70 outline-none"
            />
          </div>
          <button
            type="button"
            disabled={disabled || uploading || !draft.trim()}
            onClick={addDraftUrl}
            className="cursor-pointer px-3.5 h-9 rounded-xl border border-[#BBF7D0] bg-white text-[#14532D] hover:border-[#15803D] hover:bg-[#F0FDF4] text-xs font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            Thêm URL
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[#475569]">{helperText}</p>

      {value.length > 0 && (
        <div className="flex flex-wrap gap-2.5 pt-1">
          {value.map((item, idx) => (
            <div
              key={`${item}-${idx}`}
              className="relative group rounded-xl border border-[#BBF7D0] bg-white p-1.5 shadow-xs"
            >
              <EvidenceImage
                src={item}
                alt={`Bằng chứng ${idx + 1}`}
                className="w-20 h-20 rounded-lg object-cover"
                compact
              />
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <button
                  type="button"
                  disabled={disabled || uploading}
                  onClick={() => triggerPick(idx)}
                  className="cursor-pointer text-[10px] font-bold text-[#15803D] hover:underline inline-flex items-center gap-0.5 px-1 rounded focus-visible:outline-2 focus-visible:outline-[#15803D]"
                  title="Đổi ảnh khác"
                >
                  <RefreshCw className="w-2.5 h-2.5" /> Đổi
                </button>
                <button
                  type="button"
                  disabled={disabled || uploading}
                  onClick={() => removeAt(idx)}
                  className="cursor-pointer text-[10px] font-bold text-[#DC2626] hover:underline inline-flex items-center gap-0.5 px-1 rounded focus-visible:outline-2 focus-visible:outline-[#15803D]"
                  aria-label={`Xóa bằng chứng ${idx + 1}`}
                >
                  <X className="w-3 h-3" /> Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {localError && (
        <p role="alert" className="text-xs font-semibold text-[#DC2626]">
          {localError}
        </p>
      )}
    </div>
  );
}
