import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Star, X } from 'lucide-react';
import { CRITERIA, formatRating, photoSrc } from './reviewUtils';

export function Stars({ value = 0, size = 'h-3.5 w-3.5', label }) {
  const rounded = Math.round(Number(value) || 0);
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={label || `${formatRating(value)} trên 5 sao`}
    >
      {Array.from({ length: 5 }).map((_, idx) => (
        <Star
          key={idx}
          className={`${size} ${idx < rounded ? 'fill-[#A16207] text-[#A16207]' : 'text-[#BBF7D0]'}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

/** Điểm sao thật của sản phẩm; chưa có đánh giá thì nói rõ thay vì hiện 0.0. */
export function RatingBadge({ avg, count, showCount = false }) {
  if (!count) {
    return <span className="text-[11px] font-semibold text-[#475569]">Chưa có đánh giá</span>;
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md bg-[#FEFCE8] border border-[#FDE68A] px-2 py-0.5 text-xs font-bold text-[#A16207]"
      role="img"
      aria-label={`${formatRating(avg)} trên 5 sao, ${count} đánh giá`}
    >
      <Star className="h-3 w-3 fill-[#A16207] text-[#A16207]" aria-hidden="true" />
      <span className="tabular-nums">{formatRating(avg)}</span>
      {showCount && <span className="font-medium tabular-nums">({count} đánh giá)</span>}
    </span>
  );
}

export function CriteriaChips({ criteria }) {
  const chips = CRITERIA.filter((c) => criteria?.[c.key]);
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Điểm theo tiêu chí">
      {chips.map((c) => (
        <li
          key={c.key}
          className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#14532D]"
        >
          {c.label}
          <Star className="h-3 w-3 fill-[#A16207] text-[#A16207]" aria-hidden="true" />
          <span className="tabular-nums">{criteria[c.key]}/5</span>
        </li>
      ))}
    </ul>
  );
}

export function PhotoStrip({ photos, onOpen }) {
  if (!photos?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Ảnh đính kèm của khách">
      {photos.map((url, idx) => (
        <li key={url}>
          <button
            type="button"
            onClick={(event) => onOpen(idx, event.currentTarget)}
            className="block h-20 w-20 cursor-pointer overflow-hidden rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
            aria-label={`Xem ảnh ${idx + 1} trên ${photos.length}`}
          >
            <img
              src={photoSrc(url)}
              alt={`Ảnh đánh giá ${idx + 1}`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-200 hover:scale-105 motion-reduce:transition-none"
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Lightbox: Escape / click nền / nút đóng, mũi tên điều hướng, bẫy focus, trả focus khi đóng. */
export function Lightbox({ photos, index, onIndex, onClose, returnFocusTo }) {
  const dialogRef = useRef(null);
  const total = photos.length;
  const prev = () => onIndex((index - 1 + total) % total);
  const next = () => onIndex((index + 1) % total);

  useEffect(() => {
    const trigger = returnFocusTo;
    const dialog = dialogRef.current;
    dialog?.querySelector('button')?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      if (trigger && document.contains(trigger)) trigger.focus();
    };
  }, [returnFocusTo]);

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    } else if (event.key === 'ArrowLeft' && total > 1) prev();
    else if (event.key === 'ArrowRight' && total > 1) next();
    else if (event.key === 'Tab') {
      const focusable = dialogRef.current?.querySelectorAll('button:not([disabled])');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  const navButton =
    'absolute top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#14532D] shadow-sm transition-colors duration-200 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Ảnh đánh giá ${index + 1} trên ${total}`}
      onKeyDown={onKeyDown}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#14532D]/90 p-4"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng ảnh"
        className="absolute right-4 top-4 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#14532D] transition-colors duration-200 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
      {total > 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            prev();
          }}
          aria-label="Ảnh trước"
          className={`${navButton} left-3`}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
      <img
        src={photoSrc(photos[index])}
        alt={`Ảnh đánh giá ${index + 1}`}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] max-w-full rounded-xl object-contain"
      />
      {total > 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            next();
          }}
          aria-label="Ảnh sau"
          className={`${navButton} right-3`}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
      <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/90 px-3 py-1 text-xs font-bold tabular-nums text-[#14532D]">
        {index + 1} / {total}
      </span>
    </div>
  );
}
