import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Search,
  Sparkles,
  Plus,
  Filter,
  ShieldCheck,
  X,
  SlidersHorizontal,
  Eye,
  ShoppingBag,
  MapPin,
  RotateCcw,
  ArrowUpDown,
  Tag,
  Package,
  Store,
  Sprout,
  Leaf,
  Carrot,
  Citrus,
  Wheat,
  Flame,
  PackageCheck,
} from 'lucide-react';
import { productsAPI } from '../services/api';
import { addToCart, getUser, hasRole } from '../store/authStore';
import toast from 'react-hot-toast';
import { RatingBadge } from '../components/reviews/ReviewShared';

const initialSampleProducts = [
  {
    id: 'prod_001',
    name: 'Cà chua chín mọng Đà Lạt',
    farm_name: 'Green Valley Farm',
    description:
      'Cà chua chín cây hữu cơ thu hoạch tại cao nguyên Đà Lạt. Vỏ căng mọng, vị ngọt thanh tự nhiên, giàu vitamin C và Lycopene.',
    price: 45000,
    unit: 'kg',
    category: 'Rau củ',
    origin: 'Đà Lạt, Lâm Đồng',
    image_url:
      'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 150,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.98,
    freshness_score: 98,
    sold_count: 320,
  },
  {
    id: 'prod_002',
    name: 'Giỏ nông sản hữu cơ tổng hợp',
    farm_name: 'Sunny Fields Co.',
    description:
      'Hộp tuyển chọn gồm 5 loại rau củ tươi ngon thu hoạch trong ngày: cà chua, dưa leo, cà rốt baby, xà lách thủy canh, cải ngọt.',
    price: 185000,
    unit: 'giỏ (5kg)',
    category: 'Rau củ',
    origin: 'Đà Lạt, Lâm Đồng',
    image_url:
      'https://images.unsplash.com/photo-1624668430039-0175a0fbf006?auto=format&fit=crop&w=1200&q=85',
    stock_quantity: 45,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.99,
    freshness_score: 99,
    sold_count: 412,
  },
  {
    id: 'prod_003',
    name: 'Cà rốt giòn ngọt Mộc Châu',
    farm_name: 'Mekong Roots',
    description:
      'Cà rốt trồng trên đất đỏ bazan Mộc Châu, củ thon đều, giòn ngọt, giàu beta-carotene, thích hợp ép nước hoặc nấu súp.',
    price: 32000,
    unit: 'kg',
    category: 'Rau củ',
    origin: 'Mộc Châu, Sơn La',
    image_url:
      'https://images.unsplash.com/photo-1609842947419-ba4f04d5d60f?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 85,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.96,
    freshness_score: 96,
    sold_count: 290,
  },
  {
    id: 'prod_004',
    name: 'Cam sành Hàm Yên mọng nước',
    farm_name: 'Tuyên Quang Organic',
    description:
      'Cam sành đặc sản vùng núi Hàm Yên - Tuyên Quang, vị ngọt thanh mát, tép cam vàng ươm mọng nước, nhiều vitamin tự nhiên.',
    price: 55000,
    unit: 'kg',
    category: 'Trái cây',
    origin: 'Hàm Yên, Tuyên Quang',
    image_url:
      'https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 120,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.97,
    freshness_score: 97,
    sold_count: 530,
  },
  {
    id: 'prod_005',
    name: 'Bơ sáp 034 Tây Nguyên',
    farm_name: 'Lâm Đồng Farms',
    description:
      'Bơ 034 quả dài, cơm vàng dẻo quánh, hạt bé xíu, béo ngậy thơm ngon nức tiếng xứ trà Bảo Lộc.',
    price: 75000,
    unit: 'kg',
    category: 'Trái cây',
    origin: 'Bảo Lộc, Lâm Đồng',
    image_url:
      'https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 60,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.98,
    freshness_score: 98,
    sold_count: 340,
  },
  {
    id: 'prod_006',
    name: 'Dâu tây giống Nhật Hana Mộc Châu',
    farm_name: 'Mộc Châu Berry Garden',
    description:
      'Dâu tây Hana quả đỏ mọng, vị ngọt lịm thơm ngát, trồng chuẩn nhà kính hữu cơ tại cao nguyên sương mù Mộc Châu.',
    price: 135000,
    unit: 'hộp (500g)',
    category: 'Trái cây',
    origin: 'Mộc Châu, Sơn La',
    image_url:
      'https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 30,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.99,
    freshness_score: 99,
    sold_count: 680,
  },
  {
    id: 'prod_007',
    name: 'Bưởi da xanh ruột hồng Bến Tre',
    farm_name: 'Bến Tre Green Fruit',
    description:
      'Bưởi da xanh đặc sản miền Tây, tép bưởi hồng mọng nước, vị ngọt thanh không hạt, bổ sung khoáng chất tự nhiên.',
    price: 85000,
    unit: 'quả (~1.4kg)',
    category: 'Trái cây',
    origin: 'Bến Tre',
    image_url:
      'https://images.unsplash.com/photo-1577234286642-fc512a5f8f11?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 70,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.96,
    freshness_score: 96,
    sold_count: 215,
  },
  {
    id: 'prod_008',
    name: 'Xà lách thủy canh Romaine',
    farm_name: 'Eco Hydroponics Farm',
    description:
      'Xà lách Romaine giòn ngọt, trồng trong nhà kính công nghệ cao, rửa sạch ăn liền cực kỳ tiện lợi cho món salad tươi.',
    price: 28000,
    unit: 'túi (300g)',
    category: 'Rau củ',
    origin: 'Đà Lạt, Lâm Đồng',
    image_url:
      'https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 90,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.97,
    freshness_score: 97,
    sold_count: 180,
  },
  {
    id: 'prod_009',
    name: 'Dưa leo baby giòn ngọt',
    farm_name: 'Vĩnh Long Eco Farm',
    description:
      'Dưa leo mini giống Hà Lan, vỏ mỏng ruột đặc, giòn rụm không đắng, ăn trực tiếp hoặc làm nộm chua ngọt.',
    price: 30000,
    unit: 'kg',
    category: 'Rau củ',
    origin: 'Vĩnh Long',
    image_url:
      'https://images.unsplash.com/photo-1568584711075-3d021a7c3ca3?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 8,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.95,
    freshness_score: 95,
    sold_count: 310,
  },
  {
    id: 'prod_010',
    name: 'Cải xoăn Kale xoăn hữu cơ',
    farm_name: 'Dalat Organics',
    description:
      'Giàu chất chống oxy hóa, canxi và sắt, thích hợp làm sinh tố detox hoặc salad xanh.',
    price: 48000,
    unit: 'bó (400g)',
    category: 'Rau củ',
    origin: 'Đà Lạt, Lâm Đồng',
    image_url:
      'https://images.unsplash.com/photo-1524179091875-bf99a9a6af57?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 55,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.99,
    freshness_score: 99,
    sold_count: 275,
  },
  {
    id: 'prod_013',
    name: 'Nấm đùi gà tươi hữu cơ',
    farm_name: 'Viet Mushroom Co.',
    description:
      'Nấm đùi gà thân mập mạp, thịt nấm trắng tinh, thơm tự nhiên, xào hoặc nướng ăn giòn ngọt.',
    price: 45000,
    unit: 'gói (300g)',
    category: 'Nấm ăn',
    origin: 'Vĩnh Phúc',
    image_url:
      'https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 50,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.97,
    freshness_score: 97,
    sold_count: 220,
  },
  {
    id: 'prod_015',
    name: 'Tỏi cô đơn Lý Sơn chính hiệu',
    farm_name: 'Lý Sơn Island Heritage',
    description:
      'Đặc sản đảo Lý Sơn, củ tỏi tròn 1 nhánh duy nhất, vị cay nồng thơm dịu, dược tính tự nhiên cao.',
    price: 220000,
    unit: 'kg',
    category: 'Gia vị',
    origin: 'Lý Sơn, Quảng Ngãi',
    image_url:
      'https://images.unsplash.com/photo-1540148426945-6cf22a6b2383?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 25,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.99,
    freshness_score: 99,
    sold_count: 480,
  },
  {
    id: 'prod_017',
    name: 'Gạo ST25 Ông Cua (Đặc sản Sóc Trăng)',
    farm_name: 'Sóc Trăng Rice Delta',
    description:
      'Hạt gạo dài trong vắt, cơm chín dẻo mềm, thơm ngát mùi lá dứa tự nhiên, để nguội vẫn giữ độ dẻo thơm.',
    price: 175000,
    unit: 'túi (5kg)',
    category: 'Gạo & Ngũ cốc',
    origin: 'Sóc Trăng',
    image_url:
      'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 110,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.99,
    freshness_score: 99,
    sold_count: 890,
  },
  {
    id: 'prod_018',
    name: 'Hạt điều rang củi lụa Bình Phước',
    farm_name: 'Bình Phước Agro',
    description:
      'Hạt điều loại A hạt to tròn đều, rang củi thủ công giữ trọn độ ngậy béo tự nhiên, vị muối thoang thoảng giòn tan.',
    price: 140000,
    unit: 'hộp (500g)',
    category: 'Thực phẩm khô',
    origin: 'Bình Phước',
    image_url:
      'https://images.unsplash.com/photo-1509912760195-4f3b5eb5b210?auto=format&fit=crop&w=900&q=85',
    stock_quantity: 40,
    ai_quality: 'Loại 1 (Xuất sắc)',
    ai_confidence: 0.98,
    freshness_score: 98,
    sold_count: 420,
  },
];

const categoryIconMap = {
  All: Leaf,
  'Tất cả': Leaf,
  'Rau củ': Carrot,
  'Trái cây': Citrus,
  'Nấm ăn': Sprout,
  'Gia vị': Flame,
  'Gạo & Ngũ cốc': Wheat,
  'Thực phẩm khô': PackageCheck,
};

const priceRanges = [
  { label: 'Tất cả mức giá', min: null, max: null },
  { label: 'Dưới 40.000 đ', min: 0, max: 40000 },
  { label: '40.000 đ – 80.000 đ', min: 40000, max: 80000 },
  { label: '80.000 đ – 150.000 đ', min: 80000, max: 150000 },
  { label: 'Trên 150.000 đ', min: 150000, max: null },
];

const sortOptions = [
  { value: 'popular', label: 'Bán chạy nhất' },
  { value: 'rating_desc', label: 'Đánh giá cao nhất' },
  { value: 'price_asc', label: 'Giá: Thấp đến cao' },
  { value: 'price_desc', label: 'Giá: Cao đến thấp' },
  { value: 'newest', label: 'Mới thu hoạch' },
];

export default function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialCategory = searchParams.get('category') || 'All';
  const initialSearch = searchParams.get('search') || '';
  const initialSort = searchParams.get('sort') || 'popular';

  const [products, setProducts] = useState(initialSampleProducts);
  const [categories, setCategories] = useState([
    'All',
    'Rau củ',
    'Trái cây',
    'Nấm ăn',
    'Gia vị',
    'Gạo & Ngũ cốc',
    'Thực phẩm khô',
  ]);
  const [origins, setOrigins] = useState([]);
  const [popularTags, setPopularTags] = useState([
    'Cà chua Đà Lạt',
    'Bơ sáp 034',
    'Cam sành',
    'Dâu tây Hana',
    'Gạo ST25',
    'Nấm tươi',
    'Rau hữu cơ',
    'Tỏi Lý Sơn',
  ]);

  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [activeSearch, setActiveSearch] = useState(initialSearch);
  const [sortBy, setSortBy] = useState(initialSort);
  const [selectedPriceRangeIndex, setSelectedPriceRangeIndex] = useState(0);
  const [selectedAIQuality, setSelectedAIQuality] = useState('All');
  const [selectedOrigin, setSelectedOrigin] = useState('All');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minRating4, setMinRating4] = useState(false);
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);
  const [loading, setLoading] = useState(false);

  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [quickViewQty, setQuickViewQty] = useState(1);

  const user = getUser();
  const canSell = hasRole(user, 'SELLER');

  useEffect(() => {
    const cat = searchParams.get('category') || 'All';
    const s = searchParams.get('search') || '';
    const sort = searchParams.get('sort') || 'popular';
    setSelectedCategory(cat);
    setSearchInput(s);
    setActiveSearch(s);
    setSortBy(sort);
  }, [searchParams]);

  useEffect(() => {
    if (!quickViewProduct) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setQuickViewProduct(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickViewProduct]);

  useEffect(() => {
    productsAPI
      .getCategories()
      .then((res) => {
        if (res.data?.categories) {
          setCategories(['All', ...res.data.categories.filter((c) => c !== 'All')]);
        }
      })
      .catch((err) => console.warn('Could not fetch categories:', err));

    productsAPI
      .getOrigins()
      .then((res) => {
        if (res.data?.origins) setOrigins(res.data.origins);
      })
      .catch((err) => console.warn('Could not fetch origins:', err));

    productsAPI
      .getTags()
      .then((res) => {
        if (res.data?.tags) setPopularTags(res.data.tags);
      })
      .catch((err) => console.warn('Could not fetch tags:', err));
  }, []);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const priceFilter = priceRanges[selectedPriceRangeIndex];
      const params = {
        category: selectedCategory === 'All' ? undefined : selectedCategory,
        search: activeSearch.trim() || undefined,
        sort_by: sortBy,
        min_price: priceFilter?.min ?? undefined,
        max_price: priceFilter?.max ?? undefined,
        ai_quality: selectedAIQuality === 'All' ? undefined : selectedAIQuality,
        origin: selectedOrigin === 'All' ? undefined : selectedOrigin,
        in_stock: inStockOnly || undefined,
        min_rating: minRating4 ? 4 : undefined,
        per_page: 50,
      };

      const res = await productsAPI.getAll(params);
      if (res.data?.items) {
        setProducts(res.data.items);
      }
    } catch (err) {
      console.warn('API error, falling back to local dataset filtering:', err);
      const filtered = initialSampleProducts.filter((p) => {
        if (
          selectedCategory !== 'All' &&
          !p.category?.toLowerCase().includes(selectedCategory.toLowerCase())
        ) {
          return false;
        }
        if (activeSearch.trim()) {
          const q = activeSearch.toLowerCase();
          const match =
            p.name.toLowerCase().includes(q) ||
            p.farm_name?.toLowerCase().includes(q) ||
            p.origin?.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      });
      setProducts(filtered);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [
    selectedCategory,
    activeSearch,
    sortBy,
    selectedPriceRangeIndex,
    selectedAIQuality,
    selectedOrigin,
    inStockOnly,
    minRating4,
  ]);

  const updateUrlParams = (newCat, newSearch, newSort) => {
    const params = new URLSearchParams();
    if (newCat && newCat !== 'All') params.set('category', newCat);
    if (newSearch && newSearch.trim()) params.set('search', newSearch.trim());
    if (newSort && newSort !== 'popular') params.set('sort', newSort);
    setSearchParams(params, { replace: true });
  };

  const handleCategorySelect = (cat) => {
    setSelectedCategory(cat);
    updateUrlParams(cat, activeSearch, sortBy);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setActiveSearch(searchInput);
    updateUrlParams(selectedCategory, searchInput, sortBy);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveSearch('');
    updateUrlParams(selectedCategory, '', sortBy);
  };

  const handleTagClick = (tag) => {
    const cleanTag = tag.replace(/^[^\w\s\u00C0-\u1EF9]+/u, '').trim();
    setSearchInput(cleanTag);
    setActiveSearch(cleanTag);
    updateUrlParams(selectedCategory, cleanTag, sortBy);
  };

  const handleResetFilters = () => {
    setSelectedCategory('All');
    setSearchInput('');
    setActiveSearch('');
    setSortBy('popular');
    setSelectedPriceRangeIndex(0);
    setSelectedAIQuality('All');
    setSelectedOrigin('All');
    setInStockOnly(false);
    setMinRating4(false);
    setSearchParams({}, { replace: true });
  };

  const handleQuickAdd = (e, product) => {
    e.stopPropagation();
    if (!hasRole(getUser(), 'BUYER')) {
      toast.error('Đăng nhập bằng tài khoản người mua để thêm vào giỏ');
      return;
    }
    addToCart(product, 1);
    toast.success(`Đã thêm 1 ${product.unit || 'kg'} ${product.name} vào giỏ hàng`);
  };

  const openQuickView = (e, product) => {
    e.stopPropagation();
    setQuickViewProduct(product);
    setQuickViewQty(1);
  };

  const handleModalAddToCart = () => {
    if (!quickViewProduct) return;
    if (!hasRole(getUser(), 'BUYER')) {
      toast.error('Đăng nhập bằng tài khoản người mua để thêm vào giỏ');
      return;
    }
    addToCart(quickViewProduct, quickViewQty);
    toast.success(
      `Đã thêm ${quickViewQty} ${quickViewProduct.unit || 'kg'} ${quickViewProduct.name} vào giỏ hàng`
    );
    setQuickViewProduct(null);
  };

  const handleModalBuyNow = () => {
    if (!quickViewProduct) return;
    if (!hasRole(getUser(), 'BUYER')) {
      toast.error('Đăng nhập bằng tài khoản người mua để thêm vào giỏ');
      return;
    }
    addToCart(quickViewProduct, quickViewQty);
    setQuickViewProduct(null);
    navigate('/cart');
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== 'All') count++;
    if (activeSearch.trim()) count++;
    if (selectedPriceRangeIndex !== 0) count++;
    if (selectedAIQuality !== 'All') count++;
    if (selectedOrigin !== 'All') count++;
    if (inStockOnly) count++;
    if (minRating4) count++;
    return count;
  }, [
    selectedCategory,
    activeSearch,
    selectedPriceRangeIndex,
    selectedAIQuality,
    selectedOrigin,
    inStockOnly,
    minRating4,
  ]);

  const getFreshnessPercent = (p) => {
    if (p.freshness_score != null) return Math.min(100, Math.max(70, Math.round(p.freshness_score)));
    if (p.ai_confidence != null) {
      const val = p.ai_confidence <= 1 ? p.ai_confidence * 100 : p.ai_confidence;
      return Math.min(100, Math.max(70, Math.round(val)));
    }
    return 97;
  };

  return (
    <div className="bg-[#F0FDF4] text-[#14532D] font-['Raleway','Be_Vietnam_Pro',sans-serif] min-h-[70vh]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {/* Page Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] mb-1.5">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Sàn nông sản sạch kiểm định AI Vision</span>
            </div>
            <h1 className="font-['Lora',Georgia,serif] text-2xl sm:text-3xl font-bold text-[#14532D]">
              Khám phá và lựa chọn nông sản
            </h1>
            <p className="text-sm text-[#475569] mt-1">
              Thu hoạch trực tiếp từ nhà vườn Việt Nam, phân hạng độ tươi minh bạch trên từng lô
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 bg-white border border-[#BBF7D0] px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#14532D] shadow-xs">
              <Package className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
              <span>
                {loading ? 'Đang cập nhật...' : `${products.length} sản phẩm sẵn sàng`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowFilterDrawer(!showFilterDrawer)}
              aria-expanded={showFilterDrawer}
              className={`cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors border ${
                showFilterDrawer || activeFilterCount > 0
                  ? 'bg-[#15803D] text-white border-[#15803D]'
                  : 'bg-white text-[#14532D] border-[#BBF7D0] hover:border-[#15803D]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bộ lọc nâng cao</span>
              {activeFilterCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-[#A16207] text-white text-[10px] font-bold flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Search & Quick Tags */}
        <div className="bg-white border border-[#BBF7D0] rounded-2xl p-4 sm:p-5 mb-6 shadow-xs">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                placeholder="Tìm theo tên nông sản, nhà vườn (Green Valley...), vùng trồng (Đà Lạt, Mộc Châu...)"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Tìm kiếm nông sản theo tên, nhà vườn, vùng miền"
                className="w-full pl-10 pr-10 py-3 text-sm bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl focus:bg-white focus:border-[#15803D] focus:outline-none text-[#14532D] font-medium"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="cursor-pointer absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#14532D] p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white px-6 py-3 font-bold text-sm transition-colors shrink-0"
            >
              Tìm kiếm
            </button>
          </form>

          <div className="flex items-center gap-2 flex-wrap mt-3.5 pt-3 border-t border-[#F0FDF4]">
            <div className="flex items-center gap-1 text-xs font-bold text-[#475569] mr-1">
              <Tag className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
              <span>Mùa vụ nổi bật:</span>
            </div>
            {popularTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => handleTagClick(tag)}
                className="cursor-pointer text-xs bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#14532D] font-semibold px-3 py-1.5 rounded-lg transition-colors border border-[#BBF7D0]"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Category Tabs & Sort Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
            {categories.map((cat) => {
              const isActive = selectedCategory === cat;
              const CatIcon = categoryIconMap[cat] || Sprout;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategorySelect(cat)}
                  className={`cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors ${
                    isActive
                      ? 'bg-[#15803D] text-white border-[#15803D]'
                      : 'bg-white text-[#14532D] border-[#BBF7D0] hover:border-[#15803D]'
                  }`}
                >
                  <CatIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{cat === 'All' ? 'Tất cả nông sản' : cat}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 self-end lg:self-auto shrink-0">
            <label
              htmlFor="products-sort"
              className="flex items-center gap-1.5 text-xs text-[#475569] font-bold"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
              <span>Sắp xếp:</span>
            </label>
            <select
              id="products-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                updateUrlParams(selectedCategory, activeSearch, e.target.value);
              }}
              className="cursor-pointer bg-white border border-[#BBF7D0] text-[#14532D] font-bold text-xs rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-[#15803D] shadow-xs"
            >
              {sortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Advanced Filter Drawer */}
        {showFilterDrawer && (
          <div className="bg-white border border-[#BBF7D0] rounded-2xl p-5 mb-6 shadow-xs">
            <div className="flex items-center justify-between pb-3.5 border-b border-[#F0FDF4] mb-4">
              <div className="flex items-center gap-2 font-bold text-sm text-[#14532D]">
                <Filter className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                <span>Tùy chỉnh bộ lọc nông sản</span>
              </div>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="cursor-pointer text-xs font-bold text-[#A16207] hover:underline flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đặt lại bộ lọc ({activeFilterCount})</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <div className="text-xs font-bold text-[#14532D] mb-2.5">Khoảng giá (VNĐ)</div>
                <div className="flex flex-col gap-2">
                  {priceRanges.map((pr, idx) => (
                    <label
                      key={pr.label}
                      className="flex items-center gap-2.5 text-xs text-[#475569] font-medium cursor-pointer hover:text-[#15803D]"
                    >
                      <input
                        type="radio"
                        name="priceRange"
                        checked={selectedPriceRangeIndex === idx}
                        onChange={() => setSelectedPriceRangeIndex(idx)}
                        className="accent-[#15803D] w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>{pr.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#14532D] mb-2.5 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>Hạng chất lượng AI Vision</span>
                </div>
                <div className="flex flex-col gap-2">
                  {[
                    { value: 'All', label: 'Tất cả phân hạng' },
                    { value: 'Loại 1', label: 'Hạng 1 (Xuất sắc)' },
                    { value: 'Loại 2', label: 'Hạng 2 (Đạt chuẩn)' },
                  ].map((q) => (
                    <label
                      key={q.value}
                      className="flex items-center gap-2.5 text-xs text-[#475569] font-medium cursor-pointer hover:text-[#15803D]"
                    >
                      <input
                        type="radio"
                        name="aiQuality"
                        checked={selectedAIQuality === q.value}
                        onChange={() => setSelectedAIQuality(q.value)}
                        className="accent-[#15803D] w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>{q.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="filter-origin"
                  className="text-xs font-bold text-[#14532D] mb-2.5 flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>Vùng trồng / Xuất xứ</span>
                </label>
                <select
                  id="filter-origin"
                  value={selectedOrigin}
                  onChange={(e) => setSelectedOrigin(e.target.value)}
                  className="cursor-pointer w-full bg-white border border-[#BBF7D0] text-[#14532D] font-medium text-xs rounded-xl p-2.5 mb-4 focus:outline-none focus:border-[#15803D]"
                >
                  <option value="All">Tất cả vùng trồng</option>
                  {origins.map((orig) => (
                    <option key={orig} value={orig}>
                      {orig}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-2 text-xs font-bold text-[#14532D] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="accent-[#15803D] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Chỉ hiển thị nông sản còn hàng</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-[#14532D] cursor-pointer pt-3">
                  <input
                    type="checkbox"
                    checked={minRating4}
                    onChange={(e) => setMinRating4(e.target.checked)}
                    className="accent-[#15803D] w-4 h-4 rounded cursor-pointer"
                  />
                  <span>Từ 4 sao trở lên</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Active Filter Chips */}
        {activeFilterCount > 0 && (
          <div className="flex items-center gap-2 flex-wrap mb-6">
            <span className="text-xs font-bold text-[#475569]">Đang lọc:</span>
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => handleCategorySelect('All')}
                className="cursor-pointer inline-flex items-center gap-1.5 bg-white text-[#15803D] text-xs font-bold px-3 py-1 rounded-full border border-[#BBF7D0] hover:bg-[#F0FDF4]"
              >
                <span>Danh mục: {selectedCategory}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {activeSearch && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="cursor-pointer inline-flex items-center gap-1.5 bg-white text-[#15803D] text-xs font-bold px-3 py-1 rounded-full border border-[#BBF7D0] hover:bg-[#F0FDF4]"
              >
                <span>Từ khóa: "{activeSearch}"</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {selectedPriceRangeIndex !== 0 && (
              <button
                type="button"
                onClick={() => setSelectedPriceRangeIndex(0)}
                className="cursor-pointer inline-flex items-center gap-1.5 bg-white text-[#15803D] text-xs font-bold px-3 py-1 rounded-full border border-[#BBF7D0] hover:bg-[#F0FDF4]"
              >
                <span>Giá: {priceRanges[selectedPriceRangeIndex]?.label}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {selectedAIQuality !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedAIQuality('All')}
                className="cursor-pointer inline-flex items-center gap-1.5 bg-white text-[#15803D] text-xs font-bold px-3 py-1 rounded-full border border-[#BBF7D0] hover:bg-[#F0FDF4]"
              >
                <span>AI: {selectedAIQuality}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {selectedOrigin !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedOrigin('All')}
                className="cursor-pointer inline-flex items-center gap-1.5 bg-white text-[#15803D] text-xs font-bold px-3 py-1 rounded-full border border-[#BBF7D0] hover:bg-[#F0FDF4]"
              >
                <span>Xuất xứ: {selectedOrigin}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {inStockOnly && (
              <button
                type="button"
                onClick={() => setInStockOnly(false)}
                className="cursor-pointer inline-flex items-center gap-1.5 bg-white text-[#15803D] text-xs font-bold px-3 py-1 rounded-full border border-[#BBF7D0] hover:bg-[#F0FDF4]"
              >
                <span>Chỉ còn hàng</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {minRating4 && (
              <button
                type="button"
                onClick={() => setMinRating4(false)}
                className="cursor-pointer inline-flex items-center gap-1.5 bg-white text-[#15803D] text-xs font-bold px-3 py-1 rounded-full border border-[#BBF7D0] hover:bg-[#F0FDF4]"
              >
                <span>Từ 4 sao trở lên</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={handleResetFilters}
              className="cursor-pointer text-xs font-bold text-[#DC2626] hover:underline ml-1"
            >
              Xóa tất cả
            </button>
          </div>
        )}

        {/* Product Grid / Loading / Empty State */}
        {loading ? (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
            aria-busy="true"
            aria-label="Đang tải danh sách nông sản"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="bg-white border border-[#BBF7D0] rounded-2xl overflow-hidden shadow-xs"
              >
                <div className="h-48 agx-skeleton" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-28 rounded-md agx-skeleton" />
                  <div className="h-4 w-4/5 rounded-md agx-skeleton" />
                  <div className="h-3 w-20 rounded-md agx-skeleton" />
                  <div className="pt-2 flex items-center justify-between">
                    <div className="h-5 w-24 rounded-md agx-skeleton" />
                    <div className="h-4 w-12 rounded-md agx-skeleton" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="p-10 sm:p-14 text-center rounded-2xl bg-white border border-[#BBF7D0] shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] flex items-center justify-center mx-auto mb-4">
              <Sprout className="w-8 h-8" aria-hidden="true" />
            </div>
            <h2 className="font-['Lora',Georgia,serif] font-bold text-xl text-[#14532D] mb-2">
              {activeFilterCount > 0
                ? 'Không tìm thấy nông sản khớp tiêu chí lọc'
                : 'Chưa có lô nông sản nào đang mở bán trên sàn'}
            </h2>
            <p className="text-[#475569] text-sm max-w-md mx-auto mb-6 leading-relaxed">
              {activeFilterCount > 0
                ? `Chưa có sản phẩm nào khớp với từ khóa "${activeSearch}" hoặc bộ lọc hiện tại. Hãy đặt lại bộ lọc để xem toàn bộ nông sản tươi sạch.`
                : 'Các nhà vườn đối tác đang chuẩn bị đợt thu hoạch mới. Bạn có thể đăng ký mở gian hàng nhà vườn hoặc xem bộ danh mục nông sản mẫu đã kiểm định AI.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="cursor-pointer rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-5 py-2.5 text-xs font-bold transition-colors"
                >
                  Xem tất cả nông sản
                </button>
              )}
              <Link
                to={canSell ? '/seller/create' : '/sell'}
                className="cursor-pointer inline-flex items-center gap-2 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] px-5 py-2.5 text-xs font-bold transition-colors"
              >
                <Store className="w-4 h-4" aria-hidden="true" />
                <span>{canSell ? 'Đăng bán lô nông sản mới' : 'Đăng ký mở gian hàng'}</span>
              </Link>
              <button
                type="button"
                onClick={() => setProducts(initialSampleProducts)}
                className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white text-[#14532D] hover:bg-[#F0FDF4] px-4 py-2.5 text-xs font-bold transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                <span>Xem nông sản mẫu AI Vision</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {products.map((p) => {
              const isLowStock =
                p.stock_quantity !== undefined && p.stock_quantity <= 10 && p.stock_quantity > 0;
              const isOutOfStock = p.stock_quantity !== undefined && p.stock_quantity === 0;
              const freshnessPct = getFreshnessPercent(p);

              return (
                <article
                  key={p.id}
                  onClick={() => navigate(`/products/${p.id}`)}
                  className="group cursor-pointer rounded-2xl bg-white border border-[#BBF7D0] overflow-hidden shadow-xs hover:shadow-lg hover:border-[#15803D] transition-all duration-200 flex flex-col"
                >
                  <div className="relative h-48 bg-[#F0FDF4] overflow-hidden">
                    <img
                      src={
                        p.image_url ||
                        'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=900&q=85'
                      }
                      alt={`${p.name} - ${p.farm_name || 'Nhà vườn AgriXanh'}`}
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
                      onClick={(e) => openQuickView(e, p)}
                      className="cursor-pointer absolute left-2.5 bottom-2.5 bg-white/95 hover:bg-white text-[#14532D] px-2.5 py-1.5 rounded-xl text-[11px] font-bold shadow-md opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center gap-1.5 border border-[#BBF7D0]"
                      title="Xem nhanh thông tin AI và nhà vườn"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>Xem nhanh</span>
                    </button>

                    <button
                      type="button"
                      title="Thêm nhanh vào giỏ hàng"
                      aria-label={`Thêm ${p.name} vào giỏ hàng`}
                      disabled={isOutOfStock}
                      onClick={(e) => handleQuickAdd(e, p)}
                      className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 absolute right-2.5 bottom-2.5 w-9 h-9 rounded-xl bg-white text-[#15803D] hover:bg-[#15803D] hover:text-white border border-[#BBF7D0] shadow-md flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-center justify-between text-xs text-[#475569] mb-1 gap-2">
                      <span className="font-semibold truncate">
                        {p.farm_name || p.farm || 'Green Valley Farm'}
                      </span>
                      {p.origin && (
                        <span className="inline-flex items-center gap-1 text-[11px] shrink-0">
                          <MapPin className="w-3 h-3 text-[#15803D]" aria-hidden="true" />
                          <span className="truncate max-w-[95px]">{p.origin.split(',')[0]}</span>
                        </span>
                      )}
                    </div>

                    <h3
                      className="font-['Lora',Georgia,serif] font-bold text-base text-[#14532D] line-clamp-2 mb-2 group-hover:text-[#15803D] transition-colors"
                      title={p.name}
                    >
                      {p.name}
                    </h3>

                    <div className="flex items-center justify-between gap-2 mb-3">
                      {isOutOfStock ? (
                        <span className="text-[11px] font-bold text-[#DC2626] bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                          Tạm hết hàng
                        </span>
                      ) : isLowStock ? (
                        <span className="text-[11px] font-bold text-[#A16207] bg-[#FEFCE8] border border-[#FDE68A] px-2 py-0.5 rounded-md">
                          Còn {p.stock_quantity} {p.unit || 'kg'}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 rounded-md">
                          Độ tươi AI: {freshnessPct}%
                        </span>
                      )}
                    </div>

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
              );
            })}
          </div>
        )}

        {/* Quick View Modal */}
        {quickViewProduct && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Xem nhanh ${quickViewProduct.name}`}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setQuickViewProduct(null)}
          >
            <div
              className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl relative border border-[#BBF7D0]"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setQuickViewProduct(null)}
                aria-label="Đóng cửa sổ xem nhanh"
                className="cursor-pointer absolute right-4 top-4 z-10 w-9 h-9 rounded-full bg-white/95 hover:bg-[#F0FDF4] text-[#14532D] border border-[#BBF7D0] flex items-center justify-center shadow-sm transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="grid grid-cols-1 md:grid-cols-2">
                <div className="relative h-64 md:h-full min-h-[300px] bg-[#F0FDF4]">
                  <img
                    src={
                      quickViewProduct.image_url ||
                      'https://images.unsplash.com/photo-1631021967261-c57ee4dfa9bb?auto=format&fit=crop&w=900&q=85'
                    }
                    alt={quickViewProduct.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-lg bg-white/95 border border-[#BBF7D0] px-3 py-1.5 text-xs font-bold text-[#14532D] shadow-sm">
                    <Sparkles className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    <span>{quickViewProduct.ai_quality || 'Hạng 1'}</span>
                  </div>
                </div>

                <div className="p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] font-semibold mb-1.5">
                      <span>{quickViewProduct.category}</span>
                      {quickViewProduct.seller_id ? (
                        <Link
                          to={`/farms/${quickViewProduct.seller_id}`}
                          onClick={() => setQuickViewProduct(null)}
                          className="cursor-pointer text-[#15803D] underline font-bold"
                        >
                          {quickViewProduct.farm_name || 'Nhà vườn đối tác'}
                        </Link>
                      ) : (
                        <span className="text-[#15803D] font-bold">
                          {quickViewProduct.farm_name || 'Nông trại Việt'}
                        </span>
                      )}
                    </div>

                    <h2 className="font-['Lora',Georgia,serif] text-xl font-bold text-[#14532D] mb-2 leading-tight">
                      {quickViewProduct.name}
                    </h2>

                    <div className="flex flex-wrap items-center gap-3 text-xs mb-3 text-[#475569]">
                      <RatingBadge avg={quickViewProduct.rating_avg} count={quickViewProduct.rating_count} />
                      <span>Đã bán {quickViewProduct.sold_count || 120}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                        <span>{quickViewProduct.origin || 'Việt Nam'}</span>
                      </span>
                    </div>

                    <div className="text-2xl font-extrabold text-[#15803D] mb-3 tabular-nums">
                      {Number(quickViewProduct.price).toLocaleString('vi-VN')} đ{' '}
                      <span className="text-xs font-semibold text-[#475569]">
                        / {quickViewProduct.unit || 'kg'}
                      </span>
                    </div>

                    <p className="text-xs text-[#475569] line-clamp-3 mb-4 leading-relaxed">
                      {quickViewProduct.description ||
                        'Nông sản hữu cơ tươi ngon canh tác tự nhiên, thu hoạch tại vườn và đóng gói bảo quản đạt chuẩn.'}
                    </p>

                    <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-3.5 mb-4 text-xs">
                      <div className="flex items-center justify-between font-bold text-[#15803D] mb-1.5">
                        <span className="flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                          <span>Giám định ngoại quan AI Vision</span>
                        </span>
                        <span>{getFreshnessPercent(quickViewProduct)}% tươi</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#DCFCE7] overflow-hidden mb-2">
                        <div
                          className="h-full bg-[#22C55E] rounded-full transition-all duration-500"
                          style={{ width: `${getFreshnessPercent(quickViewProduct)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#14532D]">
                        {quickViewProduct.ai_details ||
                          'Đạt chuẩn VietGAP, sắc tố bề mặt đồng đều, không phát hiện vết dập hoặc đốm nấm.'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-bold text-[#14532D]">Số lượng mua:</span>
                      <div className="flex items-center border border-[#BBF7D0] rounded-xl overflow-hidden bg-white">
                        <button
                          type="button"
                          aria-label="Giảm số lượng"
                          onClick={() => setQuickViewQty(Math.max(1, quickViewQty - 1))}
                          className="cursor-pointer px-3 py-1.5 bg-[#F0FDF4] hover:bg-[#DCFCE7] font-bold text-sm text-[#14532D] transition-colors"
                        >
                          −
                        </button>
                        <span className="px-3 py-1.5 text-xs font-bold min-w-[60px] text-center text-[#14532D]">
                          {quickViewQty} {quickViewProduct.unit || 'kg'}
                        </span>
                        <button
                          type="button"
                          aria-label="Tăng số lượng"
                          onClick={() => setQuickViewQty(quickViewQty + 1)}
                          className="cursor-pointer px-3 py-1.5 bg-[#F0FDF4] hover:bg-[#DCFCE7] font-bold text-sm text-[#14532D] transition-colors"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 mb-3">
                      <button
                        type="button"
                        onClick={handleModalAddToCart}
                        className="cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#15803D] text-[#15803D] hover:bg-[#F0FDF4] py-2.5 text-xs font-bold transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Thêm vào giỏ</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleModalBuyNow}
                        className="cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#A16207] hover:bg-[#854D0E] text-white py-2.5 text-xs font-bold transition-colors"
                      >
                        <span>Mua ngay</span>
                      </button>
                    </div>

                    <Link
                      to={`/products/${quickViewProduct.id}`}
                      onClick={() => setQuickViewProduct(null)}
                      className="cursor-pointer block text-center text-xs font-bold text-[#15803D] hover:underline"
                    >
                      Xem hồ sơ giám định và chi tiết nông sản
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
