import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

// Layouts
import UserLayout from './layouts/UserLayout';
import SellerLayout from './layouts/SellerLayout';
import AdminLayout from './layouts/AdminLayout';

// 1. Phân hệ Khách hàng (Customer Pages)
import Home from './pages/Home';
import Products from './pages/Products';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Profile from './pages/Profile';
import AccountPage from './pages/AccountPage';
import BatchTrace from './pages/BatchTrace';
import Login from './pages/Login';
import Register from './pages/Register';

// 2. Phân hệ Người bán (Seller Pages)
import SellerDashboard from './pages/seller/SellerDashboard';
import SellerProducts from './pages/seller/SellerProducts';
import SellerAIEvaluate from './pages/seller/SellerAIEvaluate';
import SellerOrders from './pages/seller/SellerOrders';
import SellerInventory from './pages/seller/SellerInventory';
import SellerBatches from './pages/seller/SellerBatches';

// 3. Phân hệ Quản trị viên (Admin Pages)
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminProducts from './pages/admin/AdminProducts';
import AdminCategories from './pages/admin/AdminCategories';
import AdminOrders from './pages/admin/AdminOrders';
import AdminInventory from './pages/admin/AdminInventory';
import AdminUsers from './pages/admin/AdminUsers';
import AdminAILogs from './pages/admin/AdminAILogs';
import AdminBatches from './pages/admin/AdminBatches';

import { getUser, hasRole, getToken, setAuth } from './store/authStore';
import { authAPI } from './services/api';
import { ChangePassword, SellerApplication, SellerApplications, Storefront } from './pages/SellerAccess';
import { CouponManagement, Inbox, MarketplaceList, News, PasswordRecovery, Settlement } from './pages/Marketplace';

const ShippingTracking = lazy(() => import('./pages/ShippingTracking'));
const CourierTasks = lazy(() => import('./pages/CourierTasks'));
const SellerShipping = lazy(() => import('./pages/seller/SellerShipping'));
const AdminShipping = lazy(() => import('./pages/admin/AdminShipping'));

function ProtectedRoute({ children, allowedRoles }) {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    let active = true;
    const token = getToken();
    if (!token) {
      setUser(null);
      return undefined;
    }
    authAPI.getMe().then(({ data }) => {
      if (active && getToken() === token) {
        setAuth(token, data);
        setUser(data);
      }
    }).catch(() => { if (active) setUser(null); });
    return () => { active = false; };
  }, []);
  if (user === undefined) return <p className="content" role="status">Đang kiểm tra quyền truy cập…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.some((role) => hasRole(user, role))) {
    return <Navigate to="/" replace />;
  }
  return <Suspense fallback={<p role="status" className="content">Đang tải trang…</p>}>{children}</Suspense>;
}

function GuestRoute({ children }) {
  return getToken() && getUser() ? <Navigate to="/" replace /> : children;
}

function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#0a1d13',
            color: '#fff',
            border: '1px solid #166534',
            fontSize: '13px',
            borderRadius: '12px',
          },
        }}
      />

      <Routes>
        {/* ============================================================ */}
        {/* 1. PHÂN HỆ KHÁCH HÀNG (Customer Portal)                     */}
        {/* ============================================================ */}
        <Route element={<UserLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/products" element={<Products />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/t/:token" element={<BatchTrace />} />
          <Route path="/ai-check" element={<Navigate to="/seller/ai-evaluate" replace />} />
          <Route path="/tracking/:shipmentId" element={<ProtectedRoute allowedRoles={['BUYER', 'SELLER', 'ADMIN']}><ShippingTracking /></ProtectedRoute>} />
          <Route path="/courier" element={<ProtectedRoute allowedRoles={['SHIPPER']}><CourierTasks /></ProtectedRoute>} />
          <Route path="/cart" element={<ProtectedRoute allowedRoles={['BUYER']}><Cart /></ProtectedRoute>} />
          <Route path="/farms/:id" element={<Storefront />} />
          <Route path="/news" element={<News />} />
          <Route path="/sell" element={<ProtectedRoute allowedRoles={['BUYER']}><SellerApplication /></ProtectedRoute>} />
          <Route path="/account/password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />
          <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
          <Route path="/register" element={<GuestRoute><Register /></GuestRoute>} />
          <Route path="/forgot-password" element={<GuestRoute><PasswordRecovery /></GuestRoute>} />
          <Route path="/reset-password" element={<GuestRoute><PasswordRecovery reset /></GuestRoute>} />
          <Route path="/favorites" element={<ProtectedRoute allowedRoles={['BUYER']}><MarketplaceList kind="favorites" /></ProtectedRoute>} />
          <Route path="/follows" element={<ProtectedRoute allowedRoles={['BUYER']}><MarketplaceList kind="follows" /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><MarketplaceList kind="notifications" /></ProtectedRoute>} />
          <Route path="/messages" element={<ProtectedRoute allowedRoles={['BUYER', 'SELLER']}><Inbox /></ProtectedRoute>} />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <AccountPage />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* ============================================================ */}
        {/* 2. PHÂN HỆ NGƯỜI BÁN (Seller Center / Nhà Vườn)             */}
        {/* ============================================================ */}
        <Route
          path="/seller"
          element={
            <ProtectedRoute allowedRoles={['SELLER']}>
              <SellerLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<SellerDashboard />} />
          <Route path="products" element={<SellerProducts />} />
          <Route path="ai-evaluate" element={<SellerAIEvaluate />} />
          <Route path="orders" element={<SellerOrders />} />
          <Route path="shipping" element={<SellerShipping />} />
          <Route path="inventory" element={<SellerInventory />} />
          <Route path="batches" element={<SellerBatches />} />
          <Route path="profile" element={<SellerApplication edit />} />
          <Route path="ai-history" element={<AdminAILogs seller />} />
          <Route path="coupons" element={<CouponManagement />} />
          <Route path="finance" element={<Settlement />} />
        </Route>

        {/* ============================================================ */}
        {/* 3. PHÂN HỆ QUẢN TRỊ VIÊN (Admin Central Portal)             */}
        {/* ============================================================ */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="categories" element={<AdminCategories />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="shipping" element={<AdminShipping />} />
          <Route path="inventory" element={<AdminInventory />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="seller-applications" element={<SellerApplications />} />
          <Route path="coupons" element={<CouponManagement />} />
          <Route path="reports" element={<MarketplaceList kind="reports" />} />
          <Route path="content" element={<News manage />} />
          <Route path="finance" element={<Settlement manage />} />
          <Route path="ai-logs" element={<AdminAILogs />} />
          <Route path="batches" element={<AdminBatches />} />
        </Route>

        {/* 404 Route */}
        <Route
          path="*"
          element={
            <div className="min-h-screen bg-[#050f0a] flex flex-col items-center justify-center text-center px-4">
              <h1 className="text-6xl font-black text-lime-400 mb-2">404</h1>
              <p className="text-xl text-white font-bold mb-4">Trang không tồn tại</p>
              <a
                href="/"
                className="px-6 py-2.5 bg-green-600 hover:bg-green-500 text-white rounded-xl text-sm font-semibold transition-colors"
              >
                Về trang chủ AgriXanh
              </a>
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
