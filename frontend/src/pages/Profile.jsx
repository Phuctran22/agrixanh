import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Check,
  Truck,
  User,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  AlertTriangle,
  RotateCcw,
  MapPin,
} from 'lucide-react';
import { getUser, setAuth, clearAuth } from '../store/authStore';
import { ordersAPI, authAPI } from '../services/api';
import { shippingError } from '../components/ShippingAddress';
import toast from 'react-hot-toast';

const ORDER_STEPS = [
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'confirmed', label: 'Chờ chuẩn bị' },
  { key: 'picking', label: 'Chờ lấy hàng' },
  { key: 'shipping', label: 'Đang vận chuyển' },
  { key: 'delivered', label: 'Giao thành công' },
];

const ORDER_STEP_INDEX = {
  pending: 0,
  confirmed: 1,
  picking: 2,
  shipping: 3,
  delivered: 4,
};

const ORDER_STATUS_LABEL = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  picking: 'Đang chuẩn bị',
  shipping: 'Đang vận chuyển',
  delivered: 'Giao thành công',
  cancelled: 'Đã hủy',
  returned: 'Hoàn trả',
};

export default function Profile() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(getUser());
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [activeTab, setActiveTab] = useState('orders');
  const [profileError, setProfileError] = useState('');

  const [fullName, setFullName] = useState(currentUser?.full_name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [address, setAddress] = useState(currentUser?.address || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const fetchOrders = async () => {
    setLoadingOrders(true);
    try {
      const res = await ordersAPI.getAll({
        customer_id: currentUser?.id || undefined,
        per_page: 30,
      });
      if (Array.isArray(res.data?.items)) {
        setOrders(res.data.items);
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.warn('API error fetching orders:', err);
      setOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileError('');
    try {
      const res = await authAPI.updateProfile({
        full_name: fullName,
        phone,
        address,
      });
      const token = localStorage.getItem('agrixanh_token');
      setAuth(token, res.data);
      setCurrentUser(res.data);
      toast.success('Cập nhật thông tin thành công');
    } catch (err) {
      const msg = shippingError(err, 'Không thể cập nhật thông tin hồ sơ');
      setProfileError(msg);
      toast.error(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelOrder = async (orderId) => {
    if (!window.confirm('Xác nhận hủy đơn hàng này?')) return;
    try {
      const { data } = await ordersAPI.cancel(orderId);
      toast.success(
        data.request_status === 'pending'
          ? 'Đã gửi yêu cầu hủy cho nhà vườn'
          : 'Đã hủy đơn và hoàn tồn kho'
      );
      fetchOrders();
    } catch (err) {
      toast.error(shippingError(err, 'Không thể hủy đơn hàng lúc này'));
    }
  };

  const handleRequestReturn = async (orderId) => {
    const reason = window.prompt('Nhập lý do đổi trả hoặc hoàn tiền');
    if (!reason?.trim()) return;
    try {
      await ordersAPI.requestReturn(orderId, reason.trim());
      toast.success('Đã gửi yêu cầu đổi trả');
    } catch (err) {
      toast.error(shippingError(err, 'Không gửi được yêu cầu đổi trả'));
    }
  };

  const handleLogout = () => {
    clearAuth();
    toast.success('Đã đăng xuất tài khoản');
    navigate('/login');
  };

  return (
    <div className="bg-[#F0FDF4] text-[#14532D] font-['Raleway','Be_Vietnam_Pro',sans-serif] min-h-[75vh]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {/* Page Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-bold text-[#15803D]">Tài khoản và đơn hàng</span>
            <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] mt-1">
              Theo dõi đơn hàng và hồ sơ
            </h1>
            <p className="text-sm text-[#475569] mt-1">
              Hành trình nông sản tươi ngon từ vườn đến tận cửa nhà bạn
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#BBF7D0] p-1"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'orders'}
              onClick={() => setActiveTab('orders')}
              className={`cursor-pointer px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'orders'
                  ? 'bg-[#15803D] text-white'
                  : 'text-[#475569] hover:text-[#14532D]'
              }`}
            >
              Đơn hàng ({orders.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'info'}
              onClick={() => setActiveTab('info')}
              className={`cursor-pointer px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'info'
                  ? 'bg-[#15803D] text-white'
                  : 'text-[#475569] hover:text-[#14532D]'
              }`}
            >
              Hồ sơ cá nhân
            </button>
          </div>
        </div>

        {activeTab === 'orders' ? (
          loadingOrders ? (
            <div
              role="status"
              className="bg-white rounded-2xl border border-[#BBF7D0] p-10 text-center text-sm text-[#475569]"
            >
              Đang tải đơn hàng...
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#BBF7D0] p-10 text-center shadow-xs">
              <div className="w-14 h-14 rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center mx-auto mb-3">
                <ShoppingBag className="w-7 h-7" aria-hidden="true" />
              </div>
              <h2 className="font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D]">
                Bạn chưa có đơn hàng nào
              </h2>
              <p className="text-sm text-[#475569] mt-1.5 mb-5">
                Khám phá nông sản sạch đã kiểm định AI và đặt hàng ngay hôm nay.
              </p>
              <Link
                to="/products"
                className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white px-5 py-2.5 text-xs font-bold transition-colors"
              >
                Khám phá nông sản
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              {orders.map((o) => {
                const status = o.order_status || 'pending';
                const currentStep = ORDER_STEP_INDEX[status] ?? 0;
                const canCancel = ['pending', 'confirmed', 'picking'].includes(status);

                return (
                  <div
                    key={o.id}
                    className="bg-white rounded-2xl border border-[#BBF7D0] p-5 sm:p-6 shadow-xs space-y-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0FDF4] pb-4">
                      <div>
                        <span className="text-xs font-bold text-[#475569] block">
                          Mã đơn hàng #{o.id ? String(o.id).slice(0, 8).toUpperCase() : 'AGX'}
                        </span>
                        <strong className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D] mt-0.5 block">
                          {Number(o.total_amount || 0).toLocaleString('vi-VN')} đ
                        </strong>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-bold ${
                          status === 'cancelled'
                            ? 'bg-red-50 text-[#DC2626] border-red-200'
                            : 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                        }`}
                      >
                        {ORDER_STATUS_LABEL[status] || status}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-3.5">
                      <div className="flex -space-x-2 shrink-0">
                        {o.items?.slice(0, 3).map((it, idx) => (
                          <img
                            key={idx}
                            src={
                              it.image_url ||
                              'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=200'
                            }
                            alt={it.product_name}
                            className="w-12 h-12 object-cover rounded-lg border-2 border-white"
                          />
                        ))}
                      </div>
                      <div className="min-w-0">
                        <strong className="block text-sm text-[#14532D] truncate">
                          {o.items?.length || 1} nông sản tươi ngon
                        </strong>
                        <span className="block text-xs text-[#475569] mt-0.5">
                          {o.farm_name || 'Nhà vườn AgriXanh'} ·{' '}
                          {o.created_at
                            ? new Date(o.created_at).toLocaleDateString('vi-VN')
                            : 'Hôm nay'}
                        </span>
                      </div>
                    </div>

                    {/* 5-Stage Stepper */}
                    {status === 'cancelled' || status === 'returned' ? (
                      <div
                        role={status === 'cancelled' ? 'alert' : undefined}
                        className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-center gap-2 text-xs font-semibold text-[#DC2626]"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {status === 'cancelled'
                            ? 'Đơn hàng đã được hủy.'
                            : 'Đơn hàng đã được hoàn trả.'}
                        </span>
                      </div>
                    ) : (
                      <div className="relative flex items-center justify-between gap-1 py-2">
                        <div className="absolute left-0 top-5 h-1 bg-[#DCFCE7] w-full z-0" />
                        <div
                          className="absolute left-0 top-5 h-1 bg-[#15803D] z-0 transition-all duration-500"
                          style={{
                            width: `${(currentStep / (ORDER_STEPS.length - 1)) * 100}%`,
                          }}
                        />
                        {ORDER_STEPS.map((step, idx) => {
                          const done = idx <= currentStep;
                          return (
                            <div
                              key={step.key}
                              className="relative z-10 flex flex-col items-center text-center"
                            >
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                  done
                                    ? 'bg-[#15803D] text-white ring-4 ring-[#F0FDF4]'
                                    : 'bg-white border-2 border-[#BBF7D0] text-[#475569]'
                                }`}
                              >
                                {done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : idx + 1}
                              </div>
                              <span
                                className={`text-[10px] mt-1.5 font-bold max-w-[74px] leading-tight ${
                                  done ? 'text-[#14532D]' : 'text-[#64748B]'
                                }`}
                              >
                                {step.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F0FDF4]">
                      {o.shipment_id && (
                        <Link
                          to={`/tracking/${o.shipment_id}`}
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] px-3.5 py-2 text-xs font-bold transition-colors"
                        >
                          <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Theo dõi vận đơn</span>
                        </Link>
                      )}
                      {status === 'delivered' && (
                        <button
                          type="button"
                          onClick={() => handleRequestReturn(o.id)}
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white hover:bg-[#F0FDF4] text-[#14532D] px-3.5 py-2 text-xs font-bold transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Đổi trả</span>
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(o.id)}
                          className="cursor-pointer rounded-xl border border-red-200 text-[#DC2626] hover:bg-red-50 px-3.5 py-2 text-xs font-bold transition-colors"
                        >
                          Hủy đơn
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#BBF7D0] p-6 shadow-xs">
              <div className="flex items-center gap-3 pb-4 border-b border-[#F0FDF4] mb-5">
                <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                    Thông tin người dùng
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Cập nhật họ tên, số điện thoại và địa chỉ giao hàng mặc định
                  </p>
                </div>
              </div>

              {profileError && (
                <p
                  role="alert"
                  className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
                >
                  {profileError}
                </p>
              )}

              <form onSubmit={handleUpdateProfile} className="space-y-4">
                <label className="block">
                  <span className="block text-xs font-bold text-[#14532D] mb-1.5">Họ và tên</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-bold text-[#14532D] mb-1.5">
                    Email đăng nhập
                  </span>
                  <input
                    type="email"
                    disabled
                    value={currentUser?.email || ''}
                    className="w-full rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-sm text-[#475569] cursor-not-allowed"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-bold text-[#14532D] mb-1.5">
                    Số điện thoại
                  </span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-bold text-[#14532D] mb-1.5">
                    Địa chỉ giao hàng mặc định
                  </span>
                  <textarea
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="cursor-pointer rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-5 py-2.5 text-sm font-bold transition-colors disabled:opacity-50"
                  >
                    {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                  <Link
                    to="/account?tab=addresses"
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] px-4 py-2 text-xs font-bold transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Quản lý sổ địa chỉ 10 tỉnh</span>
                  </Link>
                </div>
              </form>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#BBF7D0] p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-3 pb-4 border-b border-[#F0FDF4]">
                <div className="w-10 h-10 rounded-xl bg-[#15803D] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                    Đặc quyền thành viên AgriXanh
                  </h2>
                  <p className="text-xs text-[#475569]">Chứng thực nông sản an toàn</p>
                </div>
              </div>

              <div className="space-y-3 text-xs font-semibold text-[#14532D]">
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>100% nông sản có hồ sơ kiểm định hình ảnh AI</span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Hoàn tiền 100% nếu nông sản không đạt độ tươi cam kết</span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Hỗ trợ đổi trả trong vòng 24 giờ sau khi giao nhận</span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#F0FDF4] space-y-2.5">
                <Link
                  to="/account?tab=loyalty"
                  className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] hover:bg-[#DCFCE7] text-[#15803D] py-2.5 text-xs font-bold transition-colors"
                >
                  <span>Xem hạng thành viên và điểm thưởng</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 text-[#DC2626] hover:bg-red-50 py-2.5 text-xs font-bold transition-colors"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Đăng xuất tài khoản</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
