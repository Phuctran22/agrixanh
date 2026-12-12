import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Percent,
  Snowflake,
  Truck,
  Wallet,
} from 'lucide-react';
import { productsAPI, shippingAPI } from '../../services/api';
import { AddressFields, shippingError } from '../../components/ShippingAddress';

const INBOUND_LABELS = {
  seller_dropoff: 'Nhà vườn tự chở ra Hub',
  linehaul: 'Xe tuyến cố định',
  carrier: 'Đơn vị vận chuyển thu gom',
  fleet_pickup: 'Đội xe AgriXanh đến lấy',
};

export function PickupForm({ initial, submit, hubs }) {
  const [address, setAddress] = useState(initial?.address || {});
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        submit(
          {
            address,
            hub_id: (hubs ? values.get('hub_id') : initial?.hub_id) || null,
            inbound_method:
              values.get('inbound_method') || initial?.inbound_method || 'seller_dropoff',
            inbound_hours: Number(values.get('inbound_hours') || initial?.inbound_hours || 0),
          },
          values.get('seller_id')
        );
      }}
    >
      {hubs && (
        <div>
          <label htmlFor="pickup-seller-id" className="block text-xs font-semibold text-[#14532D] mb-1.5">
            ID nhà vườn
          </label>
          <input
            id="pickup-seller-id"
            name="seller_id"
            required
            maxLength={64}
            placeholder="Nhập ID tài khoản nhà vườn (VD: user_seller_001)"
            className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
          />
        </div>
      )}

      <AddressFields value={address} onChange={setAddress} />

      {hubs && (
        <div className="grid gap-3 sm:grid-cols-3 pt-1">
          <div>
            <label htmlFor="pickup-hub" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Hub tiếp nhận
            </label>
            <select
              id="pickup-hub"
              name="hub_id"
              defaultValue={initial?.hub_id || ''}
              className="cursor-pointer w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-white text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
            >
              <option value="">Giao thẳng qua đơn vị vận chuyển</option>
              {hubs.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  {hub.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pickup-inbound" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Chặng đến hub
            </label>
            <select
              id="pickup-inbound"
              name="inbound_method"
              defaultValue={initial?.inbound_method || 'seller_dropoff'}
              className="cursor-pointer w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-white text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
            >
              <option value="seller_dropoff">Nhà vườn tự chở</option>
              <option value="linehaul">Xe tuyến</option>
              <option value="carrier">Đơn vị vận chuyển</option>
              <option value="fleet_pickup">Đội riêng đến lấy</option>
            </select>
          </div>

          <div>
            <label htmlFor="pickup-hours" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Thời gian đến hub (giờ)
            </label>
            <input
              id="pickup-hours"
              name="inbound_hours"
              type="number"
              min="0"
              max="72"
              defaultValue={initial?.inbound_hours || 0}
              required
              className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
            />
          </div>
        </div>
      )}

      <div className="pt-1">
        <button
          type="submit"
          className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors"
        >
          <MapPin className="w-4 h-4" aria-hidden="true" />
          Lưu điểm lấy hàng
        </button>
      </div>
    </form>
  );
}

export function ShippingPolicyForm({ submit }) {
  return (
    <form
      className="grid gap-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        submit({
          minimum_subtotal: Number(values.get('minimum_subtotal')),
          subsidy: Number(values.get('subsidy')),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="policy-min-subtotal" className="block text-xs font-semibold text-[#14532D] mb-1.5">
            Giá trị nông sản tối thiểu (₫)
          </label>
          <input
            id="policy-min-subtotal"
            name="minimum_subtotal"
            type="number"
            min="0"
            max="1000000000"
            placeholder="VD: 250000"
            required
            className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
          />
        </div>
        <div>
          <label htmlFor="policy-subsidy" className="block text-xs font-semibold text-[#14532D] mb-1.5">
            Hỗ trợ phí mỗi đơn (₫)
          </label>
          <input
            id="policy-subsidy"
            name="subsidy"
            type="number"
            min="0"
            max="1000000000"
            placeholder="VD: 25000"
            required
            className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
          />
        </div>
      </div>
      <p className="text-xs text-[#475569] leading-relaxed">
        Mức trợ giá cước sẽ tự động khấu trừ vào phí giao hàng khi khách đặt đạt giá trị tối thiểu.
      </p>
      <div>
        <button
          type="submit"
          className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#A16207] hover:bg-[#854D0E] text-white text-xs font-semibold transition-colors"
        >
          <Percent className="w-4 h-4" aria-hidden="true" />
          Lưu ưu đãi vận chuyển
        </button>
      </div>
    </form>
  );
}

const measurements = [
  ['weight_g', 'Khối lượng mỗi đơn vị (g)', 50000],
  ['length_cm', 'Dài (cm)', 200],
  ['width_cm', 'Rộng (cm)', 200],
  ['height_cm', 'Cao (cm)', 200],
  ['shelf_life_hours', 'Hạn sử dụng (giờ)', 8760],
];

function ProfileForm({ profile, submit }) {
  return (
    <form
      className="grid gap-3.5 pt-3 border-t border-[#DCFCE7]"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        submit({
          ...Object.fromEntries(measurements.map(([name]) => [name, Number(values.get(name))])),
          shipping_group: values.get('shipping_group'),
          requires_cold: values.has('requires_cold'),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {measurements.map(([name, label, max]) => (
          <div key={name}>
            <label htmlFor={`profile-${name}`} className="block text-xs font-semibold text-[#14532D] mb-1.5">
              {label}
            </label>
            <input
              id={`profile-${name}`}
              name={name}
              type="number"
              min="1"
              max={max}
              defaultValue={profile?.[name]}
              required
              className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
            />
          </div>
        ))}
        <div>
          <label htmlFor="profile-group" className="block text-xs font-semibold text-[#14532D] mb-1.5">
            Nhóm hàng bảo quản
          </label>
          <select
            id="profile-group"
            name="shipping_group"
            defaultValue={profile?.shipping_group || 'durable'}
            className="cursor-pointer w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-white text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
          >
            <option value="fresh">Tươi dễ hỏng</option>
            <option value="durable">Bền</option>
            <option value="dry">Khô</option>
          </select>
        </div>
      </div>

      <label className="flex gap-2.5 items-center rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs font-semibold text-[#14532D] cursor-pointer">
        <input
          name="requires_cold"
          type="checkbox"
          defaultChecked={profile?.requires_cold}
          className="cursor-pointer accent-[#15803D] w-4 h-4"
        />
        <Snowflake className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
        <span>Yêu cầu giữ lạnh (ưu tiên kho mát và thùng đá gel / cách nhiệt)</span>
      </label>

      <div>
        <button
          type="submit"
          className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors"
        >
          <Package className="w-4 h-4" aria-hidden="true" />
          Lưu quy cách đóng gói
        </button>
      </div>
    </form>
  );
}

export default function SellerShipping() {
  const [catalog, setCatalog] = useState([]);
  const [pickup, setPickup] = useState(undefined);
  const [productId, setProductId] = useState('');
  const [profile, setProfile] = useState(null);
  const [cod, setCod] = useState([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([productsAPI.manage(), shippingAPI.pickup(), shippingAPI.remittances(false)])
      .then(([products, origin, remittances]) => {
        setCatalog(products.data.items || []);
        setPickup(origin.data);
        setCod(remittances.data.items || []);
      })
      .catch((err) => setError(shippingError(err, 'Không tải được dữ liệu vận chuyển')));
  }, []);

  useEffect(() => {
    let active = true;
    if (productId) {
      shippingAPI
        .profile(productId)
        .then(({ data }) => {
          if (active) setProfile({ productId, data });
        })
        .catch((err) => {
          if (active) setError(shippingError(err, 'Không tải được quy cách'));
        });
    }
    return () => {
      active = false;
    };
  }, [productId]);

  async function run(action, message) {
    setNotice('');
    setError('');
    setBusy(true);
    try {
      await action();
      setNotice(message);
    } catch (err) {
      setError(shippingError(err));
    } finally {
      setBusy(false);
    }
  }

  const hasSavedPickup = Boolean(
    pickup?.address?.province_code || pickup?.address?.address_line || pickup?.address?.full_text
  );
  const matchedCodCount = cod.filter((item) => Boolean(item.remittance_id)).length;
  const totalCodAmount = cod.reduce((sum, item) => sum + Number(item.cod_amount || 0), 0);

  return (
    <section className="max-w-[1400px] mx-auto w-full space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D]">
      {/* Page Heading */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#BBF7D0]">
        <div>
          <h1 className="font-['Lora',serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            Cấu hình vận chuyển &amp; Đối soát COD
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Thiết lập tọa độ vườn lấy hàng trên bản đồ, định mức đóng gói lạnh, ưu đãi cước và theo dõi tiền thu hộ.
          </p>
        </div>

        <span
          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold self-start sm:self-auto ${
            hasSavedPickup
              ? 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]'
              : 'bg-amber-50 text-[#A16207] border-amber-200'
          }`}
        >
          {hasSavedPickup ? 'Điểm lấy hàng đã sẵn sàng' : 'Chưa lưu điểm lấy hàng'}
        </span>
      </header>

      {/* Status Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#BBF7D0] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">Điểm lấy hàng tại vườn</span>
            <span className="w-8 h-8 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center">
              <MapPin className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <strong className="font-['Lora',serif] text-xl font-bold text-[#14532D] block">
            {hasSavedPickup ? 'Đã lưu tọa độ' : 'Chưa thiết lập'}
          </strong>
          <p className="text-xs text-[#475569] truncate">
            {pickup?.address?.full_text ||
              pickup?.address?.address_line ||
              'Cần ghim vị trí để tính cước và điều phối Shipper'}
          </p>
        </div>

        <div className="rounded-xl border border-[#BBF7D0] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">Hub liên kết &amp; Bàn giao</span>
            <span className="w-8 h-8 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center">
              <Truck className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <strong className="font-['Lora',serif] text-xl font-bold text-[#14532D] block">
            {pickup?.hub_id ? `Hub ${pickup.hub_id}` : 'Tự động theo vùng'}
          </strong>
          <p className="text-xs text-[#475569]">
            {INBOUND_LABELS[pickup?.inbound_method] || 'Nhà vườn tự chở ra Hub'}
            {pickup?.inbound_hours ? ` (${pickup.inbound_hours} giờ tới Hub)` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-[#BBF7D0] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">
              Khoản COD đã giao ({cod.length})
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-[#A16207] grid place-items-center">
              <Wallet className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <strong className="font-['Lora',serif] text-xl font-bold text-[#15803D] block tabular-nums">
            {totalCodAmount.toLocaleString('vi-VN')} ₫
          </strong>
          <p className="text-xs text-[#475569]">
            {matchedCodCount} đã khớp, {cod.length - matchedCodCount} chờ đối soát
          </p>
        </div>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#86EFAC] bg-[#DCFCE7] px-4 py-3 text-xs font-semibold text-[#14532D]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#DC2626]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* 2-Column Operations Workspace */}
      <fieldset disabled={busy} className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left Column (6 cols): Pickup Address & Map */}
        <section className="lg:col-span-6 rounded-xl border border-[#BBF7D0] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-['Lora',serif] font-bold text-base text-[#14532D]">
                  Địa chỉ lấy hàng &amp; Bản đồ vườn
                </h2>
                <p className="text-xs text-[#475569]">
                  Tọa độ kho/vườn để Shipper Hub nguồn tới nhận nông sản
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${
                hasSavedPickup
                  ? 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]'
                  : 'bg-amber-50 text-[#A16207] border-amber-200'
              }`}
            >
              {hasSavedPickup ? 'Đã lưu' : 'Cần cấu hình'}
            </span>
          </div>

          {pickup === undefined ? (
            <p role="status" className="text-xs text-[#475569] py-8 text-center">
              Đang tải địa chỉ lấy hàng…
            </p>
          ) : (
            <PickupForm
              initial={pickup}
              submit={(data) =>
                run(
                  async () => setPickup((await shippingAPI.savePickup(data)).data),
                  'Đã lưu điểm lấy hàng'
                )
              }
            />
          )}
        </section>

        {/* Right Column (6 cols): Product Profile + Shipping Policy + COD */}
        <div className="lg:col-span-6 space-y-5">
          {/* Product Shipping Profile */}
          <section className="rounded-xl border border-[#BBF7D0] bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center shrink-0">
                  <Package className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-['Lora',serif] font-bold text-base text-[#14532D]">
                    Quy cách vận chuyển từng sản phẩm
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Khối lượng, kích thước thùng đóng gói và yêu cầu bảo quản lạnh theo mặt hàng
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] whitespace-nowrap">
                {catalog.length} sản phẩm
              </span>
            </div>

            <div>
              <label htmlFor="shipping-product-select" className="block text-xs font-semibold text-[#14532D] mb-1.5">
                Chọn nông sản cần thiết lập
              </label>
              <select
                id="shipping-product-select"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="cursor-pointer w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-white text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
              >
                <option value="">Chọn sản phẩm</option>
                {catalog.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </div>

            {!productId && (
              <p className="text-xs text-[#475569] bg-[#F0FDF4] border border-dashed border-[#BBF7D0] rounded-xl p-3.5">
                Chọn một sản phẩm phía trên để xem hoặc cập nhật khối lượng, kích thước thùng và hạn bảo quản.
              </p>
            )}

            {productId && profile?.productId === productId && (
              <ProfileForm
                key={productId}
                profile={profile.data}
                submit={(data) =>
                  run(() => shippingAPI.saveProfile(productId, data), 'Đã lưu quy cách vận chuyển')
                }
              />
            )}
          </section>

          {/* Shipping Subsidy Policy */}
          <section className="rounded-xl border border-[#BBF7D0] bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-[#A16207] grid place-items-center shrink-0">
                <Percent className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-['Lora',serif] font-bold text-base text-[#14532D]">
                  Ưu đãi cước vận chuyển
                </h2>
                <p className="text-xs text-[#475569]">
                  Tài trợ phí giao tươi để tăng tỷ lệ chốt đơn cho khách mua sỉ và lẻ
                </p>
              </div>
            </div>

            <ShippingPolicyForm
              submit={(data) => run(() => shippingAPI.policy(data), 'Đã lưu ưu đãi vận chuyển')}
            />
          </section>

          {/* COD Reconciliation */}
          <section className="rounded-xl border border-[#BBF7D0] bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center shrink-0">
                  <Wallet className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-['Lora',serif] font-bold text-base text-[#14532D]">
                    Đối soát tiền thu hộ COD
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Danh sách các đơn thu hộ đã giao thành công và trạng thái kết chuyển
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] whitespace-nowrap">
                {cod.length} khoản thu
              </span>
            </div>

            {cod.length ? (
              <ul className="divide-y divide-[#DCFCE7]">
                {cod.map((item) => {
                  const isReconciled = Boolean(item.remittance_id);
                  return (
                    <li
                      key={item.id}
                      className="py-3 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <strong className="font-mono text-[#14532D] block break-all">
                          Đơn #{item.order_id}
                        </strong>
                        <span className="text-xs text-[#475569]">
                          Mã vận đơn: {item.tracking_code || item.id}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <strong className="font-['Lora',serif] text-sm font-bold text-[#14532D] tabular-nums">
                          {Number(item.cod_amount || 0).toLocaleString('vi-VN')} ₫
                        </strong>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${
                            isReconciled
                              ? 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]'
                              : 'bg-amber-50 text-[#A16207] border-amber-200'
                          }`}
                        >
                          {isReconciled ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                              Đã khớp
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              Chờ đối soát
                            </>
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4] p-5 text-center text-xs text-[#475569]">
                Chưa có vận đơn thu hộ đã giao. Khi Shipper giao đơn COD hoàn tất, khoản thu sẽ hiển thị tại đây.
              </div>
            )}
          </section>
        </div>
      </fieldset>
    </section>
  );
}
