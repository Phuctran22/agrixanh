import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, ChevronDown, Heart, KeyRound, Leaf, LogOut, Menu, MessageSquare,
  Search, ShoppingBag, Sparkles, Store, Truck, UserRound, Users, X,
} from 'lucide-react';
import { clearAuth, getCart, getUser, hasRole } from '../store/authStore';
import { communityAPI } from '../services/api';
import toast from 'react-hot-toast';

export default function Navbar() {
  const [user, setUser] = useState(getUser);
  const [cartCount, setCartCount] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [openPanel, setOpenPanel] = useState(null);
  const [query, setQuery] = useState('');
  const headerRef = useRef(null);
  const accountButtonRef = useRef(null);
  const menuButtonRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const panel = openPanel?.path === location.pathname ? openPanel.name : null;
  const canBuy = hasRole(user, 'BUYER');
  const canSell = hasRole(user, 'SELLER');
  const canDeliver = hasRole(user, 'SHIPPER');
  const isAdmin = hasRole(user, 'ADMIN');
  const unread = user && (canBuy || canSell) ? unreadMessages : 0;

  useEffect(() => {
    const sync = () => setUser(getUser());
    window.addEventListener('agrixanh-auth', sync);
    return () => window.removeEventListener('agrixanh-auth', sync);
  }, []);

  useEffect(() => {
    const update = () => setCartCount(getCart().reduce((total, item) => total + Number(item.quantity || 0), 0));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [user]);

  useEffect(() => {
    if (!user || (!canBuy && !canSell)) return undefined;
    let active = true;
    const fetchUnread = () => communityAPI.unreadMessages()
      .then(({ data }) => { if (active) setUnreadMessages(Number(data?.unread_count || 0)); })
      .catch(() => {});
    fetchUnread();
    const interval = window.setInterval(fetchUnread, 15000);
    window.addEventListener('agrixanh-messages-read', fetchUnread);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('agrixanh-messages-read', fetchUnread);
    };
  }, [user, canBuy, canSell]);

  useEffect(() => {
    if (!panel) return undefined;
    const dismiss = (event) => {
      if (!headerRef.current?.contains(event.target)) setOpenPanel(null);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpenPanel(null);
        (panel === 'account' ? accountButtonRef : menuButtonRef).current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [panel]);

  const closePanel = () => setOpenPanel(null);
  const togglePanel = (name) => setOpenPanel(panel === name ? null : { name, path: location.pathname });
  const logout = () => {
    closePanel();
    clearAuth();
    toast.success('Đã đăng xuất tài khoản');
    navigate('/login');
  };
  const search = (event) => {
    event.preventDefault();
    closePanel();
    navigate(query.trim() ? `/products?search=${encodeURIComponent(query.trim())}` : '/products');
  };
  const initials = (user?.full_name || 'Agri Xanh').split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const roleName = isAdmin ? 'Quản trị viên' : canSell ? 'Nhà vườn đối tác' : canDeliver ? 'Đội giao AgriXanh' : 'Thành viên AgriXanh';
  const navItems = [
    { to: '/', label: 'Trang chủ' },
    { to: '/products', label: 'Nông sản' },
    { to: '/news', label: 'Tin tức mùa vụ' },
    ...(canBuy ? [{ to: '/favorites', label: 'Yêu thích', icon: Heart }] : []),
    ...(user && (canBuy || canSell) ? [{ to: '/messages', label: 'Tin nhắn', icon: MessageSquare, count: unread }] : []),
    ...(canSell ? [{ to: '/ai-check', label: 'Kiểm định AI', icon: Sparkles }] : []),
  ];
  const portals = [
    ...(canSell ? [{ to: '/seller', label: 'Kênh nhà vườn', icon: Store }] : []),
    ...(isAdmin ? [{ to: '/admin', label: 'Quản trị', icon: UserRound }] : []),
    ...(canDeliver ? [{ to: '/courier', label: 'Nhiệm vụ giao hàng', icon: Truck }] : []),
    ...(canBuy && !canSell ? [{ to: '/sell', label: 'Trở thành nhà vườn', icon: Store }] : []),
  ];
  const renderNav = () => navItems.map(({ to, label, icon: Icon, count }) => (
    <NavLink key={to} to={to} end={to === '/'} onClick={closePanel}
      className={({ isActive }) => `store-nav-link${isActive ? ' is-active' : ''}`}>
      {Icon && <Icon size={16} aria-hidden="true" />}
      <span>{label}</span>
      {count > 0 && <span className="store-count">{count > 99 ? '99+' : count}<span className="sr-only"> tin chưa đọc</span></span>}
    </NavLink>
  ));
  const renderPortals = () => portals.map(({ to, label, icon: Icon }) => (
    <Link key={to} to={to} onClick={closePanel}><Icon size={15} aria-hidden="true" />{label}</Link>
  ));

  return (
    <header className="store-header" ref={headerRef}>
      <div className="store-container store-header-main">
        <Link to="/" className="store-brand" onClick={closePanel} aria-label="AgriXanh — Trang chủ">
          <img src="/brand/agrixanh-mark.svg" width="44" height="44" alt="" />
          <span><strong>AgriXanh</strong><small>Tươi từ vườn, xanh mỗi ngày</small></span>
        </Link>

        <form onSubmit={search} className="store-header-search" role="search" aria-label="Tìm nông sản trên sàn">
          <Search size={18} aria-hidden="true" />
          <input type="search" aria-label="Tìm nông sản trên sàn" placeholder="Bạn đang tìm nông sản gì?" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" aria-label="Tìm kiếm"><Search size={18} aria-hidden="true" /></button>
        </form>

        <div className="store-header-actions">
          {user && <Link to="/notifications" className="store-icon" aria-label="Thông báo" onClick={closePanel}><Bell size={20} aria-hidden="true" /></Link>}
          {canBuy && <Link to="/cart" className="store-icon store-cart" aria-label={`Giỏ hàng (${cartCount} sản phẩm)`} onClick={closePanel}>
            <ShoppingBag size={20} aria-hidden="true" />
            {cartCount > 0 && <span className="store-count" aria-hidden="true">{cartCount > 99 ? '99+' : cartCount}</span>}
          </Link>}
          {user ? (
            <div className="store-account">
              <button type="button" ref={accountButtonRef} className="store-account-trigger" onClick={() => togglePanel('account')} aria-expanded={panel === 'account'} aria-controls="store-account-panel" aria-label="Mở menu tài khoản">
                {user.avatar_url ? <img src={user.avatar_url} className="store-avatar" alt="" /> : <span className="store-avatar">{initials}</span>}
                <span className="store-account-name"><strong>{user.full_name || 'Tài khoản'}</strong><small>{roleName}</small></span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              {panel === 'account' && <nav id="store-account-panel" className="store-account-panel" aria-label="Tài khoản của bạn">
                <div className="store-account-heading"><strong>{user.full_name || 'Tài khoản'}</strong><small>{roleName}</small></div>
                <Link to="/account" onClick={closePanel}><UserRound size={17} aria-hidden="true" />Tài khoản & thành viên</Link>
                {canBuy && <Link to="/profile" onClick={closePanel}><ShoppingBag size={17} aria-hidden="true" />Hồ sơ & đơn hàng</Link>}
                {canBuy && <Link to="/follows" onClick={closePanel}><Users size={17} aria-hidden="true" />Nhà vườn đang theo dõi</Link>}
                <Link to="/account/password" onClick={closePanel}><KeyRound size={17} aria-hidden="true" />Đổi mật khẩu</Link>
                {renderPortals()}
                <button type="button" onClick={logout} className="store-logout"><LogOut size={17} aria-hidden="true" />Đăng xuất</button>
              </nav>}
            </div>
          ) : <div className="store-auth"><Link to="/login" onClick={closePanel}>Đăng nhập</Link><Link to="/register" className="store-register" onClick={closePanel}>Đăng ký</Link></div>}
          <button type="button" ref={menuButtonRef} className="store-icon store-menu-toggle" onClick={() => togglePanel('mobile')} aria-label={panel === 'mobile' ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'} aria-expanded={panel === 'mobile'} aria-controls="store-mobile-panel">
            {panel === 'mobile' ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="store-header-secondary">
        <div className="store-container store-header-nav">
          <nav className="store-desktop-nav" aria-label="Điều hướng chính">{renderNav()}</nav>
          <div className="store-portal-links">{portals.length > 0 ? renderPortals() : <span><Leaf size={15} aria-hidden="true" />Kết nối nhà vườn Việt</span>}</div>
        </div>
      </div>

      {panel === 'mobile' && <div id="store-mobile-panel" className="store-mobile-panel">
        <form onSubmit={search} className="store-mobile-search" role="search" aria-label="Tìm kiếm trên điện thoại">
          <input type="search" aria-label="Từ khóa nông sản" placeholder="Tìm rau củ, trái cây…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" aria-label="Tìm nông sản"><Search size={19} aria-hidden="true" /></button>
        </form>
        <nav aria-label="Điều hướng trên điện thoại">{renderNav()}</nav>
        {portals.length > 0 && <nav className="store-mobile-portals" aria-label="Kênh làm việc">{renderPortals()}</nav>}
        {canBuy && <Link className="store-mobile-extra" to="/follows" onClick={closePanel}><Users size={16} aria-hidden="true" />Nhà vườn đang theo dõi</Link>}
        {!user && <div className="store-auth store-mobile-auth"><Link to="/login" onClick={closePanel}>Đăng nhập</Link><Link to="/register" className="store-register" onClick={closePanel}>Tạo tài khoản</Link></div>}
      </div>}
    </header>
  );
}
