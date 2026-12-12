export const CAPTURE_ANGLES = [
  ['overview', 'Tổng thể', 'Chụp toàn bộ lô và đặt mã phiên cạnh nông sản sao cho đọc rõ.'],
  ['closeup', 'Cận cảnh', 'Chụp gần để thấy bề mặt và tình trạng nông sản.'],
  ['scale', 'Cân', 'Đặt hàng trên cân và chụp rõ số cân.'],
  ['label', 'Nhãn lô', 'Chụp rõ mã lô trên nhãn. Giữ số điện thoại và địa chỉ cụ thể ngoài khung hình.'],
];

export const BATCH_STATUS = {
  draft: 'Nháp', captured: 'Đã chụp', classified: 'Đã phân loại',
  needs_review: 'Chờ kiểm duyệt', published: 'Đang bán', sold_out: 'Hết hàng',
  expired: 'Hết hạn', revoked: 'Đã thu hồi', rejected: 'Bị từ chối',
};

export function batchError(error) {
  const detail = error.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map((field) => field.msg).join('. ');
  if (typeof detail === 'string') return detail;
  if (!error.isAxiosError && error.message) return error.message;
  return 'Thao tác chưa hoàn tất. Vui lòng thử lại.';
}

export function batchDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}
