import { useCallback, useEffect, useState } from 'react';
import { Boxes, CheckCircle2, Plus, RefreshCw, Tag, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { productsAPI } from '../../services/api';

export default function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [newCatName, setNewCatName] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await productsAPI.getCategories();
      setCategories(res.data.categories || []);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể tải danh mục');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const handleAddCategory = async (e) => {
    e.preventDefault();
    const name = newCatName.trim();
    if (!name) return;

    setSubmitting(true);
    try {
      await productsAPI.addCategory(name);
      toast.success(`Đã thêm danh mục: ${name}`);
      setNewCatName('');
      await fetchCategories();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể tạo danh mục');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCategory = async (name) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa danh mục "${name}"?`)) return;
    try {
      await productsAPI.deleteCategory(name);
      toast.success(`Đã xóa danh mục: ${name}`);
      setCategories((prev) => prev.filter((c) => c !== name));
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể xóa danh mục');
    }
  };

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 pb-12 text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Cổng Quản trị viên / Danh mục nông sản
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Phân loại danh mục sản phẩm
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Chuẩn hóa nhóm nông sản phục vụ bộ lọc tìm kiếm trên sàn và bộ tiêu chí chấm điểm AI Vision.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold tabular-nums text-[#15803D] shadow-xs">
            <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{categories.length} phân loại</span>
          </span>
          <button
            type="button"
            onClick={fetchCategories}
            disabled={loading}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] shadow-xs transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#15803D] ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>Tải lại</span>
          </button>
        </div>
      </header>

      {/* 12-Col Split Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left: Add Category Form (5 cols) */}
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-3 border-b border-[#DCFCE7] pb-4">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
              <Plus className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                Thêm phân loại mới
              </h2>
              <p className="text-xs text-[#475569]">
                Danh mục mới sẽ khả dụng ngay cho nhà vườn và bộ lọc AI
              </p>
            </div>
          </div>

          <form onSubmit={handleAddCategory} className="mt-4 space-y-4">
            <label className="block space-y-1.5">
              <span className="block text-xs font-semibold text-[#14532D]">Tên danh mục</span>
              <input
                type="text"
                placeholder="Ví dụ: Nông sản đạt chuẩn OCOP, Nấm tươi..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                required
                className="h-11 w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 text-sm text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Đang lưu...' : 'Thêm danh mục mới'}</span>
            </button>
          </form>
        </div>

        {/* Right: Category Table (7 cols) */}
        <div className="overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#DCFCE7] px-5 py-4">
            <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
              Danh mục đang lưu hành ({categories.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCFCE7] bg-[#F0FDF4]/80 text-[#475569]">
                  <th className="px-5 py-3 font-semibold">Tên phân loại</th>
                  <th className="px-5 py-3 font-semibold">Tình trạng</th>
                  <th className="px-5 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCFCE7]">
                {categories.map((cat) => (
                  <tr
                    key={cat}
                    className="transition-colors duration-150 hover:bg-[#F0FDF4]/60"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#F0FDF4] text-[#15803D]">
                          <Tag className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <strong className="text-sm font-semibold text-[#14532D]">{cat}</strong>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#14532D]">
                        <CheckCircle2 className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                        <span>Đang kích hoạt</span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        aria-label={`Xóa danh mục ${cat}`}
                        title="Xóa danh mục"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-red-600 transition-colors duration-150 hover:border-red-200 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {loading && (
            <div role="status" className="p-6 text-center text-xs text-[#475569]">
              Đang tải danh mục…
            </div>
          )}

          {!loading && categories.length === 0 && (
            <div className="p-8 text-center text-xs text-[#475569]">
              Chưa có danh mục nông sản nào. Hãy thêm danh mục đầu tiên ở khung bên trái.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
