import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Leaf,
  Palette,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CORE_PRODUCE_CODES,
  CORE_PRODUCE_STANDARDS,
  DEFAULT_GRADING_METHODOLOGY,
  getShortProduceLabel,
  normalizeQualityGrade,
} from '../../utils/produceGradingStandards';

const WEIGHT_LABELS = {
  freshness: 'Độ tươi ngoại quan',
  freshness_score: 'Độ tươi ngoại quan',
  defect: 'Khuyết tật bề mặt',
  defects: 'Khuyết tật bề mặt',
  defect_area: 'Khuyết tật bề mặt',
  surface: 'Bề mặt & Khuyết tật',
  surface_defect: 'Bề mặt & Khuyết tật',
  color: 'Độ đồng đều màu (HSV)',
  color_uniformity: 'Độ đồng đều màu (HSV)',
  color_hsv: 'Màu sắc (HSV)',
  internal: 'Nội tại & Tỷ trọng',
  internal_physical: 'Nội tại & Tỷ trọng',
  internal_quality: 'Nội tại & Tỷ trọng',
  physical: 'Nội tại & Tỷ trọng',
  physical_density: 'Tỷ trọng vật lý',
  maturity: 'Độ chín thu hoạch',
  safety: 'An toàn & Nguy cơ hỏng',
};

function formatRange(range, suffix = '', digits = null) {
  if (range == null) return '—';
  if (typeof range === 'string') return range;
  if (typeof range === 'number') {
    const val = digits != null ? range.toFixed(digits) : String(range);
    return `${val}${suffix}`;
  }
  if (Array.isArray(range) && range.length >= 2) {
    const a = Number(range[0]);
    const b = Number(range[1]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      const fa = digits != null ? a.toFixed(digits) : String(a);
      const fb = digits != null ? b.toFixed(digits) : String(b);
      return `${fa}–${fb}${suffix}`;
    }
  }
  return '—';
}

function formatDimensions(dims) {
  if (!dims || typeof dims !== 'object') return null;
  const parts = [];
  if (Array.isArray(dims.length) && dims.length.length >= 2) {
    parts.push(`D ${dims.length[0]}–${dims.length[1]}`);
  }
  if (Array.isArray(dims.width) && dims.width.length >= 2) {
    parts.push(`R ${dims.width[0]}–${dims.width[1]}`);
  }
  if (Array.isArray(dims.height) && dims.height.length >= 2) {
    parts.push(`C ${dims.height[0]}–${dims.height[1]}`);
  }
  return parts.length ? `${parts.join(' · ')} cm` : null;
}

function formatShelfLife(value) {
  if (value == null) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return `${value} ngày`;
  if (Array.isArray(value) && value.length >= 2) {
    return `${value[0]}–${value[1]} ngày`;
  }
  return '—';
}

function normalizeWeights(weights) {
  if (!weights || typeof weights !== 'object') return [];
  const entries = Object.entries(weights)
    .map(([key, rawVal]) => {
      const num = Number(rawVal);
      if (!Number.isFinite(num) || num <= 0) return null;
      return { key, raw: num };
    })
    .filter(Boolean);
  if (entries.length === 0) return [];
  const maxVal = Math.max(...entries.map((e) => e.raw));
  const isFraction = maxVal <= 1.001;
  return entries.map((item) => ({
    key: item.key,
    label: WEIGHT_LABELS[item.key] || item.key,
    pct: Math.round(isFraction ? item.raw * 100 : item.raw),
  }));
}

function normalizeSafetyAlerts(alerts) {
  if (!alerts) return [];
  if (Array.isArray(alerts)) return alerts.filter(Boolean).map(String);
  if (typeof alerts === 'string' && alerts.trim()) return [alerts.trim()];
  return [];
}

function isSevereSafetyAlert(text, produceCode) {
  const lowered = String(text || '').toLowerCase();
  return (
    produceCode === 'khoai_tay' ||
    lowered.includes('solanine') ||
    lowered.includes('ngộ độc') ||
    lowered.includes('độc tố') ||
    lowered.includes('cảnh báo an toàn')
  );
}

function formatGradeWeightDensity(gradeData, isReject = false) {
  if (!gradeData || typeof gradeData !== 'object') return isReject ? 'Không đạt chuẩn' : '—';
  const bits = [];
  if (gradeData.weight_g_min != null && Number.isFinite(Number(gradeData.weight_g_min))) {
    bits.push(`≥ ${gradeData.weight_g_min} g`);
  } else if (gradeData.weight_g_max != null && Number.isFinite(Number(gradeData.weight_g_max))) {
    bits.push(`≤ ${gradeData.weight_g_max} g`);
  }
  const densityText = formatRange(gradeData.density_range, ' g/cm³', 2);
  if (densityText !== '—') {
    bits.push(densityText);
  }
  return bits.length ? bits.join(' / ') : isReject ? 'Lệch chuẩn / Hư hỏng' : '—';
}

function mergeGradeCriteria(apiCriteria, fallbackCriteria) {
  const api = apiCriteria && typeof apiCriteria === 'object' ? apiCriteria : {};
  const fb = fallbackCriteria && typeof fallbackCriteria === 'object' ? fallbackCriteria : {};
  const apiProcessing = api.processing || api.grade_3 || {};
  return {
    grade_1: { ...(fb.grade_1 || {}), ...(api.grade_1 || {}) },
    grade_2: { ...(fb.grade_2 || {}), ...(api.grade_2 || {}) },
    processing: { ...(fb.processing || {}), ...apiProcessing },
    reject: { ...(fb.reject || {}), ...(api.reject || {}) },
  };
}

export default function ProduceGradingTable({
  standards,
  methodology,
  selectedCode = null,
  onSelectProduce = null,
  collapsible = false,
  defaultOpen = true,
  title = 'Bảng tiêu chuẩn đánh giá 6 nông sản chủ lực',
  subtitle = 'Đối chiếu ngưỡng độ tươi, khuyết tật bề mặt, độ đồng đều màu HSV và tỷ trọng đặc ruột theo 4 hạng chất lượng (Loại 1, Loại 2, Hàng chế biến, Hàng loại bỏ).',
}) {
  const coreItems = useMemo(() => {
    const source = Array.isArray(standards) && standards.length > 0 ? standards : CORE_PRODUCE_STANDARDS;
    const filtered = source.filter(
      (item) => item && (item.is_core === true || CORE_PRODUCE_CODES.includes(item.code))
    );
    const base = filtered.length > 0 ? filtered : CORE_PRODUCE_STANDARDS;
    // Merge fallback details if an API item misses any nested display field or 4th reject tier
    const fallbackMap = new Map(CORE_PRODUCE_STANDARDS.map((item) => [item.code, item]));
    return base.map((item) => {
      const fb = fallbackMap.get(item.code);
      if (!fb) return item;
      return {
        ...fb,
        ...item,
        hsv_reference: item.hsv_reference || fb.hsv_reference,
        scoring_weights: item.scoring_weights || fb.scoring_weights,
        key_defects:
          Array.isArray(item.key_defects) && item.key_defects.length > 0
            ? item.key_defects
            : fb.key_defects,
        safety_alerts:
          item.safety_alerts && item.safety_alerts.length > 0
            ? item.safety_alerts
            : fb.safety_alerts,
        grade_criteria: mergeGradeCriteria(item.grade_criteria, fb.grade_criteria),
      };
    });
  }, [standards]);

  const resolvedMethodology = methodology || DEFAULT_GRADING_METHODOLOGY;

  const isCoreCode = (code) => Boolean(code && coreItems.some((item) => item.code === code));

  const [isOpen, setIsOpen] = useState(collapsible ? defaultOpen : true);
  const [tabSelection, setTabSelection] = useState(() => ({
    syncedCode: selectedCode,
    tab: isCoreCode(selectedCode) ? selectedCode : 'overview',
  }));

  // Derive activeTab cleanly when external selectedCode changes, without setState inside useEffect
  const activeTab =
    tabSelection.syncedCode === selectedCode
      ? tabSelection.tab
      : isCoreCode(selectedCode)
        ? selectedCode
        : tabSelection.tab;

  const activeProfile = useMemo(
    () => (activeTab === 'overview' ? null : coreItems.find((item) => item.code === activeTab) || null),
    [activeTab, coreItems]
  );

  const handleChooseTab = (tabKey) => {
    setTabSelection({ syncedCode: selectedCode, tab: tabKey });
  };

  const handleApplyProduce = (profile) => {
    if (!profile) return;
    setTabSelection({ syncedCode: profile.code, tab: profile.code });
    if (typeof onSelectProduce === 'function') {
      onSelectProduce(profile);
    }
  };

  const matrixRows = useMemo(() => {
    if (!activeProfile?.grade_criteria) return [];
    const criteria = activeProfile.grade_criteria;
    const g1 = criteria.grade_1 || {};
    const g2 = criteria.grade_2 || {};
    const gp = criteria.processing || criteria.grade_3 || {};
    const gr = criteria.reject || {};

    const rejectFreshness =
      gr.freshness_max != null
        ? `≤ ${gr.freshness_max}/100`
        : gp.freshness_min != null
          ? `< ${gp.freshness_min}/100`
          : '≤ 54/100';

    const rejectDefect =
      gp.defect_area_max_pct != null && Number(gp.defect_area_max_pct) < 100
        ? `> ${gp.defect_area_max_pct}%`
        : gr.defect_area_min_pct != null
          ? `≥ ${gr.defect_area_min_pct}%`
          : 'Nặng / Nấm mốc';

    const rejectColorUniformity =
      gr.color_uniformity_max_pct != null
        ? `≤ ${gr.color_uniformity_max_pct}%`
        : gp.color_uniformity_min_pct != null
          ? `< ${gp.color_uniformity_min_pct}%`
          : '≤ 44%';

    return [
      {
        key: 'freshness_min',
        label: 'Ngưỡng độ tươi',
        numeric: true,
        values: [
          g1.freshness_min != null ? `≥ ${g1.freshness_min}/100` : '—',
          g2.freshness_min != null ? `≥ ${g2.freshness_min}/100` : '—',
          gp.freshness_min != null ? `≥ ${gp.freshness_min}/100` : '—',
          rejectFreshness,
        ],
      },
      {
        key: 'defect_area_max_pct',
        label: 'Diện tích khuyết tật bề mặt',
        numeric: true,
        values: [
          g1.defect_area_max_pct != null ? `≤ ${g1.defect_area_max_pct}%` : '—',
          g2.defect_area_max_pct != null ? `≤ ${g2.defect_area_max_pct}%` : '—',
          gp.defect_area_max_pct != null ? `≤ ${gp.defect_area_max_pct}%` : '—',
          rejectDefect,
        ],
      },
      {
        key: 'color_uniformity_min_pct',
        label: 'Độ đồng đều màu sắc (HSV)',
        numeric: true,
        values: [
          g1.color_uniformity_min_pct != null ? `≥ ${g1.color_uniformity_min_pct}%` : '—',
          g2.color_uniformity_min_pct != null ? `≥ ${g2.color_uniformity_min_pct}%` : '—',
          gp.color_uniformity_min_pct != null ? `≥ ${gp.color_uniformity_min_pct}%` : '—',
          rejectColorUniformity,
        ],
      },
      {
        key: 'weight_density',
        label: 'Khối lượng & Tỷ trọng chuẩn',
        numeric: true,
        values: [
          formatGradeWeightDensity(g1),
          formatGradeWeightDensity(g2),
          formatGradeWeightDensity(gp),
          formatGradeWeightDensity(gr, true),
        ],
      },
      {
        key: 'color_criteria',
        label: 'Màu sắc & Độ chín',
        numeric: false,
        values: [
          g1.color_criteria || '—',
          g2.color_criteria || '—',
          gp.color_criteria || '—',
          gr.color_criteria || 'Thâm đen, úng mốc hoặc biến màu mất an toàn',
        ],
      },
      {
        key: 'shape_criteria',
        label: 'Hình dáng & Kích thước',
        numeric: false,
        values: [
          g1.shape_criteria || '—',
          g2.shape_criteria || '—',
          gp.shape_criteria || '—',
          gr.shape_criteria || 'Dập nát, vỡ vỏ hoặc biến dạng nặng',
        ],
      },
      {
        key: 'surface_criteria',
        label: 'Bề mặt & Vỏ',
        numeric: false,
        values: [
          g1.surface_criteria || '—',
          g2.surface_criteria || '—',
          gp.surface_criteria || '—',
          gr.surface_criteria || 'Nấm mốc, thối nhũn hoặc dấu hiệu mất an toàn thực phẩm',
        ],
      },
      {
        key: 'internal_criteria',
        label: 'Chất lượng nội tại',
        numeric: false,
        values: [
          g1.internal_criteria || '—',
          g2.internal_criteria || '—',
          gp.internal_criteria || '—',
          gr.internal_criteria || 'Chặn niêm yết hoàn toàn, không nhận hồ sơ',
        ],
      },
      {
        key: 'shelf_life_days',
        label: 'Thời hạn bảo quản khuyến nghị',
        numeric: true,
        values: [
          formatShelfLife(g1.shelf_life_days),
          formatShelfLife(g2.shelf_life_days),
          formatShelfLife(gp.shelf_life_days),
          formatShelfLife(gr.shelf_life_days || '0 ngày (Loại hủy ngay)'),
        ],
      },
    ];
  }, [activeProfile]);

  const activeWeights = useMemo(
    () => (activeProfile ? normalizeWeights(activeProfile.scoring_weights) : []),
    [activeProfile]
  );

  const activeSafetyAlerts = useMemo(
    () => (activeProfile ? normalizeSafetyAlerts(activeProfile.safety_alerts) : []),
    [activeProfile]
  );

  return (
    <section
      className="rounded-2xl border border-[#BBF7D0] bg-white text-[#14532D] overflow-hidden shadow-xs"
      aria-label={title}
    >
      {/* Header */}
      <div className="px-4 py-3.5 sm:px-5 sm:py-4 bg-[#F0FDF4]/85 border-b border-[#DCFCE7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#15803D] text-white">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D] leading-snug">
                {title}
              </h2>
              <span className="inline-flex items-center rounded-md border border-[#BBF7D0] bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#15803D] whitespace-nowrap">
                {coreItems.length} nông sản chuẩn hóa
              </span>
            </div>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#475569] leading-relaxed">{subtitle}</p>
            )}
          </div>
        </div>

        {collapsible && (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((prev) => !prev)}
            className="cursor-pointer inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3 py-1.5 text-xs font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#DCFCE7]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] whitespace-nowrap"
          >
            <span>{isOpen ? 'Thu gọn bảng chuẩn' : 'Mở bảng tiêu chuẩn'}</span>
            {isOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Collapsible Body */}
      {isOpen && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Quick Selector Tab Strip */}
          <div
            role="tablist"
            aria-label="Chọn chế độ xem tiêu chuẩn 6 nông sản chủ lực"
            className="flex items-center gap-2 overflow-x-auto pb-1.5 -mx-1 px-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => handleChooseTab('overview')}
              className={`cursor-pointer inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'border-[#15803D] bg-[#15803D] text-white shadow-xs'
                  : 'border-[#BBF7D0] bg-[#F0FDF4]/60 text-[#14532D] hover:bg-[#DCFCE7]/70'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Tổng quan 6 nông sản</span>
            </button>

            {coreItems.map((profile) => {
              const isSelectedTab = activeTab === profile.code;
              const isAppliedToForm = selectedCode === profile.code;
              const hasCriticalSafety = profile.code === 'khoai_tay';
              return (
                <button
                  key={profile.code}
                  type="button"
                  role="tab"
                  aria-selected={isSelectedTab}
                  onClick={() => handleChooseTab(profile.code)}
                  className={`cursor-pointer inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] whitespace-nowrap ${
                    isSelectedTab
                      ? 'border-[#15803D] bg-[#15803D] text-white shadow-xs'
                      : isAppliedToForm
                        ? 'border-[#15803D] bg-[#DCFCE7] text-[#14532D] hover:bg-[#BBF7D0]/70'
                        : 'border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4]'
                  }`}
                >
                  <Leaf className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{getShortProduceLabel(profile)}</span>
                  {hasCriticalSafety && (
                    <ShieldAlert
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelectedTab ? 'text-amber-200' : 'text-[#DC2626]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  {isAppliedToForm && !isSelectedTab && (
                    <span className="rounded bg-[#15803D] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Đang chọn
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* MODE 1: OVERVIEW COMPARISON TABLE (6 CORE PRODUCE) */}
          {activeTab === 'overview' && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-xl border border-[#BBF7D0]">
                <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]">
                      <th scope="col" className="px-3.5 py-2.5 font-bold">
                        Nông sản &amp; Giống
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold whitespace-nowrap">
                        Khối lượng &amp; Kích cỡ chuẩn
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold whitespace-nowrap">
                        Tỷ trọng đặc ruột (g/cm³)
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold whitespace-nowrap">
                        Ngưỡng khuyết tật Loại 1
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        Khuyết tật đặc thù cần rà quét
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold whitespace-nowrap">
                        Hạn bảo quản chuẩn
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold text-right whitespace-nowrap">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCFCE7] bg-white">
                    {coreItems.map((item) => {
                      const g1 = item.grade_criteria?.grade_1 || {};
                      const dimsText = formatDimensions(item.typical_dimensions_cm);
                      const isApplied = selectedCode === item.code;
                      const defects = Array.isArray(item.key_defects) ? item.key_defects : [];

                      return (
                        <tr
                          key={item.code}
                          className={`transition-colors duration-150 ${
                            isApplied ? 'bg-[#F0FDF4]/80' : 'hover:bg-[#F0FDF4]/45'
                          }`}
                        >
                          <td className="px-3.5 py-3 align-top">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleChooseTab(item.code)}
                                  className="cursor-pointer text-left font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D] hover:text-[#15803D] hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] rounded"
                                >
                                  {item.name}
                                </button>
                                <span className="rounded border border-[#BBF7D0] bg-[#F0FDF4] px-1.5 py-0.5 text-[10px] font-semibold text-[#15803D] whitespace-nowrap">
                                  {item.category}
                                </span>
                              </div>
                              {item.varieties && (
                                <p className="text-[11px] leading-snug text-[#475569]">
                                  {item.varieties}
                                </p>
                              )}
                            </div>
                          </td>

                          <td className="px-3 py-3 align-top tabular-nums">
                            <span className="block font-semibold text-[#14532D] whitespace-nowrap">
                              {formatRange(item.typical_weight_g, ' g')}
                            </span>
                            {dimsText && (
                              <span className="mt-0.5 block text-[11px] text-[#475569]">
                                {dimsText}
                              </span>
                            )}
                          </td>

                          <td className="px-3 py-3 align-top tabular-nums whitespace-nowrap">
                            <span className="block font-mono font-bold text-[#15803D]">
                              {formatRange([item.density_min, item.density_max], '', 2)}
                            </span>
                            {item.density_optimal != null && (
                              <span className="mt-0.5 block text-[11px] text-[#475569]">
                                Tối ưu: {Number(item.density_optimal).toFixed(2)}
                              </span>
                            )}
                          </td>

                          <td className="px-3 py-3 align-top tabular-nums whitespace-nowrap">
                            <span className="inline-flex items-center rounded-md border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 font-bold text-[#14532D]">
                              {g1.defect_area_max_pct != null
                                ? `≤ ${g1.defect_area_max_pct}%`
                                : '—'}
                            </span>
                            {g1.freshness_min != null && (
                              <span className="mt-1 block text-[11px] text-[#475569]">
                                Độ tươi ≥ {g1.freshness_min}/100
                              </span>
                            )}
                          </td>

                          <td className="px-3 py-3 align-top">
                            <div className="flex flex-wrap gap-1 max-w-[260px]">
                              {defects.map((defect, idx) => (
                                <span
                                  key={`${item.code}-${defect.code || idx}`}
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                    defect.critical
                                      ? 'border-red-200 bg-red-50 text-[#DC2626]'
                                      : 'border-amber-200 bg-amber-50 text-[#92400E]'
                                  }`}
                                >
                                  {defect.critical && (
                                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  )}
                                  <span>{defect.label || defect.code}</span>
                                </span>
                              ))}
                            </div>
                          </td>

                          <td className="px-3 py-3 align-top tabular-nums whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#14532D]">
                              <Clock className="h-3.5 w-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                              {formatShelfLife(item.shelf_life_days_range || g1.shelf_life_days)}
                            </span>
                          </td>

                          <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleChooseTab(item.code)}
                                className="cursor-pointer rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                              >
                                Ma trận 4 hạng
                              </button>
                              {onSelectProduce && (
                                <button
                                  type="button"
                                  onClick={() => handleApplyProduce(item)}
                                  className={`cursor-pointer inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                                    isApplied
                                      ? 'bg-[#DCFCE7] border border-[#86EFAC] text-[#14532D]'
                                      : 'bg-[#15803D] text-white hover:bg-[#166534]'
                                  }`}
                                >
                                  {isApplied && <Check className="h-3 w-3" aria-hidden="true" />}
                                  <span>{isApplied ? 'Đang dùng' : 'Áp dụng'}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MODE 2: DETAILED SINGLE PRODUCE VIEW */}
          {activeProfile && (
            <div className="space-y-4">
              {/* Produce Header & Apply Action */}
              <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 px-4 py-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-['Lora',Georgia,serif] text-base sm:text-lg font-bold text-[#14532D]">
                      {activeProfile.name}
                    </h3>
                    <span className="rounded-md border border-[#BBF7D0] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#15803D]">
                      {activeProfile.category}
                    </span>
                    <span className="rounded-md bg-[#DCFCE7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#14532D]">
                      {activeProfile.code}
                    </span>
                  </div>
                  {activeProfile.varieties && (
                    <p className="text-xs text-[#475569]">
                      Giống phổ biến: <strong className="font-semibold text-[#14532D]">{activeProfile.varieties}</strong>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleChooseTab('overview')}
                    className="cursor-pointer rounded-lg border border-[#BBF7D0] bg-white px-3 py-1.5 text-xs font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                  >
                    So sánh cả 6 loại
                  </button>
                  {onSelectProduce && (
                    <button
                      type="button"
                      onClick={() => handleApplyProduce(activeProfile)}
                      className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                        selectedCode === activeProfile.code
                          ? 'border border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
                          : 'bg-[#15803D] text-white hover:bg-[#166534]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {selectedCode === activeProfile.code
                          ? 'Đang áp dụng cho form'
                          : 'Áp dụng chuẩn này cho form'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Safety Alerts (Prominent red banner for Solanine / high-risk defects) */}
              {activeSafetyAlerts.length > 0 && (
                <div
                  role="note"
                  className={`rounded-xl border px-4 py-3 text-xs space-y-1.5 ${
                    activeSafetyAlerts.some((txt) => isSevereSafetyAlert(txt, activeProfile.code))
                      ? 'border-red-300 bg-red-50 text-[#991B1B]'
                      : 'border-amber-300 bg-amber-50 text-[#92400E]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <ShieldAlert
                      className={`h-4 w-4 shrink-0 ${
                        activeSafetyAlerts.some((txt) => isSevereSafetyAlert(txt, activeProfile.code))
                          ? 'text-[#DC2626]'
                          : 'text-[#A16207]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {activeProfile.code === 'khoai_tay'
                        ? 'Cảnh báo an toàn thực phẩm đặc biệt (Solanine)'
                        : 'Lưu ý an toàn & kiểm soát hư hỏng'}
                    </span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 leading-relaxed">
                    {activeSafetyAlerts.map((alertText, idx) => (
                      <li key={`${activeProfile.code}-alert-${idx}`}>{alertText}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Physical, HSV, Weights & Key Defects Summary Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Physical & Density */}
                <div className="rounded-xl border border-[#BBF7D0] bg-white p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#14532D]">
                    <Scale className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                    <span>Thông số vật lý chuẩn</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[#F0FDF4] px-2.5 py-1.5">
                      <dt className="text-[11px] text-[#475569]">Tỷ trọng chuẩn</dt>
                      <dd className="font-mono font-bold tabular-nums text-[#15803D]">
                        {formatRange([activeProfile.density_min, activeProfile.density_max], ' g/cm³', 2)}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[#F0FDF4] px-2.5 py-1.5">
                      <dt className="text-[11px] text-[#475569]">Tỷ trọng tối ưu</dt>
                      <dd className="font-mono font-bold tabular-nums text-[#14532D]">
                        {activeProfile.density_optimal != null
                          ? `${Number(activeProfile.density_optimal).toFixed(2)} g/cm³`
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                  <p className="text-[11px] text-[#475569] leading-relaxed">
                    Khối lượng điển hình:{' '}
                    <strong className="font-semibold tabular-nums text-[#14532D]">
                      {formatRange(activeProfile.typical_weight_g, ' g')}
                    </strong>
                    {formatDimensions(activeProfile.typical_dimensions_cm)
                      ? ` (${formatDimensions(activeProfile.typical_dimensions_cm)})`
                      : ''}
                    .
                  </p>
                  {activeProfile.internal_note && (
                    <p className="text-[11px] text-[#475569] leading-relaxed border-t border-[#DCFCE7] pt-2">
                      {activeProfile.internal_note}
                    </p>
                  )}
                </div>

                {/* HSV Color Reference */}
                <div className="rounded-xl border border-[#BBF7D0] bg-white p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#14532D]">
                    <Palette className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                    <span>Dải màu chuẩn HSV</span>
                  </div>
                  {activeProfile.hsv_reference ? (
                    <>
                      <dl className="grid grid-cols-3 gap-1.5 text-xs">
                        <div className="rounded-lg bg-[#F0FDF4] px-2 py-1.5">
                          <dt className="text-[10px] text-[#475569]">Hue (H)</dt>
                          <dd className="font-mono font-bold tabular-nums text-[#14532D]">
                            {formatRange(activeProfile.hsv_reference.hue_deg, '°')}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-[#F0FDF4] px-2 py-1.5">
                          <dt className="text-[10px] text-[#475569]">Sat (S)</dt>
                          <dd className="font-mono font-bold tabular-nums text-[#14532D]">
                            {formatRange(activeProfile.hsv_reference.saturation_pct, '%')}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-[#F0FDF4] px-2 py-1.5">
                          <dt className="text-[10px] text-[#475569]">Val (V)</dt>
                          <dd className="font-mono font-bold tabular-nums text-[#14532D]">
                            {formatRange(activeProfile.hsv_reference.value_pct, '%')}
                          </dd>
                        </div>
                      </dl>
                      {activeProfile.hsv_reference.description && (
                        <p className="text-[11px] text-[#475569] leading-relaxed">
                          {activeProfile.hsv_reference.description}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[#475569]">Đánh giá theo độ đồng đều màu tự nhiên của giống.</p>
                  )}

                  {Array.isArray(activeProfile.key_defects) && activeProfile.key_defects.length > 0 && (
                    <div className="border-t border-[#DCFCE7] pt-2 space-y-1.5">
                      <span className="block text-[11px] font-semibold text-[#475569]">
                        Khuyết tật trọng tâm cần quét
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {activeProfile.key_defects.map((defect, idx) => (
                          <span
                            key={`${activeProfile.code}-kd-${defect.code || idx}`}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              defect.critical
                                ? 'border-red-200 bg-red-50 text-[#DC2626]'
                                : 'border-amber-200 bg-amber-50 text-[#92400E]'
                            }`}
                          >
                            {defect.critical && (
                              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )}
                            <span>{defect.label || defect.code}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Scoring Weights (4 groups) */}
                <div className="rounded-xl border border-[#BBF7D0] bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#14532D]">
                    <SlidersHorizontal className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                    <span>Trọng số chấm điểm ({activeWeights.length} nhóm)</span>
                  </div>
                  {activeWeights.length > 0 ? (
                    <div className="space-y-2">
                      {activeWeights.map((w) => (
                        <div key={w.key} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-[#14532D]">{w.label}</span>
                            <span className="font-mono font-bold tabular-nums text-[#15803D]">
                              {w.pct}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#DCFCE7] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#15803D]"
                              style={{ width: `${Math.min(100, Math.max(0, w.pct))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#475569]">Áp dụng trọng số chuẩn tổng hợp AgriXanh AI.</p>
                  )}
                </div>
              </div>

              {/* 4-Grade Detailed Matrix Table */}
              {matrixRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-[#15803D] shrink-0" aria-hidden="true" />
                      <h4 className="font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D]">
                        Ma trận tiêu chuẩn phân hạng 4 cấp cho {getShortProduceLabel(activeProfile)}
                      </h4>
                    </div>
                    <span className="text-[11px] font-medium text-[#475569]">
                      Cuộn ngang trên màn hình nhỏ để đối chiếu đủ 4 hạng
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-[#BBF7D0]">
                    <table className="w-full min-w-[880px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#BBF7D0]">
                          <th
                            scope="col"
                            className="w-[18%] bg-[#F8FAFC] px-3.5 py-2.5 font-bold text-[#14532D]"
                          >
                            Tiêu chí đánh giá
                          </th>
                          <th
                            scope="col"
                            className="w-[20.5%] bg-[#DCFCE7] px-3.5 py-2.5 font-bold text-[#15803D] border-l border-[#86EFAC] whitespace-nowrap"
                          >
                            {normalizeQualityGrade(activeProfile.grade_criteria?.grade_1?.grade) || 'Loại 1'}
                          </th>
                          <th
                            scope="col"
                            className="w-[20.5%] bg-[#F0FDF4] px-3.5 py-2.5 font-bold text-[#14532D] border-l border-[#DCFCE7] whitespace-nowrap"
                          >
                            {normalizeQualityGrade(activeProfile.grade_criteria?.grade_2?.grade) || 'Loại 2'}
                          </th>
                          <th
                            scope="col"
                            className="w-[20.5%] bg-[#FEF3C7]/80 px-3.5 py-2.5 font-bold text-[#A16207] border-l border-amber-200 whitespace-nowrap"
                          >
                            {normalizeQualityGrade(
                              activeProfile.grade_criteria?.processing?.grade ||
                                activeProfile.grade_criteria?.grade_3?.grade
                            ) || 'Hàng chế biến'}
                          </th>
                          <th
                            scope="col"
                            className="w-[20.5%] bg-red-50/70 px-3.5 py-2.5 font-bold text-[#DC2626] border-l border-red-200 whitespace-nowrap"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                {normalizeQualityGrade(activeProfile.grade_criteria?.reject?.grade) ||
                                  'Hàng loại bỏ'}
                              </span>
                            </span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCFCE7] bg-white">
                        {matrixRows.map((row) => (
                          <tr key={row.key} className="hover:bg-[#F0FDF4]/30">
                            <th
                              scope="row"
                              className="bg-[#F8FAFC]/60 px-3.5 py-2.5 font-semibold text-[#14532D] align-top"
                            >
                              {row.label}
                            </th>
                            <td
                              className={`bg-[#F0FDF4]/55 px-3.5 py-2.5 align-top border-l border-[#BBF7D0] leading-relaxed ${
                                row.numeric
                                  ? 'font-mono font-bold tabular-nums text-[#15803D]'
                                  : 'text-[#14532D] font-medium'
                              }`}
                            >
                              {row.values[0]}
                            </td>
                            <td
                              className={`px-3.5 py-2.5 align-top border-l border-[#DCFCE7] leading-relaxed ${
                                row.numeric
                                  ? 'font-mono font-semibold tabular-nums text-[#14532D]'
                                  : 'text-[#14532D]'
                              }`}
                            >
                              {row.values[1]}
                            </td>
                            <td
                              className={`bg-[#FEF3C7]/35 px-3.5 py-2.5 align-top border-l border-amber-200/70 leading-relaxed ${
                                row.numeric
                                  ? 'font-mono font-semibold tabular-nums text-[#A16207]'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {row.values[2]}
                            </td>
                            <td
                              className={`bg-red-50/70 px-3.5 py-2.5 align-top border-l border-red-200/80 leading-relaxed ${
                                row.numeric
                                  ? 'font-mono font-bold tabular-nums text-[#DC2626]'
                                  : 'text-[#991B1B] font-medium'
                              }`}
                            >
                              {row.values[3]}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Methodology Footer Note */}
          {resolvedMethodology?.auto_approval_policy && (
            <div className="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/50 px-3.5 py-2.5 text-[11px] text-[#475569] leading-relaxed">
              <strong className="font-semibold text-[#14532D]">Nguyên tắc phân hạng &amp; tự duyệt: </strong>
              {resolvedMethodology.auto_approval_policy}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
