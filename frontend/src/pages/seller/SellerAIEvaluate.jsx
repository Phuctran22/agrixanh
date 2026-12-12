import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  FileCheck2,
  Leaf,
  Lock,
  Ruler,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import HybridAIResultPanel from '../../components/ai/HybridAIResultPanel';
import ProduceGradingTable from '../../components/ai/ProduceGradingTable';
import { aiAPI, productsAPI, sellersAPI } from '../../services/api';
import { getUser } from '../../store/authStore';
import { normalizeAIApproval } from '../../utils/aiApproval';
import {
  ALL_FALLBACK_FRUIT_PROFILES,
  CORE_PRODUCE_STANDARDS,
  DEFAULT_GRADING_METHODOLOGY,
  detectProduceCodeFromName,
  getShortProduceLabel,
  isRejectedQualityResult,
  normalizeQualityGrade,
} from '../../utils/produceGradingStandards';

const DEFAULT_CATEGORIES = ['Rau củ', 'Trái cây', 'Gia vị'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const FALLBACK_VISION_MODELS = [
  {
    id: 'gemini-3-flash-preview',
    name: 'Gemini 3 Flash',
    tier: 'balanced',
    description: 'Cân bằng tốc độ và độ chính xác thị giác.',
    is_default: false,
    total_uses: 0,
    my_uses: 0,
    today_uses: 0,
  },
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    tier: 'high_accuracy',
    description: 'Nhận diện chi tiết cao khuyết tật bề mặt và sâu bệnh.',
    is_default: false,
    total_uses: 0,
    my_uses: 0,
    today_uses: 0,
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    tier: 'fast_lite',
    description: 'Phiên bản gọn nhẹ tốc độ nhanh, tiết kiệm hạn mức.',
    is_default: false,
    total_uses: 0,
    my_uses: 0,
    today_uses: 0,
  },
  {
    id: 'gemini-3.1-flash-lite-preview',
    name: 'Gemini 3.1 Flash Lite',
    tier: 'fast_lite',
    description: 'Phiên bản tiêu chuẩn ổn định của AgriXanh.',
    is_default: true,
    total_uses: 0,
    my_uses: 0,
    today_uses: 0,
  },
];

const FALLBACK_FRUIT_PROFILES = ALL_FALLBACK_FRUIT_PROFILES;

const QUICK_PRODUCE_DEFAULTS = {
  xoai: {
    name: 'Xoài tươi',
    category: 'Trái cây',
    origin: 'Cái Bè, Tiền Giang',
    description:
      'Xoài thu hoạch đúng độ già, vỏ sáng còn phấn tự nhiên, thịt chắc mịn và thơm ngọt.',
  },
  cam: {
    name: 'Cam tươi',
    category: 'Trái cây',
    origin: 'Hàm Yên, Tuyên Quang',
    description:
      'Cam thu hoạch trong ngày, quả tròn nặng tay, vỏ mỏng nhiều tinh dầu và tép mọng nước.',
  },
  tao: {
    name: 'Táo tươi',
    category: 'Trái cây',
    origin: 'Đà Lạt, Lâm Đồng',
    description:
      'Táo tươi tuyển chọn kích cỡ đồng đều, vỏ căng mịn không bầm dập, thịt giòn ngọt thanh.',
  },
  thanh_long: {
    name: 'Thanh long tươi',
    category: 'Trái cây',
    origin: 'Châu Thành, Long An',
    description:
      'Thanh long vỏ căng bóng, tai xanh tươi cứng cáp, ruột đặc mọng ngọt thanh tự nhiên.',
  },
  ca_chua: {
    name: 'Cà chua tươi Đà Lạt',
    category: 'Rau củ',
    origin: 'Đà Lạt, Lâm Đồng',
    description:
      'Cà chua thu hoạch vào sáng sớm, quả tròn căng bóng, đạt độ tươi mọng tự nhiên.',
  },
  khoai_tay: {
    name: 'Khoai tây tươi Đà Lạt',
    category: 'Rau củ',
    origin: 'Đà Lạt, Lâm Đồng',
    description:
      'Khoai tây Đà Lạt củ chắc nặng, vỏ khô sạch đất, không xanh vỏ và không mọc mầm.',
  },
};

function extractError(err, fallback) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d.msg).filter(Boolean).join('; ');
  }
  return fallback;
}

export default function SellerAIEvaluate() {
  const user = getUser();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const standardsSectionRef = useRef(null);
  const objectUrlRef = useRef('');
  const analysisRequestRef = useRef(0);
  const modelDropdownRef = useRef(null);
  const modelTriggerRef = useRef(null);

  // Form Fields
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [productName, setProductName] = useState('Cà chua chín mọng Đà Lạt');
  const [category, setCategory] = useState('Rau củ');
  const [price, setPrice] = useState('45000');
  const [quantity, setQuantity] = useState('120');
  const [description, setDescription] = useState(
    'Cà chua chín cây hữu cơ, trồng theo phương pháp sinh thái an toàn, thu hoạch vào sáng sớm đạt độ tươi mọng tối đa.'
  );
  const [origin, setOrigin] = useState(user?.address || 'Đà Lạt, Lâm Đồng');
  const [harvestDate, setHarvestDate] = useState('Hôm nay (Thu hoạch sớm)');

  // AI Scanner state
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [scanState, setScanState] = useState('empty'); // 'empty' | 'uploading' | 'ready' | 'analyzing' | 'done'
  const [analysisResult, setAnalysisResult] = useState(null);
  const [scanError, setScanError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [sellerTrust, setSellerTrust] = useState(null);

  // Vision Models & Usage Tracking
  const [visionModels, setVisionModels] = useState(FALLBACK_VISION_MODELS);
  const [selectedModel, setSelectedModel] = useState(FALLBACK_VISION_MODELS[0].id);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [modelUsageSummary, setModelUsageSummary] = useState({
    total_uses_all_models: 0,
    my_total_uses: 0,
    today_total_uses: 0,
  });

  const activeVisionModel =
    visionModels.find((item) => item.id === selectedModel) ||
    visionModels[0] ||
    FALLBACK_VISION_MODELS[0];

  useEffect(() => {
    if (!modelDropdownOpen) return undefined;
    const handleClickOutside = (event) => {
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(event.target)) {
        setModelDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setModelDropdownOpen(false);
        modelTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [modelDropdownOpen]);

  const refreshVisionModels = (preserveSelection = true) => {
    aiAPI
      .models()
      .then(({ data }) => {
        if (Array.isArray(data?.items) && data.items.length > 0) {
          setVisionModels(data.items);
          setSelectedModel((prev) => {
            if (preserveSelection && data.items.some((item) => item.id === prev)) {
              return prev;
            }
            return data.default_model || data.items[0].id;
          });
        }
        if (data) {
          setModelUsageSummary({
            total_uses_all_models: Number(data.total_uses_all_models) || 0,
            my_total_uses: Number(data.my_total_uses) || 0,
            today_total_uses: Number(data.today_total_uses) || 0,
          });
        }
      })
      .catch(() => {});
  };

  // Grading Standards & Physical Measurements (Layer 2B)
  const [gradingStandards, setGradingStandards] = useState(CORE_PRODUCE_STANDARDS);
  const [gradingMethodology, setGradingMethodology] = useState(DEFAULT_GRADING_METHODOLOGY);
  const [fruitProfiles, setFruitProfiles] = useState(FALLBACK_FRUIT_PROFILES);
  const [physicalEnabled, setPhysicalEnabled] = useState(false);
  const [fruitType, setFruitType] = useState('ca_chua');
  const [weightG, setWeightG] = useState('');
  const [lengthCm, setLengthCm] = useState('');
  const [widthCm, setWidthCm] = useState('');
  const [heightCm, setHeightCm] = useState('');

  useEffect(() => {
    let active = true;
    productsAPI
      .getCategories()
      .then(({ data }) => {
        if (active && Array.isArray(data?.categories) && data.categories.length > 0) {
          setCategories(data.categories);
          setCategory((prev) => (data.categories.includes(prev) ? prev : data.categories[0]));
        }
      })
      .catch(() => {});

    aiAPI
      .gradingStandards()
      .then(({ data }) => {
        if (!active) return;
        if (Array.isArray(data?.items) && data.items.length > 0) {
          setGradingStandards(data.items);
        }
        if (data?.methodology) {
          setGradingMethodology(data.methodology);
        }
      })
      .catch(() => {});

    aiAPI
      .fruitProfiles()
      .then(({ data }) => {
        if (active && Array.isArray(data?.items) && data.items.length > 0) {
          setFruitProfiles(data.items);
          setFruitType((prev) =>
            data.items.some((item) => item.code === prev) ? prev : data.items[0].code
          );
        }
      })
      .catch(() => {});

    sellersAPI
      .me()
      .then(({ data }) => {
        if (active && data) {
          setSellerTrust(data);
        }
      })
      .catch(() => {});

    aiAPI
      .models()
      .then(({ data }) => {
        if (!active || !data) return;
        if (Array.isArray(data.items) && data.items.length > 0) {
          setVisionModels(data.items);
          setSelectedModel(data.default_model || data.items[0].id);
        }
        setModelUsageSummary({
          total_uses_all_models: Number(data.total_uses_all_models) || 0,
          my_total_uses: Number(data.my_total_uses) || 0,
          today_total_uses: Number(data.today_total_uses) || 0,
        });
      })
      .catch(() => {});

    return () => {
      active = false;
      analysisRequestRef.current += 1;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const invalidateAnalysis = () => {
    analysisRequestRef.current += 1;
    setAnalysisResult(null);
    setScanError('');
    setScanState(imageFile ? 'ready' : 'empty');
  };

  const handleSelectVisionModel = (modelId) => {
    if (modelId !== selectedModel) {
      setSelectedModel(modelId);
      if (analysisResult) {
        invalidateAnalysis();
      }
    }
    setModelDropdownOpen(false);
    modelTriggerRef.current?.focus();
  };

  const applyCoreProduce = (profile) => {
    if (!profile?.code) return;
    const preset = QUICK_PRODUCE_DEFAULTS[profile.code];
    setFruitType(profile.code);
    setProductName(preset?.name || profile.name);
    const targetCategory = preset?.category || profile.category;
    if (targetCategory && categories.includes(targetCategory)) {
      setCategory(targetCategory);
    }
    if (preset?.description) {
      setDescription(preset.description);
    }
    if (preset?.origin && !user?.address) {
      setOrigin(preset.origin);
    }
    if (analysisResult) {
      invalidateAnalysis();
    }
  };

  const processSelectedFile = (file) => {
    if (!file) return;
    setScanError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      const msg = 'Vui lòng chọn ảnh định dạng PNG, JPG hoặc WebP.';
      setScanError(msg);
      toast.error(msg);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      const msg = 'Dung lượng ảnh tối đa 5 MB. Vui lòng nén hoặc chọn ảnh khác.';
      setScanError(msg);
      toast.error(msg);
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;

    setImageFile(file);
    analysisRequestRef.current += 1;
    setAnalysisResult(null);
    setPreviewUrl(nextUrl);
    setScanState('ready');
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    processSelectedFile(file);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    processSelectedFile(file);
  };

  const clearImage = () => {
    analysisRequestRef.current += 1;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = '';
    }
    setImageFile(null);
    setPreviewUrl('');
    setAnalysisResult(null);
    setScanError('');
    setScanState('empty');
  };

  const selectedProfile =
    fruitProfiles.find((item) => item.code === fruitType) || fruitProfiles[0] || null;

  const livePhysicalPreview = (() => {
    const w = Number(weightG);
    const l = Number(lengthCm);
    const wd = Number(widthCm);
    const h = Number(heightCm);
    const allFilled = [weightG, lengthCm, widthCm, heightCm].every((v) => String(v).trim() !== '');
    if (!allFilled || !Number.isFinite(w) || !Number.isFinite(l) || !Number.isFinite(wd) || !Number.isFinite(h)) {
      return null;
    }
    if (w <= 0 || l <= 0 || wd <= 0 || h <= 0) return null;
    const volumeCm3 = (Math.PI / 6) * l * wd * h;
    if (volumeCm3 <= 0) return null;
    const density = w / volumeCm3;

    let status = 'optimal';
    let label = 'Trong ngưỡng chuẩn (Đặc ruột / Đạt độ già)';
    let toneClass = 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]';
    if (selectedProfile) {
      const minD = Number(selectedProfile.density_min);
      const maxD = Number(selectedProfile.density_max);
      if (Number.isFinite(minD) && Number.isFinite(maxD)) {
        if (density < minD * 0.85 || density > maxD * 1.15) {
          status = 'outlier';
          label = 'Chênh lệch mạnh so với ngưỡng chuẩn — kiểm tra lại số đo';
          toneClass = 'border-red-300 bg-red-50 text-[#DC2626]';
        } else if (density < minD) {
          status = 'low';
          label = 'Thấp hơn ngưỡng chuẩn — lưu ý nguy cơ xốp ruột / mất nước';
          toneClass = 'border-amber-300 bg-amber-50 text-[#A16207]';
        } else if (density > maxD) {
          status = 'high';
          label = 'Cao hơn ngưỡng chuẩn — kiểm tra lại khối lượng hoặc kích thước';
          toneClass = 'border-amber-300 bg-amber-50 text-[#A16207]';
        }
      }
    }
    return {
      volumeCm3,
      density,
      status,
      label,
      toneClass,
    };
  })();

  const handleAnalyze = async () => {
    if (!imageFile) {
      const msg = 'Hãy tải ảnh nông sản lên trước khi phân tích AI.';
      setScanError(msg);
      toast.error(msg);
      return;
    }
    if (!productName.trim()) {
      const msg = 'Vui lòng nhập tên nông sản để AI đối chiếu tiêu chuẩn.';
      setScanError(msg);
      toast.error(msg);
      return;
    }

    let physicalPayload = null;
    if (physicalEnabled) {
      const rawValues = [weightG, lengthCm, widthCm, heightCm].map((v) => String(v).trim());
      const filledCount = rawValues.filter((v) => v !== '').length;
      if (filledCount > 0) {
        if (!fruitType || filledCount < 4) {
          const msg =
            'Bạn đang nhập dở thông số vật lý. Vui lòng chọn loại quả và nhập đủ khối lượng, dài, rộng, cao (hoặc tắt mục đo vật lý).';
          setScanError(msg);
          toast.error(msg);
          return;
        }
        const [w, l, wd, h] = rawValues.map(Number);
        if (![w, l, wd, h].every((n) => Number.isFinite(n) && n > 0)) {
          const msg = 'Khối lượng (g) và kích thước dài, rộng, cao (cm) phải là số dương lớn hơn 0.';
          setScanError(msg);
          toast.error(msg);
          return;
        }
        physicalPayload = {
          fruit_type: fruitType,
          weight_g: String(w),
          length_cm: String(l),
          width_cm: String(wd),
          height_cm: String(h),
        };
      }
    }

    setScanError('');
    setAnalysisResult(null);
    setScanState('analyzing');
    const requestId = ++analysisRequestRef.current;
    try {
      const formData = new FormData();
      formData.append('product_name', productName.trim());
      formData.append('category', category);
      formData.append('image', imageFile);
      if (selectedModel) {
        formData.append('model_version', selectedModel);
      }
      if (physicalPayload) {
        formData.append('fruit_type', physicalPayload.fruit_type);
        formData.append('weight_g', physicalPayload.weight_g);
        formData.append('length_cm', physicalPayload.length_cm);
        formData.append('width_cm', physicalPayload.width_cm);
        formData.append('height_cm', physicalPayload.height_cm);
      } else if (fruitType) {
        formData.append('fruit_type', fruitType);
      }
      const { data } = await aiAPI.analyzeImage(formData);
      if (requestId !== analysisRequestRef.current) return;
      if (data.model_used === 'demo') {
        const msg = 'Kết quả mô phỏng không dùng để kiểm định. Vui lòng liên hệ quản trị viên cấu hình AI và phân tích lại.';
        setScanError(msg);
        setScanState('ready');
        toast.error(msg);
        return;
      }
      if (data.seller_trust) {
        setSellerTrust((prev) => ({ ...(prev || {}), ...data.seller_trust }));
      }
      const analysis = normalizeAIApproval(data);
      const blockedReason =
        typeof data.auto_approval_blocked_reason === 'string' && data.auto_approval_blocked_reason.trim()
          ? data.auto_approval_blocked_reason.trim()
          : null;
      const effectiveAutoApproved = Boolean(analysis.auto_approved && !blockedReason);
      setAnalysisResult({
        ...analysis,
        auto_approved: effectiveAutoApproved,
        needs_review: !effectiveAutoApproved,
        auto_approval_blocked_reason: blockedReason,
        confidence_score: Math.round((Number(data.confidence) || 0) * 100),
      });
      setScanState('done');
      refreshVisionModels(true);
      if (isRejectedQualityResult(analysis)) {
        toast.error(
          'Lô nông sản thuộc nhóm Hàng loại bỏ — hệ thống chặn niêm yết. Vui lòng chụp ảnh lô khác.'
        );
      } else if (blockedReason) {
        toast.error(blockedReason);
      } else {
        toast.success(
          effectiveAutoApproved
            ? 'Đã tự động duyệt: độ tươi từ 75/100 và đạt Loại 1 hoặc Loại 2. Bạn có thể đăng bán ngay.'
            : 'Đã lưu kết quả phân tích. Lô thuộc nhóm Hàng chế biến hoặc cần hậu kiểm — hãy gửi hồ sơ xét duyệt.'
        );
      }
    } catch (err) {
      if (requestId !== analysisRequestRef.current) return;
      const msg = extractError(err, 'Không thể phân tích ảnh. Vui lòng thử lại.');
      setScanError(msg);
      setScanState('ready');
      toast.error(msg);
    }
  };

  const handlePublish = async () => {
    if (isRejectedQualityResult(analysisResult)) {
      const msg =
        'Lô nông sản thuộc nhóm Hàng loại bỏ (hư hỏng / nấm mốc / mất an toàn) — hệ thống chặn niêm yết và không nhận hồ sơ. Vui lòng loại bỏ lô hỏng và chụp ảnh lô khác.';
      setScanError(msg);
      toast.error(msg);
      return;
    }
    if (scanState !== 'done' || !analysisResult?.id || analysisResult.model_used === 'demo') {
      toast.error('Vui lòng hoàn thành kiểm định AI trước khi niêm yết.');
      return;
    }
    if (!productName.trim()) {
      toast.error('Tên nông sản không được để trống.');
      return;
    }
    setPublishing(true);
    setScanError('');
    try {
      const payload = {
        name: productName.trim(),
        category,
        price: Number(price) || 0,
        unit: 'kg',
        stock_quantity: Math.max(0, Math.round(Number(quantity) || 0)),
        origin: origin.trim(),
        ai_result_id: analysisResult.id,
        description: `${description.trim()}${harvestDate ? ` (${harvestDate})` : ''}`.trim(),
      };

      const { data } = await productsAPI.create(payload);
      toast.success(data.status === 'published'
        ? 'Sản phẩm đã được tự động duyệt và đăng bán'
        : 'Đã gửi hồ sơ sản phẩm chờ xét duyệt');
      navigate('/seller/products');
    } catch (err) {
      const msg = extractError(err, 'Không thể niêm yết nông sản');
      setScanError(msg);
      toast.error(msg);
    } finally {
      setPublishing(false);
    }
  };

  const freshnessScore = Number(analysisResult?.freshness_score ?? 0);
  const confidenceScore = Number(analysisResult?.confidence_score ?? 0);
  const normalizedAnalysis = analysisResult ? normalizeAIApproval(analysisResult) : null;
  const isRejectedQuality = isRejectedQualityResult(normalizedAnalysis);
  const canonicalGrade = normalizeQualityGrade(analysisResult?.quality_grade);
  const blockedReason = analysisResult?.auto_approval_blocked_reason || null;
  const autoApproved = Boolean(
    normalizedAnalysis && !isRejectedQuality && normalizedAnalysis.auto_approved && !blockedReason
  );
  const isAutoApproveRevoked = Boolean(sellerTrust?.ai_auto_approve_revoked);
  const submitLabel = isRejectedQuality
    ? 'Đã chặn niêm yết'
    : autoApproved
      ? 'Đăng bán ngay'
      : 'Gửi hồ sơ xét duyệt';
  const canSubmit = scanState === 'done' && !publishing && !isRejectedQuality;

  return (
    <section className="max-w-[1400px] mx-auto w-full space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D]">
      {/* Page Heading */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#BBF7D0]">
        <div>
          <h1 className="font-['Lora',serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            Đăng bán &amp; Thẩm định AI Vision
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Tải ảnh nông sản thực tế để AI chấm độ tươi, phân hạng chất lượng và đính kèm chứng thư niêm yết.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#15803D] self-start sm:self-auto">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          Chuẩn kiểm định AgriXanh AI
        </div>
      </header>

      {/* Auto-Approval Revoked Alert Banner */}
      {isAutoApproveRevoked && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-[#FEF2F2] p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-red-300 bg-white text-[#DC2626]">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <strong className="font-['Lora',Georgia,serif] text-sm sm:text-base font-bold text-[#DC2626] block">
                  Quyền tự động duyệt AI của nhà vườn đang bị tạm khóa
                </strong>
                <p className="text-xs text-[#991B1B] leading-relaxed">
                  {sellerTrust.ai_auto_approve_revoked_reason ||
                    'Hệ thống tạm khóa quyền tự duyệt AI do ghi nhận vi phạm giao nông sản không đúng hạng cam kết.'}
                </p>
                <p className="text-xs font-semibold text-[#92400E]">
                  Lưu ý: Mọi sản phẩm mới (kể cả đạt Loại 1 hoặc Loại 2) đều phải chuyển qua Quản trị viên kiểm duyệt thủ công trước khi mở bán.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-bold text-[#14532D] tabular-nums">
                Uy tín:{' '}
                <strong className="text-[#DC2626]">
                  {Number(sellerTrust.trust_score ?? 100)}/100
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-[#A16207] tabular-nums">
                Sai hạng: {Number(sellerTrust.mismatch_strikes ?? 0)} vụ
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 3-Step Sequence Bar */}
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { step: 1, title: 'Thông tin nông sản', active: true, done: scanState === 'done' },
          {
            step: 2,
            title: 'Chụp & Thẩm định AI Vision',
            active: scanState !== 'empty',
            done: scanState === 'done',
          },
          { step: 3, title: 'Xét duyệt & Niêm yết', active: scanState === 'done', done: false },
        ].map((item) => (
          <li
            key={item.step}
            className={`rounded-xl border px-4 py-3 flex items-center gap-3 text-xs font-semibold transition-colors ${
              item.done
                ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]'
                : item.active
                  ? 'bg-white border-[#15803D] text-[#14532D]'
                  : 'bg-white/70 border-[#BBF7D0] text-[#475569]'
            }`}
          >
            <span
              className={`w-6 h-6 rounded-full grid place-items-center text-xs font-bold shrink-0 ${
                item.done || item.active
                  ? 'bg-[#15803D] text-white'
                  : 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#475569]'
              }`}
            >
              {item.done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : item.step}
            </span>
            <span>{item.title}</span>
          </li>
        ))}
      </ol>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Product Form (6 cols) */}
        <div className="lg:col-span-6 rounded-xl border border-[#BBF7D0] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 pb-3.5 border-b border-[#DCFCE7]">
            <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center shrink-0">
              <Leaf className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-['Lora',serif] text-base font-bold text-[#14532D]">
                Hồ sơ nông sản niêm yết
              </h2>
              <p className="text-xs text-[#475569]">
                Thông tin canh tác rõ ràng giúp người mua tin tưởng đặt hàng nhanh hơn
              </p>
            </div>
          </div>

          {/* Quick Select 6 Core Produce Standards */}
          <div className="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/60 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#14532D]">
                Chọn nhanh 6 nông sản chủ lực
              </span>
              <button
                type="button"
                onClick={() =>
                  standardsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] rounded"
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đối chiếu chuẩn 4 hạng</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {gradingStandards.map((profile) => {
                const isSelected = fruitType === profile.code;
                return (
                  <button
                    key={profile.code}
                    type="button"
                    onClick={() => applyCoreProduce(profile)}
                    className={`cursor-pointer inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] whitespace-nowrap ${
                      isSelected
                        ? 'border-[#15803D] bg-[#15803D] text-white shadow-xs'
                        : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#DCFCE7]/60'
                    }`}
                  >
                    <span>{getShortProduceLabel(profile)}</span>
                    {profile.code === 'khoai_tay' && (
                      <ShieldAlert
                        className={`h-3 w-3 shrink-0 ${isSelected ? 'text-amber-200' : 'text-[#DC2626]'}`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ai-prod-name" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                Tên nông sản
              </label>
              <input
                id="ai-prod-name"
                type="text"
                value={productName}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setProductName(nextName);
                  const detectedCode = detectProduceCodeFromName(nextName);
                  if (detectedCode && fruitProfiles.some((item) => item.code === detectedCode)) {
                    setFruitType(detectedCode);
                  }
                  invalidateAnalysis();
                }}
                placeholder="Ví dụ: Cà chua chín mọng Đà Lạt"
                className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/15"
              />
            </div>

            <div>
              <label htmlFor="ai-prod-cat" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                Danh mục
              </label>
              <select
                id="ai-prod-cat"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  invalidateAnalysis();
                }}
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
              <label htmlFor="ai-prod-price" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                Đơn giá (VND / kg)
              </label>
              <input
                id="ai-prod-price"
                type="number"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
              />
            </div>

            <div>
              <label htmlFor="ai-prod-qty" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                Sản lượng thu hoạch (kg)
              </label>
              <input
                id="ai-prod-qty"
                type="number"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="ai-prod-desc" className="text-xs font-semibold text-[#14532D]">
                Mô tả chất lượng &amp; phương pháp canh tác
              </label>
              <span className="text-[11px] text-[#475569] tabular-nums">
                {description.length}/500
              </span>
            </div>
            <textarea
              id="ai-prod-desc"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] leading-relaxed focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ai-prod-origin" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                Nhà vườn / Vùng trồng
              </label>
              <input
                id="ai-prod-origin"
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
              />
            </div>

            <div>
              <label htmlFor="ai-prod-harvest" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                Thời điểm thu hoạch
              </label>
              <select
                id="ai-prod-harvest"
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                className="cursor-pointer w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-white text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
              >
                <option>Hôm nay (Thu hoạch sớm)</option>
                <option>Hôm qua (Bảo quản lạnh)</option>
                <option>Đặt trước 24 giờ</option>
              </select>
            </div>
          </div>

          {/* Optional Physical Measurements (Layer 2B) */}
          <div className="pt-2 border-t border-[#DCFCE7]">
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/55 overflow-hidden">
              <button
                type="button"
                aria-expanded={physicalEnabled}
                onClick={() => {
                  setPhysicalEnabled((prev) => !prev);
                  if (analysisResult) invalidateAnalysis();
                }}
                className="cursor-pointer w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors duration-150 hover:bg-[#DCFCE7]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#15803D]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white border border-[#BBF7D0] text-[#15803D]">
                    <Scale className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-xs sm:text-sm font-bold text-[#14532D]">
                      Thông số vật lý mẫu quả (Tùy chọn)
                    </span>
                    <span className="block text-[11px] text-[#475569]">
                      Tăng độ chính xác đánh giá ruột quả bằng thể tích ellipsoid &amp; tỷ trọng g/cm³
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      physicalEnabled
                        ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
                        : 'border-[#BBF7D0] bg-white text-[#475569]'
                    }`}
                  >
                    {physicalEnabled ? 'Đang bật' : 'Tắt'}
                  </span>
                  {physicalEnabled ? (
                    <ChevronUp className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                  )}
                </div>
              </button>

              {physicalEnabled && (
                <div className="p-4 pt-3 border-t border-[#DCFCE7] bg-white space-y-3.5">
                  <div>
                    <label htmlFor="ai-fruit-type" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                      Hồ sơ loại quả đối chiếu tỷ trọng
                    </label>
                    <select
                      id="ai-fruit-type"
                      value={fruitType}
                      onChange={(e) => {
                        setFruitType(e.target.value);
                        if (analysisResult) invalidateAnalysis();
                      }}
                      className="cursor-pointer w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-white text-sm text-[#14532D] focus:outline-none focus:border-[#15803D] focus-visible:ring-2 focus-visible:ring-[#15803D]/20"
                    >
                      {fruitProfiles.map((profile) => (
                        <option key={profile.code} value={profile.code}>
                          {profile.name}
                          {profile.density_min != null && profile.density_max != null
                            ? ` (Chuẩn ${profile.density_min}–${profile.density_max} g/cm³)`
                            : ''}
                        </option>
                      ))}
                    </select>
                    {selectedProfile?.internal_note && (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[#475569]">
                        {selectedProfile.internal_note}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label htmlFor="ai-weight-g" className="block text-xs font-semibold text-[#14532D] mb-1">
                        Khối lượng (g)
                      </label>
                      <input
                        id="ai-weight-g"
                        type="number"
                        min="1"
                        step="any"
                        inputMode="decimal"
                        value={weightG}
                        onChange={(e) => {
                          setWeightG(e.target.value);
                          if (analysisResult) invalidateAnalysis();
                        }}
                        placeholder={
                          Array.isArray(selectedProfile?.typical_weight_g)
                            ? `${selectedProfile.typical_weight_g[0]}–${selectedProfile.typical_weight_g[1]}`
                            : 'VD: 150'
                        }
                        className="w-full h-10 px-2.5 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D] focus-visible:ring-2 focus-visible:ring-[#15803D]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="ai-length-cm" className="block text-xs font-semibold text-[#14532D] mb-1">
                        Dài L (cm)
                      </label>
                      <input
                        id="ai-length-cm"
                        type="number"
                        min="0.1"
                        step="0.1"
                        inputMode="decimal"
                        value={lengthCm}
                        onChange={(e) => {
                          setLengthCm(e.target.value);
                          if (analysisResult) invalidateAnalysis();
                        }}
                        placeholder={
                          Array.isArray(selectedProfile?.typical_dimensions_cm?.length)
                            ? `${selectedProfile.typical_dimensions_cm.length[0]}–${selectedProfile.typical_dimensions_cm.length[1]}`
                            : 'VD: 7.0'
                        }
                        className="w-full h-10 px-2.5 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D] focus-visible:ring-2 focus-visible:ring-[#15803D]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="ai-width-cm" className="block text-xs font-semibold text-[#14532D] mb-1">
                        Rộng W (cm)
                      </label>
                      <input
                        id="ai-width-cm"
                        type="number"
                        min="0.1"
                        step="0.1"
                        inputMode="decimal"
                        value={widthCm}
                        onChange={(e) => {
                          setWidthCm(e.target.value);
                          if (analysisResult) invalidateAnalysis();
                        }}
                        placeholder={
                          Array.isArray(selectedProfile?.typical_dimensions_cm?.width)
                            ? `${selectedProfile.typical_dimensions_cm.width[0]}–${selectedProfile.typical_dimensions_cm.width[1]}`
                            : 'VD: 6.5'
                        }
                        className="w-full h-10 px-2.5 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D] focus-visible:ring-2 focus-visible:ring-[#15803D]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="ai-height-cm" className="block text-xs font-semibold text-[#14532D] mb-1">
                        Cao H (cm)
                      </label>
                      <input
                        id="ai-height-cm"
                        type="number"
                        min="0.1"
                        step="0.1"
                        inputMode="decimal"
                        value={heightCm}
                        onChange={(e) => {
                          setHeightCm(e.target.value);
                          if (analysisResult) invalidateAnalysis();
                        }}
                        placeholder={
                          Array.isArray(selectedProfile?.typical_dimensions_cm?.height)
                            ? `${selectedProfile.typical_dimensions_cm.height[0]}–${selectedProfile.typical_dimensions_cm.height[1]}`
                            : 'VD: 6.0'
                        }
                        className="w-full h-10 px-2.5 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D] focus-visible:ring-2 focus-visible:ring-[#15803D]/20"
                      />
                    </div>
                  </div>

                  {/* Live Ellipsoid Volume & Density Preview */}
                  {livePhysicalPreview ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`rounded-xl border p-3 space-y-2 text-xs ${livePhysicalPreview.toneClass}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold">
                          <Ruler className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Ước tính nhanh trước khi gửi AI
                        </span>
                        {selectedProfile?.density_min != null && selectedProfile?.density_max != null && (
                          <span className="font-mono text-[11px] tabular-nums">
                            Ngưỡng chuẩn: {selectedProfile.density_min}–{selectedProfile.density_max} g/cm³
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-white/80 px-2.5 py-1.5 border border-current/15">
                          <span className="block text-[11px] text-[#475569]">Thể tích V = (π/6)·L·W·H</span>
                          <strong className="font-['Lora',Georgia,serif] text-sm font-bold tabular-nums text-[#14532D]">
                            {livePhysicalPreview.volumeCm3.toFixed(1)} cm³
                          </strong>
                        </div>
                        <div className="rounded-lg bg-white/80 px-2.5 py-1.5 border border-current/15">
                          <span className="block text-[11px] text-[#475569]">Tỷ trọng ước tính</span>
                          <strong className="font-['Lora',Georgia,serif] text-sm font-bold tabular-nums">
                            {livePhysicalPreview.density.toFixed(3)} g/cm³
                          </strong>
                        </div>
                      </div>
                      <p className="font-semibold leading-relaxed">{livePhysicalPreview.label}</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-[#BBF7D0] bg-[#F0FDF4]/60 px-3 py-2 text-[11px] text-[#475569]">
                      Nhập đủ 4 số đo (khối lượng và Dài × Rộng × Cao) để xem trước thể tích ellipsoid và tỷ trọng g/cm³ ngay tại đây.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: AI Vision Dropzone & Analysis Panel (6 cols) */}
        <div className="lg:col-span-6 rounded-xl border border-[#BBF7D0] bg-white overflow-visible">
          <div className="rounded-t-xl px-5 py-4 border-b border-[#DCFCE7] bg-[#F0FDF4]/60 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#15803D] text-white grid place-items-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-['Lora',serif] text-base font-bold text-[#14532D]">
                  Thẩm định hình ảnh AI Vision
                </h2>
                <p className="text-xs text-[#475569]">
                  Đánh giá màu sắc, hình dáng, bề mặt và độ tươi tự động
                </p>
              </div>
            </div>
            {scanState === 'done' && (
              isRejectedQuality ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-300 bg-[#FEF2F2] text-xs font-bold text-[#DC2626] whitespace-nowrap">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" />
                  Chặn niêm yết
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#86EFAC] bg-[#DCFCE7] text-xs font-semibold text-[#14532D] whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  Đã chấm điểm
                </span>
              )
            )}
          </div>

          <div className="p-5 space-y-4">
            {/* Gemini Vision Model Selector & Usage Tracking */}
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                <div className="min-w-0 space-y-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                    <span className="text-xs font-bold text-[#14532D] leading-snug">
                      Chọn mô hình AI Vision &amp; Lượt sử dụng
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-white px-2 py-0.5 text-[#14532D] whitespace-nowrap">
                      <BarChart3 className="w-3 h-3 text-[#15803D] shrink-0" aria-hidden="true" />
                      Tổng: {modelUsageSummary.total_uses_all_models} lượt
                    </span>
                    <span className="rounded-md border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 text-[#14532D] whitespace-nowrap">
                      Hôm nay: {modelUsageSummary.today_total_uses}
                    </span>
                    <span className="rounded-md border border-[#BBF7D0] bg-white px-2 py-0.5 text-[#15803D] whitespace-nowrap">
                      Của bạn: {modelUsageSummary.my_total_uses}
                    </span>
                  </div>
                </div>

                {/* Compact Accessible Model Selector Dropdown */}
                <div
                  ref={modelDropdownRef}
                  className="relative w-full sm:w-auto sm:min-w-[220px] sm:max-w-[255px] shrink-0"
                >
                  <button
                    ref={modelTriggerRef}
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={modelDropdownOpen}
                    aria-controls="vision-model-listbox"
                    aria-label={`Chọn mô hình AI Vision, đang chọn ${activeVisionModel.name}`}
                    onClick={() => setModelDropdownOpen((prev) => !prev)}
                    onKeyDown={(e) => {
                      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !modelDropdownOpen) {
                        e.preventDefault();
                        setModelDropdownOpen(true);
                      }
                    }}
                    className={`cursor-pointer w-full rounded-xl border px-3 py-2 text-left transition-colors duration-200 flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                      modelDropdownOpen
                        ? 'border-[#15803D] bg-white ring-1 ring-[#15803D]/25 shadow-xs'
                        : 'border-[#BBF7D0] bg-white hover:border-[#15803D]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-bold text-[#14532D] truncate">
                          {activeVisionModel.name}
                        </span>
                        {activeVisionModel.is_default && (
                          <span className="rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-bold text-[#15803D] whitespace-nowrap shrink-0">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <span className="block text-[11px] font-semibold text-[#15803D] tabular-nums mt-0.5 truncate">
                        {Number(activeVisionModel.total_uses || 0)} lượt
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-[#15803D] shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                        modelDropdownOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {modelDropdownOpen && (
                    <ul
                      id="vision-model-listbox"
                      role="listbox"
                      aria-label="Danh sách mô hình Gemini Vision"
                      className="absolute right-0 z-30 mt-1.5 w-full sm:w-[340px] max-w-[calc(100vw-2.5rem)] rounded-xl border border-[#BBF7D0] bg-white p-1.5 shadow-lg space-y-1"
                    >
                      {visionModels.map((model, index) => {
                        const isActive = selectedModel === model.id;
                        return (
                          <li key={model.id} role="none">
                            <button
                              type="button"
                              role="option"
                              aria-selected={isActive}
                              onClick={() => handleSelectVisionModel(model.id)}
                              onKeyDown={(e) => {
                                const options =
                                  e.currentTarget
                                    .closest('[role="listbox"]')
                                    ?.querySelectorAll('[role="option"]');
                                if (!options || options.length === 0) return;
                                if (e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  options[(index + 1) % options.length]?.focus();
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  options[(index - 1 + options.length) % options.length]?.focus();
                                } else if (e.key === 'Home') {
                                  e.preventDefault();
                                  options[0]?.focus();
                                } else if (e.key === 'End') {
                                  e.preventDefault();
                                  options[options.length - 1]?.focus();
                                }
                              }}
                              className={`cursor-pointer w-full rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                                isActive
                                  ? 'border-[#86EFAC] bg-[#F0FDF4]'
                                  : 'border-transparent bg-white hover:bg-[#F0FDF4]/60'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-xs font-bold text-[#14532D] truncate">
                                      {model.name}
                                    </span>
                                    {model.is_default && (
                                      <span className="rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-bold text-[#15803D] whitespace-nowrap shrink-0">
                                        Mặc định
                                      </span>
                                    )}
                                  </div>
                                  <span className="block font-mono text-[10px] text-[#475569] truncate mt-0.5">
                                    {model.id}
                                  </span>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold tabular-nums">
                                    <span className="text-[#15803D] whitespace-nowrap">
                                      {Number(model.total_uses || 0)} lượt
                                    </span>
                                    <span className="text-[#475569] whitespace-nowrap">
                                      Bạn: {Number(model.my_uses || 0)} · Hôm nay: {Number(model.today_uses || 0)}
                                    </span>
                                  </div>
                                </div>
                                <span
                                  className="w-4 h-4 mt-0.5 shrink-0 grid place-items-center"
                                  aria-hidden="true"
                                >
                                  {isActive && <Check className="w-4 h-4 text-[#15803D]" />}
                                </span>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              <div className="border-t border-[#DCFCE7] pt-2 text-[11px] text-[#475569] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums leading-snug">
                <span>Đang chọn:</span>
                <strong className="font-semibold text-[#14532D]">{activeVisionModel.name}</strong>
                <span className="font-mono text-[10px] text-[#475569]">({activeVisionModel.id})</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#15803D]">
                  {Number(activeVisionModel.total_uses || 0)} lượt dùng
                </span>
                <span aria-hidden="true">·</span>
                <span>Bạn: {Number(activeVisionModel.my_uses || 0)}</span>
                <span aria-hidden="true">·</span>
                <span>Hôm nay: {Number(activeVisionModel.today_uses || 0)}</span>
              </div>
            </div>

            {scanError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{scanError}</span>
              </div>
            )}

            {/* Empty Drag & Drop Zone */}
            {scanState === 'empty' && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors duration-200 ${
                  dragActive
                    ? 'border-[#15803D] bg-[#DCFCE7]/60'
                    : 'border-[#BBF7D0] bg-[#F0FDF4]/60 hover:border-[#15803D]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                  id="ai-image-upload"
                />
                <div className="w-14 h-14 rounded-2xl bg-white border border-[#BBF7D0] text-[#15803D] grid place-items-center mx-auto mb-3 shadow-xs">
                  <Camera className="w-7 h-7" aria-hidden="true" />
                </div>
                <h3 className="font-['Lora',serif] text-base font-bold text-[#14532D]">
                  Kéo thả ảnh nông sản vào đây
                </h3>
                <p className="text-xs text-[#475569] max-w-xs mx-auto mt-1.5 leading-relaxed">
                  Chụp rõ bề mặt, cuống và màu sắc tự nhiên dưới ánh sáng đều (PNG, JPG, WebP tối đa 5 MB).
                </p>
                <div className="mt-4">
                  <label
                    htmlFor="ai-image-upload"
                    className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    Chọn ảnh từ thiết bị
                  </label>
                </div>

                <div className="mt-6 pt-4 border-t border-[#BBF7D0] grid grid-cols-3 gap-2 text-xs text-[#475569]">
                  <span className="inline-flex items-center justify-center gap-1">
                    <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" /> Đủ ánh sáng
                  </span>
                  <span className="inline-flex items-center justify-center gap-1">
                    <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" /> Rõ mặt quả
                  </span>
                  <span className="inline-flex items-center justify-center gap-1">
                    <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" /> Không bộ lọc
                  </span>
                </div>
              </div>
            )}

            {/* Uploading Preview */}
            {scanState === 'uploading' && (
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-6 text-center space-y-3" role="status">
                <div className="w-44 h-32 mx-auto rounded-xl overflow-hidden border border-[#BBF7D0] relative">
                  <img src={previewUrl} alt="Ảnh đang tải lên" className="w-full h-full object-cover" />
                </div>
                <strong className="block text-sm font-semibold text-[#14532D]">
                  Đang chuẩn bị ảnh kiểm định…
                </strong>
                <div className="w-56 h-1.5 mx-auto rounded-full bg-[#DCFCE7] overflow-hidden">
                  <div className="h-full bg-[#15803D] w-3/4 transition-all duration-500" />
                </div>
              </div>
            )}

            {/* Ready to Analyze */}
            {scanState === 'ready' && (
              <div className="space-y-4">
                <div className="relative h-56 rounded-xl overflow-hidden border border-[#BBF7D0] bg-[#F0FDF4]">
                  <img src={previewUrl} alt="Ảnh nông sản sẵn sàng kiểm định" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={clearImage}
                    aria-label="Xóa ảnh để chọn lại"
                    className="cursor-pointer absolute top-2.5 right-2.5 w-8 h-8 rounded-lg bg-white/95 border border-[#BBF7D0] text-[#14532D] grid place-items-center hover:bg-red-50 hover:text-[#DC2626] transition-colors"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 border border-[#BBF7D0] text-xs font-semibold text-[#15803D]">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {imageFile?.name || 'Ảnh đã sẵn sàng'}
                  </div>
                </div>

                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 flex items-start gap-3">
                  <Eye className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs">
                    <strong className="block text-[#14532D] font-semibold">
                      Sẵn sàng chấm điểm AI Vision
                    </strong>
                    <span className="text-[#475569] block mt-0.5">
                      Hệ thống sẽ phân tích độ đồng đều màu sắc, khuyết tật bề mặt và gợi ý bảo quản cho{' '}
                      <strong className="text-[#14532D]">{productName || 'nông sản'}</strong>.
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="cursor-pointer px-4 py-2.5 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
                  >
                    Đổi ảnh khác
                  </button>
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    className="cursor-pointer flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Phân tích với AI Vision
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            )}

            {/* Analyzing */}
            {scanState === 'analyzing' && (
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-6 text-center space-y-4" role="status">
                <div className="relative w-64 h-44 mx-auto rounded-xl overflow-hidden border-2 border-[#15803D]">
                  <img src={previewUrl} alt="Đang quét ảnh" className="w-full h-full object-cover opacity-90" />
                  <div className="scan-line" />
                  <div className="focus-corner c1" />
                  <div className="focus-corner c2" />
                  <div className="focus-corner c3" />
                  <div className="focus-corner c4" />
                </div>
                <div className="space-y-1">
                  <strong className="font-['Lora',serif] text-base font-bold text-[#14532D] block">
                    AI Vision đang thẩm định chất lượng…
                  </strong>
                  <p className="text-xs text-[#475569]">
                    Đang kiểm tra nội dung ảnh và đánh giá ngoại quan nông sản
                  </p>
                </div>
              </div>
            )}

            {/* Analysis Result */}
            {scanState === 'done' && analysisResult && (
              <div className="space-y-4">
                <div
                  className={`flex items-center gap-3.5 p-3.5 rounded-xl border ${
                    isRejectedQuality
                      ? 'border-red-300 bg-[#FEF2F2]'
                      : canonicalGrade === 'Hàng chế biến'
                        ? 'border-amber-300 bg-[#FEF3C7]/45'
                        : 'border-[#BBF7D0] bg-[#F0FDF4]'
                  }`}
                >
                  <img
                    src={previewUrl}
                    alt={productName}
                    className={`w-20 h-20 rounded-lg object-cover border shrink-0 ${
                      isRejectedQuality ? 'border-red-300' : 'border-[#BBF7D0]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <span
                      className={`text-xs font-semibold block ${
                        isRejectedQuality ? 'text-[#991B1B]' : 'text-[#475569]'
                      }`}
                    >
                      {isRejectedQuality
                        ? 'Kết quả phân hạng AI · Không đạt chuẩn thương phẩm'
                        : autoApproved
                          ? 'Đã tự động duyệt · Có thể đăng bán'
                          : 'Kết quả phân hạng AI · Cần xét duyệt hồ sơ'}
                    </span>
                    <strong
                      className={`font-['Lora',serif] text-xl font-bold block mt-0.5 ${
                        isRejectedQuality
                          ? 'text-[#DC2626]'
                          : canonicalGrade === 'Hàng chế biến'
                            ? 'text-[#A16207]'
                            : 'text-[#15803D]'
                      }`}
                    >
                      {analysisResult.quality_grade || 'Chưa xác định hạng'}
                    </strong>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#BBF7D0] text-[#14532D]">
                        Mô hình: {analysisResult.model_used || 'AgriXanh Vision'}
                      </span>
                      {isRejectedQuality ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-red-300 text-[#DC2626] whitespace-nowrap">
                          <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
                          Chặn niêm yết · Không nhận hồ sơ
                        </span>
                      ) : (
                        analysisResult.needs_review && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FEF3C7] border border-amber-300 text-[#A16207] whitespace-nowrap">
                            Cần gửi hồ sơ xét duyệt
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>

                {isRejectedQuality ? (
                  <div
                    role="alert"
                    className="rounded-xl border-2 border-red-300 bg-[#FEF2F2] p-4 space-y-3 text-xs text-[#991B1B]"
                  >
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="space-y-1">
                        <strong className="font-['Lora',serif] text-sm font-bold text-[#DC2626] block">
                          Hệ thống chặn niêm yết lô Hàng loại bỏ
                        </strong>
                        <p className="leading-relaxed">
                          Lô nông sản thuộc nhóm Hàng loại bỏ (hư hỏng / nấm mốc / mất an toàn) — hệ thống chặn niêm yết và không nhận hồ sơ. Vui lòng loại bỏ lô hỏng và chụp ảnh lô khác.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                      <button
                        type="button"
                        onClick={clearImage}
                        className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-1"
                      >
                        <Camera className="w-4 h-4" aria-hidden="true" />
                        Chụp / Tải ảnh lô khác
                      </button>
                    </div>
                  </div>
                ) : blockedReason ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-300 bg-red-50/80 px-3.5 py-3 text-xs text-[#991B1B] flex items-start gap-2.5 leading-relaxed"
                  >
                    <Lock className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-0.5">
                      <strong className="block font-bold text-[#DC2626]">
                        Không áp dụng tự động duyệt AI cho nhà vườn này
                      </strong>
                      <p>{blockedReason}</p>
                    </div>
                  </div>
                ) : (
                  <p
                    className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${
                      autoApproved
                        ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]'
                        : 'border-amber-200 bg-[#FEF3C7]/60 text-[#92400E]'
                    }`}
                    role="status"
                  >
                    {autoApproved
                      ? 'Đủ điều kiện tự duyệt: độ tươi ≥ 75/100 và đạt Loại 1 hoặc Loại 2. Nhấn Đăng bán ngay để mở bán sản phẩm.'
                      : 'Lô nông sản thuộc nhóm Hàng chế biến hoặc chưa đủ điều kiện tự duyệt. Hãy gửi hồ sơ để quản trị viên xét duyệt trước khi đăng bán.'}
                  </p>
                )}

                {/* Freshness & Confidence Bars */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#BBF7D0] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#475569]">Điểm độ tươi</span>
                      <strong
                        className={`font-['Lora',serif] text-base font-bold tabular-nums ${
                          isRejectedQuality || freshnessScore < 55
                            ? 'text-[#DC2626]'
                            : freshnessScore < 75
                              ? 'text-[#A16207]'
                              : 'text-[#15803D]'
                        }`}
                      >
                        {freshnessScore}/100
                      </strong>
                    </div>
                    <div className="h-2 rounded-full bg-[#F0FDF4] border border-[#DCFCE7] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isRejectedQuality || freshnessScore < 55
                            ? 'bg-[#DC2626]'
                            : freshnessScore < 75
                              ? 'bg-[#A16207]'
                              : 'bg-[#22C55E]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, freshnessScore))}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#BBF7D0] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#475569]">Độ tin cậy AI</span>
                      <strong className="font-['Lora',serif] text-base font-bold text-[#A16207] tabular-nums">
                        {confidenceScore}%
                      </strong>
                    </div>
                    <div className="h-2 rounded-full bg-amber-50 border border-amber-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#A16207]"
                        style={{ width: `${Math.min(100, Math.max(0, confidenceScore))}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Hybrid Explainable AI 4-Layer Result Panel */}
                <HybridAIResultPanel result={analysisResult} predictionId={analysisResult.id} />

                {/* Botanical Breakdown */}
                <dl className="rounded-xl border border-[#DCFCE7] divide-y divide-[#DCFCE7] text-xs">
                  <div className="p-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <dt className="font-semibold text-[#475569] shrink-0">Bề mặt &amp; Vỏ</dt>
                    <dd className="text-[#14532D] font-medium sm:text-right">
                      {analysisResult.surface_condition || 'Chưa có đánh giá'}
                    </dd>
                  </div>
                  <div className="p-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <dt className="font-semibold text-[#475569] shrink-0">Màu sắc &amp; Độ chín</dt>
                    <dd className="text-[#14532D] font-medium sm:text-right">
                      {analysisResult.color_assessment || 'Chưa có đánh giá'}
                    </dd>
                  </div>
                  <div className="p-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <dt className="font-semibold text-[#475569] shrink-0">Hình dáng &amp; Kích cỡ</dt>
                    <dd className="text-[#14532D] font-medium sm:text-right">
                      {analysisResult.shape_assessment || 'Chưa có đánh giá'}
                    </dd>
                  </div>
                </dl>

                {Array.isArray(analysisResult.recommendations) && analysisResult.recommendations.length > 0 && (
                  <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 space-y-1.5">
                    <strong className="text-xs font-semibold text-[#15803D] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      Khuyến nghị bảo quản &amp; đóng gói
                    </strong>
                    <ul className="list-disc pl-5 text-xs text-[#14532D] space-y-0.5">
                      {analysisResult.recommendations.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {isRejectedQuality ? (
                    <button
                      type="button"
                      onClick={clearImage}
                      className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      Chụp / Tải ảnh lô khác
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={invalidateAnalysis}
                      className="cursor-pointer text-xs font-semibold text-[#15803D] hover:underline underline-offset-4"
                    >
                      Chạy lại kiểm định hoặc đổi ảnh
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={publishing || isRejectedQuality}
                    aria-disabled={publishing || isRejectedQuality}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                      isRejectedQuality
                        ? 'bg-red-100 text-[#991B1B] border border-red-200 opacity-60 cursor-not-allowed'
                        : 'cursor-pointer bg-[#A16207] hover:bg-[#854D0E] text-white disabled:opacity-50 disabled:cursor-not-allowed'
                    }`}
                  >
                    {isRejectedQuality ? (
                      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                    )}
                    {publishing ? 'Đang xử lý…' : submitLabel}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Interactive Grading Standards Reference Table */}
      <div ref={standardsSectionRef}>
        <ProduceGradingTable
          standards={gradingStandards}
          methodology={gradingMethodology}
          selectedCode={fruitType}
          onSelectProduce={applyCoreProduce}
          collapsible
          defaultOpen
          title="Bảng tiêu chuẩn đánh giá 6 nông sản chủ lực"
          subtitle="Đối chiếu ngưỡng độ tươi, khuyết tật bề mặt, dải màu HSV và tỷ trọng g/cm³ theo 4 hạng (Loại 1, Loại 2, Hàng chế biến, Hàng loại bỏ)."
        />
      </div>

      {/* Bottom Publish Bar */}
      <div
        className={`rounded-xl border p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isRejectedQuality ? 'border-red-300 bg-[#FEF2F2]/70' : 'border-[#BBF7D0] bg-white'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`w-9 h-9 rounded-lg border grid place-items-center shrink-0 ${
              isRejectedQuality
                ? 'bg-white border-red-300 text-[#DC2626]'
                : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
            }`}
          >
            {isRejectedQuality ? (
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <strong
              className={`text-sm font-semibold block ${
                isRejectedQuality ? 'text-[#DC2626]' : 'text-[#14532D]'
              }`}
            >
              {isRejectedQuality
                ? 'Lô nông sản thuộc nhóm Hàng loại bỏ — Đã chặn niêm yết'
                : 'Kết quả AI hỗ trợ đánh giá ngoại quan theo thang 4 hạng'}
            </strong>
            <span className={`text-xs ${isRejectedQuality ? 'text-[#991B1B]' : 'text-[#475569]'}`}>
              {isRejectedQuality
                ? 'Hệ thống chặn niêm yết và không nhận hồ sơ với lô hư hỏng / nấm mốc / mất an toàn. Vui lòng loại bỏ lô hỏng và chụp ảnh lô khác.'
                : 'Tự duyệt khi độ tươi ≥ 75/100 và đạt Loại 1 hoặc Loại 2; Hàng chế biến cần xét duyệt hồ sơ; Hàng loại bỏ bị chặn cứng niêm yết. Ảnh không xác nhận an toàn thực phẩm.'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              toast.success('Đã chuyển về danh sách nông sản');
              navigate('/seller/products');
            }}
            className="cursor-pointer px-4 py-2.5 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
          >
            Về danh sách
          </button>
          {isRejectedQuality && (
            <button
              type="button"
              onClick={clearImage}
              className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-1"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              Chụp / Tải ảnh lô khác
            </button>
          )}
          <button
            type="button"
            disabled={!canSubmit}
            aria-disabled={!canSubmit}
            onClick={handlePublish}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
              isRejectedQuality
                ? 'bg-red-100 text-[#991B1B] border border-red-200 opacity-55 cursor-not-allowed'
                : 'cursor-pointer bg-[#15803D] hover:bg-[#166534] text-white disabled:opacity-45 disabled:cursor-not-allowed'
            }`}
          >
            {isRejectedQuality ? (
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            )}
            {publishing ? 'Đang xử lý…' : submitLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
