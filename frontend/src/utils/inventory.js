/** Shared inventory formatters, status metadata, and helpers. */

export const MOVEMENT_TYPE_META = {
  manual_in: {
    label: 'Nhập vườn',
    badgeClass: 'border-[#BBF7D0] bg-[#DCFCE7] text-[#14532D]',
  },
  manual_out: {
    label: 'Xuất hao hụt',
    badgeClass: 'border-amber-200 bg-amber-50 text-[#92400E]',
  },
  manual_adjust: {
    label: 'Kiểm kê / Hạn dùng',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  order_deduct: {
    label: 'Đặt hàng',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  order_restore: {
    label: 'Hoàn hủy đơn',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-[#15803D]',
  },
  batch_publish: {
    label: 'Mở bán lô',
    badgeClass: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]',
  },
};

export const MOVEMENT_STATUS_META = {
  applied: {
    label: 'Đã áp dụng',
    badgeClass: 'border-[#BBF7D0] bg-[#DCFCE7] text-[#14532D]',
  },
  pending_review: {
    label: 'Chờ Admin duyệt',
    badgeClass: 'border-amber-300 bg-amber-50 text-[#92400E]',
  },
  rejected: {
    label: 'Từ chối',
    badgeClass: 'border-red-200 bg-red-50 text-[#DC2626]',
  },
};

export const PRODUCT_STATUS_META = {
  published: {
    label: 'Đang bán',
    badgeClass: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]',
  },
  pending: {
    label: 'Chờ duyệt',
    badgeClass: 'border-amber-200 bg-amber-50 text-[#A16207]',
  },
  hidden: {
    label: 'Đang ẩn',
    badgeClass: 'border-slate-200 bg-slate-100 text-[#475569]',
  },
  rejected: {
    label: 'Từ chối',
    badgeClass: 'border-red-200 bg-red-50 text-[#DC2626]',
  },
  draft: {
    label: 'Nháp',
    badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
  },
};

export const LOT_STATUS_META = {
  draft: { label: 'Nháp', badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]' },
  captured: { label: 'Đã chụp 4 góc', badgeClass: 'border-sky-200 bg-sky-50 text-sky-800' },
  classified: { label: 'Đã phân loại AI', badgeClass: 'border-sky-200 bg-sky-50 text-sky-800' },
  needs_review: { label: 'Chờ kiểm duyệt', badgeClass: 'border-amber-300 bg-amber-50 text-[#92400E]' },
  published: { label: 'Đang mở bán', badgeClass: 'border-[#BBF7D0] bg-[#DCFCE7] text-[#14532D]' },
  sold_out: { label: 'Đã bán hết', badgeClass: 'border-slate-200 bg-slate-100 text-[#475569]' },
  expired: { label: 'Quá hạn', badgeClass: 'border-red-200 bg-red-50 text-[#DC2626]' },
  revoked: { label: 'Đã thu hồi', badgeClass: 'border-red-200 bg-red-50 text-[#DC2626]' },
  rejected: { label: 'Bị từ chối', badgeClass: 'border-red-200 bg-red-50 text-[#DC2626]' },
};

export function formatDateVN(value, fallback = 'Chưa thiết lập') {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeVN(value, fallback = '—') {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayDateInputVN() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function toDateInputValue(value) {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function getExpiryBadgeInfo(item) {
  const health = item?.expiry_health || 'none';
  const days = item?.days_to_expiry;

  if (health === 'none' || !item?.expiry_date) {
    return {
      health: 'none',
      label: 'Chưa đặt hạn',
      badgeClass: 'border-slate-200 bg-slate-50 text-[#475569]',
      dateText: 'Chưa thiết lập',
    };
  }

  const dateText = formatDateVN(item.expiry_date);
  if (health === 'expired') {
    const overdueDays = typeof days === 'number' && days < 0 ? Math.abs(days) : 0;
    return {
      health: 'expired',
      label: overdueDays > 0 ? `Quá hạn ${overdueDays} ngày` : 'Đã quá hạn',
      badgeClass: 'border-red-300 bg-red-50 text-[#DC2626]',
      dateText,
    };
  }

  if (health === 'expiring_soon') {
    return {
      health: 'expiring_soon',
      label: typeof days === 'number' ? `Còn ${days} ngày` : 'Cận hạn <= 7 ngày',
      badgeClass: 'border-amber-300 bg-amber-50 text-[#A16207]',
      dateText,
    };
  }

  return {
    health: 'normal',
    label: typeof days === 'number' ? `Còn ${days} ngày` : 'Còn hạn',
    badgeClass: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]',
    dateText,
  };
}

export function getStockBadgeInfo(item) {
  const qty = Number(item?.current_stock ?? 0);
  const threshold = Number(item?.min_stock_threshold ?? 10);
  const health = item?.stock_health || (qty <= 0 ? 'out' : qty <= threshold ? 'low' : 'healthy');

  if (health === 'out') {
    return {
      health: 'out',
      label: 'Hết hàng',
      badgeClass: 'border-red-300 bg-red-50 text-[#DC2626]',
      qtyClass: 'text-[#DC2626]',
    };
  }

  if (health === 'low') {
    return {
      health: 'low',
      label: `Sắp hết (<= ${threshold})`,
      badgeClass: 'border-amber-300 bg-amber-50 text-[#A16207]',
      qtyClass: 'text-[#A16207]',
    };
  }

  return {
    health: 'healthy',
    label: 'Đủ hàng',
    badgeClass: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]',
    qtyClass: 'text-[#15803D]',
  };
}

export function extractApiError(err, fallback = 'Không thể xử lý yêu cầu, vui lòng thử lại.') {
  const detail = err?.response?.data?.detail;
  if (Array.isArray(detail)) {
    return detail.map((entry) => entry?.msg || String(entry)).join('. ');
  }
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  return fallback;
}
