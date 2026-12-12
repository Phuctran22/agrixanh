import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Banknote,
  BarChart3,
  MessageSquareText,
  Package,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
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
import { statsAPI } from '../services/api';
import { getUser } from '../store/authStore';

const number = (value) => Number(value || 0).toLocaleString('vi-VN');
const money = (value) => `${number(value)} ₫`;

const ORDER_STATUS_LABELS = {
  pending: { label: 'Chờ xác nhận', color: '#A16207', bg: 'bg-amber-50 text-[#A16207] border-amber-200' },
  confirmed: { label: 'Chờ chuẩn bị', color: '#15803D', bg: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' },
  picking: { label: 'Chờ lấy hàng', color: '#15803D', bg: 'bg-emerald-50 text-[#15803D] border-[#BBF7D0]' },
  shipping: { label: 'Đang giao', color: '#14532D', bg: 'bg-emerald-100/70 text-[#14532D] border-[#86EFAC]' },
  delivered: { label: 'Hoàn thành', color: '#15803D', bg: 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]' },
  cancelled: { label: 'Đã hủy', color: '#DC2626', bg: 'bg-red-50 text-[#DC2626] border-red-200' },
  returned: { label: 'Trả hàng', color: '#475569', bg: 'bg-slate-100 text-[#475569] border-slate-200' },
};

const QUALITY_COLORS = ['#15803D', '#22C55E', '#A16207', '#14532D', '#475569'];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  return (
    <div className="rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 shadow-lg text-xs text-[#14532D]">
      <p className="font-['Lora',serif] font-semibold text-sm mb-1">Ngày {label}</p>
      <p className="flex items-center justify-between gap-4">
        <span className="text-[#475569]">Doanh thu hoàn tất:</span>
        <strong className="font-bold text-[#15803D] tabular-nums">{money(item?.revenue)}</strong>
      </p>
      <p className="flex items-center justify-between gap-4 mt-0.5">
        <span className="text-[#475569]">Tổng đơn phát sinh:</span>
        <strong className="font-bold text-[#A16207] tabular-nums">{number(item?.orders)} đơn</strong>
      </p>
    </div>
  );
}

export default function SalesDashboard({ seller = false }) {
  const userId = getUser()?.id;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const request = seller ? statsAPI.getSellerStats(userId) : statsAPI.getDashboard();
      const { data: report } = await request;
      setData(report);
    } catch {
      setError('Không tải được số liệu thống kê. Kiểm tra kết nối và thử lại.');
    } finally {
      setLoading(false);
    }
  }, [seller, userId]);

  useEffect(() => {
    let active = true;
    const request = seller ? statsAPI.getSellerStats(userId) : statsAPI.getDashboard();
    request
      .then(({ data: report }) => {
        if (active) {
          setData(report);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('Không tải được số liệu thống kê. Kiểm tra kết nối và thử lại.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [seller, userId]);

  const chart =
    data?.revenue_chart?.labels?.map((day, index) => ({
      day,
      revenue: data.revenue_chart.revenue?.[index] || 0,
      orders: data.revenue_chart.orders?.[index] || 0,
    })) || [];

  const total7DayRevenue = chart.reduce((sum, d) => sum + Number(d.revenue || 0), 0);
  const total7DayOrders = chart.reduce((sum, d) => sum + Number(d.orders || 0), 0);

  const kpis = data
    ? [
        {
          id: 'revenue',
          label: 'Doanh thu đơn hoàn tất',
          value: money(data.total_revenue),
          hint: `${number(data.completed_orders)} đơn đã giao thành công`,
          icon: Banknote,
          accent: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
        },
        {
          id: 'orders',
          label: 'Tổng đơn hàng',
          value: number(data.total_orders),
          hint: data.cancelled_orders
            ? `${number(data.cancelled_orders)} đơn đã hủy`
            : 'Chưa ghi nhận đơn hủy',
          icon: ShoppingBag,
          accent: 'text-[#A16207] bg-amber-50 border-amber-200',
        },
        {
          id: 'products',
          label: 'Nông sản đang bán',
          value: number(data.active_products),
          hint:
            data.low_stock_count > 0
              ? `${number(data.low_stock_count)} mặt hàng sắp hết (<= 10)`
              : 'Tồn kho các mặt hàng ổn định',
          icon: Package,
          accent:
            data.low_stock_count > 0
              ? 'text-[#A16207] bg-amber-50 border-amber-200'
              : 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
          warning: data.low_stock_count > 0,
        },
        {
          id: 'ai',
          label: 'Lượt phân loại AI Vision',
          value: number(data.ai_predictions),
          hint: 'Kiểm định độ tươi và phân hạng',
          icon: Sparkles,
          accent: 'text-[#15803D] bg-[#DCFCE7] border-[#86EFAC]',
        },
        ...(seller
          ? [
              {
                id: 'reviews',
                label: 'Đánh giá công khai',
                value: number(data.review_count),
                hint: 'Phản hồi từ người mua',
                icon: MessageSquareText,
                accent: 'text-[#14532D] bg-[#F0FDF4] border-[#BBF7D0]',
              },
            ]
          : [
              {
                id: 'users',
                label: 'Tài khoản hệ thống',
                value: number(data.total_users),
                hint: 'Khách hàng, nhà vườn, vận hành',
                icon: Users,
                accent: 'text-[#14532D] bg-[#F0FDF4] border-[#BBF7D0]',
              },
              {
                id: 'sellers',
                label: 'Nhà vườn đã duyệt',
                value: number(data.total_sellers),
                hint: 'Đối tác cung ứng nông sản sạch',
                icon: Store,
                accent: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]',
              },
            ]),
      ]
    : [];

  const qualityEntries = data ? Object.entries(data.quality_distribution || {}) : [];
  const totalQualityCount = qualityEntries.reduce((sum, [, count]) => sum + Number(count || 0), 0);

  const statusEntries = data ? Object.entries(data.order_status_distribution || {}) : [];

  return (
    <section className="max-w-[1400px] mx-auto w-full space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#BBF7D0]">
        <div>
          <h1 className="font-['Lora',serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            {seller ? 'Tổng quan gian hàng nhà vườn' : 'Tổng quan vận hành toàn sàn'}
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            {seller
              ? 'Theo dõi doanh thu, tình trạng đơn hàng, tồn kho và phân hạng chất lượng AI Vision.'
              : 'Chỉ số doanh thu, đơn hàng, mạng lưới nhà vườn và kiểm định AI toàn sàn AgriXanh.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadStats}
            disabled={loading}
            className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] transition-colors duration-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
          {seller && (
            <Link
              to="/seller/ai-evaluate"
              className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#15803D] bg-white text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] transition-colors duration-200"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Thẩm định AI mới
            </Link>
          )}
          <Link
            to={seller ? '/seller/orders' : '/admin/orders'}
            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors duration-200 shadow-xs"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            Xem đơn hàng
          </Link>
        </div>
      </header>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]"
        >
          <div className="flex items-center gap-2.5 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadStats}
            className="cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-[#DC2626] hover:bg-red-100 transition-colors"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data && (
        <div className="space-y-5" role="status" aria-label="Đang tải số liệu thống kê">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-28 rounded-xl border border-[#BBF7D0] bg-white p-4 animate-pulse"
              >
                <div className="h-3 w-24 bg-[#E8F0F1] rounded mb-3" />
                <div className="h-7 w-32 bg-[#DCFCE7] rounded mb-2" />
                <div className="h-2.5 w-28 bg-[#E8F0F1] rounded" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 h-80 rounded-xl border border-[#BBF7D0] bg-white animate-pulse" />
            <div className="lg:col-span-5 h-80 rounded-xl border border-[#BBF7D0] bg-white animate-pulse" />
          </div>
        </div>
      )}

      {/* Main Content */}
      {data && (
        <>
          {/* KPI Grid */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              seller ? 'lg:grid-cols-5' : 'lg:grid-cols-3 xl:grid-cols-6'
            } gap-3.5`}
          >
            {kpis.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.id}
                  className="rounded-xl border border-[#BBF7D0] bg-white p-4 flex flex-col justify-between transition-colors duration-200 hover:border-[#15803D]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[#475569] leading-snug">
                      {kpi.label}
                    </span>
                    <span
                      className={`w-8 h-8 rounded-lg border grid place-items-center shrink-0 ${kpi.accent}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-3">
                    <strong className="font-['Lora',serif] text-xl sm:text-2xl font-bold text-[#14532D] tabular-nums block truncate">
                      {kpi.value}
                    </strong>
                    <p
                      className={`text-xs mt-1 font-medium ${
                        kpi.warning ? 'text-[#A16207]' : 'text-[#475569]'
                      }`}
                    >
                      {kpi.hint}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 12-Column Analytics Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Revenue Chart (7 cols) */}
            <div className="lg:col-span-7 rounded-xl border border-[#BBF7D0] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#DCFCE7]">
                <div>
                  <h2 className="font-['Lora',serif] text-lg font-semibold text-[#14532D] flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                    Doanh thu 7 ngày gần đây
                  </h2>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Tính trên các đơn giao thành công và đã ghi nhận thanh toán
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <strong className="font-['Lora',serif] text-lg font-bold text-[#15803D] tabular-nums block">
                    {money(total7DayRevenue)}
                  </strong>
                  <span className="text-xs font-medium text-[#A16207] tabular-nums">
                    {number(total7DayOrders)} đơn phát sinh trong tuần
                  </span>
                </div>
              </div>

              <div
                className="h-72 mt-4"
                role="img"
                aria-label={chart.map((item) => `${item.day}: ${money(item.revenue)}`).join(', ')}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DCFCE7" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fill: '#475569', fontSize: 12 }}
                      axisLine={{ stroke: '#BBF7D0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}tr` : number(v))}
                      width={64}
                      tick={{ fill: '#475569', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: '#F0FDF4' }} />
                    <Bar
                      dataKey="revenue"
                      name="Doanh thu"
                      fill="#15803D"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={42}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Accessible Legend & Data Summary */}
              <div className="mt-3 pt-3 border-t border-[#DCFCE7] flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-[#15803D] inline-block" aria-hidden="true" />
                  Doanh thu thực nhận theo ngày (VND)
                </span>
                <span className="font-medium text-[#14532D]">
                  Đỉnh tuần: {money(Math.max(0, ...chart.map((c) => Number(c.revenue || 0))))}
                </span>
              </div>
            </div>

            {/* Right Column: Order Status & Quality Distribution (5 cols) */}
            <div className="lg:col-span-5 space-y-5">
              {/* Order Pipeline */}
              <div className="rounded-xl border border-[#BBF7D0] bg-white p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-['Lora',serif] text-base font-semibold text-[#14532D]">
                    Phân bố trạng thái đơn hàng
                  </h2>
                  <span className="text-xs font-semibold text-[#475569] tabular-nums">
                    {number(data.total_orders)} đơn
                  </span>
                </div>

                {statusEntries.length === 0 ? (
                  <p className="text-xs text-[#475569] py-4 text-center rounded-lg border border-dashed border-[#BBF7D0] bg-[#F0FDF4]">
                    Chưa có đơn hàng nào được ghi nhận.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {statusEntries.map(([st, count]) => {
                      const cfg = ORDER_STATUS_LABELS[st] || {
                        label: st,
                        bg: 'bg-[#F0FDF4] text-[#14532D] border-[#BBF7D0]',
                      };
                      return (
                        <div
                          key={st}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${cfg.bg}`}
                        >
                          <span>{cfg.label}</span>
                          <strong className="font-bold tabular-nums">{number(count)}</strong>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* AI Quality Distribution */}
              <div className="rounded-xl border border-[#BBF7D0] bg-white p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-['Lora',serif] text-base font-semibold text-[#14532D]">
                    Phân bố hạng chất lượng AI
                  </h2>
                  <span className="text-xs font-semibold text-[#15803D] tabular-nums">
                    {number(totalQualityCount)} mặt hàng
                  </span>
                </div>

                {qualityEntries.length === 0 ? (
                  <p className="text-xs text-[#475569] py-4 text-center rounded-lg border border-dashed border-[#BBF7D0] bg-[#F0FDF4]">
                    Chưa có sản phẩm đang mở bán để thống kê hạng AI.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {qualityEntries.map(([grade, count], idx) => {
                      const pct = totalQualityCount ? Math.round((Number(count) / totalQualityCount) * 100) : 0;
                      const barColor = QUALITY_COLORS[idx % QUALITY_COLORS.length];
                      return (
                        <li key={grade} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#14532D] truncate pr-2">{grade}</span>
                            <span className="font-semibold text-[#475569] tabular-nums whitespace-nowrap">
                              {number(count)} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#F0FDF4] border border-[#DCFCE7] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.max(pct, 4)}%`, backgroundColor: barColor }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Row: Top Selling & Regions */}
          <div className={`grid grid-cols-1 ${!seller ? 'lg:grid-cols-12' : ''} gap-5`}>
            <div className={`${!seller ? 'lg:col-span-7' : ''} rounded-xl border border-[#BBF7D0] bg-white overflow-hidden`}>
              <div className="px-5 py-4 border-b border-[#DCFCE7] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-['Lora',serif] text-base font-semibold text-[#14532D]">
                    Nông sản bán chạy nhất
                  </h2>
                  <p className="text-xs text-[#475569]">Xếp hạng theo sản lượng đơn đã hoàn tất thanh toán</p>
                </div>
                <Link
                  to={seller ? '/seller/products' : '/admin/products'}
                  className="cursor-pointer text-xs font-semibold text-[#15803D] hover:text-[#14532D] underline-offset-4 hover:underline"
                >
                  Quản lý danh mục
                </Link>
              </div>

              {data.top_selling?.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#475569]">
                  Chưa có giao dịch hoàn tất để xếp hạng sản phẩm bán chạy.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#F0FDF4] border-b border-[#BBF7D0] text-xs font-semibold text-[#14532D]">
                        <th className="py-2.5 px-4">Tên nông sản</th>
                        <th className="py-2.5 px-4">Hạng AI lúc mua</th>
                        <th className="py-2.5 px-4 text-right">Đã bán</th>
                        <th className="py-2.5 px-4 text-right">Doanh thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCFCE7]">
                      {data.top_selling.map((item, index) => (
                        <tr key={`${item.name}-${index}`} className="hover:bg-[#F0FDF4]/60 transition-colors">
                          <td className="py-3 px-4 font-semibold text-[#14532D]">{item.name}</td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] whitespace-nowrap">
                              {item.grade || 'Tiêu chuẩn'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-[#14532D] tabular-nums whitespace-nowrap">
                            {number(item.sold)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-[#15803D] tabular-nums whitespace-nowrap">
                            {money(item.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {!seller && (
              <div className="lg:col-span-5 rounded-xl border border-[#BBF7D0] bg-white p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DCFCE7]">
                  <h2 className="font-['Lora',serif] text-base font-semibold text-[#14532D]">
                    Nông sản theo vùng trồng
                  </h2>
                  <span className="text-xs font-semibold text-[#475569]">
                    {Object.keys(data.products_by_region || {}).length} vùng
                  </span>
                </div>
                <ul className="divide-y divide-[#DCFCE7]">
                  {Object.entries(data.products_by_region || {}).map(([region, count]) => (
                    <li key={region} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                      <span className="text-[#14532D] font-medium truncate">{region}</span>
                      <strong className="px-2.5 py-0.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-bold text-[#15803D] tabular-nums">
                        {number(count)}
                      </strong>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
