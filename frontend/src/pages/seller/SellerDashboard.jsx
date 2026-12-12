import { useEffect, useState } from 'react';
import { AlertTriangle, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import SalesDashboard from '../SalesDashboard';
import { sellersAPI } from '../../services/api';

export default function SellerDashboard() {
  const [trust, setTrust] = useState(null);

  useEffect(() => {
    let active = true;
    sellersAPI
      .me()
      .then(({ data }) => {
        if (active && data) setTrust(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const hasTrustData =
    trust &&
    (trust.trust_score != null ||
      trust.mismatch_strikes != null ||
      trust.ai_auto_approve_revoked != null);

  const trustScore = Math.min(100, Math.max(0, Math.round(Number(trust?.trust_score ?? 100))));
  const mismatchStrikes = Math.max(0, Number(trust?.mismatch_strikes ?? 0));
  const isRevoked = Boolean(trust?.ai_auto_approve_revoked);

  const scoreTone =
    trustScore < 60
      ? { text: 'text-[#DC2626]', bar: 'bg-[#DC2626]' }
      : trustScore < 80
        ? { text: 'text-[#A16207]', bar: 'bg-[#A16207]' }
        : { text: 'text-[#15803D]', bar: 'bg-[#22C55E]' };

  return (
    <div className="space-y-5">
      {hasTrustData && (
        <section
          aria-label="Uy tín chất lượng và quyền tự duyệt AI của nhà vườn"
          className={`max-w-[1400px] mx-auto w-full rounded-xl border p-4 sm:px-5 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D] ${
            isRevoked
              ? 'border-red-300 bg-[#FEF2F2]/80'
              : 'border-[#BBF7D0] bg-white'
          }`}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            {/* Trust Score */}
            <div className="space-y-2 md:pr-4 md:border-r md:border-[#DCFCE7]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                  <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                  Điểm uy tín chất lượng
                </span>
                <strong
                  className={`font-['Lora',Georgia,serif] text-lg font-bold tabular-nums ${scoreTone.text}`}
                >
                  {trustScore}/100
                </strong>
              </div>
              <div className="h-2 w-full rounded-full bg-[#F0FDF4] border border-[#DCFCE7] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${scoreTone.bar}`}
                  style={{ width: `${trustScore}%` }}
                />
              </div>
            </div>

            {/* Mismatch Strikes */}
            <div className="flex items-center justify-between gap-3 md:px-2 md:border-r md:border-[#DCFCE7]">
              <div className="space-y-0.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      mismatchStrikes > 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                    }`}
                    aria-hidden="true"
                  />
                  Số vụ giao sai hạng
                </span>
                <p className="text-[11px] text-[#475569] leading-snug">
                  {mismatchStrikes === 0
                    ? 'Chưa ghi nhận vi phạm đối chiếu chất lượng'
                    : mismatchStrikes === 1
                      ? 'Cảnh báo: thêm 1 vụ sẽ tự động khóa tự duyệt AI'
                      : 'Đã đạt ngưỡng khóa tự duyệt AI do giao sai hạng'}
                </p>
              </div>
              <strong
                className={`font-['Lora',Georgia,serif] text-xl font-bold tabular-nums shrink-0 ${
                  mismatchStrikes >= 2
                    ? 'text-[#DC2626]'
                    : mismatchStrikes === 1
                      ? 'text-[#A16207]'
                      : 'text-[#15803D]'
                }`}
              >
                {mismatchStrikes} vụ
              </strong>
            </div>

            {/* AI Auto-Approval Status */}
            <div className="flex flex-wrap items-center justify-between gap-3 md:pl-2">
              <div className="space-y-0.5 min-w-0 flex-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                  <Sparkles className="w-4 h-4 text-[#A16207] shrink-0" aria-hidden="true" />
                  Quyền Tự duyệt AI
                </span>
                <p className="text-[11px] text-[#475569] leading-snug">
                  {isRevoked
                    ? trust.ai_auto_approve_revoked_reason ||
                      'Mọi sản phẩm mới cần Quản trị viên duyệt thủ công.'
                    : 'Sản phẩm đạt Loại 1 hoặc Loại 2 (độ tươi ≥ 75) được tự động mở bán.'}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold whitespace-nowrap shrink-0 ${
                  isRevoked
                    ? 'border-red-300 bg-[#DC2626] text-white'
                    : 'border-[#86EFAC] bg-[#DCFCE7] text-[#15803D]'
                }`}
              >
                {isRevoked ? (
                  <>
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Đang bị khóa
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Đang bật
                  </>
                )}
              </span>
            </div>
          </div>
        </section>
      )}

      <SalesDashboard seller />
    </div>
  );
}
