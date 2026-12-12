import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor: đính kèm JWT token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('agrixanh_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor: xử lý lỗi 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && err.config?.headers?.Authorization
      && !['/auth/login', '/auth/register'].includes(err.config?.url)) {
      localStorage.removeItem('agrixanh_token');
      localStorage.removeItem('agrixanh_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;

// ===== AUTH =====
export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  getMe: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
  changePassword: (data) => api.put('/auth/password', data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  getAllUsers: (params) => api.get('/auth/users', { params }),
  toggleUserStatus: (userId, isActive) =>
    api.patch(`/auth/users/${userId}/status`, null, { params: { is_active: isActive } }),
  assignRoles: (userId, roles) => api.put('/auth/users/' + userId + '/roles', { roles }),
};

export const sellersAPI = {
  get: (id) => api.get(`/sellers/${id}`),
  me: () => api.get('/sellers/me'),
  trust: (userId) => api.get('/sellers/' + userId + '/trust'),
  setAutoApproval: (userId, data) => api.patch('/sellers/' + userId + '/auto-approval', data),
  apply: (data) => api.post('/sellers/applications', data, { headers: { 'Content-Type': 'multipart/form-data' } }),
  list: (status) => api.get('/sellers/applications', { params: { status } }),
  decide: (id, data) => api.patch(`/sellers/applications/${id}`, data),
  document: (id) => api.get(`/sellers/documents/${id}`, { responseType: 'blob' }),
  update: (id, data) => api.put(`/sellers/${id}`, data),
};

export const batchesAPI = {
  list: () => api.get('/batches'),
  get: (id) => api.get(`/batches/${id}`),
  create: (data) => api.post('/batches', data),
  startCapture: (id) => api.post(`/batches/${id}/capture-sessions`),
  capture: (id, session, angle, image) => {
    const form = new FormData();
    form.append('image', image, `${angle}.jpg`);
    return api.put(`/batches/${id}/capture-sessions/${session}/photos/${angle}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  classify: (id) => api.post(`/batches/${id}/classify`, null, { timeout: 90000 }),
  publish: (id) => api.post(`/batches/${id}/publish`),
  reviewQueue: () => api.get('/batches/review'),
  review: (id, data) => api.patch(`/batches/${id}/review`, data),
  revoke: (id) => api.post(`/batches/${id}/revoke`),
  label: (id) => api.get(`/batches/${id}/label.pdf`, { responseType: 'blob' }),
  privatePhoto: (path, signal) => api.get(path.replace(/^\/api\/v1/, ''), { responseType: 'blob', signal }),
  trace: (token) => api.get(`/trace/${encodeURIComponent(token)}`),
};

export function apiMediaUrl(path) {
  if (!path?.startsWith('/api/v1/')) return path;
  const base = new URL(api.defaults.baseURL, window.location.origin);
  return `${base.href.replace(/\/$/, '')}${path.slice('/api/v1'.length)}`;
}

export const communityAPI = {
  favorites: () => api.get('/favorites'),
  favorite: (id, active) => api.put('/favorites/' + id, null, { params: { active } }),
  follows: () => api.get('/follows'),
  follow: (id, active) => api.put('/follows/' + id, null, { params: { active } }),
  reviews: (id, params) => api.get('/reviews/' + id, { params }),
  reviewEligible: (id) => api.get('/reviews/eligible/' + id),
  uploadReviewPhoto: (file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/review-photos', form);
  },
  review: (id, data) => api.post('/reviews/' + id, data),
  editReview: (id, data) => api.put('/reviews/' + id, data),
  deleteReview: (id) => api.delete('/reviews/' + id),
  voteReview: (id) => api.post('/reviews/' + id + '/helpful'),
  reply: (id, text) => api.patch('/reviews/' + id + '/reply', { text }),
  sellerReviews: (params) => api.get('/seller/reviews', { params }),
  moderateReview: (id, visible) => api.patch('/reviews/' + id + '/visibility', null, { params: { visible } }),
  report: (data) => api.post('/reports', data),
  reportQualityAudit: (formData) =>
    api.post('/reports/quality-audit', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    }),
  reportEvidence: (id) => api.get('/reports/' + id + '/evidence', { responseType: 'blob' }),
  reports: () => api.get('/reports'),
  resolve: (id, payload) =>
    api.patch('/reports/' + id, typeof payload === 'string' ? { text: payload } : payload),
  messages: (params) => api.get('/messages', { params }),
  unreadMessages: () => api.get('/messages/unread-count'),
  markThreadRead: (buyer_id, seller_id) => api.patch('/messages/read', { buyer_id, seller_id }),
  send: (data) => api.post('/messages', data),
  notifications: () => api.get('/notifications'),
  read: (id) => api.patch('/notifications/' + id),
};

export const couponsAPI = {
  list: () => api.get('/coupons'),
  create: (data) => api.post('/coupons', data),
  status: (code, active) => api.patch('/coupons/' + code, null, { params: { active } }),
};

export const contentAPI = {
  list: (params) => api.get('/content', { params }),
  manage: (params) => api.get('/content/manage', { params }),
  save: (id, data) => id ? api.put('/content/' + id, data) : api.post('/content', data),
  setPublished: (id, published) => api.patch('/content/' + id + '/publish', { published }),
  remove: (id) => api.delete('/content/' + id),
};

export const financeAPI = {
  settlement: () => api.get('/finance/settlement'),
  withdrawals: () => api.get('/finance/withdrawals'),
  request: (amount) => api.post('/finance/withdrawals', { amount }),
  commission: (percent) => api.put('/finance/commission', { percent }),
  decide: (id, status, reference) => api.patch('/finance/withdrawals/' + id, { status, reference }),
};

// ===== PRODUCTS =====
export const productsAPI = {
  getAll: (params) => api.get('/products', { params }),
  manage: () => api.get('/products/management/catalog'),
  visibility: (id, hidden) => api.patch(`/products/${id}/visibility`, null, { params: { hidden } }),
  moderate: (id, status) => api.patch(`/products/${id}/moderation`, { status }),
  getById: (id) => api.get(`/products/${id}`),
  getCategories: () => api.get('/products/categories'),
  getOrigins: () => api.get('/products/origins'),
  getTags: () => api.get('/products/tags'),
  getFeatured: (limit = 4) => api.get('/products/featured', { params: { limit } }),
  getRelated: (id, limit = 4) => api.get(`/products/${id}/related`, { params: { limit } }),
  addCategory: (name) => api.post('/products/categories', { name }),
  deleteCategory: (name) => api.delete(`/products/categories/${encodeURIComponent(name)}`),
  create: (data) => api.post('/products', data),
  update: (id, data) => api.put(`/products/${id}`, data),
  delete: (id) => api.delete(`/products/${id}`),
};

// ===== ORDERS =====
export const ordersAPI = {
  getAll: (params) => api.get('/orders', { params }),
  getById: (id) => api.get(`/orders/${id}`),
  create: (data) => api.post('/orders', data),
  preview: (data) => api.post('/orders/preview', data),
  confirm: (id) => api.post(`/orders/${id}/confirm`),
  updateStatus: (id, status, reason) =>
    api.patch(`/orders/${id}/status`, null, { params: { new_status: status, ...(reason ? { reason } : {}) } }),
  cancel: (id, reason) => api.post(`/orders/${id}/cancel`, null, { params: reason ? { reason } : undefined }),
  requests: (id) => api.get(`/orders/${id}/requests`),
  requestReturn: (id, reason) => api.post(`/orders/${id}/returns`, { reason }),
  decideRequest: (id, kind, approve) => api.patch(`/orders/${id}/requests/${kind}`, null, { params: { approve } }),
};

export const shippingAPI = {
  locations: (province_code) => api.get('/shipping/locations', { params: { province_code } }),
  quotes: (data) => api.post('/shipping/quotes', data, { timeout: 45000 }),
  create: (data) => api.post('/shipments', data, { timeout: 30000 }),
  uploadEvidence: (file, shipmentId) => {
    const form = new FormData();
    form.append('image', file);
    if (shipmentId) form.append('shipment_id', shipmentId);
    return api.post('/shipments/evidence', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  evidenceBlob: (pathOrId, signal) => {
    const path = pathOrId.startsWith('/api/v1/')
      ? pathOrId.slice('/api/v1'.length)
      : pathOrId.startsWith('/')
        ? pathOrId
        : `/shipments/evidences/${pathOrId}`;
    return api.get(path, { responseType: 'blob', signal });
  },
  tracking: (id) => api.get('/shipments/' + id + '/tracking'),
  cancel: (id) => api.post('/shipments/' + id + '/cancel'),
  issue: (data) => api.post('/delivery-issues', data),
  resolve: (id, data) => api.patch('/admin/delivery-issues/' + id, data),
  profile: (id) => api.get('/shipping/products/' + id + '/profile'),
  saveProfile: (id, data) => api.put('/shipping/products/' + id + '/profile', data),
  pickup: () => api.get('/shipping/pickup'),
  savePickup: (data, sellerId) => api.put(sellerId ? '/admin/shipping/pickup/' + sellerId : '/shipping/pickup', data),
  policy: (data) => api.put('/shipping/policy', data),
  shipments: (params) => api.get('/admin/shipments', { params }),
  demoStatus: (id, status) => api.post('/admin/shipments/' + id + '/demo-status', { status }),
  retry: (id) => api.post('/admin/shipments/' + id + '/retry'),
  returnShipment: (id) => api.post('/admin/shipments/' + id + '/return'),
  receiveAtSource: (id) => api.post('/admin/shipments/' + id + '/receive-at-source'),
  arriveDestHub: (id) => api.post('/admin/shipments/' + id + '/arrive-dest-hub'),
  hubs: () => api.get('/admin/hubs'),
  saveHub: (id, data) => api.put('/admin/hubs/' + id + '/zones', data),
  couriers: (hub_id) => api.get('/admin/couriers', { params: { hub_id } }),
  saveCourier: (id, data) => api.put('/admin/couriers/' + id, data),
  assign: (id, courier_id) => api.post('/admin/shipments/' + id + '/assign', { courier_id }),
  tasks: () => api.get('/courier/tasks'),
  taskStatus: (id, data) => api.post('/courier/tasks/' + id + '/status', data),
  submitHandover: (data) => api.post('/courier/cash-handovers', data),
  handovers: () => api.get('/admin/courier/cash-handovers'),
  remittances: (admin) => api.get(admin ? '/admin/cod-remittances' : '/shipping/cod-remittances'),
  reconcile: (data) => api.post('/admin/cod-remittances/reconcile', data),
};

// ===== INVENTORY =====
export const inventoryAPI = {
  getAll: (params) => api.get('/inventory', { params }),
  getLowStock: () => api.get('/inventory/low-stock'),
  getExpiring: () => api.get('/inventory/expiring'),
  updateStock: (productId, paramsOrQty) => {
    const params = typeof paramsOrQty === 'object' && paramsOrQty !== null
      ? paramsOrQty
      : { quantity: paramsOrQty };
    return api.patch(`/inventory/${productId}/stock`, null, { params });
  },
  restock: (productId, formData) =>
    api.post(`/inventory/${productId}/restock`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    }),
  updateThreshold: (productId, threshold) =>
    api.patch(`/inventory/${productId}/threshold`, { min_stock_threshold: threshold }),
  getMovements: (params) => api.get('/inventory/movements', { params }),
  getProductLots: (productId) => api.get(`/inventory/${productId}/lots`),
  getRestockRequests: (status = 'pending_review') =>
    api.get('/inventory/restock-requests', { params: { status } }),
  reviewRestockRequest: (movementId, data) =>
    api.patch(`/inventory/restock-requests/${movementId}`, data),
};

// ===== PAYMENTS =====
export const paymentsAPI = {
  getAll: () => api.get('/payments'),
  create: (data) => api.post('/payments', data),
  confirm: (id) => api.patch(`/payments/${id}/confirm`),
  refund: (id, transactionId) => api.patch('/payments/' + id + '/refund', null, { params: { transaction_id: transactionId } }),
};

// ===== AI =====
export const aiAPI = {
  analyzeImage: (formData) =>
    api.post('/ai/analyze', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 }),
  gradingStandards: () => api.get('/ai/grading-standards'),
  fruitProfiles: () => api.get('/ai/fruit-profiles'),
  models: () => api.get('/ai/models'),
  verifyChain: (params) => api.get('/ai/predictions/verify-chain', { params }),
  getLogs: (params) => api.get('/ai/logs', { params }),
  own: () => api.get('/ai/my-predictions'),
  image: (id) => api.get(`/ai/predictions/${id}/image`, { responseType: 'blob' }),
  appeal: (id, reason) => api.post(`/ai/predictions/${id}/appeals`, { reason }),
  review: (id, label) => api.patch(`/ai/predictions/${id}/review`, { label }),
  settings: () => api.get('/ai/settings'),
  saveSettings: (data) => api.put('/ai/settings', data),
  labels: () => api.get('/ai/labels'),
  saveLabel: (data) => api.put('/ai/labels', data),
  metrics: () => api.get('/ai/metrics'),
  reviewed: () => api.get('/ai/reviewed'),
};

// ===== STATISTICS =====
export const statsAPI = {
  getDashboard: () => api.get('/statistics/dashboard'),
  getRevenue: (period) => api.get('/statistics/revenue', { params: { period } }),
  getSellerStats: (sellerId) => api.get(`/statistics/seller/${sellerId}`),
  pendingCounts: () => api.get('/statistics/pending-counts'),
  exportRevenue: (params) => api.get('/statistics/export-revenue', { params, responseType: 'blob' }),
};

// ===== LOYALTY & ACCOUNT =====
export const loyaltyAPI = {
  // Profile
  getProfile:    ()     => api.get('/loyalty/profile'),
  updateProfile: (data) => api.put('/loyalty/profile', data),
  uploadAvatar:  (url)  => api.post('/loyalty/profile/avatar', null, { params: { avatar_url: url } }),

  // Address Book
  listAddresses:    ()              => api.get('/loyalty/addresses'),
  addAddress:       (data)          => api.post('/loyalty/addresses', data),
  updateAddress:    (id, data)      => api.put(`/loyalty/addresses/${id}`, data),
  deleteAddress:    (id)            => api.delete(`/loyalty/addresses/${id}`),
  setDefaultAddr:   (id)            => api.patch(`/loyalty/addresses/${id}/default`),

  // Loyalty Points
  getPoints:          ()                       => api.get('/loyalty/points'),
  earnPoints:         (data)                   => api.post('/loyalty/points/earn', data),
  redeemPreview:      (orderAmount, points)    => api.post('/loyalty/points/redeem', {
                          order_amount: orderAmount, points_to_use: points,
                        }),
  getTiers:           ()    => api.get('/loyalty/tiers'),
  listTransactions:   (limit = 20) => api.get('/loyalty/transactions', { params: { limit } }),
};

// ===== AI CHATBOT COPILOT =====
export const aiChatAPI = {
  status: (portal_scope, model_version) =>
    api.get('/ai-chat/status', {
      params: { portal_scope, ...(model_version ? { model_version } : {}) },
    }),
  history: (portal_scope) => api.get('/ai-chat/history', { params: { portal_scope } }),
  send: (data) => api.post('/ai-chat/message', data),
  clear: (portal_scope) => api.delete('/ai-chat/history', { params: { portal_scope } }),
};

