import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Trash2,
  ShoppingBag,
  ShieldCheck,
  MapPin,
  Plus,
  Sparkles,
  X,
  Phone,
  Truck,
  Award,
  Medal,
  Crown,
  Gem,
  CreditCard,
  Ticket,
} from 'lucide-react';
import {
  getCart,
  saveCart,
  removeFromCart,
  clearCart,
  getUser,
} from '../store/authStore';
import { ordersAPI, loyaltyAPI, shippingAPI } from '../services/api';
import {
  AddressFields,
  LocationFields,
  SUPPORTED_PROVINCES_SUMMARY,
  SUPPORTED_PROVINCE_CODES,
  VN_PHONE_REGEX,
  isSupportedAddress,
  shippingError,
} from '../components/ShippingAddress';
import toast from 'react-hot-toast';

const TIER_BADGES = {
  bronze: { label: 'Đồng', icon: Award, accent: 'text-[#A16207]' },
  silver: { label: 'Bạc', icon: Medal, accent: 'text-slate-200' },
  gold: { label: 'Vàng', icon: Crown, accent: 'text-amber-300' },
  diamond: { label: 'Kim Cương', icon: Gem, accent: 'text-emerald-200' },
};

export default function Cart() {
  const navigate = useNavigate();
  const user = getUser();
  const [cart, setCart] = useState(getCart());
  const [submitting, setSubmitting] = useState(false);

  // Address book states
  const [addresses, setAddresses] = useState([]);
  const [selectedAddrId, setSelectedAddrId] = useState('');
  const [showAddAddressModal, setShowAddAddressModal] = useState(false);
  const [newAddr, setNewAddr] = useState({
    recipient_name: user?.full_name || '',
    phone: user?.phone || '',
    address_line: '',
    ward: '',
    district: '',
    province: '',
    province_code: '',
    ward_code: '',
    latitude: null,
    longitude: null,
    is_default: false,
  });

  // Manual fallback address if user has no address in book
  const [manualAddress, setManualAddress] = useState({
    recipient_name: user?.full_name || 'Khách hàng AgriXanh',
    phone: user?.phone || '',
    address_line: user?.address || '',
    province_code: '',
    ward_code: '',
    province: '',
    ward: '',
    district: '',
    latitude: null,
    longitude: null,
  });

  const [addressLocations, setAddressLocations] = useState({});
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState(null);
  const [pricedRequest, setPricedRequest] = useState('');

  // Loyalty states
  const [loyalty, setLoyalty] = useState(null);
  const [usePoints, setUsePoints] = useState(false);
  const [pointsToUse, setPointsToUse] = useState(0);

  // Payment & Note
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [note, setNote] = useState('');
  const [coupon, setCoupon] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // Preview calculation
  const [preview, setPreview] = useState({
    subtotal: 0,
    shipping_fee: 0,
    discount_amount: 0,
    points_used: 0,
    final_total: 0,
    available_points: 0,
    points_to_earn: 0,
    user_tier: 'bronze',
    is_free_shipping: false,
  });

  useEffect(() => {
    if (!showAddAddressModal) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowAddAddressModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAddAddressModal]);

  // 1. Fetch user address book & loyalty points
  useEffect(() => {
    let isMounted = true;
    const fetchUserData = async () => {
      try {
        const [addrRes, loyRes] = await Promise.allSettled([
          loyaltyAPI.listAddresses(),
          loyaltyAPI.getPoints(),
        ]);

        if (!isMounted) return;

        if (addrRes.status === 'fulfilled' && addrRes.value.data?.items?.length > 0) {
          const list = addrRes.value.data.items;
          setAddresses(list);
          const defaultOne = list.find((a) => a.is_default) || list[0];
          setSelectedAddrId(defaultOne.id || defaultOne._id);
        } else {
          setAddresses([]);
          setSelectedAddrId(null);
        }

        if (loyRes.status === 'fulfilled') {
          setLoyalty(loyRes.value.data);
        }
      } catch (err) {
        console.warn('Load user addresses/loyalty fallback:', err);
      }
    };

    fetchUserData();
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Fetch server-side preview calculation whenever cart or points selection changes
  const rawSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0),
    [cart]
  );

  const activeAddress = useMemo(() => {
    const saved = addresses.find((address) => address.id === selectedAddrId);
    return saved ? { ...saved, ...addressLocations[selectedAddrId] } : manualAddress;
  }, [addresses, selectedAddrId, manualAddress, addressLocations]);

  const isAddressSupported = isSupportedAddress(activeAddress);
  const isUnsupportedSavedAddress = Boolean(
    (addresses.length > 0 && selectedAddrId && !isAddressSupported) ||
      (activeAddress.province_code && !SUPPORTED_PROVINCE_CODES.has(activeAddress.province_code)) ||
      (!activeAddress.province_code && activeAddress.province)
  );

  const quotePayload = useMemo(
    () => ({
      items: cart,
      shipping_address: activeAddress,
      payment_method: paymentMethod,
    }),
    [cart, activeAddress, paymentMethod]
  );
  const quoteKey = JSON.stringify(quotePayload);
  const currentQuote = quote?.key === quoteKey ? quote : null;
  const quoteIds = currentQuote ? Object.values(currentQuote.selected) : [];
  const previewPayload = {
    ...quotePayload,
    shipping_quote_ids: quoteIds,
    coupon_code: couponCode || null,
    points_to_use: usePoints ? pointsToUse : 0,
  };
  const previewKey = JSON.stringify(previewPayload);
  const canCheckout = Boolean(
    isAddressSupported &&
      quoteIds.length &&
      !quoteLoading &&
      !previewError &&
      !previewLoading &&
      previewKey === pricedRequest
  );

  useEffect(() => {
    const payload = JSON.parse(previewKey);
    if (!payload.items.length) return;
    let isMounted = true;
    setPreviewLoading(true);
    setPreviewError('');
    ordersAPI
      .preview(payload)
      .then(({ data }) => {
        if (!isMounted) return;
        setPreview(data);
        setPricedRequest(previewKey);
      })
      .catch((error) => {
        if (isMounted) setPreviewError(shippingError(error, 'Không tính được tổng đơn hàng'));
      })
      .finally(() => {
        if (isMounted) setPreviewLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [previewKey]);

  const activeQuoteError = quoteError?.key === quoteKey ? quoteError.message : '';

  async function fetchQuotes() {
    if (quoteLoading) return;
    if (!isAddressSupported) {
      setQuoteError({
        key: quoteKey,
        message: 'Vui lòng chọn Tỉnh/thành và Phường/xã hợp lệ trong 10 tỉnh hỗ trợ.',
      });
      return;
    }
    const name = (activeAddress.recipient_name || '').trim();
    const phone = (activeAddress.phone || '').trim();
    const line = (activeAddress.address_line || '').trim();
    const errors = [];
    if (name.length < 2 || name.length > 100) {
      errors.push('Tên người nhận cần từ 2 đến 100 ký tự');
    }
    if (!VN_PHONE_REGEX.test(phone)) {
      errors.push('Số điện thoại không hợp lệ (cần 10 số bắt đầu bằng 0 hoặc +84, ví dụ: 0901234567)');
    }
    if (line.length < 5) {
      errors.push('Số nhà và tên đường cần từ 5 ký tự');
    }
    if (errors.length > 0) {
      setQuoteError({ key: quoteKey, message: errors.join('; ') });
      return;
    }
    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const { data } = await shippingAPI.quotes(quotePayload);
      setQuote({
        key: quoteKey,
        groups: data.groups,
        expiresAt: data.expires_at,
        selected: Object.fromEntries(
          data.groups.map((group) => [group.seller_id, group.options[0].id])
        ),
      });
    } catch (error) {
      setQuoteError({
        key: quoteKey,
        message: shippingError(error, 'Kiểm tra địa chỉ và thông tin nhận hàng'),
      });
    } finally {
      setQuoteLoading(false);
    }
  }

  // 3. Cart item helpers
  const updateQuantity = (productId, delta) => {
    const updated = cart
      .map((item) => {
        if (item.product_id === productId) {
          const newQty = item.quantity + delta;
          return newQty > 0 ? { ...item, quantity: newQty } : null;
        }
        return item;
      })
      .filter(Boolean);

    saveCart(updated);
    setCart(updated);
  };

  const handleRemove = (productId) => {
    const updated = removeFromCart(productId);
    setCart(updated);
    toast.success('Đã xóa nông sản khỏi giỏ hàng');
  };

  // 4. Quick Points Helper (Max 50% order value)
  const maxAllowedPoints = useMemo(() => {
    const maxByOrder = Math.floor((rawSubtotal * 0.5) / 100);
    const available = loyalty?.total_points || preview.available_points || 0;
    return Math.max(0, Math.min(available, maxByOrder));
  }, [rawSubtotal, loyalty, preview.available_points]);

  const handleApplyMaxPoints = () => {
    setUsePoints(true);
    setPointsToUse(maxAllowedPoints);
  };

  // 5. Add new address submit
  const handleAddNewAddress = async (e) => {
    e.preventDefault();
    if (!newAddr.recipient_name || !newAddr.phone || !newAddr.address_line) {
      toast.error('Vui lòng điền đầy đủ tên, số điện thoại và địa chỉ');
      return;
    }
    if (!newAddr.province_code || !newAddr.ward_code) {
      toast.error('Vui lòng chọn Tỉnh/thành và Xã/phường trong 10 tỉnh hỗ trợ');
      return;
    }

    try {
      const res = await loyaltyAPI.addAddress(newAddr);
      const added = res.data;
      setAddresses((prev) => [...prev, added]);
      setSelectedAddrId(added.id || added._id);
      toast.success('Đã thêm địa chỉ giao hàng mới');
      setShowAddAddressModal(false);
    } catch (err) {
      toast.error(shippingError(err, 'Không thể lưu địa chỉ. Kiểm tra số điện thoại và địa chỉ.'));
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!canCheckout || submitting) return;
    setSubmitting(true);
    try {
      const { data } = await ordersAPI.create({ ...previewPayload, note: note.trim() });
      clearCart();
      setCart([]);
      toast.success(
        data.order_count > 1
          ? `Đã đặt ${data.order_count} đơn cho các nhà vườn`
          : 'Đặt hàng thành công'
      );
      navigate('/account');
    } catch (error) {
      toast.error(shippingError(error, 'Không thể tạo đơn hàng'));
    } finally {
      setSubmitting(false);
    }
  };

  // Empty cart view
  if (cart.length === 0) {
    return (
      <div className="bg-[#F0FDF4] min-h-[70vh] flex items-center justify-center px-4 py-16 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
        <div className="max-w-md w-full bg-white border border-[#BBF7D0] rounded-2xl p-8 text-center shadow-xs">
          <div className="mx-auto mb-4 bg-[#F0FDF4] border border-[#BBF7D0] w-16 h-16 rounded-2xl flex items-center justify-center text-[#15803D]">
            <ShoppingBag className="w-8 h-8" aria-hidden="true" />
          </div>
          <h1 className="font-['Lora',Georgia,serif] mb-2 text-2xl font-bold text-[#14532D]">
            Giỏ hàng của bạn đang trống
          </h1>
          <p className="text-sm text-[#475569] mb-6 leading-relaxed">
            Hãy khám phá các nông sản tươi sạch chuẩn VietGAP đã qua kiểm định AI và bổ sung vào giỏ hàng.
          </p>
          <Link
            to="/products"
            className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white px-6 py-3 text-sm font-bold transition-colors"
          >
            <span>Khám phá nông sản tươi</span>
          </Link>
        </div>
      </div>
    );
  }

  const currentTierBadge = TIER_BADGES[preview.user_tier] || TIER_BADGES.bronze;
  const TierIcon = currentTierBadge.icon;

  return (
    <div className="bg-[#F0FDF4] text-[#14532D] font-['Raleway','Be_Vietnam_Pro',sans-serif] min-h-[75vh]">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-16">
        {/* Page Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-bold text-[#15803D]">Thanh toán đơn hàng</span>
            <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] mt-1">
              Hoàn tất đơn hàng nông sản
            </h1>
            <p className="text-sm text-[#475569] mt-1">
              Xác nhận giỏ hàng, chọn địa chỉ giao nhận, tính phí vận chuyển và thanh toán
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#BBF7D0] px-4 py-2 text-xs font-bold text-[#15803D] shadow-xs">
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>{cart.length} mặt hàng trong giỏ</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6 items-start">
          {/* LEFT COLUMN: CART + ADDRESS + SHIPPING QUOTES + PAYMENT */}
          <div className="space-y-6">
            {/* Step 1: Cart Items */}
            <section className="bg-white rounded-2xl border border-[#BBF7D0] p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between pb-4 border-b border-[#F0FDF4] mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#15803D] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                    Danh mục nông sản đã chọn
                  </h2>
                </div>
                <span className="text-xs font-semibold text-[#475569]">
                  {cart.length} sản phẩm
                </span>
              </div>

              <div className="divide-y divide-[#F0FDF4]">
                {cart.map((item) => (
                  <div
                    key={item.product_id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center gap-4"
                  >
                    <div className="flex items-center gap-3.5 flex-1 min-w-0">
                      <img
                        src={
                          item.image_url ||
                          'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=300'
                        }
                        alt={item.product_name}
                        className="w-16 h-16 rounded-xl object-cover border border-[#BBF7D0] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-sm text-[#14532D] truncate">
                          {item.product_name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] mt-0.5">
                          <span>
                            Đơn giá: {Number(item.unit_price).toLocaleString('vi-VN')} đ /{' '}
                            {item.unit || 'kg'}
                          </span>
                          {item.seller_id && (
                            <span className="text-[11px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] px-2 py-0.5 rounded-md font-semibold">
                              Nhà vườn:{' '}
                              {item.seller_id === 'user_seller_001'
                                ? 'Green Valley Farm'
                                : item.seller_id}
                            </span>
                          )}
                        </div>
                        <div className="inline-flex items-center gap-1 text-[11px] text-[#15803D] font-semibold mt-1">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Kiểm định AI đạt chuẩn VietGAP</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="flex items-center border border-[#BBF7D0] rounded-xl bg-[#F0FDF4] overflow-hidden">
                        <button
                          type="button"
                          aria-label={`Giảm số lượng ${item.product_name}`}
                          className="cursor-pointer px-3 py-1.5 text-sm font-bold text-[#14532D] hover:bg-[#DCFCE7] transition-colors"
                          onClick={() => updateQuantity(item.product_id, -1)}
                        >
                          −
                        </button>
                        <span className="px-3 text-xs font-bold text-[#14532D] tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tăng số lượng ${item.product_name}`}
                          className="cursor-pointer px-3 py-1.5 text-sm font-bold text-[#14532D] hover:bg-[#DCFCE7] transition-colors"
                          onClick={() => updateQuantity(item.product_id, 1)}
                        >
                          +
                        </button>
                      </div>

                      <div className="text-right min-w-[96px]">
                        <strong className="block text-sm text-[#15803D] font-extrabold tabular-nums">
                          {(item.quantity * item.unit_price).toLocaleString('vi-VN')} đ
                        </strong>
                        <button
                          type="button"
                          onClick={() => handleRemove(item.product_id)}
                          className="cursor-pointer text-[#DC2626] hover:underline text-xs mt-1 inline-flex items-center gap-1 font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Step 2: Shipping Address Book (10 Provinces) */}
            <section className="bg-white rounded-2xl border border-[#BBF7D0] p-5 sm:p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F0FDF4] mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#15803D] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                    Thông tin nhận hàng và sổ địa chỉ
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddAddressModal(true)}
                  className="cursor-pointer text-xs font-bold text-[#15803D] hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thêm địa chỉ mới</span>
                </button>
              </div>

              <div className="mb-4 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs text-[#14532D] leading-relaxed">
                <strong>Phạm vi giao hàng Đội giao AgriXanh (10 tỉnh thành):</strong>{' '}
                {SUPPORTED_PROVINCES_SUMMARY}.
              </div>

              {isUnsupportedSavedAddress && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#DC2626]"
                >
                  Địa chỉ này ngoài vùng hỗ trợ giao hàng (chỉ hỗ trợ 10 tỉnh/thành). Vui lòng chọn lại Tỉnh/thành và Xã/phường bên dưới hoặc thêm địa chỉ mới.
                </div>
              )}

              {addresses.length > 0 ? (
                <div className="space-y-3">
                  {addresses.map((addr) => {
                    const aId = addr.id || addr._id;
                    const isSelected = selectedAddrId === aId;
                    return (
                      <label
                        key={aId}
                        className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-[#15803D] bg-[#F0FDF4] ring-1 ring-[#15803D]'
                            : 'border-[#BBF7D0] hover:border-[#15803D] bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="shipping_address"
                          className="mt-1 accent-[#15803D] cursor-pointer"
                          checked={isSelected}
                          onChange={() => setSelectedAddrId(aId)}
                        />
                        <div className="flex-1 text-xs min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="font-bold text-sm text-[#14532D]">
                              {addr.recipient_name}
                            </span>
                            <span className="text-[#475569] inline-flex items-center gap-1 font-medium">
                              <Phone className="w-3 h-3" aria-hidden="true" />
                              <span>{addr.phone}</span>
                            </span>
                            {addr.is_default && (
                              <span className="text-[11px] bg-[#DCFCE7] text-[#15803D] font-bold px-2 py-0.5 rounded-full">
                                Mặc định
                              </span>
                            )}
                          </div>
                          <p className="text-[#475569] leading-relaxed">
                            {[addr.address_line, addr.ward, addr.district, addr.province]
                              .filter(Boolean)
                              .join(', ')}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <AddressFields value={manualAddress} onChange={setManualAddress} />
              )}

              {addresses.length > 0 && (
                <div className="mt-4">
                  <LocationFields
                    value={activeAddress}
                    onChange={(value) =>
                      setAddressLocations({
                        ...addressLocations,
                        [selectedAddrId]: value,
                      })
                    }
                  />
                </div>
              )}
            </section>

            {/* Step 3: Shipping Quotes */}
            <section className="bg-white rounded-2xl border border-[#BBF7D0] p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                    Dịch vụ giao hàng
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={quoteLoading || !isAddressSupported}
                  onClick={fetchQuotes}
                  className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] px-4 py-2 text-xs font-bold transition-colors"
                >
                  {quoteLoading
                    ? 'Đang tính phí...'
                    : currentQuote
                      ? 'Tính lại phí'
                      : 'Tính phí giao hàng'}
                </button>
              </div>

              {activeQuoteError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
                >
                  {activeQuoteError}
                </p>
              )}

              {currentQuote?.groups.map((group) => (
                <fieldset key={group.seller_id} className="grid gap-2">
                  <legend className="font-bold text-sm text-[#14532D] mb-2">
                    {group.seller_name}
                  </legend>
                  {group.options.map((option) => (
                    <label
                      key={option.id}
                      className="flex items-start gap-3 rounded-xl border border-[#BBF7D0] hover:border-[#15803D] p-3.5 cursor-pointer bg-[#F0FDF4]/50"
                    >
                      <input
                        className="mt-1 accent-[#15803D] cursor-pointer"
                        type="radio"
                        name={'quote-' + group.seller_id}
                        checked={currentQuote.selected[group.seller_id] === option.id}
                        onChange={() =>
                          setQuote({
                            ...currentQuote,
                            selected: { ...currentQuote.selected, [group.seller_id]: option.id },
                          })
                        }
                      />
                      <span className="grow text-xs">
                        <strong className="text-sm text-[#14532D]">{option.name}</strong>
                        <span className="block text-[#475569] mt-0.5">
                          Dự kiến {option.eta_hours} giờ
                          {option.fallback_eta_hours &&
                            ` · Dự phòng ${option.fallback_eta_hours} giờ`}
                        </span>
                      </span>
                      <strong className="text-sm font-extrabold text-[#15803D] tabular-nums">
                        {option.fee ? `${option.fee.toLocaleString('vi-VN')} đ` : 'Miễn phí'}
                      </strong>
                    </label>
                  ))}
                </fieldset>
              ))}

              {currentQuote && (
                <p className="text-xs text-[#475569]">
                  Báo giá có hiệu lực đến{' '}
                  {new Date(currentQuote.expiresAt).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  .
                </p>
              )}
            </section>

            {/* Step 4: Payment Method & Note */}
            <section className="bg-white rounded-2xl border border-[#BBF7D0] p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-2.5 pb-4 border-b border-[#F0FDF4] mb-4">
                <span className="w-6 h-6 rounded-full bg-[#15803D] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                  Phương thức thanh toán
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'cod',
                    title: 'Thanh toán khi nhận hàng (COD)',
                    desc: 'Trả tiền mặt trực tiếp cho shipper khi nhận nông sản',
                    badge: 'Phổ biến',
                  },
                  {
                    id: 'vnpay',
                    title: 'Cổng thanh toán VNPay',
                    desc: 'Ghi nhận phương thức VNPay cho đơn hàng',
                    badge: 'Thử nghiệm',
                  },
                  {
                    id: 'momo',
                    title: 'Ví điện tử MoMo',
                    desc: 'Ghi nhận phương thức MoMo cho đơn hàng',
                    badge: 'Thử nghiệm',
                  },
                  {
                    id: 'zalopay',
                    title: 'Ví ZaloPay',
                    desc: 'Ghi nhận phương thức ZaloPay cho đơn hàng',
                    badge: 'Thử nghiệm',
                  },
                  {
                    id: 'transfer',
                    title: 'Chuyển khoản ngân hàng',
                    desc: 'Đơn chờ xác nhận sau khi đối chiếu thanh toán',
                    badge: 'Chuyển khoản',
                  },
                ].map((m) => {
                  const isSelected = paymentMethod === m.id;
                  return (
                    <label
                      key={m.id}
                      className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-[#15803D] bg-[#F0FDF4] ring-1 ring-[#15803D]'
                          : 'border-[#BBF7D0] hover:border-[#15803D] bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment_method"
                        className="mt-1 accent-[#15803D] cursor-pointer"
                        checked={isSelected}
                        onChange={() => setPaymentMethod(m.id)}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <strong className="text-xs text-[#14532D] font-bold">{m.title}</strong>
                          <span className="text-[10px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] px-1.5 py-0.5 rounded font-bold shrink-0">
                            {m.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#475569] leading-relaxed">{m.desc}</p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="mt-4 pt-4 border-t border-[#F0FDF4]">
                <label
                  htmlFor="checkout-note"
                  className="block text-xs font-bold text-[#14532D] mb-1.5"
                >
                  Ghi chú giao hàng (nếu có)
                </label>
                <input
                  id="checkout-note"
                  type="text"
                  className="w-full text-xs p-3 rounded-xl border border-[#BBF7D0] bg-white text-[#14532D] placeholder:text-[#64748B] focus:outline-none focus:border-[#15803D]"
                  placeholder="Ví dụ: Gọi trước khi giao 15 phút, giao giờ hành chính..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: LOYALTY & ORDER SUMMARY */}
          <div className="space-y-6 lg:sticky lg:top-24">
            {/* Loyalty Points Card */}
            <div className="bg-[#14532D] rounded-2xl p-5 text-white shadow-md">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <TierIcon className={`w-5 h-5 ${currentTierBadge.accent}`} aria-hidden="true" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-white/80 block">
                      Hạng thành viên
                    </span>
                    <h3 className="font-['Lora',Georgia,serif] text-base font-bold text-white">
                      {currentTierBadge.label}
                    </h3>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-white/80 block">Điểm hiện có</span>
                  <strong className="text-lg font-extrabold text-[#86EFAC] tabular-nums">
                    {Number(loyalty?.total_points || preview.available_points).toLocaleString('vi-VN')}{' '}
                    điểm
                  </strong>
                </div>
              </div>

              <div className="bg-white/10 rounded-xl p-3.5 border border-white/15">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-white">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded accent-[#22C55E] cursor-pointer"
                      checked={usePoints}
                      onChange={(e) => {
                        setUsePoints(e.target.checked);
                        if (e.target.checked && pointsToUse === 0) {
                          setPointsToUse(Math.min(maxAllowedPoints, 100));
                        }
                      }}
                    />
                    <span>Dùng điểm tích lũy giảm tiền</span>
                  </label>
                  <span className="text-[11px] text-white/80">1 điểm = 100 đ</span>
                </div>

                {usePoints && (
                  <div className="mt-3 pt-3 border-t border-white/15">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-white/90">Số điểm sử dụng:</span>
                      <button
                        type="button"
                        onClick={handleApplyMaxPoints}
                        className="cursor-pointer text-[11px] font-bold text-[#86EFAC] hover:underline"
                      >
                        Dùng tối đa ({maxAllowedPoints} điểm)
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={maxAllowedPoints}
                        step={10}
                        aria-label="Số điểm tích lũy muốn dùng"
                        className="flex-1 bg-white/20 border border-white/30 text-white rounded-lg px-2.5 py-1.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#22C55E]"
                        value={pointsToUse}
                        onChange={(e) =>
                          setPointsToUse(
                            Math.min(maxAllowedPoints, Math.max(0, Number(e.target.value)))
                          )
                        }
                      />
                      <span className="text-xs font-extrabold text-[#86EFAC] shrink-0 tabular-nums">
                        - {(pointsToUse * 100).toLocaleString('vi-VN')} đ
                      </span>
                    </div>
                    <p className="text-[11px] text-white/80 mt-1.5">
                      Được dùng tối đa 50% giá trị nông sản trong đơn hàng.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Order Summary Card */}
            <div className="bg-white rounded-2xl border border-[#BBF7D0] p-6 shadow-xs">
              <div className="flex items-center gap-2 pb-3 border-b border-[#F0FDF4] mb-4">
                <CreditCard className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                <h3 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                  Tóm tắt đơn hàng
                </h3>
              </div>

              <div className="space-y-3 text-xs text-[#475569]">
                <div className="flex justify-between">
                  <span>Tạm tính nông sản ({cart.length} món)</span>
                  <span className="font-bold text-[#14532D] tabular-nums">
                    {preview.subtotal.toLocaleString('vi-VN')} đ
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span>Phí vận chuyển</span>
                  {!quoteIds.length ? (
                    <span className="text-[#A16207] font-semibold">Chờ báo giá</span>
                  ) : preview.is_free_shipping ? (
                    <span className="text-[#15803D] font-bold bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 rounded text-[11px]">
                      Miễn phí
                    </span>
                  ) : (
                    <span className="font-bold text-[#14532D] tabular-nums">
                      {preview.shipping_fee.toLocaleString('vi-VN')} đ
                    </span>
                  )}
                </div>

                {preview.discount_amount > 0 && (
                  <div className="flex justify-between items-center text-[#A16207] font-bold">
                    <span>Giảm giá</span>
                    <span className="tabular-nums">
                      - {preview.discount_amount.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                )}

                <div className="pt-2.5 border-t border-[#F0FDF4] flex justify-between items-center text-[#15803D] font-bold text-xs">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Điểm thưởng dự kiến tích lũy</span>
                  </span>
                  <span className="tabular-nums">+ {preview.points_to_earn} điểm</span>
                </div>
              </div>

              {/* Coupon */}
              <div className="mt-4 pt-4 border-t border-[#F0FDF4] space-y-2.5">
                <label
                  htmlFor="coupon-input"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]"
                >
                  <Ticket className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>Mã giảm giá</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="coupon-input"
                    value={coupon}
                    maxLength={40}
                    placeholder="Nhập mã giảm giá (nếu có)"
                    onChange={(event) => setCoupon(event.target.value)}
                    className="flex-1 min-w-0 rounded-xl border border-[#BBF7D0] bg-white px-3 py-2 text-xs text-[#14532D] focus:outline-none focus:border-[#15803D]"
                  />
                  <button
                    type="button"
                    onClick={() => setCouponCode(coupon.trim())}
                    className="cursor-pointer rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] px-3.5 py-2 text-xs font-bold transition-colors shrink-0"
                  >
                    Áp dụng mã
                  </button>
                </div>
                {couponCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoupon('');
                      setCouponCode('');
                    }}
                    className="cursor-pointer text-xs font-bold text-[#DC2626] hover:underline"
                  >
                    Bỏ mã ({couponCode})
                  </button>
                )}
                {previewError && (
                  <p role="alert" className="text-xs font-semibold text-[#DC2626]">
                    {previewError}
                  </p>
                )}
              </div>

              {/* Final Amount */}
              <div className="pt-4 mt-4 border-t-2 border-[#BBF7D0] flex items-baseline justify-between">
                <span className="text-xs font-bold text-[#475569]">
                  {quoteIds.length ? 'Tổng thanh toán' : 'Tạm tính'}
                </span>
                <strong className="text-2xl font-extrabold text-[#15803D] tabular-nums">
                  {preview.final_total.toLocaleString('vi-VN')} đ
                </strong>
              </div>

              {/* Checkout CTA */}
              <button
                type="button"
                disabled={submitting || !canCheckout}
                onClick={handleCheckout}
                className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 w-full mt-5 py-3.5 rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                {submitting ? 'Đang khởi tạo đơn hàng...' : 'Xác nhận đặt hàng ngay'}
              </button>

              {!quoteIds.length && (
                <p className="text-[11px] text-[#475569] text-center mt-2">
                  Vui lòng bấm “Tính phí giao hàng” trước khi đặt hàng.
                </p>
              )}

              <div className="mt-4 pt-4 border-t border-[#F0FDF4] flex items-center gap-2 text-xs text-[#475569]">
                <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                <span>
                  Cam kết 100% nông sản tươi sạch chuẩn nguồn gốc, đổi trả miễn phí trong 24h.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Add Address Modal */}
        {showAddAddressModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thêm địa chỉ giao nhận mới"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            onClick={() => setShowAddAddressModal(false)}
          >
            <div
              className="bg-white rounded-2xl border border-[#BBF7D0] shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-5 border-b border-[#F0FDF4] bg-[#F0FDF4]">
                <div className="flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#15803D]" aria-hidden="true" />
                  <h3 className="font-['Lora',Georgia,serif] font-bold text-[#14532D] text-base">
                    Thêm địa chỉ giao nhận mới
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddAddressModal(false)}
                  aria-label="Đóng cửa sổ thêm địa chỉ"
                  className="cursor-pointer p-1.5 rounded-lg hover:bg-white text-[#475569] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddNewAddress} className="p-5 space-y-3.5">
                <AddressFields value={newAddr} onChange={setNewAddr} />
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0FDF4]">
                  <button
                    type="button"
                    onClick={() => setShowAddAddressModal(false)}
                    className="cursor-pointer px-4 py-2 rounded-xl text-xs font-bold text-[#475569] hover:bg-[#F0FDF4]"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    className="cursor-pointer rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs py-2.5 px-5 font-bold transition-colors"
                  >
                    Lưu địa chỉ này
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
