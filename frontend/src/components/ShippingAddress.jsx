import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin } from 'lucide-react';
import { shippingAPI } from '../services/api';

const AGRIXANH_PIN_ICON = L.divIcon({
  className: 'agrixanh-map-pin',
  html: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42" fill="none" aria-hidden="true">
    <ellipse cx="16" cy="39" rx="7" ry="2.5" fill="rgba(20,83,45,0.22)"/>
    <path d="M16 1C8.82 1 3 6.82 3 14c0 9.45 11.4 23.15 12.23 24.13a1 1 0 0 0 1.54 0C17.6 37.15 29 23.45 29 14c0-7.18-5.82-13-13-13Z" fill="#15803D" stroke="#ffffff" stroke-width="2"/>
    <circle cx="16" cy="14" r="5" fill="#ffffff"/>
  </svg>`,
  iconSize: [32, 42],
  iconAnchor: [16, 40],
  popupAnchor: [0, -36],
});

const addressControlClass =
  'w-full min-h-11 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-sm text-[#14532D] placeholder:text-[#475569]/70 transition-colors duration-200 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 disabled:cursor-not-allowed disabled:bg-[#F0FDF4]/60 disabled:opacity-70';

export const SUPPORTED_PROVINCE_CODES = new Set([
  'KG', 'AG', 'DT', 'DL', 'LD', 'HCM', 'HN', 'HP', 'DN', 'CT',
]);

export const SUPPORTED_PROVINCES_SUMMARY =
  'Kiên Giang, An Giang, Đồng Tháp, Đắk Lắk, Lâm Đồng, TP. Hồ Chí Minh, Hà Nội, Hải Phòng, Đà Nẵng, Cần Thơ';

export const VN_PHONE_REGEX = /^(0|\+84)[0-9]{9}$/;

const PYDANTIC_FIELD_MESSAGES = {
  phone: 'Số điện thoại không hợp lệ (cần 10 số bắt đầu bằng 0 hoặc +84, ví dụ: 0901234567)',
  recipient_name: 'Tên người nhận cần từ 2 đến 100 ký tự',
  address_line: 'Số nhà và tên đường cần từ 5 ký tự',
  province_code: 'Vui lòng chọn Tỉnh/thành và Phường/xã hợp lệ',
  ward_code: 'Vui lòng chọn Tỉnh/thành và Phường/xã hợp lệ',
  shipping_address: 'Thông tin địa chỉ giao hàng chưa đầy đủ',
  items: 'Giỏ hàng không hợp lệ hoặc đang trống',
};

const PYDANTIC_TYPE_MESSAGES = {
  missing: 'Vui lòng nhập đầy đủ thông tin bắt buộc',
  string_too_short: 'Thông tin nhập vào quá ngắn',
  string_too_long: 'Thông tin nhập vào vượt quá độ dài cho phép',
  string_pattern_mismatch: 'Định dạng thông tin chưa hợp lệ',
};

function translatePydanticError(item) {
  const loc = Array.isArray(item?.loc) ? item.loc : [];
  for (let i = loc.length - 1; i >= 0; i -= 1) {
    const key = String(loc[i]);
    if (PYDANTIC_FIELD_MESSAGES[key]) {
      return PYDANTIC_FIELD_MESSAGES[key];
    }
  }
  if (item?.type && PYDANTIC_TYPE_MESSAGES[item.type]) {
    return PYDANTIC_TYPE_MESSAGES[item.type];
  }
  const msg = item?.msg;
  if (typeof msg === 'string' && !/^(String should|Input should|Field required|Value error)/i.test(msg)) {
    return msg;
  }
  return '';
}

export function shippingError(error, fallback = 'Không thể cập nhật giao hàng') {
  const detail = error?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = [];
    for (const item of detail) {
      const translated = translatePydanticError(item);
      if (translated && !messages.includes(translated)) {
        messages.push(translated);
      }
    }
    if (messages.length > 0) return messages.join('; ');
    return fallback;
  }
  return fallback;
}

export function normalizeVnText(text) {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const PROVINCE_MATCH_ALIASES = {
  'kien giang': 'KG',
  'an giang': 'AG',
  'dong thap': 'DT',
  'dak lak': 'DL',
  'dac lac': 'DL',
  'lam dong': 'LD',
  'ho chi minh': 'HCM',
  'ho chi minh city': 'HCM',
  'tp ho chi minh': 'HCM',
  'tp. ho chi minh': 'HCM',
  'tp hcm': 'HCM',
  'hcm': 'HCM',
  'ha noi': 'HN',
  'hanoi': 'HN',
  'hai phong': 'HP',
  'haiphong': 'HP',
  'da nang': 'DN',
  'danang': 'DN',
  'can tho': 'CT',
  'cantho': 'CT',
};

function stripAdminPrefix(norm) {
  return norm
    .replace(/^(thanh pho|tinh|quan|huyen|thi xa|phuong|xa|thi tran)\s+/i, '')
    .replace(/^tp(?:\.\s*|\s+)/i, '')
    .trim();
}

export function matchSupportedProvince(rawName, provinces = []) {
  const list = Array.isArray(provinces) ? provinces : [];
  const norm = stripAdminPrefix(normalizeVnText(rawName));
  if (!norm) return null;

  const findByNormName = (needle) =>
    list.find((p) => {
      const pNorm = stripAdminPrefix(normalizeVnText(p.name));
      return pNorm && (pNorm === needle || needle.includes(pNorm) || pNorm.includes(needle));
    }) || null;

  const code = PROVINCE_MATCH_ALIASES[norm];
  if (code) {
    const byCode = list.find((p) => p.code === code);
    if (byCode) return byCode;
    const byName = findByNormName(norm);
    if (byName) return byName;
  }

  const direct = findByNormName(norm);
  if (direct) return direct;

  for (const [alias, aliasCode] of Object.entries(PROVINCE_MATCH_ALIASES)) {
    if (alias.length >= 4 && (norm.includes(alias) || alias.includes(norm))) {
      const byAlias = list.find((p) => p.code === aliasCode);
      if (byAlias) return byAlias;
    }
  }
  return null;
}

export function isSupportedAddress(address) {
  if (!address) return false;
  return Boolean(
    address.province_code &&
    SUPPORTED_PROVINCE_CODES.has(address.province_code) &&
    address.ward_code,
  );
}

export function useLocations(provinceCode) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (provinceCode === null) return;
    let current = true;
    shippingAPI.locations(provinceCode).then(
      ({ data }) => { if (current) setResult({ code: provinceCode, items: data.items }); },
      (error) => { if (current) setResult({ code: provinceCode, items: [], error: shippingError(error, 'Không tải được địa chỉ') }); },
    );
    return () => { current = false; };
  }, [provinceCode]);
  return result?.code === provinceCode && result ? result : { items: [], loading: provinceCode !== null };
}

export function LocationFields({ value, onChange, required = true }) {
  const provinces = useLocations();
  const wards = useLocations(value.province_code || null);
  const [wardQuery, setWardQuery] = useState('');

  const filteredWards = useMemo(() => {
    if (!value.province_code) return [];
    const needle = normalizeVnText(wardQuery);
    if (!needle) return wards.items;
    return wards.items.filter(
      (item) => normalizeVnText(item.name).includes(needle) || item.code === value.ward_code,
    );
  }, [value.province_code, value.ward_code, wards.items, wardQuery]);

  return <>
    <div className="grid gap-3 sm:grid-cols-2 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <label className="block space-y-1.5">
        <span className="block text-xs font-bold text-[#14532D]">Tỉnh / thành phố (10 tỉnh hỗ trợ)</span>
        <select
          required={required}
          className={`${addressControlClass} cursor-pointer`}
          value={value.province_code || ''}
          onChange={(event) => {
            const code = event.target.value;
            const prov = provinces.items.find((item) => item.code === code);
            setWardQuery('');
            onChange({
              ...value,
              province_code: code,
              province: prov?.name || '',
              ward_code: '',
              ward: '',
              district: '',
              latitude: prov?.lat ?? null,
              longitude: prov?.lng ?? null,
            });
          }}
        >
          <option value="">{provinces.loading ? 'Đang tải tỉnh/thành…' : 'Chọn tỉnh/thành'}</option>
          {provinces.items.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
        </select>
      </label>
      <div className="grid gap-1.5">
        <label className="block space-y-1.5">
          <span className="block text-xs font-bold text-[#14532D]">Xã / phường / thị trấn</span>
          <input
            type="search"
            className={addressControlClass}
            placeholder="Tìm nhanh phường/xã hoặc quận/huyện…"
            disabled={!value.province_code || wards.loading}
            value={wardQuery}
            onChange={(event) => setWardQuery(event.target.value)}
          />
          <select
            required={required}
            className={`${addressControlClass} cursor-pointer`}
            disabled={!value.province_code || wards.loading}
            value={value.ward_code || ''}
            onChange={(event) => {
              const code = event.target.value;
              const selected = wards.items.find((item) => item.code === code);
              onChange({
                ...value,
                ward_code: code,
                ward: selected?.name || '',
                district: selected?.district || '',
              });
            }}
          >
            <option value="">
              {value.province_code && wards.loading
                ? 'Đang tải xã/phường…'
                : value.province_code
                  ? `Chọn xã/phường (${filteredWards.length})`
                  : 'Chọn tỉnh/thành trước'}
            </option>
            {value.province_code && filteredWards.map((item) => (
              <option key={item.code} value={item.code}>{item.name}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
    {(provinces.error || wards.error) && (
      <p className="text-sm font-medium text-[#DC2626]" role="alert">{provinces.error || wards.error}</p>
    )}
  </>;
}

function matchBestWard(geoAddress, wards) {
  if (!geoAddress || !wards.length) return null;
  const wardCandidates = [
    geoAddress.suburb,
    geoAddress.quarter,
    geoAddress.neighbourhood,
    geoAddress.village,
    geoAddress.town,
    geoAddress.hamlet,
  ]
    .map((x) => stripAdminPrefix(normalizeVnText(x)))
    .filter(Boolean);

  const districtCandidates = [
    geoAddress.city_district,
    geoAddress.district,
    geoAddress.county,
    geoAddress.town,
  ]
    .map((x) => stripAdminPrefix(normalizeVnText(x)))
    .filter(Boolean);

  let best = null;
  let bestScore = 0;
  for (const ward of wards) {
    const wardPart = stripAdminPrefix(normalizeVnText(ward.name.split('(')[0]));
    const districtPart = stripAdminPrefix(normalizeVnText(ward.district));
    let score = 0;
    for (const wc of wardCandidates) {
      if (wardPart === wc) score += 10;
      else if (wc.length >= 2 && (wardPart.includes(wc) || wc.includes(wardPart))) score += 5;
    }
    for (const dc of districtCandidates) {
      if (districtPart === dc) score += 4;
      else if (dc.length >= 2 && (districtPart.includes(dc) || dc.includes(districtPart))) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = ward;
    }
  }
  return bestScore >= 5 ? best : null;
}

export function AddressMapPicker({ value, onChange }) {
  const provinces = useLocations();
  const [open, setOpen] = useState(false);
  const [mapWarning, setMapWarning] = useState('');
  const [locating, setLocating] = useState(false);
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const latestValueRef = useRef(value);
  const latestOnChangeRef = useRef(onChange);
  const latestProvincesRef = useRef(provinces.items);

  useEffect(() => {
    latestValueRef.current = value;
    latestOnChangeRef.current = onChange;
    latestProvincesRef.current = provinces.items;
  }, [value, onChange, provinces.items]);

  async function reverseGeocode(lat, lng) {
    setLocating(true);
    setMapWarning('');
    try {
      let provinceList = latestProvincesRef.current;
      if (!provinceList.length) {
        const provRes = await shippingAPI.locations();
        provinceList = provRes.data?.items || [];
        latestProvincesRef.current = provinceList;
      }

      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&accept-language=vi&addressdetails=1`;
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('reverse_geocode_failed');
      const data = await response.json();
      const addr = data.address || {};
      const candidates = [addr.state, addr.city, addr.province, addr.region].filter(Boolean);
      let matchedProv = null;
      for (const candidate of candidates) {
        matchedProv = matchSupportedProvince(candidate, provinceList);
        if (matchedProv) break;
      }
      if (!matchedProv) {
        const label = candidates[0] || 'khu vực không xác định';
        setMapWarning(`Vị trí trên bản đồ thuộc ${label} — ngoài vùng hỗ trợ giao hàng của AgriXanh`);
        return;
      }

      const wardsRes = await shippingAPI.locations(matchedProv.code);
      const wardsList = wardsRes.data?.items || [];
      const matchedWard = matchBestWard(addr, wardsList);
      const streetParts = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
      const suggestedLine = streetParts || addr.suburb || addr.quarter || '';
      const currentVal = latestValueRef.current;

      latestOnChangeRef.current({
        ...currentVal,
        province_code: matchedProv.code,
        province: matchedProv.name,
        ward_code: matchedWard?.code || (currentVal.province_code === matchedProv.code ? currentVal.ward_code : ''),
        ward: matchedWard?.name || (currentVal.province_code === matchedProv.code ? currentVal.ward : ''),
        district: matchedWard?.district || (currentVal.province_code === matchedProv.code ? currentVal.district : ''),
        address_line: suggestedLine.length >= 5 ? suggestedLine : (currentVal.address_line || suggestedLine),
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
      });
    } catch {
      setMapWarning('Không tra cứu được địa chỉ từ bản đồ lúc này. Bạn có thể chọn tỉnh/xã từ danh sách.');
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    if (!open || !containerRef.current || mapRef.current) return;
    const selectedProv = latestProvincesRef.current.find((p) => p.code === latestValueRef.current.province_code);
    const startLat = latestValueRef.current.latitude ?? selectedProv?.lat ?? 10.7769;
    const startLng = latestValueRef.current.longitude ?? selectedProv?.lng ?? 106.7009;
    const startZoom = latestValueRef.current.latitude || selectedProv ? 12 : 6;

    const map = L.map(containerRef.current).setView([startLat, startLng], startZoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([startLat, startLng], { draggable: true, icon: AGRIXANH_PIN_ICON }).addTo(map);
    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      reverseGeocode(pos.lat, pos.lng);
    });
    map.on('click', (event) => {
      const { lat, lng } = event.latlng;
      marker.setLatLng([lat, lng]);
      reverseGeocode(lat, lng);
    });

    mapRef.current = map;
    markerRef.current = marker;
    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 80);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !mapRef.current || !markerRef.current) return;
    const selectedProv = provinces.items.find((p) => p.code === value.province_code);
    const targetLat = value.latitude ?? selectedProv?.lat;
    const targetLng = value.longitude ?? selectedProv?.lng;
    if (typeof targetLat === 'number' && typeof targetLng === 'number') {
      const current = markerRef.current.getLatLng();
      if (Math.abs(current.lat - targetLat) > 0.0001 || Math.abs(current.lng - targetLng) > 0.0001) {
        markerRef.current.setLatLng([targetLat, targetLng]);
        mapRef.current.setView([targetLat, targetLng], value.ward_code ? 14 : 12);
      }
    }
  }, [open, value.province_code, value.ward_code, value.latitude, value.longitude, provinces.items]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMapWarning('Trình duyệt không hỗ trợ định vị GPS');
      return;
    }
    setLocating(true);
    setMapWarning('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([latitude, longitude]);
          mapRef.current.setView([latitude, longitude], 15);
        }
        reverseGeocode(latitude, longitude);
      },
      () => {
        setLocating(false);
        setMapWarning('Không lấy được vị trí hiện tại. Vui lòng cấp quyền vị trí hoặc chấm trực tiếp trên bản đồ.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 space-y-2.5 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="cursor-pointer text-xs font-bold text-[#15803D] hover:underline inline-flex items-center gap-1.5 rounded-lg px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
        >
          <MapPin className="w-3.5 h-3.5" />
          {open ? 'Ẩn bản đồ chọn địa chỉ' : 'Chọn vị trí trên bản đồ (OpenStreetMap)'}
        </button>
        {open && (
          <button
            type="button"
            disabled={locating}
            onClick={handleUseCurrentLocation}
            className="cursor-pointer text-xs font-semibold px-3 py-1.5 rounded-xl border border-[#BBF7D0] bg-white text-[#14532D] hover:border-[#15803D] hover:bg-[#F0FDF4] transition-colors duration-200 inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Crosshair className="w-3.5 h-3.5 text-[#15803D]" />
            {locating ? 'Đang định vị…' : 'Vị trí hiện tại của tôi'}
          </button>
        )}
      </div>

      {open && (
        <div className="space-y-2">
          <div ref={containerRef} className="relative isolate z-0 h-60 w-full rounded-xl border border-[#BBF7D0] overflow-hidden shadow-xs" />
          <p className="text-[11px] text-[#475569]">
            Nhấp lên bản đồ hoặc kéo ghim để tự động gợi ý địa chỉ, tỉnh/thành và xã/phường trong 10 tỉnh hỗ trợ.
          </p>
          {typeof value.latitude === 'number' && typeof value.longitude === 'number' && (
            <p className="text-[11px] font-medium text-[#15803D]">
              Tọa độ đã chọn: {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
            </p>
          )}
          {mapWarning && (
            <p role="alert" className="text-xs font-semibold text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {mapWarning}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function AddressFields({ value, onChange }) {
  const phoneValue = (value.phone || '').trim();
  const showPhoneHint = phoneValue.length > 0 && !VN_PHONE_REGEX.test(phoneValue);

  return <div className="space-y-3 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block space-y-1.5">
        <span className="block text-xs font-bold text-[#14532D]">Tên người nhận</span>
        <input
          required
          minLength={2}
          maxLength={100}
          className={addressControlClass}
          placeholder="Ví dụ: Nguyễn Văn An"
          value={value.recipient_name || ''}
          onChange={(e) => onChange({ ...value, recipient_name: e.target.value })}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="block text-xs font-bold text-[#14532D]">Số điện thoại</span>
        <input
          required
          type="tel"
          className={addressControlClass}
          placeholder="Ví dụ: 0901234567"
          value={value.phone || ''}
          onChange={(e) => onChange({ ...value, phone: e.target.value })}
        />
        {showPhoneHint && (
          <small className="mt-1 block text-xs font-medium text-[#DC2626]">
            Cần 10 số bắt đầu bằng 0 hoặc +84 (ví dụ: 0901234567)
          </small>
        )}
      </label>
    </div>
    <label className="block space-y-1.5">
      <span className="block text-xs font-bold text-[#14532D]">Số nhà và tên đường</span>
      <input
        required
        minLength={5}
        maxLength={300}
        className={addressControlClass}
        placeholder="Tối thiểu 5 ký tự..."
        value={value.address_line || ''}
        onChange={(e) => onChange({ ...value, address_line: e.target.value })}
      />
    </label>
    <LocationFields value={value} onChange={onChange} />
    <AddressMapPicker value={value} onChange={onChange} />
  </div>;
}
