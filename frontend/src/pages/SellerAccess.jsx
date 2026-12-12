import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Flag,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Leaf,
  Lock,
  MapPin,
  MessageSquare,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Sprout,
  Star,
  Store,
  UploadCloud,
  Users,
  XCircle,
} from 'lucide-react';
import { authAPI, communityAPI, productsAPI, sellersAPI } from '../services/api';
import { getToken, getUser, setAuth, hasRole, clearAuth } from '../store/authStore';
import { reportTarget } from './Marketplace';
import toast from 'react-hot-toast';

const statusLabels = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Bị từ chối' };

const fieldClass =
  'w-full min-h-11 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#14532D] placeholder:text-[#475569]/70 transition-colors duration-200 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20';

const primaryGoldButton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A16207] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#854D0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';

const primaryLeafButton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#15803D] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#14532D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';

const secondaryLeafButton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#15803D] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#15803D] transition-colors duration-200 hover:bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50';

const errorMessage = (error, fallback) =>
  typeof error.response?.data?.detail === 'string' ? error.response.data.detail : fallback;

export function SellerApplication({ edit = false }) {
  const [profile, setProfile] = useState(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [identityFileName, setIdentityFileName] = useState('');
  const [certFileName, setCertFileName] = useState('');

  useEffect(() => {
    sellersAPI
      .me()
      .then(({ data }) => {
        setProfile(data);
        if (data?.status === 'approved' && !getUser()?.roles?.includes('SELLER')) {
          authAPI
            .getMe()
            .then(({ data: user }) => setAuth(getToken(), user))
            .catch(() => {});
        }
      })
      .catch((err) => setError(errorMessage(err, 'Không tải được hồ sơ nhà vườn')));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!form.get('certification')?.size) form.delete('certification');
    setBusy(true);
    setError('');
    try {
      if (edit) {
        const data = Object.fromEntries(form);
        await sellersAPI.update(profile.user_id, { ...data, image_url: data.image_url || null });
        toast.success('Đã cập nhật hồ sơ nhà vườn');
      } else {
        const response = await sellersAPI.apply(form);
        setProfile(response.data);
      }
    } catch (err) {
      setError(errorMessage(err, 'Không thể lưu hồ sơ. Kiểm tra lại các trường và tệp đính kèm.'));
    } finally {
      setBusy(false);
    }
  };

  const activeStep =
    profile?.status === 'approved' ? 3 : profile?.status === 'pending' ? 3 : 1;

  return (
    <section className="content max-w-4xl space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      {/* Header banner */}
      <div className="relative overflow-hidden rounded-3xl border border-[#BBF7D0] bg-gradient-to-br from-[#14532D] via-[#15803D] to-[#166534] p-6 sm:p-8 text-white shadow-sm">
        <div className="relative z-10 max-w-2xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold border border-white/20">
            <Sprout className="h-3.5 w-3.5 text-[#BBF7D0]" />
            Đối tác Nhà vườn AgriXanh
          </span>
          <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {edit ? 'Hồ sơ nhà vườn' : 'Đăng ký làm người bán'}
          </h1>
          <p className="max-w-[65ch] text-sm text-[#F0FDF4]/90 leading-relaxed">
            {edit
              ? 'Cập nhật thông tin vùng trồng, câu chuyện canh tác và hình ảnh nhận diện gian hàng của bạn trên sàn.'
              : 'Đưa nông sản tươi từ vườn tới thẳng bàn ăn. Hồ sơ được xác minh minh bạch cùng chứng nhận VietGAP hoặc Hữu cơ.'}
          </p>
        </div>
      </div>

      {/* 3-Step Sequence Bar */}
      {!edit && (
        <div className="grid gap-3 rounded-2xl border border-[#BBF7D0] bg-white p-4 sm:grid-cols-3 shadow-xs">
          {[
            {
              step: 1,
              title: 'Điền hồ sơ nông trại',
              desc: 'Tên nhà vườn, vùng trồng và mô tả canh tác',
              done: profile?.status === 'pending' || profile?.status === 'approved',
            },
            {
              step: 2,
              title: 'Tải CCCD & Chứng nhận',
              desc: 'Giấy tờ định danh và VietGAP hoặc Hữu cơ',
              done: profile?.status === 'pending' || profile?.status === 'approved',
            },
            {
              step: 3,
              title: 'Admin xét duyệt',
              desc: 'Xác minh nguồn gốc và mở kênh bán hàng',
              done: profile?.status === 'approved',
            },
          ].map((item) => {
            const isCurrent = activeStep === item.step && !item.done;
            return (
              <div
                key={item.step}
                className={`flex items-start gap-3 rounded-xl p-3.5 transition-colors duration-200 ${
                  item.done
                    ? 'bg-[#F0FDF4] border border-[#BBF7D0]'
                    : isCurrent
                      ? 'bg-[#F0FDF4]/50 border border-[#15803D]/50'
                      : 'bg-white border border-slate-100'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    item.done
                      ? 'bg-[#15803D] text-white'
                      : isCurrent
                        ? 'bg-[#14532D] text-white'
                        : 'bg-[#F0FDF4] text-[#475569] border border-[#BBF7D0]'
                  }`}
                >
                  {item.done ? <CheckCircle2 className="h-4 w-4" /> : item.step}
                </span>
                <div className="min-w-0">
                  <strong className="block text-xs font-bold text-[#14532D]">{item.title}</strong>
                  <span className="mt-0.5 block text-[11px] text-[#475569] leading-snug">
                    {item.desc}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-[#DC2626]"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {profile === undefined && !error && (
        <div
          role="status"
          className="rounded-2xl border border-[#BBF7D0] bg-white p-6 flex items-center gap-3 text-sm text-[#475569]"
        >
          <Clock className="h-4 w-4 animate-spin text-[#15803D]" />
          <span>Đang tải hồ sơ…</span>
        </div>
      )}

      {/* Profile Status Card */}
      {profile && !edit && (
        <div
          className={`rounded-2xl border p-6 shadow-xs transition-colors duration-200 ${
            profile.status === 'approved'
              ? 'border-[#BBF7D0] bg-[#F0FDF4]'
              : profile.status === 'rejected'
                ? 'border-red-200 bg-red-50/70'
                : 'border-amber-200 bg-amber-50/70'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  profile.status === 'approved'
                    ? 'bg-[#15803D] text-white'
                    : profile.status === 'rejected'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#A16207] text-white'
                }`}
              >
                {profile.status === 'approved' ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : profile.status === 'rejected' ? (
                  <XCircle className="h-6 w-6" />
                ) : (
                  <Clock className="h-6 w-6" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                    {profile.farm_name}
                  </strong>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold ${
                      profile.status === 'approved'
                        ? 'bg-[#15803D] text-white'
                        : profile.status === 'rejected'
                          ? 'bg-red-100 text-[#DC2626] border border-red-300'
                          : 'bg-amber-100 text-[#A16207] border border-amber-300'
                    }`}
                  >
                    {statusLabels[profile.status]}
                  </span>
                </div>
                {profile.region && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                    <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
                    {profile.region}
                  </p>
                )}
              </div>
            </div>

            {profile.status === 'approved' && (
              <Link to="/seller" className={primaryGoldButton}>
                <Store className="h-4 w-4" />
                Mở kênh người bán
              </Link>
            )}
          </div>

          {profile.reject_reason && (
            <div className="mt-4 rounded-xl border border-red-200 bg-white p-3.5 text-sm text-[#DC2626]">
              <strong className="block text-xs font-bold mb-1">
                Lý do cần bổ sung hồ sơ
              </strong>
              <p className="text-[#14532D]">{profile.reject_reason}</p>
            </div>
          )}
        </div>
      )}

      {/* Application / Edit Form */}
      {((edit && profile?.status === 'approved') ||
        (!edit && (profile === null || profile?.status === 'rejected'))) && (
        <form
          onSubmit={save}
          className="rounded-2xl border border-[#BBF7D0] bg-white p-6 sm:p-7 shadow-xs space-y-6"
        >
          <div className="border-b border-[#BBF7D0]/60 pb-4">
            <h2 className="font-['Lora',Georgia,serif] text-lg sm:text-xl font-bold text-[#14532D]">
              {edit ? 'Thông tin gian hàng nhà vườn' : 'Thông tin đăng ký nhà vườn'}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] mt-1 max-w-[65ch]">
              Cung cấp thông tin chính xác về vùng trồng và quy trình canh tác để tạo niềm tin với người mua.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                <Store className="h-3.5 w-3.5 text-[#15803D]" />
                Tên nhà vườn
              </span>
              <input
                name="farm_name"
                className={fieldClass}
                required
                minLength={2}
                maxLength={180}
                placeholder="VD: Nông trại Cầu Đất Xanh"
                defaultValue={profile?.farm_name}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
                Vùng trồng
              </span>
              <input
                name="region"
                className={fieldClass}
                required
                minLength={2}
                maxLength={180}
                placeholder="VD: Đà Lạt, Lâm Đồng"
                defaultValue={profile?.region}
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
              <FileText className="h-3.5 w-3.5 text-[#15803D]" />
              Mô tả
            </span>
            <textarea
              name="description"
              className={`${fieldClass} min-h-28 resize-y`}
              rows={4}
              maxLength={4000}
              placeholder="Giới thiệu các giống cây chủ lực, phương pháp canh tác sạch và cam kết thu hoạch trong ngày…"
              defaultValue={profile?.description}
            />
          </label>

          {edit ? (
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                <ImageIcon className="h-3.5 w-3.5 text-[#15803D]" />
                URL ảnh nhà vườn
              </span>
              <input
                name="image_url"
                type="url"
                className={fieldClass}
                placeholder="https://..."
                defaultValue={profile.image_url}
              />
            </label>
          ) : (
            <div className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-['Lora',Georgia,serif] text-sm sm:text-base font-bold text-[#14532D]">
                    Hồ sơ pháp lý &amp; Chứng nhận chất lượng
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Giấy tờ chỉ hiển thị cho bạn và quản trị viên. Dùng PDF, JPEG hoặc PNG, tối đa 5 MB mỗi tệp.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col justify-between rounded-2xl border-2 border-dashed border-[#15803D]/45 bg-white p-4 transition-colors duration-200 hover:border-[#15803D] hover:bg-[#F0FDF4]/50 cursor-pointer">
                  <div>
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                      <UploadCloud className="h-4 w-4 text-[#15803D]" />
                      CCCD hoặc giấy tờ xác minh
                    </span>
                    <p className="mt-1.5 text-[11px] text-[#475569] leading-relaxed">
                      {identityFileName ? (
                        <span className="font-bold text-[#15803D]">Đã chọn: {identityFileName}</span>
                      ) : (
                        'Bắt buộc: Bản chụp rõ nét mặt trước CCCD hoặc giấy phép hộ kinh doanh'
                      )}
                    </p>
                  </div>
                  <input
                    name="identity"
                    type="file"
                    required
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setIdentityFileName(e.target.files?.[0]?.name || '')}
                    className="mt-3 block w-full cursor-pointer text-xs text-[#475569] file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-[#BBF7D0] file:bg-[#F0FDF4] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#15803D] hover:file:bg-[#DCFCE7]"
                  />
                </label>

                <div className="space-y-3 rounded-2xl border border-[#BBF7D0] bg-white p-4">
                  <label className="block space-y-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                      <Award className="h-4 w-4 text-[#15803D]" />
                      Loại chứng nhận (nếu có)
                    </span>
                    <select name="certification_type" className={`${fieldClass} cursor-pointer`}>
                      <option value="vietgap">VietGAP</option>
                      <option value="organic">Hữu cơ</option>
                    </select>
                  </label>

                  <label className="block space-y-1 cursor-pointer">
                    <span className="block text-xs font-bold text-[#14532D]">
                      Tệp chứng nhận
                    </span>
                    <p className="text-[11px] text-[#475569] mb-2">
                      {certFileName ? (
                        <span className="font-bold text-[#15803D]">Đã chọn: {certFileName}</span>
                      ) : (
                        'Tùy chọn: Đính kèm giấy chứng nhận VietGAP hoặc Hữu cơ'
                      )}
                    </p>
                    <input
                      name="certification"
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => setCertFileName(e.target.files?.[0]?.name || '')}
                      className="block w-full cursor-pointer text-xs text-[#475569] file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-[#BBF7D0] file:bg-[#F0FDF4] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#15803D] hover:file:bg-[#DCFCE7]"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end pt-2">
            <button disabled={busy} className={primaryGoldButton}>
              <CheckCircle2 className="h-4 w-4" />
              {busy ? 'Đang lưu…' : edit ? 'Lưu hồ sơ' : 'Gửi hồ sơ'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function SellerApplications() {
  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    sellersAPI
      .list(status)
      .then(({ data }) => {
        if (active) setItems(data.items);
      })
      .catch(() => {
        if (active) setError('Không tải được danh sách hồ sơ');
      });
    return () => {
      active = false;
    };
  }, [status]);

  const changeStatus = (nextStatus) => {
    if (nextStatus === status) return;
    setItems(null);
    setError('');
    setStatus(nextStatus);
  };

  const decide = async (event, id) => {
    event.preventDefault();
    const decision = event.nativeEvent.submitter.value;
    const reason = new FormData(event.currentTarget).get('reason');
    if (decision === 'rejected' && !reason.trim()) {
      setError('Nhập lý do trước khi từ chối');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await sellersAPI.decide(id, { status: decision, reason });
      setItems((previous) => previous.filter((item) => item.user_id !== id));
      toast.success(statusLabels[decision]);
    } catch (err) {
      setError(errorMessage(err, 'Không xử lý được hồ sơ'));
    } finally {
      setBusy(false);
    }
  };

  const download = async (document) => {
    try {
      const { data } = await sellersAPI.document(document.id);
      const url = URL.createObjectURL(data);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = document.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Không tải được giấy tờ');
    }
  };

  return (
    <section className="content space-y-6 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#BBF7D0] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] mb-1">
            <ShieldCheck className="h-4 w-4" />
            Kiểm duyệt Đối tác Nông sản
          </span>
          <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] tracking-tight">
            Duyệt hồ sơ nhà vườn
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            Đối chiếu giấy tờ định danh và chứng chỉ VietGAP hoặc Hữu cơ trước khi cấp quyền mở gian hàng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Interactive Tab Filter */}
          <div className="inline-flex rounded-xl border border-[#BBF7D0] bg-white p-1 shadow-xs">
            {Object.entries(statusLabels).map(([value, label]) => {
              const active = status === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeStatus(value)}
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[#15803D] ${
                    active
                      ? 'bg-[#15803D] text-white shadow-xs'
                      : 'text-[#475569] hover:bg-[#F0FDF4] hover:text-[#15803D]'
                  }`}
                >
                  {value === 'pending' && <Clock className="h-3.5 w-3.5" />}
                  {value === 'approved' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {value === 'rejected' && <XCircle className="h-3.5 w-3.5" />}
                  {label}
                </button>
              );
            })}
          </div>

          <label className="sr-only">
            Trạng thái hồ sơ
            <select value={status} onChange={(event) => changeStatus(event.target.value)}>
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!items && !error && (
        <div
          role="status"
          className="rounded-2xl border border-[#BBF7D0] bg-white p-6 flex items-center gap-3 text-sm text-[#475569]"
        >
          <Clock className="h-4 w-4 animate-spin text-[#15803D]" />
          <span>Đang tải hồ sơ…</span>
        </div>
      )}

      {items?.length === 0 && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-white flex flex-col items-center justify-center py-12 px-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] mb-3">
            <FileCheck2 className="h-7 w-7" />
          </div>
          <p className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
            Không có hồ sơ ở trạng thái này.
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Chuyển sang trạng thái khác để tra cứu lịch sử hồ sơ nhà vườn.
          </p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {items?.map((item) => (
          <article
            key={item.user_id}
            className="rounded-2xl border border-[#BBF7D0] bg-white p-6 shadow-xs flex flex-col justify-between space-y-4 transition-colors duration-200 hover:border-[#15803D]"
          >
            <div className="space-y-4">
              {/* Card Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#BBF7D0]/60 pb-4">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl rounded-bl-sm bg-[#F0FDF4] font-['Lora',Georgia,serif] text-lg font-bold text-[#15803D] border border-[#BBF7D0]">
                    {(item.farm_name || 'N').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                      {item.farm_name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#475569]">
                      <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
                      {item.region}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    status === 'approved'
                      ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                      : status === 'rejected'
                        ? 'bg-red-50 text-[#DC2626] border border-red-200'
                        : 'bg-amber-50 text-[#A16207] border border-amber-200'
                  }`}
                >
                  {statusLabels[status]}
                </span>
              </div>

              {item.description && (
                <div className="rounded-xl bg-[#F0FDF4]/60 p-3.5 text-xs text-[#14532D] leading-relaxed">
                  {item.description}
                </div>
              )}

              {item.reject_reason && (
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs text-[#DC2626]">
                  <strong className="font-bold">Lý do từ chối: </strong>
                  {item.reject_reason}
                </div>
              )}

              {/* Verification Documents */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#475569]">
                  Tài liệu xác minh ({item.documents?.length || 0})
                </span>
                <ul className="flex flex-wrap gap-2">
                  {item.documents.map((document) => {
                    const isPdf = document.filename?.toLowerCase().endsWith('.pdf');
                    return (
                      <li key={document.id}>
                        <button
                          type="button"
                          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 px-3.5 py-2 text-xs font-bold text-[#14532D] transition-colors duration-200 hover:border-[#15803D] hover:bg-[#F0FDF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
                          onClick={() => download(document)}
                        >
                          {isPdf ? (
                            <FileText className="h-4 w-4 text-[#DC2626]" />
                          ) : (
                            <ImageIcon className="h-4 w-4 text-[#15803D]" />
                          )}
                          <span className="max-w-[180px] truncate">Tải {document.filename}</span>
                          <Download className="h-3.5 w-3.5 text-[#15803D]" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            {status === 'pending' && (
              <form
                className="space-y-3 border-t border-[#BBF7D0]/60 pt-4"
                onSubmit={(event) => decide(event, item.user_id)}
              >
                <label className="block space-y-1.5">
                  <span className="block text-xs font-bold text-[#14532D]">Lý do từ chối</span>
                  <textarea
                    name="reason"
                    rows={2}
                    maxLength={2000}
                    placeholder="Ghi rõ giấy tờ bị mờ hoặc thông tin cần nhà vườn bổ sung (bắt buộc nếu từ chối)…"
                    className={fieldClass}
                  />
                </label>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    disabled={busy}
                    value="approved"
                    className={`${primaryLeafButton} flex-1`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Duyệt
                  </button>
                  <button
                    disabled={busy}
                    value="rejected"
                    className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#DC2626] transition-colors duration-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    Từ chối
                  </button>
                </div>
              </form>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export function Storefront() {
  const { id } = useParams();
  const [profile, setProfile] = useState(null);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState('');
  const [followed, setFollowed] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const user = getUser();

  useEffect(() => {
    let active = true;
    Promise.all([sellersAPI.get(id), productsAPI.getAll({ seller_id: id, per_page: 50 })])
      .then(([seller, catalog]) => {
        if (active) {
          setProfile(seller.data);
          setFollowed(Boolean(seller.data?.is_following));
          setProducts(catalog.data.items);
        }
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, 'Không tải được nhà vườn'));
      });
    return () => {
      active = false;
    };
  }, [id]);

  const toggleFollow = async () => {
    if (followBusy) return;
    const next = !followed;
    setFollowBusy(true);
    try {
      await communityAPI.follow(id, next);
      setFollowed(next);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              is_following: next,
              follower_count: Math.max(0, Number(prev.follower_count || 0) + (next ? 1 : -1)),
            }
          : prev
      );
      toast.success(next ? 'Đã theo dõi nhà vườn' : 'Đã bỏ theo dõi nhà vườn');
    } catch (err) {
      toast.error(errorMessage(err, 'Không thể cập nhật theo dõi nhà vườn'));
    } finally {
      setFollowBusy(false);
    }
  };

  return (
    <section className="content space-y-8 font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-[#DC2626]"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!profile && !error && (
        <div
          role="status"
          className="rounded-2xl border border-[#BBF7D0] bg-white p-6 flex items-center gap-3 text-sm text-[#475569]"
        >
          <Clock className="h-4 w-4 animate-spin text-[#15803D]" />
          <span>Đang tải nhà vườn…</span>
        </div>
      )}

      {profile && (
        <>
          {/* Farm Hero Banner */}
          <div className="overflow-hidden rounded-3xl border border-[#BBF7D0] bg-white shadow-sm">
            <div className="relative h-60 sm:h-76 w-full overflow-hidden bg-gradient-to-br from-[#14532D] via-[#15803D] to-[#166534]">
              {profile.image_url && (
                <img
                  src={profile.image_url}
                  alt={profile.farm_name}
                  className="h-full w-full object-cover opacity-85"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#14532D]/95 via-[#14532D]/45 to-transparent" />

              {/* Top Verification Badges */}
              <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-extrabold text-[#15803D] shadow-sm">
                  <ShieldCheck className="h-4 w-4 text-[#15803D]" />
                  Nhà vườn đã xác minh VietGAP / Hữu cơ
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14532D]/85 border border-[#BBF7D0]/30 px-3.5 py-1.5 text-xs font-semibold text-[#F0FDF4]">
                  <Sprout className="h-3.5 w-3.5 text-[#22C55E]" />
                  {products.length} nông sản đang mở bán
                </span>
              </div>

              {/* Farm Identity Overlay */}
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4 text-white">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl rounded-bl-sm border-2 border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] shadow-md">
                    {profile.image_url ? (
                      <img
                        src={profile.image_url}
                        alt={profile.farm_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Sprout className="h-9 w-9" />
                    )}
                  </div>
                  <div>
                    <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-4xl font-bold tracking-tight text-white">
                      {profile.farm_name}
                    </h1>
                    <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-xs sm:text-sm font-medium text-[#F0FDF4] border border-white/15">
                      <MapPin className="h-4 w-4 text-[#22C55E]" />
                      {profile.region}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Farm Story & Actions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-5 p-5 sm:p-6 bg-white">
              <div className="max-w-[70ch] space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D]">
                  <Leaf className="h-3.5 w-3.5" />
                  Giới thiệu nhà vườn
                </span>
                <p className="text-sm text-[#14532D] leading-relaxed">
                  {profile.description ||
                    'Nhà vườn canh tác theo quy trình nông nghiệp sạch, thu hoạch trong ngày và phân loại chất lượng qua hệ thống AI của AgriXanh.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {hasRole(user, 'BUYER') && user?.id !== id && (
                  <>
                    <button
                      type="button"
                      disabled={followBusy}
                      aria-pressed={followed}
                      className={`${secondaryLeafButton} ${
                        followed ? 'bg-[#DCFCE7] border-[#15803D]' : ''
                      }`}
                      onClick={toggleFollow}
                    >
                      <Heart
                        className={`h-4 w-4 ${followed ? 'fill-[#15803D] text-[#15803D]' : ''}`}
                        aria-hidden="true"
                      />
                      {followed ? 'Đang theo dõi' : 'Theo dõi'}
                    </button>
                    <Link
                      className={primaryGoldButton}
                      to={'/messages?seller=' + encodeURIComponent(id)}
                    >
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                      Nhắn tin
                    </Link>
                  </>
                )}
                {(hasRole(user, 'BUYER') || hasRole(user, 'SELLER')) && (
                  <button
                    type="button"
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-bold text-[#475569] transition-colors duration-200 hover:border-red-300 hover:bg-red-50 hover:text-[#DC2626] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
                    onClick={() => reportTarget('seller', id)}
                  >
                    <Flag className="h-4 w-4" aria-hidden="true" />
                    Báo cáo nhà vườn
                  </button>
                )}
              </div>
            </div>

            {/* Farm Trust Metrics Bar */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 border-t border-[#BBF7D0] bg-[#F0FDF4]/70 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <strong className="block font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D] tabular-nums leading-tight">
                    {Number(profile.follower_count ?? 0).toLocaleString('vi-VN')}
                  </strong>
                  <span className="block text-[11px] font-semibold text-[#475569] truncate">
                    Người theo dõi
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEFCE8] border border-[#FDE68A] text-[#A16207]">
                  <Star className="h-5 w-5 fill-[#A16207]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <strong className="block font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D] tabular-nums leading-tight">
                    {Number(profile.avg_rating ?? 0).toFixed(1)} / 5.0
                  </strong>
                  <span className="block text-[11px] font-semibold text-[#475569] truncate">
                    {Number(profile.review_count ?? 0).toLocaleString('vi-VN')} đánh giá
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
                  <Sprout className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <strong className="block font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D] tabular-nums leading-tight">
                    {Number(profile.product_count ?? products.length).toLocaleString('vi-VN')}
                  </strong>
                  <span className="block text-[11px] font-semibold text-[#475569] truncate">
                    Nông sản đang bán
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
                  <PackageCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <strong className="block font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D] tabular-nums leading-tight">
                    {Number(profile.completed_orders ?? 0).toLocaleString('vi-VN')}
                  </strong>
                  <span className="block text-[11px] font-semibold text-[#475569] truncate">
                    Đơn giao thành công
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Farm Products Showcase */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#14532D] flex items-center gap-2">
                  <Leaf className="h-5 w-5 text-[#15803D]" />
                  Nông sản đang bán
                </h2>
                <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                  Tất cả lô nông sản từ {profile.farm_name} đều được gắn mã truy xuất nguồn gốc.
                </p>
              </div>
            </div>

            {products.length === 0 && (
              <div className="rounded-2xl border border-[#BBF7D0] bg-white flex flex-col items-center justify-center py-12 px-4 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] mb-3">
                  <Sprout className="h-7 w-7" />
                </div>
                <p className="font-['Lora',Georgia,serif] text-base font-bold text-[#14532D]">
                  Nhà vườn chưa có sản phẩm đang bán.
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  Hãy bấm Theo dõi nhà vườn để nhận thông báo ngay khi có vụ thu hoạch mới.
                </p>
              </div>
            )}

            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <li key={product.id}>
                  <Link
                    className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#15803D] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] motion-reduce:transform-none"
                    to={`/products/${product.id}`}
                  >
                    <div className="relative h-48 w-full overflow-hidden bg-[#F0FDF4]">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-[#F0FDF4] text-[#15803D]">
                          <Sprout className="h-10 w-10 opacity-75" />
                          <span className="mt-1.5 text-[11px] font-semibold text-[#475569]">
                            Nông sản tươi tại vườn
                          </span>
                        </div>
                      )}

                      <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-lg bg-white/95 border border-[#BBF7D0] px-2.5 py-1 text-[11px] font-bold text-[#15803D] shadow-xs">
                        <Sparkles className="h-3.5 w-3.5 text-[#15803D]" />
                        <span>
                          {product.quality_grade
                            ? `Hạng AI ${product.quality_grade}`
                            : 'Kiểm định AI'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#475569]">
                          <span className="truncate">{product.category || profile.region}</span>
                          {product.unit && <span>Đơn vị: {product.unit}</span>}
                        </div>
                        <strong className="mt-1 block font-['Lora',Georgia,serif] text-base font-bold text-[#14532D] group-hover:text-[#15803D] transition-colors duration-200">
                          {product.name}
                        </strong>
                      </div>

                      <div className="mt-4 flex items-baseline justify-between border-t border-[#BBF7D0]/60 pt-3">
                        <p className="text-lg font-extrabold text-[#15803D]">
                          {product.price.toLocaleString('vi-VN')} ₫
                          {product.unit && (
                            <span className="ml-1 text-xs font-normal text-[#475569]">
                              /{product.unit}
                            </span>
                          )}
                        </p>
                        <span className="text-xs font-bold text-[#A16207] group-hover:underline">
                          Xem lô hàng
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

export function ChangePassword() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    try {
      await authAPI.changePassword(data);
      form.reset();
      toast.success('Đã đổi mật khẩu. Vui lòng đăng nhập lại.');
      clearAuth();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Không thể đổi mật khẩu'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="content max-w-lg font-['Raleway','Be_Vietnam_Pro',sans-serif]">
      <div className="rounded-2xl border border-[#BBF7D0] bg-white p-6 sm:p-7 shadow-xs space-y-6">
        <div className="flex items-start gap-3.5 border-b border-[#BBF7D0]/60 pb-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D]">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#14532D]">
              Đổi mật khẩu
            </h1>
            <p className="mt-1 text-xs text-[#475569] leading-relaxed">
              Sử dụng mật khẩu từ 8 ký tự trở lên. Sau khi đổi thành công, hệ thống sẽ yêu cầu đăng nhập lại để bảo vệ tài khoản.
            </p>
          </div>
        </div>

        <form className="space-y-4" onSubmit={submit}>
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
              <Lock className="h-3.5 w-3.5 text-[#15803D]" />
              Mật khẩu hiện tại
            </span>
            <div className="relative">
              <input
                name="current_password"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Nhập mật khẩu đang sử dụng"
                className={`${fieldClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#475569] hover:text-[#14532D] focus-visible:outline-2 focus-visible:outline-[#15803D]"
                aria-label={showCurrent ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" />
              Mật khẩu mới
            </span>
            <div className="relative">
              <input
                name="new_password"
                type={showNew ? 'text' : 'password'}
                minLength={8}
                maxLength={72}
                required
                autoComplete="new-password"
                placeholder="Tối thiểu 8 ký tự"
                className={`${fieldClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#475569] hover:text-[#14532D] focus-visible:outline-2 focus-visible:outline-[#15803D]"
                aria-label={showNew ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          <div className="pt-2">
            <button className={`${primaryGoldButton} w-full`} disabled={busy}>
              <CheckCircle2 className="h-4 w-4" />
              {busy ? 'Đang lưu…' : 'Đổi mật khẩu'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
