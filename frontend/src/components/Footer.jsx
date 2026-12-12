import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, Mail, Phone, QrCode, ShieldCheck, Sparkles, Store } from 'lucide-react';
import { getUser, hasRole } from '../store/authStore';

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  const [user, setUser] = useState(getUser);
  const canSell = hasRole(user, 'SELLER');

  useEffect(() => {
    const sync = () => setUser(getUser());
    window.addEventListener('agrixanh-auth', sync);
    return () => window.removeEventListener('agrixanh-auth', sync);
  }, []);

  return (
    <footer className="store-footer">
      <div className="store-container">
        <div className="store-footer-intro">
          <div><span>Cùng AgriXanh</span><h2>Chọn thực phẩm lành, nuôi dưỡng sống xanh.</h2></div>
          <Link to="/products">Khám phá nông sản <Store size={18} aria-hidden="true" /></Link>
        </div>

        <div className="store-footer-grid">
          <div className="store-footer-about">
            <Link to="/" className="store-brand" aria-label="AgriXanh — Trang chủ">
              <img src="/brand/agrixanh-mark.svg" width="44" height="44" alt="" />
              <span><strong>AgriXanh</strong><small>Nông sản sạch Việt Nam</small></span>
            </Link>
            <p>Kết nối nhà vườn Việt với bữa ăn gia đình. Khám phá nông sản theo mùa, thông tin nguồn gốc và kết quả đánh giá chất lượng trên từng lô hàng.</p>
            <div className="store-footer-values"><span><Sparkles size={15} aria-hidden="true" />AI Vision</span><span><QrCode size={15} aria-hidden="true" />Truy xuất nguồn gốc</span></div>
          </div>

          <nav aria-label="Khám phá AgriXanh">
            <h3>Khám phá</h3>
            <Link to="/products">Tất cả nông sản</Link>
            <Link to="/products?category=Rau%20c%E1%BB%A7">Rau củ tươi</Link>
            <Link to="/products?category=Tr%C3%A1i%20c%C3%A2y">Trái cây theo mùa</Link>
            <Link to="/news">Tin tức & câu chuyện nhà vườn</Link>
          </nav>

          <nav aria-label="Đồng hành cùng AgriXanh">
            <h3>Đồng hành</h3>
            {!user && <><Link to="/register">Tạo tài khoản</Link><Link to="/login">Đăng nhập</Link></>}
            {user && <Link to="/account">Tài khoản của bạn</Link>}
            {hasRole(user, 'BUYER') && <Link to="/profile">Đơn hàng của bạn</Link>}
            {(!user || (hasRole(user, 'BUYER') && !canSell)) && <Link to={user ? '/sell' : '/login'}>Trở thành nhà vườn</Link>}
            {canSell && <><Link to="/seller">Kênh nhà vườn</Link><Link to="/seller/ai-evaluate">Kiểm định nông sản AI</Link></>}
            {hasRole(user, 'ADMIN') && <Link to="/admin">Trung tâm quản trị</Link>}
            {hasRole(user, 'SHIPPER') && <Link to="/courier">Nhiệm vụ giao hàng</Link>}
          </nav>

          <div className="store-footer-contact">
            <h3>Kết nối với AgriXanh</h3>
            <a href="mailto:support@agrixanh.vn"><Mail size={17} aria-hidden="true" /><span>support@agrixanh.vn</span></a>
            <a href="tel:19006886"><Phone size={17} aria-hidden="true" /><span><strong>1900 6886</strong><small>Hỗ trợ từ 06:00 đến 21:00</small></span></a>
            <p><ShieldCheck size={18} aria-hidden="true" /><span>Nguồn gốc rõ ràng.<br />An tâm trong từng lựa chọn.</span></p>
          </div>
        </div>

        <div className="store-footer-bottom">
          <p>© {CURRENT_YEAR} AgriXanh. Kết nối nông sản Việt.</p>
          <a href="#main-content" className="store-back-top">Về đầu trang <ArrowUp size={16} aria-hidden="true" /></a>
        </div>
      </div>
    </footer>
  );
}
