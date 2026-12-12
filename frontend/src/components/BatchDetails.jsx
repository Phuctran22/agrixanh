import { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  ImageOff,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import HybridAIResultPanel from './ai/HybridAIResultPanel';
import { apiMediaUrl, batchesAPI } from '../services/api';
import { CAPTURE_ANGLES, batchDate } from '../utils/batches';
import {
  isRejectedQualityResult,
  normalizeQualityGrade,
} from '../utils/produceGradingStandards';

function getPredictionGradeBadge(grade, isRejected) {
  if (isRejected) {
    return 'bg-[#FEF2F2] text-[#DC2626] border-red-300';
  }
  const canonical = normalizeQualityGrade(grade);
  if (canonical === 'Loại 1') return 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]';
  if (canonical === 'Loại 2') return 'bg-sky-50 text-sky-800 border-sky-200';
  if (canonical === 'Hàng chế biến') return 'bg-[#FEF3C7] text-[#A16207] border-amber-300';
  return 'bg-white text-[#15803D] border-[#BBF7D0]';
}

export function PredictionDetails({ prediction }) {
  if (!prediction) return null;

  const isVerified = Boolean(prediction.final_label);
  const isDemo = prediction.model_used === 'demo';
  const isRejected = !isDemo && isRejectedQualityResult(prediction);
  const displayGrade = prediction.final_label || prediction.quality_grade || 'Đang xác nhận hạng';
  const confidencePct = prediction.confidence != null ? Math.round(prediction.confidence * 100) : null;
  const hasHybridDetails = Boolean(
    prediction.fuzzy_assessment ||
      prediction.physical_metrics ||
      prediction.image_metrics ||
      Array.isArray(prediction.defects) ||
      prediction.maturity_label ||
      prediction.maturity_stage ||
      prediction.early_decay_risk ||
      prediction.estimated_shelf_life_days != null ||
      prediction.integrity
  );

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 shadow-xs ${
        isRejected
          ? 'border-red-300 bg-[#FEF2F2] text-[#991B1B]'
          : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs ${
              isRejected ? 'bg-[#DC2626]' : 'bg-[#15803D]'
            }`}
          >
            {isRejected ? (
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            ) : isVerified ? (
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`font-['Lora',Georgia,serif] text-base sm:text-lg font-bold ${
                  isRejected ? 'text-[#DC2626]' : 'text-[#14532D]'
                }`}
              >
                {displayGrade}
              </p>
              {isRejected ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[11px] font-bold whitespace-nowrap ${getPredictionGradeBadge(
                    displayGrade,
                    true
                  )}`}
                >
                  <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {displayGrade === 'Hàng loại bỏ' ? 'Chặn niêm yết' : 'Hàng loại bỏ · Chặn niêm yết'}
                </span>
              ) : (
                normalizeQualityGrade(displayGrade) &&
                normalizeQualityGrade(displayGrade) !== displayGrade && (
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[11px] font-bold whitespace-nowrap ${getPredictionGradeBadge(
                      displayGrade,
                      false
                    )}`}
                  >
                    {normalizeQualityGrade(displayGrade)}
                  </span>
                )
              )}
            </div>
            <div
              className={`mt-1 flex flex-wrap items-center gap-2 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-xs font-semibold ${
                isRejected ? 'text-[#DC2626]' : 'text-[#15803D]'
              }`}
            >
              <span
                className={`inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 border whitespace-nowrap ${
                  isRejected ? 'border-red-300 text-[#DC2626]' : 'border-[#BBF7D0]'
                }`}
              >
                {isRejected ? (
                  <ShieldAlert className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                )}
                {isVerified ? 'Đã kiểm duyệt' : 'Kết quả AI'}
              </span>
              {isDemo && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 border border-amber-200 text-[#A16207]">
                  AI giả lập
                </span>
              )}
              {!isDemo && confidencePct != null && (
                <span
                  className={`rounded-full px-2.5 py-0.5 tabular-nums whitespace-nowrap ${
                    isRejected
                      ? 'bg-red-100 text-[#991B1B]'
                      : 'bg-[#DCFCE7] text-[#14532D]'
                  }`}
                >
                  Độ tin cậy AI {confidencePct}%
                </span>
              )}
            </div>
          </div>
        </div>

        {prediction.model_used && (
          <div className="flex flex-wrap items-center gap-2 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-xs text-[#475569]">
            <span
              className={`rounded-lg bg-white px-2.5 py-1 border font-medium text-[#14532D] break-words ${
                isRejected ? 'border-red-200' : 'border-[#BBF7D0]'
              }`}
            >
              Mô hình {prediction.model_used}
            </span>
            <span className="inline-flex items-center gap-1 text-[#475569]">
              <Calendar
                className={`h-3.5 w-3.5 ${isRejected ? 'text-[#DC2626]' : 'text-[#15803D]'}`}
                aria-hidden="true"
              />
              {batchDate(prediction.analyzed_at)}
            </span>
          </div>
        )}
      </div>

      {!isDemo && hasHybridDetails && (
        <div className="mt-3.5">
          <HybridAIResultPanel result={prediction} predictionId={prediction.id} compact />
        </div>
      )}
    </div>
  );
}

function PrivatePhoto({ path, label }) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    const request = new AbortController();
    let objectUrl;
    batchesAPI.privatePhoto(path, request.signal).then(({ data }) => {
      if (!request.signal.aborted) {
        objectUrl = URL.createObjectURL(data);
        setPhoto({ path, url: objectUrl });
      }
    }).catch(() => {
      if (!request.signal.aborted) setPhoto({ path, error: true });
    });
    return () => {
      request.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  if (!photo || photo.path !== path) {
    return (
      <div
        role="status"
        className="flex aspect-[4/3] w-full items-center justify-center gap-2 bg-[#F0FDF4] p-3 text-xs font-medium text-[#475569]"
      >
        <Loader2 className="h-4 w-4 animate-spin text-[#15803D]" />
        <span>Đang tải ảnh…</span>
      </div>
    );
  }
  if (photo.error) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 bg-red-50 p-3 text-xs font-medium text-[#DC2626]">
        <ImageOff className="h-5 w-5" />
        <span>Không tải được ảnh.</span>
      </div>
    );
  }
  return (
    <a
      href={photo.url}
      target="_blank"
      rel="noreferrer"
      aria-label={`Mở ảnh ${label} ở kích thước gốc`}
      className="group relative block cursor-pointer overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
    >
      <img
        className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:transform-none"
        src={photo.url}
        alt={label}
      />
      <span className="pointer-events-none absolute bottom-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#14532D]/80 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <ExternalLink className="h-3.5 w-3.5" />
      </span>
    </a>
  );
}

export function BatchPhotos({ photos = [], publicPhotos = false }) {
  if (!photos.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
      {CAPTURE_ANGLES.map(([angle, label]) => {
        const photo = photos.find((item) => item.angle === angle);
        if (!photo) return null;
        return (
          <figure
            key={`${angle}-${photo.sha256 || photo.image_path}`}
            className="overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white text-[#14532D] shadow-xs transition-shadow duration-200 hover:shadow-md"
          >
            {publicPhotos ? (
              <a
                href={apiMediaUrl(photo.image_path)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Mở ảnh ${label} ở kích thước gốc`}
                className="group relative block cursor-pointer overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
              >
                <img
                  className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:transform-none"
                  src={apiMediaUrl(photo.image_path)}
                  alt={label}
                  loading="lazy"
                />
              </a>
            ) : (
              <PrivatePhoto path={photo.image_path} label={label} />
            )}
            <figcaption className="border-t border-[#BBF7D0]/60 bg-[#F0FDF4]/70 px-3 py-2 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-xs sm:text-sm font-semibold text-[#14532D]">
              {label}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}
