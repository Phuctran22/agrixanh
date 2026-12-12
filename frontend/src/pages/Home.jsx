import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { contentAPI, productsAPI } from '../services/api';
import { addToCart, getUser, hasRole } from '../store/authStore';
import {
  Sparkles,
  ShieldCheck,
  Search,
  Plus,
  Truck,
  QrCode,
  MapPin,
  Store,
  Compass,
  Sprout,
  Carrot,
  Citrus,
  ChevronLeft,
  ChevronRight,
  Leaf,
  Megaphone,
  Newspaper,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { RatingBadge } from '../components/reviews/ReviewShared';

const fallbackProducts = [
  {
    id: 'f1',
    name: 'Cà chua chín mọng Đà Lạt',
    farm: 'Green Valley Farm',
    origin: 'Đà Lạt, Lâm Đồng',
    price: 45000,
    unit: '/ kg',
    ai_quality: 'Hạng 1',
    category: 'Rau củ',
    image_url: 'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=900&q=85',
  },
  {
    id: 'f2',
    name: 'Giỏ nông sản hữu cơ tổng hợp',
    farm: 'Sunny Fields Co.',
    origin: 'Đà Lạt, Lâm Đồng',
    price: 185000,
    unit: '/ giỏ',
    ai_quality: 'Hạng 1',
    category: 'Rau củ',
    image_url: 'https://images.unsplash.com/photo-1624668430039-0175a0fbf006?auto=format&fit=crop&w=1200&q=85',
  },
  {
    id: 'f3',
    name: 'Cà rốt giòn ngọt Mộc Châu',
    farm: 'Mekong Roots',
    origin: 'Mộc Châu, Sơn La',
    price: 32000,
    unit: '/ kg',
    ai_quality: 'Hạng 2',
    category: 'Rau củ',
    image_url: 'https://images.unsplash.com/photo-1609842947419-ba4f04d5d60f?auto=format&fit=crop&w=900&q=85',
  },
  {
    id: 'f4',
    name: 'Hộp rau củ xanh mùa thu hoạch',
    farm: 'Green Valley Farm',
    origin: 'Đơn Dương, Lâm Đồng',
    price: 120000,
    unit: '/ hộp',
    ai_quality: 'Hạng 1',
    category: 'Rau củ',
    image_url: 'https://images.unsplash.com/photo-1723347101054-c246b0034f11?auto=format&fit=crop&w=900&q=85',
  },
];

const networkProvinces = [
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Đà Nẵng',
  'Hải Phòng',
  'Cần Thơ',
  'Lâm Đồng',
  'Đắk Lắk',
  'Đồng Tháp',
  'An Giang',
  'Kiên Giang',
];

const corePillars = [
  {
    icon: Sparkles,
    title: 'AI Vision chấm hạng',
    desc: 'Thông tin chất lượng rõ ràng',
  },
  {
    icon: QrCode,
    title: 'Truy xuất QR 4 góc',
    desc: 'Theo dõi nguồn gốc từng lô',
  },
  {
    icon: Truck,
    title: 'Giao lạnh 10 tỉnh thành',
    desc: 'Kết nối từ vườn đến nhà',
  },
  {
    icon: ShieldCheck,
    title: 'Nông trại VietGAP',
    desc: 'Hồ sơ nhà vườn minh bạch',
  },
];

export default function Home() {
  const [products, setProducts] = useState([]);
  const [contents, setContents] = useState([]);
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('All');
  const navigate = useNavigate();
  const user = getUser();
  const canSell = hasRole(user, 'SELLER');

  useEffect(() => {
    let active = true;

    productsAPI
      .getAll({ per_page: 8 })
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.data?.items)) {
          if (res.data.items.length > 0) {
            const apiItems = res.data.items.map((item) => ({
              ...item,
              farm: item.farm_name || 'Green Valley Farm',
              unit: '/ ' + (item.unit || 'kg'),
              ai_quality: item.ai_quality || 'Hạng 1',
            }));
            setProducts(apiItems);
          } else {
            setProducts([]);
          }
        } else {
          setProducts(fallbackProducts);
        }
      })
      .catch((err) => {
        if (!active) return;
        console.warn('API error, using curated fallback products:', err);
        setProducts(fallbackProducts);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    contentAPI
      .list()
      .then((res) => {
        if (active && Array.isArray(res.data?.items)) {
          setContents(res.data.items);
        }
      })
      .catch(() => {
        // Keep homepage smooth if content feed is unavailable
      });

    return () => {
      active = false;
    };
  }, []);

  const banners = contents.filter((c) => c.kind === 'banner');
  const articles = contents
    .filter((c) => c.kind === 'article' || c.kind === 'announcement')
    .slice(0, 3);
  const currentBanner = banners.length > 0 ? banners[activeBannerIdx % banners.length] : null;

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      navigate('/products');
    }
  };

  const handleQuickAdd = (e, product) => {
    e.stopPropagation();
    if (!hasRole(getUser(), 'BUYER')) {
      toast.error('Đăng nhập bằng tài khoản người mua để thêm vào giỏ');
      return;
    }
    addToCart(product, 1);
    toast.success(`Đã thêm ${product.name} vào giỏ`);
  };

  const filteredProducts = products.filter((p) => {
    if (selectedFilter === 'Vegetables') {
      return p.category?.toLowerCase().includes('rau') || p.category?.toLowerCase().includes('veg');
    }
    if (selectedFilter === 'Fruits') {
      return (
        p.category?.toLowerCase().includes('trái') ||
        p.category?.toLowerCase().includes('quả') ||
        p.category?.toLowerCase().includes('fruit')
      );
    }
    return true;
  });

  return (
    <div className="home-page text-[#14532D]">
      <div className="store-container home-content">
        <div className="home-opening">
          <section className="home-hero" aria-labelledby="home-title">
            <div className="home-hero-copy">
              <div className="home-hero-label"><Leaf size={15} aria-hidden="true" />Từ nhà vườn Việt đến gia đình bạn</div>
              <h1 id="home-title">Nông sản sạch,<br />tươi từ vườn đến bàn ăn.</h1>
              <p>Chọn rau củ, trái cây theo mùa từ những vùng trồng Việt Nam. Nguồn gốc rõ ràng, chất lượng được đánh giá bằng AI Vision.</p>
              <form onSubmit={handleSearchSubmit} className="home-hero-search" role="search" aria-label="Khám phá nông sản">
                <Search size={17} aria-hidden="true" />
                <input type="search" placeholder="Tìm rau củ, trái cây…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} aria-label="Tìm kiếm nông sản" />
                <button type="submit">Tìm nông sản</button>
              </form>
              <div className="home-popular">
                <span>Gợi ý:</span>
                {[
                  { label: 'Rau củ', param: 'category' },
                  { label: 'Trái cây', param: 'category' },
                  { label: 'Đà Lạt', param: 'search' },
                ].map(({ label, param }) => <Link key={label} to={`/products?${param}=${encodeURIComponent(label)}`}>{label}</Link>)}
              </div>
            </div>
            <div className="home-hero-visual">
              <img src="https://images.unsplash.com/photo-1624668430039-0175a0fbf006?auto=format&fit=crop&w=1100&q=85" alt="Giỏ rau củ nhiều màu sắc tươi ngon từ nhà vườn" fetchPriority="high" width="1100" height="900" />
              <div className="home-harvest-note">
                <span><QrCode size={22} aria-hidden="true" /></span>
                <div><strong>Hiểu rõ nông sản bạn chọn</strong><small>Truy xuất nhà vườn qua mã QR từng lô</small></div>
              </div>
            </div>
          </section>
          <section className="home-benefits" aria-label="Bốn cam kết cốt lõi của AgriXanh">
            {corePillars.map(({ icon: Icon, title, desc }) => <div className="home-benefit" key={title}>
              <Icon aria-hidden="true" /><div><h2>{title}</h2><p>{desc}</p></div>
            </div>)}
          </section>
        </div>

        {/* 3. CATEGORIES ROW */}
        <section aria-label="Danh mục nông sản">
          <div className="home-section-heading">
            <div>
              <h2 className="font-['Lora',Georgia,serif] text-2xl font-bold text-[#14532D]">
                Danh mục nông sản theo mùa
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Thực phẩm tươi sạch tuyển chọn trực tiếp tại vùng trồng
              </p>
            </div>
            <Link
              to="/products"
              className="cursor-pointer inline-flex items-center gap-1 text-sm font-bold text-[#15803D] hover:text-[#14532D] transition-colors"
            >
              <span>Xem tất cả nông sản</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => navigate('/products?category=Rau củ')}
              className="cursor-pointer text-left rounded-2xl bg-white border border-[#BBF7D0] hover:border-[#15803D] p-4 flex items-center gap-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5"
            >
              <div className="w-12 h-12 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0">
                <Carrot className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <strong className="block text-sm font-bold text-[#14532D]">Rau củ hữu cơ</strong>
                <span className="block text-xs text-[#475569] mt-0.5">
                  Cà chua, xà lách, cà rốt thu hoạch sáng sớm
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/products?category=Trái cây')}
              className="cursor-pointer text-left rounded-2xl bg-white border border-[#BBF7D0] hover:border-[#15803D] p-4 flex items-center gap-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5"
            >
              <div className="w-12 h-12 rounded-xl bg-[#FEFCE8] border border-[#FDE68A] text-[#A16207] flex items-center justify-center shrink-0">
                <Citrus className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <strong className="block text-sm font-bold text-[#14532D]">Trái cây theo mùa</strong>
                <span className="block text-xs text-[#475569] mt-0.5">
                  Bơ 034, dâu tây Mộc Châu, cam sành Hàm Yên
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
            </button>

            <a href="#nguon-goc" className="rounded-2xl bg-[#15803D] hover:bg-[#166534] transition-colors text-white no-underline p-4 flex items-center gap-4 shadow-xs">
              <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <QrCode className="w-6 h-6 text-[#86EFAC]" aria-hidden="true" />
              </div>
              <div>
                <strong className="block text-sm font-bold">Hiểu nguồn gốc nông sản</strong>
                <span className="block text-xs text-white/85 mt-0.5 leading-relaxed">
                  Tìm hiểu nhà vườn và thông tin trên từng lô thu hoạch
                </span>
              </div>
            </a>
          </div>
        </section>

        {/* 4. FEATURED PRODUCTS GRID */}
        <section className="home-featured" aria-label="Nông sản nổi bật tuần này">
          <div className="home-section-heading flex-col sm:flex-row">
            <div>
              <h2 className="font-['Lora',Georgia,serif] text-2xl font-bold text-[#14532D]">
                Nông sản nổi bật tuần này
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Độ tươi được xác thực minh bạch bởi hệ thống AgriXanh AI Vision
              </p>
            </div>

            <div
              className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#BBF7D0] p-1 self-start sm:self-auto"
              role="group"
              aria-label="Lọc nhanh theo nhóm nông sản"
            >
              {[
                { key: 'All', label: 'Tất cả' },
                { key: 'Vegetables', label: 'Rau củ' },
                { key: 'Fruits', label: 'Trái cây' },
              ].map((chip) => {
                const active = selectedFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setSelectedFilter(chip.key)}
                    aria-pressed={active}
                    className={`cursor-pointer px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#15803D] text-white'
                        : 'text-[#475569] hover:text-[#14532D] hover:bg-[#F0FDF4]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
              aria-busy="true"
              aria-label="Đang tải danh sách nông sản"
            >
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-[#BBF7D0] rounded-2xl overflow-hidden shadow-xs"
                >
                  <div className="h-48 agx-skeleton" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 w-24 rounded-md agx-skeleton" />
                    <div className="h-4 w-3/4 rounded-md agx-skeleton" />
                    <div className="pt-2 flex items-center justify-between">
                      <div className="h-5 w-24 rounded-md agx-skeleton" />
                      <div className="h-4 w-12 rounded-md agx-skeleton" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#BBF7D0] rounded-2xl p-10 text-center shadow-xs">
              <div className="w-16 h-16 rounded-2xl bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] flex items-center justify-center mx-auto mb-4">
                <Sprout className="w-8 h-8" aria-hidden="true" />
              </div>
              <h3 className="font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D]">
                {products.length === 0
                  ? 'Đang mở đợt thu hoạch mới từ các nhà vườn đối tác'
                  : 'Chưa có nông sản thuộc nhóm lọc này'}
              </h3>
              <p className="text-sm text-[#475569] max-w-lg mx-auto mt-2 leading-relaxed">
                {products.length === 0
                  ? 'Hệ thống vừa làm mới dữ liệu mùa vụ. Bạn có thể khám phá toàn bộ danh mục sàn, đăng ký mở gian hàng nhà vườn hoặc xem bộ nông sản mẫu đã kiểm định AI.'
                  : 'Hãy chuyển sang nhóm Tất cả hoặc khám phá toàn bộ kho nông sản tươi sạch trên sàn AgriXanh.'}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
                {selectedFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedFilter('All')}
                    className="cursor-pointer rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-5 py-2.5 text-xs font-bold transition-colors"
                  >
                    Xem tất cả danh mục
                  </button>
                )}
                <Link
                  to="/products"
                  className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white px-5 py-2.5 text-xs font-bold transition-colors"
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  <span>Khám phá sàn nông sản</span>
                </Link>
                <Link
                  to={canSell ? '/seller/ai-evaluate' : '/sell'}
                  className="cursor-pointer inline-flex items-center gap-2 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] px-5 py-2.5 text-xs font-bold transition-colors"
                >
                  <Store className="w-4 h-4" aria-hidden="true" />
                  <span>{canSell ? 'Đăng bán lô nông sản mới' : 'Đăng ký gian hàng nhà vườn'}</span>
                </Link>
                {products.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setProducts(fallbackProducts)}
                    className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4] px-4 py-2.5 text-xs font-bold transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    <span>Xem nông sản mẫu AI Vision</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredProducts.map((p) => (
                <article
                  key={p.id}
                  className="group relative rounded-2xl bg-white border border-[#BBF7D0] overflow-hidden shadow-xs hover:shadow-lg hover:border-[#15803D] transition-all duration-200 flex flex-col"
                >
                  <div className="relative h-48 bg-[#F0FDF4] overflow-hidden">
                    <img
                      src={
                        p.image_url ||
                        'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=900&q=85'
                      }
                      alt={`${p.name} - ${p.farm || 'Nhà vườn AgriXanh'}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-lg bg-white/95 border border-[#BBF7D0] px-2.5 py-1 text-[11px] font-bold text-[#14532D] shadow-xs">
                      <Sparkles className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>AI</span>
                      <span className="rounded bg-[#15803D] px-1.5 py-0.5 text-[10px] text-white">
                        {p.ai_quality ? p.ai_quality.replace(/\(.*\)/, '').trim() : 'Hạng 1'}
                      </span>
                    </div>
                    <button
                      type="button"
                      title="Thêm nhanh vào giỏ"
                      aria-label={`Thêm ${p.name} vào giỏ hàng`}
                      onClick={(e) => handleQuickAdd(e, p)}
                      className="home-product-add cursor-pointer absolute right-2.5 bottom-2.5 w-9 h-9 rounded-xl bg-white text-[#15803D] hover:bg-[#15803D] hover:text-white border border-[#BBF7D0] shadow-md flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#475569]">
                      <span className="font-semibold truncate min-w-0 flex-1">{p.farm || 'Nông trại Việt'}</span>
                      {p.origin && (
                        <span className="inline-flex items-center gap-1 shrink-0 max-w-[45%] text-[11px]">
                          <MapPin className="w-3 h-3 text-[#15803D]" aria-hidden="true" />
                          <span className="truncate">{p.origin.split(',')[0]}</span>
                        </span>
                      )}
                    </div>
                    <h3 className="font-['Lora',Georgia,serif] font-bold text-base text-[#14532D] mt-1.5 mb-3 line-clamp-2 group-hover:text-[#15803D] transition-colors">
                      <Link to={`/products/${p.id}`} className="home-product-link">{p.name}</Link>
                    </h3>
                    <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 pt-2 border-t border-[#F0FDF4]">
                      <div>
                        <strong className="text-lg font-extrabold text-[#15803D] tabular-nums">
                          {Number(p.price).toLocaleString('vi-VN')} đ
                        </strong>
                        <span className="text-xs text-[#475569] ml-1">{p.unit || '/ kg'}</span>
                      </div>
                      <RatingBadge avg={p.rating_avg} count={p.rating_count} />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* 1B. ADMIN CAMPAIGN BANNERS (DYNAMIC FROM /api/v1/content) */}
        {currentBanner && (
          <section
            aria-label="Banner chiến dịch nổi bật từ AgriXanh"
            className="home-campaign rounded-[24px] overflow-hidden border border-[#BBF7D0] bg-white shadow-[0_12px_28px_-10px_rgba(20,83,45,0.14)]"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {currentBanner.image_url && (
                <div className="relative h-56 sm:h-64 lg:h-auto lg:min-h-[260px] lg:col-span-5 bg-[#F0FDF4]">
                  <img
                    src={currentBanner.image_url}
                    alt={currentBanner.title}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              <div
                className={`p-6 sm:p-8 flex flex-col justify-between gap-5 ${
                  currentBanner.image_url ? 'lg:col-span-7' : 'lg:col-span-12'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-[#FEFCE8] px-3 py-1 text-xs font-bold text-[#A16207]">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chiến dịch mùa vụ nổi bật</span>
                    </span>
                    {banners.length > 1 && (
                      <span className="text-xs font-bold tabular-nums text-[#475569]">
                        {(activeBannerIdx % banners.length) + 1} / {banners.length}
                      </span>
                    )}
                  </div>

                  <h2 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D] leading-snug">
                    {currentBanner.title}
                  </h2>

                  <p className="text-sm text-[#475569] leading-relaxed max-w-[68ch] line-clamp-3 whitespace-pre-line">
                    {currentBanner.body}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to="/products"
                      className="cursor-pointer inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white px-5 py-2.5 text-xs sm:text-sm font-bold transition-colors shadow-xs"
                    >
                      <Sprout className="w-4 h-4" aria-hidden="true" />
                      <span>Khám phá nông sản ngay</span>
                    </Link>
                    <Link
                      to="/news"
                      className="cursor-pointer inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#15803D] bg-white hover:bg-[#F0FDF4] text-[#15803D] px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors"
                    >
                      <span>Xem chi tiết tại Tin tức</span>
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>

                  {banners.length > 1 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveBannerIdx((prev) => (prev - 1 + banners.length) % banners.length)
                        }
                        aria-label="Xem banner chiến dịch trước"
                        className="cursor-pointer grid h-9 w-9 place-items-center rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D] hover:border-[#15803D] hover:bg-[#DCFCE7] transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveBannerIdx((prev) => (prev + 1) % banners.length)}
                        aria-label="Xem banner chiến dịch tiếp theo"
                        className="cursor-pointer grid h-9 w-9 place-items-center rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D] hover:border-[#15803D] hover:bg-[#DCFCE7] transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 5. 10-PROVINCE NETWORK & QR TRACEABILITY */}
        <section
          id="nguon-goc"
          aria-label="Mạng lưới giao hàng 10 tỉnh thành và Truy xuất QR"
          className="home-network grid grid-cols-1 lg:grid-cols-12 gap-5"
        >
          <div className="lg:col-span-7 bg-white border border-[#BBF7D0] rounded-2xl p-6 shadow-xs flex flex-col justify-between">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] flex items-center justify-center shrink-0">
                <Truck className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-['Lora',Georgia,serif] text-lg font-bold text-[#14532D]">
                    Đội giao AgriXanh phủ sóng 10 tỉnh thành
                  </h3>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 text-xs font-bold text-[#15803D]">
                    <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                    Đang điều phối
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#475569] mt-1.5 leading-relaxed">
                  Tuyến vận chuyển nông sản tươi sống kết nối vùng trồng cao nguyên với các đô thị trọng điểm, theo dõi vận đơn minh bạch theo từng chặng Hub.
                </p>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[#F0FDF4] flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#15803D] inline-flex items-center gap-1 mr-1">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>10 vùng phục vụ:</span>
              </span>
              {networkProvinces.map((prov) => (
                <span
                  key={prov}
                  className="text-xs font-semibold bg-[#F0FDF4] text-[#14532D] border border-[#BBF7D0] px-2.5 py-1 rounded-lg"
                >
                  {prov}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#14532D] text-white rounded-2xl p-6 shadow-sm flex flex-wrap sm:flex-nowrap items-center justify-between gap-5">
            <div className="flex-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 border border-white/20 px-3 py-1 rounded-full mb-3">
                <QrCode className="w-3.5 h-3.5 text-[#86EFAC]" aria-hidden="true" />
                <span>Truy xuất QR 4 góc</span>
              </div>
              <h3 className="font-['Lora',Georgia,serif] text-lg font-bold leading-snug">
                Mỗi kiện hàng đi kèm Phiếu vận đơn và Mã QR lô thu hoạch
              </h3>
              <p className="text-xs sm:text-sm text-white/85 mt-2 leading-relaxed">
                Quét mã trên thùng hàng để đối chiếu nhà vườn, ngày cắt cuống và biên bản chấm điểm ngoại quan AI Vision.
              </p>
            </div>

            <div className="relative w-24 h-24 rounded-2xl bg-white/10 border border-white/20 flex flex-col items-center justify-center shrink-0 p-2">
              <QrCode className="w-10 h-10 text-[#86EFAC]" aria-hidden="true" />
              <span className="text-[10px] font-bold tracking-wider text-white/90 mt-1">
                VIETGAP
              </span>
            </div>
          </div>
        </section>

        {/* 5B. SEASONAL NEWS & ANNOUNCEMENTS (DYNAMIC FROM /api/v1/content) */}
        {articles.length > 0 && (
          <section className="home-news" aria-label="Bản tin mùa vụ và bài viết mới nhất">
            <div className="home-section-heading">
              <div>
                <h2 className="font-['Lora',Georgia,serif] text-2xl font-bold text-[#14532D]">
                  Bản tin Mùa vụ &amp; Bài viết mới nhất
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  Cẩm nang bảo quản nông sản sạch, câu chuyện nhà vườn và thông báo mới từ AgriXanh
                </p>
              </div>
              <Link
                to="/news"
                className="cursor-pointer inline-flex items-center gap-1 text-sm font-bold text-[#15803D] hover:text-[#14532D] transition-colors"
              >
                <span>Xem toàn bộ bản tin</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {articles.map((article) => {
                const isAnnouncement = article.kind === 'announcement';
                return (
                  <article
                    key={article.id}
                    className="group rounded-2xl bg-white border border-[#BBF7D0] hover:border-[#15803D] overflow-hidden shadow-xs transition-colors duration-200 flex flex-col"
                  >
                    {article.image_url && (
                      <div className="h-44 w-full overflow-hidden bg-[#F0FDF4]">
                        <img
                          src={article.image_url}
                          alt={article.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                    )}
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                              isAnnouncement
                                ? 'bg-amber-50 text-[#A16207] border-amber-200'
                                : 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                            }`}
                          >
                            {isAnnouncement ? (
                              <Megaphone className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <Newspaper className="w-3 h-3" aria-hidden="true" />
                            )}
                            <span>{isAnnouncement ? 'Thông báo' : 'Bài viết'}</span>
                          </span>
                          {article.updated_at && (
                            <time className="text-[11px] text-[#475569]">
                              {new Date(article.updated_at).toLocaleDateString('vi-VN')}
                            </time>
                          )}
                        </div>

                        <h3 className="font-['Lora',Georgia,serif] text-base sm:text-lg font-bold text-[#14532D] leading-snug line-clamp-2 group-hover:text-[#15803D] transition-colors">
                          {article.title}
                        </h3>

                        <p className="text-xs text-[#475569] leading-relaxed line-clamp-3 whitespace-pre-line">
                          {article.body}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-[#F0FDF4]">
                        <Link
                          to="/news"
                          className="cursor-pointer inline-flex items-center gap-1 text-xs font-bold text-[#15803D] hover:text-[#14532D] transition-colors"
                        >
                          <span>Đọc tiếp tại Tin tức</span>
                          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

      </div>
    </div>
  );
}
