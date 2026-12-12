import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Boxes,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { inventoryAPI, productsAPI } from '../../services/api';
import {
  AiImagePreview,
  InventoryMovementsModal,
  InventoryMovementsView,
  PaginationBar,
  ProductLotsModal,
  ProductThumbnail,
} from '../../components/inventory/InventoryShared';
import {
  MOVEMENT_STATUS_META,
  PRODUCT_STATUS_META,
  extractApiError,
  formatDateTimeVN,
  formatDateVN,
  getExpiryBadgeInfo,
  getStockBadgeInfo,
} from '../../utils/inventory';

const PER_PAGE = 20;

export default function AdminInventory() {
  const [activeMainTab, setActiveMainTab] = useState('monitor'); // 'monitor' | 'restock' | 'movements'

  // Monitor state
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
  const [categories, setCategories] = useState([]);
  const [healthFilter, setHealthFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loadingMonitor, setLoadingMonitor] = useState(true);
  const [monitorError, setMonitorError] = useState('');

  // Restock requests state
  const [restockStatusFilter, setRestockStatusFilter] = useState('pending_review');
  const [restockRequests, setRestockRequests] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loadingRestock, setLoadingRestock] = useState(true);
  const [restockError, setRestockError] = useState('');
  const [reviewNotes, setReviewNotes] = useState({});
  const [rowErrors, setRowErrors] = useState({});
  const [busyMovementId, setBusyMovementId] = useState('');

  // Shared modals & ledger sync
  const [lotsProduct, setLotsProduct] = useState(null);
  const [movementsModal, setMovementsModal] = useState({ open: false, product: null });
  const [movementsRefreshKey, setMovementsRefreshKey] = useState(0);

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

  const [monitorTick, setMonitorTick] = useState(0);
  const [restockTick, setRestockTick] = useState(0);

  useEffect(() => {
    let active = true;
    inventoryAPI
      .getAll({
        health: healthFilter,
        category: categoryFilter !== 'All' ? categoryFilter : undefined,
        search: debouncedSearch || undefined,
        page,
        per_page: PER_PAGE,
      })
      .then(({ data }) => {
        if (!active) return;
        setItems(data?.items || []);
        setTotal(Number(data?.total || 0));
        if (data?.summary) setSummary(data.summary);
        setMonitorError('');
      })
      .catch((err) => {
        if (!active) return;
        const msg = extractApiError(err, 'Không thể tải dữ liệu tồn kho toàn sàn');
        setItems([]);
        setTotal(0);
        setMonitorError(msg);
        toast.error(msg);
      })
      .finally(() => {
        if (active) setLoadingMonitor(false);
      });
    return () => {
      active = false;
    };
  }, [healthFilter, categoryFilter, debouncedSearch, page, monitorTick]);

  useEffect(() => {
    let active = true;
    Promise.all([
      inventoryAPI.getRestockRequests(restockStatusFilter),
      restockStatusFilter === 'pending_review'
        ? Promise.resolve(null)
        : inventoryAPI.getRestockRequests('pending_review'),
    ])
      .then(([listRes, pendingRes]) => {
        if (!active) return;
        const listItems = listRes.data?.items || [];
        setRestockRequests(listItems);
        setRestockError('');
        if (restockStatusFilter === 'pending_review') {
          setPendingCount(listItems.length);
        } else if (pendingRes) {
          setPendingCount((pendingRes.data?.items || []).length);
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg = extractApiError(err, 'Không thể tải danh sách yêu cầu nhập kho');
        setRestockRequests([]);
        setRestockError(msg);
      })
      .finally(() => {
        if (active) setLoadingRestock(false);
      });
    return () => {
      active = false;
    };
  }, [restockStatusFilter, restockTick]);

  const fetchInventory = useCallback(() => {
    setLoadingMonitor(true);
    setMonitorError('');
    setMonitorTick((t) => t + 1);
  }, []);

  const fetchRestockRequests = useCallback(() => {
    setLoadingRestock(true);
    setRestockError('');
    setRestockTick((t) => t + 1);
  }, []);

  const refreshAll = useCallback(() => {
    fetchInventory();
    fetchRestockRequests();
    setMovementsRefreshKey((k) => k + 1);
  }, [fetchInventory, fetchRestockRequests]);

  const handleReviewDecision = async (reqItem, decision) => {
    const mid = reqItem.id;
    const noteText = (reviewNotes[mid] || '').trim();

    setRowErrors((prev) => ({ ...prev, [mid]: '' }));
    if (decision === 'reject' && !noteText) {
      setRowErrors((prev) => ({
        ...prev,
        [mid]: 'Vui lòng nhập lý do từ chối vào ô ghi chú duyệt trước khi từ chối yêu cầu.',
      }));
      return;
    }

    setBusyMovementId(mid);
    try {
      const { data } = await inventoryAPI.reviewRestockRequest(mid, {
        decision,
        review_note: noteText,
      });
      toast.success(
        data?.message ||
          (decision === 'approve' ? 'Đã duyệt nhập kho và cộng tồn kho' : 'Đã từ chối yêu cầu nhập kho')
      );
      setReviewNotes((prev) => {
        const next = { ...prev };
        delete next[mid];
        return next;
      });
      fetchRestockRequests();
      fetchInventory();
      setMovementsRefreshKey((k) => k + 1);
    } catch (err) {
      const msg = extractApiError(err, 'Không thể xử lý yêu cầu duyệt nhập kho');
      setRowErrors((prev) => ({ ...prev, [mid]: msg }));
      toast.error(msg);
    } finally {
      setBusyMovementId('');
    }
  };

  const categoryOptions = useMemo(() => {
    const set = new Set(categories.filter(Boolean));
    items.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [categories, items]);

  const lowAndOutCount = summary.low_count + summary.out_count;
  const expiringAndExpiredCount = summary.expiring_count + summary.expired_count;
  const effectivePendingCount = Math.max(pendingCount, summary.pending_restock_count || 0);

  const monitorFilterTabs = [
    { id: 'all', label: 'Tất cả', count: summary.total_products },
    { id: 'out', label: 'Hết hàng', count: summary.out_count },
    { id: 'low', label: 'Sắp hết', count: summary.low_count },
    { id: 'expiring', label: 'Cận hạn (<= 7 ngày)', count: summary.expiring_count },
    { id: 'expired', label: 'Đã quá hạn', count: summary.expired_count },
    { id: 'batch', label: 'Theo lô QR', count: summary.batch_count },
  ];

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-5 pb-12 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[#BBF7D0] pb-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Cổng Quản trị viên / Giám sát &amp; Hậu kiểm tồn kho
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Tồn kho nông sản toàn hệ thống
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Giám sát tồn kho theo ngưỡng riêng, phân tách quá hạn với cận hạn 7 ngày, hậu kiểm ảnh nhập kho AI và đối chiếu sổ kho.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshAll}
          disabled={loadingMonitor || loadingRestock}
          className="cursor-pointer inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-semibold text-[#14532D] shadow-xs transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[#15803D] ${
              loadingMonitor || loadingRestock ? 'animate-spin motion-reduce:animate-none' : ''
            }`}
            aria-hidden="true"
          />
          <span>Làm mới toàn bộ</span>
        </button>
      </header>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Mặt hàng đang theo dõi</span>
            <Boxes className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-1.5 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {summary.total_products}
          </strong>
          <span className="text-[11px] text-[#475569] tabular-nums">
            Tổng tồn: {Number(summary.total_volume || 0).toLocaleString('vi-VN')} · Theo lô QR:{' '}
            {summary.batch_count}
          </span>
        </div>

        <div
          className={`rounded-2xl border bg-white p-4 shadow-xs ${
            lowAndOutCount > 0 ? 'border-amber-300' : 'border-[#BBF7D0]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Chạm ngưỡng / Hết hàng</span>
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
            Đã quá hạn: {summary.expired_count} · Cận hạn (&lt;= 7 ngày): {summary.expiring_count}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActiveMainTab('restock')}
          className={`cursor-pointer text-left rounded-2xl border bg-white p-4 shadow-xs transition-colors hover:bg-[#F0FDF4]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
            effectivePendingCount > 0 ? 'border-amber-300' : 'border-[#BBF7D0]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Duyệt nhập kho AI</span>
            <ShieldCheck
              className={`h-4 w-4 ${
                effectivePendingCount > 0 ? 'text-[#A16207]' : 'text-[#15803D]'
              }`}
              aria-hidden="true"
            />
          </div>
          <strong
            className={`mt-1.5 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums ${
              effectivePendingCount > 0 ? 'text-[#A16207]' : 'text-[#14532D]'
            }`}
          >
            {effectivePendingCount}
          </strong>
          <span className="text-[11px] font-medium text-[#15803D]">
            {effectivePendingCount > 0
              ? 'Bấm để mở hàng đợi hậu kiểm'
              : 'Không có yêu cầu tồn đọng'}
          </span>
        </button>
      </div>

      {/* Main Mode Tabs */}
      <div
        role="tablist"
        aria-label="Chế độ quản trị tồn kho"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#BBF7D0] bg-white p-2 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeMainTab === 'monitor'}
          onClick={() => setActiveMainTab('monitor')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
            activeMainTab === 'monitor'
              ? 'bg-[#15803D] text-white'
              : 'text-[#14532D] hover:bg-[#F0FDF4]'
          }`}
        >
          <Boxes className="h-4 w-4" aria-hidden="true" />
          <span>Giám sát tồn kho toàn sàn</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
              activeMainTab === 'monitor' ? 'bg-white/20 text-white' : 'bg-[#F0FDF4] text-[#14532D]'
            }`}
          >
            {summary.total_products}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeMainTab === 'restock'}
          onClick={() => setActiveMainTab('restock')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
            activeMainTab === 'restock'
              ? 'bg-[#A16207] text-white'
              : 'text-[#14532D] hover:bg-amber-50'
          }`}
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Duyệt nhập kho chờ hậu kiểm</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
              activeMainTab === 'restock'
                ? 'bg-white/20 text-white'
                : effectivePendingCount > 0
                  ? 'bg-amber-100 text-[#92400E]'
                  : 'bg-[#F0FDF4] text-[#14532D]'
            }`}
          >
            {effectivePendingCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeMainTab === 'movements'}
          onClick={() => setActiveMainTab('movements')}
          className={`cursor-pointer inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
            activeMainTab === 'movements'
              ? 'bg-[#15803D] text-white'
              : 'text-[#14532D] hover:bg-[#F0FDF4]'
          }`}
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Sổ biến động kho toàn sàn</span>
        </button>
      </div>

      {/* TAB 1: Global Inventory Monitor */}
      {activeMainTab === 'monitor' && (
        <div className="space-y-4">
          {monitorError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#DC2626]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{monitorError}</span>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-xs">
            <div className="space-y-3 border-b border-[#DCFCE7] p-4">
              <div
                role="tablist"
                aria-label="Lọc tình trạng tồn kho toàn sàn"
                className="flex flex-wrap gap-1.5"
              >
                {monitorFilterTabs.map((tab) => {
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
                  <span className="sr-only">Tìm theo tên nông sản, nhà vườn hoặc mã lô</span>
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    placeholder="Tìm tên nông sản, nhà vườn, mã lô…"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#BBF7D0] bg-white pl-9 pr-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                  />
                </label>
              </div>
            </div>

            {loadingMonitor ? (
              <div role="status" className="space-y-3 p-6">
                {[1, 2, 3, 4].map((k) => (
                  <div key={k} className="h-14 rounded-xl bg-[#F0FDF4] animate-pulse" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#475569]">
                Không có mặt hàng nào khớp bộ lọc tồn kho hiện tại.
              </div>
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full min-w-[1020px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]">
                        <th className="px-4 py-3 font-semibold">Nông sản</th>
                        <th className="px-4 py-3 font-semibold">Nhà vườn</th>
                        <th className="px-4 py-3 font-semibold">Tồn kho &amp; Ngưỡng</th>
                        <th className="px-4 py-3 font-semibold">Hạn sử dụng</th>
                        <th className="px-4 py-3 font-semibold">Lô QR</th>
                        <th className="px-4 py-3 font-semibold">Niêm yết</th>
                        <th className="px-4 py-3 text-right font-semibold">Tra cứu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCFCE7]">
                      {items.map((item) => {
                        const stockBadge = getStockBadgeInfo(item);
                        const expiryBadge = getExpiryBadgeInfo(item);
                        const productStatus = PRODUCT_STATUS_META[item.status] || {
                          label: item.status || '—',
                          badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
                        };
                        const unit = item.unit || 'kg';

                        return (
                          <tr
                            key={item.product_id}
                            className="align-middle transition-colors hover:bg-[#F0FDF4]/50"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <ProductThumbnail
                                  imageUrl={item.image_url}
                                  name={item.product_name}
                                />
                                <div className="min-w-0">
                                  <strong className="block truncate text-sm font-semibold text-[#14532D]">
                                    {item.product_name}
                                  </strong>
                                  <span className="text-[11px] text-[#475569]">
                                    {item.category || 'Nông sản'} · Đơn vị: {unit}
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3">
                              <span className="inline-flex items-center gap-1.5 font-medium text-[#14532D]">
                                <Store className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                                {item.farm_name || 'Nông trại'}
                              </span>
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
                                  Ngưỡng: {item.min_stock_threshold} {unit}
                                  {item.pending_restock_count > 0 && (
                                    <span className="ml-2 font-semibold text-[#A16207]">
                                      · {item.pending_restock_count} chờ duyệt
                                    </span>
                                  )}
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
                              {item.batch_managed || item.lot_count > 0 ? (
                                <div className="space-y-0.5 text-[11px]">
                                  <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 font-semibold text-[#15803D]">
                                    <QrCode className="h-3 w-3" aria-hidden="true" />
                                    {item.lot_count} lô QR
                                  </span>
                                  {item.nearest_lot_code && (
                                    <span className="block font-mono text-[#475569]">
                                      {item.nearest_lot_code}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-[#475569]">Không theo lô</span>
                              )}
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${productStatus.badgeClass}`}
                              >
                                {productStatus.label}
                              </span>
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {(item.batch_managed || item.lot_count > 0) && (
                                  <button
                                    type="button"
                                    onClick={() => setLotsProduct(item)}
                                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                                  >
                                    <QrCode className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                                    Lô QR
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setMovementsModal({ open: true, product: item })}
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
                    const stockBadge = getStockBadgeInfo(item);
                    const expiryBadge = getExpiryBadgeInfo(item);
                    const productStatus = PRODUCT_STATUS_META[item.status] || {
                      label: item.status || '—',
                      badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
                    };
                    const unit = item.unit || 'kg';

                    return (
                      <div key={item.product_id} className="space-y-3 p-4">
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
                              {item.farm_name || 'Nông trại'} · {item.category || 'Nông sản'} ({unit})
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/60 p-2.5 text-xs">
                          <div>
                            <span className="block text-[11px] text-[#475569]">Tồn &amp; Ngưỡng</span>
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
                            <strong className="block font-semibold text-[#14532D]">
                              {expiryBadge.dateText}
                            </strong>
                            <span
                              className={`mt-1 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${expiryBadge.badgeClass}`}
                            >
                              {expiryBadge.label}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${stockBadge.badgeClass}`}
                            >
                              {stockBadge.label}
                            </span>
                            {(item.batch_managed || item.lot_count > 0) && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 font-semibold text-[#15803D]">
                                {item.lot_count} lô QR
                              </span>
                            )}
                          </div>
                          <div className="flex gap-1.5">
                            {(item.batch_managed || item.lot_count > 0) && (
                              <button
                                type="button"
                                onClick={() => setLotsProduct(item)}
                                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14532D]"
                              >
                                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                Lô QR
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setMovementsModal({ open: true, product: item })}
                              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1.5 text-xs font-semibold text-[#15803D]"
                            >
                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              Sổ kho
                            </button>
                          </div>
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
        </div>
      )}

      {/* TAB 2: Restock Requests Queue */}
      {activeMainTab === 'restock' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'pending_review', label: `Đang chờ duyệt (${effectivePendingCount})` },
                { id: 'all', label: 'Tất cả yêu cầu nhập AI' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRestockStatusFilter(opt.id)}
                  className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                    restockStatusFilter === opt.id
                      ? 'bg-[#A16207] text-white'
                      : 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={fetchRestockRequests}
              disabled={loadingRestock}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#15803D] ${loadingRestock ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Tải lại hàng đợi
            </button>
          </div>

          {restockError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#DC2626]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{restockError}</span>
            </div>
          )}

          {loadingRestock ? (
            <div role="status" className="space-y-3">
              {[1, 2].map((k) => (
                <div key={k} className="h-48 rounded-2xl bg-white border border-[#BBF7D0] animate-pulse" />
              ))}
            </div>
          ) : restockRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#BBF7D0] bg-white p-10 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#15803D]" aria-hidden="true" />
              <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                Không có yêu cầu nhập kho nào cần hậu kiểm
              </h2>
              <p className="text-xs text-[#475569]">
                Khi nhà vườn nhập thêm hàng có hạng AI thấp hơn hạng đang bán hoặc độ tin cậy thấp, yêu cầu sẽ xuất hiện tại đây.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {restockRequests.map((reqItem) => {
                const ai = reqItem.ai_prediction;
                const predictionId = ai?.id || reqItem.ai_prediction_id;
                const confidencePct =
                  ai?.confidence != null ? Math.round(Number(ai.confidence) * 100) : null;
                const isPending = reqItem.status === 'pending_review';
                const statusMeta = MOVEMENT_STATUS_META[reqItem.status] || {
                  label: reqItem.status,
                  badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
                };
                const isBusy = busyMovementId === reqItem.id;
                const unit = reqItem.unit || 'kg';

                return (
                  <article
                    key={reqItem.id}
                    className="overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCFCE7] bg-[#F0FDF4]/80 px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                          {reqItem.product_name || reqItem.product_id}
                        </strong>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        {reqItem.current_ai_quality && (
                          <span className="inline-flex items-center rounded-full border border-[#BBF7D0] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                            Đang bán: {reqItem.current_ai_quality}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#475569]">
                        Gửi lúc: {formatDateTimeVN(reqItem.created_at)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
                      {/* Left: Photo */}
                      <div className="lg:col-span-4 space-y-2">
                        <AiImagePreview
                          predictionId={predictionId}
                          alt={`Ảnh đợt nhập ${reqItem.product_name || ''}`}
                        />
                        <div className="flex items-center justify-between text-[11px] text-[#475569]">
                          <span>Nhà vườn: <strong className="text-[#14532D]">{reqItem.farm_name || 'Nông trại'}</strong></span>
                          {predictionId && (
                            <span className="font-mono">#{predictionId}</span>
                          )}
                        </div>
                      </div>

                      {/* Middle: Request & AI Analysis */}
                      <div className="lg:col-span-5 space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/60 p-3">
                          <div>
                            <span className="block text-[11px] text-[#475569]">Số lượng xin nhập</span>
                            <strong className="font-['Lora',Georgia,serif] text-lg font-bold tabular-nums text-[#15803D]">
                              +{reqItem.delta} {unit}
                            </strong>
                            <span className="block text-[11px] text-[#475569]">
                              Tồn hiện tại: {reqItem.current_stock ?? 0} {unit}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] text-[#475569]">Hạn dùng mới dự kiến</span>
                            <strong className="block text-sm font-semibold text-[#14532D]">
                              {formatDateVN(reqItem.new_expiry_date, 'Giữ nguyên hạn cũ')}
                            </strong>
                          </div>
                        </div>

                        {reqItem.note && (
                          <div className="rounded-xl border border-[#DCFCE7] bg-white px-3 py-2">
                            <span className="block text-[11px] font-semibold text-[#475569]">
                              Ghi chú từ nhà vườn:
                            </span>
                            <p className="mt-0.5 text-[#14532D]">{reqItem.note}</p>
                          </div>
                        )}

                        {ai && (
                          <div className="space-y-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/40 p-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 font-bold text-[#14532D]">
                                <Sparkles className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                                AI chấm: {ai.predicted_label || 'Chưa rõ'}
                              </span>
                              {confidencePct != null && (
                                <span className="rounded-full border border-[#BBF7D0] bg-white px-2 py-0.5 font-semibold tabular-nums">
                                  Tin cậy: {confidencePct}%
                                </span>
                              )}
                              {ai.freshness_score != null && (
                                <span className="rounded-full border border-[#BBF7D0] bg-white px-2 py-0.5 font-semibold tabular-nums">
                                  Độ tươi: {ai.freshness_score}/100
                                </span>
                              )}
                            </div>
                            {ai.details && (
                              <p className="text-[#14532D] leading-relaxed">{ai.details}</p>
                            )}
                            <div className="grid grid-cols-1 gap-1 text-[11px] text-[#475569]">
                              {ai.color_assessment && (
                                <p><strong className="text-[#14532D]">Màu sắc:</strong> {ai.color_assessment}</p>
                              )}
                              {ai.shape_assessment && (
                                <p><strong className="text-[#14532D]">Hình dáng:</strong> {ai.shape_assessment}</p>
                              )}
                              {ai.surface_condition && (
                                <p><strong className="text-[#14532D]">Bề mặt:</strong> {ai.surface_condition}</p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Right: Review Controls */}
                      <div className="lg:col-span-3 flex flex-col justify-between gap-3 rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/30 p-3.5">
                        {isPending ? (
                          <>
                            <div className="space-y-2">
                              <label className="block space-y-1.5">
                                <span className="block text-xs font-semibold text-[#14532D]">
                                  Ghi chú hậu kiểm
                                </span>
                                <textarea
                                  rows={3}
                                  maxLength={500}
                                  disabled={isBusy}
                                  placeholder="Tùy chọn khi duyệt. Bắt buộc nhập lý do nếu từ chối…"
                                  value={reviewNotes[reqItem.id] || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setReviewNotes((prev) => ({ ...prev, [reqItem.id]: val }));
                                    if (rowErrors[reqItem.id]) {
                                      setRowErrors((prev) => ({ ...prev, [reqItem.id]: '' }));
                                    }
                                  }}
                                  className="w-full rounded-xl border border-[#BBF7D0] bg-white p-2.5 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                                />
                              </label>

                              {rowErrors[reqItem.id] && (
                                <p role="alert" className="text-[11px] font-semibold text-[#DC2626]">
                                  {rowErrors[reqItem.id]}
                                </p>
                              )}
                            </div>

                            <div className="space-y-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleReviewDecision(reqItem, 'approve')}
                                className="cursor-pointer flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#A16207] px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#854D0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-60"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                Duyệt nhập kho
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleReviewDecision(reqItem, 'reject')}
                                className="cursor-pointer flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:opacity-60"
                              >
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Từ chối
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="space-y-2 text-xs">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#14532D]">
                              <Clock className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                              Đã xử lý lúc: {formatDateTimeVN(reqItem.reviewed_at)}
                            </span>
                            {reqItem.review_note ? (
                              <p className="rounded-lg border border-[#BBF7D0] bg-white p-2.5 text-[#14532D]">
                                {reqItem.review_note}
                              </p>
                            ) : (
                              <p className="text-[#475569]">Không có ghi chú hậu kiểm.</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Global Inventory Ledger */}
      {activeMainTab === 'movements' && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <InventoryMovementsView isAdmin refreshKey={movementsRefreshKey} />
        </div>
      )}

      {/* Shared Modals */}
      <ProductLotsModal
        open={Boolean(lotsProduct)}
        product={lotsProduct}
        onClose={() => setLotsProduct(null)}
      />

      <InventoryMovementsModal
        open={movementsModal.open}
        product={movementsModal.product}
        isAdmin
        onClose={() => setMovementsModal({ open: false, product: null })}
      />
    </section>
  );
}
