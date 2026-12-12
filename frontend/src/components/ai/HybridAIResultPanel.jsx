import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Eye,
  GitBranch,
  Leaf,
  Loader2,
  MinusCircle,
  Scale,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { aiAPI } from '../../services/api';
import {
  QUALITY_GRADES,
  isRejectedQualityResult,
  normalizeQualityGrade,
} from '../../utils/produceGradingStandards';

const MATURITY_LABELS = {
  unripe: 'Chưa chín',
  harvest_ready: 'Đạt độ già thu hoạch',
  ripe: 'Chín tới tối ưu',
  overripe: 'Chín quá / Cần tiêu thụ gấp',
};

const MATURITY_STYLES = {
  unripe: 'border-sky-200 bg-sky-50 text-sky-900',
  harvest_ready: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]',
  ripe: 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]',
  overripe: 'border-amber-300 bg-amber-50 text-[#92400E]',
};

const DECAY_CONFIG = {
  none: {
    label: 'Nguy cơ hỏng sớm: Không đáng kể',
    shortLabel: 'Ổn định',
    className: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]',
  },
  low: {
    label: 'Nguy cơ hỏng sớm: Thấp',
    shortLabel: 'Hỏng sớm: Thấp',
    className: 'border-amber-200 bg-amber-50 text-[#92400E]',
  },
  medium: {
    label: 'Nguy cơ hỏng sớm: Trung bình',
    shortLabel: 'Hỏng sớm: Trung bình',
    className: 'border-orange-300 bg-orange-50 text-orange-900',
  },
  high: {
    label: 'Cảnh báo nguy cơ hỏng sớm cao',
    shortLabel: 'Hỏng sớm: Cao',
    className: 'border-red-300 bg-red-50 text-[#DC2626]',
  },
};

const SEVERITY_CONFIG = {
  low: {
    label: 'Nhẹ',
    className: 'border-amber-200 bg-amber-50 text-[#92400E]',
  },
  medium: {
    label: 'Vừa',
    className: 'border-orange-300 bg-orange-50 text-orange-900',
  },
  high: {
    label: 'Nặng',
    className: 'border-red-300 bg-red-50 text-[#DC2626]',
  },
};

const LIGHTING_LABELS = {
  optimal: 'Ánh sáng đạt chuẩn',
  good: 'Ánh sáng tốt',
  acceptable: 'Ánh sáng khá',
  dark: 'Thiếu sáng',
  too_dark: 'Quá tối',
  low: 'Thiếu sáng',
  bright: 'Hơi chói sáng',
  overexposed: 'Quá sáng / Chói',
  harsh: 'Ánh sáng gắt',
};

const DEFECT_TYPE_LABELS = {
  insect_bite: 'Vết châm côn trùng',
  sap_stain: 'Vết nhựa / ố mủ',
  black_spot: 'Đốm đen / thán thư',
  bruise: 'Vết bầm dập',
  crack: 'Nứt vỏ',
  sunburn: 'Cháy nắng',
  mold: 'Nấm mốc',
  sprouting: 'Mọc mầm (Nguy cơ Solanine)',
  greening: 'Xanh vỏ (Nguy cơ Solanine)',
  other: 'Khuyết tật bề mặt khác',
};

const CRITERIA_STATUS_CONFIG = {
  pass: {
    label: 'Đạt',
    className: 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]',
    Icon: CheckCircle2,
  },
  warning: {
    label: 'Lưu ý',
    className: 'border-amber-300 bg-amber-50 text-[#92400E]',
    Icon: AlertTriangle,
  },
  fail: {
    label: 'Không đạt',
    className: 'border-red-300 bg-red-50 text-[#DC2626]',
    Icon: XCircle,
  },
  not_measured: {
    label: 'Chưa đo',
    className: 'border-slate-200 bg-slate-100 text-[#475569]',
    Icon: MinusCircle,
  },
};

function getDefectDisplayLabel(defect) {
  const explicitLabel = typeof defect?.label === 'string' ? defect.label.trim() : '';
  if (explicitLabel) return explicitLabel;
  const typeKey = String(defect?.type || '').trim().toLowerCase();
  return DEFECT_TYPE_LABELS[typeKey] || defect?.type || 'Khuyết tật bề mặt';
}

const GRADE_ORDER = QUALITY_GRADES;

const LEGACY_GRADE_ORDER = [
  'Loại 1 (Xuất sắc)',
  'Loại 2 (Đạt chuẩn)',
  'Loại 3 (Chế biến)',
];

function formatNumber(value, digits = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Number.isInteger(num) ? String(num) : num.toFixed(digits);
}

function normalizePercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const pct = num <= 1 && num >= 0 ? num * 100 : num;
  return Math.max(0, Math.min(100, pct));
}

function shortHash(hash, head = 10, tail = 8) {
  if (!hash || typeof hash !== 'string') return 'Khối khởi tạo';
  if (hash.length <= head + tail + 3) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

function getLightingLabel(value) {
  if (!value) return 'Chưa rõ';
  const normalized = String(value).trim().toLowerCase();
  return LIGHTING_LABELS[normalized] || String(value);
}

function getPhysicalTone(physical) {
  if (!physical) {
    return {
      badge: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]',
      bar: 'bg-[#15803D]',
    };
  }
  const status = String(physical.internal_quality_status || '').toLowerCase();
  if (
    physical.is_outlier ||
    status.includes('outlier') ||
    status.includes('abnormal') ||
    status.includes('critical') ||
    status.includes('poor')
  ) {
    return {
      badge: 'border-red-300 bg-red-50 text-[#DC2626]',
      bar: 'bg-[#DC2626]',
    };
  }
  if (
    status.includes('spongy') ||
    status.includes('hollow') ||
    status.includes('warn') ||
    status.includes('low') ||
    status.includes('fair') ||
    status.includes('under')
  ) {
    return {
      badge: 'border-amber-300 bg-amber-50 text-[#A16207]',
      bar: 'bg-[#A16207]',
    };
  }
  return {
    badge: 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]',
    bar: 'bg-[#15803D]',
  };
}

function getMembershipBarColor(gradeName) {
  const canonical = normalizeQualityGrade(gradeName);
  if (canonical === 'Loại 1') return 'bg-[#15803D]';
  if (canonical === 'Loại 2') return 'bg-[#22C55E]';
  if (canonical === 'Hàng loại bỏ') return 'bg-[#DC2626]';
  return 'bg-[#A16207]';
}

function getMembershipTextColor(gradeName) {
  const canonical = normalizeQualityGrade(gradeName);
  if (canonical === 'Loại 1') return 'text-[#15803D]';
  if (canonical === 'Loại 2') return 'text-[#15803D]';
  if (canonical === 'Hàng loại bỏ') return 'text-[#DC2626]';
  return 'text-[#A16207]';
}

function getGradeChipClass(gradeName) {
  const canonical = normalizeQualityGrade(gradeName);
  if (canonical === 'Hàng loại bỏ') {
    return 'border-red-300 bg-[#FEF2F2] text-[#DC2626]';
  }
  if (canonical === 'Hàng chế biến') {
    return 'border-amber-300 bg-[#FEF3C7] text-[#A16207]';
  }
  if (canonical === 'Loại 1') {
    return 'border-[#86EFAC] bg-[#DCFCE7] text-[#15803D]';
  }
  return 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]';
}

export default function HybridAIResultPanel({ result, predictionId, compact = false }) {
  const [expanded, setExpanded] = useState(!compact);
  const [rulesOpen, setRulesOpen] = useState(!compact);
  const [verifyState, setVerifyState] = useState({
    status: 'idle', // 'idle' | 'loading' | 'valid' | 'unchained' | 'invalid' | 'error'
    message: '',
  });

  if (!result || typeof result !== 'object') return null;

  const imageMetrics = result.image_metrics && typeof result.image_metrics === 'object'
    ? result.image_metrics
    : null;
  const localCnn = result.local_cnn && typeof result.local_cnn === 'object'
    ? result.local_cnn
    : null;
  const physicalMetrics = result.physical_metrics && typeof result.physical_metrics === 'object'
    ? result.physical_metrics
    : null;
  const fuzzyAssessment = result.fuzzy_assessment && typeof result.fuzzy_assessment === 'object'
    ? result.fuzzy_assessment
    : null;
  const integrity = result.integrity && typeof result.integrity === 'object' && result.integrity.record_hash
    ? result.integrity
    : null;
  const criteriaEvaluation =
    result.criteria_evaluation && typeof result.criteria_evaluation === 'object'
      ? result.criteria_evaluation
      : null;
  const criteriaRows = Array.isArray(criteriaEvaluation?.rows) ? criteriaEvaluation.rows : [];
  const criteriaSafetyWarning =
    typeof criteriaEvaluation?.safety_warning === 'string' && criteriaEvaluation.safety_warning.trim()
      ? criteriaEvaluation.safety_warning.trim()
      : '';
  const defects = Array.isArray(result.defects) ? result.defects : null;
  const hasSurfaceSignals = Boolean(
    defects !== null ||
      result.defect_area_percent != null ||
      result.maturity_label ||
      result.maturity_stage ||
      result.early_decay_risk ||
      result.estimated_shelf_life_days != null
  );

  if (
    !imageMetrics &&
    !hasSurfaceSignals &&
    !physicalMetrics &&
    !fuzzyAssessment &&
    !integrity &&
    !criteriaEvaluation
  ) {
    return null;
  }

  const resolvedPredictionId = predictionId || result.id || null;
  const maturityKey = String(result.maturity_stage || '').toLowerCase();
  const maturityText = result.maturity_label || MATURITY_LABELS[maturityKey] || null;
  const maturityTone = MATURITY_STYLES[maturityKey] || 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]';
  const decayKey = String(result.early_decay_risk || '').toLowerCase();
  const decayInfo = DECAY_CONFIG[decayKey] || null;
  const shelfLifeDays = result.estimated_shelf_life_days != null
    ? Number(result.estimated_shelf_life_days)
    : null;
  const defectAreaPct = result.defect_area_percent != null
    ? Number(result.defect_area_percent)
    : null;

  const isRejectedQuality = isRejectedQualityResult(result);
  const membershipsObj = fuzzyAssessment?.grade_memberships && typeof fuzzyAssessment.grade_memberships === 'object'
    ? fuzzyAssessment.grade_memberships
    : null;
  const knownOrder = [...GRADE_ORDER, ...LEGACY_GRADE_ORDER];
  const membershipEntries = membershipsObj
    ? [
        ...knownOrder
          .filter((name) => Object.hasOwn(membershipsObj, name))
          .map((name) => [name, membershipsObj[name]]),
        ...Object.entries(membershipsObj).filter(([name]) => !knownOrder.includes(name)),
      ]
    : [];
  const triggeredRules = Array.isArray(fuzzyAssessment?.triggered_rules)
    ? fuzzyAssessment.triggered_rules
    : [];

  const meanRgb = Array.isArray(imageMetrics?.mean_rgb) && imageMetrics.mean_rgb.length >= 3
    ? imageMetrics.mean_rgb.map((v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0))))
    : null;
  const meanHsv = Array.isArray(imageMetrics?.mean_hsv) && imageMetrics.mean_hsv.length >= 3
    ? imageMetrics.mean_hsv.map((v) => Number(v) || 0)
    : null;
  const imageWarnings = Array.isArray(imageMetrics?.warnings)
    ? imageMetrics.warnings.filter(Boolean)
    : [];

  const physicalTone = getPhysicalTone(physicalMetrics);
  const densityRange = Array.isArray(physicalMetrics?.reference_density_range) &&
    physicalMetrics.reference_density_range.length >= 2
    ? physicalMetrics.reference_density_range
    : null;

  const handleVerifyIntegrity = async () => {
    setVerifyState({ status: 'loading', message: 'Đang đối chiếu chuỗi băm SHA-256…' });
    try {
      const { data } = await aiAPI.verifyChain(
        resolvedPredictionId ? { prediction_id: resolvedPredictionId } : undefined
      );
      const checked = data?.checked_prediction;
      if (checked) {
        if (!checked.chained) {
          setVerifyState({
            status: 'unchained',
            message: 'Bản ghi trước thời điểm áp dụng niêm phong SHA-256.',
          });
          return;
        }
        if (checked.valid && data?.valid !== false) {
          setVerifyState({
            status: 'valid',
            message: 'Đã xác thực chuỗi băm toàn vẹn',
          });
          return;
        }
        setVerifyState({
          status: 'invalid',
          message: 'Cảnh báo: Mã băm không khớp, dữ liệu có dấu hiệu bị sửa đổi.',
        });
        return;
      }

      if (data?.valid) {
        setVerifyState({
          status: 'valid',
          message: `Đã xác thực chuỗi băm toàn vẹn (${data.total_chained ?? 0} bản ghi).`,
        });
      } else {
        setVerifyState({
          status: 'invalid',
          message: 'Cảnh báo: Phát hiện mắt xích chuỗi băm không khớp.',
        });
      }
    } catch {
      setVerifyState({
        status: 'error',
        message: 'Không thể kết nối máy chủ xác minh. Vui lòng thử lại.',
      });
    }
  };

  return (
    <div
      className={`rounded-xl border bg-white text-[#14532D] overflow-hidden ${
        isRejectedQuality ? 'border-red-300' : 'border-[#BBF7D0]'
      }`}
    >
      {/* Compact Header & Key Signals Summary */}
      <div
        className={`px-3.5 py-3 border-b space-y-2.5 ${
          isRejectedQuality
            ? 'bg-[#FEF2F2]/75 border-red-200'
            : 'bg-[#F0FDF4]/80 border-[#DCFCE7]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white ${
                isRejectedQuality ? 'bg-[#DC2626]' : 'bg-[#15803D]'
              }`}
            >
              {isRejectedQuality ? (
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D] leading-snug">
                  Phân tích giải thích Hybrid AI (4 tầng)
                </h3>
                {isRejectedQuality && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-bold text-[#DC2626] whitespace-nowrap">
                    <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Hàng loại bỏ · Chặn niêm yết
                  </span>
                )}
              </div>
              {!compact && (
                <p className="text-[11px] text-[#475569]">
                  Kết hợp chỉ số ảnh RGB/HSV, khuyết tật bề mặt, tỷ trọng vật lý, suy luận mờ và niêm phong SHA-256
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#DCFCE7]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] whitespace-nowrap"
          >
            <span>{expanded ? 'Thu gọn chi tiết' : 'Xem chi tiết 4 tầng'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Summary strip always visible in compact mode */}
        {compact && (
          <div className="space-y-2">
            {criteriaSafetyWarning && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-2.5 py-2 text-[11px] font-semibold text-[#DC2626]"
              >
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{criteriaSafetyWarning}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {criteriaEvaluation?.weighted_score != null && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 text-[#14532D] tabular-nums whitespace-nowrap">
                  <ClipboardCheck className="h-3 w-3 text-[#15803D] shrink-0" aria-hidden="true" />
                  Điểm chuẩn {formatNumber(criteriaEvaluation.weighted_score, 1)}/100
                </span>
              )}
              {maturityText && (
                <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 whitespace-nowrap ${maturityTone}`}>
                  <Leaf className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {maturityText}
                </span>
              )}
              {shelfLifeDays != null && Number.isFinite(shelfLifeDays) && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-white px-2 py-0.5 text-[#14532D] tabular-nums whitespace-nowrap">
                  <Clock className="h-3 w-3 text-[#15803D] shrink-0" aria-hidden="true" />
                  Bảo quản ~{shelfLifeDays} ngày
                </span>
              )}
              {decayInfo && decayKey !== 'none' && (
                <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 whitespace-nowrap ${decayInfo.className}`}>
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {decayInfo.shortLabel}
                </span>
              )}
              {localCnn?.ripeness_level && (
                <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-900 tabular-nums whitespace-nowrap">
                  <Sparkles className="h-3 w-3 text-sky-700 shrink-0" aria-hidden="true" />
                  CNN Độ chín {localCnn.ripeness_level} ({formatNumber(localCnn.quality_good_prob, 0)}% tốt)
                </span>
              )}
              {fuzzyAssessment?.fuzzy_score != null && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-[#DCFCE7]/70 px-2 py-0.5 text-[#14532D] tabular-nums whitespace-nowrap">
                  <GitBranch className="h-3 w-3 text-[#15803D] shrink-0" aria-hidden="true" />
                  Fuzzy {formatNumber(fuzzyAssessment.fuzzy_score, 1)}/100
                </span>
              )}
              {physicalMetrics && (
                <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 tabular-nums whitespace-nowrap ${physicalTone.badge}`}>
                  <Scale className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {physicalMetrics.density_g_cm3 != null
                    ? `${formatNumber(physicalMetrics.density_g_cm3, 3)} g/cm³`
                    : physicalMetrics.internal_quality_label || 'Đã đo tỷ trọng'}
                </span>
              )}
              {defects !== null && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 whitespace-nowrap ${
                    defects.length === 0
                      ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
                      : 'border-amber-200 bg-amber-50 text-[#92400E]'
                  }`}
                >
                  {defects.length === 0
                    ? 'Không khuyết tật bề mặt'
                    : `${defects.length} dấu hiệu bề mặt`}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Quick SHA-256 Verification Row in Compact Collapsed Mode */}
        {compact && !expanded && integrity && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0 text-[#475569]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
              <span className="font-semibold text-[#14532D] whitespace-nowrap">
                {integrity.algorithm || 'SHA-256'}
              </span>
              <code className="truncate font-mono text-[11px] tabular-nums text-[#475569]">
                {shortHash(integrity.record_hash, 8, 6)}
              </code>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {verifyState.status !== 'idle' && (
                <span
                  role="status"
                  aria-live="polite"
                  className={`font-semibold ${
                    verifyState.status === 'valid'
                      ? 'text-[#15803D]'
                      : verifyState.status === 'invalid' || verifyState.status === 'error'
                        ? 'text-[#DC2626]'
                        : 'text-[#A16207]'
                  }`}
                >
                  {verifyState.message}
                </span>
              )}
              {resolvedPredictionId && (
                <button
                  type="button"
                  disabled={verifyState.status === 'loading'}
                  onClick={handleVerifyIntegrity}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[#15803D] bg-[#F0FDF4] px-2 py-1 text-[11px] font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#DCFCE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                >
                  {verifyState.status === 'loading' ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>Xác minh toàn vẹn</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Expanded 4-Layer Explainable AI Body */}
      {expanded && (
        <div className="divide-y divide-[#DCFCE7]">
          {/* LOCAL TRAINED CNN CARD (EfficientNet-B0 Multi-Task Ripeness & Quality) */}
          {localCnn && (
            <section
              className="p-3.5 sm:p-4 space-y-3 bg-sky-50/40"
              aria-label="Mô hình Deep Learning nội bộ"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h4 className="font-['Lora',Georgia,serif] text-xs sm:text-sm font-bold text-[#14532D]">
                      Mô hình Deep Learning nội bộ — Độ chín &amp; Chất lượng
                    </h4>
                    <p className="text-[11px] text-[#475569]">
                      {localCnn.model_name || 'EfficientNet-B0 Multi-Task'} · Suy luận cục bộ{' '}
                      <span className="font-mono tabular-nums">{formatNumber(localCnn.inference_ms, 1)} ms</span>
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap ${
                    localCnn.quality_label === 'good'
                      ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#15803D]'
                      : 'border-red-300 bg-red-50 text-[#DC2626]'
                  }`}
                >
                  {localCnn.quality_label === 'good'
                    ? `CNN: Tốt (${formatNumber(localCnn.quality_good_prob, 1)}%)`
                    : `CNN: Nghi hỏng (${formatNumber(localCnn.quality_bad_prob, 1)}%)`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#BBF7D0] bg-white p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#475569]">Mức độ chín dự đoán</span>
                    <strong className="font-['Lora',Georgia,serif] text-base font-bold text-[#15803D] tabular-nums">
                      {localCnn.ripeness_level}
                    </strong>
                  </div>
                  <p className="text-[11px] text-[#14532D] font-medium">
                    {localCnn.mapped_maturity_label || `Kỳ vọng độ chín: ${formatNumber(localCnn.ripeness_pct, 1)}%`}
                  </p>
                  <div className="h-2 rounded-full bg-[#F0FDF4] border border-[#DCFCE7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#15803D]"
                      style={{ width: `${Math.min(100, Math.max(0, Number(localCnn.ripeness_pct) || 0))}%` }}
                    />
                  </div>
                </div>

                {localCnn.ripeness_probs && typeof localCnn.ripeness_probs === 'object' && (
                  <div className="rounded-xl border border-[#BBF7D0] bg-white p-3 space-y-1.5">
                    <span className="block text-[11px] font-semibold text-[#475569]">
                      Phân bố xác suất 5 mức độ chín
                    </span>
                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {['20%', '40%', '60%', '80%', '100%'].map((lvl) => {
                        const pct = Number(localCnn.ripeness_probs[lvl] ?? 0);
                        const isTop = localCnn.ripeness_level === lvl;
                        return (
                          <div
                            key={lvl}
                            className={`rounded-lg border px-1 py-1.5 ${
                              isTop
                                ? 'border-[#15803D] bg-[#DCFCE7] text-[#14532D]'
                                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                            }`}
                          >
                            <span className="block text-[10px] font-bold">{lvl}</span>
                            <span className="block text-[11px] font-mono font-bold tabular-nums">
                              {formatNumber(pct, 0)}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* CRITERIA EVALUATION SCORECARD TABLE */}
          {criteriaEvaluation && (
            <section
              className="p-3.5 sm:p-4 space-y-3 bg-[#F0FDF4]/30"
              aria-label="Bảng điểm đánh giá chi tiết từng tiêu chí"
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <ClipboardCheck className="mt-0.5 h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="font-['Lora',Georgia,serif] text-xs sm:text-sm font-bold text-[#14532D]">
                        Bảng điểm đánh giá từng tiêu chí
                        {criteriaEvaluation.produce_name ? ` — ${criteriaEvaluation.produce_name}` : ''}
                      </h4>
                      {criteriaEvaluation.is_core_standard && (
                        <span className="rounded-md border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#14532D] whitespace-nowrap">
                          Chuẩn 6 nông sản chủ lực
                        </span>
                      )}
                    </div>
                    {criteriaEvaluation.produce_varieties && (
                      <p className="mt-0.5 text-[11px] text-[#475569]">
                        Bộ tiêu chuẩn đối chiếu: {criteriaEvaluation.produce_varieties}
                      </p>
                    )}
                  </div>
                </div>

                {criteriaEvaluation.weighted_score != null && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#86EFAC] bg-white px-3 py-1.5 shadow-xs">
                    <div className="text-right">
                      <span className="block text-[10px] font-semibold text-[#475569]">
                        Tổng điểm trọng số
                      </span>
                      <strong className="font-['Lora',Georgia,serif] text-base font-bold tabular-nums text-[#15803D]">
                        {formatNumber(criteriaEvaluation.weighted_score, 1)}/100
                      </strong>
                    </div>
                    {criteriaEvaluation.overall_grade && (
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${getGradeChipClass(
                          criteriaEvaluation.overall_grade
                        )}`}
                      >
                        {criteriaEvaluation.overall_grade}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Prominent Red Safety Warning (e.g., Potato Solanine / Greening / Sprouting) */}
              {criteriaSafetyWarning && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border-2 border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-[#991B1B]"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <strong className="block font-bold text-[#DC2626]">
                      Cảnh báo an toàn nông sản
                    </strong>
                    <p className="leading-relaxed">{criteriaSafetyWarning}</p>
                  </div>
                </div>
              )}

              {/* Per-Criterion Evaluation Table */}
              {criteriaRows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-[#BBF7D0] bg-white">
                  <table className="w-full min-w-[580px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]">
                        <th scope="col" className="px-3 py-2 font-bold">
                          Tiêu chí
                        </th>
                        <th scope="col" className="px-3 py-2 font-bold whitespace-nowrap">
                          Giá trị đo
                        </th>
                        <th scope="col" className="px-3 py-2 font-bold whitespace-nowrap">
                          Chuẩn Loại 1
                        </th>
                        <th scope="col" className="px-3 py-2 font-bold text-right whitespace-nowrap">
                          Điểm
                        </th>
                        <th scope="col" className="px-3 py-2 font-bold text-right whitespace-nowrap">
                          Đánh giá
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCFCE7]">
                      {criteriaRows.map((row, idx) => {
                        const statusKey = String(row?.status || 'not_measured').toLowerCase();
                        const statusMeta =
                          CRITERIA_STATUS_CONFIG[statusKey] || CRITERIA_STATUS_CONFIG.not_measured;
                        const StatusIcon = statusMeta.Icon;
                        const isNotMeasured = statusKey === 'not_measured' || row?.score == null;

                        return (
                          <tr
                            key={`${row?.criterion_code || 'criterion'}-${idx}`}
                            className={statusKey === 'fail' ? 'bg-red-50/40' : 'hover:bg-[#F0FDF4]/35'}
                          >
                            <td className="px-3 py-2.5 align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[#14532D]">
                                  {row?.criterion_name || row?.criterion_code || 'Tiêu chí'}
                                </span>
                                {row?.weight_pct != null && Number(row.weight_pct) > 0 && (
                                  <span className="rounded bg-[#F0FDF4] border border-[#BBF7D0] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#15803D] whitespace-nowrap">
                                    {formatNumber(row.weight_pct, 0)}%
                                  </span>
                                )}
                              </div>
                              {row?.note && (
                                <p className="mt-0.5 text-[11px] leading-snug text-[#475569]">
                                  {row.note}
                                </p>
                              )}
                            </td>

                            <td className="px-3 py-2.5 align-top font-mono text-[11px] font-semibold tabular-nums text-[#14532D]">
                              {row?.measured_value || '—'}
                            </td>

                            <td className="px-3 py-2.5 align-top font-mono text-[11px] tabular-nums text-[#475569]">
                              {row?.grade_1_standard || '—'}
                            </td>

                            <td className="px-3 py-2.5 align-top text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                              {isNotMeasured ? (
                                <span className="text-[#475569]">—</span>
                              ) : (
                                <span
                                  className={
                                    statusKey === 'fail'
                                      ? 'text-[#DC2626]'
                                      : statusKey === 'warning'
                                        ? 'text-[#A16207]'
                                        : 'text-[#15803D]'
                                  }
                                >
                                  {formatNumber(row.score, 0)}/100
                                </span>
                              )}
                            </td>

                            <td className="px-3 py-2.5 align-top text-right whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${statusMeta.className}`}
                              >
                                <StatusIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>{statusMeta.label}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* LAYER 1: Image Preprocessing & RGB/HSV Metrics */}
          {imageMetrics && (
            <section className="p-3.5 sm:p-4 space-y-3" aria-label="Tầng 1 Chỉ số ảnh và màu sắc RGB/HSV">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ScanSearch className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                  <h4 className="font-['Lora',Georgia,serif] text-xs sm:text-sm font-bold text-[#14532D]">
                    Tầng 1 · Tiền xử lý ảnh &amp; Chỉ số màu RGB/HSV
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {imageMetrics.width && imageMetrics.height && (
                    <span className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 font-mono tabular-nums text-[#475569]">
                      {imageMetrics.width}×{imageMetrics.height}px
                    </span>
                  )}
                  {imageMetrics.lighting_quality && (
                    <span className="rounded-md border border-[#BBF7D0] bg-white px-2 py-0.5 font-semibold text-[#15803D]">
                      {getLightingLabel(imageMetrics.lighting_quality)}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                {/* RGB / HSV Color Swatch */}
                {(meanRgb || meanHsv) && (
                  <div className="sm:col-span-5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3 flex items-center gap-3">
                    <div
                      className="h-11 w-11 shrink-0 rounded-lg border border-[#14532D]/20 shadow-xs"
                      style={{
                        backgroundColor: meanRgb
                          ? `rgb(${meanRgb[0]}, ${meanRgb[1]}, ${meanRgb[2]})`
                          : '#22C55E',
                      }}
                      role="img"
                      aria-label={
                        meanRgb
                          ? `Màu trung bình RGB ${meanRgb.join(', ')}`
                          : 'Mẫu màu trung bình của ảnh'
                      }
                    />
                    <div className="min-w-0 text-[11px] space-y-0.5">
                      <span className="block font-semibold text-[#14532D]">Màu trung bình vùng quả</span>
                      {meanRgb && (
                        <code className="block font-mono tabular-nums text-[#475569]">
                          RGB({meanRgb[0]}, {meanRgb[1]}, {meanRgb[2]})
                        </code>
                      )}
                      {meanHsv && (
                        <code className="block font-mono tabular-nums text-[#475569]">
                          HSV({formatNumber(meanHsv[0], 0)}°, {formatNumber(meanHsv[1], 1)}%, {formatNumber(meanHsv[2], 1)}%)
                        </code>
                      )}
                    </div>
                  </div>
                )}

                {/* Numeric Optical Metrics */}
                <div className={`${meanRgb || meanHsv ? 'sm:col-span-7' : 'sm:col-span-12'} grid grid-cols-2 sm:grid-cols-4 gap-2`}>
                  {imageMetrics.brightness != null && (
                    <div className="rounded-lg border border-[#DCFCE7] bg-white px-2.5 py-2">
                      <span className="block text-[11px] text-[#475569]">Độ sáng</span>
                      <strong className="mt-0.5 block text-sm font-bold tabular-nums text-[#14532D]">
                        {formatNumber(imageMetrics.brightness, 1)}
                      </strong>
                    </div>
                  )}
                  {imageMetrics.sharpness_score != null && (
                    <div className="rounded-lg border border-[#DCFCE7] bg-white px-2.5 py-2">
                      <span className="block text-[11px] text-[#475569]">Độ sắc nét</span>
                      <strong className="mt-0.5 block text-sm font-bold tabular-nums text-[#14532D]">
                        {formatNumber(imageMetrics.sharpness_score, 1)}
                      </strong>
                    </div>
                  )}
                  {imageMetrics.contrast != null && (
                    <div className="rounded-lg border border-[#DCFCE7] bg-white px-2.5 py-2">
                      <span className="block text-[11px] text-[#475569]">Tương phản</span>
                      <strong className="mt-0.5 block text-sm font-bold tabular-nums text-[#14532D]">
                        {formatNumber(imageMetrics.contrast, 1)}
                      </strong>
                    </div>
                  )}
                  {imageMetrics.dark_spot_ratio_pct != null && (
                    <div className="rounded-lg border border-[#DCFCE7] bg-white px-2.5 py-2">
                      <span className="block text-[11px] text-[#475569]">Tỷ lệ đốm tối</span>
                      <strong
                        className={`mt-0.5 block text-sm font-bold tabular-nums ${
                          Number(imageMetrics.dark_spot_ratio_pct) >= 15
                            ? 'text-[#DC2626]'
                            : Number(imageMetrics.dark_spot_ratio_pct) >= 6
                              ? 'text-[#A16207]'
                              : 'text-[#15803D]'
                        }`}
                      >
                        {formatNumber(imageMetrics.dark_spot_ratio_pct, 1)}%
                      </strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Color Uniformity Progress Bar */}
              {imageMetrics.color_uniformity_pct != null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#475569]">Độ đồng đều màu sắc vỏ</span>
                    <span className="font-bold tabular-nums text-[#15803D]">
                      {formatNumber(imageMetrics.color_uniformity_pct, 1)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#DCFCE7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#15803D] transition-all duration-200"
                      style={{ width: `${normalizePercent(imageMetrics.color_uniformity_pct)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Image Warnings */}
              {imageWarnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-[#92400E] space-y-1">
                  <strong className="inline-flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#A16207]" aria-hidden="true" />
                    Lưu ý chất lượng ảnh chụp
                  </strong>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {imageWarnings.map((warn, idx) => (
                      <li key={`${idx}-${warn}`}>{warn}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* LAYER 2A: Defects, Maturity & Shelf Life */}
          {hasSurfaceSignals && (
            <section className="p-3.5 sm:p-4 space-y-3" aria-label="Tầng 2A Khuyết tật, độ chín và hạn bảo quản">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                <h4 className="font-['Lora',Georgia,serif] text-xs sm:text-sm font-bold text-[#14532D]">
                  Tầng 2A · Khuyết tật bề mặt, Độ chín &amp; Hạn bảo quản
                </h4>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                {maturityText && (
                  <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 whitespace-nowrap ${maturityTone}`}>
                    <Leaf className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Độ chín: {maturityText}
                  </span>
                )}
                {shelfLifeDays != null && Number.isFinite(shelfLifeDays) && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[#14532D] tabular-nums whitespace-nowrap">
                    <Clock className="h-3.5 w-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                    Bảo quản khuyến nghị: {shelfLifeDays} ngày
                  </span>
                )}
                {decayInfo && (
                  <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 whitespace-nowrap ${decayInfo.className}`}>
                    {decayKey === 'none' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {decayInfo.label}
                  </span>
                )}
              </div>

              {/* Defect Badges */}
              {defects !== null && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
                    <span className="font-semibold">Dấu hiệu khuyết tật ghi nhận</span>
                    {defectAreaPct != null && defectAreaPct > 0 && (
                      <span className="font-semibold tabular-nums text-[#A16207]">
                        Tổng diện tích ảnh hưởng: {formatNumber(defectAreaPct, 1)}%
                      </span>
                    )}
                  </div>
                  {defects.length === 0 ? (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#86EFAC] bg-[#DCFCE7]/80 px-2.5 py-1.5 text-xs font-semibold text-[#14532D]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                      Không phát hiện khuyết tật bề mặt
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {defects.map((defect, idx) => {
                        const sevKey = String(defect?.severity || 'low').toLowerCase();
                        const sev = SEVERITY_CONFIG[sevKey] || SEVERITY_CONFIG.low;
                        return (
                          <span
                            key={`${defect?.type || defect?.label || 'defect'}-${idx}`}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${sev.className}`}
                          >
                            <span>{getDefectDisplayLabel(defect)}</span>
                            <span className="rounded bg-white/75 px-1.5 py-0.5 text-[10px] font-bold">
                              {sev.label}
                            </span>
                            {defect?.area_percent != null && (
                              <span className="tabular-nums text-[11px]">
                                {formatNumber(defect.area_percent, 1)}%
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* LAYER 2B: Physical Density & Internal Quality */}
          {physicalMetrics && (
            <section className="p-3.5 sm:p-4 space-y-3" aria-label="Tầng 2B Đánh giá nội tại theo tỷ trọng vật lý">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                  <h4 className="font-['Lora',Georgia,serif] text-xs sm:text-sm font-bold text-[#14532D]">
                    Tầng 2B · Tỷ trọng vật lý &amp; Đánh giá ruột quả
                    {physicalMetrics.fruit_name ? ` (${physicalMetrics.fruit_name})` : ''}
                  </h4>
                </div>
                {physicalMetrics.internal_quality_label && (
                  <span className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-bold ${physicalTone.badge}`}>
                    {physicalMetrics.internal_quality_label}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg border border-[#DCFCE7] bg-[#F0FDF4]/50 px-2.5 py-2">
                  <span className="block text-[11px] text-[#475569]">Khối lượng</span>
                  <strong className="mt-0.5 block text-sm font-bold tabular-nums text-[#14532D]">
                    {formatNumber(physicalMetrics.weight_g, 0) ?? '—'} g
                  </strong>
                </div>
                <div className="rounded-lg border border-[#DCFCE7] bg-[#F0FDF4]/50 px-2.5 py-2">
                  <span className="block text-[11px] text-[#475569]">Kích thước D×R×C</span>
                  <strong className="mt-0.5 block text-sm font-bold tabular-nums text-[#14532D]">
                    {[physicalMetrics.length_cm, physicalMetrics.width_cm, physicalMetrics.height_cm]
                      .every((v) => v != null)
                      ? `${formatNumber(physicalMetrics.length_cm, 1)}×${formatNumber(physicalMetrics.width_cm, 1)}×${formatNumber(physicalMetrics.height_cm, 1)} cm`
                      : '—'}
                  </strong>
                </div>
                <div className="rounded-lg border border-[#DCFCE7] bg-[#F0FDF4]/50 px-2.5 py-2">
                  <span className="block text-[11px] text-[#475569]">Thể tích ellipsoid</span>
                  <strong className="mt-0.5 block text-sm font-bold tabular-nums text-[#14532D]">
                    {formatNumber(physicalMetrics.estimated_volume_cm3, 1) ?? '—'} cm³
                  </strong>
                </div>
                <div className="rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-2">
                  <span className="block text-[11px] text-[#475569]">Tỷ trọng đo được</span>
                  <strong className="mt-0.5 block text-sm font-bold tabular-nums text-[#15803D]">
                    {formatNumber(physicalMetrics.density_g_cm3, 3) ?? '—'} g/cm³
                  </strong>
                  {densityRange && (
                    <span className="block text-[10px] tabular-nums text-[#475569]">
                      Chuẩn: {formatNumber(densityRange[0], 2)}–{formatNumber(densityRange[1], 2)}
                    </span>
                  )}
                </div>
              </div>

              {physicalMetrics.internal_quality_score != null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#475569]">Điểm chất lượng nội tại ước tính</span>
                    <strong className="font-['Lora',Georgia,serif] text-sm font-bold tabular-nums text-[#14532D]">
                      {formatNumber(physicalMetrics.internal_quality_score, 0)}/100
                    </strong>
                  </div>
                  <div className="h-2 rounded-full bg-[#DCFCE7] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${physicalTone.bar}`}
                      style={{ width: `${normalizePercent(physicalMetrics.internal_quality_score)}%` }}
                    />
                  </div>
                </div>
              )}

              {(physicalMetrics.internal_quality_note || physicalMetrics.outlier_reason) && (
                <p
                  className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${
                    physicalMetrics.is_outlier
                      ? 'border-red-200 bg-red-50 text-[#DC2626]'
                      : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]'
                  }`}
                >
                  {physicalMetrics.outlier_reason || physicalMetrics.internal_quality_note}
                </p>
              )}
            </section>
          )}

          {/* LAYER 3: Fuzzy Logic Reasoning (IF-THEN) */}
          {fuzzyAssessment && (
            <section className="p-3.5 sm:p-4 space-y-3" aria-label="Tầng 3 Suy luận mờ Fuzzy Logic">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                  <h4 className="font-['Lora',Georgia,serif] text-xs sm:text-sm font-bold text-[#14532D]">
                    Tầng 3 · Suy luận mờ Fuzzy Logic (IF–THEN)
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {fuzzyAssessment.recommended_grade && (
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getGradeChipClass(
                        fuzzyAssessment.recommended_grade
                      )}`}
                    >
                      Đề xuất: {fuzzyAssessment.recommended_grade}
                    </span>
                  )}
                  {fuzzyAssessment.fuzzy_score != null && (
                    <span className="rounded-md border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-0.5 font-['Lora',Georgia,serif] text-xs font-bold tabular-nums text-[#14532D]">
                      {formatNumber(fuzzyAssessment.fuzzy_score, 1)}/100
                    </span>
                  )}
                </div>
              </div>

              {/* Membership Distribution Bars */}
              {membershipEntries.length > 0 && (
                <div className="space-y-2 rounded-lg border border-[#DCFCE7] bg-[#F0FDF4]/50 p-3">
                  <span className="block text-[11px] font-semibold text-[#475569]">
                    Phân bố độ thuộc theo hạng chất lượng
                  </span>
                  <div className="space-y-2">
                    {membershipEntries.map(([gradeLabel, rawValue]) => {
                      const pct = normalizePercent(rawValue);
                      return (
                        <div key={gradeLabel} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={`font-semibold ${
                                normalizeQualityGrade(gradeLabel) === 'Hàng loại bỏ'
                                  ? 'text-[#DC2626]'
                                  : 'text-[#14532D]'
                              }`}
                            >
                              {gradeLabel}
                            </span>
                            <span
                              className={`font-mono text-[11px] font-bold tabular-nums ${getMembershipTextColor(
                                gradeLabel
                              )}`}
                            >
                              {formatNumber(pct, 1)}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-white border border-[#DCFCE7] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${getMembershipBarColor(gradeLabel)}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {fuzzyAssessment.explanation && (
                <p className="text-xs leading-relaxed text-[#475569]">
                  {fuzzyAssessment.explanation}
                </p>
              )}

              {/* Collapsible Triggered IF-THEN Rules */}
              {triggeredRules.length > 0 && (
                <div className="rounded-lg border border-[#BBF7D0] bg-white overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={rulesOpen}
                    onClick={() => setRulesOpen((prev) => !prev)}
                    className="cursor-pointer w-full px-3 py-2 bg-[#F0FDF4]/60 flex items-center justify-between gap-2 text-xs font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#DCFCE7]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#15803D]"
                  >
                    <span>Luật IF–THEN đã kích hoạt ({triggeredRules.length})</span>
                    {rulesOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                    )}
                  </button>

                  {rulesOpen && (
                    <ul className="divide-y divide-[#DCFCE7]">
                      {triggeredRules.map((rule, idx) => {
                        const weightPct = normalizePercent(rule?.weight);
                        return (
                          <li
                            key={`${rule?.rule_code || rule?.code || 'rule'}-${idx}`}
                            className="p-3 text-xs space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <code className="rounded bg-[#DCFCE7] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#14532D]">
                                  {rule?.rule_code || rule?.code || `R${idx + 1}`}
                                </code>
                                <span className="font-semibold text-[#14532D]">
                                  {rule?.conclusion || 'Kết luận phân hạng'}
                                </span>
                              </div>
                              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#15803D] whitespace-nowrap">
                                Trọng số {formatNumber(weightPct, 0)}%
                              </span>
                            </div>
                            {rule?.condition && (
                              <p className="text-[11px] leading-relaxed text-[#475569]">
                                {rule.condition}
                              </p>
                            )}
                            <div className="h-1.5 rounded-full bg-[#F0FDF4] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#22C55E]"
                                style={{ width: `${weightPct}%` }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}

          {/* LAYER 4: SHA-256 Integrity Hash Chain */}
          {integrity && (
            <section className="p-3.5 sm:p-4 bg-[#F0FDF4]/50 space-y-2.5" aria-label="Tầng 4 Niêm phong toàn vẹn chuỗi băm SHA-256">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {verifyState.status === 'invalid' ? (
                    <ShieldAlert className="h-4 w-4 text-[#DC2626] shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                  )}
                  <h4 className="font-['Lora',Georgia,serif] text-xs sm:text-sm font-bold text-[#14532D]">
                    Tầng 4 · Niêm phong toàn vẹn ({integrity.algorithm || 'SHA-256'})
                  </h4>
                </div>

                {resolvedPredictionId && (
                  <button
                    type="button"
                    disabled={verifyState.status === 'loading'}
                    onClick={handleVerifyIntegrity}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                  >
                    {verifyState.status === 'loading' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {verifyState.status === 'loading' ? 'Đang xác minh…' : 'Xác minh toàn vẹn'}
                    </span>
                  </button>
                )}
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-2 min-w-0">
                  <dt className="font-semibold text-[#475569]">Mã băm bản ghi (record_hash)</dt>
                  <dd
                    className="mt-0.5 font-mono tabular-nums text-[#14532D] break-all"
                    title={integrity.record_hash}
                  >
                    {shortHash(integrity.record_hash, 14, 10)}
                  </dd>
                </div>
                <div className="rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-2 min-w-0">
                  <dt className="font-semibold text-[#475569]">Liên kết trước (prev_hash)</dt>
                  <dd
                    className="mt-0.5 font-mono tabular-nums text-[#475569] break-all"
                    title={integrity.prev_hash || 'Khối khởi tạo'}
                  >
                    {shortHash(integrity.prev_hash, 14, 10)}
                  </dd>
                </div>
              </dl>

              {integrity.image_sha256 && (
                <p className="text-[11px] text-[#475569] font-mono tabular-nums">
                  SHA-256 ảnh gốc: {shortHash(integrity.image_sha256, 12, 8)}
                </p>
              )}

              {verifyState.status !== 'idle' && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                    verifyState.status === 'valid'
                      ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
                      : verifyState.status === 'invalid' || verifyState.status === 'error'
                        ? 'border-red-300 bg-red-50 text-[#DC2626]'
                        : 'border-amber-200 bg-amber-50 text-[#92400E]'
                  }`}
                >
                  {verifyState.status === 'valid' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                  ) : verifyState.status === 'loading' ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#15803D]" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{verifyState.message}</span>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
