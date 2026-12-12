import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  PackageCheck,
  Percent,
  RefreshCw,
  Snowflake,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { shippingAPI } from '../../services/api';
import { normalizeVnText, shippingError, useLocations } from '../../components/ShippingAddress';
import { shipmentLabels } from '../ShippingTracking';
import { PickupForm, ShippingPolicyForm } from '../seller/SellerShipping';

const filters = { All: 'Tất cả', ...shipmentLabels };
const money = (value) => Number(value || 0).toLocaleString('vi-VN') + ' ₫';
const updateOptions = [
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'delivery_failed',
  'returning',
  'returned',
  'lost_or_damaged',
];

const SHIPMENT_BADGE = {
  creating: 'bg-slate-100 text-slate-700 border-slate-300',
  pending_pickup: 'bg-amber-50 text-[#92400E] border-amber-300',
  picked_up: 'bg-sky-50 text-sky-800 border-sky-200',
  at_hub: 'bg-teal-50 text-teal-800 border-teal-200',
  in_transit: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  assigned: 'bg-purple-50 text-purple-800 border-purple-200',
  out_for_delivery: 'bg-violet-50 text-violet-800 border-violet-200',
  delivered: 'bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]',
  delivery_failed: 'bg-red-50 text-red-700 border-red-200',
  returning: 'bg-orange-50 text-orange-800 border-orange-200',
  returned: 'bg-stone-100 text-stone-700 border-stone-300',
  lost_or_damaged: 'bg-red-100 text-red-800 border-red-300',
};

const SHIFT_BADGE = {
  on_shift: { label: 'Trong ca', style: 'bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]' },
  off: { label: 'Ngoài ca', style: 'bg-slate-100 text-slate-700 border-slate-300' },
  suspended: { label: 'Tạm khóa', style: 'bg-red-50 text-red-700 border-red-200' },
};

const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]';
const SELECT_CLASS =
  'h-10 w-full cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]';

function HubForm({ hub, submit }) {
  const [province, setProvince] = useState(hub?.province_code || '');
  const [wardQuery, setWardQuery] = useState('');
  const [selectedWards, setSelectedWards] = useState(() =>
    hub?.province_code ? [...(hub.ward_codes || [])] : []
  );
  const provinces = useLocations();
  const wards = useLocations(province || null);

  const filteredWards = useMemo(() => {
    const needle = normalizeVnText(wardQuery);
    if (!needle) return wards.items;
    return wards.items.filter((item) => normalizeVnText(item.name).includes(needle));
  }, [wards.items, wardQuery]);

  const selectedSet = useMemo(() => new Set(selectedWards), [selectedWards]);

  const handleProvinceChange = (nextProvince) => {
    setProvince(nextProvince);
    setWardQuery('');
    setSelectedWards(hub?.province_code === nextProvince ? [...(hub.ward_codes || [])] : []);
  };

  const toggleWard = (code) => {
    setSelectedWards((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  };

  const selectAllFiltered = () => {
    setSelectedWards((prev) => {
      const next = new Set(prev);
      for (const item of filteredWards) next.add(item.code);
      return [...next];
    });
  };

  const clearFiltered = () => {
    const removeSet = new Set(filteredWards.map((item) => item.code));
    setSelectedWards((prev) => prev.filter((code) => !removeSet.has(code)));
  };

  return (
    <form
      className="grid gap-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!selectedWards.length) return;
        const form = new FormData(event.currentTarget);
        submit(hub?.id || form.get('id'), {
          name: form.get('name'),
          province_code: province,
          address: form.get('address'),
          capacity_per_shift: Number(form.get('capacity')),
          fee: Number(form.get('fee')),
          cold_surcharge: Number(form.get('cold_surcharge')),
          eta_hours: Number(form.get('eta')),
          has_cold_storage: form.has('cold'),
          is_active: form.has('active'),
          ward_codes: selectedWards,
        });
      }}
    >
      {!hub && (
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">Mã hub</span>
          <input
            name="id"
            required
            maxLength={64}
            pattern="[A-Za-z0-9_-]+"
            placeholder="VD: hub_lamdong_01"
            className={INPUT_CLASS}
          />
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">Tên hub</span>
          <input
            name="name"
            required
            defaultValue={hub?.name}
            maxLength={180}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">Tỉnh/thành</span>
          <select
            value={province}
            required
            onChange={(event) => handleProvinceChange(event.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">Chọn tỉnh/thành</option>
            {provinces.items.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block space-y-1.5">
        <span className="block text-xs font-semibold text-[#14532D]">Địa chỉ chi tiết</span>
        <input
          name="address"
          required
          defaultValue={hub?.address}
          maxLength={300}
          className={INPUT_CLASS}
        />
      </label>

      <div className="grid gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold tabular-nums text-[#14532D]">
            Xã/phường phục vụ ({selectedWards.length} / {wards.items.length})
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              className="cursor-pointer rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1 text-xs font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#DCFCE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!province || wards.loading || !filteredWards.length}
              onClick={selectAllFiltered}
            >
              Chọn tất cả
            </button>
            <button
              type="button"
              className="cursor-pointer rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!province || wards.loading || !filteredWards.length}
              onClick={clearFiltered}
            >
              Bỏ chọn
            </button>
          </div>
        </div>
        <input
          type="search"
          className="h-9 rounded-lg border border-[#BBF7D0] bg-white px-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          placeholder="Tìm xã/phường hoặc quận/huyện…"
          disabled={!province || wards.loading}
          value={wardQuery}
          onChange={(event) => setWardQuery(event.target.value)}
        />
        <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-[#BBF7D0] bg-white p-2">
          {!province && (
            <p className="p-1 text-xs text-[#475569]">
              Chọn tỉnh/thành để tải danh sách xã/phường.
            </p>
          )}
          {province && wards.loading && (
            <p className="p-1 text-xs text-[#475569]">Đang tải xã/phường…</p>
          )}
          {province && !wards.loading && filteredWards.length === 0 && (
            <p className="p-1 text-xs text-[#475569]">Không có xã/phường phù hợp bộ lọc.</p>
          )}
          {province &&
            !wards.loading &&
            filteredWards.map((item) => (
              <label
                key={item.code}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs text-[#14532D] transition-colors hover:bg-[#F0FDF4]"
              >
                <input
                  type="checkbox"
                  checked={selectedSet.has(item.code)}
                  onChange={() => toggleWard(item.code)}
                  className="h-3.5 w-3.5 cursor-pointer accent-[#15803D]"
                />
                <span>{item.name}</span>
              </label>
            ))}
        </div>
        {province && !wards.loading && selectedWards.length === 0 && (
          <p className="text-xs font-semibold text-red-700">
            Cần chọn ít nhất 1 xã/phường phục vụ.
          </p>
        )}
      </div>

      {(provinces.error || wards.error) && (
        <p role="alert" className="text-xs font-semibold text-red-700">
          {provinces.error || wards.error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">
            Vận đơn tối đa mỗi ngày
          </span>
          <input
            name="capacity"
            type="number"
            min="1"
            max="10000"
            defaultValue={hub?.capacity_per_shift}
            required
            className={INPUT_CLASS}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">
            ETA chặng cuối (giờ)
          </span>
          <input
            name="eta"
            type="number"
            min="1"
            max="24"
            defaultValue={hub?.eta_hours}
            required
            className={INPUT_CLASS}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">Phí cơ bản (₫)</span>
          <input
            name="fee"
            type="number"
            min="0"
            defaultValue={hub?.fee}
            required
            className={INPUT_CLASS}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">Phụ phí lạnh (₫)</span>
          <input
            name="cold_surcharge"
            type="number"
            min="0"
            defaultValue={hub?.cold_surcharge || 0}
            required
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-4 pt-1">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#14532D]">
          <input
            name="cold"
            type="checkbox"
            defaultChecked={hub?.has_cold_storage}
            className="h-4 w-4 cursor-pointer accent-[#15803D]"
          />
          <Snowflake className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
          <span>Có kho lạnh</span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#14532D]">
          <input
            name="active"
            type="checkbox"
            defaultChecked={hub?.is_active ?? true}
            className="h-4 w-4 cursor-pointer accent-[#15803D]"
          />
          <span>Đang hoạt động</span>
        </label>
      </div>

      <div className="pt-1">
        <button
          type="submit"
          className="inline-flex min-h-10 w-fit cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!province || wards.loading || !selectedWards.length}
        >
          <Building2 className="h-4 w-4" aria-hidden="true" />
          <span>Lưu hub và vùng giao</span>
        </button>
      </div>
    </form>
  );
}

function CourierForm({ hubs, couriers, shipperAccounts, submit }) {
  const [courierId, setCourierId] = useState('');
  const courier = couriers.find((item) => item.user_id === courierId);
  const availableAccounts = shipperAccounts.filter((acc) => !acc.has_courier_profile);
  const formatCourierLabel = (item) =>
    item.full_name ? `${item.full_name} (${item.email || item.user_id})` : item.user_id;

  return (
    <div className="space-y-4">
      {couriers.length > 0 && (
        <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/50 p-2.5">
          {couriers.map((item) => {
            const shiftCfg = SHIFT_BADGE[item.status] || SHIFT_BADGE.off;
            const hubName = hubs.find((h) => h.id === item.hub_id)?.name || item.hub_id;
            return (
              <button
                key={item.user_id}
                type="button"
                onClick={() => setCourierId(item.user_id)}
                className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                  courierId === item.user_id
                    ? 'border border-[#15803D] bg-white shadow-xs'
                    : 'hover:bg-white/90'
                }`}
              >
                <div className="min-w-0">
                  <strong className="block truncate font-semibold text-[#14532D]">
                    {formatCourierLabel(item)}
                  </strong>
                  <span className="text-[11px] text-[#475569]">
                    {hubName} — {item.vehicle_type}
                  </span>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${shiftCfg.style}`}
                >
                  {shiftCfg.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <form
        className="grid gap-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          submit(courier?.user_id || form.get('user_id'), {
            hub_id: form.get('hub_id'),
            vehicle_type: form.get('vehicle'),
            status: form.get('status'),
          });
        }}
      >
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">Shipper</span>
          <select
            value={courierId}
            onChange={(e) => setCourierId(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">Thêm hoặc gán tài khoản shipper</option>
            {couriers.map((item) => (
              <option key={item.user_id} value={item.user_id}>
                {formatCourierLabel(item)}
              </option>
            ))}
          </select>
        </label>

        <div className="grid gap-3.5" key={courierId}>
          {!courier &&
            (availableAccounts.length > 0 ? (
              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">
                  Tài khoản có quyền SHIPPER
                </span>
                <select name="user_id" required defaultValue="" className={SELECT_CLASS}>
                  <option value="">Chọn tài khoản shipper</option>
                  {availableAccounts.map((acc) => (
                    <option key={acc.user_id} value={acc.user_id}>
                      {formatCourierLabel(acc)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">
                  ID hoặc tài khoản có quyền SHIPPER
                </span>
                <input
                  name="user_id"
                  required
                  maxLength={64}
                  placeholder="Nhập user_id có vai trò SHIPPER"
                  className={INPUT_CLASS}
                />
              </label>
            ))}

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="block text-xs font-semibold text-[#14532D]">Hub trực thuộc</span>
              <select
                name="hub_id"
                required
                defaultValue={courier?.hub_id || ''}
                className={SELECT_CLASS}
              >
                <option value="">Chọn hub</option>
                {hubs.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="block text-xs font-semibold text-[#14532D]">Phương tiện</span>
              <input
                name="vehicle"
                required
                maxLength={40}
                defaultValue={courier?.vehicle_type}
                placeholder="VD: Xe máy thùng lạnh"
                className={INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-xs font-semibold text-[#14532D]">
                Trạng thái ca làm
              </span>
              <select
                name="status"
                defaultValue={courier?.status || 'on_shift'}
                className={SELECT_CLASS}
              >
                <option value="on_shift">Trong ca</option>
                <option value="off">Ngoài ca</option>
                <option value="suspended">Tạm khóa</option>
              </select>
            </label>
          </div>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            className="inline-flex min-h-10 w-fit cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>Lưu shipper</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function ReconcileForm({ handovers, batches, submit }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      {/* Left: Reconcile Input Form (6 cols) */}
      <form
        className="grid gap-3.5 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/50 p-4 sm:p-5 lg:col-span-6"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const items = form
            .get('items')
            .trim()
            .split(/\r?\n/)
            .map((line) => {
              const [shipment_id, amount, fee] = line.split(',').map((value) => value.trim());
              return {
                shipment_id,
                amount: amount ? Number(amount) : NaN,
                fee: fee ? Number(fee) : 0,
              };
            });
          submit({ source: form.get('source'), period: form.get('period'), items });
        }}
      >
        <div>
          <strong className="block font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D]">
            Tạo bảng kê đối soát COD mới
          </strong>
          <p className="mt-0.5 text-xs text-[#475569]">
            Đối chiếu số tiền Shipper hoặc đơn vị vận chuyển nộp về với khoản phải thu trên vận đơn
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#14532D]">Nguồn tiền</span>
            <select name="source" className={SELECT_CLASS}>
              <option value="ghn">Giao Hàng Nhanh</option>
              <option value="demo">Mô phỏng</option>
              {handovers
                .filter((row) => row.status === 'submitted')
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.shift_date} — {row.courier_id} ({money(row.handed_over)})
                  </option>
                ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[#14532D]">Mã kỳ đối soát</span>
            <input
              name="period"
              required
              maxLength={80}
              placeholder="VD: COD-2026-W46"
              className={INPUT_CLASS}
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#14532D]">
            Mỗi dòng gồm ID vận đơn, số tiền thu hộ, phí thực thu
          </span>
          <textarea
            name="items"
            rows={4}
            placeholder="shp_...,150000,25000"
            required
            className="w-full rounded-xl border border-[#BBF7D0] bg-white p-3 font-mono text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          />
        </label>

        <div>
          <button
            type="submit"
            className="inline-flex min-h-10 w-fit cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
          >
            <Wallet className="h-4 w-4" aria-hidden="true" />
            <span>Đối soát và ghi nhận</span>
          </button>
        </div>
      </form>

      {/* Right: Handovers & Reconciled Batches (6 cols) */}
      <div className="space-y-4 lg:col-span-6">
        {handovers.length > 0 && (
          <details open className="space-y-3 rounded-2xl border border-[#BBF7D0] bg-white p-4">
            <summary className="cursor-pointer font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D]">
              Phiếu nộp tiền theo ca ({handovers.length})
            </summary>
            <ul className="mt-3 divide-y divide-[#DCFCE7]">
              {handovers.map((row) => {
                const isMatched = row.status === 'matched';
                return (
                  <li key={row.id} className="space-y-1 py-2.5 text-xs first:pt-1 last:pb-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-[#14532D]">
                        {row.shift_date} — {row.courier_id}
                      </strong>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          isMatched
                            ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#14532D]'
                            : 'border-amber-200 bg-amber-50 text-[#92400E]'
                        }`}
                      >
                        {isMatched ? 'Đã khớp' : 'Chờ đối soát'}
                      </span>
                    </div>
                    <p className="font-semibold tabular-nums text-[#475569]">
                      Thực nộp: {money(row.handed_over)} / Kỳ vọng: {money(row.expected_cod)}
                    </p>
                    <p className="break-all font-mono text-[11px] text-[#475569]">
                      {row.shipment_ids.join(', ')}
                    </p>
                  </li>
                );
              })}
            </ul>
          </details>
        )}

        <div className="space-y-3 rounded-2xl border border-[#BBF7D0] bg-white p-4">
          <strong className="block font-['Lora',Georgia,serif] text-sm font-bold text-[#14532D]">
            Lịch sử kỳ đối soát ({batches.length})
          </strong>
          {batches.length === 0 ? (
            <p className="text-xs text-[#475569]">Chưa có kỳ đối soát nào được ghi nhận.</p>
          ) : (
            <ul className="space-y-2">
              {batches.map((row) => {
                const isMatched = row.status === 'matched';
                return (
                  <li
                    key={row.id}
                    className="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/50 px-3.5 py-2.5 text-xs"
                  >
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold text-[#14532D]">
                        <span className="tabular-nums">
                          {row.period} — {money(row.total_cod)}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            isMatched
                              ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#14532D]'
                              : 'border-amber-300 bg-amber-50 text-[#92400E]'
                          }`}
                        >
                          {isMatched ? 'Đã khớp' : 'Có chênh lệch'}
                        </span>
                      </summary>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-[#475569]">
                        {row.details.map((item) => (
                          <li key={item.shipment_id} className="break-all">
                            <span className="font-mono font-semibold text-[#14532D]">
                              {item.shipment_id}
                            </span>{' '}
                            — Thu {money(item.amount)}/{money(item.expected_cod)} — Phí{' '}
                            {money(item.fee)}/{money(item.expected_fee)}
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminShipping() {
  const [status, setStatus] = useState('All');
  const [carrierCode, setCarrierCode] = useState('');
  const [page, setPage] = useState(1);
  const [results, setResults] = useState(null);
  const [hubs, setHubs] = useState([]);
  const [hubId, setHubId] = useState('');
  const [couriers, setCouriers] = useState([]);
  const [shipperAccounts, setShipperAccounts] = useState([]);
  const [handovers, setHandovers] = useState([]);
  const [batches, setBatches] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('shipments');
  const params = {
    status: status === 'All' ? undefined : status,
    carrier_code: carrierCode || undefined,
    page,
  };

  const fetchConfig = async () => {
    const [hub, courier, handover, batch] = await Promise.all([
      shippingAPI.hubs(),
      shippingAPI.couriers(),
      shippingAPI.handovers(),
      shippingAPI.remittances(true),
    ]);
    setHubs(hub.data.items || []);
    setCouriers(courier.data.items || []);
    setShipperAccounts(courier.data.shipper_accounts || []);
    setHandovers(handover.data.items || []);
    setBatches(batch.data.items || []);
  };

  useEffect(() => {
    fetchConfig().catch((err) => setError(shippingError(err, 'Không tải được cấu hình')));
  }, []);

  useEffect(() => {
    let active = true;
    shippingAPI
      .shipments({
        status: status === 'All' ? undefined : status,
        carrier_code: carrierCode || undefined,
        page,
      })
      .then(({ data }) => {
        if (active) setResults(data);
      })
      .catch((err) => {
        if (active) setError(shippingError(err, 'Không tải được vận đơn'));
      });
    return () => {
      active = false;
    };
  }, [status, carrierCode, page]);

  async function run(action, message, refresh) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      if (refresh) await refresh();
      setNotice(
        result?.data?.status === 'mismatch'
          ? 'Đã ghi nhận chênh lệch, khoản COD đang chờ xử lý.'
          : message
      );
    } catch (err) {
      setError(shippingError(err));
    } finally {
      setBusy(false);
    }
  }

  const refreshShipments = async () => setResults((await shippingAPI.shipments(params)).data);
  const onShiftCount = couriers.filter((c) => c.status === 'on_shift').length;

  const navTabs = [
    ['shipments', 'Vận đơn', results?.total ?? results?.items?.length ?? 0],
    ['fleet', 'Hub và shipper', `${hubs.length} Hub / ${couriers.length} Shipper`],
    ['remittances', 'Đối soát COD', batches.length],
  ];

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 pb-12 text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Cổng Quản trị viên / Điều phối Logistics 10 tỉnh
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Điều phối vận chuyển &amp; Hub giao nhận
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Quản lý luồng kiện hàng liên Hub, phân công đội ngũ Shipper trong ca và đối soát tiền thu hộ COD.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold tabular-nums text-[#15803D] shadow-xs">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{hubs.length} Hub hoạt động</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] px-3.5 py-2 text-xs font-semibold tabular-nums text-[#14532D]">
            <Users className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            <span>{onShiftCount} Shipper trong ca</span>
          </span>
        </div>
      </header>

      {/* Segmented Control Tabs */}
      <nav
        aria-label="Vận chuyển"
        className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-[#BBF7D0] bg-white p-1.5 shadow-xs"
      >
        {navTabs.map(([key, label, badge]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(key)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                active
                  ? 'bg-[#15803D] text-white shadow-xs'
                  : 'text-[#475569] hover:bg-[#F0FDF4] hover:text-[#14532D]'
              }`}
            >
              <span>{label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-[#F0FDF4] text-[#14532D]'
                }`}
              >
                {badge}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-3 text-xs font-semibold text-[#14532D]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      <fieldset disabled={busy} className="space-y-4">
        {/* TAB 1: SHIPMENTS */}
        {tab === 'shipments' && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-end gap-3">
                <label className="block min-w-[200px] space-y-1.5">
                  <span className="block text-xs font-semibold text-[#14532D]">Trạng thái</span>
                  <select
                    value={status}
                    onChange={(e) => {
                      setPage(1);
                      setStatus(e.target.value);
                    }}
                    className={SELECT_CLASS}
                  >
                    {Object.entries(filters).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block min-w-[200px] space-y-1.5">
                  <span className="block text-xs font-semibold text-[#14532D]">
                    Đơn vị vận chuyển
                  </span>
                  <select
                    value={carrierCode}
                    onChange={(e) => {
                      setPage(1);
                      setCarrierCode(e.target.value);
                    }}
                    className={SELECT_CLASS}
                  >
                    <option value="">Tất cả</option>
                    <option value="own_fleet">Đội giao AgriXanh</option>
                    <option value="ghn">GHN</option>
                    <option value="demo">Mô phỏng</option>
                  </select>
                </label>
              </div>

              <button
                type="button"
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-4 py-2 text-xs font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                onClick={() => run(refreshShipments, 'Đã làm mới')}
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Làm mới</span>
              </button>
            </div>

            {!results && !error && (
              <div
                className="rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]"
                role="status"
              >
                Đang tải vận đơn…
              </div>
            )}
            {results?.items.length === 0 && (
              <div className="rounded-2xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]">
                Chưa có vận đơn phù hợp.
              </div>
            )}

            <div className="space-y-3.5">
              {results?.items.map((row) => {
                const isOwnFleet = row.fulfillment_type === 'own_fleet';
                const isPickupStage = ['pending_pickup', 'picked_up'].includes(row.status);
                const isDestStage = [
                  'at_hub',
                  'assigned',
                  'delivery_failed',
                  'returning',
                ].includes(row.status);
                const canAssign = isOwnFleet && (isPickupStage || isDestStage);
                const requiredHubId = isPickupStage
                  ? row.source_hub_id || row.hub_id
                  : row.hub_id;
                const assignLabel = isPickupStage
                  ? 'Shipper Hub nguồn (lấy hàng)'
                  : 'Shipper Hub đích (giao hàng)';
                const eligibleCouriers = couriers.filter(
                  (c) => c.hub_id === requiredHubId && c.status === 'on_shift'
                );
                const canReceiveAtSource =
                  isOwnFleet &&
                  row.status === 'pending_pickup' &&
                  row.handover_method === 'dropoff';
                const canArriveDestHub =
                  isOwnFleet &&
                  row.status === 'in_transit' &&
                  row.source_hub_id &&
                  row.source_hub_id !== row.hub_id;
                const badgeStyle = SHIPMENT_BADGE[row.status] || SHIPMENT_BADGE.creating;

                return (
                  <article
                    key={row.id}
                    className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:flex-row lg:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-2.5">
                      {/* Header row */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          to={'/tracking/' + row.id}
                          className="break-all font-mono text-base font-bold text-[#15803D] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                        >
                          {row.tracking_code || row.id}
                        </Link>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeStyle}`}
                        >
                          {shipmentLabels[row.status] || row.status}
                        </span>
                        <span className="text-xs font-medium text-[#475569]">
                          {row.service_name}
                        </span>
                        <span className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#14532D]">
                          Thu hộ {money(row.cod_amount)}
                        </span>
                      </div>

                      <p className="break-all font-mono text-[11px] text-[#475569]">ID {row.id}</p>

                      {/* Own Fleet Hub Route & Courier Strip */}
                      {isOwnFleet && (
                        <div className="grid gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/50 p-3.5 text-xs sm:grid-cols-3">
                          <div>
                            <span className="block text-[11px] font-semibold text-[#475569]">
                              Tuyến luân chuyển Hub
                            </span>
                            {row.source_hub ? (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 font-semibold text-[#14532D]">
                                <span className="rounded border border-[#BBF7D0] bg-white px-2 py-0.5">
                                  {row.source_hub.name}
                                </span>
                                <ArrowRight
                                  className="h-3.5 w-3.5 shrink-0 text-[#15803D]"
                                  aria-hidden="true"
                                />
                                <span className="rounded border border-[#BBF7D0] bg-white px-2 py-0.5">
                                  {row.dest_hub?.name || row.hub_id}
                                </span>
                              </div>
                            ) : (
                              <p className="mt-1 font-semibold text-[#14532D]">
                                Hub {row.hub_id || 'Khu vực'}
                              </p>
                            )}
                          </div>

                          <div>
                            <span className="block text-[11px] font-semibold text-[#475569]">
                              Hình thức bàn giao
                            </span>
                            <p className="mt-1 flex items-center gap-1.5 font-semibold text-[#14532D]">
                              {row.handover_method === 'dropoff' ? (
                                <>
                                  <Building2
                                    className="h-3.5 w-3.5 shrink-0 text-[#A16207]"
                                    aria-hidden="true"
                                  />
                                  <span>Nhà vườn tự mang ra Hub</span>
                                </>
                              ) : (
                                <>
                                  <Truck
                                    className="h-3.5 w-3.5 shrink-0 text-[#15803D]"
                                    aria-hidden="true"
                                  />
                                  <span>Shipper lấy tận nơi</span>
                                </>
                              )}
                            </p>
                            {row.pickup_slot && row.handover_method !== 'dropoff' && (
                              <span className="mt-0.5 flex items-center gap-1 text-[11px] text-[#475569]">
                                <Clock className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                                <span>{row.pickup_slot}</span>
                              </span>
                            )}
                          </div>

                          <div>
                            <span className="block text-[11px] font-semibold text-[#475569]">
                              Shipper phụ trách
                            </span>
                            {row.assigned_courier ? (
                              <p className="mt-1 flex items-center gap-1.5 font-semibold text-[#15803D]">
                                <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {row.assigned_courier.full_name} — {row.assigned_courier.phone} (
                                  {row.assigned_courier.vehicle_type})
                                </span>
                              </p>
                            ) : (
                              <p className="mt-1 text-[#475569]">Chưa phân công</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Dispatch Actions */}
                    <div className="flex w-full flex-wrap items-end justify-end gap-2.5 lg:w-auto">
                      {canReceiveAtSource && (
                        <button
                          type="button"
                          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                          onClick={() =>
                            run(
                              () => shippingAPI.receiveAtSource(row.id),
                              'Đã xác nhận nhận kiện tại Hub nguồn',
                              refreshShipments
                            )
                          }
                        >
                          <PackageCheck className="h-4 w-4" aria-hidden="true" />
                          <span>Đã nhận kiện tại Hub nguồn</span>
                        </button>
                      )}

                      {canArriveDestHub && (
                        <button
                          type="button"
                          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                          onClick={() =>
                            run(
                              () => shippingAPI.arriveDestHub(row.id),
                              'Đã xác nhận kiện tới Hub đích',
                              refreshShipments
                            )
                          }
                        >
                          <Building2 className="h-4 w-4" aria-hidden="true" />
                          <span>Xác nhận đã tới Hub đích</span>
                        </button>
                      )}

                      {canAssign && (
                        <form
                          key={`${row.id}-${row.status}-${row.assigned_courier?.user_id || ''}`}
                          className="flex flex-wrap items-end gap-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const data = new FormData(event.currentTarget);
                            run(
                              () => shippingAPI.assign(row.id, data.get('courier')),
                              'Đã gán shipper',
                              refreshShipments
                            );
                          }}
                        >
                          <label className="block min-w-[230px] space-y-1">
                            <span className="block text-xs font-semibold text-[#14532D]">
                              {assignLabel}
                            </span>
                            <select
                              name="courier"
                              required
                              defaultValue={row.assigned_courier?.user_id || ''}
                              className={SELECT_CLASS}
                            >
                              <option value="">
                                {eligibleCouriers.length
                                  ? 'Chọn shipper trong ca'
                                  : 'Không có shipper đang trong ca tại hub này'}
                              </option>
                              {eligibleCouriers.map((c) => (
                                <option key={c.user_id} value={c.user_id}>
                                  {c.full_name
                                    ? `${c.full_name} (${c.vehicle_type} — ${c.email})`
                                    : c.user_id}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="submit"
                            className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={!eligibleCouriers.length}
                          >
                            Phân công
                          </button>
                        </form>
                      )}

                      {row.carrier_code === 'demo' &&
                        ![
                          'delivered',
                          'returned',
                          'cancelled',
                          'lost_or_damaged',
                          'creating',
                        ].includes(row.status) && (
                          <form
                            className="flex flex-wrap items-end gap-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              const data = new FormData(event.currentTarget);
                              run(
                                () => shippingAPI.demoStatus(row.id, data.get('status')),
                                'Đã cập nhật vận đơn mô phỏng',
                                refreshShipments
                              );
                            }}
                          >
                            <label className="block space-y-1">
                              <span className="block text-xs font-semibold text-[#14532D]">
                                Trạng thái mô phỏng
                              </span>
                              <select name="status" required className={SELECT_CLASS}>
                                {updateOptions.map((key) => (
                                  <option key={key} value={key}>
                                    {shipmentLabels[key]}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="submit"
                              className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
                            >
                              Cập nhật
                            </button>
                          </form>
                        )}
                    </div>
                  </article>
                );
              })}
            </div>

            {results?.total > 50 && (
              <nav aria-label="Trang vận đơn" className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  className="inline-flex min-h-9 cursor-pointer items-center rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Trước
                </button>
                <span className="text-xs font-semibold tabular-nums text-[#14532D]">
                  Trang {page} / {Math.ceil(results.total / 50)}
                </span>
                <button
                  type="button"
                  className="inline-flex min-h-9 cursor-pointer items-center rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={page * 50 >= results.total}
                  onClick={() => setPage(page + 1)}
                >
                  Sau
                </button>
              </nav>
            )}
          </>
        )}

        {/* TAB 2: HUB & SHIPPER FLEET */}
        {tab === 'fleet' && (
          <div className="grid items-start gap-5 lg:grid-cols-12">
            <section className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs lg:col-span-6">
              <div className="flex items-center gap-3 border-b border-[#DCFCE7] pb-3.5">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                    Hub và vùng phục vụ
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Cấu hình năng lực xử lý mỗi ca, kho lạnh và danh sách xã/phường phụ trách
                  </p>
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-[#14532D]">
                  Chọn Hub hiện có hoặc tạo mới
                </span>
                <select
                  value={hubId}
                  onChange={(e) => setHubId(e.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="">Thêm hub</option>
                  {hubs.map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.name}
                    </option>
                  ))}
                </select>
              </label>

              <HubForm
                key={hubId}
                hub={hubs.find((hub) => hub.id === hubId)}
                submit={(id, data) =>
                  run(
                    () => shippingAPI.saveHub(id, data),
                    'Đã lưu hub',
                    async () => {
                      await fetchConfig();
                      setHubId(id);
                    }
                  )
                }
              />
            </section>

            <div className="space-y-5 lg:col-span-6">
              <section className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                      <Users className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                        Quản lý shipper
                      </h2>
                      <p className="text-xs text-[#475569]">
                        Gán Hub, phương tiện chuyên chở và cập nhật trạng thái ca trực
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#14532D]">
                    {onShiftCount} trong ca
                  </span>
                </div>

                <CourierForm
                  hubs={hubs}
                  couriers={couriers}
                  shipperAccounts={shipperAccounts}
                  submit={(id, data) =>
                    run(() => shippingAPI.saveCourier(id, data), 'Đã lưu shipper', fetchConfig)
                  }
                />
              </section>

              <section className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
                <div className="flex items-center gap-3 border-b border-[#DCFCE7] pb-3.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                      Điểm lấy hàng và chặng đến hub
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Hỗ trợ nhà vườn gắn tọa độ kho với Hub tập kết khu vực
                    </p>
                  </div>
                </div>

                <PickupForm
                  hubs={hubs}
                  submit={(data, sellerId) =>
                    run(() => shippingAPI.savePickup(data, sellerId), 'Đã lưu điểm lấy hàng')
                  }
                />
              </section>

              <section className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
                <div className="flex items-center gap-3 border-b border-[#DCFCE7] pb-3.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-[#A16207]">
                    <Percent className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                      Ưu đãi cước toàn sàn
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Chính sách trợ giá cước giao nông sản áp dụng chung toàn sàn
                    </p>
                  </div>
                </div>

                <ShippingPolicyForm
                  submit={(data) => run(() => shippingAPI.policy(data), 'Đã lưu ưu đãi')}
                />
              </section>
            </div>
          </div>
        )}

        {/* TAB 3: COD RECONCILIATION */}
        {tab === 'remittances' && (
          <section className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-white p-5 shadow-xs">
            <div className="flex items-center gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-[#A16207]">
                <Wallet className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                  Đối soát tiền thu hộ COD
                </h2>
                <p className="text-xs text-[#475569]">
                  Kiểm tra phiếu nộp tiền theo ca của Shipper và quyết toán tiền COD về ví nhà vườn
                </p>
              </div>
            </div>

            <ReconcileForm
              handovers={handovers}
              batches={batches}
              submit={(data) =>
                run(
                  () => shippingAPI.reconcile(data),
                  'Khoản thu hộ đã đối soát',
                  fetchConfig
                )
              }
            />
          </section>
        )}
      </fieldset>
    </section>
  );
}
