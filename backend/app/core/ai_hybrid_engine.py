"""Hybrid Explainable AI Vision engine (4-step pipeline) using pure Pillow & Python stdlib."""

from __future__ import annotations

import copy
import hashlib
from io import BytesIO
import json
import math
import re
from typing import Any

from PIL import Image, ImageFilter, ImageStat, UnidentifiedImageError

GRADES = ("Loại 1", "Loại 2", "Hàng chế biến", "Hàng loại bỏ")
LEGACY_GRADE_MAP: dict[str, str] = {
    "Loại 1 (Xuất sắc)": GRADES[0],
    "Loại 2 (Đạt chuẩn)": GRADES[1],
    "Loại 3 (Chế biến)": GRADES[2],
}
FUZZY_CENTROIDS: dict[str, float] = {
    GRADES[0]: 92.0,
    GRADES[1]: 70.0,
    GRADES[2]: 46.0,
    GRADES[3]: 18.0,
}
GENESIS_HASH = "0" * 64


def normalize_grade_label(label: str | None) -> str | None:
    """Map legacy 3-tier grade labels to the canonical 4-tier AgriXanh grading scale."""
    if label is None:
        return None
    cleaned = str(label).strip()
    if cleaned in LEGACY_GRADE_MAP:
        return LEGACY_GRADE_MAP[cleaned]
    if cleaned in GRADES:
        return cleaned
    return cleaned


def is_rejected_grade(label: str | None) -> bool:
    """Return True when the normalized grade label is 'Hàng loại bỏ'."""
    return normalize_grade_label(label) == GRADES[3]

MATURITY_LABELS: dict[str, str] = {
    "unripe": "Còn xanh / Chưa chín",
    "harvest_ready": "Đạt độ thu hoạch",
    "ripe": "Chín tới (Ăn ngay)",
    "overripe": "Quá chín (Cần tiêu thụ/chế biến ngay)",
}

EARLY_DECAY_LABELS: dict[str, str] = {
    "none": "Không có",
    "low": "Thấp",
    "medium": "Trung bình",
    "high": "Cao (Cảnh báo)",
}

DEFECT_LABELS: dict[str, str] = {
    "insect_bite": "Vết châm côn trùng",
    "sap_stain": "Vết nhựa / ố mủ",
    "black_spot": "Đốm đen / thán thư",
    "bruise": "Vết bầm dập",
    "crack": "Nứt vỏ",
    "sunburn": "Cháy nắng",
    "mold": "Nấm mốc",
    "sprouting": "Mọc mầm (Cảnh báo an toàn)",
    "greening": "Xanh vỏ / Nhiễm Solanine",
    "other": "Khuyết tật bề mặt khác",
}


def _defect_spec(code: str, *, critical: bool = False) -> dict[str, Any]:
    return {
        "code": code,
        "label": DEFECT_LABELS.get(code, DEFECT_LABELS["other"]),
        "critical": critical,
    }


FRUIT_PROFILES: dict[str, dict[str, Any]] = {
    "xoai": {
        "code": "xoai",
        "name": "Xoài",
        "varieties": "Xoài Cát Hòa Lộc / Xoài Chu",
        "category": "Trái cây",
        "is_core": True,
        "keywords": ["xoài", "xoai", "mango", "cát hòa lộc", "cat hoa loc", "xoài chu", "xoai chu"],
        "density_min": 0.98,
        "density_max": 1.12,
        "density_optimal": 1.05,
        "typical_weight_g": [320, 650],
        "typical_dimensions_cm": {"length": [11.0, 16.0], "width": [7.0, 9.5], "height": [6.5, 8.8]},
        "hsv_reference": {
            "hue_deg": [35, 65],
            "saturation_pct": [55, 95],
            "value_pct": [55, 95],
            "description": "Vỏ vàng ươm đến vàng ánh xanh đều màu (Hue 35°–65°), có lớp phấn trắng tự nhiên.",
        },
        "shelf_life_days_range": [5, 10],
        "scoring_weights": {
            "freshness": 0.30,
            "defect": 0.30,
            "color_maturity": 0.20,
            "physical_density": 0.20,
        },
        "key_defects": [
            _defect_spec("black_spot"),
            _defect_spec("sap_stain"),
            _defect_spec("insect_bite"),
            _defect_spec("bruise"),
            _defect_spec("sunburn"),
            _defect_spec("mold", critical=True),
        ],
        "safety_alerts": [
            "Đốm đen thán thư lan rộng ở đầu cuống hoặc nấm mốc (medium/high) làm thối ruột nhanh và bắt buộc xếp Hàng loại bỏ.",
            "Vết nhựa mủ cháy vỏ nhẹ không gây độc nhưng làm giảm thời hạn bảo quản và thẩm mỹ thương mại.",
        ],
        "internal_note": (
            "Xoài già đủ độ có tỷ trọng 0.98–1.12 g/cm³ (chìm hoặc lơ lửng trong nước), "
            "thịt quả chắc mịn, ít xơ và đạt độ ngọt Brix cao."
        ),
        "grade_criteria": {
            "grade_1": {
                "grade": GRADES[0],
                "freshness_min": 85,
                "defect_area_max_pct": 3.0,
                "color_uniformity_min_pct": 70,
                "weight_g_min": 400,
                "density_range": [0.98, 1.12],
                "color_criteria": "Vỏ vàng tươi hoặc vàng ửng hồng đều màu, còn lớp phấn trắng mỏng tự nhiên.",
                "shape_criteria": "Quả thuôn cân đối, vai đầy, eo tròn, kích thước đồng đều, không méo vẹo.",
                "surface_criteria": "Vỏ láng mịn, cuống xanh tươi không chảy mủ, không đốm thán thư, tổng khuyết tật <= 3%.",
                "internal_criteria": "Thịt chắc đặc ruột, tỷ trọng 0.98–1.12 g/cm³, độ đường cao, không sượng tâm.",
                "shelf_life_days": "7–10 ngày",
            },
            "grade_2": {
                "grade": GRADES[1],
                "freshness_min": 65,
                "defect_area_max_pct": 12.0,
                "color_uniformity_min_pct": 50,
                "weight_g_min": 320,
                "density_range": [0.90, 1.16],
                "color_criteria": "Màu vàng pha xanh nhẹ hoặc chín chưa thật đồng đều nhưng sáng vỏ.",
                "shape_criteria": "Hình dáng tương đối cân đối, cho phép lệch kích thước nhẹ trong lô.",
                "surface_criteria": "Cho phép vết nhựa nhỏ, đốm cám hoặc xước vỏ nhẹ không ăn sâu vào thịt, không mốc/thối, khuyết tật <= 12%.",
                "internal_criteria": "Thịt quả đạt chuẩn thương mại, tỷ trọng 0.90–1.16 g/cm³, không thối nhũn.",
                "shelf_life_days": "5–7 ngày",
            },
            "processing": {
                "grade": GRADES[2],
                "freshness_min": 40,
                "defect_area_max_pct": 25.0,
                "color_uniformity_min_pct": 30,
                "weight_g_min": 200,
                "density_range": [0.76, 1.22],
                "color_criteria": "Chín kỹ, màu vỏ không đồng đều hoặc rám nắng rõ nhưng thịt quả còn nguyên vẹn.",
                "shape_criteria": "Quả nhỏ dưới chuẩn, lệch cỡ hoặc hơi méo nhẹ.",
                "surface_criteria": "Khuyết tật 12.1–25% (xước vỏ, vết nhựa mủ cục bộ); KHÔNG nấm mốc, KHÔNG thối lan rộng, phù hợp ép nước/làm mứt/sấy.",
                "internal_criteria": "Thịt chín mềm hơn chuẩn tươi nhưng không hư hỏng vi sinh; không tự duyệt bán tươi, cần duyệt tay.",
                "shelf_life_days": "2–4 ngày (chế biến ngay)",
            },
            "reject": {
                "grade": GRADES[3],
                "freshness_min": 0,
                "defect_area_max_pct": 100.0,
                "color_uniformity_min_pct": 0,
                "weight_g_min": 0,
                "density_range": [0.0, 2.5],
                "color_criteria": "Vỏ thâm đen diện rộng, úng nước hoặc lên men chua.",
                "shape_criteria": "Dập nát biến dạng, rỉ nước hoặc hỏng cấu trúc quả.",
                "surface_criteria": "Độ tươi < 40, khuyết tật > 25%, thối nhũn lan rộng, nấm mốc (medium/high) hoặc nguy cơ hư hỏng sớm mức cao — CHẶN tuyệt đối.",
                "internal_criteria": "Hư hỏng/nhiễm nấm vi sinh, tuyệt đối không bán tươi lẫn chế biến.",
                "shelf_life_days": "0 ngày (Loại bỏ ngay)",
            },
        },
    },
    "cam": {
        "code": "cam",
        "name": "Cam",
        "varieties": "Cam Sành / Cam Vinh / Cam Xoàn",
        "category": "Trái cây",
        "is_core": True,
        "keywords": ["cam", "cam sành", "cam sanh", "cam vinh", "cam xoàn", "cam xoan", "cam canh", "orange"],
        "density_min": 0.86,
        "density_max": 1.04,
        "density_optimal": 0.95,
        "typical_weight_g": [180, 380],
        "typical_dimensions_cm": {"length": [7.0, 9.8], "width": [7.0, 9.5], "height": [6.8, 9.2]},
        "hsv_reference": {
            "hue_deg": [20, 48],
            "saturation_pct": [50, 95],
            "value_pct": [45, 92],
            "description": "Màu cam tươi hoặc xanh ánh vàng sáng (Cam Sành chín rám tự nhiên), túi tinh dầu căng.",
        },
        "shelf_life_days_range": [7, 14],
        "scoring_weights": {
            "freshness": 0.30,
            "defect": 0.30,
            "color_maturity": 0.20,
            "physical_density": 0.20,
        },
        "key_defects": [
            _defect_spec("black_spot"),
            _defect_spec("insect_bite"),
            _defect_spec("sunburn"),
            _defect_spec("mold", critical=True),
            _defect_spec("bruise"),
        ],
        "safety_alerts": [
            "Nấm mốc xanh/trắng ở cuống hoặc vỏ cam lây lan rất nhanh sang cả lô hàng.",
            "Quả nhẹ bất thường (tỷ trọng < 0.76 g/cm³) thường bị khô tép, xốp cùi hoặc sượng nước.",
        ],
        "internal_note": (
            "Cam mọng nước có tỷ trọng 0.86–1.04 g/cm³, cầm nặng chắc tay; "
            "tỷ trọng thấp cảnh báo vỏ dày, khô đầu hoặc thiếu nước."
        ),
        "grade_criteria": {
            "grade_1": {
                "grade": GRADES[0],
                "freshness_min": 85,
                "defect_area_max_pct": 3.0,
                "color_uniformity_min_pct": 70,
                "weight_g_min": 230,
                "density_range": [0.86, 1.04],
                "color_criteria": "Vỏ tươi sáng, bóng tinh dầu, màu cam vàng hoặc xanh ánh vàng đặc trưng giống.",
                "shape_criteria": "Quả tròn đều, đáy phẳng, đài cuống xanh nguyên vẹn không rụng.",
                "surface_criteria": "Vỏ căng, không nấm mốc, không bầm nhũn, tổng khuyết tật bề mặt <= 3%.",
                "internal_criteria": "Nặng chắc tay, tỷ trọng 0.86–1.04 g/cm³, tép mọng nước, vị ngọt thanh.",
                "shelf_life_days": "10–14 ngày",
            },
            "grade_2": {
                "grade": GRADES[1],
                "freshness_min": 65,
                "defect_area_max_pct": 12.0,
                "color_uniformity_min_pct": 50,
                "weight_g_min": 180,
                "density_range": [0.78, 1.10],
                "color_criteria": "Màu vỏ hơi rám nắng nhẹ hoặc chuyển màu chưa đều giữa các vùng vỏ.",
                "shape_criteria": "Quả tròn tương đối, chênh lệch kích thước mức nhẹ.",
                "surface_criteria": "Cho phép đốm cám, sẹo gió hoặc cháy nắng nhẹ ngoài vỏ, không mốc/thối, khuyết tật <= 12%.",
                "internal_criteria": "Tép mọng đạt chuẩn thương mại, tỷ trọng 0.78–1.10 g/cm³.",
                "shelf_life_days": "7–10 ngày",
            },
            "processing": {
                "grade": GRADES[2],
                "freshness_min": 40,
                "defect_area_max_pct": 25.0,
                "color_uniformity_min_pct": 30,
                "weight_g_min": 120,
                "density_range": [0.65, 1.18],
                "color_criteria": "Vỏ rám nắng nhiều, sạm vỏ ngoài hoặc chuyển sắc không đều nhưng ruột còn tươi.",
                "shape_criteria": "Quả nhỏ dưới chuẩn, lệch cỡ hoặc hơi méo nhẹ.",
                "surface_criteria": "Khuyết tật vỏ 12.1–25% (sẹo gió, cháy nắng cục bộ); KHÔNG nấm mốc, KHÔNG thối nhũn — phù hợp ép nước/làm mứt vỏ.",
                "internal_criteria": "Tép cam còn sạch mùi, không lên men chua; không tự duyệt bán tươi, cần duyệt tay.",
                "shelf_life_days": "3–6 ngày (ưu tiên ép nước)",
            },
            "reject": {
                "grade": GRADES[3],
                "freshness_min": 0,
                "defect_area_max_pct": 100.0,
                "color_uniformity_min_pct": 0,
                "weight_g_min": 0,
                "density_range": [0.0, 2.5],
                "color_criteria": "Vỏ mốc xanh/trắng, úng nâu lan rộng hoặc héo khô đen.",
                "shape_criteria": "Dập nát chảy nước, nhũn đầu cuống hoặc biến dạng nặng.",
                "surface_criteria": "Độ tươi < 40, khuyết tật > 25%, phát hiện nấm mốc (medium/high), thối nhũn hoặc nguy cơ hư hỏng sớm mức cao — CHẶN tuyệt đối.",
                "internal_criteria": "Nhiễm mốc/lên men chua, nguy cơ lây hỏng cả lô — tuyệt đối không bán tươi lẫn chế biến.",
                "shelf_life_days": "0 ngày (Loại bỏ ngay)",
            },
        },
    },
    "tao": {
        "code": "tao",
        "name": "Táo",
        "varieties": "Táo Gala / Fuji / Táo xanh",
        "category": "Trái cây",
        "is_core": True,
        "keywords": ["táo", "tao", "apple", "fuji", "gala", "envy", "táo xanh", "tao xanh"],
        "density_min": 0.78,
        "density_max": 0.92,
        "density_optimal": 0.85,
        "typical_weight_g": [150, 300],
        "typical_dimensions_cm": {"length": [6.5, 8.8], "width": [6.5, 8.8], "height": [6.0, 8.5]},
        "hsv_reference": {
            "hue_deg": [0, 35],
            "saturation_pct": [40, 92],
            "value_pct": [45, 92],
            "description": "Đỏ sọc hồng/đỏ tươi (Fuji, Gala) hoặc xanh sáng bóng (táo xanh), bề mặt căng mịn.",
        },
        "shelf_life_days_range": [14, 30],
        "scoring_weights": {
            "freshness": 0.30,
            "defect": 0.30,
            "color_maturity": 0.20,
            "physical_density": 0.20,
        },
        "key_defects": [
            _defect_spec("bruise"),
            _defect_spec("black_spot"),
            _defect_spec("crack"),
            _defect_spec("insect_bite"),
            _defect_spec("mold", critical=True),
        ],
        "safety_alerts": [
            "Vết bầm dập hoặc nứt vỏ ở táo dễ sinh nấm mốc Penicillium (Patulin) nếu bảo quản lâu.",
            "Táo có tỷ trọng < 0.69 g/cm³ cảnh báo thịt bột, mất độ giòn hoặc tồn kho quá lâu.",
        ],
        "internal_note": (
            "Táo giòn tươi có tỷ trọng 0.78–0.92 g/cm³ nhờ cấu trúc tế bào chứa khí mịn đồng đều; "
            "tỷ trọng quá thấp báo hiệu táo bị bột, héo xốp hoặc mất nước."
        ),
        "grade_criteria": {
            "grade_1": {
                "grade": GRADES[0],
                "freshness_min": 85,
                "defect_area_max_pct": 2.5,
                "color_uniformity_min_pct": 72,
                "weight_g_min": 190,
                "density_range": [0.78, 0.92],
                "color_criteria": "Màu đỏ sọc/đỏ tươi hoặc xanh sáng đặc trưng giống, lên màu đều >= 72% bề mặt.",
                "shape_criteria": "Quả cân xứng, rốn quả sạch, cuống nguyên vẹn không dập nát.",
                "surface_criteria": "Vỏ căng bóng, không vết bầm dập, không nứt vỏ hay đốm đen sâu, khuyết tật <= 2.5%.",
                "internal_criteria": "Thịt giòn chắc, nhiều nước, tỷ trọng 0.78–0.92 g/cm³, không bị bột ruột.",
                "shelf_life_days": "20–30 ngày",
            },
            "grade_2": {
                "grade": GRADES[1],
                "freshness_min": 65,
                "defect_area_max_pct": 10.0,
                "color_uniformity_min_pct": 52,
                "weight_g_min": 150,
                "density_range": [0.71, 0.98],
                "color_criteria": "Lên màu khá, có vùng chuyển sắc xanh vàng nhẹ ở phần vai/đáy quả.",
                "shape_criteria": "Hình dáng cân đối ở mức khá, cho phép lệch nhỏ về kích cỡ.",
                "surface_criteria": "Cho phép đốm cám nhỏ hoặc vết trầy cạn đã lành vỏ, không bầm thối/mốc, khuyết tật <= 10%.",
                "internal_criteria": "Độ giòn và độ ngọt đạt chuẩn thương mại, tỷ trọng 0.71–0.98 g/cm³.",
                "shelf_life_days": "14–20 ngày",
            },
            "processing": {
                "grade": GRADES[2],
                "freshness_min": 40,
                "defect_area_max_pct": 25.0,
                "color_uniformity_min_pct": 30,
                "weight_g_min": 100,
                "density_range": [0.60, 1.04],
                "color_criteria": "Vỏ xỉn màu nhẹ, lên màu kém hoặc rám nắng bề mặt nhưng thịt không thối.",
                "shape_criteria": "Quả nhỏ dưới chuẩn, lệch cỡ hoặc hơi méo.",
                "surface_criteria": "Khuyết tật 10.1–25% (trầy xước vỏ cạn, bầm nhẹ cục bộ chưa hở thịt); KHÔNG nấm mốc, KHÔNG thối nâu lan rộng — phù hợp ép nước/làm mứt/sấy.",
                "internal_criteria": "Thịt hơi mềm hoặc giảm giòn nhưng không nhiễm nấm Penicillium; không tự duyệt bán tươi.",
                "shelf_life_days": "5–12 ngày (chế biến)",
            },
            "reject": {
                "grade": GRADES[3],
                "freshness_min": 0,
                "defect_area_max_pct": 100.0,
                "color_uniformity_min_pct": 0,
                "weight_g_min": 0,
                "density_range": [0.0, 2.5],
                "color_criteria": "Thâm nâu thối nhũn lan rộng hoặc phủ bào tử nấm mốc trắng/xanh.",
                "shape_criteria": "Dập nát chảy nước, nứt toác hở thịt hoặc sụp cấu trúc quả.",
                "surface_criteria": "Độ tươi < 40, khuyết tật > 25%, phát hiện nấm mốc (medium/high — nguy cơ độc tố Patulin), thối nâu lan rộng hoặc nguy cơ hư hỏng sớm mức cao — CHẶN tuyệt đối.",
                "internal_criteria": "Nguy cơ nhiễm độc tố nấm Patulin/thối lõi — tuyệt đối không bán tươi lẫn chế biến.",
                "shelf_life_days": "0 ngày (Loại bỏ ngay)",
            },
        },
    },
    "thanh_long": {
        "code": "thanh_long",
        "name": "Thanh long",
        "varieties": "Thanh long ruột đỏ / ruột trắng",
        "category": "Trái cây",
        "is_core": True,
        "keywords": ["thanh long", "thanhlong", "dragon fruit", "dragonfruit", "pitaya"],
        "density_min": 0.92,
        "density_max": 1.08,
        "density_optimal": 1.00,
        "typical_weight_g": [350, 650],
        "typical_dimensions_cm": {"length": [11.0, 15.5], "width": [8.0, 10.5], "height": [8.0, 10.5]},
        "hsv_reference": {
            "hue_deg": [325, 360],
            "saturation_pct": [50, 95],
            "value_pct": [45, 92],
            "description": "Vỏ hồng đỏ tươi đều màu (Hue 325°–360°), tai quả xanh cứng không khô héo.",
        },
        "shelf_life_days_range": [5, 12],
        "scoring_weights": {
            "freshness": 0.30,
            "defect": 0.30,
            "color_maturity": 0.20,
            "physical_density": 0.20,
        },
        "key_defects": [
            _defect_spec("black_spot"),
            _defect_spec("crack"),
            _defect_spec("insect_bite"),
            _defect_spec("bruise"),
            _defect_spec("sunburn"),
            _defect_spec("mold", critical=True),
        ],
        "safety_alerts": [
            "Đốm nâu tắc kè hoa lan rộng, nấm mốc (medium/high) hoặc thối nhũn đầu cuống bắt buộc xếp Hàng loại bỏ.",
            "Tai quả héo vàng hoặc vỏ chín kỹ nhưng thịt còn nguyên chỉ phù hợp phân loại Hàng chế biến.",
        ],
        "internal_note": (
            "Thanh long đạt chuẩn nặng chắc tay (0.92–1.08 g/cm³), thịt quả mọng đặc và vỏ không phồng rỗng."
        ),
        "grade_criteria": {
            "grade_1": {
                "grade": GRADES[0],
                "freshness_min": 85,
                "defect_area_max_pct": 3.0,
                "color_uniformity_min_pct": 70,
                "weight_g_min": 420,
                "density_range": [0.92, 1.08],
                "color_criteria": "Vỏ đỏ hồng tươi đồng đều >= 70%, tai quả xanh dày, cứng cáp và không khô đầu.",
                "shape_criteria": "Quả bầu dục căng tròn cân đối, kích thước đồng đều, rốn quả khép gọn.",
                "surface_criteria": "Vỏ bóng sạch, không nứt vỏ, không đốm nâu nặng hay vết kiến/côn trùng cắn, khuyết tật <= 3%.",
                "internal_criteria": "Thịt chắc mọng, tỷ trọng 0.92–1.08 g/cm³, vị ngọt mát không nhạt nước.",
                "shelf_life_days": "8–12 ngày",
            },
            "grade_2": {
                "grade": GRADES[1],
                "freshness_min": 65,
                "defect_area_max_pct": 12.0,
                "color_uniformity_min_pct": 50,
                "weight_g_min": 350,
                "density_range": [0.84, 1.14],
                "color_criteria": "Vỏ hồng đỏ sáng, đầu tai quả hơi ngả vàng nhẹ nhưng chân tai còn xanh tươi.",
                "shape_criteria": "Hình bầu dục tương đối đều, chênh lệch cỡ nhẹ.",
                "surface_criteria": "Cho phép đốm nâu/rám nắng nhỏ rải rác ngoài vỏ không ăn vào thịt, không mốc/thối, khuyết tật <= 12%.",
                "internal_criteria": "Thịt quả đạt chuẩn thương mại, tỷ trọng 0.84–1.14 g/cm³.",
                "shelf_life_days": "5–8 ngày",
            },
            "processing": {
                "grade": GRADES[2],
                "freshness_min": 40,
                "defect_area_max_pct": 25.0,
                "color_uniformity_min_pct": 30,
                "weight_g_min": 250,
                "density_range": [0.72, 1.20],
                "color_criteria": "Vỏ chín kỹ sẫm màu hoặc tai quả héo vàng nhưng ruột quả vẫn sạch.",
                "shape_criteria": "Quả nhỏ dưới chuẩn, lệch cỡ hoặc hơi méo.",
                "surface_criteria": "Khuyết tật ngoài vỏ 12.1–25% (xước vỏ, rám nắng cục bộ); KHÔNG nấm mốc, KHÔNG thối nhũn — phù hợp làm sinh tố/sấy dẻo/nước ép.",
                "internal_criteria": "Thịt chín mềm còn ăn được nhưng thời hạn ngắn; không tự duyệt bán tươi, cần duyệt tay.",
                "shelf_life_days": "2–4 ngày (chế biến ngay)",
            },
            "reject": {
                "grade": GRADES[3],
                "freshness_min": 0,
                "defect_area_max_pct": 100.0,
                "color_uniformity_min_pct": 0,
                "weight_g_min": 0,
                "density_range": [0.0, 2.5],
                "color_criteria": "Vỏ thâm úng, tai quả thối đen lan vào thân quả hoặc phủ nấm mốc.",
                "shape_criteria": "Dập nát chảy nước, nứt toác hở thịt hoặc xẹp rỗng hoàn toàn.",
                "surface_criteria": "Độ tươi < 40, khuyết tật > 25%, phát hiện nấm mốc (medium/high), thối nhũn lan rộng hoặc nguy cơ hư hỏng sớm mức cao — CHẶN tuyệt đối.",
                "internal_criteria": "Thối nhũn/nhiễm nấm vi sinh, tuyệt đối không bán tươi lẫn chế biến.",
                "shelf_life_days": "0 ngày (Loại bỏ ngay)",
            },
        },
    },
    "ca_chua": {
        "code": "ca_chua",
        "name": "Cà chua",
        "varieties": "Cà chua Đà Lạt / Beef / Cherry",
        "category": "Rau củ",
        "is_core": True,
        "keywords": ["cà chua", "ca chua", "tomato", "cherry tomato", "cà chua bi", "ca chua bi"],
        "density_min": 0.92,
        "density_max": 1.06,
        "density_optimal": 0.99,
        "typical_weight_g": [90, 220],
        "typical_dimensions_cm": {"length": [5.5, 8.2], "width": [5.5, 8.2], "height": [5.0, 7.5]},
        "hsv_reference": {
            "hue_deg": [0, 20],
            "saturation_pct": [60, 98],
            "value_pct": [45, 92],
            "description": "Màu đỏ tươi đến đỏ cam chín đều (Hue 0°–20°), da căng bóng, đài cuống xanh tươi.",
        },
        "shelf_life_days_range": [4, 9],
        "scoring_weights": {
            "freshness": 0.30,
            "defect": 0.30,
            "color_maturity": 0.20,
            "physical_density": 0.20,
        },
        "key_defects": [
            _defect_spec("crack"),
            _defect_spec("black_spot"),
            _defect_spec("bruise"),
            _defect_spec("insect_bite"),
            _defect_spec("mold", critical=True),
        ],
        "safety_alerts": [
            "Vết nứt vỏ và nấm mốc ở cà chua rất dễ nhiễm vi sinh, gây thối nhũn dây chuyền khi vận chuyển.",
            "Cà chua bị thối đít quả hoặc đốm đen lớn không đạt chuẩn tiêu thụ tươi.",
        ],
        "internal_note": (
            "Cà chua thịt đặc, ít rỗng ruột đạt tỷ trọng 0.92–1.06 g/cm³; "
            "tỷ trọng thấp cho thấy khoang hạt rỗng hoặc quả bị mất nước."
        ),
        "grade_criteria": {
            "grade_1": {
                "grade": GRADES[0],
                "freshness_min": 85,
                "defect_area_max_pct": 2.5,
                "color_uniformity_min_pct": 72,
                "weight_g_min": 120,
                "density_range": [0.92, 1.06],
                "color_criteria": "Đỏ tươi hoặc đỏ cam chín đều >= 72%, vỏ căng bóng, đài cuống xanh tươi dính chắc.",
                "shape_criteria": "Quả tròn đều cân xứng, không có múi dị dạng hay vết sẹo sâu ở rốn quả.",
                "surface_criteria": "Vỏ nguyên vẹn, không nứt vỏ, không thối đít hay bầm dập, khuyết tật <= 2.5%.",
                "internal_criteria": "Thịt dày chắc, ít rỗng ruột, tỷ trọng 0.92–1.06 g/cm³.",
                "shelf_life_days": "6–9 ngày",
            },
            "grade_2": {
                "grade": GRADES[1],
                "freshness_min": 65,
                "defect_area_max_pct": 10.0,
                "color_uniformity_min_pct": 52,
                "weight_g_min": 90,
                "density_range": [0.85, 1.12],
                "color_criteria": "Chín hồng cam hoặc còn ánh xanh nhẹ quanh vai quả (đang chín tiếp).",
                "shape_criteria": "Quả tròn ở mức khá, cho phép hơi lệch múi nhẹ theo đặc trưng giống Beef.",
                "surface_criteria": "Cho phép vết sẹo nhỏ đã liền da hoặc trầy nhẹ ngoài vỏ, không rỉ nước/mốc, khuyết tật <= 10%.",
                "internal_criteria": "Thịt chắc đạt chuẩn thương mại, tỷ trọng 0.85–1.12 g/cm³.",
                "shelf_life_days": "4–6 ngày",
            },
            "processing": {
                "grade": GRADES[2],
                "freshness_min": 40,
                "defect_area_max_pct": 25.0,
                "color_uniformity_min_pct": 30,
                "weight_g_min": 50,
                "density_range": [0.72, 1.18],
                "color_criteria": "Chín kỹ đỏ đậm hoặc chín không đều màu nhưng bề mặt vẫn kín vỏ.",
                "shape_criteria": "Quả nhỏ dưới chuẩn, méo múi hoặc lệch cỡ.",
                "surface_criteria": "Khuyết tật 10.1–25% (sẹo vỏ khô, xước nhẹ cục bộ); KHÔNG nấm mốc, KHÔNG thối nhũn chảy nước — phù hợp nấu sốt/tương cà.",
                "internal_criteria": "Thịt chín mềm hơn chuẩn tươi nhưng sạch vi sinh; không tự duyệt bán tươi, cần duyệt tay.",
                "shelf_life_days": "1–3 ngày (chế biến sốt)",
            },
            "reject": {
                "grade": GRADES[3],
                "freshness_min": 0,
                "defect_area_max_pct": 100.0,
                "color_uniformity_min_pct": 0,
                "weight_g_min": 0,
                "density_range": [0.0, 2.5],
                "color_criteria": "Thối đen đít quả lan rộng, úng nước hoặc nổi nấm mốc trắng/đen.",
                "shape_criteria": "Dập nát chảy nước, nứt hở thịt đang rỉ dịch hoặc sụp vỡ quả.",
                "surface_criteria": "Độ tươi < 40, khuyết tật > 25%, phát hiện nấm mốc (medium/high), thối nhũn hoặc nguy cơ hư hỏng sớm mức cao — CHẶN tuyệt đối.",
                "internal_criteria": "Nhiễm vi sinh/lên men thối, tuyệt đối không bán tươi lẫn chế biến.",
                "shelf_life_days": "0 ngày (Loại bỏ ngay)",
            },
        },
    },
    "khoai_tay": {
        "code": "khoai_tay",
        "name": "Khoai tây",
        "varieties": "Khoai tây Đà Lạt / Khoai tây vàng",
        "category": "Rau củ",
        "is_core": True,
        "keywords": ["khoai tây", "khoai tay", "potato", "khoai tây đà lạt", "khoai tay da lat"],
        "density_min": 1.05,
        "density_max": 1.14,
        "density_optimal": 1.09,
        "typical_weight_g": [100, 280],
        "typical_dimensions_cm": {"length": [6.5, 10.5], "width": [5.0, 7.5], "height": [4.5, 6.8]},
        "hsv_reference": {
            "hue_deg": [28, 52],
            "saturation_pct": [20, 60],
            "value_pct": [48, 88],
            "description": "Vỏ vàng rơm đến vàng nâu sáng đồng đều (Hue 28°–52°); TUYỆT ĐỐI không ngả xanh lục.",
        },
        "shelf_life_days_range": [20, 45],
        "scoring_weights": {
            "freshness": 0.25,
            "defect": 0.35,
            "color_maturity": 0.15,
            "physical_density": 0.25,
        },
        "key_defects": [
            _defect_spec("greening", critical=True),
            _defect_spec("sprouting", critical=True),
            _defect_spec("mold", critical=True),
            _defect_spec("insect_bite"),
            _defect_spec("crack"),
            _defect_spec("bruise"),
        ],
        "safety_alerts": [
            "CẢNH BÁO SOLANINE: Khoai tây xanh vỏ (greening) chứa độc tố glycoalkaloid (Solanine) gây ngộ độc thực phẩm — BẮT BUỘC xếp Hàng loại bỏ và chặn đăng bán tuyệt đối.",
            "CẢNH BÁO MỌC MẦM: Khoai tây mọc mầm (sprouting) tích tụ Solanine/Chaconine quanh mắt mầm — BẮT BUỘC xếp Hàng loại bỏ, tuyệt đối không bán tươi lẫn chế biến.",
            "Không sử dụng củ có nấm mốc (medium/high) hoặc thối ướt; bảo quản nơi khô ráo, tránh ánh sáng trực tiếp để ngăn xanh vỏ.",
        ],
        "internal_note": (
            "Khoai tây giàu tinh bột, đặc chắc củ có tỷ trọng 1.05–1.14 g/cm³ (chìm nhanh trong nước); "
            "tỷ trọng thấp cảnh báo củ rỗng tâm, mất nước héo hoặc tích đường bất thường."
        ),
        "grade_criteria": {
            "grade_1": {
                "grade": GRADES[0],
                "freshness_min": 85,
                "defect_area_max_pct": 2.0,
                "color_uniformity_min_pct": 70,
                "weight_g_min": 140,
                "density_range": [1.05, 1.14],
                "color_criteria": "Vỏ vàng rơm/vàng sáng đồng đều, hoàn toàn KHÔNG xanh vỏ, mắt củ nông sạch.",
                "shape_criteria": "Củ bầu dục căng chắc, không nhăn nheo, không mọc mầm, kích cỡ đồng đều.",
                "surface_criteria": "Vỏ nguyên vẹn, khô sạch đất ẩm, không nứt củ, không bầm thối/mốc, khuyết tật <= 2%.",
                "internal_criteria": "Ruột vàng chắc giàu tinh bột, tỷ trọng 1.05–1.14 g/cm³, không rỗng tâm.",
                "shelf_life_days": "30–45 ngày",
            },
            "grade_2": {
                "grade": GRADES[1],
                "freshness_min": 65,
                "defect_area_max_pct": 10.0,
                "color_uniformity_min_pct": 50,
                "weight_g_min": 100,
                "density_range": [0.98, 1.18],
                "color_criteria": "Vỏ vàng nâu sáng tự nhiên, hoàn toàn KHÔNG xanh vỏ.",
                "shape_criteria": "Củ tương đối đều, cho phép hơi cong nhẹ nhưng vẫn chắc tay.",
                "surface_criteria": "Cho phép trầy xước vỏ cạn khi thu hoạch, không mọc mầm/mốc/thối, khuyết tật <= 10%.",
                "internal_criteria": "Độ chắc và hàm lượng chất khô đạt chuẩn thương mại, tỷ trọng 0.98–1.18 g/cm³.",
                "shelf_life_days": "20–30 ngày",
            },
            "processing": {
                "grade": GRADES[2],
                "freshness_min": 40,
                "defect_area_max_pct": 25.0,
                "color_uniformity_min_pct": 30,
                "weight_g_min": 60,
                "density_range": [0.88, 1.22],
                "color_criteria": "Vỏ vàng sậm tự nhiên, tróc vỏ cơ học nhưng TUYỆT ĐỐI KHÔNG xanh vỏ (Solanine).",
                "shape_criteria": "Củ nhỏ dưới chuẩn, méo hoặc lệch cỡ nhưng không mọc mầm.",
                "surface_criteria": "Khuyết tật cơ học 10.1–25% (xước vỏ, sẹo nông); KHÔNG xanh vỏ, KHÔNG mọc mầm, KHÔNG nấm mốc/thối — phù hợp nghiền bột/cắt chiên.",
                "internal_criteria": "Ruột sạch không độc tố Solanine; không tự duyệt bán tươi, cần duyệt tay.",
                "shelf_life_days": "10–18 ngày (chế biến)",
            },
            "reject": {
                "grade": GRADES[3],
                "freshness_min": 0,
                "defect_area_max_pct": 100.0,
                "color_uniformity_min_pct": 0,
                "weight_g_min": 0,
                "density_range": [0.0, 2.5],
                "color_criteria": "Vỏ ngả xanh lục (nhiễm độc tố Solanine), thâm đen hoặc phủ nấm mốc.",
                "shape_criteria": "Củ đã mọc mầm mắt (sprouting), mềm nhăn teo nặng hoặc thối nhũn.",
                "surface_criteria": "Xanh vỏ (greening) / mọc mầm (sprouting) mức medium–high, nấm mốc (medium/high), thối ướt, khuyết tật > 25% hoặc độ tươi < 40 — CHẶN tuyệt đối.",
                "internal_criteria": "Vi phạm an toàn thực phẩm (Solanine / nấm mốc / thối nhũn) — tuyệt đối không bán tươi lẫn chế biến.",
                "shelf_life_days": "0 ngày (Loại bỏ ngay)",
            },
        },
    },
    "khac": {
        "code": "khac",
        "name": "Nông sản khác",
        "varieties": "Nông sản tươi tổng quát",
        "category": "Khác",
        "is_core": False,
        "keywords": [],
        "density_min": 0.75,
        "density_max": 1.12,
        "density_optimal": 0.95,
        "typical_weight_g": [100, 1500],
        "typical_dimensions_cm": {"length": [5.0, 18.0], "width": [5.0, 15.0], "height": [5.0, 15.0]},
        "hsv_reference": {
            "hue_deg": [0, 360],
            "saturation_pct": [25, 95],
            "value_pct": [35, 95],
            "description": "Màu sắc tự nhiên đặc trưng của loại nông sản, sáng tươi và đồng đều.",
        },
        "shelf_life_days_range": [4, 14],
        "scoring_weights": {
            "freshness": 0.30,
            "defect": 0.30,
            "color_maturity": 0.20,
            "physical_density": 0.20,
        },
        "key_defects": [
            _defect_spec("mold", critical=True),
            _defect_spec("bruise"),
            _defect_spec("black_spot"),
            _defect_spec("insect_bite"),
            _defect_spec("crack"),
        ],
        "safety_alerts": [
            "Nấm mốc (medium/high), thối nhũn diện rộng, khuyết tật > 25% hoặc độ tươi < 40 bắt buộc xếp Hàng loại bỏ và chặn đăng bán tuyệt đối.",
        ],
        "internal_note": "Khoảng tỷ trọng tham chiếu chung (0.75–1.12 g/cm³) cho nông sản tươi.",
        "grade_criteria": {
            "grade_1": {
                "grade": GRADES[0],
                "freshness_min": 85,
                "defect_area_max_pct": 3.0,
                "color_uniformity_min_pct": 70,
                "weight_g_min": 100,
                "density_range": [0.75, 1.12],
                "color_criteria": "Màu sắc tươi sáng, đồng đều đặc trưng nông sản.",
                "shape_criteria": "Hình dáng cân đối, nguyên vẹn, không dập méo.",
                "surface_criteria": "Bề mặt sạch, không mốc thối, tổng diện tích khuyết tật <= 3%.",
                "internal_criteria": "Chắc tay, tỷ trọng nằm trong ngưỡng 0.75–1.12 g/cm³.",
                "shelf_life_days": "7–14 ngày",
            },
            "grade_2": {
                "grade": GRADES[1],
                "freshness_min": 65,
                "defect_area_max_pct": 12.0,
                "color_uniformity_min_pct": 50,
                "weight_g_min": 80,
                "density_range": [0.68, 1.18],
                "color_criteria": "Màu sắc tương đối đều, có biến thiên nhẹ tự nhiên.",
                "shape_criteria": "Hình dáng đạt chuẩn thương mại.",
                "surface_criteria": "Cho phép khuyết tật ngoài vỏ mức nhẹ <= 12%, không mốc thối.",
                "internal_criteria": "Chất lượng nội tại đạt chuẩn thương mại.",
                "shelf_life_days": "4–7 ngày",
            },
            "processing": {
                "grade": GRADES[2],
                "freshness_min": 40,
                "defect_area_max_pct": 25.0,
                "color_uniformity_min_pct": 30,
                "weight_g_min": 50,
                "density_range": [0.55, 1.25],
                "color_criteria": "Màu kém đều hoặc chín kỹ nhưng không thối hỏng.",
                "shape_criteria": "Kích thước nhỏ dưới chuẩn, lệch cỡ hoặc hơi méo.",
                "surface_criteria": "Khuyết tật ngoài vỏ 12.1–25% cục bộ; KHÔNG nấm mốc, KHÔNG thối nhũn — chỉ phù hợp chế biến, không tự duyệt bán tươi.",
                "internal_criteria": "Còn giá trị chế biến nhưng không đạt chuẩn tự duyệt bán tươi.",
                "shelf_life_days": "2–4 ngày (chế biến)",
            },
            "reject": {
                "grade": GRADES[3],
                "freshness_min": 0,
                "defect_area_max_pct": 100.0,
                "color_uniformity_min_pct": 0,
                "weight_g_min": 0,
                "density_range": [0.0, 2.5],
                "color_criteria": "Thâm đen diện rộng, úng nước hoặc nổi nấm mốc.",
                "shape_criteria": "Dập nát chảy nước, thối nhũn hoặc hư hỏng cấu trúc.",
                "surface_criteria": "Độ tươi < 40, khuyết tật > 25%, phát hiện nấm mốc (medium/high), thối nhũn hoặc nguy cơ hư hỏng sớm mức cao — CHẶN tuyệt đối.",
                "internal_criteria": "Không an toàn thực phẩm, tuyệt đối không bán tươi lẫn chế biến.",
                "shelf_life_days": "0 ngày (Loại bỏ ngay)",
            },
        },
    },
}


def list_fruit_profiles(*, core_only: bool = False) -> list[dict[str, Any]]:
    """Return supported agricultural produce profiles (6 core produce + optional general fallback)."""
    profiles = [
        copy.deepcopy(profile)
        for profile in FRUIT_PROFILES.values()
        if not core_only or profile.get("is_core")
    ]
    return profiles


def resolve_fruit_profile(fruit_type: str | None = None, product_name: str = "") -> dict[str, Any]:
    """Resolve produce profile by explicit fruit_type first, then keyword matching on product_name."""
    if fruit_type:
        code = fruit_type.strip().lower()
        if code in FRUIT_PROFILES:
            return copy.deepcopy(FRUIT_PROFILES[code])

    normalized = (product_name or "").strip().lower()
    if normalized:
        for profile in FRUIT_PROFILES.values():
            if not profile.get("is_core"):
                continue
            for kw in sorted(profile.get("keywords", []), key=len, reverse=True):
                kw_norm = kw.strip().lower()
                if not kw_norm:
                    continue
                if re.search(rf"(?<!\w){re.escape(kw_norm)}(?!\w)", normalized):
                    return copy.deepcopy(profile)

    return copy.deepcopy(FRUIT_PROFILES["khac"])


def get_grading_standards_payload() -> dict[str, Any]:
    """Return detailed grading rubric for the 6 core produce items plus evaluation methodology."""
    return {
        "items": list_fruit_profiles(core_only=True),
        "methodology": {
            "pipeline_steps": [
                {
                    "step": 1,
                    "name": "Tiền xử lý & Trích xuất đặc trưng RGB/HSV",
                    "description": (
                        "Kiểm tra độ sáng, tương phản, độ sắc nét cạnh và độ đồng đều màu HSV "
                        "nhằm loại bỏ ảnh quá tối, cháy sáng hoặc mờ trước khi gọi AI."
                    ),
                },
                {
                    "step": 2,
                    "name": "Phân tích ngoại quan AI Vision & Ước lượng tỷ trọng nội tại (Ellipsoid)",
                    "description": (
                        "Kết hợp nhận diện khuyết tật/độ chín theo tiêu chuẩn riêng từng loại nông sản "
                        "với phép đo thể tích Ellipsoid V = (π/6)·L·W·H và tỷ trọng ρ = m/V."
                    ),
                },
                {
                    "step": 3,
                    "name": "Suy luận mờ IF–THEN (4 hạng) & Giải mờ Trọng tâm (Centre of Gravity)",
                    "description": (
                        "Tổng hợp độ tươi, tỷ lệ khuyết tật, đồng đều màu sắc, điểm nội tại, rủi ro hư hỏng sớm "
                        "và luật an toàn thực phẩm R9_REJECT theo 4 tâm trọng tâm (Loại 1, Loại 2, Hàng chế biến, Hàng loại bỏ)."
                    ),
                },
                {
                    "step": 4,
                    "name": "Chuỗi băm SHA-256 chống giả mạo (Anti-Tamper Hash Chain)",
                    "description": (
                        "Gắn mã băm ảnh gốc (image_sha256) và nối chuỗi record_hash theo prev_hash "
                        "giúp phát hiện mọi chỉnh sửa trái phép kết quả thẩm định."
                    ),
                },
            ],
            "grade_thresholds": {
                GRADES[0]: (
                    "Điểm suy luận mờ >= 80/100 (độ tươi >= 85, khuyết tật <= 2–3%, màu đều >= 70–72%, "
                    "không lỗi an toàn) -> Tự động duyệt bán tươi."
                ),
                GRADES[1]: (
                    "Điểm suy luận mờ từ 60 đến < 80/100 (độ tươi 65–84, khuyết tật <= 10–12%, "
                    "không mốc/thối/Solanine) -> Tự động duyệt khi độ tươi >= 75."
                ),
                GRADES[2]: (
                    "Điểm suy luận mờ từ 35 đến < 60/100 (độ tươi 40–64 hoặc khuyết tật 10.1–25%, "
                    "KHÔNG mốc, KHÔNG thối lan rộng, KHÔNG Solanine) -> Không tự duyệt bán tươi, chuyển duyệt tay."
                ),
                GRADES[3]: (
                    "Điểm suy luận mờ < 35/100, độ tươi < 40, khuyết tật > 25%, nguy cơ hư hỏng sớm mức cao, "
                    "nấm mốc (medium/high) hoặc khoai tây xanh vỏ/mọc mầm (Solanine) -> CHẶN ĐĂNG BÁN TUYỆT ĐỐI."
                ),
            },
            "auto_approval_policy": (
                "Tự động duyệt bán tươi khi đạt Loại 1 hoặc Loại 2, độ tươi >= 75/100, không thuộc Hàng loại bỏ, "
                "nguy cơ hư hỏng sớm không ở mức cao, không bất thường tỷ trọng và không có khuyết tật an toàn nghiêm trọng."
            ),
            "reject_policy": (
                "Nhóm Hàng loại bỏ (is_rejected_quality=True) bị chặn cứng tuyệt đối (HTTP 422) khi gắn vào "
                "sản phẩm đăng bán hoặc gửi hồ sơ, không cho phép bán tươi lẫn chế biến."
            ),
            "safety_override_rule": (
                "Luật R9_REJECT (trọng số 1.0) tự động xếp nhóm Hàng loại bỏ và chặn đăng bán tuyệt đối "
                "khi phát hiện khoai tây xanh vỏ (Solanine) / mọc mầm (medium/high), nấm mốc (medium/high), "
                "nguy cơ hư hỏng sớm mức cao, khuyết tật > 25% hoặc độ tươi < 40/100."
            ),
        },
    }


def has_critical_safety_defect(profile: dict[str, Any], defects: list[dict[str, Any]] | None) -> tuple[bool, str]:
    """Detect food-safety critical defects such as potato greening/sprouting (Solanine) or mold (medium/high)."""
    if not defects:
        return False, ""

    code = (profile or {}).get("code", "khac")
    reasons: list[str] = []

    for defect in defects:
        if not isinstance(defect, dict):
            continue
        d_type = str(defect.get("type", "")).strip().lower()
        severity = str(defect.get("severity", "low")).strip().lower()

        if d_type == "greening" and severity in {"medium", "high"}:
            if code == "khoai_tay":
                reasons.append(
                    f"Khoai tây xanh vỏ mức {severity} — nguy cơ tích tụ độc tố Solanine mất an toàn thực phẩm, bắt buộc loại bỏ"
                )
            else:
                reasons.append(f"Xanh vỏ / nghi nhiễm Solanine mức {severity} — bắt buộc loại bỏ")
        elif d_type == "sprouting" and severity in {"medium", "high"}:
            if code == "khoai_tay":
                reasons.append(
                    f"Khoai tây mọc mầm mức {severity} — nguy cơ độc tố Solanine/Chaconine, bắt buộc loại bỏ"
                )
            else:
                reasons.append(f"Mọc mầm mức {severity} — cảnh báo an toàn thực phẩm, bắt buộc loại bỏ")
        elif d_type == "mold" and severity in {"medium", "high"}:
            if code == "tao":
                reasons.append(
                    f"Phát hiện nấm mốc mức {severity} trên táo — nguy cơ độc tố nấm Penicillium/Patulin, bắt buộc loại bỏ"
                )
            else:
                reasons.append(
                    f"Phát hiện nấm mốc mức {severity} — nguy cơ mất an toàn thực phẩm, bắt buộc loại bỏ"
                )

    if reasons:
        # Preserve order while deduplicating
        unique_reasons = list(dict.fromkeys(reasons))
        return True, "; ".join(unique_reasons)
    return False, ""


# ---------------------------------------------------------------------------
# Step 1: Image Pre-processing & RGB/HSV Feature Extraction (pure Pillow)
# ---------------------------------------------------------------------------

def analyze_image_metrics(image_bytes: bytes) -> dict[str, Any] | None:
    """Extract lighting, sharpness, RGB/HSV statistics and pre-filter unusable photos.

    Returns None safely when image_bytes cannot be decoded as an image (preserves
    backward compatibility with unit tests passing dummy bytes).
    """
    if not image_bytes:
        return None
    try:
        with Image.open(BytesIO(image_bytes)) as source:
            orig_w, orig_h = source.size
            rgb = source.convert("RGB")
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        return None

    work = rgb.copy()
    work.thumbnail((256, 256), Image.Resampling.BILINEAR)

    gray = work.convert("L")
    gray_stat = ImageStat.Stat(gray)
    brightness = round(float(gray_stat.mean[0]), 1)
    contrast = round(float(gray_stat.stddev[0]), 1)

    edges = gray.filter(ImageFilter.FIND_EDGES)
    if edges.width > 2 and edges.height > 2:
        # Exclude 1px unfiltered border artifact left by Pillow's 3x3 FIND_EDGES kernel
        edges = edges.crop((1, 1, edges.width - 1, edges.height - 1))
    sharpness_score = round(float(ImageStat.Stat(edges).stddev[0]), 2)

    rgb_stat = ImageStat.Stat(work)
    mean_rgb = [round(float(val), 1) for val in rgb_stat.mean[:3]]

    # Center foreground ROI (middle 70% box) to focus on produce body rather than background edges
    w_work, h_work = work.size
    if w_work >= 16 and h_work >= 16:
        mx, my = int(w_work * 0.15), int(h_work * 0.15)
        roi_rgb = work.crop((mx, my, max(mx + 1, w_work - mx), max(my + 1, h_work - my)))
    else:
        roi_rgb = work

    hsv_roi = roi_rgb.convert("HSV")
    hsv_sample = hsv_roi.copy()
    hsv_sample.thumbnail((96, 96), Image.Resampling.BILINEAR)
    roi_pixels = list(hsv_sample.getdata())

    # Exclude neutral/dark background pixels (e.g. gray stone/black shadows) when enough chromatic pixels exist
    chromatic_pixels = [px for px in roi_pixels if px[1] >= 35 and px[2] >= 35]
    use_pixels = chromatic_pixels if len(chromatic_pixels) >= max(16, int(len(roi_pixels) * 0.10)) else roi_pixels

    if use_pixels:
        sum_w = 0.0
        sum_cos = 0.0
        sum_sin = 0.0
        s_vals: list[float] = []
        v_vals: list[float] = []
        two_pi = 2.0 * math.pi
        for h_raw, s_raw, v_raw in use_pixels:
            angle = (h_raw / 255.0) * two_pi
            weight = max(s_raw / 255.0, 0.05)
            sum_w += weight
            sum_cos += weight * math.cos(angle)
            sum_sin += weight * math.sin(angle)
            s_vals.append(float(s_raw))
            v_vals.append(float(v_raw))

        c_bar = sum_cos / sum_w
        s_bar = sum_sin / sum_w
        # Circular mean hue in [0, 360) — handles red wrap-around (0° <-> 360°) accurately
        mean_hue_deg = (math.degrees(math.atan2(s_bar, c_bar)) + 360.0) % 360.0
        resultant_len = min(1.0, math.hypot(c_bar, s_bar))

        n_px = len(s_vals)
        mean_s_raw = sum(s_vals) / n_px
        mean_v_raw = sum(v_vals) / n_px
        std_s_raw = math.sqrt(sum((x - mean_s_raw) ** 2 for x in s_vals) / n_px)
        std_v_raw = math.sqrt(sum((x - mean_v_raw) ** 2 for x in v_vals) / n_px)

        mean_hsv = [
            round(mean_hue_deg, 1),
            round(mean_s_raw * 100.0 / 255.0, 1),
            round(mean_v_raw * 100.0 / 255.0, 1),
        ]

        hue_uniformity_pct = resultant_len * 100.0
        std_s_norm = min(100.0, (std_s_raw / 127.5) * 100.0)
        std_v_norm = min(100.0, (std_v_raw / 127.5) * 100.0)
        sv_uniformity_pct = max(0.0, 100.0 - (std_s_norm * 0.6 + std_v_norm * 0.4))
        color_uniformity_pct = max(
            0.0,
            min(100.0, round(0.65 * hue_uniformity_pct + 0.35 * sv_uniformity_pct, 1)),
        )
    else:
        hsv_stat = ImageStat.Stat(hsv_roi)
        mean_hsv = [
            round(float(hsv_stat.mean[0]) * 360.0 / 255.0, 1),
            round(float(hsv_stat.mean[1]) * 100.0 / 255.0, 1),
            round(float(hsv_stat.mean[2]) * 100.0 / 255.0, 1),
        ]
        color_uniformity_pct = 75.0

    # Measure dark-spot ratio on center ROI so dark outer backgrounds do not inflate defect warnings
    v_hist = hsv_roi.getchannel("V").histogram()
    total_pixels = sum(v_hist) or 1
    dark_pixels = sum(v_hist[:45])
    dark_spot_ratio_pct = round((dark_pixels / total_pixels) * 100.0, 1)

    is_too_dark = brightness < 12.0
    is_too_bright = brightness > 250.0
    is_too_blurry = sharpness_score < 1.2

    if brightness < 45.0:
        lighting_quality = "too_dark"
    elif brightness > 235.0:
        lighting_quality = "too_bright"
    elif sharpness_score < 4.0:
        lighting_quality = "low_sharpness"
    else:
        lighting_quality = "good"

    warnings: list[str] = []
    if is_too_dark:
        warnings.append("Ảnh quá tối, không đủ ánh sáng để đánh giá chính xác ngoại quan nông sản.")
    elif brightness < 45.0:
        warnings.append("Ảnh thiếu sáng, nên chụp dưới ánh sáng tự nhiên hoặc đèn trắng rõ hơn.")

    if is_too_bright:
        warnings.append("Ảnh bị cháy sáng trắng xóa, mất chi tiết bề mặt nông sản.")
    elif brightness > 235.0:
        warnings.append("Ảnh hơi chói sáng, có thể làm sai lệch đánh giá màu sắc vỏ.")

    if is_too_blurry:
        warnings.append("Ảnh quá mờ hoặc không có chi tiết cạnh rõ ràng để nhận diện bề mặt.")
    elif sharpness_score < 4.0:
        warnings.append("Độ nét ảnh thấp, nên giữ chắc máy và lấy nét lại cận cảnh nông sản.")

    if dark_spot_ratio_pct >= 25.0 and not is_too_dark:
        warnings.append(
            f"Vùng tối chiếm {dark_spot_ratio_pct}% khung hình (có thể do bóng đổ mạnh hoặc đốm đen/vết thâm)."
        )

    should_reject = False
    reject_reason = ""
    if orig_w >= 200 and orig_h >= 200:
        if is_too_dark:
            should_reject = True
            reject_reason = (
                f"Ảnh quá tối (độ sáng trung bình {brightness}/255). "
                "Vui lòng chụp lại ở nơi đủ ánh sáng trước khi gửi phân tích AI."
            )
        elif is_too_bright:
            should_reject = True
            reject_reason = (
                f"Ảnh bị cháy sáng trắng xóa (độ sáng trung bình {brightness}/255). "
                "Vui lòng giảm phơi sáng hoặc tránh ngược sáng và chụp lại."
            )
        elif is_too_blurry:
            should_reject = True
            reject_reason = (
                f"Ảnh quá mờ hoặc thiếu chi tiết (độ nét {sharpness_score}). "
                "Vui lòng lấy nét rõ nông sản và chụp lại."
            )

    return {
        "width": orig_w,
        "height": orig_h,
        "brightness": brightness,
        "contrast": contrast,
        "sharpness_score": sharpness_score,
        "mean_rgb": mean_rgb,
        "mean_hsv": mean_hsv,
        "color_uniformity_pct": color_uniformity_pct,
        "dark_spot_ratio_pct": dark_spot_ratio_pct,
        "lighting_quality": lighting_quality,
        "warnings": warnings,
        "should_reject": should_reject,
        "reject_reason": reject_reason,
    }


# ---------------------------------------------------------------------------
# Step 2B: Internal Quality Evaluation via Ellipsoid Volume & Density
# ---------------------------------------------------------------------------

def evaluate_physical_metrics(
    fruit_type: str | None,
    weight_g: float | None,
    length_cm: float | None,
    width_cm: float | None,
    height_cm: float | None,
    *,
    product_name: str = "",
) -> dict[str, Any] | None:
    """Estimate ellipsoid volume and density to assess internal fruit quality."""
    if weight_g is None or length_cm is None or width_cm is None or height_cm is None:
        return None
    if weight_g <= 0 or length_cm <= 0 or width_cm <= 0 or height_cm <= 0:
        return None

    profile = resolve_fruit_profile(fruit_type, product_name)

    volume_cm3 = (math.pi / 6.0) * float(length_cm) * float(width_cm) * float(height_cm)
    if volume_cm3 <= 0:
        return None
    estimated_volume_cm3 = round(volume_cm3, 2)
    density = float(weight_g) / volume_cm3
    density_g_cm3 = round(density, 3)

    d_min = float(profile["density_min"])
    d_max = float(profile["density_max"])
    d_opt = float(profile["density_optimal"])

    is_outlier = False
    outlier_reason = ""
    if density < 0.25 or density < d_min * 0.55:
        is_outlier = True
        outlier_reason = (
            f"Tỷ trọng tính toán quá thấp ({density_g_cm3} g/cm³ so với chuẩn {d_min}–{d_max} g/cm³). "
            "Vui lòng kiểm tra lại cân nặng (g) và kích thước Dài × Rộng × Cao (cm)."
        )
    elif density > 2.2 or density > d_max * 1.55:
        is_outlier = True
        outlier_reason = (
            f"Tỷ trọng tính toán cao bất thường ({density_g_cm3} g/cm³ so với chuẩn {d_min}–{d_max} g/cm³). "
            "Có thể đã nhập nhầm đơn vị hoặc thông số đo không khớp thực tế."
        )

    if is_outlier:
        score = 20
        status = "unusual_outlier"
        label = "Bất thường thông số vật lý (Cần kiểm tra lại)"
        note = outlier_reason
    elif d_min <= density <= d_max:
        half_span = max(d_opt - d_min, d_max - d_opt, 1e-6)
        closeness = max(0.0, 1.0 - abs(density - d_opt) / half_span)
        score = int(round(85 + 15 * closeness))
        status = "dense_optimal"
        label = "Đặc ruột / Đủ độ già tối ưu"
        note = (
            f"Tỷ trọng {density_g_cm3} g/cm³ nằm trong ngưỡng tối ưu ({d_min}–{d_max} g/cm³) "
            f"của {profile['name']}. {profile['internal_note']}"
        )
    elif d_min * 0.88 <= density <= d_max * 1.15:
        if density < d_min:
            ratio = (density - d_min * 0.88) / max(d_min - d_min * 0.88, 1e-6)
        else:
            ratio = (d_max * 1.15 - density) / max(d_max * 1.15 - d_max, 1e-6)
        ratio = max(0.0, min(1.0, ratio))
        score = int(round(65 + 19 * ratio))
        status = "acceptable"
        label = "Đạt chuẩn thương mại"
        note = (
            f"Tỷ trọng {density_g_cm3} g/cm³ nằm trong ngưỡng chấp nhận thương mại của {profile['name']} "
            f"(chuẩn tối ưu {d_min}–{d_max} g/cm³)."
        )
    elif density < d_min * 0.88:
        ratio = (density - d_min * 0.55) / max(d_min * 0.88 - d_min * 0.55, 1e-6)
        ratio = max(0.0, min(1.0, ratio))
        score = int(round(30 + 34 * ratio))
        status = "spongy_warning"
        label = "Cảnh báo xốp ruột / Nhẹ tay / Chưa đủ tuổi"
        note = (
            f"Tỷ trọng {density_g_cm3} g/cm³ thấp rõ rệt so với chuẩn {d_min}–{d_max} g/cm³ "
            f"của {profile['name']}, cảnh báo xốp ruột, rỗng tâm hoặc thu hoạch chưa đủ tuổi."
        )
    else:
        ratio = (d_max * 1.55 - density) / max(d_max * 1.55 - d_max * 1.15, 1e-6)
        ratio = max(0.0, min(1.0, ratio))
        score = int(round(65 + 10 * ratio))
        status = "acceptable"
        label = "Đạt chuẩn thương mại"
        note = (
            f"Tỷ trọng {density_g_cm3} g/cm³ cao hơn nhẹ so với ngưỡng tối ưu ({d_min}–{d_max} g/cm³) "
            f"của {profile['name']}, nông sản đặc nặng tay."
        )

    return {
        "fruit_type": profile["code"],
        "fruit_name": profile["name"],
        "weight_g": round(float(weight_g), 1),
        "length_cm": round(float(length_cm), 2),
        "width_cm": round(float(width_cm), 2),
        "height_cm": round(float(height_cm), 2),
        "estimated_volume_cm3": estimated_volume_cm3,
        "density_g_cm3": density_g_cm3,
        "reference_density_range": [d_min, d_max],
        "is_outlier": is_outlier,
        "outlier_reason": outlier_reason,
        "internal_quality_score": score,
        "internal_quality_status": status,
        "internal_quality_label": label,
        "internal_quality_note": note,
    }


# ---------------------------------------------------------------------------
# Step 3: Fuzzy Logic IF–THEN Inference & Centre of Gravity Defuzzification
# ---------------------------------------------------------------------------

def trimf(x: float, a: float, b: float, c: float) -> float:
    """Triangular membership function."""
    if x <= a or x >= c:
        return 0.0
    if x == b:
        return 1.0
    if x < b:
        return (x - a) / max(b - a, 1e-9)
    return (c - x) / max(c - b, 1e-9)


def trapmf(x: float, a: float, b: float, c: float, d: float) -> float:
    """Trapezoidal membership function."""
    if x < a or x > d:
        return 0.0
    if b <= x <= c:
        return 1.0
    if x < b:
        return 1.0 if b == a else (x - a) / (b - a)
    return 1.0 if d == c else (d - x) / (d - c)


def evaluate_fuzzy_quality(
    freshness_score: float,
    defect_area_percent: float = 0.0,
    color_uniformity_pct: float | None = None,
    internal_quality_score: int | None = None,
    early_decay_risk: str = "none",
    *,
    safety_violation: bool = False,
    safety_reason: str = "",
    ripeness_pct: float | None = None,
    ripeness_confidence: float = 0.0,
    is_green_variety: bool = False,
) -> dict[str, Any]:
    """Run 4-tier explainable IF–THEN fuzzy inference with 4-centroid Centre of Gravity defuzzification."""
    fresh = max(0.0, min(100.0, float(freshness_score)))
    defect = max(0.0, min(100.0, float(defect_area_percent)))
    color = 75.0 if color_uniformity_pct is None else max(0.0, min(100.0, float(color_uniformity_pct)))
    internal = None if internal_quality_score is None else max(0, min(100, int(internal_quality_score)))
    decay = early_decay_risk if early_decay_risk in {"none", "low", "medium", "high"} else "none"

    c_g1 = FUZZY_CENTROIDS[GRADES[0]]     # 92.0 - Loại 1
    c_g2 = FUZZY_CENTROIDS[GRADES[1]]     # 70.0 - Loại 2
    c_proc = FUZZY_CENTROIDS[GRADES[2]]   # 46.0 - Hàng chế biến
    c_rej = FUZZY_CENTROIDS[GRADES[3]]    # 18.0 - Hàng loại bỏ

    # 4-tier membership functions for freshness (0..100)
    f_reject = trapmf(fresh, 0, 0, 32, 40)
    f_proc = trapmf(fresh, 36, 42, 60, 66)
    f_med = trapmf(fresh, 63, 68, 80, 86)
    f_high = trapmf(fresh, 80, 85, 100, 100)

    # 4-tier membership functions for surface defect area (0..100%)
    d_low = trapmf(defect, 0, 0, 3, 6)
    d_med = trapmf(defect, 3, 5, 11, 14)
    d_proc = trapmf(defect, 11, 14, 23, 27)
    d_reject = trapmf(defect, 25, 30, 100, 100)

    # Color uniformity & internal density memberships
    c_low = trapmf(color, 0, 0, 38, 55)
    c_good = trapmf(color, 40, 62, 100, 100)

    i_low = trapmf(float(internal), 0, 0, 45, 65) if internal is not None else 0.0
    i_high = trapmf(float(internal), 80, 88, 100, 100) if internal is not None else 0.0

    hard_reject = bool(safety_violation or decay == "high" or defect > 25.0 or fresh < 40.0)

    r1_weight = 0.0 if hard_reject else min(f_high, d_low, c_good, (1.0 - i_low) if internal is not None else 1.0)
    r1_cond = f"Độ tươi cao ({fresh:.0f}/100) VÀ khuyết tật thấp ({defect:.1f}%) VÀ màu sắc đồng đều ({color:.1f}%)"
    if internal is not None:
        r1_cond += f" VÀ chất lượng nội tại ổn định ({internal}/100)"

    rules: list[dict[str, Any]] = [
        {
            "code": "R1",
            "condition": r1_cond,
            "weight": r1_weight,
            "conclusion": GRADES[0],
            "centroid": c_g1,
        },
        {
            "code": "R2",
            "condition": f"Độ tươi cao ({fresh:.0f}/100) NHƯNG diện tích khuyết tật ở mức Loại 2 ({defect:.1f}%)",
            "weight": 0.0 if hard_reject else min(f_high, d_med),
            "conclusion": GRADES[1],
            "centroid": c_g2,
        },
        {
            "code": "R3",
            "condition": f"Độ tươi mức thương mại ({fresh:.0f}/100) VÀ bề mặt ít khuyết tật ({defect:.1f}%)",
            "weight": 0.0 if hard_reject else min(f_med, d_low),
            "conclusion": GRADES[1],
            "centroid": c_g2,
        },
        {
            "code": "R4",
            "condition": f"Độ tươi mức thương mại ({fresh:.0f}/100) VÀ khuyết tật mức Loại 2 ({defect:.1f}%)",
            "weight": 0.0 if hard_reject else min(f_med, d_med),
            "conclusion": GRADES[1],
            "centroid": c_g2,
        },
        {
            "code": "R5",
            "condition": (
                f"Độ tươi ngưỡng chế biến ({fresh:.0f}/100) HOẶC khuyết tật cục bộ 12.1–25% ({defect:.1f}%), "
                "không lỗi an toàn -> phân nhóm Hàng chế biến"
            ),
            "weight": 0.0 if hard_reject else max(d_proc, f_proc),
            "conclusion": GRADES[2],
            "centroid": c_proc,
        },
    ]

    if decay == "high":
        rules.append({
            "code": "R6",
            "condition": "Nguy cơ hư hỏng sớm mức CAO (thối nhũn/dập chảy nước/nấm mốc) -> xếp Hàng loại bỏ",
            "weight": 0.95,
            "conclusion": GRADES[3],
            "centroid": c_rej,
        })
    elif decay == "medium":
        rules.append({
            "code": "R6",
            "condition": "Nguy cơ hư hỏng sớm mức TRUNG BÌNH (cần ưu tiên tiêu thụ/chế biến nhanh)",
            "weight": 0.75,
            "conclusion": GRADES[2] if fresh < 65.0 else GRADES[1],
            "centroid": c_proc if fresh < 65.0 else c_g2,
        })

    if internal is not None:
        if not hard_reject and i_high > 0 and f_high > 0 and d_low > 0:
            rules.append({
                "code": "R7",
                "condition": f"Tỷ trọng nội tại đạt chuẩn đặc ruột ({internal}/100) VÀ độ tươi cao ({fresh:.0f}/100)",
                "weight": min(i_high, f_high, d_low),
                "conclusion": GRADES[0],
                "centroid": c_g1,
            })
        if i_low > 0 and not hard_reject:
            low_grade = GRADES[2] if internal < 45 else GRADES[1]
            low_centroid = c_proc if internal < 45 else c_g2
            rules.append({
                "code": "R8",
                "condition": f"Cảnh báo xốp ruột / bất thường tỷ trọng nội tại (điểm nội tại {internal}/100)",
                "weight": i_low,
                "conclusion": low_grade,
                "centroid": low_centroid,
            })

    reject_reasons: list[str] = []
    if safety_violation:
        reject_reasons.append(safety_reason.strip() or "Phát hiện khuyết tật an toàn thực phẩm nghiêm trọng")
    if decay == "high":
        reject_reasons.append("Nguy cơ hư hỏng sớm mức cao")
    if defect > 25.0:
        reject_reasons.append(f"Tỷ lệ khuyết tật vượt ngưỡng loại bỏ ({defect:.1f}% > 25%)")
    if fresh < 40.0:
        reject_reasons.append(f"Độ tươi dưới ngưỡng tối thiểu ({fresh:.0f}/100 < 40)")

    if hard_reject:
        r9_weight = 1.0 if safety_violation else max(0.95, d_reject, f_reject, 1.0 if decay == "high" else 0.0)
        rules.append({
            "code": "R9_REJECT",
            "condition": f"Vi phạm ngưỡng loại bỏ bắt buộc ({'; '.join(reject_reasons)}) -> CHẶN ĐĂNG BÁN",
            "weight": r9_weight,
            "conclusion": GRADES[3],
            "centroid": c_rej,
        })

    r10_weight = 0.0 if hard_reject else min(f_high, d_low, c_low)
    if r10_weight > 0:
        rules.append({
            "code": "R10",
            "condition": (
                f"Độ tươi cao ({fresh:.0f}/100) VÀ ít khuyết tật ({defect:.1f}%) "
                f"NHƯNG độ đồng đều màu sắc thấp ({color:.1f}%)"
            ),
            "weight": r10_weight,
            "conclusion": GRADES[1],
            "centroid": c_g2,
        })

    # R11_UNRIPE: Local trained CNN detects clearly unripe fruit (20% or 40%) on non-green varieties
    unripe_override = (
        not hard_reject
        and not is_green_variety
        and ripeness_pct is not None
        and float(ripeness_confidence) >= 0.75
        and float(ripeness_pct) <= 48.0
    )
    if unripe_override:
        rip_val = round(float(ripeness_pct), 1)
        r11_weight = 0.95 if rip_val <= 30.0 else 0.90
        rules.append({
            "code": "R11_UNRIPE",
            "condition": (
                f"Mô hình CNN độ chín xác định quả còn xanh/chưa chín ({rip_val:.1f}%, "
                f"tin cậy {float(ripeness_confidence) * 100:.0f}%) — chưa đạt ngưỡng thu hoạch thương phẩm >= 60%"
            ),
            "weight": r11_weight,
            "conclusion": GRADES[2],
            "centroid": c_proc,
        })

    active = [rule for rule in rules if rule["weight"] > 0.0]
    if not active:
        if fresh >= 85.0:
            fallback_grade = GRADES[0]
        elif fresh >= 65.0:
            fallback_grade = GRADES[1]
        elif fresh >= 40.0:
            fallback_grade = GRADES[2]
        else:
            fallback_grade = GRADES[3]
        active = [{
            "code": "R3",
            "condition": f"Đánh giá tổng hợp theo độ tươi ({fresh:.0f}/100) và khuyết tật ({defect:.1f}%)",
            "weight": 0.5,
            "conclusion": fallback_grade,
            "centroid": FUZZY_CENTROIDS[fallback_grade],
        }]

    total_weight = sum(rule["weight"] for rule in active)
    fuzzy_score = round(
        max(0.0, min(100.0, sum(rule["weight"] * rule["centroid"] for rule in active) / total_weight)),
        1,
    )
    if safety_violation:
        fuzzy_score = round(min(fuzzy_score, 25.0), 1)
    elif hard_reject:
        fuzzy_score = round(min(fuzzy_score, 34.0), 1)
    elif unripe_override:
        fuzzy_score = round(min(fuzzy_score, 54.0 if float(ripeness_pct) > 30.0 else 46.0), 1)

    if hard_reject:
        recommended_grade = GRADES[3]
    elif unripe_override:
        recommended_grade = GRADES[2]
    elif fuzzy_score >= 80.0:
        recommended_grade = GRADES[0]
    elif fuzzy_score >= 60.0:
        recommended_grade = GRADES[1]
    elif fuzzy_score >= 35.0:
        recommended_grade = GRADES[2]
    else:
        recommended_grade = GRADES[3]

    grade_weights = {grade: 0.0 for grade in GRADES}
    for rule in active:
        grade_weights[rule["conclusion"]] += rule["weight"]
    norm_total = sum(grade_weights.values()) or 1.0
    raw_pcts = [round((grade_weights[grade] / norm_total) * 100.0, 1) for grade in GRADES]
    diff = round(100.0 - sum(raw_pcts), 1)
    if diff != 0.0:
        max_idx = max(range(len(GRADES)), key=lambda idx: raw_pcts[idx])
        raw_pcts[max_idx] = round(raw_pcts[max_idx] + diff, 1)
    grade_memberships = {grade: pct for grade, pct in zip(GRADES, raw_pcts)}

    triggered_rules = [
        {
            "code": rule["code"],
            "condition": rule["condition"],
            "weight": round(rule["weight"], 2),
            "conclusion": rule["conclusion"],
        }
        for rule in sorted(
            active,
            key=lambda item: (item["code"] in {"R9_REJECT", "R11_UNRIPE"}, item["weight"]),
            reverse=True,
        )
        if rule["weight"] > 0.05
    ]

    top_rule = triggered_rules[0] if triggered_rules else None
    if safety_violation:
        reason_text = safety_reason.strip() or "Phát hiện khuyết tật an toàn thực phẩm nghiêm trọng"
        explanation = (
            f"CẢNH BÁO AN TOÀN THỰC PHẨM [R9_REJECT]: {reason_text}. "
            f"Hệ suy luận mờ kéo điểm xuống {fuzzy_score}/100 -> bắt buộc xếp {recommended_grade} "
            "và chặn đăng bán tuyệt đối."
        )
    elif hard_reject:
        explanation = (
            f"CẢNH BÁO LOẠI BỎ [R9_REJECT]: {'; '.join(reject_reasons)}. "
            f"Hệ suy luận mờ chấm {fuzzy_score}/100 -> bắt buộc xếp {recommended_grade} "
            "và chặn đăng bán tuyệt đối."
        )
    elif unripe_override:
        explanation = (
            f"CẢNH BÁO ĐỘ CHÍN [R11_UNRIPE]: Mô hình CNN xác định quả mới chín {float(ripeness_pct):.1f}% "
            f"(còn xanh, chưa đạt độ chín thương phẩm >= 60%). Hệ suy luận mờ chấm {fuzzy_score}/100 -> "
            f"hạ về {recommended_grade} và tắt tự duyệt bán tươi."
        )
    elif top_rule:
        explanation = (
            f"Hệ suy luận mờ chấm {fuzzy_score}/100 điểm -> khuyến nghị {recommended_grade}. "
            f"Luật chi phối chính [{top_rule['code']}]: {top_rule['condition']}."
        )
    else:
        explanation = f"Hệ suy luận mờ chấm {fuzzy_score}/100 điểm -> khuyến nghị {recommended_grade}."

    return {
        "fuzzy_score": fuzzy_score,
        "recommended_grade": recommended_grade,
        "grade_memberships": grade_memberships,
        "centroids": dict(FUZZY_CENTROIDS),
        "triggered_rules": triggered_rules,
        "inputs_used": {
            "freshness_score": round(fresh, 1),
            "defect_area_percent": round(defect, 1),
            "color_uniformity_pct": round(color, 1),
            "internal_quality_score": internal,
            "early_decay_risk": decay,
            "safety_violation": safety_violation,
            "cnn_ripeness_pct": round(float(ripeness_pct), 1) if ripeness_pct is not None else None,
        },
        "explanation": explanation,
    }


# ---------------------------------------------------------------------------
# Criteria Evaluation Breakdown (Rubric Scorecard)
# ---------------------------------------------------------------------------

def build_criteria_evaluation(
    profile: dict[str, Any],
    validated: dict[str, Any],
    image_metrics: dict[str, Any] | None,
    physical_metrics: dict[str, Any] | None,
    fuzzy_assessment: dict[str, Any] | None,
    *,
    safety_violation: bool | None = None,
    safety_reason: str = "",
) -> dict[str, Any]:
    """Build per-criterion evaluation scorecard aligned to the resolved 4-tier produce grading rubric."""
    resolved = profile or FRUIT_PROFILES["khac"]
    criteria = resolved.get("grade_criteria") or FRUIT_PROFILES["khac"]["grade_criteria"]
    g1 = criteria["grade_1"]
    g2 = criteria["grade_2"]
    g_proc = criteria.get("processing") or FRUIT_PROFILES["khac"]["grade_criteria"]["processing"]
    weights = resolved.get("scoring_weights") or FRUIT_PROFILES["khac"]["scoring_weights"]

    defects = validated.get("defects") or []
    if safety_violation is None:
        safety_violation, safety_reason = has_critical_safety_defect(resolved, defects)

    # 1. Freshness
    freshness = float(validated.get("freshness_score", 0))
    fresh_score = int(round(max(0.0, min(100.0, freshness))))
    proc_fresh_min = int(g_proc.get("freshness_min", 40))
    if fresh_score >= g1["freshness_min"]:
        fresh_status = "pass"
        fresh_note = f"Đạt ngưỡng Loại 1 (>= {g1['freshness_min']}/100) cho {resolved['name']}."
    elif fresh_score >= g2["freshness_min"]:
        fresh_status = "warning"
        fresh_note = f"Đạt ngưỡng thương mại Loại 2 (>= {g2['freshness_min']}/100), thấp hơn chuẩn Loại 1."
    elif fresh_score >= proc_fresh_min:
        fresh_status = "fail"
        fresh_note = (
            f"Độ tươi mức Hàng chế biến ({proc_fresh_min}–{g2['freshness_min'] - 1}/100), "
            "không tự duyệt bán tươi."
        )
    else:
        fresh_status = "fail"
        fresh_note = (
            f"Độ tươi dưới ngưỡng tối thiểu (< {proc_fresh_min}/100) — thuộc nhóm Hàng loại bỏ, chặn đăng bán."
        )

    w_fresh = int(round(float(weights.get("freshness", 0.30)) * 100))
    w_defect = int(round(float(weights.get("defect", 0.30)) * 100))
    w_color = int(round(float(weights.get("color_maturity", 0.20)) * 100))
    w_phys = 100 - (w_fresh + w_defect + w_color)

    # 2. Defect & Food Safety
    defect_area = round(max(0.0, min(100.0, float(validated.get("defect_area_percent", 0.0)))), 1)
    g1_def_max = float(g1["defect_area_max_pct"])
    g2_def_max = float(g2["defect_area_max_pct"])
    g_proc_def_max = float(g_proc.get("defect_area_max_pct", 25.0))
    defect_names = [
        item.get("label") or DEFECT_LABELS.get(item.get("type", ""), DEFECT_LABELS["other"])
        for item in defects
        if isinstance(item, dict)
    ]
    if safety_violation:
        defect_score = 10
        defect_status = "fail"
        defect_note = f"Vi phạm an toàn thực phẩm (Hàng loại bỏ — chặn đăng bán): {safety_reason}."
    elif defect_area <= g1_def_max:
        defect_score = int(round(100.0 - (defect_area / max(g1_def_max, 0.1)) * 12.0))
        defect_status = "pass"
        if defect_names:
            defect_note = f"Khuyết tật nhẹ trong ngưỡng Loại 1 ({', '.join(defect_names[:3])})."
        else:
            defect_note = "Không phát hiện khuyết tật bề mặt hay dấu hiệu sâu bệnh."
    elif defect_area <= g2_def_max:
        ratio = (defect_area - g1_def_max) / max(g2_def_max - g1_def_max, 0.1)
        defect_score = int(round(84.0 - ratio * 24.0))
        defect_status = "warning"
        defect_note = (
            f"Diện tích khuyết tật {defect_area}% vượt chuẩn Loại 1 (<= {g1_def_max}%)"
            + (f": {', '.join(defect_names[:3])}." if defect_names else ".")
        )
    elif defect_area <= g_proc_def_max:
        ratio = (defect_area - g2_def_max) / max(g_proc_def_max - g2_def_max, 0.1)
        defect_score = max(25, int(round(55.0 - ratio * 25.0)))
        defect_status = "fail"
        defect_note = (
            f"Khuyết tật bề mặt ngưỡng Hàng chế biến ({defect_area}%, <= {g_proc_def_max}%)"
            + (f": {', '.join(defect_names[:3])}." if defect_names else ".")
        )
    else:
        defect_score = 10
        defect_status = "fail"
        defect_note = (
            f"Khuyết tật bề mặt vượt ngưỡng loại bỏ ({defect_area}% > {g_proc_def_max}%) — Hàng loại bỏ, chặn đăng bán"
            + (f": {', '.join(defect_names[:3])}." if defect_names else ".")
        )

    defect_measured = (
        f"{defect_area:.1f}% ({len(defects)} khuyết tật)" if defects else "0.0% (Sạch khuyết tật)"
    )

    # 3. Color HSV & Maturity
    maturity_stage = str(validated.get("maturity_stage") or "harvest_ready")
    maturity_label = MATURITY_LABELS.get(maturity_stage, "Đạt độ thu hoạch")
    g1_color_min = float(g1["color_uniformity_min_pct"])
    hsv_ref = resolved.get("hsv_reference") or {}
    if image_metrics and image_metrics.get("color_uniformity_pct") is not None:
        uniformity = float(image_metrics["color_uniformity_pct"])
        mean_hsv = image_metrics.get("mean_hsv") or [0.0, 0.0, 0.0]
        color_measured = (
            f"Đồng đều {uniformity:.1f}% • {maturity_label} "
            f"(H:{mean_hsv[0]:.0f}° S:{mean_hsv[1]:.0f}% V:{mean_hsv[2]:.0f}%)"
        )
        base_color = uniformity
    else:
        uniformity = None
        color_measured = f"{maturity_label} (Chưa có thông số HSV)"
        base_color = 78.0

    maturity_adj = {"ripe": 5.0, "harvest_ready": 5.0, "unripe": -8.0, "overripe": -25.0}.get(maturity_stage, 0.0)
    color_score = int(round(max(0.0, min(100.0, base_color + maturity_adj))))
    if maturity_stage == "overripe" or color_score < 50:
        color_status = "fail"
        color_note = f"Độ chín/màu sắc chưa đạt ({maturity_label}). {hsv_ref.get('description', '')}".strip()
    elif (uniformity is None or uniformity >= g1_color_min) and maturity_stage in {"harvest_ready", "ripe"}:
        color_status = "pass"
        color_note = f"Màu sắc và độ chín đạt chuẩn Loại 1 ({maturity_label}). {hsv_ref.get('description', '')}".strip()
    else:
        color_status = "warning"
        color_note = (
            f"Độ đồng đều màu hoặc độ chín ở mức thương mại ({maturity_label}). "
            f"{hsv_ref.get('description', '')}"
        ).strip()

    # 4. Physical Density & Internal Quality
    d_min = resolved["density_min"]
    d_max = resolved["density_max"]
    if physical_metrics is None:
        phys_measured = "Chưa đo thông số vật lý"
        phys_score: int | None = None
        phys_status = "not_measured"
        phys_note = "Chưa nhập khối lượng (g) và kích thước D×R×C (cm) để ước lượng tỷ trọng nội tại."
    else:
        phys_measured = f"{physical_metrics['density_g_cm3']} g/cm³ ({physical_metrics['weight_g']}g)"
        phys_score = int(physical_metrics["internal_quality_score"])
        p_status = physical_metrics["internal_quality_status"]
        if p_status == "dense_optimal":
            phys_status = "pass"
        elif p_status == "acceptable":
            phys_status = "warning"
        else:
            phys_status = "fail"
        phys_note = physical_metrics["internal_quality_note"]

    # 5. Shelf Life & Early Decay Risk (supplementary prognosis row, weight 0 so 5 rows sum to 100)
    shelf_days = int(validated.get("estimated_shelf_life_days", 5))
    decay_risk = str(validated.get("early_decay_risk") or "none")
    decay_label = EARLY_DECAY_LABELS.get(decay_risk, decay_risk)
    sl_min, sl_max = resolved.get("shelf_life_days_range") or [4, 14]

    if safety_violation or decay_risk == "high":
        shelf_score = 15
        shelf_status = "fail"
        shelf_note = (
            f"Dự kiến bảo quản ngắn (~{shelf_days} ngày) kèm rủi ro hư hỏng/an toàn mức cao — "
            "thuộc nhóm Hàng loại bỏ, chặn đăng bán."
        )
    elif decay_risk == "medium" or shelf_days < sl_min:
        shelf_score = 58
        shelf_status = "warning"
        shelf_note = (
            f"Thời hạn dự kiến {shelf_days} ngày (chuẩn {resolved['name']}: {sl_min}–{sl_max} ngày), "
            f"rủi ro hư hỏng sớm mức {decay_label.lower()}."
        )
    elif decay_risk == "low":
        shelf_score = 82
        shelf_status = "pass"
        shelf_note = f"Thời hạn dự kiến {shelf_days} ngày nằm trong chuẩn {sl_min}–{sl_max} ngày, rủi ro thấp."
    else:
        span = max(sl_max - sl_min, 1)
        shelf_score = int(round(min(100.0, 86.0 + 14.0 * min(1.0, (shelf_days - sl_min) / span))))
        shelf_status = "pass"
        shelf_note = f"Bảo quản tốt (~{shelf_days} ngày, chuẩn {sl_min}–{sl_max} ngày), chưa thấy dấu hiệu hư hỏng sớm."

    rows = [
        {
            "criterion_code": "freshness",
            "criterion_name": "Độ tươi & Ngoại quan tổng thể",
            "weight_pct": w_fresh,
            "measured_value": f"{fresh_score}/100",
            "grade_1_standard": f">= {g1['freshness_min']}/100",
            "score": fresh_score,
            "status": fresh_status,
            "note": fresh_note,
        },
        {
            "criterion_code": "defect",
            "criterion_name": "Khuyết tật bề mặt & An toàn thực phẩm",
            "weight_pct": w_defect,
            "measured_value": defect_measured,
            "grade_1_standard": f"<= {g1_def_max}% (không lỗi an toàn)",
            "score": defect_score,
            "status": defect_status,
            "note": defect_note,
        },
        {
            "criterion_code": "color_maturity",
            "criterion_name": "Màu sắc HSV & Độ chín",
            "weight_pct": w_color,
            "measured_value": color_measured,
            "grade_1_standard": f"Đồng đều >= {g1['color_uniformity_min_pct']}% • Đạt độ chín chuẩn",
            "score": color_score,
            "status": color_status,
            "note": color_note,
        },
        {
            "criterion_code": "physical_density",
            "criterion_name": "Tỷ trọng & Chất lượng nội tại",
            "weight_pct": w_phys,
            "measured_value": phys_measured,
            "grade_1_standard": f"{d_min}–{d_max} g/cm³ (>= {g1['weight_g_min']}g)",
            "score": phys_score,
            "status": phys_status,
            "note": phys_note,
        },
        {
            "criterion_code": "shelf_life",
            "criterion_name": "Thời hạn bảo quản & Rủi ro hư hỏng sớm",
            "weight_pct": 0,
            "measured_value": f"~{shelf_days} ngày • Rủi ro: {decay_label}",
            "grade_1_standard": f"{g1['shelf_life_days']} • Rủi ro không/thấp",
            "score": shelf_score,
            "status": shelf_status,
            "note": shelf_note,
        },
    ]

    weighted_num = sum(row["score"] * row["weight_pct"] for row in rows if row["score"] is not None and row["weight_pct"] > 0)
    weighted_den = sum(row["weight_pct"] for row in rows if row["score"] is not None and row["weight_pct"] > 0)
    weighted_score = round(weighted_num / weighted_den, 1) if weighted_den > 0 else round(freshness, 1)
    is_hard_reject = (
        safety_violation
        or decay_risk == "high"
        or fresh_score < proc_fresh_min
        or defect_area > g_proc_def_max
        or (fuzzy_assessment and fuzzy_assessment.get("recommended_grade") == GRADES[3])
        or is_rejected_grade(validated.get("quality_grade"))
    )
    if safety_violation:
        weighted_score = round(min(weighted_score, 25.0), 1)
        overall_grade = GRADES[3]
    elif is_hard_reject:
        weighted_score = round(min(weighted_score, 34.0), 1)
        overall_grade = GRADES[3]
    elif fuzzy_assessment and fuzzy_assessment.get("recommended_grade"):
        overall_grade = fuzzy_assessment["recommended_grade"]
    else:
        overall_grade = normalize_grade_label(str(validated.get("quality_grade") or GRADES[1])) or GRADES[1]

    return {
        "produce_code": resolved["code"],
        "produce_name": resolved["name"],
        "produce_varieties": resolved.get("varieties", ""),
        "is_core_standard": bool(resolved.get("is_core", False)),
        "overall_grade": overall_grade,
        "weighted_score": weighted_score,
        "safety_warning": safety_reason if safety_violation else "",
        "rows": rows,
    }


# ---------------------------------------------------------------------------
# Step 4: Anti-Tamper SHA-256 Hash Chain
# ---------------------------------------------------------------------------

def compute_image_sha256(image_bytes: bytes) -> str:
    """Compute hex SHA-256 digest of the original uploaded image."""
    return hashlib.sha256(image_bytes).hexdigest()


def build_hash_payload(
    prediction_result: dict[str, Any],
    *,
    created_by: str,
    image_sha256: str,
) -> dict[str, Any]:
    """Extract immutable fields from an AI prediction result for SHA-256 chaining."""
    fuzzy = prediction_result.get("fuzzy_assessment")
    physical = prediction_result.get("physical_metrics")
    return {
        "id": prediction_result.get("id"),
        "created_by": created_by,
        "product_name": prediction_result.get("product_name"),
        "category": prediction_result.get("category"),
        "quality_grade": prediction_result.get("quality_grade"),
        "freshness_score": prediction_result.get("freshness_score"),
        "fuzzy_score": fuzzy.get("fuzzy_score") if isinstance(fuzzy, dict) else None,
        "density_g_cm3": physical.get("density_g_cm3") if isinstance(physical, dict) else None,
        "image_sha256": image_sha256,
        "analyzed_at": prediction_result.get("analyzed_at"),
    }


def compute_prediction_hash(prev_hash: str, payload: dict[str, Any]) -> str:
    """Compute canonical SHA-256 record hash chained to prev_hash."""
    canonical = {
        "id": payload.get("id"),
        "created_by": payload.get("created_by"),
        "product_name": payload.get("product_name"),
        "category": payload.get("category"),
        "quality_grade": payload.get("quality_grade"),
        "freshness_score": payload.get("freshness_score"),
        "fuzzy_score": payload.get("fuzzy_score"),
        "density_g_cm3": payload.get("density_g_cm3"),
        "image_sha256": payload.get("image_sha256"),
        "analyzed_at": payload.get("analyzed_at"),
        "prev_hash": prev_hash,
    }
    serialized = json.dumps(canonical, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(serialized).hexdigest()
