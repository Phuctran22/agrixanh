/**
 * Bộ tiêu chuẩn đánh giá chất lượng 6 nông sản chủ lực (Xoài, Cam, Táo, Thanh long, Cà chua, Khoai tây)
 * theo thang 4 hạng chuẩn AgriXanh: Loại 1 | Loại 2 | Hàng chế biến | Hàng loại bỏ.
 * Dùng làm dữ liệu fallback tức thì trong lúc tải API `/api/v1/ai/grading-standards` và `/api/v1/ai/fruit-profiles`.
 */

export const QUALITY_GRADES = [
  'Loại 1',
  'Loại 2',
  'Hàng chế biến',
  'Hàng loại bỏ',
];

export const LEGACY_GRADE_TO_CANONICAL = {
  'Loại 1 (Xuất sắc)': 'Loại 1',
  'Loại 2 (Đạt chuẩn)': 'Loại 2',
  'Loại 3 (Chế biến)': 'Hàng chế biến',
};

/**
 * Chuẩn hóa nhãn chất lượng (hỗ trợ cả nhãn 4 hạng mới lẫn nhãn 3 hạng lịch sử).
 * @param {string | null | undefined} grade
 * @returns {'Loại 1' | 'Loại 2' | 'Hàng chế biến' | 'Hàng loại bỏ' | string}
 */
export function normalizeQualityGrade(grade) {
  const raw = String(grade || '').trim();
  if (!raw) return '';
  if (LEGACY_GRADE_TO_CANONICAL[raw]) return LEGACY_GRADE_TO_CANONICAL[raw];
  if (raw.includes('Loại 1')) return 'Loại 1';
  if (raw.includes('Loại 2')) return 'Loại 2';
  if (raw.includes('Hàng loại bỏ') || raw.toLowerCase().includes('loại bỏ')) return 'Hàng loại bỏ';
  if (raw.includes('Hàng chế biến') || raw.includes('Loại 3') || raw.toLowerCase().includes('chế biến')) {
    return 'Hàng chế biến';
  }
  return raw;
}

/**
 * Kiểm tra kết quả AI có thuộc nhóm Hàng loại bỏ (bị chặn niêm yết cứng) hay không.
 * @param {Record<string, any> | null | undefined} result
 * @returns {boolean}
 */
export function isRejectedQualityResult(result) {
  if (!result || typeof result !== 'object') return false;
  if (result.is_rejected_quality === true) return true;
  const qualityGrade = String(result.quality_grade || '').trim();
  const finalLabel = String(result.final_label || '').trim();
  return qualityGrade === 'Hàng loại bỏ' || finalLabel === 'Hàng loại bỏ';
}

export const CORE_PRODUCE_CODES = [
  'xoai',
  'cam',
  'tao',
  'thanh_long',
  'ca_chua',
  'khoai_tay',
];

export const CORE_PRODUCE_SHORT_LABELS = {
  xoai: 'Xoài',
  cam: 'Cam',
  tao: 'Táo',
  thanh_long: 'Thanh long',
  ca_chua: 'Cà chua',
  khoai_tay: 'Khoai tây',
  khac: 'Nông sản khác',
};

export const CORE_PRODUCE_STANDARDS = [
  {
    code: 'xoai',
    name: 'Xoài Cát Hòa Lộc / Xoài Chu',
    varieties: 'Xoài Cát Hòa Lộc, Xoài Cát Chu, Xoài Keo chín',
    category: 'Trái cây',
    is_core: true,
    density_min: 0.98,
    density_max: 1.12,
    density_optimal: 1.05,
    typical_weight_g: [320, 650],
    typical_dimensions_cm: {
      length: [11.0, 16.0],
      width: [7.0, 9.5],
      height: [6.5, 8.8],
    },
    hsv_reference: {
      hue_deg: [38, 62],
      saturation_pct: [55, 90],
      value_pct: [65, 96],
      description: 'Vỏ chuyển vàng tươi đến vàng ươm đều, phấn trắng tự nhiên trên vai quả',
    },
    shelf_life_days_range: [4, 10],
    scoring_weights: {
      freshness: 35,
      defect: 30,
      color_uniformity: 20,
      internal_physical: 15,
    },
    key_defects: [
      { code: 'black_spot', label: 'Đốm đen / thán thư', critical: true },
      { code: 'sap_stain', label: 'Vết nhựa / ố mủ cuống', critical: false },
      { code: 'insect_bite', label: 'Vết ruồi vàng / châm côn trùng', critical: true },
      { code: 'bruise', label: 'Bầm mềm vai hoặc đầu quả', critical: false },
    ],
    safety_alerts: [
      'Xoài bị ruồi vàng đục hoặc thán thư ăn sâu dễ thối lan nhanh trong thùng đóng kín — xếp Hàng loại bỏ và chặn niêm yết.',
      'Tránh đóng gói xoài còn nhựa tươi dính vỏ vì mủ xoài gây cháy biểu bì và thâm đen sau 12–24 giờ.',
    ],
    internal_note:
      'Xoài già đủ độ có tỷ trọng 0.98–1.12 g/cm³ (chìm hoặc lơ lửng trong nước), thịt chắc mịn và độ đường Brix cao.',
    grade_criteria: {
      grade_1: {
        grade: 'Loại 1',
        freshness_min: 85,
        defect_area_max_pct: 2.0,
        color_uniformity_min_pct: 80,
        weight_g_min: 420,
        density_range: [1.0, 1.12],
        color_criteria: 'Vàng ươm đồng đều ≥ 80% diện tích vỏ, còn lớp phấn trắng mỏng tự nhiên',
        shape_criteria: 'Quả thuôn tròn cân đối, vai đầy, kích cỡ đồng đều, cuống ngắn tươi',
        surface_criteria: 'Vỏ căng mịn, không đốm thán thư, không chảy mủ, không vết ruồi vàng',
        internal_criteria: 'Thịt chắc dẻo, tỷ trọng ≥ 1.00 g/cm³, không sượng trắng hay xơ đen',
        shelf_life_days: '7–10 ngày (mát 12–14°C)',
      },
      grade_2: {
        grade: 'Loại 2',
        freshness_min: 75,
        defect_area_max_pct: 6.0,
        color_uniformity_min_pct: 65,
        weight_g_min: 320,
        density_range: [0.95, 1.14],
        color_criteria: 'Vàng pha xanh nhẹ phần đuôi quả, độ chín đạt chuẩn thu hoạch thương mại',
        shape_criteria: 'Dáng quả hài hòa, có thể hơi lệch nhẹ kích cỡ giữa các quả trong lô',
        surface_criteria: 'Cho phép vết nhựa khô hoặc trầy vỏ nông nhỏ ≤ 6% bề mặt, không thối mềm',
        internal_criteria: 'Thịt ngọt vừa, tỷ trọng 0.95–1.14 g/cm³, đạt chuẩn bán lẻ nội địa',
        shelf_life_days: '5–7 ngày (mát 12–15°C)',
      },
      processing: {
        grade: 'Hàng chế biến',
        freshness_min: 55,
        defect_area_max_pct: 18.0,
        color_uniformity_min_pct: 45,
        weight_g_min: 220,
        density_range: [0.88, 1.18],
        color_criteria: 'Màu không đều, chín mềm nhanh hoặc còn xanh non nhiều mảng',
        shape_criteria: 'Quả nhỏ, cong vẹo hoặc biến dạng rõ rệt nhưng phần thịt vẫn an toàn',
        surface_criteria: 'Có vết mủ đậm, rám nắng hoặc bầm nông 6–18%, chưa thối mốc hay dòi đục',
        internal_criteria: 'Thịt hơi mềm hoặc tỷ trọng thấp, phù hợp làm sinh tố, sấy dẻo, mứt (cần duyệt hồ sơ)',
        shelf_life_days: '2–3 ngày (chế biến sớm)',
      },
      reject: {
        grade: 'Hàng loại bỏ',
        freshness_max: 54,
        defect_area_min_pct: 18.1,
        color_uniformity_max_pct: 44,
        weight_g_max: 219,
        color_criteria: 'Thâm đen diện rộng, sạm úng hoặc đổi màu lên men chua',
        shape_criteria: 'Quả dập nát, xẹp nhũn biến dạng nặng, không còn cấu trúc thương phẩm',
        surface_criteria: 'Khuyết tật > 18%, thán thư ăn sâu, nấm mốc, chảy dịch hoặc ruồi vàng đục vào thịt quả',
        internal_criteria: 'Thối nhũn, lên men, có mùi lạ hoặc nhiễm sâu bệnh — chặn niêm yết hoàn toàn',
        shelf_life_days: '0 ngày (Loại hủy ngay)',
      },
    },
  },
  {
    code: 'cam',
    name: 'Cam Sành / Cam Vinh',
    varieties: 'Cam Sành Hàm Yên, Cam Vinh, Cam Xoàn, Cam Canh',
    category: 'Trái cây',
    is_core: true,
    density_min: 0.86,
    density_max: 1.04,
    density_optimal: 0.95,
    typical_weight_g: [180, 380],
    typical_dimensions_cm: {
      length: [7.0, 9.8],
      width: [7.0, 9.5],
      height: [6.8, 9.2],
    },
    hsv_reference: {
      hue_deg: [24, 52],
      saturation_pct: [58, 92],
      value_pct: [58, 92],
      description: 'Vỏ xanh bóng chuyển vàng cam tự nhiên theo giống, túi tinh dầu căng sáng',
    },
    shelf_life_days_range: [7, 15],
    scoring_weights: {
      freshness: 30,
      defect: 25,
      color_uniformity: 20,
      internal_physical: 25,
    },
    key_defects: [
      { code: 'mold', label: 'Nấm mốc xanh / mốc trắng vỏ', critical: true },
      { code: 'black_spot', label: 'Đốm đen / rám vỏ nặng', critical: false },
      { code: 'sunburn', label: 'Cháy nắng / sạm khô vỏ', critical: false },
      { code: 'bruise', label: 'Dập mềm múi / nhũn đáy quả', critical: true },
    ],
    safety_alerts: [
      'Nấm mốc xanh/trắng (Penicillium) trên vỏ cam lây lan rất nhanh sang cả lô — xếp Hàng loại bỏ và chặn niêm yết.',
      'Quả có tỷ trọng dưới 0.78 g/cm³ thường bị khô đầu múi (xốp tép) dù vỏ ngoài vẫn còn tươi.',
    ],
    internal_note:
      'Cam sành mọng nước có tỷ trọng 0.86–1.04 g/cm³; quả nhẹ xốp thường bị khô tép, vỏ quá dày hoặc thu hoạch non.',
    grade_criteria: {
      grade_1: {
        grade: 'Loại 1',
        freshness_min: 85,
        defect_area_max_pct: 3.0,
        color_uniformity_min_pct: 78,
        weight_g_min: 230,
        density_range: [0.9, 1.04],
        color_criteria: 'Màu đặc trưng giống sáng bóng, chín đều, cuống xanh bám chắc',
        shape_criteria: 'Quả tròn đều, đáy phẳng đẹp, không méo lệch, cầm chắc nặng tay',
        surface_criteria: 'Vỏ căng mịn, không mốc, không dập mềm, sẹo gió li ti ≤ 3% bề mặt',
        internal_criteria: 'Vỏ mỏng vừa, tép mọng nước, tỷ trọng ≥ 0.90 g/cm³, không khô đầu',
        shelf_life_days: '10–15 ngày (thoáng mát 8–12°C)',
      },
      grade_2: {
        grade: 'Loại 2',
        freshness_min: 75,
        defect_area_max_pct: 8.0,
        color_uniformity_min_pct: 62,
        weight_g_min: 180,
        density_range: [0.84, 1.06],
        color_criteria: 'Màu chuyển vàng/xanh tương đối đều, có thể rụng đài cuống nhẹ',
        shape_criteria: 'Hình dáng hơi không đều nhẹ, kích thước đồng bộ trong mức thương mại',
        surface_criteria: 'Cho phép vết rám vỏ, sẹo cành hoặc cháy nắng nhẹ ≤ 8% bề mặt, không mốc',
        internal_criteria: 'Mọng nước đạt chuẩn vắt/ăn tươi, tỷ trọng 0.84–1.06 g/cm³',
        shelf_life_days: '7–10 ngày (thoáng mát)',
      },
      processing: {
        grade: 'Hàng chế biến',
        freshness_min: 55,
        defect_area_max_pct: 20.0,
        color_uniformity_min_pct: 45,
        weight_g_min: 130,
        density_range: [0.76, 1.1],
        color_criteria: 'Vỏ sạm, loang màu hoặc nhăn mất nước nhẹ ở phần cuống',
        shape_criteria: 'Quả nhỏ, méo dáng hoặc vỏ sần dày không đạt chuẩn trưng bày siêu thị',
        surface_criteria: 'Rám vỏ, xước sẹo 8–20% bề mặt, tuyệt đối không có nấm mốc ăn vào múi',
        internal_criteria: 'Hơi khô đầu tép hoặc vị chua nhẹ, thích hợp ép nước/chế biến siro',
        shelf_life_days: '3–5 ngày (ưu tiên ép nước)',
      },
      reject: {
        grade: 'Hàng loại bỏ',
        freshness_max: 54,
        defect_area_min_pct: 20.1,
        color_uniformity_max_pct: 44,
        weight_g_max: 129,
        color_criteria: 'Vỏ thâm nhũn, bết mốc xanh/trắng hoặc héo teo mất nước nghiêm trọng',
        shape_criteria: 'Quả bẹp dập chảy dịch, nứt hở múi hoặc biến dạng do thối cuống',
        surface_criteria: 'Xuất hiện nấm mốc Penicillium, thối nhũn đáy quả, lỗ sâu đục hoặc khuyết tật > 20%',
        internal_criteria: 'Múi úng nước, lên men đắng hoặc nhiễm mốc — chặn niêm yết hoàn toàn',
        shelf_life_days: '0 ngày (Loại hủy ngay)',
      },
    },
  },
  {
    code: 'tao',
    name: 'Táo Envy / Táo Gala / Táo Xanh',
    varieties: 'Táo Envy, Táo Gala, Táo Fuji, Táo Xanh Ninh Thuận',
    category: 'Trái cây',
    is_core: true,
    density_min: 0.78,
    density_max: 0.94,
    density_optimal: 0.86,
    typical_weight_g: [150, 320],
    typical_dimensions_cm: {
      length: [6.8, 9.2],
      width: [6.8, 9.2],
      height: [6.2, 8.8],
    },
    hsv_reference: {
      hue_deg: [0, 35],
      saturation_pct: [45, 88],
      value_pct: [52, 92],
      description: 'Đỏ thẫm/đỏ sọc (Envy, Fuji) hoặc xanh sáng bóng (táo xanh), không thâm nâu',
    },
    shelf_life_days_range: [10, 25],
    scoring_weights: {
      freshness: 35,
      defect: 30,
      color_uniformity: 20,
      internal_physical: 15,
    },
    key_defects: [
      { code: 'bruise', label: 'Vết bầm lõm / thâm nâu thịt quả', critical: true },
      { code: 'crack', label: 'Nứt vỏ quanh hốc cuống', critical: false },
      { code: 'insect_bite', label: 'Lỗ sâu đục quả / châm côn trùng', critical: true },
      { code: 'mold', label: 'Thối nhũn / nấm mốc lõi hoặc vỏ', critical: true },
    ],
    safety_alerts: [
      'Vết bầm lõm xuyên vỏ hoặc nứt hở trên táo dễ sinh nấm mốc Penicillium (Patulin) — xếp Hàng loại bỏ ngay.',
      'Lỗ châm sâu đục quả thường gây hỏng lõi dù bên ngoài chỉ là chấm nhỏ.',
    ],
    internal_note:
      'Táo giòn chắc thịt có tỷ trọng 0.78–0.94 g/cm³; quả xốp bở hoặc héo lâu ngày sẽ giảm tỷ trọng rõ rệt.',
    grade_criteria: {
      grade_1: {
        grade: 'Loại 1',
        freshness_min: 86,
        defect_area_max_pct: 2.0,
        color_uniformity_min_pct: 82,
        weight_g_min: 200,
        density_range: [0.82, 0.94],
        color_criteria: 'Màu đỏ sọc hoặc xanh sáng đồng đều ≥ 82%, vỏ bóng tự nhiên không xỉn',
        shape_criteria: 'Quả tròn cân đối, hốc cuống nguyên vẹn, kích cỡ đồng nhất',
        surface_criteria: 'Vỏ láng mịn, không vết bầm lõm, không nứt vỏ, không lỗ sâu châm',
        internal_criteria: 'Thịt giòn mọng nước, tỷ trọng 0.82–0.94 g/cm³, không bở xốp',
        shelf_life_days: '18–25 ngày (kho lạnh 2–6°C)',
      },
      grade_2: {
        grade: 'Loại 2',
        freshness_min: 75,
        defect_area_max_pct: 6.0,
        color_uniformity_min_pct: 65,
        weight_g_min: 150,
        density_range: [0.76, 0.96],
        color_criteria: 'Màu đặc trưng giống khá đều, có vệt sáng nhẹ ở vùng che nắng',
        shape_criteria: 'Hơi lệch vai nhẹ, kích cỡ đạt chuẩn đóng khay bán lẻ',
        surface_criteria: 'Cho phép vết xước mảnh hoặc chấm rám nhỏ ≤ 6% bề mặt, không bầm sâu',
        internal_criteria: 'Thịt giòn vừa, tỷ trọng 0.76–0.96 g/cm³, đạt chuẩn ăn tươi',
        shelf_life_days: '10–15 ngày (ngăn mát 4–8°C)',
      },
      processing: {
        grade: 'Hàng chế biến',
        freshness_min: 55,
        defect_area_max_pct: 16.0,
        color_uniformity_min_pct: 45,
        weight_g_min: 110,
        density_range: [0.7, 1.0],
        color_criteria: 'Màu nhạt, không đều hoặc vỏ bắt đầu giảm độ bóng nhẹ',
        shape_criteria: 'Quả nhỏ, méo dáng rõ rệt nhưng phần thịt còn sử dụng tốt',
        surface_criteria: 'Có vết bầm nông, nứt cạn quanh cuống 6–16%, chưa thối mốc hay hở ruột',
        internal_criteria: 'Độ giòn giảm nhẹ, phù hợp làm nước ép, bánh táo, giấm táo',
        shelf_life_days: '4–7 ngày (chế biến sớm)',
      },
      reject: {
        grade: 'Hàng loại bỏ',
        freshness_max: 54,
        defect_area_min_pct: 16.1,
        color_uniformity_max_pct: 44,
        weight_g_max: 109,
        color_criteria: 'Vỏ thâm nâu đen diện rộng, nhăn héo quắt hoặc ố mốc trắng/xanh',
        shape_criteria: 'Quả lõm bẹp nặng, nứt toác lộ thịt quả hoặc dập vỡ',
        surface_criteria: 'Thối nhũn, nấm mốc lõi/vỏ (nguy cơ độc tố Patulin), lỗ sâu đục sâu hoặc khuyết tật > 16%',
        internal_criteria: 'Thâm lõi, thịt bở úng nước, có mùi lên men — chặn niêm yết hoàn toàn',
        shelf_life_days: '0 ngày (Loại hủy ngay)',
      },
    },
  },
  {
    code: 'thanh_long',
    name: 'Thanh long ruột đỏ / ruột trắng',
    varieties: 'Thanh long ruột đỏ Long An, Thanh long ruột trắng Bình Thuận',
    category: 'Trái cây',
    is_core: true,
    density_min: 0.92,
    density_max: 1.08,
    density_optimal: 1.0,
    typical_weight_g: [350, 650],
    typical_dimensions_cm: {
      length: [11.0, 15.5],
      width: [8.0, 10.5],
      height: [8.0, 10.5],
    },
    hsv_reference: {
      hue_deg: [330, 360],
      saturation_pct: [55, 92],
      value_pct: [55, 90],
      description: 'Vỏ hồng đỏ đến đỏ tím căng bóng, tai (vảy) xanh tươi đầu không héo khô',
    },
    shelf_life_days_range: [5, 12],
    scoring_weights: {
      freshness: 35,
      defect: 30,
      color_uniformity: 20,
      internal_physical: 15,
    },
    key_defects: [
      { code: 'black_spot', label: 'Đốm nâu / đốm trắng tắc kè', critical: true },
      { code: 'crack', label: 'Nứt thân quả do thừa nước', critical: true },
      { code: 'bruise', label: 'Dập tai / thâm mềm thân quả', critical: false },
      { code: 'mold', label: 'Nấm mốc đầu cuống / gốc tai', critical: true },
    ],
    safety_alerts: [
      'Thanh long bị nứt hở thân hoặc mốc gốc tai sẽ chảy nước và lên men rất nhanh — xếp Hàng loại bỏ ngay.',
      'Tai quả héo vàng hoàn toàn là dấu hiệu quả đã lưu kho lâu ngày, giảm mạnh độ ngọt và độ giòn.',
    ],
    internal_note:
      'Thanh long đạt chuẩn nặng chắc tay (0.92–1.08 g/cm³), thịt quả mọng giòn và vỏ không phồng rỗng.',
    grade_criteria: {
      grade_1: {
        grade: 'Loại 1',
        freshness_min: 85,
        defect_area_max_pct: 2.5,
        color_uniformity_min_pct: 80,
        weight_g_min: 420,
        density_range: [0.95, 1.08],
        color_criteria: 'Vỏ đỏ hồng căng bóng đều ≥ 80%, tai xanh tươi cứng cáp',
        shape_criteria: 'Quả bầu tròn đầy đặn, kích thước lớn đồng đều, cuống cắt gọn sạch',
        surface_criteria: 'Không đốm nâu/đốm trắng, không nứt vỏ, đầu tai không dập thối',
        internal_criteria: 'Ruột đặc mọng, tỷ trọng ≥ 0.95 g/cm³, vị ngọt thanh sắc nét',
        shelf_life_days: '8–12 ngày (lạnh 8–10°C)',
      },
      grade_2: {
        grade: 'Loại 2',
        freshness_min: 75,
        defect_area_max_pct: 7.0,
        color_uniformity_min_pct: 65,
        weight_g_min: 320,
        density_range: [0.9, 1.1],
        color_criteria: 'Vỏ đỏ tươi khá đều, đầu tai hơi chuyển vàng nhẹ không héo rũ',
        shape_criteria: 'Dáng quả cân đối, kích cỡ trung bình đạt chuẩn bán lẻ',
        surface_criteria: 'Cho phép sẹo gió hoặc đốm khô nông nhỏ ≤ 7% bề mặt, không nứt hở',
        internal_criteria: 'Thịt mọng nước ổn định, tỷ trọng 0.90–1.10 g/cm³',
        shelf_life_days: '5–8 ngày (mát 10–12°C)',
      },
      processing: {
        grade: 'Hàng chế biến',
        freshness_min: 55,
        defect_area_max_pct: 18.0,
        color_uniformity_min_pct: 45,
        weight_g_min: 220,
        density_range: [0.84, 1.12],
        color_criteria: 'Vỏ đỏ sẫm quá chín hoặc đỏ nhạt, tai héo vàng nhiều',
        shape_criteria: 'Quả nhỏ, dài thon hoặc vỏ hơi nhăn do mất nước',
        surface_criteria: 'Có đốm nâu khô, dập tai hoặc vết xước 7–18%, chưa thối vào ruột',
        internal_criteria: 'Ruột mềm hơn chuẩn tươi, thích hợp làm sinh tố, kem, thanh long sấy',
        shelf_life_days: '2–4 ngày (chế biến sớm)',
      },
      reject: {
        grade: 'Hàng loại bỏ',
        freshness_max: 54,
        defect_area_min_pct: 18.1,
        color_uniformity_max_pct: 44,
        weight_g_max: 219,
        color_criteria: 'Vỏ thâm đen, tai thối rũ nhớt hoặc bết mốc đầu cuống',
        shape_criteria: 'Quả nứt toác thân lộ ruột, dập bẹp chảy nước',
        surface_criteria: 'Nấm mốc gốc tai/cuống, đốm nâu ăn sâu gây thối mềm hoặc khuyết tật > 18%',
        internal_criteria: 'Ruột nhũn chảy dịch, lên men chua — chặn niêm yết hoàn toàn',
        shelf_life_days: '0 ngày (Loại hủy ngay)',
      },
    },
  },
  {
    code: 'ca_chua',
    name: 'Cà chua Đà Lạt',
    varieties: 'Cà chua Beef Đà Lạt, Cà chua Rita, Cà chua Bi hữu cơ',
    category: 'Rau củ',
    is_core: true,
    density_min: 0.92,
    density_max: 1.06,
    density_optimal: 0.99,
    typical_weight_g: [90, 220],
    typical_dimensions_cm: {
      length: [5.5, 8.2],
      width: [5.5, 8.2],
      height: [5.0, 7.5],
    },
    hsv_reference: {
      hue_deg: [0, 22],
      saturation_pct: [60, 95],
      value_pct: [58, 92],
      description: 'Đỏ cam đến đỏ chín mọng đồng đều, đài cuống xanh tươi không héo khô',
    },
    shelf_life_days_range: [4, 9],
    scoring_weights: {
      freshness: 35,
      defect: 30,
      color_uniformity: 20,
      internal_physical: 15,
    },
    key_defects: [
      { code: 'crack', label: 'Nứt vòng quanh cuống / nứt dọc thân', critical: true },
      { code: 'bruise', label: 'Dập mềm chảy nước', critical: true },
      { code: 'black_spot', label: 'Thối đít quả / đốm đen nấm', critical: true },
      { code: 'sunburn', label: 'Cháy nắng / sượng vai vàng', critical: false },
    ],
    safety_alerts: [
      'Cà chua nứt hở vỏ hoặc dập mềm chảy dịch rất dễ nhiễm vi sinh và làm thối cả khay — xếp Hàng loại bỏ ngay.',
      'Vết thối đen ở đáy quả (blossom-end rot) hoặc mốc cuống không được phép niêm yết thương mại.',
    ],
    internal_note:
      'Cà chua thịt đặc, nhiều bột, ít khoang rỗng đạt tỷ trọng 0.92–1.06 g/cm³.',
    grade_criteria: {
      grade_1: {
        grade: 'Loại 1',
        freshness_min: 85,
        defect_area_max_pct: 2.0,
        color_uniformity_min_pct: 82,
        weight_g_min: 120,
        density_range: [0.95, 1.06],
        color_criteria: 'Đỏ tươi hoặc đỏ cam chín đều ≥ 82%, không xanh vai, đài cuống xanh tươi',
        shape_criteria: 'Quả tròn căng hoặc múi beef cân đối, chắc tay không lõm mềm',
        surface_criteria: 'Vỏ bóng mịn căng mọng, không nứt cuống, không dập, không thối đít quả',
        internal_criteria: 'Cơm dày đặc ruột, tỷ trọng ≥ 0.95 g/cm³, ít hạt rỗng',
        shelf_life_days: '6–9 ngày (mát 10–13°C)',
      },
      grade_2: {
        grade: 'Loại 2',
        freshness_min: 75,
        defect_area_max_pct: 6.0,
        color_uniformity_min_pct: 65,
        weight_g_min: 90,
        density_range: [0.9, 1.08],
        color_criteria: 'Chín đỏ hồng khá đều, có thể hơi ngả cam nhẹ vùng vai quả',
        shape_criteria: 'Hình dáng tương đối đều, cho phép lệch nhẹ kích cỡ giữa các quả',
        surface_criteria: 'Cho phép vết sẹo nhỏ hoặc sạm nắng nông ≤ 6% bề mặt, không chảy nước',
        internal_criteria: 'Thịt mọng đạt chuẩn nấu ăn/salad, tỷ trọng 0.90–1.08 g/cm³',
        shelf_life_days: '4–6 ngày (thoáng mát)',
      },
      processing: {
        grade: 'Hàng chế biến',
        freshness_min: 55,
        defect_area_max_pct: 15.0,
        color_uniformity_min_pct: 45,
        weight_g_min: 60,
        density_range: [0.85, 1.1],
        color_criteria: 'Chín đỏ sẫm mềm hoặc loang xanh vàng nhiều mảng',
        shape_criteria: 'Quả nhỏ, méo múi rõ nhưng chưa bị thối hỏng sâu hay vỡ vỏ',
        surface_criteria: 'Có nứt cạn đã lành sẹo hoặc bầm nhẹ 6–15%, không mốc thối hay rỉ dịch',
        internal_criteria: 'Thịt mềm nhiều nước, ưu tiên nấu sốt cà chua, tương cà, chế biến ngay',
        shelf_life_days: '1–3 ngày (chế biến ngay)',
      },
      reject: {
        grade: 'Hàng loại bỏ',
        freshness_max: 54,
        defect_area_min_pct: 15.1,
        color_uniformity_max_pct: 44,
        weight_g_max: 59,
        color_criteria: 'Thâm đen đáy quả, loang mốc trắng/xám hoặc vỏ nhăn úng',
        shape_criteria: 'Quả dập vỡ chảy nước, nứt hở sâu lộ hạt/thịt quả',
        surface_criteria: 'Thối đít quả, dập chảy dịch, nấm mốc cuống hoặc khuyết tật > 15%',
        internal_criteria: 'Úng nước, lên men chua hoặc nhiễm nấm mốc — chặn niêm yết hoàn toàn',
        shelf_life_days: '0 ngày (Loại hủy ngay)',
      },
    },
  },
  {
    code: 'khoai_tay',
    name: 'Khoai tây Đà Lạt',
    varieties: 'Khoai tây hồng Đà Lạt, Khoai tây vàng Atlantic, Khoai tây bi',
    category: 'Rau củ',
    is_core: true,
    density_min: 1.05,
    density_max: 1.15,
    density_optimal: 1.1,
    typical_weight_g: [110, 280],
    typical_dimensions_cm: {
      length: [6.5, 10.5],
      width: [5.0, 7.5],
      height: [4.5, 6.8],
    },
    hsv_reference: {
      hue_deg: [24, 46],
      saturation_pct: [28, 62],
      value_pct: [50, 82],
      description: 'Vỏ vàng nâu sáng hoặc hồng đất đồng đều, khô ráo, tuyệt đối không ánh xanh lục',
    },
    shelf_life_days_range: [14, 30],
    scoring_weights: {
      freshness: 30,
      defect: 35,
      color_uniformity: 15,
      internal_physical: 20,
    },
    key_defects: [
      { code: 'greening', label: 'Xanh vỏ (Nguy cơ độc tố Solanine)', critical: true },
      { code: 'sprouting', label: 'Mọc mầm (Nguy cơ độc tố Solanine)', critical: true },
      { code: 'mold', label: 'Thối mềm / nấm mốc bề mặt củ', critical: true },
      { code: 'crack', label: 'Nứt củ / sâu đục khoai', critical: false },
    ],
    safety_alerts: [
      'CẢNH BÁO AN TOÀN SOLANINE: Khoai tây bị xanh vỏ hoặc mọc mầm chứa hàm lượng glycoalkaloid (Solanine) cao, gây ngộ độc tiêu hóa/thần kinh — hệ thống tự động xếp Hàng loại bỏ và CHẶN CỨNG niêm yết.',
      'Bảo quản khoai tây ở nơi khô thoáng, tránh ánh sáng trực tiếp để ngăn hiện tượng quang hợp gây xanh vỏ.',
    ],
    internal_note:
      'Khoai tây đặc bột, giàu tinh bột có tỷ trọng cao 1.05–1.15 g/cm³; củ mềm nhăn mất nước hoặc rỗng tâm sẽ giảm tỷ trọng dưới 1.03 g/cm³.',
    grade_criteria: {
      grade_1: {
        grade: 'Loại 1',
        freshness_min: 85,
        defect_area_max_pct: 2.0,
        color_uniformity_min_pct: 78,
        weight_g_min: 140,
        density_range: [1.07, 1.15],
        color_criteria: 'Vỏ vàng sáng/hồng đất đều màu, tuyệt đối không mảng xanh lục',
        shape_criteria: 'Củ bầu dục đầy đặn, mắt nông, kích cỡ đồng đều, chắc cứng',
        surface_criteria: 'Vỏ khô ráo sạch đất, không mọc mầm, không xanh vỏ, không sâu đục hay nứt',
        internal_criteria: 'Củ đặc bột, tỷ trọng ≥ 1.07 g/cm³, không rỗng tâm hay thâm đen lõi',
        shelf_life_days: '20–30 ngày (khô tối 8–12°C)',
      },
      grade_2: {
        grade: 'Loại 2',
        freshness_min: 75,
        defect_area_max_pct: 6.0,
        color_uniformity_min_pct: 62,
        weight_g_min: 100,
        density_range: [1.03, 1.16],
        color_criteria: 'Vỏ vàng nâu tự nhiên, tuyệt đối không xanh vỏ, cho phép dính ít đất khô',
        shape_criteria: 'Hình dáng hơi không đều nhẹ, kích cỡ thương mại phổ thông',
        surface_criteria: 'Không mọc mầm, không xanh vỏ; cho phép trầy vỏ nông hoặc sẹo cạn ≤ 6%',
        internal_criteria: 'Độ bột đạt chuẩn chiên/hầm, tỷ trọng 1.03–1.16 g/cm³',
        shelf_life_days: '14–20 ngày (khô ráo, tránh sáng)',
      },
      processing: {
        grade: 'Hàng chế biến',
        freshness_min: 55,
        defect_area_max_pct: 15.0,
        color_uniformity_min_pct: 45,
        weight_g_min: 70,
        density_range: [0.98, 1.18],
        color_criteria: 'Vỏ sẫm màu không đều hoặc hơi nhăn mất nước (tuyệt đối không xanh vỏ)',
        shape_criteria: 'Củ nhỏ, méo dáng hoặc có vết cắt thu hoạch nông đã khô mặt',
        surface_criteria: 'Trầy xước, nứt cạn 6–15%, không mọc mầm, không xanh vỏ và không mốc thối',
        internal_criteria: 'Tinh bột thấp hơn chuẩn hoặc củ hơi mềm, dùng sơ chế gọt sâu / làm tinh bột',
        shelf_life_days: '5–10 ngày (kiểm tra kỹ trước khi dùng)',
      },
      reject: {
        grade: 'Hàng loại bỏ',
        freshness_max: 54,
        defect_area_min_pct: 15.1,
        color_uniformity_max_pct: 44,
        weight_g_max: 69,
        color_criteria: 'Xuất hiện mảng xanh lục (Solanine), thâm đen úng nước hoặc mốc trắng',
        shape_criteria: 'Củ mọc mầm dài, mềm nhũn teo quắt hoặc vỡ nát chảy nước',
        surface_criteria: 'Xanh vỏ, mọc mầm (độc tố Solanine), thối mềm, nấm mốc hoặc khuyết tật > 15%',
        internal_criteria: 'Nguy cơ ngộ độc Solanine hoặc thối rỗng lõi — chặn niêm yết hoàn toàn',
        shelf_life_days: '0 ngày (Loại hủy an toàn)',
      },
    },
  },
];

export const FALLBACK_OTHER_PROFILE = {
  code: 'khac',
  name: 'Nông sản khác',
  varieties: 'Rau củ quả tươi khác ngoài 6 nông sản chủ lực',
  category: 'Khác',
  is_core: false,
  density_min: 0.75,
  density_max: 1.12,
  density_optimal: 0.95,
  typical_weight_g: [100, 1500],
  typical_dimensions_cm: {
    length: [5.0, 18.0],
    width: [5.0, 15.0],
    height: [5.0, 15.0],
  },
  internal_note: 'Khoảng tỷ trọng tham chiếu chung (0.75–1.12 g/cm³) cho nông sản tươi.',
  grade_criteria: {
    grade_1: {
      grade: 'Loại 1',
      freshness_min: 85,
      defect_area_max_pct: 3.0,
      color_uniformity_min_pct: 78,
      density_range: [0.8, 1.12],
      color_criteria: 'Màu sắc tự nhiên tươi sáng đồng đều theo đặc trưng giống',
      shape_criteria: 'Hình dáng cân đối, kích thước đồng đều, nguyên vẹn cuống/lá',
      surface_criteria: 'Bề mặt sạch, không sâu bệnh, không dập nát, khuyết tật ≤ 3%',
      internal_criteria: 'Chắc tay, đúng độ chín/độ già thu hoạch, không xốp rỗng',
      shelf_life_days: 'Tối ưu theo nhóm nông sản',
    },
    grade_2: {
      grade: 'Loại 2',
      freshness_min: 75,
      defect_area_max_pct: 8.0,
      color_uniformity_min_pct: 62,
      density_range: [0.75, 1.15],
      color_criteria: 'Màu sắc tương đối đều, đạt chuẩn bán lẻ thương mại',
      shape_criteria: 'Cho phép chênh lệch nhẹ về kích cỡ hoặc hình dáng trong lô',
      surface_criteria: 'Cho phép trầy xước hoặc sẹo cạn ≤ 8%, không thối mốc',
      internal_criteria: 'Chất lượng bên trong ổn định, đáp ứng nhu cầu tiêu dùng tươi',
      shelf_life_days: 'Tiêu chuẩn thương mại',
    },
    processing: {
      grade: 'Hàng chế biến',
      freshness_min: 55,
      defect_area_max_pct: 18.0,
      color_uniformity_min_pct: 45,
      density_range: [0.7, 1.2],
      color_criteria: 'Màu kém đều, chín nhanh hoặc hơi sạm vỏ ngoài',
      shape_criteria: 'Kích cỡ nhỏ, méo dáng rõ nhưng phần ăn được vẫn đảm bảo vệ sinh',
      surface_criteria: 'Khuyết tật ngoại quan 8–18%, chưa xuất hiện mốc thối hay chảy nước',
      internal_criteria: 'Ưu tiên sơ chế, ép nước, nấu sốt hoặc chế biến sớm (cần duyệt hồ sơ)',
      shelf_life_days: '1–4 ngày (chế biến sớm)',
    },
    reject: {
      grade: 'Hàng loại bỏ',
      freshness_max: 54,
      defect_area_min_pct: 18.1,
      color_uniformity_max_pct: 44,
      color_criteria: 'Thâm đen, úng nước, mốc hoặc đổi màu bất thường gây mất an toàn',
      shape_criteria: 'Dập nát, vỡ hở thịt quả hoặc biến dạng nặng do hư hỏng',
      surface_criteria: 'Nấm mốc, thối nhũn, sâu đục sâu, dấu hiệu độc tố hoặc khuyết tật > 18%',
      internal_criteria: 'Không đảm bảo an toàn thực phẩm — hệ thống chặn niêm yết hoàn toàn',
      shelf_life_days: '0 ngày (Loại hủy ngay)',
    },
  },
};

export const ALL_FALLBACK_FRUIT_PROFILES = [...CORE_PRODUCE_STANDARDS, FALLBACK_OTHER_PROFILE];

export const DEFAULT_GRADING_METHODOLOGY = {
  steps: [
    'Tầng 1: Tiền xử lý ảnh, kiểm tra độ sáng/độ nét và trích xuất chỉ số màu RGB/HSV.',
    'Tầng 2A: AI Vision nhận diện khuyết tật bề mặt, độ chín, nguy cơ hỏng sớm và cảnh báo an toàn.',
    'Tầng 2B: Tính thể tích ellipsoid và tỷ trọng vật lý (g/cm³) để ước lượng độ đặc ruột.',
    'Tầng 3 & 4: Chấm điểm trọng số, suy luận mờ Fuzzy Logic theo thang 4 hạng (Loại 1, Loại 2, Hàng chế biến, Hàng loại bỏ) và niêm phong SHA-256.',
  ],
  auto_approval_policy:
    'Tự động duyệt khi độ tươi ≥ 75/100, đạt Loại 1 hoặc Loại 2, không có nguy cơ hỏng sớm mức cao, không bất thường tỷ trọng và không vướng cảnh báo an toàn. Nhóm Hàng chế biến cần gửi hồ sơ xét duyệt thủ công; nhóm Hàng loại bỏ (hư hỏng, nấm mốc, khoai tây xanh vỏ/mọc mầm) bị chặn cứng niêm yết.',
};

const PRODUCE_KEYWORDS = [
  {
    code: 'khoai_tay',
    keywords: ['khoai tay', 'khoai_tay', 'khoai hong da lat', 'potato'],
  },
  {
    code: 'thanh_long',
    keywords: ['thanh long', 'thanh_long', 'dragon fruit', 'dragonfruit'],
  },
  {
    code: 'ca_chua',
    keywords: ['ca chua', 'ca_chua', 'tomato'],
  },
  {
    code: 'xoai',
    keywords: ['xoai', 'cat hoa loc', 'cat chu', 'mango'],
  },
  {
    code: 'cam',
    keywords: ['cam sanh', 'cam vinh', 'cam xoan', 'cam canh', 'cam mat', 'orange'],
    wordBoundary: ['cam'],
  },
  {
    code: 'tao',
    keywords: ['tao envy', 'tao gala', 'tao fuji', 'tao do', 'tao xanh', 'tao ninh thuan', 'apple'],
    wordBoundary: ['tao'],
  },
];

function stripVietnameseDiacritics(input) {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9_\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Nhận diện mã nông sản chủ lực (1 trong 6 mã backend) từ tên sản phẩm tiếng Việt.
 * @param {string} name
 * @returns {'xoai'|'cam'|'tao'|'thanh_long'|'ca_chua'|'khoai_tay'|null}
 */
export function detectProduceCodeFromName(name) {
  const normalized = stripVietnameseDiacritics(name);
  if (!normalized) return null;

  for (const entry of PRODUCE_KEYWORDS) {
    if (entry.keywords.some((kw) => normalized.includes(kw))) {
      return entry.code;
    }
    if (entry.wordBoundary) {
      const tokens = normalized.split(' ');
      if (entry.wordBoundary.some((word) => tokens.includes(word))) {
        return entry.code;
      }
    }
  }
  return null;
}

export function getShortProduceLabel(profileOrCode) {
  if (!profileOrCode) return '';
  const code = typeof profileOrCode === 'string' ? profileOrCode : profileOrCode.code;
  if (CORE_PRODUCE_SHORT_LABELS[code]) return CORE_PRODUCE_SHORT_LABELS[code];
  if (typeof profileOrCode === 'object' && profileOrCode.name) return profileOrCode.name;
  return String(code || '');
}
