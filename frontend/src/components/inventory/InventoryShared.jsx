import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageOff,
  Layers,
  Loader2,
  Package,
  QrCode,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { aiAPI, apiMediaUrl, inventoryAPI } from '../../services/api';
import {
  LOT_STATUS_META,
  MOVEMENT_STATUS_META,
  MOVEMENT_TYPE_META,
  extractApiError,
  formatDateTimeVN,
  formatDateVN,
} from '../../utils/inventory';

export function ProductThumbnail({ imageUrl, name, sizeClass = 'h-11 w-11' }) {
  const [failedUrl, setFailedUrl] = useState('');
  const resolved = imageUrl ? apiMediaUrl(imageUrl) : '';
  const failed = Boolean(resolved) && failedUrl === resolved;

  if (!resolved || failed) {
    return (
      <div
        className={`${sizeClass} shrink-0 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] grid place-items-center`}
        aria-hidden="true"
      >
        <Package className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={name || 'Ảnh nông sản'}
      onError={() => setFailedUrl(resolved)}
      className={`${sizeClass} shrink-0 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] object-cover`}
      loading="lazy"
    />
  );
}

export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  busy = false,
  drawer = false,
  children,
}) {
  const titleId = useId();
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement;
    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 10);

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocus && typeof prevFocus.focus === 'function') {
        prevFocus.focus();
      }
    };
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex ${
        drawer ? 'justify-end items-stretch' : 'items-center justify-center p-3 sm:p-5'
      } bg-[#0F172A]/50 backdrop-blur-[2px] transition-opacity duration-200`}
      role="presentation"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`relative flex flex-col bg-white text-[#14532D] shadow-2xl border border-[#BBF7D0] ${
          drawer
            ? 'h-full w-full max-w-3xl rounded-none sm:rounded-l-2xl'
            : `w-full ${maxWidth} max-h-[90vh] rounded-2xl`
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#DCFCE7] bg-[#F0FDF4]/80 px-5 py-4 rounded-t-2xl">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D] leading-snug"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#475569] break-words">{subtitle}</p>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="cursor-pointer shrink-0 rounded-lg border border-[#BBF7D0] bg-white p-1.5 text-[#475569] transition-colors hover:bg-[#DCFCE7] hover:text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function AiImagePreview({ predictionId, alt = 'Ảnh đợt hàng kiểm định AI' }) {
  const [state, setState] = useState({ id: null, url: '', error: false });

  useEffect(() => {
    if (!predictionId) return undefined;
    let active = true;
    let objectUrl = '';

    aiAPI
      .image(predictionId)
      .then(({ data }) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(data);
        setState({ id: predictionId, url: objectUrl, error: false });
      })
      .catch(() => {
        if (!active) return;
        setState({ id: predictionId, url: '', error: true });
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [predictionId]);

  if (!predictionId) {
    return (
      <div className="flex h-44 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4] text-xs text-[#475569]">
        <ImageOff className="h-5 w-5 text-[#475569]" aria-hidden="true" />
        <span>Không có ảnh đính kèm</span>
      </div>
    );
  }

  if (state.id === predictionId && state.error) {
    return (
      <div className="flex h-44 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 text-xs text-[#DC2626]">
        <ImageOff className="h-5 w-5" aria-hidden="true" />
        <span>Không tải được ảnh kiểm định AI</span>
      </div>
    );
  }

  if (state.id !== predictionId || !state.url) {
    return (
      <div
        role="status"
        className="flex h-44 w-full items-center justify-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-medium text-[#475569]"
      >
        <Loader2 className="h-4 w-4 animate-spin text-[#15803D]" aria-hidden="true" />
        <span>Đang tải ảnh đợt nhập…</span>
      </div>
    );
  }

  return (
    <img
      src={state.url}
      alt={alt}
      className="h-44 w-full rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] object-cover"
    />
  );
}

export function PaginationBar({ page, perPage, total, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil((total || 0) / perPage));
  if (total <= perPage) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCFCE7] bg-[#F0FDF4]/40 px-4 py-3 text-xs text-[#475569]">
      <span className="tabular-nums">
        Trang <strong className="text-[#14532D]">{page}</strong> / {totalPages} — Tổng{' '}
        <strong className="text-[#14532D]">{total}</strong> dòng
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 font-semibold text-[#14532D] transition-colors hover:bg-[#DCFCE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Trước
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 font-semibold text-[#14532D] transition-colors hover:bg-[#DCFCE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Sau
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ProductLotsModal({ open, onClose, product, manageBatchesLink = null }) {
  const [state, setState] = useState({ loadedFor: null, lots: [], error: '' });

  const productId = product?.product_id;

  useEffect(() => {
    if (!open || !productId) return undefined;
    let active = true;
    inventoryAPI
      .getProductLots(productId)
      .then(({ data }) => {
        if (!active) return;
        setState({ loadedFor: productId, lots: data?.items || [], error: '' });
      })
      .catch((err) => {
        if (!active) return;
        setState({
          loadedFor: productId,
          lots: [],
          error: extractApiError(err, 'Không thể tải danh sách lô QR'),
        });
      });
    return () => {
      active = false;
    };
  }, [open, productId]);

  const loading = Boolean(open && productId && state.loadedFor !== productId);
  const lots = state.loadedFor === productId ? state.lots : [];
  const error = state.loadedFor === productId ? state.error : '';

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-2xl"
      title={`Các lô hàng QR — ${product?.product_name || 'Nông sản'}`}
      subtitle={`Tồn khả dụng theo lô đang mở bán: ${product?.current_stock ?? 0} ${product?.unit || 'kg'}`}
    >
      <div className="space-y-4">
        {manageBatchesLink && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs">
            <span className="text-[#475569]">
              Sản phẩm quản lý theo lô QR cần tạo, chụp 4 góc và kiểm định AI cho từng lô mới.
            </span>
            <Link
              to={manageBatchesLink}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#A16207] px-3 py-1.5 font-semibold text-white transition-colors hover:bg-[#854D0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              Mở trang Lô hàng QR
            </Link>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div role="status" className="space-y-2.5 py-4">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-16 rounded-xl bg-[#F0FDF4] animate-pulse" />
            ))}
          </div>
        ) : lots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4]/40 p-8 text-center space-y-2">
            <Layers className="mx-auto h-6 w-6 text-[#15803D]" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#14532D]">Chưa có lô hàng nào</p>
            <p className="text-xs text-[#475569]">
              {manageBatchesLink
                ? 'Tạo lô thu hoạch mới tại trang Lô hàng QR để mở bán theo từng lô.'
                : 'Nhà vườn chưa tạo lô QR nào cho mặt hàng này.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {lots.map((lot) => {
              const statusMeta = LOT_STATUS_META[lot.status] || {
                label: lot.status || '—',
                badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
              };
              return (
                <div
                  key={lot.id}
                  className="rounded-xl border border-[#BBF7D0] bg-white p-3.5 transition-colors hover:bg-[#F0FDF4]/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="font-mono text-sm font-bold text-[#14532D]">
                          {lot.lot_code}
                        </strong>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#475569]">
                        Vùng trồng: <strong className="text-[#14532D]">{lot.region || '—'}</strong> · Thu hoạch:{' '}
                        {formatDateVN(lot.harvest_date, '—')} · Hạn dùng:{' '}
                        <strong className="text-[#14532D]">{formatDateVN(lot.expires_on, '—')}</strong>
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="block font-['Lora',Georgia,serif] text-base font-bold tabular-nums text-[#15803D]">
                        {lot.remaining_kg} / {lot.quantity_kg} {product?.unit || 'kg'}
                      </span>
                      <span className="text-[11px] text-[#475569]">Còn lại / Ban đầu</span>
                    </div>
                  </div>

                  {(lot.review_reason || lot.trace_path) && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCFCE7] pt-2 text-xs">
                      <span className="text-[#475569]">
                        {lot.review_reason ? `Ghi chú duyệt: ${lot.review_reason}` : 'Đã cấp mã truy xuất QR'}
                      </span>
                      {lot.trace_path && (
                        <Link
                          to={lot.trace_path}
                          target="_blank"
                          rel="noreferrer"
                          className="cursor-pointer inline-flex items-center gap-1 font-semibold text-[#15803D] hover:underline"
                        >
                          <span>Xem truy xuất</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

export function InventoryMovementsView({
  productId = null,
  isAdmin = false,
  refreshKey = 0,
  perPage = 20,
}) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [movementType, setMovementType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [manualTick, setManualTick] = useState(0);

  const runFetchMovements = useCallback(() => {
    return inventoryAPI.getMovements({
      ...(productId ? { product_id: productId } : {}),
      movement_type: movementType,
      status: statusFilter,
      page,
      per_page: perPage,
    });
  }, [productId, movementType, statusFilter, page, perPage]);

  useEffect(() => {
    let active = true;
    runFetchMovements()
      .then(({ data }) => {
        if (!active) return;
        setItems(data?.items || []);
        setTotal(Number(data?.total || 0));
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setItems([]);
        setTotal(0);
        setError(extractApiError(err, 'Không thể tải sổ biến động kho'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [runFetchMovements, refreshKey, manualTick]);

  const loadMovements = () => {
    setLoading(true);
    setError('');
    setManualTick((t) => t + 1);
  };

  const handleTypeChange = (val) => {
    setMovementType(val);
    setPage(1);
  };

  const handleStatusChange = (val) => {
    setStatusFilter(val);
    setPage(1);
  };

  return (
    <div className="space-y-3">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
            <span>Loại:</span>
            <select
              value={movementType}
              onChange={(e) => handleTypeChange(e.target.value)}
              className="cursor-pointer h-9 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-xs font-medium text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            >
              <option value="all">Tất cả biến động</option>
              <option value="manual_in">Nhập vườn (AI)</option>
              <option value="manual_out">Xuất hao hụt</option>
              <option value="manual_adjust">Kiểm kê / Hạn dùng</option>
              <option value="order_deduct">Đặt hàng</option>
              <option value="order_restore">Hoàn hủy đơn</option>
              <option value="batch_publish">Mở bán lô QR</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
            <span>Trạng thái:</span>
            <select
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="cursor-pointer h-9 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-xs font-medium text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="applied">Đã áp dụng</option>
              <option value="pending_review">Chờ Admin duyệt</option>
              <option value="rejected">Từ chối</option>
            </select>
          </label>
        </div>

        <button
          type="button"
          onClick={loadMovements}
          disabled={loading}
          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-white px-3 py-1.5 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#15803D] ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Làm mới sổ
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div role="status" className="space-y-2 py-2">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-14 rounded-xl bg-[#F0FDF4] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4]/40 p-8 text-center space-y-1.5">
          <BookOpen className="mx-auto h-6 w-6 text-[#15803D]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#14532D]">Chưa có biến động kho nào</p>
          <p className="text-xs text-[#475569]">
            Các lần nhập kho AI, xuất hao hụt, đơn hàng hoặc mở bán lô sẽ được ghi nhận tự động tại đây.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#BBF7D0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCFCE7] bg-[#F0FDF4] text-[#475569]">
                  <th className="px-3.5 py-2.5 font-semibold">Thời gian</th>
                  {!productId && <th className="px-3.5 py-2.5 font-semibold">Nông sản</th>}
                  <th className="px-3.5 py-2.5 font-semibold">Loại biến động</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Biến động</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Tồn kho</th>
                  <th className="px-3.5 py-2.5 font-semibold">Trạng thái</th>
                  <th className="px-3.5 py-2.5 font-semibold">Ghi chú &amp; AI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCFCE7]">
                {items.map((row) => {
                  const typeMeta = MOVEMENT_TYPE_META[row.movement_type] || {
                    label: row.movement_type || 'Khác',
                    badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
                  };
                  const statusMeta = MOVEMENT_STATUS_META[row.status] || {
                    label: row.status || '—',
                    badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
                  };
                  const delta = Number(row.delta || 0);
                  const deltaText = delta > 0 ? `+${delta}` : `${delta}`;
                  const deltaColor =
                    delta > 0 ? 'text-[#15803D]' : delta < 0 ? 'text-[#DC2626]' : 'text-[#475569]';

                  return (
                    <tr key={row.id} className="align-top transition-colors hover:bg-[#F0FDF4]/40">
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[#475569]">
                        <span className="block font-medium text-[#14532D]">
                          {formatDateTimeVN(row.created_at)}
                        </span>
                        <span className="text-[11px] text-[#475569]">
                          Bởi: {row.actor_name || 'Hệ thống'}
                        </span>
                      </td>

                      {!productId && (
                        <td className="px-3.5 py-2.5">
                          <strong className="block font-semibold text-[#14532D]">
                            {row.product_name || row.product_id}
                          </strong>
                          {isAdmin && row.farm_name && (
                            <span className="text-[11px] text-[#475569]">{row.farm_name}</span>
                          )}
                        </td>
                      )}

                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.label}
                        </span>
                      </td>

                      <td className={`px-3.5 py-2.5 text-right whitespace-nowrap font-bold tabular-nums ${deltaColor}`}>
                        {deltaText} {row.unit || 'kg'}
                      </td>

                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap tabular-nums text-[#14532D]">
                        {row.stock_before} &rarr; <strong>{row.stock_after}</strong>
                      </td>

                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>

                      <td className="px-3.5 py-2.5 max-w-[260px] space-y-1">
                        {row.note && (
                          <p className="text-[#14532D] break-words">{row.note}</p>
                        )}
                        {row.new_expiry_date && (
                          <p className="text-[11px] text-[#475569]">
                            Hạn dùng mới: {formatDateVN(row.new_expiry_date)}
                          </p>
                        )}
                        {row.review_note && (
                          <p className="rounded-md bg-amber-50 px-2 py-1 text-[11px] text-[#92400E] border border-amber-200">
                            Phản hồi duyệt: {row.review_note}
                          </p>
                        )}
                        {row.ai_prediction_id && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {row.ai_quality && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-1.5 py-0.5 text-[10px] font-semibold text-[#15803D]">
                                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                                {row.ai_quality}
                              </span>
                            )}
                            {isAdmin ? (
                              <Link
                                to={`/admin/ai-logs?prediction_id=${encodeURIComponent(row.ai_prediction_id)}`}
                                className="cursor-pointer inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#15803D] hover:underline"
                              >
                                #{row.ai_prediction_id}
                                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                              </Link>
                            ) : (
                              <span className="font-mono text-[10px] text-[#475569]">
                                Mã AI: #{row.ai_prediction_id}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar page={page} perPage={perPage} total={total} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}

export function InventoryMovementsModal({ open, onClose, product = null, isAdmin = false }) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      drawer
      title={product ? `Sổ kho — ${product.product_name}` : 'Sổ biến động kho toàn gian hàng'}
      subtitle={
        product
          ? `Tồn hiện tại: ${product.current_stock ?? 0} ${product.unit || 'kg'} · Ngưỡng cảnh báo: ${product.min_stock_threshold ?? 10} ${product.unit || 'kg'}`
          : 'Theo dõi đầy đủ lịch sử nhập kho AI, xuất hao hụt, đơn hàng và mở bán lô QR.'
      }
    >
      <InventoryMovementsView productId={product?.product_id || null} isAdmin={isAdmin} />
    </ModalShell>
  );
}
