import { isRejectedQualityResult } from './produceGradingStandards.js';

const AUTO_APPROVAL_GRADES = new Set([
  'Loại 1',
  'Loại 2',
  'Loại 1 (Xuất sắc)',
  'Loại 2 (Đạt chuẩn)',
]);

// Normalize older and 4-grade API responses once, before displaying either a toast or a card.
// The server still verifies eligibility independently when the product is saved.
export function normalizeAIApproval(result) {
  const isRejected = isRejectedQualityResult(result);
  if (isRejected) {
    return {
      ...result,
      is_rejected_quality: true,
      auto_approved: false,
      needs_review: true,
    };
  }

  const freshness = result.freshness_score;
  const eligible =
    typeof freshness === 'number' &&
    Number.isFinite(freshness) &&
    freshness >= 75 &&
    freshness <= 100 &&
    AUTO_APPROVAL_GRADES.has(result.quality_grade) &&
    typeof result.model_used === 'string' &&
    result.model_used.startsWith('gemini-') &&
    ['is_produce', 'matches_product', 'image_sufficient'].every((field) => result[field] === true);
  const serverAllowsAuto = !Object.hasOwn(result, 'auto_approved') || result.auto_approved === true;
  const autoApproved = eligible && result.needs_review === false && serverAllowsAuto;
  return {
    ...result,
    is_rejected_quality: false,
    auto_approved: autoApproved,
    needs_review: !autoApproved,
  };
}
