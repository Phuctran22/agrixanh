import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Edit3,
  EyeOff,
  Flag,
  Loader2,
  Send,
  Star,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { communityAPI } from '../../services/api';
import { getUser, hasRole } from '../../store/authStore';
import ReviewForm from './ReviewForm';
import { CriteriaChips, Lightbox, PhotoStrip, Stars } from './ReviewShared';
import { CRITERIA, formatRating } from './reviewUtils';

const LIMIT = 10;
const SORTS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'helpful', label: 'Hữu ích nhất' },
  { value: 'rating_high', label: 'Sao cao' },
  { value: 'rating_low', label: 'Sao thấp' },
];

const errorText = (err, fallback) =>
  typeof err?.response?.data?.detail === 'string' ? err.response.data.detail : fallback;

const inputClass =
  'w-full min-h-11 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] placeholder:text-[#475569]/70 transition-colors duration-200 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20';
const leafButton =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors duration-200 hover:bg-[#14532D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';
const outlineButton =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#15803D] bg-white px-3.5 py-2 text-xs font-bold text-[#15803D] transition-colors duration-200 hover:bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';
const quietButton =
  'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3.5 text-xs font-bold text-[#475569] transition-colors duration-200 hover:border-[#15803D] hover:text-[#15803D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-60';
const dangerButton =
  'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 text-xs font-bold text-[#DC2626] transition-colors duration-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';

const chipClass = (active) =>
  `min-h-10 cursor-pointer rounded-full border px-3.5 text-xs font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
    active
      ? 'border-[#15803D] bg-[#15803D] text-white'
      : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4]'
  }`;

function Summary({ summary, ratingFilter, onRating }) {
  const total = summary?.total || 0;
  const dist = summary?.distribution || {};
  const criteria = summary?.criteria_avg || {};
  const hasCriteria = CRITERIA.some((c) => criteria[c.key]);
  return (
    <div className="grid gap-5 rounded-2xl border border-[#BBF7D0] bg-white p-5 sm:grid-cols-[auto_1fr] sm:gap-8">
      <div className="flex flex-col items-center justify-center gap-1 sm:min-w-36">
        <p className="font-['Lora',Georgia,serif] text-5xl font-bold tabular-nums text-[#14532D]">
          {total ? formatRating(summary.avg_rating) : '–'}
        </p>
        <Stars value={summary?.avg_rating} size="h-4 w-4" />
        <p className="text-xs tabular-nums text-[#475569]">
          {total ? `${total} đánh giá` : 'Chưa có đánh giá'}
        </p>
      </div>
      <div className="space-y-4">
        <ul className="space-y-1" aria-label="Phân bố số sao">
          {[5, 4, 3, 2, 1].map((n) => {
            const count = dist[String(n)] || 0;
            const pct = total ? Math.round((count / total) * 100) : 0;
            const active = ratingFilter === n;
            return (
              <li key={n}>
                <button
                  type="button"
                  aria-pressed={active}
                  disabled={!count && !active}
                  onClick={() => onRating(active ? null : n)}
                  className={`grid min-h-9 w-full cursor-pointer grid-cols-[3.25rem_1fr_2.5rem] items-center gap-2 rounded-lg px-2 text-xs transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50 ${
                    active ? 'bg-[#DCFCE7] ring-1 ring-[#15803D]' : 'hover:bg-[#F0FDF4]'
                  }`}
                  aria-label={`${n} sao: ${count} đánh giá. ${active ? 'Bấm để bỏ lọc' : 'Bấm để lọc'}`}
                >
                  <span className="inline-flex items-center gap-1 font-bold text-[#14532D]">
                    {n}
                    <Star className="h-3.5 w-3.5 fill-[#A16207] text-[#A16207]" aria-hidden="true" />
                  </span>
                  <span className="h-2 overflow-hidden rounded-full bg-[#F0FDF4]">
                    <span
                      className="block h-full rounded-full bg-[#22C55E]"
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                  <span className="text-right tabular-nums text-[#475569]">{count}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {hasCriteria && (
          <dl className="grid grid-cols-3 gap-2 border-t border-[#BBF7D0] pt-3">
            {CRITERIA.map((c) => (
              <div key={c.key} className="rounded-xl bg-[#F0FDF4] px-3 py-2 text-center">
                <dt className="text-[11px] font-semibold text-[#475569]">{c.label}</dt>
                <dd className="font-['Lora',Georgia,serif] text-lg font-bold tabular-nums text-[#14532D]">
                  {criteria[c.key] ? formatRating(criteria[c.key]) : '–'}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

function ReviewCard({
  item,
  canReply,
  isAdmin,
  isBuyer,
  onChanged,
  onVote,
  onReport,
  onOpenPhoto,
  editing,
  onEdit,
}) {
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function submitReply(event) {
    event.preventDefault();
    const cleaned = replyText.trim();
    if (!cleaned || replyBusy) return;
    setReplyBusy(true);
    try {
      await communityAPI.reply(item.id, cleaned);
      setReplying(false);
      setReplyText('');
      await onChanged();
      toast.success('Đã gửi phản hồi đánh giá');
    } catch (err) {
      toast.error(errorText(err, 'Không thể gửi phản hồi'));
    } finally {
      setReplyBusy(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await communityAPI.deleteReview(item.id);
      toast.success('Đã xóa đánh giá');
      await onChanged();
    } catch (err) {
      toast.error(errorText(err, 'Không thể xóa đánh giá. Hãy thử lại.'));
      setDeleting(false);
    }
  }

  const voteDisabled = item.is_mine;

  return (
    <article className="space-y-3 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] font-['Lora',Georgia,serif] text-sm font-bold text-[#15803D]" aria-hidden="true">
            {(item.buyer_name || 'K').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <strong className="text-sm font-bold text-[#14532D]">{item.buyer_name}</strong>
              {item.verified_purchase && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Đã mua hàng
                  {item.purchased_at && (
                    <span className="font-medium tabular-nums">
                      {' '}
                      · {new Date(item.purchased_at).toLocaleDateString('vi-VN')}
                    </span>
                  )}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2">
              <Stars value={item.rating} />
              {item.edited && <span className="text-[11px] italic text-[#475569]">đã chỉnh sửa</span>}
            </div>
          </div>
        </div>
        {item.created_at && (
          <time className="text-[11px] tabular-nums text-[#475569]" dateTime={item.created_at}>
            {new Date(item.created_at).toLocaleDateString('vi-VN')}
          </time>
        )}
      </div>

      {editing ? null : (
        <>
          <p className="max-w-[75ch] whitespace-pre-line text-sm leading-relaxed text-[#14532D]">
            {item.comment}
          </p>
          <CriteriaChips criteria={item.criteria} />
          <PhotoStrip photos={item.photos} onOpen={(idx, trigger) => onOpenPhoto(item.photos, idx, trigger)} />
        </>
      )}

      {item.reply && !replying && (
        <div className="rounded-xl border-l-4 border-[#15803D] bg-[#F0FDF4] p-3.5 text-xs text-[#14532D]">
          <strong className="font-bold text-[#15803D]">Phản hồi của gian hàng: </strong>
          <span>{item.reply}</span>
        </div>
      )}

      {replying && (
        <form onSubmit={submitReply} className="space-y-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3.5">
          <label className="block space-y-1.5">
            <span className="block text-xs font-bold text-[#14532D]">
              {item.reply ? 'Chỉnh sửa phản hồi của gian hàng' : 'Phản hồi đánh giá khách hàng'}
            </span>
            <textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              rows={3}
              maxLength={2000}
              required
              autoFocus
              placeholder="Nhập lời cảm ơn hoặc giải đáp chi tiết gửi tới người mua…"
              className={inputClass}
            />
          </label>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={replyBusy}
              onClick={() => {
                setReplying(false);
                setReplyText('');
              }}
              className={outlineButton}
            >
              Hủy
            </button>
            <button type="submit" disabled={!replyText.trim() || replyBusy} className={leafButton}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {replyBusy ? 'Đang gửi…' : 'Gửi phản hồi'}
            </button>
          </div>
        </form>
      )}

      {!editing && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            aria-pressed={Boolean(item.voted)}
            disabled={voteDisabled}
            title={voteDisabled ? 'Bạn không thể bình chọn đánh giá của chính mình' : undefined}
            onClick={() => onVote(item)}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-60 ${
              item.voted
                ? 'border-[#15803D] bg-[#DCFCE7] text-[#15803D]'
                : 'border-[#BBF7D0] bg-white text-[#475569] hover:border-[#15803D] hover:text-[#15803D]'
            }`}
          >
            <ThumbsUp className={`h-3.5 w-3.5 ${item.voted ? 'fill-[#15803D]/25' : ''}`} aria-hidden="true" />
            Hữu ích (<span className="tabular-nums">{item.helpful_count || 0}</span>)
          </button>

          {canReply && !replying && (
            <button
              type="button"
              className={outlineButton}
              onClick={() => {
                setReplying(true);
                setReplyText(item.reply || '');
              }}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              {item.reply ? 'Sửa phản hồi' : 'Trả lời'}
            </button>
          )}

          {item.is_mine && (
            <>
              {item.can_edit ? (
                <button type="button" className={outlineButton} onClick={() => onEdit(item)}>
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Sửa
                </button>
              ) : (
                <span className="text-[11px] text-[#475569]">Đã quá 7 ngày, không thể sửa.</span>
              )}
              {!confirmDelete && (
                <button type="button" className={dangerButton} onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Xóa
                </button>
              )}
            </>
          )}

          {isAdmin && (
            <button
              type="button"
              className={dangerButton}
              onClick={async () => {
                try {
                  await communityAPI.moderateReview(item.id, false);
                  await onChanged();
                } catch {
                  toast.error('Không thể ẩn đánh giá');
                }
              }}
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              Ẩn đánh giá
            </button>
          )}
          {isBuyer && !item.is_mine && (
            <button type="button" className={quietButton} onClick={() => onReport(item.id)}>
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              Báo cáo
            </button>
          )}
        </div>
      )}

      {confirmDelete && !editing && (
        <div role="alertdialog" aria-label="Xác nhận xóa đánh giá" className="flex flex-wrap items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-[#14532D]">
          <span className="font-semibold">Xóa đánh giá này? Bạn không thể hoàn tác.</span>
          <span className="ml-auto flex gap-2">
            <button type="button" disabled={deleting} onClick={() => setConfirmDelete(false)} className={outlineButton}>
              Giữ lại
            </button>
            <button type="button" disabled={deleting} onClick={remove} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 text-xs font-bold text-white hover:bg-[#B91C1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:opacity-50">
              {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              Xóa đánh giá
            </button>
          </span>
        </div>
      )}
    </article>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Đang tải đánh giá">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-32 animate-pulse rounded-2xl border border-[#BBF7D0] bg-white motion-reduce:animate-none" />
      ))}
    </div>
  );
}

export default function ProductReviewsView({ product, onReport }) {
  const user = getUser();
  const isBuyer = hasRole(user, 'BUYER');
  const isAdmin = hasRole(user, 'ADMIN');
  const canReply = isAdmin || (hasRole(user, 'SELLER') && user?.id === product.seller_id);

  const [filters, setFilters] = useState({ sort: 'newest', rating: null, withPhoto: false });
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [eligible, setEligible] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const requestRef = useRef(0);

  const buildParams = useCallback(
    (pg) => ({
      sort: filters.sort,
      rating: filters.rating || undefined,
      with_photo: filters.withPhoto || undefined,
      page: pg,
      limit: LIMIT,
    }),
    [filters]
  );

  const loadFirst = useCallback(
    async (silent = false) => {
      const id = ++requestRef.current;
      if (!silent) setLoading(true);
      setError(false);
      try {
        const { data } = await communityAPI.reviews(product.id, buildParams(1));
        if (id !== requestRef.current) return;
        setItems(data.items || []);
        setSummary(data.summary || null);
        setPage(1);
        setHasMore(Boolean(data.has_more));
      } catch {
        if (id === requestRef.current) setError(true);
      } finally {
        if (id === requestRef.current) setLoading(false);
      }
    },
    [product.id, buildParams]
  );

  const loadEligible = useCallback(() => {
    if (!isBuyer) return;
    communityAPI
      .reviewEligible(product.id)
      .then(({ data }) => setEligible(data))
      .catch(() => setEligible(null));
  }, [product.id, isBuyer]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadFirst();
    });
    return () => {
      active = false;
    };
  }, [loadFirst]);

  useEffect(() => {
    loadEligible();
  }, [loadEligible]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const { data } = await communityAPI.reviews(product.id, buildParams(page + 1));
      setItems((cur) => [...cur, ...(data.items || []).filter((n) => !cur.some((c) => c.id === n.id))]);
      setPage(page + 1);
      setHasMore(Boolean(data.has_more));
    } catch (err) {
      toast.error(errorText(err, 'Không tải thêm được đánh giá. Hãy thử lại.'));
    } finally {
      setLoadingMore(false);
    }
  }

  async function refreshAll() {
    setEditingId(null);
    await loadFirst(true);
    loadEligible();
  }

  async function vote(item) {
    if (!user) {
      toast('Hãy đăng nhập để bình chọn đánh giá hữu ích.');
      return;
    }
    const apply = (voted, count) =>
      setItems((cur) => cur.map((r) => (r.id === item.id ? { ...r, voted, helpful_count: count } : r)));
    const before = { voted: Boolean(item.voted), count: item.helpful_count || 0 };
    apply(!before.voted, Math.max(0, before.count + (before.voted ? -1 : 1)));
    try {
      const { data } = await communityAPI.voteReview(item.id);
      apply(data.voted, data.helpful_count);
    } catch (err) {
      apply(before.voted, before.count);
      toast.error(errorText(err, 'Không thể bình chọn lúc này. Hãy thử lại.'));
    }
  }

  const setFilter = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const filtered = filters.rating || filters.withPhoto;
  const total = summary?.total || 0;

  return (
    <section
      id="product-reviews"
      className="mt-10 scroll-mt-24 space-y-5 font-['Raleway','Be_Vietnam_Pro',sans-serif]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BBF7D0] pb-3">
        <h2 className="flex items-center gap-2 font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D] sm:text-2xl">
          <Star className="h-5 w-5 fill-[#A16207] text-[#A16207]" aria-hidden="true" />
          Đánh giá sản phẩm
        </h2>
      </div>

      <Summary summary={summary} ratingFilter={filters.rating} onRating={(n) => setFilter({ rating: n })} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc đánh giá">
          <button type="button" aria-pressed={!filtered} onClick={() => setFilters((f) => ({ ...f, rating: null, withPhoto: false }))} className={chipClass(!filtered)}>
            Tất cả
          </button>
          {[5, 4, 3, 2, 1].map((n) => (
            <button key={n} type="button" aria-pressed={filters.rating === n} onClick={() => setFilter({ rating: filters.rating === n ? null : n })} className={chipClass(filters.rating === n)}>
              {n} sao
            </button>
          ))}
          <button type="button" aria-pressed={filters.withPhoto} onClick={() => setFilter({ withPhoto: !filters.withPhoto })} className={`${chipClass(filters.withPhoto)} inline-flex items-center gap-1.5`}>
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Có ảnh{summary?.with_photo ? <span className="tabular-nums"> ({summary.with_photo})</span> : null}
          </button>
        </div>
        <label className="ml-auto flex items-center gap-2 text-xs font-bold text-[#14532D]">
          Sắp xếp
          <select value={filters.sort} onChange={(e) => setFilter({ sort: e.target.value })} className={`${inputClass} w-auto cursor-pointer`}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading ? (
        <Skeleton />
      ) : error ? (
        <div role="alert" className="space-y-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-8 text-center text-sm text-[#14532D]">
          <p>Không tải được đánh giá. Kiểm tra kết nối rồi thử lại.</p>
          <button type="button" className={outlineButton} onClick={() => loadFirst()}>
            Tải lại
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-[#BBF7D0] bg-white px-4 py-8 text-center text-sm text-[#475569]">
          {filtered ? (
            <>
              <p>Không có đánh giá nào khớp bộ lọc này.</p>
              <button type="button" className={outlineButton} onClick={() => setFilters((f) => ({ ...f, rating: null, withPhoto: false }))}>
                Xóa bộ lọc
              </button>
            </>
          ) : (
            <p>{total === 0 ? 'Chưa có đánh giá. Hãy là người đầu tiên chia sẻ sau khi nhận hàng.' : 'Chưa có đánh giá.'}</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) =>
            editingId === item.id ? (
              <ReviewForm
                key={item.id}
                productId={product.id}
                review={item}
                onDone={refreshAll}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <ReviewCard
                key={item.id}
                item={item}
                canReply={canReply}
                isAdmin={isAdmin}
                isBuyer={isBuyer}
                onChanged={refreshAll}
                onVote={vote}
                onReport={onReport}
                editing={false}
                onEdit={(r) => setEditingId(r.id)}
                onOpenPhoto={(photos, index, trigger) => setLightbox({ photos, index, trigger })}
              />
            )
          )}
          {hasMore && (
            <div className="text-center">
              <button type="button" className={outlineButton} disabled={loadingMore} onClick={loadMore}>
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                {loadingMore ? 'Đang tải…' : 'Xem thêm đánh giá'}
              </button>
            </div>
          )}
        </div>
      )}

      {isBuyer && eligible && (
        eligible.reason ? (
          <p className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/60 px-4 py-4 text-sm text-[#14532D]">
            {eligible.reason === 'already_reviewed'
              ? 'Bạn đã đánh giá sản phẩm này cho tất cả đơn đã nhận. Bạn có thể sửa đánh giá trong 7 ngày.'
              : 'Bạn chỉ đánh giá được sản phẩm sau khi nhận hàng. Hãy đặt mua và quay lại sau khi đơn được giao.'}
          </p>
        ) : (
          eligible.orders?.length > 0 && (
            <ReviewForm key={eligible.orders.map((o) => o.order_id).join()} productId={product.id} orders={eligible.orders} onDone={refreshAll} />
          )
        )
      )}

      {lightbox && (
        <Lightbox
          photos={lightbox.photos}
          index={lightbox.index}
          returnFocusTo={lightbox.trigger}
          onIndex={(index) => setLightbox((l) => ({ ...l, index }))}
          onClose={() => setLightbox(null)}
        />
      )}
    </section>
  );
}
