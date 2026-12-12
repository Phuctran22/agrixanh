"""Official 10-province shipping directory and hub metadata for AgriXanh."""

import json
from math import atan2, cos, radians, sin, sqrt
from pathlib import Path
import unicodedata

OUTSIDE_REGION_MESSAGE = "Địa chỉ ngoài vùng hỗ trợ giao hàng của AgriXanh (chỉ hỗ trợ 10 tỉnh/thành phố)"

_DIRECTORY_PATH = Path(__file__).with_name("shipping_directory.json")
with _DIRECTORY_PATH.open("r", encoding="utf-8") as _fh:
    PROVINCES: list[dict] = json.load(_fh)

PROVINCES_BY_CODE: dict[str, dict] = {item["code"]: item for item in PROVINCES}
WARDS_BY_PROVINCE: dict[str, list[dict]] = {item["code"]: item["wards"] for item in PROVINCES}
WARDS_BY_CODE: dict[tuple[str, str], dict] = {
    (province["code"], ward["code"]): ward
    for province in PROVINCES
    for ward in province["wards"]
}

HUB_DEFAULTS: dict[str, dict] = {
    "KG": {"id": "hub_kg", "name": "Hub AgriXanh Kiên Giang", "address": "Số 120 Nguyễn Trung Trực, TP. Rạch Giá", "fee": 22_000, "cold_surcharge": 8_000, "eta_hours": 6},
    "AG": {"id": "hub_ag", "name": "Hub AgriXanh An Giang", "address": "Số 88 Trần Hưng Đạo, TP. Long Xuyên", "fee": 22_000, "cold_surcharge": 8_000, "eta_hours": 6},
    "DT": {"id": "hub_dt", "name": "Hub AgriXanh Đồng Tháp", "address": "Số 45 Nguyễn Huệ, TP. Cao Lãnh", "fee": 22_000, "cold_surcharge": 8_000, "eta_hours": 6},
    "DL": {"id": "hub_dl", "name": "Hub AgriXanh Đắk Lắk", "address": "Số 62 Phan Chu Trinh, TP. Buôn Ma Thuột", "fee": 24_000, "cold_surcharge": 8_000, "eta_hours": 6},
    "LD": {"id": "hub_ld", "name": "Hub AgriXanh Lâm Đồng", "address": "Số 18 Trần Phú, TP. Đà Lạt", "fee": 22_000, "cold_surcharge": 8_000, "eta_hours": 5},
    "HCM": {"id": "hub_hcm", "name": "Hub AgriXanh TP. Hồ Chí Minh", "address": "Số 250 Nguyễn Thị Minh Khai, Quận 3", "fee": 20_000, "cold_surcharge": 7_000, "eta_hours": 4},
    "HN": {"id": "hub_hn", "name": "Hub AgriXanh Hà Nội", "address": "Số 95 Láng Hạ, Quận Đống Đa", "fee": 20_000, "cold_surcharge": 7_000, "eta_hours": 4},
    "HP": {"id": "hub_hp", "name": "Hub AgriXanh Hải Phòng", "address": "Số 36 Lạch Tray, Quận Ngô Quyền", "fee": 22_000, "cold_surcharge": 8_000, "eta_hours": 5},
    "DN": {"id": "hub_dn", "name": "Hub AgriXanh Đà Nẵng", "address": "Số 112 Nguyễn Văn Linh, Quận Hải Châu", "fee": 22_000, "cold_surcharge": 8_000, "eta_hours": 5},
    "CT": {"id": "hub_ct", "name": "Hub AgriXanh Cần Thơ", "address": "Số 75 Đại lộ Hòa Bình, Quận Ninh Kiều", "fee": 20_000, "cold_surcharge": 7_000, "eta_hours": 5},
}


def _normalize_text(value: str) -> str:
    text = unicodedata.normalize("NFD", (value or "").strip().lower())
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = text.replace("đ", "d")
    for prefix in ("thanh pho ", "tinh ", "tp. ", "tp "):
        if text.startswith(prefix):
            text = text[len(prefix):]
    return " ".join(text.split())


_PROVINCE_ALIASES: dict[str, str] = {}
for _prov in PROVINCES:
    _PROVINCE_ALIASES[_normalize_text(_prov["name"])] = _prov["code"]
    _PROVINCE_ALIASES[_normalize_text(_prov["official_name"])] = _prov["code"]
_PROVINCE_ALIASES.update({
    "ho chi minh": "HCM",
    "ho chi minh city": "HCM",
    "hcm": "HCM",
    "tp hcm": "HCM",
    "ha noi": "HN",
    "hanoi": "HN",
    "hai phong": "HP",
    "haiphong": "HP",
    "da nang": "DN",
    "danang": "DN",
    "can tho": "CT",
    "cantho": "CT",
    "kien giang": "KG",
    "an giang": "AG",
    "dong thap": "DT",
    "dak lak": "DL",
    "dac lac": "DL",
    "lam dong": "LD",
})


def list_provinces() -> list[dict]:
    """Return the 10 supported provinces with center coordinates."""
    return [
        {"code": item["code"], "name": item["name"], "lat": item["lat"], "lng": item["lng"]}
        for item in PROVINCES
    ]


def list_wards(province_code: str) -> list[dict]:
    """Return level-3 wards/communes/townships for a supported province."""
    province = PROVINCES_BY_CODE.get(province_code)
    if not province:
        return []
    return [
        {
            "code": ward["code"],
            "name": ward["name"],
            "district": ward["district"],
            "lat": province["lat"],
            "lng": province["lng"],
        }
        for ward in province["wards"]
    ]


def get_province(province_code: str | None) -> dict | None:
    if not province_code:
        return None
    return PROVINCES_BY_CODE.get(province_code)


def get_ward(province_code: str | None, ward_code: str | None) -> dict | None:
    if not province_code or not ward_code:
        return None
    return WARDS_BY_CODE.get((province_code, ward_code))


def is_supported_province(province_code: str | None) -> bool:
    return bool(province_code and province_code in PROVINCES_BY_CODE)


def is_supported_province_name(name: str | None) -> bool:
    return _normalize_text(name or "") in _PROVINCE_ALIASES


def hub_id_for_province(province_code: str) -> str:
    meta = HUB_DEFAULTS.get(province_code)
    return meta["id"] if meta else f"hub_{province_code.lower()}"


def distance_km(src_code: str, dst_code: str) -> float:
    src = PROVINCES_BY_CODE[src_code]
    dst = PROVINCES_BY_CODE[dst_code]
    r = 6371.0
    lat1, lon1, lat2, lon2 = map(radians, (src["lat"], src["lng"], dst["lat"], dst["lng"]))
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 2 * r * atan2(sqrt(a), sqrt(1 - a))


def inter_province_metrics(src_code: str, dst_code: str) -> tuple[int, int]:
    """Return (linehaul_fee_vnd, transit_hours) between two supported provinces."""
    if src_code == dst_code:
        return 0, 0
    km = distance_km(src_code, dst_code)
    transit_hours = max(4, min(36, round(km / 45) + 4))
    linehaul_fee = min(35_000, max(10_000, round(km / 40) * 1_000))
    return linehaul_fee, transit_hours
