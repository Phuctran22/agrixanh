import { apiMediaUrl } from '../../services/api';

export const CRITERIA = [
  { key: 'freshness', label: 'Độ tươi' },
  { key: 'packaging', label: 'Đóng gói' },
  { key: 'accuracy', label: 'Đúng mô tả' },
];

export const photoSrc = (url) => apiMediaUrl(url);

export function formatRating(value) {
  return Number(value || 0).toFixed(1).replace('.', ',');
}
