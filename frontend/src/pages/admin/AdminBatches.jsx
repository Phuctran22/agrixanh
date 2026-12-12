import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  QrCode,
  Scale,
  Search,
  ShieldAlert,
  ShieldOff,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { BatchPhotos, PredictionDetails } from '../../components/BatchDetails';
import { BATCH_STATUS, batchDate, batchError } from '../../utils/batches';
import { batchesAPI } from '../../services/api';

const STATUS_BADGE = {
  draft: 'bg-slate-100 text-slate-800 border-slate-300',
  captured: 'bg-sky-50 text-sky-800 border-sky-200',
  needs_review: 'bg-amber-50 text-[#92400E] border-amber-300',
  classified: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  published: 'bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]',
  sold_out: 'bg-stone-100 text-stone-700 border-stone-300',
  expired: 'bg-orange-50 text-orange-800 border-orange-200',
  revoked: 'bg-red-50 text-red-800 border-red-200',
  rejected: 'bg-red-50 text-red-800 border-red-200',
};

export default function AdminBatches() {
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [queueFilter, setQueueFilter] = useState('all');
  const [queueSearch, setQueueSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const selected = items.find((batch) => batch.id === selectedId);

  useEffect(() => {
    let active = true;
    batchesAPI
      .reviewQueue()
      .then((result) => {
        if (!active) return;
        setItems(result.data.items || []);
      })
      .catch((failure) => {
        if (active) setError(batchError(failure));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function apply(action, success) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data } = await action();
      setItems((list) =>
        list.map((batch) => (batch.id === selected.id ? { ...batch, ...data } : batch))
      );
      setMessage(success);
    } catch (failure) {
      setError(batchError(failure));
    } finally {
      setBusy(false);
    }
  }

  function review(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const approve = event.nativeEvent.submitter?.value !== 'reject';
    const label = data.get('label');
    if (approve && !label) {
      setError('Chọn hạng để duyệt lô.');
      return;
    }
    apply(
      () => batchesAPI.review(selected.id, { approve, label: approve ? label : undefined }),
      approve ? 'Đã duyệt lô. Nhà vườn có thể mở bán.' : 'Đã từ chối lô.'
    );
  }

  const allowedLabels = selected?.review_labels || [];
  const pendingReviewCount = items.filter((b) => b.status === 'needs_review').length;
  const scanAlertCount = items.filter((b) => Boolean(b.scan_alert)).length;
  const activeQrCount = items.filter(
    (b) => ['published', 'sold_out'].includes(b.status) && Boolean(b.trace_token)
  ).length;

  const visibleQueue = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return items.filter((batch) => {
      if (queueFilter === 'needs_review' && batch.status !== 'needs_review') return false;
      if (queueFilter === 'scan_alert' && !batch.scan_alert) return false;
      if (q) {
        const hay = `${batch.lot_code || ''} ${batch.product_name || ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [items, queueFilter, queueSearch]);

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 pb-12 text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Cổng Quản trị viên / Kiểm định lô hàng &amp; Tem truy xuất QR
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Bàn kiểm duyệt lô thu hoạch
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Đối chiếu mã thử thách 4 số trên 4 góc ảnh thực tế, xử lý cảnh báo quét tem QR bất thường và phê duyệt mở bán.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold tabular-nums text-[#15803D] shadow-xs">
            {pendingReviewCount} lô chờ duyệt
          </span>
          {scanAlertCount > 0 && (
            <span className="inline-flex items-center rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold tabular-nums text-[#92400E]">
              {scanAlertCount} cảnh báo quét QR
            </span>
          )}
        </div>
      </header>

      {/* Summary Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Hàng đợi cần thẩm định</span>
            <ClipboardCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {pendingReviewCount}
          </strong>
          <span className="text-[11px] text-[#475569]">
            Lô có độ tin cậy AI thấp hoặc cần đối chiếu thủ công
          </span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Tem QR đang lưu hành</span>
            <QrCode className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#15803D]">
            {activeQrCount}
          </strong>
          <span className="text-[11px] text-[#475569]">
            Trên tổng số {items.length} lô trong danh sách quản lý
          </span>
        </div>

        <div
          className={`rounded-2xl border bg-white p-4 shadow-xs ${
            scanAlertCount > 0 ? 'border-amber-300' : 'border-[#BBF7D0]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Cảnh báo quét bất thường</span>
            <ShieldAlert className="h-4 w-4 text-[#A16207]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#A16207]">
            {scanAlertCount}
          </strong>
          <span className="text-[11px] text-[#475569]">
            Giám sát chống sao chép tem QR truy xuất
          </span>
        </div>
      </div>

      {/* Feedback Alerts */}
      {loading && (
        <div
          className="rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]"
          role="status"
        >
          Đang tải danh sách lô hàng…
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-3 text-xs font-semibold text-[#14532D]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}
      {!loading && !items.length && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]">
          Chưa có lô nông sản nào cần quản lý.
        </div>
      )}

      {items.length > 0 && (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Left Panel: Batch Selector & Queue List (4 cols) */}
          <section className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-4">
            <div className="flex items-center gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                  Danh sách lô kiểm định ({items.length})
                </h2>
                <p className="text-xs text-[#475569]">
                  Chọn mã lô để mở bàn đối chiếu hình ảnh 4 góc
                </p>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="block text-xs font-semibold text-[#14532D]">Chọn nhanh lô hàng</span>
              <select
                value={selectedId}
                disabled={busy}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  setMessage('');
                  setError('');
                }}
                className="h-10 w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              >
                <option value="">Chọn mã lô</option>
                {items.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.lot_code} — {batch.product_name} ({BATCH_STATUS[batch.status]})
                  </option>
                ))}
              </select>
            </label>

            {/* Quick Queue Filter & Search */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-1">
                {[
                  { id: 'all', label: 'Tất cả' },
                  { id: 'needs_review', label: 'Chờ duyệt' },
                  { id: 'scan_alert', label: 'Cảnh báo QR' },
                ].map((f) => {
                  const active = queueFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setQueueFilter(f.id)}
                      className={`flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                        active
                          ? 'bg-[#15803D] text-white shadow-xs'
                          : 'text-[#475569] hover:text-[#14532D]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#475569]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Lọc nhanh mã lô hoặc tên sản phẩm"
                  placeholder="Lọc mã lô hoặc tên nông sản..."
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#BBF7D0] bg-white pl-8 pr-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                />
              </div>
            </div>

            <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {visibleQueue.map((batch) => {
                const isSelected = batch.id === selectedId;
                const badgeStyle = STATUS_BADGE[batch.status] || STATUS_BADGE.draft;
                return (
                  <button
                    key={batch.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSelectedId(batch.id);
                      setMessage('');
                      setError('');
                    }}
                    className={`flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-xl border p-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                      isSelected
                        ? 'border-[#15803D] bg-[#F0FDF4] ring-1 ring-[#15803D]'
                        : 'border-[#BBF7D0] bg-white hover:bg-[#F0FDF4]/50'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="font-mono text-xs font-bold text-[#14532D]">
                          {batch.lot_code}
                        </strong>
                        {batch.scan_alert && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            <span>Quét cao</span>
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs font-semibold text-[#14532D]">
                        {batch.product_name}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#475569]">
                        {batch.quantity_kg} kg
                        {batch.session?.challenge_code
                          ? ` — Mã phiên ${batch.session.challenge_code}`
                          : ''}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeStyle}`}
                    >
                      {BATCH_STATUS[batch.status] || batch.status}
                    </span>
                  </button>
                );
              })}
              {visibleQueue.length === 0 && (
                <p className="py-6 text-center text-xs text-[#475569]">
                  Không có lô nào khớp bộ lọc.
                </p>
              )}
            </div>
          </section>

          {/* Right Panel: Inspection Workbench (8 cols) */}
          <div className="lg:col-span-8">
            {selected ? (
              <section className="space-y-5 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCFCE7] pb-4">
                  <div>
                    <span className="block text-xs font-semibold text-[#15803D]">
                      Hồ sơ kiểm định lô nông sản
                    </span>
                    <h2 className="mt-0.5 font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D]">
                      {selected.product_name} ({BATCH_STATUS[selected.status]})
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs text-[#475569]">
                      <span>
                        Mã lô{' '}
                        <strong className="font-mono font-bold text-[#14532D]">
                          {selected.lot_code}
                        </strong>
                      </span>
                      <span className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 font-semibold tabular-nums text-[#14532D]">
                        {selected.quantity_kg} kg
                      </span>
                      {selected.harvest_date && (
                        <span>Thu hoạch {batchDate(selected.harvest_date)}</span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      STATUS_BADGE[selected.status] || STATUS_BADGE.draft
                    }`}
                  >
                    {BATCH_STATUS[selected.status] || selected.status}
                  </span>
                </div>

                {/* Challenge Code & Scan Stats Bar */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3.5">
                    <div>
                      <span className="block text-[11px] font-semibold text-[#475569]">
                        Mã thử thách phiên chụp
                      </span>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Đối chiếu trực tiếp trên ảnh góc Tổng thể
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#14532D] px-3.5 py-2 font-mono text-xl font-black tracking-widest text-white">
                      {selected.session?.challenge_code || '—'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3.5">
                    <div>
                      <span className="block text-[11px] font-semibold text-[#475569]">
                        Giám sát quét tem QR
                      </span>
                      {selected.scan_count != null ? (
                        <p className="mt-0.5 text-xs font-semibold tabular-nums text-[#14532D]">
                          {selected.scan_count} lượt quét trên {selected.distinct_scan_clients} nhóm thiết bị
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs text-[#475569]">Chưa phát sinh lượt quét</p>
                      )}
                    </div>
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#BBF7D0] bg-white text-[#15803D]">
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                </div>

                {/* Alerts: Scan anomaly or Review Reason */}
                {selected.scan_alert && (
                  <div
                    role="status"
                    className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-[#92400E]"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#A16207]"
                      aria-hidden="true"
                    />
                    <div>
                      <strong className="block text-[#78350F]">
                        Cảnh báo tần suất quét tem QR
                      </strong>
                      <p className="mt-0.5 font-normal">
                        Số thiết bị quét đã chạm ngưỡng cảnh báo. Kiểm tra khả năng sao chép tem.
                      </p>
                    </div>
                  </div>
                )}

                {selected.review_reason && (
                  <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-[#92400E]">
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#A16207]"
                      aria-hidden="true"
                    />
                    <div>
                      <strong className="block text-[#78350F]">
                        Lý do yêu cầu kiểm duyệt thủ công
                      </strong>
                      <p className="mt-0.5 font-normal">{selected.review_reason}</p>
                    </div>
                  </div>
                )}

                {/* 4-Angle Photos & AI Prediction */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-xs font-bold text-[#14532D]">
                      Ảnh đối chiếu 4 góc chụp thực tế
                    </strong>
                    <span className="text-[11px] text-[#475569]">
                      Nhấn vào từng ảnh để phóng to kích thước gốc
                    </span>
                  </div>
                  <BatchPhotos photos={selected.photos} />
                </div>

                <PredictionDetails prediction={selected.prediction} />

                {/* Review Decision Form */}
                {selected.status === 'needs_review' && (
                  <form
                    key={selected.id}
                    onSubmit={review}
                    className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-4 sm:p-5"
                  >
                    <div className="flex items-start gap-2.5 text-xs text-[#14532D]">
                      <Scale className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                      <p className="leading-relaxed">
                        Đối chiếu mã phiên{' '}
                        <strong className="rounded border border-[#BBF7D0] bg-white px-1.5 py-0.5 font-mono">
                          {selected.session?.challenge_code || '—'}
                        </strong>{' '}
                        trên ảnh tổng thể. Kiểm tra ảnh cân và nhãn lô trước khi duyệt.
                      </p>
                    </div>

                    <label className="block max-w-lg space-y-1.5">
                      <span className="block text-xs font-semibold text-[#14532D]">
                        Hạng xác nhận
                      </span>
                      <select
                        name="label"
                        defaultValue={
                          allowedLabels.includes(selected.prediction?.quality_grade)
                            ? selected.prediction.quality_grade
                            : ''
                        }
                        className="h-10 w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                      >
                        <option value="">Chọn hạng</option>
                        {allowedLabels.map((label) => (
                          <option key={label}>{label}</option>
                        ))}
                      </select>
                    </label>

                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        type="submit"
                        value="approve"
                        disabled={busy}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Duyệt lô</span>
                      </button>
                      <button
                        type="submit"
                        value="reject"
                        disabled={busy}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 transition-colors duration-150 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Từ chối</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Revoke QR Button */}
                {['published', 'sold_out', 'expired'].includes(selected.status) &&
                  selected.trace_token && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/70 p-4">
                      <div className="text-xs text-red-900">
                        <strong className="block">Thu hồi hiệu lực tem truy xuất QR</strong>
                        <span>
                          Dùng khi phát hiện tem QR bị sao chép hoặc lô nông sản không còn đảm bảo chất lượng lưu hành.
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(`Thu hồi tem truy xuất của lô ${selected.lot_code}?`)
                          ) {
                            apply(
                              () => batchesAPI.revoke(selected.id),
                              'Đã thu hồi tem truy xuất.'
                            );
                          }
                        }}
                        className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 transition-colors duration-150 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <ShieldOff className="h-4 w-4" aria-hidden="true" />
                        <span>Thu hồi tem QR</span>
                      </button>
                    </div>
                  )}
              </section>
            ) : (
              <div className="space-y-2 rounded-2xl border border-[#BBF7D0] bg-white p-12 text-center text-xs text-[#475569] shadow-xs">
                <ClipboardCheck
                  className="mx-auto h-9 w-9 text-[#15803D] opacity-80"
                  aria-hidden="true"
                />
                <p className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                  Chọn một lô hàng từ danh sách bên trái
                </p>
                <p>
                  Hệ thống sẽ hiển thị 4 góc ảnh đối chứng, mã thử thách và kết quả phân tích AI để bạn kiểm duyệt.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
