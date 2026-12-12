import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Layers,
  MapPin,
  PackagePlus,
  QrCode,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  VideoOff,
} from 'lucide-react';
import { BatchPhotos, PredictionDetails } from '../../components/BatchDetails';
import { BATCH_STATUS, CAPTURE_ANGLES, batchDate, batchError } from '../../utils/batches';
import { batchesAPI, productsAPI } from '../../services/api';

const STATUS_BADGE = {
  draft: 'bg-slate-100 text-[#475569] border-slate-300',
  captured: 'bg-sky-50 text-sky-800 border-sky-200',
  needs_review: 'bg-amber-50 text-[#A16207] border-amber-300',
  classified: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
  published: 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]',
  sold_out: 'bg-stone-100 text-stone-700 border-stone-300',
  expired: 'bg-orange-50 text-orange-800 border-orange-200',
  revoked: 'bg-red-50 text-[#DC2626] border-red-200',
  rejected: 'bg-red-50 text-[#DC2626] border-red-200',
};

const WORKFLOW_STEPS = [
  { key: 'draft', step: 1, label: 'Khởi tạo & Chụp 4 góc' },
  { key: 'captured', step: 2, label: 'AI Chấm chất lượng' },
  { key: 'classified', step: 3, label: 'Xác nhận mở bán' },
  { key: 'published', step: 4, label: 'Phát hành Tem QR' },
];

function getStepIndex(status) {
  if (status === 'draft') return 0;
  if (status === 'captured' || status === 'needs_review') return 1;
  if (status === 'classified') return 2;
  if (['published', 'sold_out'].includes(status)) return 3;
  return 0;
}

function CreateBatch({ products, create, busy }) {
  const [today] = useState(() =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
  );
  const eligible = products.filter(
    (product) => (product.unit || 'kg').toLowerCase().trim() === 'kg'
  );

  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    create({ ...fields, quantity_kg: Number(fields.quantity_kg) });
  }

  return (
    <section className="rounded-xl border border-[#BBF7D0] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center shrink-0">
            <PackagePlus className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-['Lora',serif] text-base font-bold text-[#14532D]">
              Tạo lô hàng thu hoạch mới
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Khởi tạo lô nông sản bán theo kg để chụp đối chứng 4 góc và cấp mã QR truy xuất nguồn gốc.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] whitespace-nowrap">
          Đơn vị: kg
        </span>
      </div>

      {eligible.length ? (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="batch-product" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Sản phẩm bán theo kg
            </label>
            <select
              id="batch-product"
              name="product_id"
              required
              defaultValue=""
              className="cursor-pointer w-full h-10 px-3 rounded-lg border border-[#BBF7D0] bg-white text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
            >
              <option value="" disabled>
                Chọn sản phẩm
              </option>
              {eligible.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="batch-harvest" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Ngày thu hoạch
            </label>
            <input
              id="batch-harvest"
              type="date"
              name="harvest_date"
              max={today}
              defaultValue={today}
              required
              className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
            />
          </div>

          <div>
            <label htmlFor="batch-expires" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Hạn dùng dự kiến
            </label>
            <input
              id="batch-expires"
              type="date"
              name="expires_on"
              min={today}
              required
              className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
            />
          </div>

          <div>
            <label htmlFor="batch-qty" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Khối lượng lô (kg)
            </label>
            <input
              id="batch-qty"
              type="number"
              inputMode="decimal"
              name="quantity_kg"
              min="0.001"
              step="0.001"
              placeholder="VD: 120.5"
              required
              className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] tabular-nums focus:outline-none focus:border-[#15803D]"
            />
          </div>

          <div>
            <label htmlFor="batch-region" className="block text-xs font-semibold text-[#14532D] mb-1.5">
              Xã và tỉnh vùng trồng
            </label>
            <input
              id="batch-region"
              name="region"
              maxLength={180}
              placeholder="VD: Xã Xuân Trường, Lâm Đồng"
              className="w-full h-10 px-3 rounded-lg border border-[#BBF7D0] text-sm text-[#14532D] focus:outline-none focus:border-[#15803D]"
            />
            <small className="mt-1 block text-[11px] text-[#475569]">
              Thông tin hiển thị khi khách quét tem QR. Chỉ ghi tên xã và tỉnh.
            </small>
          </div>

          <div className="sm:col-span-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <PackagePlus className="w-4 h-4" aria-hidden="true" />
              Lưu nháp &amp; Chuyển sang chụp 4 góc
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4] p-5 text-xs text-[#14532D] flex flex-wrap items-center justify-between gap-3">
          <p>
            Gian hàng chưa có sản phẩm tính theo đơn vị <strong>kg</strong> để tạo lô truy xuất.
          </p>
          <Link
            to="/seller/products"
            className="cursor-pointer inline-flex items-center px-3.5 py-2 rounded-lg border border-[#15803D] bg-white text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
          >
            Thêm sản phẩm bán theo kg
          </Link>
        </div>
      )}
    </section>
  );
}

function Capture({ batch, run, busy }) {
  const video = useRef(null);
  const stream = useRef(null);
  const cameraRequest = useRef(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [openingCamera, setOpeningCamera] = useState(false);
  const [now, setNow] = useState(Date.now);
  const session = batch.session;
  const expiresAt = session ? Date.parse(session.expires_at) : 0;
  const active = expiresAt > now;
  const next = CAPTURE_ANGLES.find(
    ([angle]) => !batch.photos?.some((photo) => photo.angle === angle)
  );
  const completedCount = batch.photos?.length || 0;

  const stopCamera = useCallback(() => {
    cameraRequest.current += 1;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCameraReady(false);
    setOpeningCamera(false);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (expiresAt && expiresAt <= time && stream.current) stopCamera();
    }, 1000);
    return () => {
      window.clearInterval(timer);
      cameraRequest.current += 1;
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, [expiresAt, stopCamera]);

  async function openCamera() {
    setCameraError('');
    setOpeningCamera(true);
    const requestId = ++cameraRequest.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Mở trang bằng HTTPS hoặc localhost để sử dụng camera.');
      }
      const capture = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
      });
      if (requestId !== cameraRequest.current || !video.current) {
        capture.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = capture;
      video.current.srcObject = capture;
      await video.current.play();
      if (requestId === cameraRequest.current) setCameraReady(true);
    } catch (error) {
      if (requestId !== cameraRequest.current) return;
      stopCamera();
      setCameraError(
        error.name === 'NotAllowedError'
          ? 'Hãy cấp quyền camera trong trình duyệt và thử lại.'
          : error.name === 'Error'
            ? error.message
            : 'Camera chưa sẵn sàng. Kiểm tra thiết bị và thử lại.'
      );
    } finally {
      if (requestId === cameraRequest.current) setOpeningCamera(false);
    }
  }

  function takePhoto() {
    setCameraError('');
    const frame = video.current;
    if (!active || !next || !frame?.videoWidth || frame.readyState < 2) {
      setCameraError('Chờ camera hiển thị hình ảnh và kiểm tra hạn của phiên chụp.');
      return;
    }
    const [angle] = next;
    run(async () => {
      const canvas = document.createElement('canvas');
      const ratio = Math.min(1, 1600 / Math.max(frame.videoWidth, frame.videoHeight));
      canvas.width = Math.round(frame.videoWidth * ratio);
      canvas.height = Math.round(frame.videoHeight * ratio);
      canvas.getContext('2d').drawImage(frame, 0, 0, canvas.width, canvas.height);
      const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (!image) throw new Error('Không lưu được ảnh từ camera');
      return (await batchesAPI.capture(batch.id, session.id, angle, image)).data;
    });
  }

  return (
    <div className="space-y-4 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-4 sm:p-5">
      {/* 4-Angle Progress Indicators */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-xs font-bold text-[#14532D]">
            Tiến độ chụp kiểm định 4 góc ({completedCount}/4 góc)
          </strong>
          <span className="text-xs text-[#475569]">
            Chụp trực tiếp từ camera thiết bị tại vườn
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {CAPTURE_ANGLES.map(([angleKey, label], idx) => {
            const done = batch.photos?.some((photo) => photo.angle === angleKey);
            const isCurrent = next?.[0] === angleKey;
            return (
              <div
                key={angleKey}
                className={`rounded-xl border px-3 py-2.5 text-xs flex items-center justify-between gap-2 transition-colors ${
                  done
                    ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]'
                    : isCurrent
                      ? 'bg-white border-[#15803D] text-[#14532D] ring-2 ring-[#15803D]/15'
                      : 'bg-white/75 border-[#BBF7D0] text-[#475569]'
                }`}
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold block opacity-80">Góc {idx + 1}</span>
                  <strong className="font-bold truncate block">{label}</strong>
                </div>
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                ) : isCurrent ? (
                  <Camera className="w-4 h-4 text-[#A16207] shrink-0" aria-hidden="true" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-[#BBF7D0] shrink-0" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Start or Renew Capture Session */}
      {!active && !!next && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-white p-4">
          <div className="space-y-1 max-w-xl">
            <strong className="text-sm font-bold text-[#14532D] block">
              {session ? 'Phiên chụp đã hết thời hạn' : 'Bắt đầu phiên chụp xác thực tại vườn'}
            </strong>
            <p className="text-xs text-[#475569] leading-relaxed">
              {session
                ? 'Phiên cũ đã hết hạn. Mở phiên mới để nhận mã thử thách 4 số và chụp lại đủ 4 góc.'
                : 'Hệ thống sẽ cấp một mã thử thách 4 chữ số. Ghi mã này lên giấy đặt cạnh lô nông sản khi chụp góc Tổng thể.'}
            </p>
          </div>
          <button
            type="button"
            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#A16207] hover:bg-[#854D0E] text-white text-xs font-semibold shrink-0 transition-colors disabled:opacity-50"
            disabled={busy}
            onClick={() => {
              stopCamera();
              run(async () => {
                const { data } = await batchesAPI.startCapture(batch.id);
                const current = await batchesAPI.get(batch.id);
                return { ...current.data, session: data };
              });
            }}
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            {session ? 'Mở phiên chụp mới' : 'Mở phiên chụp'}
          </button>
        </div>
      )}

      {/* Active Session & Prominent 4-Digit Challenge Code Card */}
      {active && next && (
        <div className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-[1.15fr_1fr] items-stretch">
            {/* Challenge Code Placard */}
            <div className="rounded-xl border-2 border-[#15803D] bg-white p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 shadow-xs">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D]">
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                  Mã thử thách 4 chữ số
                </span>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Viết rõ mã này lên giấy và đặt cạnh rổ nông sản trong khung hình{' '}
                  <strong className="text-[#14532D]">Tổng thể</strong>.
                </p>
                <p className="text-xs font-semibold text-[#A16207] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Hết hạn lúc{' '}
                  {new Date(session.expires_at).toLocaleTimeString('vi-VN', {
                    timeZone: 'Asia/Ho_Chi_Minh',
                  })}
                </p>
              </div>
              <div className="px-5 py-3 rounded-xl bg-[#14532D] text-white text-center shrink-0 border-2 border-[#A16207]">
                <span className="text-[11px] text-[#BBF7D0] block font-semibold">
                  Mã phiên
                </span>
                <strong className="font-mono text-3xl font-black tracking-[0.22em] block mt-0.5 text-white tabular-nums">
                  {session.challenge_code}
                </strong>
              </div>
            </div>

            {/* Current Angle Instruction */}
            <div className="rounded-xl border border-[#BBF7D0] bg-white p-4 flex flex-col justify-between">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-xs font-semibold">
                  Đang chụp góc {batch.photos.length + 1}/4
                </span>
                <h3 className="font-['Lora',serif] text-base font-bold text-[#14532D] mt-1.5">
                  {next[1]}
                </h3>
                <p className="mt-1 text-xs text-[#475569] leading-relaxed">{next[2]}</p>
              </div>

              <div className="flex flex-wrap gap-2 pt-3">
                {cameraReady ? (
                  <>
                    <button
                      type="button"
                      className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      disabled={busy}
                      onClick={takePhoto}
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      Chụp góc {next[1].toLowerCase()}
                    </button>
                    <button
                      type="button"
                      className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4] text-xs font-semibold transition-colors"
                      disabled={busy}
                      onClick={stopCamera}
                    >
                      <VideoOff className="w-4 h-4" aria-hidden="true" />
                      Tắt camera
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    disabled={busy || openingCamera}
                    onClick={openCamera}
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    {openingCamera ? 'Đang mở camera…' : 'Bật camera chụp trực tiếp'}
                  </button>
                )}
              </div>
            </div>
          </div>

          <video
            ref={video}
            autoPlay
            muted
            playsInline
            aria-label="Khung xem trước camera"
            className={
              cameraReady
                ? 'aspect-video max-h-[380px] w-full rounded-2xl border-2 border-[#14532D] bg-[#0d1f18] object-contain shadow-md'
                : 'hidden'
            }
          />
        </div>
      )}

      {cameraError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{cameraError}</span>
        </div>
      )}
    </div>
  );
}

export default function SellerBatches() {
  const [params, setParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = batches.find((batch) => batch.id === params.get('id'));

  useEffect(() => {
    let active = true;
    Promise.all([productsAPI.manage(), batchesAPI.list()])
      .then(([catalog, result]) => {
        if (!active) return;
        setProducts(catalog.data.items || []);
        setBatches(result.data.items || []);
      })
      .catch((failure) => {
        if (active) setError(batchError(failure));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      const updated = await action();
      if (updated) {
        setBatches((list) =>
          list.some((batch) => batch.id === updated.id)
            ? list.map((batch) => (batch.id === updated.id ? updated : batch))
            : [updated, ...list]
        );
        setParams({ id: updated.id }, { replace: true });
      }
    } catch (failure) {
      setError(batchError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function downloadLabel() {
    const { data } = await batchesAPI.label(selected.id);
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selected.lot_code}.pdf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const publishedCount = batches.filter((b) => b.status === 'published').length;
  const reviewCount = batches.filter((b) => b.status === 'needs_review').length;

  return (
    <section className="max-w-[1400px] mx-auto w-full space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif] text-[#14532D]">
      {/* Page Heading */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#BBF7D0]">
        <div>
          <h1 className="font-['Lora',serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            Lô thu hoạch &amp; Tem truy xuất QR
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Khởi tạo lô bán theo kg, chụp 4 góc kèm mã thử thách 4 số, chấm điểm AI và xuất bản tem QR PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-[#15803D] text-xs font-semibold">
            {publishedCount} lô đang mở bán
          </span>
          {reviewCount > 0 && (
            <span className="px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-[#A16207] text-xs font-semibold">
              {reviewCount} lô chờ kiểm duyệt
            </span>
          )}
        </div>
      </header>

      {error && (
        <div
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-[#DC2626]"
          role="alert"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-[#BBF7D0] bg-white p-10 text-center text-xs text-[#475569]" role="status">
          Đang tải danh sách lô thu hoạch…
        </div>
      )}

      {busy && (
        <div
          role="status"
          className="inline-flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2 text-xs font-semibold text-[#15803D]"
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <span>Đang xử lý yêu cầu…</span>
        </div>
      )}

      {!loading &&
        (selected ? (
          <section className="rounded-xl border border-[#BBF7D0] bg-white p-5 sm:p-6 space-y-5">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCFCE7] pb-4">
              <button
                type="button"
                className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4] transition-colors disabled:opacity-50"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setParams({});
                }}
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Về danh sách lô
              </button>

              <span
                className={`inline-flex items-center px-3 py-1 rounded-md border text-xs font-semibold ${
                  STATUS_BADGE[selected.status] || STATUS_BADGE.draft
                }`}
              >
                {BATCH_STATUS[selected.status] || selected.status}
              </span>
            </div>

            {/* 4-Step Workflow Stepper */}
            <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {WORKFLOW_STEPS.map((step, idx) => {
                const currentIdx = getStepIndex(selected.status);
                const done = idx < currentIdx || selected.status === 'published';
                const active = idx === currentIdx;
                return (
                  <li
                    key={step.key}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                      done
                        ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]'
                        : active
                          ? 'bg-[#14532D] border-[#14532D] text-white'
                          : 'bg-[#F0FDF4]/60 border-[#BBF7D0] text-[#475569]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                    ) : (
                      <span
                        className={`w-5 h-5 rounded-full grid place-items-center text-[11px] font-bold shrink-0 ${
                          active ? 'bg-[#A16207] text-white' : 'bg-white border border-[#BBF7D0] text-[#475569]'
                        }`}
                      >
                        {step.step}
                      </span>
                    )}
                    <span className="truncate">{step.label}</span>
                  </li>
                );
              })}
            </ol>

            {/* Batch Metadata Header */}
            <div className="grid gap-4 sm:grid-cols-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/70 p-4">
              <div>
                <span className="text-xs font-semibold text-[#475569] block">
                  Nông sản &amp; Mã lô
                </span>
                <h2 className="font-['Lora',serif] text-lg font-bold text-[#14532D] mt-0.5">
                  {selected.product_name}
                </h2>
                <p className="text-xs font-mono font-bold text-[#15803D] mt-1">
                  {selected.lot_code}
                </p>
              </div>

              <div>
                <span className="text-xs font-semibold text-[#475569] block">
                  Tồn kho lô thu hoạch
                </span>
                <strong className="font-['Lora',serif] text-lg font-bold text-[#14532D] flex items-center gap-1.5 mt-1 tabular-nums">
                  <Scale className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                  {selected.remaining_kg}/{selected.quantity_kg} kg
                </strong>
                {selected.region && (
                  <span className="text-xs text-[#475569] flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    {selected.region}
                  </span>
                )}
              </div>

              <div>
                <span className="text-xs font-semibold text-[#475569] block">
                  Thời gian thu hoạch &amp; hạn dùng
                </span>
                <p className="text-xs font-semibold text-[#14532D] flex items-center gap-1.5 mt-1">
                  <Calendar className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  Thu hoạch: {batchDate(selected.harvest_date)}
                </p>
                <p className="text-xs text-[#475569] mt-1">
                  Hạn dùng: {batchDate(selected.expires_on)}
                </p>
              </div>
            </div>

            {/* Live Camera Capture Section when draft */}
            {selected.status === 'draft' && (
              <Capture
                key={`${selected.id}-${selected.session?.id || ''}`}
                batch={selected}
                run={run}
                busy={busy}
              />
            )}

            {/* Photos, Prediction & Actions */}
            <div className="space-y-4">
              <BatchPhotos photos={selected.photos} />
              <PredictionDetails prediction={selected.prediction} />

              {selected.review_reason && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-[#A16207]">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{selected.review_reason}</span>
                </div>
              )}

              {selected.prediction?.auto_approved && selected.status === 'classified' && (
                <p className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs font-medium text-[#14532D]" role="status">
                  Lô đã được tự động duyệt: độ tươi từ 75/100 và chất lượng Loại 1 hoặc Loại 2. Bạn có thể xác nhận mở bán.
                </p>
              )}

              {selected.status === 'classified' &&
                !products.find((product) => product.id === selected.product_id)
                  ?.batch_managed && (
                  <p className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs font-medium text-[#14532D]">
                    Sau khi mở bán lô đầu tiên, số lượng có thể đặt của sản phẩm sẽ được tính tự động từ các lô còn hạn.
                  </p>
                )}

              <div className="flex flex-wrap gap-2.5 pt-2">
                {(selected.status === 'captured' ||
                  (['needs_review', 'classified'].includes(selected.status) && selected.prediction?.model_used === 'demo')) && (
                  <button
                    type="button"
                    className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    disabled={busy}
                    onClick={() =>
                      run(async () => (await batchesAPI.classify(selected.id)).data)
                    }
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    {selected.prediction?.model_used === 'demo' ? 'Phân tích lại bằng AI' : 'Phân loại chất lượng AI'}
                  </button>
                )}

                {selected.status === 'classified' && selected.prediction?.model_used !== 'demo' && (
                  <button
                    type="button"
                    className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    disabled={busy}
                    onClick={() =>
                      run(async () => (await batchesAPI.publish(selected.id)).data)
                    }
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Xác nhận mở bán
                  </button>
                )}

                {selected.status === 'needs_review' && (
                  <button
                    type="button"
                    className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4] text-xs font-semibold transition-colors disabled:opacity-50"
                    disabled={busy}
                    onClick={() => run(async () => (await batchesAPI.get(selected.id)).data)}
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    Cập nhật trạng thái
                  </button>
                )}

                {['published', 'sold_out'].includes(selected.status) &&
                  selected.trace_path && (
                    <>
                      <button
                        type="button"
                        className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#A16207] hover:bg-[#854D0E] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                        disabled={busy}
                        onClick={() => run(downloadLabel)}
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        Tải tem QR PDF
                      </button>
                      <Link
                        className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#BBF7D0] bg-white text-[#15803D] hover:bg-[#F0FDF4] text-xs font-semibold transition-colors"
                        to={selected.trace_path}
                      >
                        <ExternalLink className="w-4 h-4" aria-hidden="true" />
                        Xem trang truy xuất
                      </Link>
                    </>
                  )}
              </div>
            </div>
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12 items-start">
            {/* Left column: Create new batch */}
            <div className="lg:col-span-5">
              <CreateBatch
                products={products}
                create={(data) => run(async () => (await batchesAPI.create(data)).data)}
                busy={busy}
              />
            </div>

            {/* Right column: List of created batches */}
            <section className="lg:col-span-7 rounded-xl border border-[#BBF7D0] bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-[#DCFCE7] pb-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] grid place-items-center shrink-0">
                    <Layers className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-['Lora',serif] text-base font-bold text-[#14532D]">
                      Lô hàng đã khởi tạo ({batches.length})
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Chọn một lô để chụp 4 góc đối chứng, chấm điểm AI hoặc tải tem QR PDF
                    </p>
                  </div>
                </div>
              </div>

              {batches.length ? (
                <ul className="divide-y divide-[#DCFCE7]">
                  {batches.map((batch) => {
                    const badgeStyle = STATUS_BADGE[batch.status] || STATUS_BADGE.draft;
                    return (
                      <li key={batch.id} className="py-1.5 first:pt-0 last:pb-0">
                        <Link
                          className="cursor-pointer flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-3 hover:bg-[#F0FDF4] transition-colors"
                          to={`?id=${encodeURIComponent(batch.id)}`}
                          onClick={() => setError('')}
                        >
                          <div className="space-y-1 min-w-0">
                            <strong className="block font-['Lora',serif] text-sm font-bold text-[#14532D]">
                              {batch.product_name}
                            </strong>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                              <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
                                {batch.lot_code}
                              </span>
                              <span className="font-semibold text-[#14532D] tabular-nums">
                                {batch.remaining_kg ?? batch.quantity_kg}/{batch.quantity_kg} kg
                              </span>
                              {batch.harvest_date && (
                                <span>Thu hoạch {batchDate(batch.harvest_date)}</span>
                              )}
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap ${badgeStyle}`}
                          >
                            {BATCH_STATUS[batch.status] || batch.status}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4] p-8 text-center text-xs text-[#475569]">
                  Chưa có lô hàng nào. Điền biểu mẫu bên trái để khởi tạo lô thu hoạch đầu tiên.
                </div>
              )}
            </section>
          </div>
        ))}
    </section>
  );
}
