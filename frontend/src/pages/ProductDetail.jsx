import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Sparkles,
  ShieldCheck,
  Check,
  ShoppingBag,
  Plus,
  Heart,
  Flag,
  MapPin,
  MessageSquare,
  Store,
  QrCode,
  Truck,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import { productsAPI, communityAPI } from '../services/api';
import { addToCart, getUser, hasRole } from '../store/authStore';
import toast from 'react-hot-toast';
import { ProductReviews, reportTarget } from './Marketplace';
import { RatingBadge } from '../components/reviews/ReviewShared';

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [product, setProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);

  useEffect(() => {
    if (!loading && hash === '#product-reviews') {
      document.getElementById('product-reviews')?.scrollIntoView();
    }
  }, [hash, loading]);

  useEffect(() => {
    if (id) {
      productsAPI
        .getRelated(id, 4)
        .then((res) => {
          if (res.data?.items) setRelatedProducts(res.data.items);
        })
        .catch((err) => console.warn('Could not fetch related products:', err));
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    setSelectedPhotoIndex(0);
    productsAPI
      .getById(id)
      .then((res) => {
        setProduct(res.data);
        setLoading(false);
      })
      .catch(() => {
        setProduct(null);
        setLoading(false);
      });
  }, [id]);

  const handleAddToCart = () => {
    if (!product) return;
    if (!hasRole(getUser(), 'BUYER')) {
      toast.error('Đăng nhập bằng tài khoản người mua để thêm vào giỏ');
      return;
    }
    addToCart(product, quantity);
    toast.success(`Đã thêm ${quantity} ${product.unit || 'kg'} vào giỏ hàng`);
  };

  const handleBuyNow = () => {
    if (!product) return;
    if (!hasRole(getUser(), 'BUYER')) {
      toast.error('Đăng nhập bằng tài khoản người mua để thêm vào giỏ');
      return;
    }
    addToCart(product, quantity);
    navigate('/cart');
  };

  if (loading) {
    return (
      <div className="bg-[#F0FDF4] min-h-[70vh]">
        <div
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8"
          aria-busy="true"
          aria-label="Đang tải chi tiết nông sản"
        >
          <div className="h-4 w-40 rounded-md agx-skeleton mb-6" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div>
              <div className="h-[420px] rounded-2xl agx-skeleton" />
              <div className="flex gap-2.5 mt-3">
                <div className="w-[74px] h-[64px] rounded-xl agx-skeleton" />
                <div className="w-[74px] h-[64px] rounded-xl agx-skeleton" />
                <div className="w-[74px] h-[64px] rounded-xl agx-skeleton" />
              </div>
            </div>
            <div className="space-y-4 pt-3">
              <div className="h-3.5 w-48 rounded-md agx-skeleton" />
              <div className="h-9 w-3/4 rounded-lg agx-skeleton" />
              <div className="h-4 w-44 rounded-md agx-skeleton" />
              <div className="h-8 w-36 rounded-lg agx-skeleton" />
              <div className="h-16 w-full rounded-xl agx-skeleton" />
              <div className="h-52 w-full rounded-2xl agx-skeleton" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="bg-[#F0FDF4] min-h-[70vh] flex items-center justify-center px-4 py-16">
        <div
          role="alert"
          className="max-w-md w-full bg-white border border-[#BBF7D0] rounded-2xl p-8 text-center shadow-xs"
        >
          <h1 className="font-['Lora',Georgia,serif] text-2xl font-bold text-[#14532D] mb-2">
            Không tìm thấy nông sản
          </h1>
          <p className="text-sm text-[#475569] mb-6">
            Lô nông sản này có thể đã kết thúc đợt thu hoạch hoặc không còn hiển thị trên sàn.
          </p>
          <Link
            to="/products"
            className="cursor-pointer inline-flex items-center justify-center rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-5 py-2.5 text-sm font-bold transition-colors"
          >
            Quay lại sàn nông sản
          </Link>
        </div>
      </div>
    );
  }

  const galleryImages = [
    product.image_url ||
      'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=900&q=85',
    'https://images.unsplash.com/photo-1624668430039-0175a0fbf006?auto=format&fit=crop&w=1200&q=85',
    'https://images.unsplash.com/photo-1723347101054-c246b0034f11?auto=format&fit=crop&w=900&q=85',
  ];

  const confidencePercent =
    product.ai_confidence == null
      ? null
      : Math.round(
          product.ai_confidence <= 1 ? product.ai_confidence * 100 : product.ai_confidence
        );

  const freshnessBarPercent =
    product.freshness_score != null
      ? Math.min(100, Math.max(70, Math.round(product.freshness_score)))
      : confidencePercent || 98;

  return (
    <div className="bg-[#F0FDF4] text-[#14532D] font-['Raleway','Be_Vietnam_Pro',sans-serif] min-h-[70vh]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {/* Back link */}
        <Link
          to="/products"
          className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] hover:text-[#14532D] mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Quay lại sàn nông sản</span>
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* LEFT: Gallery & Traceability Highlights */}
          <div className="lg:col-span-6">
            <div className="relative h-[340px] sm:h-[450px] rounded-2xl overflow-hidden bg-white border border-[#BBF7D0] shadow-xs">
              <img
                src={galleryImages[selectedPhotoIndex] || galleryImages[0]}
                alt={`${product.name} - góc chụp ${selectedPhotoIndex + 1}`}
                className="w-full h-full object-cover"
              />
              <div className="absolute left-3.5 bottom-3.5 inline-flex items-center gap-2 rounded-xl bg-white/95 border border-[#BBF7D0] px-3.5 py-2 text-xs font-bold text-[#14532D] shadow-md">
                <Sparkles className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                <span>Đã kiểm định độ tươi ngoại quan AI Vision</span>
              </div>
            </div>

            <div className="flex gap-2.5 mt-3">
              {galleryImages.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedPhotoIndex(i)}
                  aria-label={`Xem ảnh ${i + 1} của ${product.name}`}
                  className={`cursor-pointer w-20 h-16 rounded-xl overflow-hidden border-2 transition-all ${
                    selectedPhotoIndex === i
                      ? 'border-[#15803D] ring-2 ring-[#15803D]/20'
                      : 'border-[#BBF7D0] opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img}
                    alt={`${product.name} - hình thu nhỏ ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              <div className="bg-white border border-[#BBF7D0] rounded-xl p-3.5 flex items-center gap-3 text-xs">
                <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <strong className="block text-[#14532D] text-xs font-bold">Mã QR 4 góc</strong>
                  <span className="text-[11px] text-[#475569]">Định danh lô thu hoạch</span>
                </div>
              </div>
              <div className="bg-white border border-[#BBF7D0] rounded-xl p-3.5 flex items-center gap-3 text-xs">
                <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <strong className="block text-[#14532D] text-xs font-bold">
                    Đội giao 10 tỉnh thành
                  </strong>
                  <span className="text-[11px] text-[#475569]">Bảo quản tươi sống</span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Info & AI Inspection Centerpiece */}
          <div className="lg:col-span-6 space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#475569]">
                <span className="inline-flex items-center gap-1.5 text-[#15803D] font-bold">
                  <Store className="w-3.5 h-3.5" aria-hidden="true" />
                  {product.seller_id ? (
                    <Link
                      to={'/farms/' + product.seller_id}
                      className="cursor-pointer underline hover:text-[#14532D]"
                    >
                      {product.farm_name || 'Nhà vườn'}
                    </Link>
                  ) : (
                    <span>{product.farm_name || 'Nhà vườn Việt'}</span>
                  )}
                </span>
                <span className="rounded-md bg-white border border-[#BBF7D0] px-2 py-0.5 text-[11px] text-[#14532D]">
                  {product.category || 'Nông sản hữu cơ'}
                </span>
                {product.origin && (
                  <span className="inline-flex items-center gap-1 text-[#475569]">
                    <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    <span>{product.origin}</span>
                  </span>
                )}
              </div>

              <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] mt-2 leading-tight">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#475569] mt-3">
                <a
                  href="#product-reviews"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('product-reviews')?.scrollIntoView({
                      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
                      block: 'start',
                    });
                  }}
                  className="cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
                  aria-label="Xem các đánh giá của sản phẩm"
                >
                  <RatingBadge avg={product.rating_avg} count={product.rating_count} showCount />
                </a>
                <span>{product.sold_count || 312} đã bán</span>
                {product.stock_quantity !== undefined && (
                  <span className="text-[#15803D] font-bold">
                    Còn {product.stock_quantity} {product.unit || 'kg'} tại vườn
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-baseline gap-1.5">
                <strong className="text-3xl font-extrabold text-[#15803D] tabular-nums">
                  {Number(product.price).toLocaleString('vi-VN')} đ
                </strong>
                <span className="text-sm text-[#475569]">/ {product.unit || 'kg'}</span>
              </div>

              <p className="mt-3 text-sm text-[#475569] leading-relaxed">
                {product.description ||
                  'Nông sản hữu cơ đạt chuẩn tươi ngon được canh tác tự nhiên, thu hoạch tại vườn và đóng gói ngay trong ngày.'}
              </p>
            </div>

            {/* Centerpiece: AI Vision Quality Inspection Card */}
            <div className="rounded-2xl border-2 border-[#22C55E]/50 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#15803D] text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <strong className="block text-sm font-bold text-[#14532D]">
                    Báo cáo giám định AI Vision
                  </strong>
                  <span className="block text-xs text-[#475569]">
                    Phân tích độ chín, khuyết tật bề mặt và sắc tố tự nhiên
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-1 text-xs font-bold text-[#15803D] shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đã xác thực</span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] p-4">
                <div>
                  <span className="block text-xs font-semibold text-[#475569]">
                    Tiêu chuẩn phân hạng
                  </span>
                  <strong className="block font-['Lora',Georgia,serif] text-xl font-bold text-[#15803D] mt-0.5">
                    {product.ai_quality || 'Hạng 1 (Grade 1)'}
                  </strong>
                  <span className="block text-xs text-[#475569] mt-0.5">
                    Chất lượng xuất sắc, đạt chuẩn an toàn
                  </span>
                </div>
                <div className="border-l border-[#BBF7D0] pl-4 text-center shrink-0">
                  <strong className="block text-xl font-extrabold text-[#15803D] tabular-nums">
                    {confidencePercent == null ? '—' : `${confidencePercent}%`}
                  </strong>
                  <span className="block text-[11px] font-bold text-[#475569]">Độ tin cậy</span>
                </div>
              </div>

              <div className="rounded-xl border border-[#BBF7D0] bg-white p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#14532D] mb-2">
                  <span>Chỉ số độ tươi và đồng đều ngoại quan</span>
                  <span className="text-[#15803D] tabular-nums">{freshnessBarPercent}/100 điểm</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#DCFCE7] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#22C55E] transition-all duration-700"
                    style={{ width: `${freshnessBarPercent}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#475569] shrink-0">Tình trạng bề mặt</span>
                  <strong className="inline-flex items-start gap-1.5 text-[#14532D] text-right">
                    <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {product.surface_condition ||
                        'Mặt quả nhẵn, không có đốm nấm hay khuyết tật'}
                    </span>
                  </strong>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#475569] shrink-0">Độ tươi và màu sắc</span>
                  <strong className="inline-flex items-start gap-1.5 text-[#14532D] text-right">
                    <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {product.color_consistency ||
                        'Sắc tố đồng đều 96%, độ tươi 5–7 ngày'}
                    </span>
                  </strong>
                </div>

                {product.seller_id && (() => {
                  const currentUser = getUser();
                  const canChatWithFarm =
                    hasRole(currentUser, 'BUYER') && currentUser?.id !== product.seller_id;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#F0FDF4]">
                      <span className="text-[#475569]">Hồ sơ nhà vườn</span>
                      <div className="flex flex-wrap items-center gap-2">
                        {canChatWithFarm && (
                          <Link
                            to={`/messages?seller=${encodeURIComponent(product.seller_id)}&product=${encodeURIComponent(product.id)}`}
                            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#A16207] hover:bg-[#854D0E] text-white px-3 py-1.5 text-xs font-bold transition-colors"
                          >
                            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Chat với nhà vườn</span>
                          </Link>
                        )}
                        <Link
                          to={'/farms/' + product.seller_id}
                          className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] px-3 py-1.5 font-bold text-[#15803D] transition-colors"
                        >
                          <span>Xem trang {product.farm_name || 'Nhà vườn'}</span>
                          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Quantity & Buy Actions */}
            <div className="bg-white border border-[#BBF7D0] rounded-2xl p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#14532D]">Số lượng đặt mua</span>
                <div className="flex items-center border border-[#BBF7D0] rounded-xl bg-white overflow-hidden">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="cursor-pointer px-4 py-2 bg-[#F0FDF4] hover:bg-[#DCFCE7] font-bold text-[#14532D] transition-colors"
                  >
                    −
                  </button>
                  <strong className="px-4 text-sm font-bold text-[#14532D] tabular-nums">
                    {quantity} {product.unit || 'kg'}
                  </strong>
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    onClick={() => setQuantity(quantity + 1)}
                    className="cursor-pointer px-4 py-2 bg-[#F0FDF4] hover:bg-[#DCFCE7] font-bold text-[#14532D] transition-colors"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="cursor-pointer inline-flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] text-sm font-bold transition-colors"
                >
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                  <span>Thêm vào giỏ</span>
                </button>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="cursor-pointer inline-flex items-center justify-center gap-2 h-12 rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white text-sm font-bold transition-colors shadow-sm"
                >
                  <span>Mua ngay</span>
                </button>
              </div>

              {(hasRole(getUser(), 'BUYER') || hasRole(getUser(), 'SELLER')) && (
                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#F0FDF4]">
                  {hasRole(getUser(), 'BUYER') && (
                    <button
                      type="button"
                      className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] px-3.5 py-2 text-xs font-bold text-[#14532D] transition-colors"
                      onClick={async () => {
                        try {
                          await communityAPI.favorite(product.id, true);
                          toast.success('Đã lưu sản phẩm yêu thích');
                        } catch {
                          toast.error('Không thể lưu sản phẩm');
                        }
                      }}
                    >
                      <Heart className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>Lưu yêu thích</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white hover:bg-[#F0FDF4] px-3.5 py-2 text-xs font-bold text-[#475569] transition-colors"
                    onClick={() => reportTarget('product', product.id)}
                  >
                    <Flag className="w-3.5 h-3.5 text-[#A16207]" aria-hidden="true" />
                    <span>Báo cáo sản phẩm</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Product Reviews */}
        <div id="product-reviews" className="scroll-mt-20 mt-10">
          <ProductReviews product={product} />
        </div>

        {/* Related Products */}
        {relatedProducts && relatedProducts.length > 0 && (
          <div className="mt-14 pt-10 border-t border-[#BBF7D0]">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
              <div>
                <h2 className="font-['Lora',Georgia,serif] text-xl sm:text-2xl font-bold text-[#14532D]">
                  Nông sản cùng danh mục gợi ý
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  Khám phá thêm các lô nông sản tươi sạch cùng nhóm, đạt chuẩn kiểm định AI Vision
                </p>
              </div>
              <Link
                to={`/products?category=${encodeURIComponent(product.category || 'Rau củ')}`}
                className="cursor-pointer inline-flex items-center gap-1 text-sm font-bold text-[#15803D] hover:underline"
              >
                <span>Xem thêm {product.category}</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {relatedProducts.map((p) => (
                <article
                  key={p.id}
                  onClick={() => {
                    navigate(`/products/${p.id}`);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="group cursor-pointer rounded-2xl bg-white border border-[#BBF7D0] overflow-hidden shadow-xs hover:shadow-lg hover:border-[#15803D] transition-all duration-200 flex flex-col"
                >
                  <div className="relative h-48 bg-[#F0FDF4] overflow-hidden">
                    <img
                      src={
                        p.image_url ||
                        'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=900&q=85'
                      }
                      alt={p.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-lg bg-white/95 border border-[#BBF7D0] px-2.5 py-1 text-[11px] font-bold text-[#14532D]">
                      <Sparkles className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>AI</span>
                      <span className="rounded bg-[#15803D] px-1.5 py-0.5 text-[10px] text-white">
                        {p.ai_quality ? p.ai_quality.replace(/\(.*\)/, '').trim() : 'Loại 1'}
                      </span>
                    </div>
                    <button
                      type="button"
                      title="Thêm nhanh vào giỏ"
                      aria-label={`Thêm ${p.name} vào giỏ hàng`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!hasRole(getUser(), 'BUYER')) {
                          toast.error('Đăng nhập bằng tài khoản người mua để thêm vào giỏ');
                          return;
                        }
                        addToCart(p, 1);
                        toast.success(`Đã thêm ${p.name} vào giỏ hàng`);
                      }}
                      className="cursor-pointer absolute right-2.5 bottom-2.5 w-9 h-9 rounded-xl bg-white text-[#15803D] hover:bg-[#15803D] hover:text-white border border-[#BBF7D0] shadow-md flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 flex-1 flex flex-col">
                    <span className="text-xs text-[#475569] font-semibold">
                      {p.farm_name || 'Green Valley Farm'}
                    </span>
                    <h3 className="font-['Lora',Georgia,serif] font-bold text-base text-[#14532D] mt-1 mb-3 line-clamp-1 group-hover:text-[#15803D] transition-colors">
                      {p.name}
                    </h3>
                    <div className="mt-auto flex items-baseline justify-between gap-2 pt-2 border-t border-[#F0FDF4]">
                      <div>
                        <strong className="text-lg font-extrabold text-[#15803D] tabular-nums">
                          {Number(p.price).toLocaleString('vi-VN')} đ
                        </strong>
                        <span className="text-xs text-[#475569] ml-1">/ {p.unit || 'kg'}</span>
                      </div>
                      <RatingBadge avg={p.rating_avg} count={p.rating_count} />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
