import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Sparkles,
  User,
  Mail,
  Phone,
  Lock,
  Store,
  ShieldCheck,
  Sprout,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { authAPI } from '../services/api';
import toast from 'react-hot-toast';

function extractErrorMessage(err, fallback) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item?.msg).filter(Boolean).join(', ') || fallback;
  }
  return fallback;
}

export default function Register() {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    full_name: '',
    phone: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const fullName = formData.full_name.trim();
    const email = formData.email.trim();
    const phone = formData.phone.trim();
    const password = formData.password;

    if (!fullName) {
      setErrorMessage('Vui lòng nhập họ và tên của bạn.');
      return;
    }
    if (!email) {
      setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Mật khẩu cần tối thiểu 8 ký tự để bảo vệ tài khoản.');
      return;
    }
    if (phone && !/^[0-9+\s()-]{9,15}$/.test(phone)) {
      setErrorMessage('Số điện thoại chưa đúng định dạng (9 đến 15 chữ số).');
      return;
    }

    setLoading(true);
    try {
      await authAPI.register({
        full_name: fullName,
        email,
        phone,
        password,
      });
      toast.success('Đăng ký thành công! Vui lòng đăng nhập.');
      navigate('/login');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Đăng ký thất bại. Vui lòng thử lại.');
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="content flex items-center justify-center py-8 md:py-12">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#BBF7D0] rounded-[24px] overflow-hidden shadow-xl agx-reveal">
        {/* Left Botanical Story Panel */}
        <div className="hidden lg:flex lg:col-span-5 bg-gradient-to-br from-[#14532D] via-[#15803D] to-[#166534] text-white p-8 xl:p-9 flex-col justify-between relative overflow-hidden">
          <div
            aria-hidden="true"
            className="agx-organic-blob absolute -top-14 -right-14 w-56 h-56 bg-[#22C55E]/20 blur-xl"
          />
          <div
            aria-hidden="true"
            className="agx-organic-blob absolute -bottom-20 -left-16 w-64 h-64 bg-[#A16207]/25 blur-2xl"
          />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 bg-white/15 border border-[#BBF7D0]/30 px-3.5 py-1.5 rounded-full text-xs font-semibold mb-6">
              <Sprout className="w-3.5 h-3.5 text-[#BBF7D0]" aria-hidden="true" />
              <span>Thành viên AgriXanh</span>
            </div>

            <h1 className="font-serif-heading text-3xl font-bold leading-snug text-white">
              Đồng hành cùng nền nông nghiệp xanh bền vững
            </h1>

            <p className="text-sm text-[#DCFCE7] mt-3.5 leading-relaxed">
              Tạo tài khoản miễn phí để đặt mua nông sản VietGAP tận gốc, tích điểm thành viên và đăng ký mở gian hàng nhà vườn trên toàn quốc.
            </p>
          </div>

          <div className="relative z-10 space-y-3 my-7">
            <div className="flex items-start gap-3 bg-white/10 border border-white/15 rounded-2xl p-3.5 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-xl bg-[#22C55E]/25 border border-[#BBF7D0]/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#DCFCE7]" aria-hidden="true" />
              </div>
              <div>
                <strong className="text-xs font-bold block text-white">Mua sắm nông sản minh bạch</strong>
                <span className="text-[11.5px] text-[#DCFCE7]/90 leading-snug block mt-0.5">
                  Xem trọn vẹn báo cáo giám định ngoại quan AI Vision và nguồn gốc vườn
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-white/10 border border-white/15 rounded-2xl p-3.5 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-xl bg-[#22C55E]/25 border border-[#BBF7D0]/30 flex items-center justify-center shrink-0">
                <Store className="w-4 h-4 text-[#DCFCE7]" aria-hidden="true" />
              </div>
              <div>
                <strong className="text-xs font-bold block text-white">Mở rộng kênh tiêu thụ nhà vườn</strong>
                <span className="text-[11.5px] text-[#DCFCE7]/90 leading-snug block mt-0.5">
                  Gửi hồ sơ đăng ký bán hàng ngay sau khi kích hoạt tài khoản
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-white/10 border border-white/15 rounded-2xl p-3.5 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-xl bg-[#A16207]/50 border border-[#FDE68A]/35 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[#FEF3C7]" aria-hidden="true" />
              </div>
              <div>
                <strong className="text-xs font-bold block text-white">Đặc quyền tích điểm Loyalty</strong>
                <span className="text-[11.5px] text-[#DCFCE7]/90 leading-snug block mt-0.5">
                  Nhận ưu đãi vận chuyển và voucher mùa vụ theo hạng thành viên
                </span>
              </div>
            </div>
          </div>

          <div className="relative z-10 text-xs text-[#BBF7D0] pt-4 border-t border-white/15">
            100% nông sản được kiểm định chất lượng trước khi lên sàn
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-9 lg:p-10">
          <div className="text-center lg:text-left mb-6">
            <div className="flex items-center justify-center lg:justify-start gap-3 mb-4">
              <img src="/brand/agrixanh-mark.svg" alt="" width="42" height="42" className="logo" aria-hidden="true" />
              <div className="text-left">
                <strong className="font-serif-heading text-lg font-bold text-[#14532D] block leading-none">
                  AgriXanh
                </strong>
                <small className="text-xs text-[#475569]">Sàn nông sản sạch Việt Nam</small>
              </div>
            </div>

            <h2 className="title text-2xl sm:text-[28px]">Đăng ký thành viên</h2>
            <p className="text-sm text-[#475569] mt-1.5">
              Điền thông tin bên dưới để tham gia hệ sinh thái nông sản sạch AgriXanh.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-[#DC2626] text-xs font-semibold flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="field !mb-0">
              <label
                htmlFor="reg-fullname"
                className="flex items-center gap-1.5 text-xs font-bold text-[#14532D] mb-2"
              >
                <User className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Họ và tên</span>
              </label>
              <input
                id="reg-fullname"
                type="text"
                name="full_name"
                required
                value={formData.full_name}
                onChange={handleChange}
                placeholder="Nguyễn Văn An"
                autoComplete="name"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="field !mb-0">
                <label
                  htmlFor="reg-email"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#14532D] mb-2"
                >
                  <Mail className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>Địa chỉ Email</span>
                </label>
                <input
                  id="reg-email"
                  type="email"
                  name="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="an@example.com"
                  autoComplete="email"
                />
              </div>

              <div className="field !mb-0">
                <label
                  htmlFor="reg-phone"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#14532D] mb-2"
                >
                  <Phone className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>Số điện thoại</span>
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="0912345678"
                  autoComplete="tel"
                />
              </div>
            </div>

            <div className="field !mb-0">
              <label
                htmlFor="reg-password"
                className="flex items-center gap-1.5 text-xs font-bold text-[#14532D] mb-2"
              >
                <Lock className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Mật khẩu</span>
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  minLength={8}
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Tối thiểu 8 ký tự"
                  autoComplete="new-password"
                  aria-describedby="reg-password-hint"
                  className="!pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#475569] hover:text-[#15803D] hover:bg-[#F0FDF4] transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p id="reg-password-hint" className="text-[11px] text-[#475569] mt-1.5 mb-0">
                Mật khẩu cần từ 8 ký tự trở lên để đảm bảo an toàn tài khoản.
              </p>
            </div>

            <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-3.5 text-xs text-[#14532D] flex items-start gap-2.5">
              <Store className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="m-0 leading-relaxed">
                Sau khi đăng nhập, bạn có thể gửi hồ sơ mở gian hàng nhà vườn trong mục Đăng ký bán hàng.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="button accent w-full mt-2 !h-12 !text-sm font-bold"
            >
              {loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-[#475569]">
            Đã có tài khoản AgriXanh?{' '}
            <Link to="/login" className="font-bold text-[#15803D] hover:underline">
              Đăng nhập ngay
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
