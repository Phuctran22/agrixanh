import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Sparkles,
  ShieldCheck,
  Truck,
  QrCode,
  Lock,
  Mail,
  User,
  Sprout,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { authAPI } from '../services/api';
import { setAuth } from '../store/authStore';
import toast from 'react-hot-toast';

function extractErrorMessage(err, fallback) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item?.msg).filter(Boolean).join(', ') || fallback;
  }
  return fallback;
}

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const redirectByRole = (user) => {
    if (user.role === 'admin') navigate('/admin');
    else if (user.role === 'seller') navigate('/seller');
    else if (user.role === 'shipper') navigate('/courier');
    else navigate('/');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Vui lòng nhập đầy đủ email và mật khẩu để đăng nhập.');
      return;
    }

    setLoading(true);
    try {
      const res = await authAPI.login({ email: trimmedEmail, password });
      setAuth(res.data.access_token, res.data.user);
      toast.success('Đăng nhập thành công');
      redirectByRole(res.data.user);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Email hoặc mật khẩu chưa chính xác. Vui lòng kiểm tra lại.');
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (emailVal, passVal) => {
    setEmail(emailVal);
    setPassword(passVal);
    setErrorMessage('');
    setLoading(true);
    try {
      const res = await authAPI.login({ email: emailVal, password: passVal });
      setAuth(res.data.access_token, res.data.user);
      toast.success(`Đăng nhập thành công: ${res.data.user.full_name}`);
      redirectByRole(res.data.user);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Đăng nhập nhanh thất bại');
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
          {/* Organic decorative leaf contour & blob */}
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
              <Sparkles className="w-3.5 h-3.5 text-[#BBF7D0]" aria-hidden="true" />
              <span>Nông sản sạch giám định AI Vision</span>
            </div>

            <h1 className="font-serif-heading text-3xl font-bold leading-snug text-white">
              Từ nhà vườn cao nguyên tới bàn ăn gia đình Việt
            </h1>

            <p className="text-sm text-[#DCFCE7] mt-3.5 leading-relaxed">
              Đăng nhập để đặt mua nông sản thu hoạch trong ngày, theo dõi lộ trình đội giao 10 tỉnh thành và vận hành gian hàng nhà vườn.
            </p>
          </div>

          <div className="relative z-10 space-y-3 my-7">
            <div className="flex items-start gap-3 bg-white/10 border border-white/15 rounded-2xl p-3.5 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-xl bg-[#22C55E]/25 border border-[#BBF7D0]/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#DCFCE7]" aria-hidden="true" />
              </div>
              <div>
                <strong className="text-xs font-bold block text-white">Chấm điểm độ tươi AI 98%</strong>
                <span className="text-[11.5px] text-[#DCFCE7]/90 leading-snug block mt-0.5">
                  Phân hạng Hạng 1 và Hạng 2 minh bạch theo ngoại quan
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-white/10 border border-white/15 rounded-2xl p-3.5 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-xl bg-[#22C55E]/25 border border-[#BBF7D0]/30 flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4 text-[#DCFCE7]" aria-hidden="true" />
              </div>
              <div>
                <strong className="text-xs font-bold block text-white">Truy xuất QR 4 góc</strong>
                <span className="text-[11.5px] text-[#DCFCE7]/90 leading-snug block mt-0.5">
                  Đối chiếu nhật ký thu hoạch và chứng nhận VietGAP
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-white/10 border border-white/15 rounded-2xl p-3.5 backdrop-blur-xs">
              <div className="w-8 h-8 rounded-xl bg-[#A16207]/50 border border-[#FDE68A]/35 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-[#FEF3C7]" aria-hidden="true" />
              </div>
              <div>
                <strong className="text-xs font-bold block text-white">Đội giao AgriXanh 10 Tỉnh Thành</strong>
                <span className="text-[11.5px] text-[#DCFCE7]/90 leading-snug block mt-0.5">
                  Vận chuyển lạnh giữ trọn độ giòn ngọt tự nhiên
                </span>
              </div>
            </div>
          </div>

          <div className="relative z-10 text-xs text-[#BBF7D0] pt-4 border-t border-white/15 flex items-center justify-between gap-2">
            <span>Vùng trồng liên kết: Đà Lạt, Mộc Châu, Đồng Tháp</span>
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

            <h2 className="title text-2xl sm:text-[28px]">Đăng nhập tài khoản</h2>
            <p className="text-sm text-[#475569] mt-1.5">
              Truy cập giỏ hàng nông sản sạch, đơn hàng và kênh quản lý nhà vườn.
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

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="field !mb-0">
              <label htmlFor="login-email" className="flex items-center gap-1.5 text-xs font-bold text-[#14532D] mb-2">
                <Mail className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Địa chỉ Email</span>
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@agrixanh.vn"
                autoComplete="email"
              />
            </div>

            <div className="field !mb-0">
              <label
                htmlFor="login-password"
                className="flex items-center gap-1.5 text-xs font-bold text-[#14532D] mb-2"
              >
                <Lock className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Mật khẩu</span>
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu của bạn"
                  autoComplete="current-password"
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
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <Link to="/forgot-password" className="font-bold text-[#15803D] hover:underline">
                Quên mật khẩu?
              </Link>
              <span className="text-[#475569] inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Phiên đăng nhập bảo mật JWT</span>
              </span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="button accent w-full mt-2 !h-12 !text-sm font-bold"
            >
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-[#475569]">
            Chưa có tài khoản AgriXanh?{' '}
            <Link to="/register" className="font-bold text-[#15803D] hover:underline">
              Đăng ký tài khoản mới
            </Link>
          </div>

          {/* 1-Click Quick Demo Logins (No emojis — Lucide SVG icons) */}
          <div className="mt-6 pt-5 border-t border-[#BBF7D0]/80 text-xs">
            <p className="font-bold text-[#14532D] mb-3 text-center">
              Đăng nhập nhanh 1-Click thử nghiệm theo vai trò:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleQuickLogin('customer@agrixanh.vn', 'customer123')}
                className="button px-3 py-2.5 bg-[#F0FDF4] text-[#14532D] font-bold text-xs rounded-xl border border-[#BBF7D0] hover:bg-[#DCFCE7] hover:border-[#15803D] justify-center"
              >
                <User className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                <span>Khách mua</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleQuickLogin('seller@agrixanh.vn', 'seller123')}
                className="button px-3 py-2.5 bg-[#F0FDF4] text-[#14532D] font-bold text-xs rounded-xl border border-[#BBF7D0] hover:bg-[#DCFCE7] hover:border-[#15803D] justify-center"
              >
                <Sprout className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                <span>Người bán</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleQuickLogin('admin@agrixanh.vn', 'admin123')}
                className="button px-3 py-2.5 bg-[#FEF3C7]/60 text-[#78350F] font-bold text-xs rounded-xl border border-[#FDE68A] hover:bg-[#FEF3C7] hover:border-[#A16207] justify-center"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#A16207] shrink-0" aria-hidden="true" />
                <span>Quản trị</span>
              </button>
            </div>
            <p className="text-[11px] text-center text-[#475569] mt-3">
              Mật khẩu demo: <code className="font-semibold text-[#14532D]">customer123</code>,{' '}
              <code className="font-semibold text-[#14532D]">seller123</code>,{' '}
              <code className="font-semibold text-[#14532D]">admin123</code>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
