import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Edit2,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  MapPin,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { productsAPI } from '../../services/api';
import { getUser } from '../../store/authStore';

const DEFAULT_CATEGORIES = ['Rau củ', 'Trái cây', 'Gia vị'];

const STATUS_META = {
  published: {
    label: 'Đang bán',
    classes: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
  },
  pending: {
    label: 'Chờ duyệt',
    classes: 'bg-amber-50 text-[#A16207] border-amber-200',
  },
  hidden: {
    label: 'Đã ẩn',
    classes: 'bg-slate-100 text-[#475569] border-slate-200',
  },
  rejected: {
    label: 'Từ chối',
    classes: 'bg-red-50 text-[#DC2626] border-red-200',
  },
};

function parseApiError(err, fallback = 'Không thể lưu thông tin nông sản') {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        const field = Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : '';
        return field ? `${field}: ${item.msg}` : item?.msg;
      })
      .filter(Boolean)
      .join('; ');
  }
  if (err?.message && !err?.isAxiosError) return err.message;
  return fallback;
}

export default function SellerProducts() {
  const user = getUser();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'grid'

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const initialForm = useMemo(
    () => ({
      name: '',
      category: categories[0] || 'Rau củ',
      price: '',
      unit: 'kg',
      season: '',
      stock_quantity: 50,
      origin: user?.address || 'Đà Lạt, Lâm Đồng',
      image_url:
        'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=600',
      description: '',
    }),
    [categories, user?.address]
  );

  const [formData, setFormData] = useState(initialForm);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [catalogRes, catRes] = await Promise.all([
        productsAPI.manage(),
        productsAPI.getCategories().catch(() => ({ data: { categories: DEFAULT_CATEGORIES } })),
      ]);
      setProducts(catalogRes.data.items || []);
      const fetchedCats = catRes.data?.categories;
      if (Array.isArray(fetchedCats) && fetchedCats.length > 0) {
        setCategories(fetchedCats);
      }
    } catch (err) {
      const msg = parseApiError(err, 'Không tải được danh sách nông sản');
      setProducts([]);
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      productsAPI.manage(),
      productsAPI.getCategories().catch(() => ({ data: { categories: DEFAULT_CATEGORIES } })),
    ])
      .then(([catalogRes, catRes]) => {
        if (!active) return;
        setProducts(catalogRes.data.items || []);
        setLoadError('');
        const fetchedCats = catRes.data?.categories;
        if (Array.isArray(fetchedCats) && fetchedCats.length > 0) {
          setCategories(fetchedCats);
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg = parseApiError(err, 'Không tải được danh sách nông sản');
        setProducts([]);
        setLoadError(msg);
        toast.error(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormError('');
    setFormData(initialForm);
    setIsModalOpen(true);
  };

  const openEditModal = (p) => {
    setEditingProduct(p);
    setFormError('');
    setFormData({
      name: p.name || '',
      category: p.category || categories[0] || 'Rau củ',
      price: p.price ?? '',
      unit: p.unit || 'kg',
      season: p.season || '',
      stock_quantity: p.stock_quantity ?? 50,
      origin: p.origin || '',
      image_url: p.image_url || '',
      description: p.description || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const numericPrice = Number(formData.price);
    const numericStock = Number(formData.stock_quantity);
    if (!formData.name.trim()) {
      setFormError('Vui lòng nhập tên nông sản.');
      return;
    }
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      setFormError('Đơn giá phải là số không âm.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        category: formData.category,
        price: numericPrice,
        unit: formData.unit.trim() || 'kg',
        season: formData.season.trim() || null,
        stock_quantity: Number.isNaN(numericStock) ? 0 : Math.max(0, Math.round(numericStock)),
        origin: formData.origin.trim(),
        image_url: formData.image_url.trim(),
        description: formData.description.trim(),
      };

      if (editingProduct) {
        if (editingProduct.batch_managed) {
          delete payload.stock_quantity;
          delete payload.unit;
        }
        await productsAPI.update(editingProduct.id, payload);
        toast.success(`Đã cập nhật nông sản: ${payload.name}`);
      } else {
        await productsAPI.create(payload);
        toast.success(`Đã đăng bán nông sản: ${payload.name}`);
      }

      setIsModalOpen(false);
      await fetchProducts();
    } catch (err) {
      const msg = parseApiError(err, 'Không thể lưu nông sản. Kiểm tra lại dữ liệu và thử lại.');
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const changeVisibility = async (id, shouldHide) => {
    try {
      await productsAPI.visibility(id, shouldHide);
      toast.success(shouldHide ? 'Đã ẩn nông sản khỏi gian hàng' : 'Đã gửi duyệt mở bán lại');
      await fetchProducts();
    } catch (err) {
      toast.error(parseApiError(err, 'Không thể cập nhật trạng thái hiển thị'));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productsAPI.delete(deleteTarget.id);
      toast.success(`Đã xóa nông sản "${deleteTarget.name}"`);
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      toast.error(parseApiError(err, 'Không thể xóa sản phẩm'));
    } finally {
      setDeleting(false);
    }
  };

  const categoryChips = useMemo(() => {
    const unique = new Set(categories);
    for (const p of products) {
      if (p.category) unique.add(p.category);
    }
    return ['All', ...Array.from(unique)];
  }, [categories, products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (selectedStatus !== 'all' && p.status !== selectedStatus) return false;
      if (q) {
        const hay = `${p.name || ''} ${p.origin || ''} ${p.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCategory, selectedStatus, search]);

  const counts = useMemo(() => {
    const c = { total: products.length, published: 0, pending: 0, low: 0 };
    for (const p of products) {
      if (p.status === 'published') c.published += 1;
      if (p.status === 'pending') c.pending += 1;
      if ((p.stock_quantity ?? 0) <= 10) c.low += 1;
    }
    return c;
  }, [products]);

  return (
    <section className="max-w-[1400px] mx-auto w-full space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D]">
      {/* Page Heading */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#BBF7D0]">
        <div>
          <h1 className="font-['Lora',serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            Danh mục nông sản nhà vườn
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Quản lý giá bán, tồn kho, mùa vụ và trạng thái kiểm duyệt trên sàn AgriXanh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/seller/ai-evaluate"
            className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#15803D] bg-white text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] transition-colors duration-200"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            Kiểm định AI Vision
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A16207] hover:bg-[#854D0E] text-white text-xs font-semibold transition-colors duration-200 shadow-xs"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Thêm nông sản
          </button>
        </div>
      </header>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-[#BBF7D0] bg-white p-4">
          <span className="text-xs font-semibold text-[#475569]">Tổng mặt hàng</span>
          <strong className="font-['Lora',serif] text-2xl font-bold text-[#14532D] block mt-1 tabular-nums">
            {counts.total}
          </strong>
        </div>
        <div className="rounded-xl border border-[#BBF7D0] bg-white p-4">
          <span className="text-xs font-semibold text-[#475569]">Đang mở bán</span>
          <strong className="font-['Lora',serif] text-2xl font-bold text-[#15803D] block mt-1 tabular-nums">
            {counts.published}
          </strong>
        </div>
        <div className="rounded-xl border border-[#BBF7D0] bg-white p-4">
          <span className="text-xs font-semibold text-[#475569]">Đang chờ duyệt</span>
          <strong className="font-['Lora',serif] text-2xl font-bold text-[#A16207] block mt-1 tabular-nums">
            {counts.pending}
          </strong>
        </div>
        <div className="rounded-xl border border-[#BBF7D0] bg-white p-4">
          <span className="text-xs font-semibold text-[#475569]">Tồn kho thấp (&lt;= 10)</span>
          <strong
            className={`font-['Lora',serif] text-2xl font-bold block mt-1 tabular-nums ${
              counts.low > 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
            }`}
          >
            {counts.low}
          </strong>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={fetchProducts}
            className="cursor-pointer px-3 py-1 rounded-lg border border-red-200 bg-white text-xs font-semibold"
          >
            Tải lại
          </button>
        </div>
      )}

      {/* Main Card: Filters + Table / Grid */}
      <div className="rounded-xl border border-[#BBF7D0] bg-white overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-[#DCFCE7] space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Category Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo danh mục">
              {categoryChips.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors duration-150 ${
                      active
                        ? 'bg-[#15803D] text-white'
                        : 'bg-[#F0FDF4] text-[#14532D] border border-[#BBF7D0] hover:bg-[#DCFCE7]'
                    }`}
                  >
                    {cat === 'All' ? 'Tất cả danh mục' : cat}
                  </button>
                );
              })}
            </div>

            {/* Search, Status Select, View Switch */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:flex-initial sm:w-64">
                <Search
                  className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Tìm kiếm nông sản"
                  placeholder="Tìm tên nông sản, vùng trồng…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#BBF7D0] bg-white text-xs text-[#14532D] placeholder:text-[#475569]/70 focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/15"
                />
              </div>

              <select
                aria-label="Lọc theo trạng thái"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="cursor-pointer h-9 px-3 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] focus:outline-none focus:border-[#15803D]"
              >
                <option value="all">Mọi trạng thái</option>
                <option value="published">Đang bán</option>
                <option value="pending">Chờ duyệt</option>
                <option value="hidden">Đã ẩn</option>
                <option value="rejected">Bị từ chối</option>
              </select>

              <div className="hidden md:inline-flex rounded-lg border border-[#BBF7D0] p-0.5 bg-[#F0FDF4]">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-label="Xem dạng bảng"
                  aria-pressed={viewMode === 'table'}
                  className={`cursor-pointer p-1.5 rounded-md transition-colors ${
                    viewMode === 'table' ? 'bg-white text-[#15803D] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  <List className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Xem dạng thẻ"
                  aria-pressed={viewMode === 'grid'}
                  className={`cursor-pointer p-1.5 rounded-md transition-colors ${
                    viewMode === 'grid' ? 'bg-white text-[#15803D] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="p-8 space-y-3" role="status" aria-label="Đang tải danh sách nông sản">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-14 rounded-lg bg-[#F0FDF4] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center mx-auto">
              <Package className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-['Lora',serif] text-base font-semibold text-[#14532D]">
                Chưa có nông sản phù hợp
              </h2>
              <p className="text-xs text-[#475569] mt-1">
                {products.length === 0
                  ? 'Hãy thêm nông sản đầu tiên hoặc thẩm định bằng AI Vision để bắt đầu bán hàng.'
                  : 'Không tìm thấy mặt hàng khớp bộ lọc hiện tại.'}
              </p>
            </div>
            <div className="flex justify-center gap-2.5 pt-1">
              {products.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSelectedStatus('all');
                    setSearch('');
                  }}
                  className="cursor-pointer px-3.5 py-2 rounded-lg border border-[#BBF7D0] text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4]"
                >
                  Xóa bộ lọc
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                className="cursor-pointer px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534]"
              >
                Thêm nông sản mới
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            {viewMode === 'table' && (
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F0FDF4] border-b border-[#BBF7D0] text-xs font-semibold text-[#14532D]">
                      <th className="py-3 px-4">Nông sản &amp; Vùng trồng</th>
                      <th className="py-3 px-4">Danh mục</th>
                      <th className="py-3 px-4">Đơn giá</th>
                      <th className="py-3 px-4">Tồn kho</th>
                      <th className="py-3 px-4">Chất lượng AI</th>
                      <th className="py-3 px-4">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCFCE7]">
                    {filtered.map((p) => {
                      const st = STATUS_META[p.status] || STATUS_META.pending;
                      const stock = p.stock_quantity ?? 0;
                      const isLow = stock <= 10;
                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-[#F0FDF4]/50 transition-colors duration-150"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-[210px]">
                              <img
                                src={
                                  p.image_url ||
                                  'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=200'
                                }
                                alt={p.name}
                                className="w-11 h-11 rounded-lg object-cover border border-[#BBF7D0] shrink-0"
                              />
                              <div className="min-w-0">
                                <strong className="font-semibold text-[#14532D] block truncate">
                                  {p.name}
                                </strong>
                                <span className="text-xs text-[#475569] flex items-center gap-1 truncate mt-0.5">
                                  <MapPin className="w-3 h-3 text-[#15803D] shrink-0" aria-hidden="true" />
                                  {p.origin || 'Nhà vườn đối tác'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-[#475569] whitespace-nowrap">
                            {p.category}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <strong className="font-bold text-[#15803D] tabular-nums">
                              {Number(p.price || 0).toLocaleString('vi-VN')} ₫
                            </strong>
                            <span className="text-xs text-[#475569]"> / {p.unit || 'kg'}</span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`font-semibold tabular-nums ${
                                isLow ? 'text-[#DC2626]' : 'text-[#14532D]'
                              }`}
                            >
                              {stock} {p.unit || 'kg'}
                            </span>
                            {p.batch_managed && (
                              <span className="block text-[11px] text-[#15803D] font-medium">
                                Theo lô QR
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D]">
                              <Sparkles className="w-3 h-3" aria-hidden="true" />
                              {p.ai_quality || 'Chưa phân loại'}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-semibold ${st.classes}`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {['published', 'hidden'].includes(p.status) && (
                                <button
                                  type="button"
                                  onClick={() => changeVisibility(p.id, p.status === 'published')}
                                  className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4] transition-colors"
                                  title={p.status === 'published' ? 'Ẩn khỏi gian hàng' : 'Gửi duyệt mở bán'}
                                >
                                  {p.status === 'published' ? (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                      Ẩn
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                      Gửi duyệt
                                    </>
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="cursor-pointer p-2 rounded-lg border border-[#BBF7D0] bg-white text-[#15803D] hover:bg-[#F0FDF4] transition-colors"
                                aria-label={`Chỉnh sửa ${p.name}`}
                                title="Chỉnh sửa"
                              >
                                <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                className="cursor-pointer p-2 rounded-lg border border-red-200 bg-white text-[#DC2626] hover:bg-red-50 transition-colors"
                                aria-label={`Xóa ${p.name}`}
                                title="Xóa"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Mobile Cards & Desktop Grid View */}
            <div
              className={`${
                viewMode === 'grid' ? 'grid' : 'grid md:hidden'
              } grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4`}
            >
              {filtered.map((p) => {
                const st = STATUS_META[p.status] || STATUS_META.pending;
                const stock = p.stock_quantity ?? 0;
                return (
                  <article
                    key={p.id}
                    className="rounded-xl border border-[#BBF7D0] bg-white overflow-hidden flex flex-col justify-between hover:border-[#15803D] transition-colors"
                  >
                    <div>
                      <div className="relative h-40 bg-[#F0FDF4]">
                        <img
                          src={
                            p.image_url ||
                            'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=600'
                          }
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                        <span
                          className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-md border text-xs font-semibold shadow-xs ${st.classes}`}
                        >
                          {st.label}
                        </span>
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-['Lora',serif] text-base font-semibold text-[#14532D] leading-snug">
                            {p.name}
                          </h3>
                          <span className="text-xs font-semibold text-[#475569] shrink-0">
                            {p.category}
                          </span>
                        </div>

                        <p className="text-xs text-[#475569] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                          {p.origin || 'Nhà vườn đối tác'}
                        </p>

                        <div className="flex items-center justify-between pt-1">
                          <div>
                            <strong className="font-['Lora',serif] text-lg font-bold text-[#15803D] tabular-nums">
                              {Number(p.price || 0).toLocaleString('vi-VN')} ₫
                            </strong>
                            <span className="text-xs text-[#475569]"> / {p.unit || 'kg'}</span>
                          </div>
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              stock <= 10 ? 'text-[#DC2626]' : 'text-[#14532D]'
                            }`}
                          >
                            Kho: {stock} {p.unit || 'kg'}
                          </span>
                        </div>

                        <div className="pt-1">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D]">
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            {p.ai_quality || 'Chưa phân loại'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 py-3 bg-[#F0FDF4]/60 border-t border-[#DCFCE7] flex items-center justify-between gap-2">
                      {['published', 'hidden'].includes(p.status) ? (
                        <button
                          type="button"
                          onClick={() => changeVisibility(p.id, p.status === 'published')}
                          className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
                        >
                          {p.status === 'published' ? 'Ẩn' : 'Gửi duyệt'}
                        </button>
                      ) : (
                        <span className="text-xs text-[#475569]">
                          {p.batch_managed ? 'Quản lý theo lô' : 'Theo dõi duyệt'}
                        </span>
                      )}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4]"
                        >
                          <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="cursor-pointer p-1.5 rounded-lg border border-red-200 bg-white text-[#DC2626] hover:bg-red-50"
                          aria-label={`Xóa ${p.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14532D]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
        >
          <div className="bg-white rounded-2xl border border-[#BBF7D0] shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCFCE7] bg-[#F0FDF4]">
              <div>
                <h2 id="product-modal-title" className="font-['Lora',serif] text-lg font-bold text-[#14532D]">
                  {editingProduct ? 'Chỉnh sửa thông tin nông sản' : 'Thêm nông sản mới'}
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  Điền đầy đủ nguồn gốc, giá bán và sản lượng sẵn sàng xuất vườn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Đóng biểu mẫu"
                className="cursor-pointer p-1.5 rounded-lg text-[#475569] hover:bg-white hover:text-[#14532D] transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-sm">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="prod-name" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                  Tên nông sản
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  maxLength={200}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ví dụ: Cà chua beef hữu cơ Đà Lạt"
                  className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/15"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                    Danh mục
                  </label>
                  <select
                    id="prod-cat"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="cursor-pointer w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-white text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-unit" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                    Đơn vị tính
                  </label>
                  <input
                    id="prod-unit"
                    type="text"
                    required
                    maxLength={50}
                    value={formData.unit}
                    disabled={editingProduct?.batch_managed}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] disabled:bg-slate-100 disabled:text-[#475569] focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                    Đơn giá (VND)
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min="0"
                    required
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
                  />
                </div>

                <div>
                  <label htmlFor="prod-stock" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                    {editingProduct?.batch_managed ? 'Tồn kho theo lô' : 'Tồn kho hiện tại'}
                  </label>
                  {editingProduct?.batch_managed ? (
                    <Link
                      to="/seller/batches"
                      className="cursor-pointer inline-flex items-center justify-center w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
                    >
                      Quản lý trong Lô hàng
                    </Link>
                  ) : (
                    <input
                      id="prod-stock"
                      type="number"
                      min="0"
                      required
                      value={formData.stock_quantity}
                      onChange={(e) => setFormData({ ...formData, stock_quantity: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="prod-origin" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                    Vùng trồng / Xuất xứ
                  </label>
                  <input
                    id="prod-origin"
                    type="text"
                    maxLength={200}
                    value={formData.origin}
                    onChange={(e) => setFormData({ ...formData, origin: e.target.value })}
                    placeholder="VD: Đà Lạt, Lâm Đồng"
                    className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                  />
                </div>

                <div>
                  <label htmlFor="prod-season" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                    Mùa vụ thu hoạch
                  </label>
                  <input
                    id="prod-season"
                    type="text"
                    maxLength={100}
                    value={formData.season}
                    onChange={(e) => setFormData({ ...formData, season: e.target.value })}
                    placeholder="VD: Vụ Đông Xuân"
                    className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prod-image" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                  Đường dẫn ảnh nông sản
                </label>
                <input
                  id="prod-image"
                  type="url"
                  value={formData.image_url}
                  onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                />
              </div>

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                  Mô tả canh tác &amp; bảo quản
                </label>
                <textarea
                  id="prod-desc"
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Ghi rõ tiêu chuẩn VietGAP/hữu cơ, thời gian thu hoạch trong ngày…"
                  className="w-full p-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DCFCE7]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="cursor-pointer px-4 py-2 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer px-5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Đang lưu…' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14532D]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="bg-white rounded-2xl border border-[#BBF7D0] shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] grid place-items-center shrink-0">
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="delete-modal-title" className="font-['Lora',serif] text-base font-bold text-[#14532D]">
                  Xóa nông sản khỏi gian hàng?
                </h2>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  Nông sản <strong className="text-[#14532D]">{deleteTarget.name}</strong> sẽ bị ẩn khỏi danh sách quản lý và người mua không thể đặt mới.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="cursor-pointer px-4 py-2 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
              >
                Giữ lại
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="cursor-pointer px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleting ? 'Đang xóa…' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
