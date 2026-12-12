import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  PackageCheck,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
  Star,
  X,
  ZoomIn,
} from 'lucide-react';
import { BatchPhotos, PredictionDetails } from '../components/BatchDetails';
import { BATCH_STATUS, CAPTURE_ANGLES, batchDate } from '../utils/batches';
import { apiMediaUrl, batchesAPI } from '../services/api';

const card = 'space-y-5 rounded-3xl border border-[#BBF7D0] bg-white p-5 sm:p-7 shadow-xs';
const warnings = {
  revoked: 'Tem truy xuất của lô này đã bị thu hồi.',
  expired: 'Lô hàng đã quá hạn dùng khuyến nghị.',
};

export default function BatchTrace() {
  const { token } = useParams();
  const [response, setResponse] = useState(null);
  const [zoomPhoto, setZoomPhoto] = useState(null);

  useEffect(() => {
    let active = true;
    batchesAPI
      .trace(token)
      .then(({ data }) => {
        if (active) setResponse({ token, data });
      })
      .catch((failure) => {
        if (active) setResponse({ token, status: failure.response?.status });
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!zoomPhoto) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setZoomPhoto(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomPhoto]);

  const current = response?.token === token ? response : null;
  const trace = current?.data;
  const warning = warnings[trace?.status];
  const productPath = trace?.product_id
    ? `/products/${encodeURIComponent(trace.product_id)}`
    : null;

  return (
    <div className="bg-[#F0FDF4] text-[#14532D] font-['Raleway','Be_Vietnam_Pro',sans-serif] min-h-[70vh]">
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:py-12">
        {/* Top Passport Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#15803D] text-white shadow-sm shrink-0">
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#15803D] block">
                Hộ chiếu Nông sản AgriXanh
              </span>
              <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold tracking-tight text-[#14532D]">
                Truy xuất nguồn gốc từ vườn đến bàn ăn
              </h1>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-white px-3.5 py-1.5 text-xs font-bold text-[#15803D]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Xác thực Farm-to-Table</span>
          </span>
        </div>

        {!current && (
          <div role="status" className={`${card} flex items-center gap-3 text-sm text-[#475569]`}>
            <Clock className="h-4 w-4 animate-spin text-[#15803D]" aria-hidden="true" />
            <span>Đang tải thông tin lô hàng...</span>
          </div>
        )}

        {current && !trace && (
          <div
            role="alert"
            className="flex items-center gap-3 rounded-3xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-[#DC2626]"
          >
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p>
              {[404, 422].includes(current.status)
                ? 'Không tìm thấy mã truy xuất này.'
                : 'Chưa tải được thông tin lô hàng. Hãy thử quét lại.'}
            </p>
          </div>
        )}

        {trace && (
          <>
            {/* Passport Main Certificate Card */}
            <section className="overflow-hidden rounded-3xl border border-[#BBF7D0] bg-white shadow-sm">
              <div className="bg-[#14532D] p-6 sm:p-8 text-white">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 border border-white/20 px-3 py-1 font-mono text-xs font-bold text-[#86EFAC]">
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mã lô {trace.lot_code}</span>
                      </span>
                      {trace.status === 'sold_out' && (
                        <span className="rounded-lg bg-[#A16207] px-2.5 py-1 text-xs font-bold text-white">
                          {BATCH_STATUS.sold_out}
                        </span>
                      )}
                    </div>

                    {!warning && (
                      <h2 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold tracking-tight text-white">
                        {trace.product_name}
                      </h2>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5">
                    <ShieldCheck className="h-7 w-7 text-[#86EFAC] shrink-0" aria-hidden="true" />
                    <div className="text-left">
                      <strong className="block text-xs font-bold text-white">Chứng nhận QR</strong>
                      <span className="block text-[11px] text-white/85">Định danh lô gốc</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Passport Body */}
              <div className="space-y-6 p-6 sm:p-8">
                {warning ? (
                  <div
                    role="alert"
                    className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-[#FEFCE8] p-4 font-semibold text-[#A16207]"
                  >
                    <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <p>{warning}</p>
                  </div>
                ) : (
                  <>
                    {/* Farm Producer Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
                      <div className="flex items-center gap-3.5">
                        {trace.farm_image_url ? (
                          <img
                            src={apiMediaUrl(trace.farm_image_url)}
                            className="size-14 rounded-2xl border border-[#BBF7D0] object-cover shadow-xs"
                            alt={trace.farm_name || 'Ảnh đại diện nhà vườn'}
                          />
                        ) : (
                          <div className="flex size-14 items-center justify-center rounded-2xl bg-white border border-[#BBF7D0] text-[#15803D]">
                            <Sprout className="h-7 w-7" aria-hidden="true" />
                          </div>
                        )}
                        <div>
                          <span className="text-xs font-bold text-[#15803D] block">
                            Nhà vườn sản xuất
                          </span>
                          <p className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                            {trace.farm_name}
                          </p>
                          {trace.region && (
                            <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#475569]">
                              <MapPin className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                              <span>{trace.region}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 3-Milestone Freshness Timeline */}
                    <dl className="grid gap-3.5 sm:grid-cols-3">
                      <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#15803D]">
                          <Calendar className="h-4 w-4" aria-hidden="true" />
                          <dt>Ngày thu hoạch</dt>
                        </div>
                        <dd className="mt-2 font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                          {batchDate(trace.harvest_date)}
                        </dd>
                      </div>

                      <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#15803D]">
                          <PackageCheck className="h-4 w-4" aria-hidden="true" />
                          <dt>Ngày đóng gói</dt>
                        </div>
                        <dd className="mt-2 font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                          {batchDate(trace.packed_at)}
                        </dd>
                      </div>

                      <div className="rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] p-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#A16207]">
                          <Clock className="h-4 w-4" aria-hidden="true" />
                          <dt>Hạn dùng khuyến nghị</dt>
                        </div>
                        <dd className="mt-2 font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                          {batchDate(trace.expires_on)}
                        </dd>
                      </div>
                    </dl>

                    {/* AI Quality Grading Card */}
                    <div className="space-y-2.5 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#15803D]">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        <span>Kết quả phân loại chất lượng AI Vision</span>
                      </div>
                      <PredictionDetails prediction={trace.prediction} />
                    </div>

                    {/* Action Buttons */}
                    {productPath && (
                      <div className="flex flex-wrap gap-3 pt-2">
                        <Link
                          className="cursor-pointer inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#A16207] hover:bg-[#854D0E] px-5 text-sm font-bold text-white shadow-xs transition-colors"
                          to={productPath}
                        >
                          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                          <span>Mua lại sản phẩm</span>
                        </Link>
                        <Link
                          className="cursor-pointer inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-[#15803D] bg-white hover:bg-[#F0FDF4] px-5 text-sm font-bold text-[#15803D] transition-colors"
                          to={`${productPath}#product-reviews`}
                        >
                          <Star className="h-4 w-4" aria-hidden="true" />
                          <span>Gửi đánh giá</span>
                        </Link>
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>

            {/* 4-Angle Actual Capture Photos with Interactive Zoom Lightbox */}
            {!warning && trace.photos?.length > 0 && (
              <section className={card}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D]">
                      Ảnh đóng gói thực tế 4 góc
                    </h2>
                    <p className="text-xs text-[#475569] mt-0.5">
                      4 góc chụp thực tế của lô nông sản tại thời điểm xuất vườn. Chọn góc chụp để phóng to chi tiết.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CAPTURE_ANGLES.map(([angle, label]) => {
                      const photo = trace.photos.find((item) => item.angle === angle);
                      if (!photo) return null;
                      return (
                        <button
                          key={angle}
                          type="button"
                          onClick={() =>
                            setZoomPhoto({
                              angle,
                              url: apiMediaUrl(photo.image_path),
                              label,
                            })
                          }
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1.5 text-xs font-bold text-[#14532D] transition-colors hover:border-[#15803D] hover:bg-[#DCFCE7] hover:text-[#15803D]"
                        >
                          <ZoomIn className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="[&_figure]:transition [&_figure]:duration-200 [&_figure:hover]:shadow-md">
                  <BatchPhotos photos={trace.photos} publicPhotos />
                </div>
              </section>
            )}

            {/* Certificates Section */}
            {!warning && trace.certificates?.length > 0 && (
              <section className={card}>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] shrink-0">
                    <Award className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D]">
                      Chứng nhận canh tác
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Hồ sơ tiêu chuẩn canh tác đã đăng ký của nhà vườn cho lô sản phẩm này
                    </p>
                  </div>
                </div>

                <ul className="grid gap-3 sm:grid-cols-2">
                  {trace.certificates.map((cert) => (
                    <li
                      key={cert.id || cert.cert_type}
                      className="flex items-center justify-between rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4"
                    >
                      <div className="flex items-center gap-3">
                        <CheckCircle2
                          className="h-5 w-5 text-[#15803D] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-bold text-sm text-[#14532D]">
                          {cert.cert_type} · {cert.verified_at ? 'Đã xác minh' : 'Chưa xác minh'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {/* Lightbox Modal for Zooming 4 Photos */}
        {zoomPhoto && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Phóng to ảnh ${zoomPhoto.label}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
            onClick={() => setZoomPhoto(null)}
          >
            <div
              className="relative max-w-3xl w-full overflow-hidden rounded-3xl border border-[#BBF7D0] bg-white p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 pb-3">
                <strong className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                  Góc chụp thực tế: {zoomPhoto.label}
                </strong>
                <button
                  type="button"
                  onClick={() => setZoomPhoto(null)}
                  className="cursor-pointer flex h-9 w-9 items-center justify-center rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-[#14532D] hover:bg-[#DCFCE7]"
                  aria-label="Đóng ảnh phóng to"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <img
                src={zoomPhoto.url}
                alt={`Góc chụp thực tế ${zoomPhoto.label}`}
                className="max-h-[68vh] w-full rounded-2xl object-contain bg-[#F0FDF4]"
              />
              {trace?.photos?.length > 1 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
                  {CAPTURE_ANGLES.map(([angle, label]) => {
                    const photo = trace.photos.find((item) => item.angle === angle);
                    if (!photo) return null;
                    const active = zoomPhoto.angle === angle;
                    return (
                      <button
                        key={angle}
                        type="button"
                        onClick={() =>
                          setZoomPhoto({
                            angle,
                            url: apiMediaUrl(photo.image_path),
                            label,
                          })
                        }
                        className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors ${
                          active
                            ? 'bg-[#15803D] text-white border-[#15803D]'
                            : 'bg-[#F0FDF4] text-[#14532D] border-[#BBF7D0] hover:border-[#15803D]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
