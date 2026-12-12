import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  Store,
  Sparkles,
  TicketPercent,
  Wallet,
  MessageSquare,
  Package,
  ShoppingCart,
  Truck,
  Boxes,
  QrCode,
  LogOut,
  Menu,
  X,
  Bell,
  ChevronRight,
} from 'lucide-react';
import { getUser, clearAuth, hasRole } from '../store/authStore';
import { communityAPI } from '../services/api';
import AIChatbotWidget from '../components/AIChatbotWidget';
import toast from 'react-hot-toast';

export default function SellerLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const navigate = useNavigate();
  const user = getUser();
  const canSell = hasRole(user, 'SELLER');
  const isAdministrator = hasRole(user, 'ADMIN');

  useEffect(() => {
    if (!user || !canSell) return undefined;
    let active = true;
    const fetchUnread = () => {
      communityAPI
        .unreadMessages()
        .then(({ data }) => {
          if (active) setUnreadMessages(Number(data?.unread_count || 0));
        })
        .catch(() => {});
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 15000);
    window.addEventListener('agrixanh-messages-read', fetchUnread);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('agrixanh-messages-read', fetchUnread);
    };
  }, [user, canSell]);

  const handleLogout = () => {
    clearAuth();
    toast.success('Đã đăng xuất khỏi Kênh Người bán');
    navigate('/login');
  };

  const navItems = [
    { to: '/seller', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/seller/ai-evaluate', label: 'Đăng bán và AI', icon: PlusCircle },
    { to: '/seller/profile', label: 'Hồ sơ nhà vườn', icon: Store },
    { to: '/seller/ai-history', label: 'Kết quả AI', icon: Sparkles },
    { to: '/seller/coupons', label: 'Mã giảm giá', icon: TicketPercent },
    { to: '/seller/finance', label: 'Đối soát', icon: Wallet },
    { to: '/messages', label: 'Tin nhắn', icon: MessageSquare },
    { to: '/seller/products', label: 'Nông sản', icon: Package },
    { to: '/seller/orders', label: 'Đơn hàng', icon: ShoppingCart },
    { to: '/seller/shipping', label: 'Vận chuyển', icon: Truck },
    { to: '/seller/inventory', label: 'Tồn kho', icon: Boxes },
    { to: '/seller/batches', label: 'Lô hàng QR', icon: QrCode },
  ];

  const getInitials = (name) => {
    if (!name) return 'NV';
    return name
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  return (
    <div className="app bg-[#F0FDF4] text-[#14532D] min-h-screen overflow-x-clip">
      <header className="topbar">
        <Link to="/" className="brand">
          <img src="/brand/agrixanh-mark.svg" alt="" width="42" height="42" className="logo" aria-hidden="true" />
          <div className="min-w-0">
            <strong>AgriXanh</strong>
            <small className="truncate">Kênh nhà vườn đối tác</small>
          </div>
        </Link>

        {/* Central Portal Switch */}
        <div className="portal-switch hidden sm:flex" role="navigation" aria-label="Chuyển phân hệ">
          <Link to="/" className="button">
            Khách hàng
          </Link>
          {canSell && (
            <Link to="/seller" aria-current="page" className="button active">
              Người bán
            </Link>
          )}
          {isAdministrator && (
            <Link to="/admin" className="button">
              Quản trị
            </Link>
          )}
        </div>

        {/* Actions */}
        <div className="top-actions">
          <button
            type="button"
            className="icon-button mobile-menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Đóng thanh bên người bán' : 'Mở thanh bên người bán'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
          <Link
            to="/seller/orders"
            className="icon-button notice"
            title="Thông báo đơn mới"
            aria-label="Thông báo đơn mới"
          >
            <Bell className="w-5 h-5" aria-hidden="true" />
            <i aria-hidden="true" />
          </Link>
          <div className="avatar">{getInitials(user?.full_name)}</div>
          <div className="user-name">
            <strong className="max-w-[140px] truncate">{user?.full_name || 'Nhà vườn AgriXanh'}</strong>
            <small>Kênh Người bán</small>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="icon-button text-[#DC2626] hover:bg-red-50 hover:border-red-200 ml-1"
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="app-body">
        <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Menu Kênh Người bán">
          <div className="sidebar-label">Quản lý nhà vườn</div>

          {/* Mobile portal links */}
          <div className="grid grid-cols-2 gap-1.5 mb-4 sm:hidden">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="text-center py-2 text-xs font-semibold rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]"
            >
              Khách hàng
            </Link>
            {isAdministrator && (
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="text-center py-2 text-xs font-semibold rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]"
              >
                Quản trị
              </Link>
            )}
          </div>

          <nav>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) => `nav-item ${isActive ? 'selected' : ''}`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.to === '/messages' && unreadMessages > 0 && (
                    <span
                      aria-label={`${unreadMessages} tin nhắn chưa đọc`}
                      className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#A16207] text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums"
                    >
                      {unreadMessages > 99 ? '99+' : unreadMessages}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="sidebar-card">
            <div className="mini-ai" aria-hidden="true">
              <Sparkles className="w-4 h-4 text-[#15803D]" />
            </div>
            <strong>Lượt giám định AI tháng này</strong>
            <span>142 / 200 ảnh nông sản</span>
            <div className="progress" aria-hidden="true">
              <i style={{ width: '71%' }} />
            </div>
            <Link
              to="/seller/ai-evaluate"
              onClick={() => setMobileMenuOpen(false)}
              className="button text-[#15803D] font-bold text-xs inline-flex items-center gap-1"
            >
              <span>Thẩm định lô mới</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="sidebar-foot">
            <div className="avatar small">{getInitials(user?.full_name)}</div>
            <div className="min-w-0">
              <strong className="truncate">{user?.full_name || 'Nhà vườn AgriXanh'}</strong>
              <small>Nhà vườn đối tác</small>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="icon-button !w-8 !h-8 text-[#475569] hover:text-[#DC2626] hover:bg-red-50"
              title="Đăng xuất"
              aria-label="Đăng xuất"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </aside>

        {mobileMenuOpen && (
          <div className="scrim" onClick={() => setMobileMenuOpen(false)} aria-hidden="true" />
        )}

        <main className="p-4 sm:p-6 lg:p-8 min-w-0">
          <Outlet />
        </main>
      </div>

      <AIChatbotWidget portalScope="seller" />
    </div>
  );
}
