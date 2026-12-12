import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import {
  LayoutGrid,
  UserCheck,
  TicketPercent,
  ShieldAlert,
  Newspaper,
  Wallet,
  Users,
  Package,
  Tags,
  ShoppingCart,
  Truck,
  Boxes,
  Sparkles,
  QrCode,
  LogOut,
  Menu,
  X,
  Bell,
  ChevronRight,
} from 'lucide-react';
import { getUser, clearAuth, hasRole } from '../store/authStore';
import { statsAPI } from '../services/api';
import AIChatbotWidget from '../components/AIChatbotWidget';
import toast from 'react-hot-toast';

export default function AdminLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingCounts, setPendingCounts] = useState({});
  const navigate = useNavigate();
  const user = getUser();
  const canSell = hasRole(user, 'SELLER');
  const isAdministrator = hasRole(user, 'ADMIN');

  useEffect(() => {
    let active = true;
    const fetchPendingCounts = async () => {
      try {
        const res = await statsAPI.pendingCounts();
        if (active && res?.data) {
          setPendingCounts(res.data);
        }
      } catch {
        // Silently ignore polling errors so navigation stays smooth
      }
    };

    fetchPendingCounts();
    const timer = window.setInterval(fetchPendingCounts, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const totalPending =
    Number(pendingCounts.seller_applications || 0) +
    Number(pendingCounts.reports || 0) +
    Number(pendingCounts.withdrawals || 0) +
    Number(pendingCounts.inventory_reviews || 0) +
    Number(pendingCounts.ai_disputes || 0);

  const handleLogout = () => {
    clearAuth();
    toast.success('Đã đăng xuất khỏi Bảng điều hành Quản trị');
    navigate('/login');
  };

  const navItems = [
    { to: '/admin', label: 'Tổng quan sàn', icon: LayoutGrid, end: true },
    {
      to: '/admin/seller-applications',
      label: 'Duyệt nhà vườn',
      icon: UserCheck,
      badgeKey: 'seller_applications',
    },
    { to: '/admin/coupons', label: 'Mã giảm giá', icon: TicketPercent },
    {
      to: '/admin/reports',
      label: 'Báo cáo vi phạm',
      icon: ShieldAlert,
      badgeKey: 'reports',
    },
    { to: '/admin/content', label: 'Nội dung và Tin tức', icon: Newspaper },
    {
      to: '/admin/finance',
      label: 'Đối soát và hoa hồng',
      icon: Wallet,
      badgeKey: 'withdrawals',
    },
    { to: '/admin/users', label: 'Quản lý người dùng', icon: Users },
    { to: '/admin/products', label: 'Nông sản', icon: Package },
    { to: '/admin/categories', label: 'Danh mục', icon: Tags },
    { to: '/admin/orders', label: 'Đơn hàng', icon: ShoppingCart },
    { to: '/admin/shipping', label: 'Vận chuyển', icon: Truck },
    {
      to: '/admin/inventory',
      label: 'Tồn kho',
      icon: Boxes,
      badgeKey: 'inventory_reviews',
    },
    {
      to: '/admin/ai-logs',
      label: 'Nhật ký AI Vision',
      icon: Sparkles,
      badgeKey: 'ai_disputes',
    },
    { to: '/admin/batches', label: 'Kiểm duyệt lô hàng', icon: QrCode },
  ];

  const getInitials = (name) => {
    if (!name) return 'AD';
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
            <small className="truncate">Điều hành hệ thống</small>
          </div>
        </Link>

        {/* Central Portal Switch */}
        <div className="portal-switch hidden sm:flex" role="navigation" aria-label="Chuyển phân hệ">
          <Link to="/" className="button">
            Khách hàng
          </Link>
          {canSell && (
            <Link to="/seller" className="button">
              Người bán
            </Link>
          )}
          {isAdministrator && (
            <Link to="/admin" aria-current="page" className="button active">
              Quản trị
            </Link>
          )}
        </div>

        {/* Right Actions */}
        <div className="top-actions">
          <button
            type="button"
            className="icon-button mobile-menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Đóng thanh bên quản trị' : 'Mở thanh bên quản trị'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="icon-button notice"
            onClick={() =>
              toast.success(
                totalPending > 0
                  ? `Hiện có ${totalPending} đầu việc đang chờ Admin xử lý`
                  : 'Hệ thống vận hành ổn định, không có việc tồn đọng'
              )
            }
            title={
              totalPending > 0
                ? `${totalPending} việc đang chờ xử lý`
                : 'Trạng thái hệ thống'
            }
            aria-label={
              totalPending > 0
                ? `${totalPending} việc đang chờ xử lý`
                : 'Kiểm tra trạng thái hệ thống'
            }
          >
            <Bell className="w-5 h-5" aria-hidden="true" />
            {totalPending > 0 && <i aria-hidden="true" />}
          </button>
          <div className="avatar">{getInitials(user?.full_name || 'Admin')}</div>
          <div className="user-name">
            <strong className="max-w-[140px] truncate">{user?.full_name || 'Quản trị viên'}</strong>
            <small>Quản trị viên hệ thống</small>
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
        <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Menu Quản trị">
          <div className="sidebar-label">Trung tâm Quản trị</div>

          {/* Mobile portal links */}
          <div className="grid grid-cols-2 gap-1.5 mb-4 sm:hidden">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="text-center py-2 text-xs font-semibold rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]"
            >
              Khách hàng
            </Link>
            {canSell && (
              <Link
                to="/seller"
                onClick={() => setMobileMenuOpen(false)}
                className="text-center py-2 text-xs font-semibold rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]"
              >
                Người bán
              </Link>
            )}
          </div>

          <nav>
            {navItems.map((item) => {
              const Icon = item.icon;
              const badgeCount = item.badgeKey ? Number(pendingCounts[item.badgeKey] || 0) : 0;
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
                  {badgeCount > 0 && (
                    <span
                      className="ml-auto mr-2 inline-flex min-w-[20px] h-5 items-center justify-center rounded-full bg-[#A16207] px-1.5 text-[11px] font-bold tabular-nums text-white shrink-0"
                      aria-label={`${badgeCount} mục chờ xử lý`}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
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
            <strong>Độ chính xác AI Vision</strong>
            <span>94.8% độ tin cậy mô hình</span>
            <div className="progress" aria-hidden="true">
              <i style={{ width: '95%' }} />
            </div>
            <Link
              to="/admin/ai-logs"
              onClick={() => setMobileMenuOpen(false)}
              className="button text-[#15803D] font-bold text-xs inline-flex items-center gap-1"
            >
              <span>Xem nhật ký AI</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="sidebar-foot">
            <div className="avatar small">{getInitials(user?.full_name || 'Admin')}</div>
            <div className="min-w-0">
              <strong className="truncate">{user?.full_name || 'Admin AgriXanh'}</strong>
              <small>Quản trị hệ thống</small>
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

      <AIChatbotWidget portalScope="admin" />
    </div>
  );
}
