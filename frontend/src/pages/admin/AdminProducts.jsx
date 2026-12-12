import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Package,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { productsAPI } from '../../services/api';

const STATUS_META = {
  published: {
    label: 'Đang bán',
    badge: 'bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]',
  },
  pending: {
    label: 'Chờ duyệt',
    badge: 'bg-amber-50 text-[#92400E] border-amber-300',
  },
  hidden: {
    label: 'Đã ẩn',
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  rejected: {
    label: 'Từ chối',
    badge: 'bg-red-50 text-red-700 border-red-200',
  },
};

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');
  const [params] = useSearchParams();
  const productId = params.get('product_id');

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await productsAPI.manage();
      setProducts(res.data.items || []);
    } catch (err) {
      setProducts([]);
      toast.error(err.response?.data?.detail || 'Không tải được danh sách sản phẩm');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchProducts();
  };

  const changeVisibility = async (id, value) => {
    setBusyId(id);
    try {
      await productsAPI.moderate(id, value);
      const labelMap = {
        published: 'Đã duyệt mở bán sản phẩm',
        hidden: 'Đã ẩn sản phẩm khỏi sàn',
        rejected: 'Đã từ chối sản phẩm',
      };
      toast.success(labelMap[value] || 'Đã cập nhật trạng thái sản phẩm');
      await fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Không thể cập nhật trạng thái');
      if (error.response?.status === 409) await fetchProducts();
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Xác nhận xóa nông sản "${name}" khỏi toàn sàn?`)) return;
    setBusyId(id);
    try {
      await productsAPI.delete(id);
      toast.success(`Đã xóa: ${name}`);
      setProducts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể xóa sản phẩm');
    } finally {
      setBusyId('');
    }
  };

  const categories = useMemo(() => {
    const base = ['Rau củ', 'Trái cây'];
    const dynamic = products.map((p) => p.category).filter(Boolean);
    return ['All', ...Array.from(new Set([...base, ...dynamic]))];
  }, [products]);

  const stats = useMemo(() => {
    const total = products.length;
    const published = products.filter((p) => p.status === 'published').length;
    const needsAttention = products.filter(
      (p) => p.status === 'pending' || ['pending', 'missing'].includes(p.ai_review_status)
    ).length;
    const hiddenOrRejected = products.filter((p) =>
      ['hidden', 'rejected'].includes(p.status)
    ).length;
    return { total, published, needsAttention, hiddenOrRejected };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (productId && p.id !== productId) return false;
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q) {
        const nameMatch = p.name?.toLowerCase().includes(q);
        const originMatch = p.origin?.toLowerCase().includes(q);
        const farmMatch = p.farm_name?.toLowerCase().includes(q);
        return Boolean(nameMatch || originMatch || farmMatch);
      }
      return true;
    });
  }, [products, productId, selectedCategory, statusFilter, search]);

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 pb-12 text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Cổng Quản trị viên / Kiểm duyệt sản phẩm
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Quản lý danh mục nông sản toàn sàn
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Kiểm soát trạng thái mở bán, đối chiếu nhãn chất lượng AI và rà soát thông tin xuất xứ từ nhà vườn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {productId && (
            <Link
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              to="/admin/products"
            >
              Xem tất cả sản phẩm
            </Link>
          )}
          <button
            type="button"
            onClick={fetchProducts}
            disabled={loading}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] shadow-xs transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#15803D] ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Tổng sản phẩm</span>
            <Package className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {stats.total}
          </strong>
          <span className="text-[11px] text-[#475569]">Đang lưu trữ trên hệ thống</span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Đang mở bán</span>
            <CheckCircle2 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#15803D]">
            {stats.published}
          </strong>
          <span className="text-[11px] text-[#475569]">Hiển thị công khai cho khách hàng</span>
        </div>

        <div className="rounded-2xl border border-amber-300 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Cần kiểm duyệt / AI</span>
            <ShieldAlert className="h-4 w-4 text-[#A16207]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#A16207]">
            {stats.needsAttention}
          </strong>
          <span className="text-[11px] text-[#475569]">Chờ duyệt hoặc chờ chốt nhãn AI</span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Đã ẩn / Từ chối</span>
            <EyeOff className="h-4 w-4 text-slate-600" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {stats.hiddenOrRejected}
          </strong>
          <span className="text-[11px] text-[#475569]">Tạm ngưng lưu thông trên sàn</span>
        </div>
      </div>

      {/* Table Card */}
      <div className="overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-xs">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-[#DCFCE7] p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Lọc theo danh mục"
              className="flex flex-wrap gap-1 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-1"
            >
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(cat)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                      active
                        ? 'bg-[#15803D] text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#14532D]'
                    }`}
                  >
                    {cat === 'All' ? 'Tất cả danh mục' : cat}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Lọc theo trạng thái duyệt"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-9 cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs font-semibold text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            >
              <option value="all">Mọi trạng thái</option>
              <option value="pending">Chờ duyệt</option>
              <option value="published">Đang bán</option>
              <option value="hidden">Đã ẩn</option>
              <option value="rejected">Từ chối</option>
            </select>
          </div>

          <form onSubmit={handleSearchSubmit} className="relative w-full lg:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Tìm theo tên hoặc xuất xứ"
              placeholder="Tìm tên nông sản hoặc vùng trồng..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white pl-9 pr-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            />
          </form>
        </div>

        {/* Data-Dense Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCFCE7] bg-[#F0FDF4]/80 text-[#475569]">
                <th className="px-4 py-3 font-semibold">Nông sản</th>
                <th className="px-4 py-3 font-semibold">Danh mục</th>
                <th className="px-4 py-3 font-semibold">Xuất xứ</th>
                <th className="px-4 py-3 text-right font-semibold">Đơn giá</th>
                <th className="px-4 py-3 text-right font-semibold">Tồn kho</th>
                <th className="px-4 py-3 font-semibold">Tiêu chuẩn AI</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCFCE7]">
              {filtered.map((p) => {
                const statusMeta = STATUS_META[p.status] || {
                  label: p.status,
                  badge: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                const needsAiAttention = ['pending', 'missing'].includes(p.ai_review_status);
                const isBusy = busyId === p.id;
                return (
                  <tr
                    key={p.id}
                    className="transition-colors duration-150 hover:bg-[#F0FDF4]/60"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {p.ai_result_id && p.status !== 'published' ? (
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]">
                            <Package className="h-5 w-5" aria-hidden="true" />
                          </span>
                        ) : (
                          <img
                            src={
                              p.image_url ||
                              'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=200'
                            }
                            alt={p.name}
                            className="h-10 w-10 shrink-0 rounded-xl border border-[#BBF7D0] object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          <strong className="block truncate font-semibold text-[#14532D]">
                            {p.name}
                          </strong>
                          {p.farm_name && (
                            <span className="block truncate text-[11px] text-[#475569]">
                              {p.farm_name}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3 font-medium text-[#14532D]">{p.category}</td>

                    <td className="px-4 py-3 text-[#475569]">
                      {p.origin || p.farm_name || 'Đà Lạt, Lâm Đồng'}
                    </td>

                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#15803D]">
                      {Number(p.price).toLocaleString('vi-VN')} ₫ / {p.unit || 'kg'}
                    </td>

                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#14532D]">
                      {p.stock_quantity ?? 100} {p.unit || 'kg'}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          needsAiAttention
                            ? 'border-amber-300 bg-amber-50 text-[#92400E]'
                            : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                        }`}
                      >
                        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>
                          {p.ai_review_status === 'pending'
                            ? 'Chờ chốt nhãn AI'
                            : p.ai_review_status === 'missing'
                              ? 'Mất kết quả AI'
                              : p.ai_quality || 'Chưa phân loại'}
                        </span>
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badge}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {p.status !== 'published' && p.ai_review_status === 'pending' && (
                          <Link
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-[#92400E] transition-colors duration-150 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A16207]"
                            to={'/admin/ai-logs?prediction_id=' + encodeURIComponent(p.ai_result_id)}
                          >
                            Kiểm tra nhãn AI
                          </Link>
                        )}

                        {p.status !== 'published' && p.ai_review_status === 'missing' && (
                          <span className="text-[11px] font-medium text-[#92400E]">
                            Cần kết quả AI hợp lệ để duyệt
                          </span>
                        )}

                        {p.status !== 'published' &&
                          !['pending', 'missing'].includes(p.ai_review_status) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => changeVisibility(p.id, 'published')}
                              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#15803D] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Duyệt</span>
                            </button>
                          )}

                        {p.status === 'published' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => changeVisibility(p.id, 'hidden')}
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Ẩn</span>
                          </button>
                        )}

                        {p.status === 'pending' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => changeVisibility(p.id, 'rejected')}
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 transition-colors duration-150 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Từ chối</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(p.id, p.name)}
                          aria-label={`Xóa sản phẩm ${p.name}`}
                          title="Xóa sản phẩm"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-red-600 transition-colors duration-150 hover:border-red-200 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {loading && (
          <div role="status" className="p-6 text-center text-xs font-medium text-[#475569]">
            Đang tải danh sách sản phẩm…
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="space-y-2 p-8 text-center text-xs text-[#475569]">
            <p className="font-semibold text-[#14532D]">Không tìm thấy sản phẩm phù hợp.</p>
            {(selectedCategory !== 'All' || statusFilter !== 'all' || search.trim() || productId) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setStatusFilter('all');
                  setSearch('');
                }}
                className="cursor-pointer rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-1.5 text-xs font-semibold text-[#15803D] transition-colors hover:bg-[#DCFCE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
