import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  Loader2,
  MessageSquareWarning,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import HybridAIResultPanel from '../../components/ai/HybridAIResultPanel';
import ProduceGradingTable from '../../components/ai/ProduceGradingTable';
import { aiAPI, productsAPI } from '../../services/api';
import {
  CORE_PRODUCE_STANDARDS,
  DEFAULT_GRADING_METHODOLOGY,
  QUALITY_GRADES,
  isRejectedQualityResult,
  normalizeQualityGrade,
} from '../../utils/produceGradingStandards';

const labels = QUALITY_GRADES;

function getGradeBadgeStyle(grade = '') {
  const canonical = normalizeQualityGrade(grade);
  if (canonical === 'Loại 1') return 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]';
  if (canonical === 'Loại 2') return 'bg-sky-50 text-sky-800 border-sky-200';
  if (canonical === 'Hàng loại bỏ') return 'bg-[#FEF2F2] text-[#DC2626] border-red-300';
  return 'bg-[#FEF3C7] text-[#A16207] border-amber-300';
}

export default function AdminAILogs({ seller = false }) {
  const [params] = useSearchParams();
  const predictionId = seller ? null : params.get('prediction_id');
  const [items, setItems] = useState(null);
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  const [image, setImage] = useState(null);
  const [categoryLabels, setCategoryLabels] = useState([]);
  const [categories, setCategories] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [gradingStandards, setGradingStandards] = useState(CORE_PRODUCE_STANDARDS);
  const [gradingMethodology, setGradingMethodology] = useState(DEFAULT_GRADING_METHODOLOGY);
  const [chainChecking, setChainChecking] = useState(false);
  const [chainResult, setChainResult] = useState(null);
  const [visionModels, setVisionModels] = useState([]);
  const [modelUsageSummary, setModelUsageSummary] = useState(null);

  const refresh = useCallback(async () => {
    if (seller) {
      const { data } = await aiAPI.own();
      setItems(data.items);
    } else {
      const [logs, labelsResponse, metricsResponse, modelsResponse] = await Promise.all([
        aiAPI.getLogs(predictionId ? { prediction_id: predictionId } : undefined),
        aiAPI.labels(),
        predictionId ? null : aiAPI.metrics(),
        predictionId ? null : aiAPI.models().catch(() => null),
      ]);
      setItems(logs.data.items);
      setCategoryLabels(labelsResponse.data.items);
      if (metricsResponse) setMetrics(metricsResponse.data.items);
      if (modelsResponse?.data) {
        setVisionModels(modelsResponse.data.items || []);
        setModelUsageSummary(modelsResponse.data);
      }
    }
  }, [seller, predictionId]);

  useEffect(() => {
    refresh().catch(() => setError('Không tải được lịch sử AI'));
    if (!seller && !predictionId) {
      aiAPI
        .settings()
        .then(({ data }) => setSettings(data))
        .catch(() => setError('Không tải được cấu hình AI'));
      productsAPI
        .getCategories()
        .then(({ data }) => setCategories(data.categories))
        .catch(() => {});
      aiAPI
        .gradingStandards()
        .then(({ data }) => {
          if (Array.isArray(data?.items) && data.items.length > 0) {
            setGradingStandards(data.items);
          }
          if (data?.methodology) {
            setGradingMethodology(data.methodology);
          }
        })
        .catch(() => {});
    }
  }, [seller, predictionId, refresh]);

  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image.url);
    },
    [image]
  );

  const save = async (event, operation, success) => {
    event.preventDefault();
    const form = event.currentTarget;
    setError('');
    try {
      await operation(new FormData(form));
      toast.success(success);
      await refresh();
    } catch (err) {
      setError(
        typeof err.response?.data?.detail === 'string'
          ? err.response.data.detail
          : 'Không thể lưu thay đổi'
      );
    }
  };

  const showImage = async (item) => {
    try {
      const { data } = await aiAPI.image(item.id);
      setImage({ id: item.id, url: URL.createObjectURL(data) });
    } catch {
      setError('Không tải được ảnh gốc');
    }
  };

  const handleVerifyChain = async () => {
    setChainChecking(true);
    setError('');
    try {
      const { data } = await aiAPI.verifyChain(
        predictionId ? { prediction_id: predictionId } : undefined
      );
      setChainResult(data);
      if (data?.valid) {
        toast.success(`Chuỗi băm SHA-256 hợp lệ (${data.total_chained ?? 0} bản ghi đã niêm phong)`);
      } else {
        toast.error('Cảnh báo: Phát hiện mắt xích chuỗi băm AI không khớp!');
      }
    } catch {
      setError('Không thể xác minh chuỗi băm SHA-256. Vui lòng thử lại.');
      toast.error('Không thể xác minh chuỗi băm SHA-256');
    } finally {
      setChainChecking(false);
    }
  };

  const productId = items?.[0]?.product_id;
  const productsPath = productId
    ? '/admin/products?product_id=' + encodeURIComponent(productId)
    : '/admin/products';

  const pendingReviewCount = (items || []).filter((it) => Boolean(it.needs_review)).length;
  const appealCount = (items || []).filter(
    (it) => Boolean(it.appeal_reason) && !it.resolved_at
  ).length;

  return (
    <section
      className={`mx-auto w-full max-w-[1400px] space-y-6 pb-12 text-[#14532D] ${
        seller ? 'seller-content' : ''
      }`}
    >
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            {seller
              ? 'Kênh Nhà vườn / Lịch sử chấm điểm chất lượng AI'
              : 'Cổng Quản trị viên / Vận hành & Huấn luyện AI Vision'}
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            {seller ? 'Kết quả AI của nhà vườn' : 'Kiểm duyệt kết quả AI'}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            {seller
              ? 'Theo dõi hạng chất lượng nông sản do AI phân tích, xem lại ảnh gốc và gửi yêu cầu hậu kiểm khi cần.'
              : 'Cấu hình mô hình Gemini Vision, định nghĩa tiêu chí phân hạng theo danh mục và chốt nhãn chuẩn hóa.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {predictionId && (
            <Link
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              to={productsPath}
            >
              <ArrowLeft className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <span>Về duyệt sản phẩm</span>
            </Link>
          )}
          {!seller && (
            <button
              type="button"
              disabled={chainChecking}
              onClick={handleVerifyChain}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {chainChecking ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{chainChecking ? 'Đang xác minh chuỗi…' : 'Xác minh chuỗi băm AI'}</span>
            </button>
          )}
          <span className="inline-flex items-center rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold tabular-nums text-[#15803D] shadow-xs">
            {(items || []).length} bản ghi AI
          </span>
          {pendingReviewCount > 0 && (
            <span className="inline-flex items-center rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold tabular-nums text-[#92400E]">
              {pendingReviewCount} chờ kiểm tra thủ công
            </span>
          )}
          {!seller && appealCount > 0 && (
            <span className="inline-flex items-center rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-semibold tabular-nums text-orange-900">
              {appealCount} khiếu nại chờ xử lý
            </span>
          )}
        </div>
      </header>

      {/* SHA-256 Chain Verification Banner */}
      {!seller && chainResult && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border p-4 text-xs shadow-xs ${
            chainResult.valid
              ? 'border-[#86EFAC] bg-[#DCFCE7]/75 text-[#14532D]'
              : 'border-red-300 bg-red-50 text-[#DC2626]'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              {chainResult.valid ? (
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" aria-hidden="true" />
              ) : (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" aria-hidden="true" />
              )}
              <div className="space-y-1 min-w-0">
                <strong className="font-['Lora',Georgia,serif] text-sm font-bold block">
                  {chainResult.valid
                    ? 'Chuỗi băm SHA-256 AI toàn vẹn, chưa phát hiện chỉnh sửa dữ liệu'
                    : 'Cảnh báo: Phát hiện bản ghi AI bị sai lệch hoặc gãy liên kết SHA-256'}
                </strong>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                  <span className="rounded-md bg-white/80 px-2 py-0.5 border border-current/15">
                    {chainResult.total_chained ?? 0} bản ghi niêm phong hợp lệ
                  </span>
                  {(chainResult.legacy_unchained ?? 0) > 0 && (
                    <span className="rounded-md bg-white/80 px-2 py-0.5 border border-current/15 text-[#475569]">
                      {chainResult.legacy_unchained} bản ghi cũ chưa băm
                    </span>
                  )}
                  {chainResult.latest_hash && (
                    <span className="font-mono text-[11px] text-[#475569]">
                      Đầu chuỗi mới nhất: {String(chainResult.latest_hash).slice(0, 12)}…{String(chainResult.latest_hash).slice(-8)}
                    </span>
                  )}
                </div>
                {Array.isArray(chainResult.broken_ids) && chainResult.broken_ids.length > 0 && (
                  <p className="mt-1 font-mono text-[11px] break-all">
                    Mã bản ghi sai lệch ({chainResult.broken_ids.length}): {chainResult.broken_ids.join(', ')}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChainResult(null)}
              aria-label="Đóng thông báo xác minh chuỗi băm"
              className="cursor-pointer rounded-lg p-1.5 text-current/80 hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Admin Controls: Sandbox + Model Settings */}
      {!seller && !predictionId && (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          {/* Quick AI Image Classification Form (7 cols) */}
          <form
            className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-7"
            onSubmit={(event) =>
              save(event, (data) => aiAPI.analyzeImage(data), 'Đã lưu kết quả phân loại')
            }
          >
            <div className="flex items-center gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                <Upload className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                  Phân tích thử nghiệm ảnh nông sản
                </h2>
                <p className="text-xs text-[#475569]">
                  Tải ảnh mẫu để kiểm tra phản hồi phân hạng của mô hình AI hiện tại
                </p>
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">Tên nông sản</span>
                <input
                  name="product_name"
                  required
                  maxLength={200}
                  placeholder="VD: Cà chua Beef Đà Lạt"
                  className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">Danh mục</span>
                <select
                  name="category"
                  className="h-10 w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                >
                  <option value="">Chọn danh mục</option>
                  {categories.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="block min-w-[180px] flex-1 space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">Mô hình phân tích</span>
                <select
                  name="model_version"
                  defaultValue=""
                  className="h-10 w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                >
                  <option value="">Mặc định hệ thống ({settings?.model_version || 'Gemini'})</option>
                  {visionModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.total_uses} lượt)
                    </option>
                  ))}
                </select>
              </label>
              <label className="block min-w-[220px] flex-1 space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">Ảnh nông sản</span>
                <input
                  type="file"
                  name="image"
                  accept="image/png,image/jpeg,image/webp"
                  required
                  className="block w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/50 px-3 py-2 text-xs text-[#14532D] file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[#15803D] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                />
              </label>
              <button
                type="submit"
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Phân loại ảnh</span>
              </button>
            </div>
          </form>

          {/* Gemini Model Version & Confidence Threshold (5 cols) */}
          {settings ? (
            <form
              className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-5"
              onSubmit={(event) =>
                save(
                  event,
                  (data) =>
                    aiAPI.saveSettings({
                      model_version: data.get('model_version'),
                      min_confidence: settings.min_confidence,
                    }),
                  'Đã lưu cấu hình AI'
                )
              }
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                    <Sliders className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                      Cấu hình Gemini &amp; Quy tắc tự duyệt
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Tự duyệt khi độ tươi từ 75/100 và đạt Loại 1 hoặc Loại 2
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-[#14532D]">
                  ≥ 75/100
                </span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-xs font-semibold text-[#14532D]">
                    Phiên bản mô hình mặc định
                  </span>
                  <select
                    name="model_version"
                    required
                    defaultValue={settings.model_version}
                    className="h-10 w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs font-medium text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                  >
                    {visionModels.length > 0 ? (
                      <>
                        {visionModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.id}) — {m.total_uses} lượt
                          </option>
                        ))}
                        {!visionModels.some((m) => m.id === settings.model_version) && (
                          <option value={settings.model_version}>{settings.model_version}</option>
                        )}
                      </>
                    ) : (
                      <>
                        <option value="gemini-3-flash-preview">Gemini 3 Flash (gemini-3-flash-preview)</option>
                        <option value="gemini-3.8-flash">Gemini 3.8 Flash (gemini-3.8-flash)</option>
                        <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (gemini-3.5-flash-lite)</option>
                        <option value="gemini-3.1-flash-lite-preview">Gemini 3.1 Flash Lite (gemini-3.1-flash-lite-preview)</option>
                      </>
                    )}
                  </select>
                </label>

                <p className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs leading-relaxed text-[#14532D]">
                  Độ tươi ≥ 75/100 và đạt Loại 1 hoặc Loại 2: tự động duyệt.
                  Hàng chế biến cần xét duyệt hồ sơ; Hàng loại bỏ bị chặn cứng niêm yết.
                </p>
              </div>

              {visionModels.length > 0 && (
                <div className="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/50 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#14532D]">
                    <span>Lượt sử dụng theo từng mô hình</span>
                    <span className="tabular-nums text-[#15803D]">
                      Tổng: {modelUsageSummary?.total_uses_all_models ?? 0} · Hôm nay: {modelUsageSummary?.today_total_uses ?? 0}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {visionModels.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-2 text-[11px]"
                      >
                        <div className="font-bold text-[#14532D] truncate">{m.name}</div>
                        <div className="mt-0.5 flex items-center justify-between tabular-nums text-[#475569]">
                          <span className="font-semibold text-[#15803D]">{m.total_uses} lượt</span>
                          <span>Hôm nay: {m.today_uses}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
                >
                  <Cpu className="h-4 w-4" aria-hidden="true" />
                  <span>Lưu cấu hình</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-2xl border border-[#BBF7D0] bg-white p-8 text-center text-xs text-[#475569] lg:col-span-5">
              Đang đồng bộ cấu hình mô hình AI…
            </div>
          )}
        </div>
      )}

      {/* Admin Controls: Category Criteria & Model Agreement Metrics */}
      {!seller && !predictionId && (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          {/* Category Criteria Form & Table (6 cols) */}
          <form
            className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-6"
            onSubmit={(event) =>
              save(
                event,
                (data) => aiAPI.saveLabel(Object.fromEntries(data)),
                'Đã lưu tiêu chí phân hạng'
              )
            }
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                    Tiêu chí phân hạng theo danh mục
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Định nghĩa bộ chuẩn ngoại quan cho từng nhóm nông sản
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#15803D]">
                {categoryLabels.length} tiêu chí
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">Danh mục</span>
                <select
                  name="category"
                  required
                  className="h-10 w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                >
                  {categories.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">Mã nhãn</span>
                <input
                  name="code"
                  required
                  maxLength={30}
                  placeholder="grade_1"
                  className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 font-mono text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">Tên nhãn</span>
                <input
                  name="name"
                  required
                  maxLength={100}
                  placeholder="Loại 1"
                  className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="block text-xs font-semibold text-[#14532D]">Mô tả tiêu chí</span>
              <textarea
                name="criteria"
                required
                maxLength={3000}
                rows={3}
                placeholder="Mô tả độ đồng đều màu sắc, kích cỡ, tỷ lệ vết xước cho phép…"
                className="w-full rounded-xl border border-[#BBF7D0] bg-white p-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
              />
            </label>

            <button
              type="submit"
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!categories.length}
            >
              Lưu nhãn tiêu chí
            </button>

            {categoryLabels.length > 0 && (
              <div className="max-h-52 overflow-y-auto rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/40">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCFCE7] bg-[#F0FDF4] text-[#475569]">
                      <th className="px-3 py-2 font-semibold">Danh mục</th>
                      <th className="px-3 py-2 font-semibold">Mã</th>
                      <th className="px-3 py-2 font-semibold">Tên nhãn</th>
                      <th className="px-3 py-2 font-semibold">Tiêu chí</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCFCE7]">
                    {categoryLabels.map((item) => (
                      <tr key={item.category + item.code} className="hover:bg-white">
                        <td className="px-3 py-2 font-semibold text-[#14532D]">{item.category}</td>
                        <td className="px-3 py-2 font-mono font-semibold text-[#15803D]">
                          {item.code}
                        </td>
                        <td className="px-3 py-2 text-[#14532D]">{item.name}</td>
                        <td className="max-w-[220px] truncate px-3 py-2 text-[#475569]">
                          {item.criteria || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </form>

          {/* AI Agreement Metrics Card (6 cols) */}
          <div className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-6">
            <div className="flex items-start justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-[#A16207]">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                    Tỷ lệ khớp với nhãn kiểm duyệt
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Độ đồng thuận giữa dự đoán của mô hình AI và nhãn do kiểm định viên chốt
                  </p>
                </div>
              </div>
            </div>

            {metrics.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4]/50 p-6 text-center text-xs text-[#475569]">
                Chưa có dữ liệu đối chiếu cho các phiên bản mô hình.
              </div>
            ) : (
              <ul className="space-y-3">
                {metrics.map((item) => {
                  const pct =
                    item.agreement == null ? null : Math.round(item.agreement * 100);
                  return (
                    <li
                      key={item.model_version}
                      className="space-y-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/40 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="font-mono text-sm font-bold text-[#14532D]">
                          {item.model_version}
                        </strong>
                        <span className="font-semibold tabular-nums text-[#15803D]">
                          {item.reviewed}/{item.predictions} đã đối chiếu (
                          {pct == null ? 'Chưa có tỷ lệ' : `${pct}% khớp`})
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#DCFCE7]">
                        <div
                          className="h-full rounded-full bg-[#15803D] transition-all duration-200"
                          style={{ width: `${pct ?? 0}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="pt-1">
              <button
                type="button"
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                onClick={async () => {
                  try {
                    const { data } = await aiAPI.reviewed();
                    const file = new Blob([JSON.stringify(data, null, 2)], {
                      type: 'application/json',
                    });
                    const address = URL.createObjectURL(file);
                    const link = document.createElement('a');
                    link.href = address;
                    link.download = 'agrixanh-ai-reviewed.json';
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(address), 1000);
                    toast.success('Đã xuất tệp dataset JSON');
                  } catch {
                    setError('Không xuất được dữ liệu đã gán nhãn');
                  }
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Xuất nhãn đã kiểm duyệt (JSON)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Core 6 Produce Grading Matrix (Collapsible for Admin AI Standards Reference) */}
      {!seller && !predictionId && (
        <ProduceGradingTable
          standards={gradingStandards}
          methodology={gradingMethodology}
          collapsible
          defaultOpen={false}
          title="Bộ tiêu chuẩn phân hạng 6 nông sản chủ lực (Tham chiếu kiểm duyệt)"
          subtitle="Tra cứu nhanh ma trận tiêu chuẩn 4 hạng (Loại 1, Loại 2, Hàng chế biến, Hàng loại bỏ), dải HSV, tỷ trọng chuẩn và cảnh báo an toàn khi đối chiếu kết quả AI."
        />
      )}

      {/* Loading & Empty States for AI Logs */}
      {!items && !error && (
        <div
          className="rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]"
          role="status"
        >
          Đang tải kết quả phân loại AI…
        </div>
      )}
      {items?.length === 0 && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]">
          {predictionId
            ? 'Không tìm thấy kết quả AI của sản phẩm.'
            : 'Chưa có kết quả phân loại nào được ghi nhận.'}
        </div>
      )}

      {/* AI Predictions Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        {items?.map((item) => {
          const isDemo = item.model_used === 'demo';
          const categoryOptions = categoryLabels.filter(
            (label) => label.category === item.category
          );
          const labelOptions = categoryOptions.length
            ? categoryOptions.map((label) => label.name)
            : labels;
          const rawDefaultLabel = item.needs_review
            ? ''
            : item.final_label || item.quality_grade || '';
          const defaultLabel = labelOptions.includes(rawDefaultLabel)
            ? rawDefaultLabel
            : normalizeQualityGrade(rawDefaultLabel);
          const confidencePct = Math.round((item.confidence || 0) * 100);
          const freshnessPct =
            item.freshness_score != null
              ? Math.round(
                  item.freshness_score <= 1
                    ? item.freshness_score * 100
                    : item.freshness_score
                )
              : null;
          const currentGrade = isDemo ? 'Chưa kiểm định' : item.final_label || item.quality_grade || 'Chưa phân hạng';
          const isRejected = !isDemo && isRejectedQualityResult(item);

          return (
            <article
              key={item.id}
              className={`flex flex-col justify-between space-y-4 rounded-2xl border bg-white p-5 shadow-xs ${
                isRejected ? 'border-red-300' : 'border-[#BBF7D0]'
              }`}
            >
              <div className="space-y-3.5">
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCFCE7] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                        {item.product_name}
                      </h2>
                      {item.category && (
                        <span className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-semibold text-[#15803D]">
                          {item.category}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                      <span className={isRejected ? 'font-semibold text-[#DC2626]' : ''}>
                        {isDemo
                          ? 'Cần phân tích lại bằng AI'
                          : isRejected
                            ? 'Bị chặn niêm yết (Hàng loại bỏ)'
                            : item.needs_review
                              ? 'Chờ xét duyệt hồ sơ'
                              : item.auto_approved
                                ? 'Đã tự động duyệt'
                                : 'Đã duyệt thủ công'}
                      </span>
                      <span className="rounded bg-[#F0FDF4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#14532D]">
                        {item.model_used === 'demo' ? 'Mô phỏng' : item.model_used}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tabular-nums whitespace-nowrap ${getGradeBadgeStyle(
                      currentGrade
                    )}`}
                  >
                    {isRejected && <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span>{currentGrade}{!isDemo && ` (${confidencePct}%)`}</span>
                  </span>
                </div>

                {/* Confidence & Freshness Bars */}
                {!isDemo && <div className="space-y-2.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/40 p-3.5 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between font-semibold text-[#14532D]">
                      <span>Độ tin cậy AI Vision</span>
                      <span className="tabular-nums text-[#15803D]">{confidencePct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#DCFCE7]">
                      <div
                        className={`h-full rounded-full ${
                          confidencePct >= 75 ? 'bg-[#15803D]' : 'bg-[#A16207]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, confidencePct))}%` }}
                      />
                    </div>
                  </div>

                  {freshnessPct != null && (
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between font-semibold text-[#14532D]">
                        <span>Chỉ số độ tươi ngoại quan</span>
                        <span className="tabular-nums text-[#15803D]">{freshnessPct}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#DCFCE7]">
                        <div
                          className="h-full rounded-full bg-[#22C55E]"
                          style={{ width: `${Math.min(100, Math.max(0, freshnessPct))}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#475569]">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      {item.needs_review ? (
                        <>
                          <Clock className="h-3.5 w-3.5 text-[#A16207]" aria-hidden="true" />
                          <span className="text-[#92400E]">Chờ kiểm tra thủ công</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span className="text-[#15803D]">Đã có kết quả</span>
                        </>
                      )}
                    </span>
                    {item.final_label && (
                      <span className="font-semibold text-[#15803D]">
                        Nhãn chốt: {item.final_label}
                      </span>
                    )}
                  </div>
                </div>}

                {/* Hybrid Explainable AI 4-Layer Compact Panel */}
                {!isDemo && (
                  <HybridAIResultPanel result={item} predictionId={item.id} compact />
                )}

                {/* Appeal Notice if present */}
                {item.appeal_reason && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-[#92400E]">
                    <MessageSquareWarning
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#A16207]"
                      aria-hidden="true"
                    />
                    <p className="font-semibold">
                      Yêu cầu kiểm tra lại ({item.resolved_at ? 'đã xử lý' : 'đang chờ'}):{' '}
                      <span className="font-normal">{item.appeal_reason}</span>
                    </p>
                  </div>
                )}

                {/* Original Image Viewer */}
                <div>
                  {image?.id === item.id ? (
                    <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/50 p-2">
                      <img
                        src={image.url}
                        alt={'Ảnh gốc ' + item.product_name}
                        className="max-h-64 w-full rounded-lg bg-white object-contain"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                      onClick={() => showImage(item)}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span>Xem ảnh gốc</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Action Form: Appeal (Seller) or Review Decision (Admin) */}
              <div className="border-t border-[#DCFCE7] pt-3">
                {isDemo ? (
                  <p className="text-xs leading-relaxed text-[#92400E]">
                    Kết quả này được tạo ngẫu nhiên, không phân tích nội dung ảnh và không dùng để kiểm định chất lượng.
                    {seller ? <Link to="/seller/ai-evaluate" className="ml-1 font-semibold underline">Tải ảnh để phân tích lại bằng AI</Link> : ' Người bán cần phân tích lại ảnh bằng AI trước khi chốt nhãn.'}
                  </p>
                ) : seller ? (
                  !item.appeal_reason && (
                    <form
                      className="space-y-3"
                      onSubmit={(event) =>
                        save(
                          event,
                          (data) => aiAPI.appeal(item.id, data.get('reason')),
                          'Đã gửi yêu cầu kiểm tra lại'
                        )
                      }
                    >
                      <label className="block space-y-1.5">
                        <span className="block text-xs font-semibold text-[#14532D]">
                          Lý do kiểm tra lại
                        </span>
                        <textarea
                          name="reason"
                          required
                          minLength={5}
                          maxLength={2000}
                          rows={2}
                          placeholder="Mô tả thực tế lô hàng nếu bạn thấy kết quả AI chưa phản ánh đúng chất lượng…"
                          className="w-full rounded-xl border border-[#BBF7D0] bg-white p-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                        />
                      </label>
                      <button
                        type="submit"
                        className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-[#92400E] transition-colors duration-150 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A16207]"
                      >
                        <MessageSquareWarning className="h-4 w-4" aria-hidden="true" />
                        <span>Yêu cầu kiểm tra lại</span>
                      </button>
                    </form>
                  )
                ) : (
                  <form
                    className="flex flex-wrap items-end gap-3"
                    key={item.final_label || 'pending'}
                    onSubmit={(event) =>
                      save(
                        event,
                        (data) => aiAPI.review(item.id, data.get('label')),
                        'Đã chốt nhãn chất lượng'
                      )
                    }
                  >
                    <label className="block min-w-[200px] flex-1 space-y-1.5">
                      <span className="block text-xs font-semibold text-[#14532D]">
                        Nhãn kiểm duyệt
                      </span>
                      <select
                        name="label"
                        required
                        defaultValue={labelOptions.includes(defaultLabel) ? defaultLabel : ''}
                        className="h-10 w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                      >
                        <option value="" disabled>
                          Chọn nhãn chất lượng
                        </option>
                        {labelOptions.map((label) => (
                          <option key={label}>{label}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="submit"
                      className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Chốt nhãn</span>
                    </button>
                  </form>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
