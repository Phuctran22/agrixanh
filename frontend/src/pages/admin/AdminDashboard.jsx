import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Boxes,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import toast from 'react-hot-toast';
import { statsAPI } from '../../services/api';

const formatNumber = (value) => Number(value || 0).toLocaleString('vi-VN');
const formatCurrency = (value) => `${Number(value || 0).toLocaleString('vi-VN')} ₫`;

const PERIOD_OPTIONS = [
  { id: 'week', label: '7 ngày' },
  { id: 'month', label: '6 tháng' },
  { id: 'year', label: 'Theo năm' },
];

const EXPORT_PERIOD_OPTIONS = [
  { id: 'week', label: '7 ngày' },
  { id: 'month', label: '6 tháng' },
  { id: 'year', label: 'Theo năm' },
  { id: 'all', label: 'Toàn thời gian' },
];

const PENDING_ACTION_ITEMS = [
  {
    key: 'seller_applications',
    label: 'Hồ sơ nhà vườn chờ duyệt',
    to: '/admin/seller-applications',
    icon: UserCheck,
  },
  {
    key: 'reports',
    label: 'Báo cáo vi phạm chờ xử lý',
    to: '/admin/reports',
    icon: ShieldAlert,
  },
  {
    key: 'withdrawals',
    label: 'Yêu cầu rút tiền chờ chuyển',
    to: '/admin/finance',
    icon: Wallet,
  },
  {
    key: 'inventory_reviews',
    label: 'Phiếu nhập kho AI chờ hậu kiểm',
    to: '/admin/inventory',
    icon: Boxes,
  },
  {
    key: 'ai_disputes',
    label: 'Khiếu nại chấm điểm AI',
    to: '/admin/ai-logs',
    icon: Sparkles,
  },
];

const QUICK_MODULES = [
  {
    to: '/admin/batches',
    title: 'Kiểm định lô hàng',
    desc: 'Đối chiếu 4 góc ảnh & mã thử thách QR',
    icon: ClipboardCheck,
    tone: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
  },
  {
    to: '/admin/ai-logs',
    title: 'Vận hành AI Vision',
    desc: 'Ngưỡng tin cậy Gemini & chốt nhãn',
    icon: Sparkles,
    tone: 'text-[#A16207] bg-amber-50 border-amber-200',
  },
  {
    to: '/admin/orders',
    title: 'Đơn hàng & Thanh toán',
    desc: 'Xác nhận chuyển khoản & hoàn tiền',
    icon: ShoppingBag,
    tone: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
  },
  {
    to: '/admin/shipping',
    title: 'Điều phối Hub & Shipper',
    desc: 'Luân chuyển Hub nguồn — đích & COD',
    icon: Truck,
    tone: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
  },
  {
    to: '/admin/products',
    title: 'Kiểm duyệt sản phẩm',
    desc: 'Duyệt mở bán, ẩn hoặc từ chối nông sản',
    icon: Package,
    tone: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
  },
  {
    to: '/admin/users',
    title: 'Người dùng & RBAC',
    desc: 'Phân quyền Buyer, Seller, Admin, Shipper',
    icon: Users,
    tone: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
  },
  {
    to: '/admin/inventory',
    title: 'Giám sát tồn kho',
    desc: 'Theo dõi cảnh báo sắp hết hàng toàn sàn',
    icon: Boxes,
    tone: 'text-[#A16207] bg-amber-50 border-amber-200',
  },
  {
    to: '/admin/seller-applications',
    title: 'Duyệt hồ sơ nhà vườn',
    desc: 'Thẩm định vùng trồng & chứng nhận VietGAP',
    icon: Store,
    tone: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
  },
];

function getQualityTone(grade = '') {
  if (grade.includes('Loại 1')) {
    return { bar: 'bg-[#15803D]', pill: 'bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]' };
  }
  if (grade.includes('Loại 2')) {
    return { bar: 'bg-[#22C55E]', pill: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
  }
  if (grade.includes('Loại 3')) {
    return { bar: 'bg-[#A16207]', pill: 'bg-amber-50 text-[#92400E] border-amber-200' };
  }
  return { bar: 'bg-slate-400', pill: 'bg-slate-100 text-slate-700 border-slate-200' };
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [period, setPeriod] = useState('week');
  const [exportPeriod, setExportPeriod] = useState('month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [exporting, setExporting] = useState(false);
  const [chartOverride, setChartOverride] = useState(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: report } = await statsAPI.getDashboard();
      setData(report);
      setChartOverride(null);
      setPeriod('week');
    } catch (err) {
      setError(err.response?.data?.detail || 'Không thể tải số liệu tổng quan toàn sàn.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handlePeriodChange = async (nextPeriod) => {
    setPeriod(nextPeriod);
    setExportPeriod(nextPeriod);
    if (nextPeriod === 'week' && data?.revenue_chart) {
      setChartOverride(null);
      return;
    }
    setChartLoading(true);
    try {
      const res = await statsAPI.getRevenue(nextPeriod);
      setChartOverride(res.data?.data || null);
    } catch {
      // Fallback to keeping current chart data silently if endpoint fails
    } finally {
      setChartLoading(false);
    }
  };

  const handleExportRevenue = async (overridePeriod) => {
    const selectedPeriod = typeof overridePeriod === 'string' ? overridePeriod : exportPeriod;
    if (dateFrom && dateTo && dateFrom > dateTo) {
      toast.error('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }

    setExporting(true);
    try {
      const params = {
        period: selectedPeriod,
        ...(dateFrom ? { date_from: dateFrom } : {}),
        ...(dateTo ? { date_to: dateTo } : {}),
      };
      const res = await statsAPI.exportRevenue(params);
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      const fileSuffix = dateFrom || dateTo ? `${dateFrom || 'start'}_${dateTo || 'now'}` : selectedPeriod;
      link.href = url;
      link.setAttribute('download', `AgriXanh_BaoCaoDoanhThu_${fileSuffix}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã xuất file Excel báo cáo doanh thu thành công.');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể xuất báo cáo doanh thu. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  };

  const pendingActions = useMemo(() => {
    const counts = data?.pending_counts;
    if (!counts || typeof counts !== 'object') return [];
    return PENDING_ACTION_ITEMS.map((item) => ({
      ...item,
      count: Number(counts[item.key] || 0),
    })).filter((item) => item.count > 0);
  }, [data]);

  const sellerBreakdown = useMemo(() => {
    if (!Array.isArray(data?.seller_revenue_breakdown)) return [];
    return data.seller_revenue_breakdown;
  }, [data]);

  const activeChart = chartOverride || data?.revenue_chart;

  const chartSeries = useMemo(() => {
    if (!activeChart?.labels) return [];
    return activeChart.labels.map((label, idx) => ({
      label,
      revenue: Number(activeChart.revenue?.[idx] || 0),
      orders: Number(activeChart.orders?.[idx] || 0),
    }));
  }, [activeChart]);

  const qualityEntries = useMemo(() => {
    if (!data?.quality_distribution) return [];
    const entries = Object.entries(data.quality_distribution);
    const total = entries.reduce((sum, [, count]) => sum + Number(count || 0), 0) || 1;
    return entries
      .sort((a, b) => b[1] - a[1])
      .map(([grade, count]) => ({
        grade,
        count: Number(count || 0),
        pct: Math.round((Number(count || 0) / total) * 100),
      }));
  }, [data]);

  const regionEntries = useMemo(() => {
    if (!data?.products_by_region) return [];
    const entries = Object.entries(data.products_by_region);
    const maxCount = Math.max(...entries.map(([, c]) => Number(c || 0)), 1);
    return entries
      .sort((a, b) => b[1] - a[1])
      .map(([region, count]) => ({
        region,
        count: Number(count || 0),
        pct: Math.round((Number(count || 0) / maxCount) * 100),
      }));
  }, [data]);

  const kpiCards = data
    ? [
        {
          label: 'Doanh thu hoàn tất',
          value: formatCurrency(data.total_revenue),
          hint: `${formatNumber(data.completed_orders)} đơn đã giao & thu tiền`,
          icon: Wallet,
          accent: 'border-[#BBF7D0] bg-white',
          iconClass: 'bg-[#DCFCE7] text-[#15803D]',
        },
        {
          label: 'Tổng đơn hàng',
          value: formatNumber(data.total_orders),
          hint: `${formatNumber(data.cancelled_orders)} đơn đã hủy`,
          icon: ShoppingBag,
          accent: 'border-[#BBF7D0] bg-white',
          iconClass: 'bg-[#DCFCE7] text-[#15803D]',
        },
        {
          label: 'Sản phẩm đang bán',
          value: formatNumber(data.active_products),
          hint:
            data.low_stock_count > 0
              ? `${formatNumber(data.low_stock_count)} mặt hàng sắp hết`
              : 'Tồn kho ổn định',
          icon: Package,
          accent: data.low_stock_count > 0 ? 'border-amber-300 bg-white' : 'border-[#BBF7D0] bg-white',
          iconClass:
            data.low_stock_count > 0
              ? 'bg-amber-100 text-[#A16207]'
              : 'bg-[#DCFCE7] text-[#15803D]',
        },
        {
          label: 'Lượt chấm điểm AI',
          value: formatNumber(data.ai_predictions),
          hint: 'Phân hạng thị giác Gemini Vision',
          icon: Sparkles,
          accent: 'border-[#BBF7D0] bg-white',
          iconClass: 'bg-amber-50 text-[#A16207]',
        },
        {
          label: 'Tài khoản toàn sàn',
          value: formatNumber(data.total_users),
          hint: 'Khách hàng, nhà vườn & shipper',
          icon: Users,
          accent: 'border-[#BBF7D0] bg-white',
          iconClass: 'bg-[#DCFCE7] text-[#15803D]',
        },
        {
          label: 'Nhà vườn đã duyệt',
          value: formatNumber(data.total_sellers),
          hint: `${formatNumber(data.review_count)} đánh giá công khai`,
          icon: ShieldCheck,
          accent: 'border-[#BBF7D0] bg-white',
          iconClass: 'bg-[#DCFCE7] text-[#15803D]',
        },
      ]
    : [];

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 pb-12 text-[#14532D]">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Cổng Quản trị viên / Bàn chỉ huy toàn sàn
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Tổng quan vận hành AgriXanh
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Theo dõi dòng tiền, mật độ vùng trồng, chỉ số kiểm định AI và truy cập nhanh các phân hệ điều phối.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleExportRevenue()}
            disabled={exporting || loading}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#A16207] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors duration-150 hover:bg-[#854D0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{exporting ? 'Đang xuất báo cáo…' : 'Xuất Excel doanh thu'}</span>
          </button>
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] shadow-xs transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#15803D] ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới số liệu</span>
          </button>
          <Link
            to="/admin/orders"
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Xử lý đơn hàng</span>
          </Link>
        </div>
      </header>

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            className="cursor-pointer rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data && !error && (
        <div role="status" aria-label="Đang tải số liệu" className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 rounded-2xl border border-[#BBF7D0] bg-white p-4 animate-pulse motion-reduce:animate-none"
              >
                <div className="h-3 w-24 rounded bg-[#DCFCE7]" />
                <div className="mt-4 h-6 w-28 rounded bg-[#DCFCE7]" />
                <div className="mt-3 h-2.5 w-32 rounded bg-[#F0FDF4]" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="h-80 rounded-2xl border border-[#BBF7D0] bg-white p-5 lg:col-span-8 animate-pulse motion-reduce:animate-none" />
            <div className="h-80 rounded-2xl border border-[#BBF7D0] bg-white p-5 lg:col-span-4 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      )}

      {data && (
        <>
          {/* Pending Admin Actions Priority Strip */}
          {pendingActions.length > 0 && (
            <section
              aria-label="Việc cần Admin xử lý ngay"
              className="rounded-2xl border border-amber-300 bg-[#FEFCE8] p-4 sm:p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#A16207] text-white">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                      Việc cần Admin xử lý ngay
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Các đầu mục đang chờ kiểm duyệt, giải ngân hoặc phản hồi trên toàn sàn
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#A16207] px-3 py-1 text-xs font-bold tabular-nums text-white">
                  {formatNumber(pendingActions.reduce((acc, item) => acc + item.count, 0))} việc chờ
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {pendingActions.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.key}
                      to={item.to}
                      className="group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white px-3.5 py-3 transition-colors duration-150 hover:border-[#A16207] hover:bg-amber-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-50 text-[#A16207] border border-amber-200">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <strong className="block text-base font-bold tabular-nums text-[#A16207] leading-none">
                            {formatNumber(item.count)}
                          </strong>
                          <span className="mt-1 block text-xs font-semibold text-[#14532D] truncate">
                            {item.label}
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#A16207] transition-transform duration-150 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6 KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.label}
                  className={`rounded-2xl border p-4 shadow-xs transition-colors duration-150 ${card.accent}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[#475569]">{card.label}</span>
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${card.iconClass}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <strong className="mt-2.5 block font-['Lora',Georgia,serif] text-xl font-bold tabular-nums text-[#14532D]">
                    {card.value}
                  </strong>
                  <p className="mt-1 text-[11px] font-medium text-[#475569]">{card.hint}</p>
                </article>
              );
            })}
          </div>

          {/* 12-Col Analytics Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Revenue Chart (8 cols) */}
            <section className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCFCE7] pb-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                      Biểu đồ doanh thu hoàn tất
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Tổng hợp từ các đơn đã giao thành công và xác nhận thanh toán
                    </p>
                  </div>
                </div>

                <div
                  role="tablist"
                  aria-label="Chu kỳ biểu đồ doanh thu"
                  className="inline-flex rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-1"
                >
                  {PERIOD_OPTIONS.map((opt) => {
                    const active = period === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handlePeriodChange(opt.id)}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                          active
                            ? 'bg-[#15803D] text-white shadow-xs'
                            : 'text-[#475569] hover:text-[#14532D]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Revenue Export Toolbar */}
              <div className="mt-4 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/80 p-3.5">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <span className="block text-[11px] font-bold text-[#14532D]">
                      Phạm vi xuất báo cáo
                    </span>
                    <div
                      role="group"
                      aria-label="Chọn phạm vi xuất Excel"
                      className="inline-flex flex-wrap gap-1 rounded-lg border border-[#BBF7D0] bg-white p-0.5"
                    >
                      {EXPORT_PERIOD_OPTIONS.map((opt) => {
                        const active = exportPeriod === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setExportPeriod(opt.id);
                              if (opt.id !== 'all') {
                                handlePeriodChange(opt.id);
                              }
                            }}
                            className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                              active
                                ? 'bg-[#15803D] text-white'
                                : 'text-[#475569] hover:bg-[#F0FDF4] hover:text-[#14532D]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="space-y-1">
                    <span className="flex items-center gap-1 text-[11px] font-bold text-[#14532D]">
                      <Calendar className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                      Từ ngày
                    </span>
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="h-8 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-xs text-[#14532D] focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex items-center gap-1 text-[11px] font-bold text-[#14532D]">
                      <Calendar className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                      Đến ngày
                    </span>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="h-8 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-xs text-[#14532D] focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {(dateFrom || dateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFrom('');
                        setDateTo('');
                      }}
                      className="cursor-pointer h-8 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-[11px] font-semibold text-[#475569] hover:text-[#14532D] transition-colors"
                    >
                      Xóa ngày
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleExportRevenue()}
                    disabled={exporting}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#A16207] px-3 text-xs font-bold text-white shadow-2xs transition-colors duration-150 hover:bg-[#854D0E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {exporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Xuất Excel doanh thu</span>
                  </button>
                </div>
              </div>

              <div
                className={`mt-4 h-72 w-full transition-opacity duration-150 ${
                  chartLoading ? 'opacity-60' : 'opacity-100'
                }`}
                role="img"
                aria-label={chartSeries
                  .map((item) => `${item.label}: ${formatNumber(item.revenue)} đồng`)
                  .join(', ')}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DCFCE7" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#475569', fontSize: 12 }}
                      axisLine={{ stroke: '#BBF7D0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={formatNumber}
                      width={84}
                      tick={{ fill: '#475569', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F0FDF4' }}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #BBF7D0',
                        backgroundColor: '#FFFFFF',
                        color: '#14532D',
                        fontSize: '12px',
                      }}
                      formatter={(value, name) => [
                        name === 'revenue' ? formatCurrency(value) : `${formatNumber(value)} đơn`,
                        name === 'revenue' ? 'Doanh thu' : 'Số đơn',
                      ]}
                    />
                    <Bar dataKey="revenue" fill="#15803D" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* AI Quality Distribution (4 cols) */}
            <section className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-[#DCFCE7] pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-[#A16207]">
                      <BarChart3 className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                        Phân bố hạng chất lượng
                      </h2>
                      <p className="text-xs text-[#475569]">Trên sản phẩm đang lưu hành</p>
                    </div>
                  </div>
                </div>

                {qualityEntries.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#475569]">
                    Chưa có dữ liệu phân hạng AI.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3.5">
                    {qualityEntries.map((item) => {
                      const tone = getQualityTone(item.grade);
                      return (
                        <li key={item.grade} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold ${tone.pill}`}
                            >
                              {item.grade}
                            </span>
                            <span className="font-semibold tabular-nums text-[#14532D]">
                              {formatNumber(item.count)} ({item.pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F0FDF4]">
                            <div
                              className={`h-full rounded-full ${tone.bar}`}
                              style={{ width: `${item.pct}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="mt-5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#14532D]">Tổng lượt AI đã phân tích</span>
                  <strong className="font-bold tabular-nums text-[#15803D]">
                    {formatNumber(data.ai_predictions)}
                  </strong>
                </div>
                <Link
                  to="/admin/ai-logs"
                  className="mt-2 inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#15803D] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mở nhật ký &amp; cấu hình AI</span>
                </Link>
              </div>
            </section>
          </div>

          {/* Regions & Top Selling */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Products by Region (6 cols) */}
            <section className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-6">
              <div className="flex items-center justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                      Phân bổ nông sản theo vùng trồng
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Mật độ sản phẩm đã duyệt từ các hợp tác xã &amp; nhà vườn
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#15803D]">
                  {regionEntries.length} vùng
                </span>
              </div>

              {regionEntries.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#475569]">
                  Chưa có sản phẩm công khai theo vùng trồng.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {regionEntries.map((item) => (
                    <li key={item.region} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#14532D]">{item.region}</span>
                        <span className="font-semibold tabular-nums text-[#15803D]">
                          {formatNumber(item.count)} sản phẩm
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F0FDF4]">
                        <div
                          className="h-full rounded-full bg-[#22C55E]"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Top Selling Products (6 cols) */}
            <section className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-6">
              <div className="flex items-center justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-[#A16207]">
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                      Nông sản bán chạy
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Xếp hạng theo sản lượng đơn đã hoàn tất &amp; thanh toán
                    </p>
                  </div>
                </div>
                <Link
                  to="/admin/products"
                  className="cursor-pointer text-xs font-semibold text-[#15803D] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                >
                  Xem danh mục
                </Link>
              </div>

              {data.top_selling.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#475569]">
                  Chưa có giao dịch hoàn tất để thống kê.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DCFCE7] text-[#475569]">
                        <th className="py-2.5 pr-3 font-semibold">Nông sản</th>
                        <th className="py-2.5 px-3 font-semibold">Hạng AI</th>
                        <th className="py-2.5 px-3 text-right font-semibold">Đã bán</th>
                        <th className="py-2.5 pl-3 text-right font-semibold">Doanh thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCFCE7]">
                      {data.top_selling.map((item, idx) => (
                        <tr
                          key={`${item.name}-${idx}`}
                          className="transition-colors duration-150 hover:bg-[#F0FDF4]/60"
                        >
                          <td className="py-2.5 pr-3 font-semibold text-[#14532D]">{item.name}</td>
                          <td className="py-2.5 px-3">
                            <span className="inline-flex rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-semibold text-[#15803D]">
                              {item.grade || 'Đạt chuẩn'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-[#14532D]">
                            {formatNumber(item.sold)}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-semibold tabular-nums text-[#15803D]">
                            {formatCurrency(item.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Seller Revenue Breakdown Table */}
          <section className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                  <Store className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                    Đối soát doanh thu theo nhà vườn
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Xếp hạng doanh thu GMV, hoa hồng sàn và thực nhận của từng nhà vườn đối tác
                  </p>
                </div>
              </div>
              <Link
                to="/admin/finance"
                className="cursor-pointer inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              >
                <span>Mở quản lý đối soát</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {sellerBreakdown.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#475569]">
                Chưa có doanh thu hoàn tất theo nhà vườn để đối soát.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCFCE7] text-[#475569]">
                      <th className="py-2.5 pr-3 font-semibold">Tên nhà vườn</th>
                      <th className="py-2.5 px-3 font-semibold">Vùng trồng</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Đơn hoàn thành</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Doanh thu GMV</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Hoa hồng sàn</th>
                      <th className="py-2.5 pl-3 text-right font-semibold">Doanh thu ròng nhà vườn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCFCE7]">
                    {sellerBreakdown.map((row, idx) => {
                      const farmName = row.farm_name || row.seller_name || row.seller_id || 'Nhà vườn đối tác';
                      const region = row.region || row.farm_region || 'Chưa cập nhật';
                      const completedOrders = row.completed_orders ?? row.orders_count ?? row.orders ?? 0;
                      const gmv = Number(row.gmv ?? row.total_revenue ?? row.revenue ?? 0);
                      const platformFee = Number(row.platform_fee ?? row.commission ?? 0);
                      const netRevenue = Number(
                        row.net_revenue ?? row.seller_net ?? Math.max(0, gmv - platformFee)
                      );
                      return (
                        <tr
                          key={row.seller_id || `${farmName}-${idx}`}
                          className="transition-colors duration-150 hover:bg-[#F0FDF4]/60"
                        >
                          <td className="py-3 pr-3 font-semibold text-[#14532D]">{farmName}</td>
                          <td className="py-3 px-3 text-[#475569]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-[#15803D] shrink-0" aria-hidden="true" />
                              <span>{region}</span>
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#14532D]">
                            {formatNumber(completedOrders)}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#14532D]">
                            {formatCurrency(gmv)}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#A16207]">
                            {formatCurrency(platformFee)}
                          </td>
                          <td className="py-3 pl-3 text-right font-bold tabular-nums text-[#15803D]">
                            {formatCurrency(netRevenue)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Quick Links Grid */}
          <section className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#DCFCE7] pb-3.5">
              <div>
                <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                  Truy cập nhanh các phân hệ quản trị
                </h2>
                <p className="text-xs text-[#475569]">
                  Điều hướng trực tiếp tới bàn kiểm duyệt, điều phối vận hành và thiết lập sàn
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {QUICK_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Link
                    key={mod.to}
                    to={mod.to}
                    className="group flex cursor-pointer items-start gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/40 p-3.5 transition-colors duration-150 hover:border-[#15803D] hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                  >
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${mod.tone}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <strong className="block text-sm font-semibold text-[#14532D] group-hover:text-[#15803D]">
                        {mod.title}
                      </strong>
                      <span className="mt-0.5 block text-xs text-[#475569]">{mod.desc}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </>
      )}
    </section>
  );
}
