import { useState, useEffect, useRef, useCallback, useId } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bot,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  RotateCcw,
  Maximize2,
  Minimize2,
  X,
  Send,
  Sprout,
  ShoppingBag,
  BarChart3,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Lock,
  Loader2,
  MessageSquarePlus,
  FileSpreadsheet,
  Download,
  Cpu,
  Copy,
  Check,
  Gauge,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import api, { aiChatAPI, apiMediaUrl } from '../services/api';
import toast from 'react-hot-toast';

const PORTAL_CONFIG = {
  buyer: {
    title: 'Trợ lý Nông sản AgriXanh',
    shortLabel: 'Trợ lý AI',
    compactSubtitle: 'Tư vấn Nông sản',
    scopeShort: 'Khách hàng',
    scopeBadge: 'Khách hàng — Nông sản & Đơn cá nhân',
    guardrailText: 'Phạm vi Khách hàng: chỉ tư vấn nông sản công khai và đơn hàng cá nhân của bạn.',
    welcomeHeading: 'Hôm nay bạn muốn tìm nông sản gì?',
    description:
      'Hỗ trợ chọn nông sản tươi đạt chuẩn AI Vision, mẹo bảo quản đúng cách, kiểm tra mã giảm giá và theo dõi đơn hàng của bạn.',
    placeholder: 'Hỏi về nông sản tươi, cách bảo quản, đơn hàng của bạn…',
    defaultQuestions: [
      'Gợi ý các nông sản tươi đạt chuẩn Loại 1 đang bán',
      'Đơn hàng gần nhất của tôi đang ở trạng thái nào?',
      'Cách bảo quản rau củ Đà Lạt giữ độ tươi lâu',
      'Hiện tại trên sàn có mã giảm giá nào?',
    ],
  },
  seller: {
    title: 'Trợ lý Quản lý Nhà vườn',
    shortLabel: 'Trợ lý AI',
    compactSubtitle: 'Trợ lý Nhà vườn',
    scopeShort: 'Nhà vườn',
    scopeBadge: 'Nhà vườn — Chỉ dữ liệu vườn của bạn',
    guardrailText: 'Phạm vi Nhà vườn: chỉ truy xuất doanh thu, tồn kho và đơn thuộc vườn của bạn.',
    welcomeHeading: 'Sẵn sàng hỗ trợ vận hành nhà vườn',
    description:
      'Phân tích doanh thu và đối soát nhà vườn, rà soát đơn cần đóng gói, cảnh báo tồn kho cận hạn và đánh giá khách hàng.',
    placeholder: 'Hỏi về doanh thu vườn, đơn chờ xử lý, tồn kho cận hạn…',
    defaultQuestions: [
      'Báo cáo doanh thu và tình hình đơn hàng của vườn tôi',
      'Sản phẩm nào của vườn sắp hết tồn kho hoặc cận hạn 7 ngày?',
      'Vườn tôi có đánh giá nào của khách chưa phản hồi không?',
      'Tư vấn quy cách đóng gói lạnh cho nông sản tươi',
    ],
  },
  admin: {
    title: 'Trợ lý Điều hành Sàn AgriXanh',
    shortLabel: 'Trợ lý AI',
    compactSubtitle: 'Điều hành Sàn',
    scopeShort: 'Quản trị',
    scopeBadge: 'Quản trị — Điều hành toàn sàn',
    guardrailText: 'Phạm vi Quản trị: tổng hợp toàn sàn, xuất báo cáo Excel và điều phối nội dung.',
    welcomeHeading: 'Trung tâm điều hành nhanh AgriXanh',
    description:
      'Tổng hợp doanh thu GMV, xuất file Excel doanh thu, soạn thảo banner/bài viết và rà soát đầu việc chờ duyệt toàn sàn.',
    placeholder: 'Hỏi doanh thu, xuất Excel, đăng banner/bài viết, kiểm duyệt…',
    defaultQuestions: [
      'Xuất file Excel báo cáo doanh thu toàn sàn',
      'Đăng banner: Tuần lễ Nông sản Sạch VietGAP ưu đãi 20%',
      'Viết và đăng bài viết hướng dẫn bảo quản rau củ hữu cơ',
      'Thống kê hồ sơ nhà vườn, kho AI và báo cáo vi phạm chờ duyệt',
    ],
  },
};

const TIER_LABELS = {
  balanced: 'Cân bằng',
  high_accuracy: 'Chi tiết cao',
  fast_lite: 'Nhanh gọn',
};

const INTERNAL_MODEL_NAMES = {
  'agrixanh-guardrail': 'AgriXanh Guardrail',
  'agrixanh-scoped-engine': 'AgriXanh Scoped Engine',
  'agrixanh-admin-agent': 'AgriXanh Admin Agent',
};

function resolveModelLabel(modelName, modelUsed) {
  if (modelName && String(modelName).trim()) return String(modelName).trim();
  if (!modelUsed) return null;
  const key = String(modelUsed).trim();
  return INTERNAL_MODEL_NAMES[key] || key;
}

function getQuotaVisual(status) {
  switch (status) {
    case 'exhausted':
      return {
        label: 'Hết hạn mức',
        textClass: 'text-[#DC2626]',
        badgeClass: 'bg-red-50 text-[#DC2626] border-red-200',
        barClass: 'bg-[#DC2626]',
        trackClass: 'bg-red-100',
        isAlert: true,
      };
    case 'critical':
      return {
        label: 'Sắp cạn',
        textClass: 'text-[#DC2626]',
        badgeClass: 'bg-red-50 text-[#DC2626] border-red-200',
        barClass: 'bg-[#DC2626]',
        trackClass: 'bg-red-100',
        isAlert: true,
      };
    case 'warning':
      return {
        label: 'Còn ít',
        textClass: 'text-[#A16207]',
        badgeClass: 'bg-amber-50 text-[#A16207] border-amber-200',
        barClass: 'bg-[#F59E0B]',
        trackClass: 'bg-amber-100',
        isAlert: true,
      };
    default:
      return {
        label: 'Ổn định',
        textClass: 'text-[#15803D]',
        badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
        barClass: 'bg-[#22C55E]',
        trackClass: 'bg-[#DCFCE7]',
        isAlert: false,
      };
  }
}

function getCurrentIsoTimestamp() {
  return new Date().toISOString();
}

function formatMessageTime(value) {
  if (!value) return null;
  try {
    let raw = value;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
        raw = `${trimmed.replace(' ', 'T')}Z`;
      }
    }
    const date = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return null;
  }
}

function formatCardPrice(price) {
  if (price === null || price === undefined || price === '') return null;
  if (typeof price === 'number' && Number.isFinite(price)) {
    return `${price.toLocaleString('vi-VN')} ₫`;
  }
  const str = String(price).trim();
  if (/^\d+(\.\d+)?$/.test(str)) {
    return `${Number(str).toLocaleString('vi-VN')} ₫`;
  }
  return str;
}

function renderCardIcon(type) {
  switch (type) {
    case 'product':
      return <Sprout className="w-4 h-4" />;
    case 'order':
      return <ShoppingBag className="w-4 h-4" />;
    case 'stat':
      return <BarChart3 className="w-4 h-4" />;
    case 'download':
      return <FileSpreadsheet className="w-4 h-4" />;
    default:
      return <ExternalLink className="w-4 h-4" />;
  }
}

/**
 * Bộ render Markdown an toàn hoàn toàn bằng React (không dùng dangerouslySetInnerHTML).
 * Hỗ trợ: **in đậm**, `inline code`, *in nghiêng*, danh sách `-` / `*` / `1.`, trích dẫn `>`, tiêu đề `#`.
 */
function renderInlineMarkdown(text, keyPrefix) {
  if (!text) return null;
  const tokens = [];
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+?\*\*|\*[^*\s][^*\n]*?\*)/g;
  let lastIndex = 0;
  let match;
  let tokenIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const matched = match[0];
    tokenIdx += 1;

    if (matched.startsWith('`') && matched.endsWith('`')) {
      tokens.push(
        <code
          key={`${keyPrefix}-code-${tokenIdx}`}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[#14532D] font-mono text-[11.5px] break-all"
        >
          {matched.slice(1, -1)}
        </code>
      );
    } else if (matched.startsWith('**') && matched.endsWith('**')) {
      tokens.push(
        <strong
          key={`${keyPrefix}-b-${tokenIdx}`}
          className="font-bold text-[#14532D]"
        >
          {matched.slice(2, -2)}
        </strong>
      );
    } else if (matched.startsWith('*') && matched.endsWith('*')) {
      tokens.push(
        <em key={`${keyPrefix}-i-${tokenIdx}`} className="italic">
          {matched.slice(1, -1)}
        </em>
      );
    } else {
      tokens.push(matched);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function MarkdownContent({ text, idPrefix }) {
  const safeText = String(text || '').replace(/\r\n/g, '\n');
  if (!safeText.trim()) return null;

  const lines = safeText.split('\n');
  const blocks = [];
  let idx = 0;

  while (idx < lines.length) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      idx += 1;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        content: headingMatch[2],
        key: `${idPrefix}-h-${idx}`,
      });
      idx += 1;
      continue;
    }

    // Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      const startIdx = idx;
      while (idx < lines.length && lines[idx].trim().startsWith('>')) {
        quoteLines.push(lines[idx].trim().replace(/^>\s?/, ''));
        idx += 1;
      }
      blocks.push({
        type: 'blockquote',
        lines: quoteLines,
        key: `${idPrefix}-q-${startIdx}`,
      });
      continue;
    }

    // Unordered list (- item, * item, • item)
    if (/^([-*•])\s+/.test(trimmed)) {
      const items = [];
      const startIdx = idx;
      while (idx < lines.length && /^([-*•])\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^([-*•])\s+/, ''));
        idx += 1;
      }
      blocks.push({
        type: 'ul',
        items,
        key: `${idPrefix}-ul-${startIdx}`,
      });
      continue;
    }

    // Ordered list (1. item)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      const startIdx = idx;
      while (idx < lines.length && /^\d+\.\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^\d+\.\s+/, ''));
        idx += 1;
      }
      blocks.push({
        type: 'ol',
        items,
        key: `${idPrefix}-ol-${startIdx}`,
      });
      continue;
    }

    // Paragraph (collect contiguous plain lines)
    const paraLines = [];
    const startIdx = idx;
    while (
      idx < lines.length &&
      lines[idx].trim() &&
      !/^(#{1,3})\s+/.test(lines[idx].trim()) &&
      !lines[idx].trim().startsWith('>') &&
      !/^([-*•])\s+/.test(lines[idx].trim()) &&
      !/^\d+\.\s+/.test(lines[idx].trim())
    ) {
      paraLines.push(lines[idx].trim());
      idx += 1;
    }
    blocks.push({
      type: 'paragraph',
      lines: paraLines,
      key: `${idPrefix}-p-${startIdx}`,
    });
  }

  return (
    <div className="space-y-2 text-[12.5px] sm:text-[13px] leading-[1.6] text-[#14532D] break-words">
      {blocks.map((block) => {
        if (block.type === 'heading') {
          return (
            <p
              key={block.key}
              className="font-bold text-[#14532D] text-[13px] sm:text-[13.5px] leading-snug pt-0.5"
              style={{ fontFamily: 'var(--font-heading)' }}
            >
              {renderInlineMarkdown(block.content, block.key)}
            </p>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={block.key}
              className="border-l-[3px] border-[#15803D] bg-[#F0FDF4] pl-2.5 pr-2 py-1.5 rounded-r-lg text-[12px] text-[#14532D]/90 space-y-1"
            >
              {block.lines.map((line, lIdx) => (
                <p key={`${block.key}-${lIdx}`}>
                  {renderInlineMarkdown(line, `${block.key}-${lIdx}`)}
                </p>
              ))}
            </blockquote>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul
              key={block.key}
              className="list-disc pl-4 space-y-1 marker:text-[#15803D]"
            >
              {block.items.map((item, iIdx) => (
                <li key={`${block.key}-${iIdx}`} className="pl-0.5">
                  {renderInlineMarkdown(item, `${block.key}-${iIdx}`)}
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol
              key={block.key}
              className="list-decimal pl-4 space-y-1 marker:text-[#15803D] marker:font-semibold"
            >
              {block.items.map((item, iIdx) => (
                <li key={`${block.key}-${iIdx}`} className="pl-0.5">
                  {renderInlineMarkdown(item, `${block.key}-${iIdx}`)}
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={block.key}>
            {block.lines.map((line, lIdx) => (
              <span key={`${block.key}-${lIdx}`}>
                {lIdx > 0 && <br />}
                {renderInlineMarkdown(line, `${block.key}-${lIdx}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function ChatDataCard({ card, onNavigate }) {
  const [imgError, setImgError] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (card?.type === 'download') {
    const handleDownload = async () => {
      if (downloading) return;
      const rawEndpoint = card?.download_endpoint || '/statistics/export-revenue';
      const normalizedEndpoint = rawEndpoint.replace(/^\/api\/v1/, '');
      const filename = card?.filename || 'AgriXanh_BaoCaoDoanhThu.csv';
      setDownloading(true);
      try {
        const res = await api.get(normalizedEndpoint, {
          params: card?.download_params || undefined,
          responseType: 'blob',
        });
        const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.setAttribute('download', filename);
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.URL.revokeObjectURL(url);
        toast.success('Đã tải báo cáo doanh thu!');
      } catch (err) {
        const detail = err?.response?.data?.detail;
        toast.error(
          typeof detail === 'string'
            ? detail
            : 'Không thể tải báo cáo doanh thu. Vui lòng thử lại.'
        );
      } finally {
        setDownloading(false);
      }
    };

    return (
      <button
        type="button"
        onClick={handleDownload}
        disabled={downloading}
        className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] rounded-xl disabled:cursor-wait disabled:opacity-75"
      >
        <div className="flex items-start gap-3 p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] hover:border-[#15803D] transition-colors duration-200 w-full group shadow-2xs">
          <div
            className="w-10 h-10 rounded-xl bg-[#15803D] text-white flex items-center justify-center shrink-0 shadow-xs"
            aria-hidden="true"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-[#14532D] leading-snug line-clamp-2">
                {card?.title || 'Báo cáo doanh thu AgriXanh'}
              </p>
              <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0] whitespace-nowrap">
                {card?.badge || 'Excel (.csv)'}
              </span>
            </div>

            {card?.subtitle && (
              <p className="text-[11px] text-[#475569] mt-0.5 line-clamp-2 leading-relaxed">
                {card.subtitle}
              </p>
            )}

            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-medium text-[#475569] truncate">
                {card?.filename || 'AgriXanh_BaoCaoDoanhThu.csv'}
              </span>
              <span className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#A16207] group-hover:bg-[#854D0E] px-2.5 py-1 text-[11px] font-bold text-white transition-colors">
                {downloading ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    <span>Đang tải…</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Tải xuống</span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>
      </button>
    );
  }

  const imageSrc = card?.image || card?.image_url ? apiMediaUrl(card.image || card.image_url) : null;
  const formattedPrice = formatCardPrice(card?.price ?? card?.value);
  const targetLink = card?.link || card?.url || card?.href || null;

  const content = (
    <div className="flex items-start gap-3 p-2.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] hover:border-[#15803D] hover:bg-[#DCFCE7]/45 transition-colors duration-200 text-left w-full group">
      {imageSrc && !imgError ? (
        <img
          src={imageSrc}
          alt={card?.title || 'Hình ảnh dữ liệu'}
          onError={() => setImgError(true)}
          className="w-11 h-11 rounded-lg object-cover border border-[#BBF7D0] shrink-0 bg-white"
        />
      ) : (
        <div
          className="w-10 h-10 rounded-lg bg-white border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0 shadow-2xs"
          aria-hidden="true"
        >
          {renderCardIcon(card?.type)}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-bold text-[#14532D] leading-snug line-clamp-2">
            {card?.title || card?.name || 'Thông tin dữ liệu'}
          </p>
          {card?.badge && (
            <span className="shrink-0 max-w-[140px] truncate inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white text-[#15803D] border border-[#BBF7D0]">
              {card.badge}
            </span>
          )}
        </div>

        {card?.subtitle && (
          <p className="text-[11px] text-[#475569] mt-0.5 line-clamp-2 leading-relaxed">
            {card.subtitle}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 mt-1.5">
          {formattedPrice ? (
            <span className="text-xs font-extrabold text-[#15803D] tabular-nums">
              {formattedPrice}
            </span>
          ) : (
            <span />
          )}

          {targetLink && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#A16207] group-hover:text-[#854D0E] transition-colors">
              <span>Xem chi tiết</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          )}
        </div>
      </div>
    </div>
  );

  if (targetLink) {
    return (
      <button
        type="button"
        onClick={() => onNavigate(targetLink)}
        className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] rounded-xl"
      >
        {content}
      </button>
    );
  }

  return content;
}

export default function AIChatbotWidget({ portalScope = 'buyer' }) {
  const scopeKey = PORTAL_CONFIG[portalScope] ? portalScope : 'buyer';
  const config = PORTAL_CONFIG[scopeKey];
  const modelListboxId = useId();
  const inputId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messagesByScope, setMessagesByScope] = useState({});
  const [customSuggestionsByScope, setCustomSuggestionsByScope] = useState({});
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [loadedScopes, setLoadedScopes] = useState({});

  // Model & Quota Telemetry state
  const [aiStatus, setAiStatus] = useState(null);
  const [selectedModel, setSelectedModel] = useState('');
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isSwitchingModel, setIsSwitchingModel] = useState(false);
  const [focusedModelIndex, setFocusedModelIndex] = useState(0);

  // Copy feedback state
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const modelMenuRef = useRef(null);
  const modelTriggerRef = useRef(null);
  const modelOptionRefs = useRef([]);
  const copyTimerRef = useRef(null);
  const msgSeqRef = useRef(1);

  const messages = messagesByScope[scopeKey] || [];
  const isScopeLoaded = Boolean(loadedScopes[scopeKey]);

  const suggestedQuestions =
    Array.isArray(customSuggestionsByScope[scopeKey]) &&
    customSuggestionsByScope[scopeKey].length > 0
      ? customSuggestionsByScope[scopeKey]
      : config.defaultQuestions;

  const modelsList = Array.isArray(aiStatus?.models) ? aiStatus.models : [];

  const activeModelObj = (() => {
    if (selectedModel && modelsList.length > 0) {
      const matched = modelsList.find((m) => m.id === selectedModel);
      if (matched) return matched;
    }
    if (aiStatus?.active_model) {
      const matched = modelsList.find((m) => m.id === aiStatus.active_model.id);
      return matched || aiStatus.active_model;
    }
    return modelsList[0] || null;
  })();

  const activeModelId = selectedModel || activeModelObj?.id || aiStatus?.default_model || '';
  const activeModelName = activeModelObj?.name || resolveModelLabel(null, activeModelId) || 'Gemini 3 Flash';

  const activeQuota = (() => {
    if (selectedModel && modelsList.length > 0) {
      const matched = modelsList.find((m) => m.id === selectedModel);
      if (matched) {
        return {
          used_today: matched.used_today,
          daily_limit: matched.daily_limit,
          remaining: matched.remaining,
          used_percent: matched.used_percent,
          remaining_percent: matched.remaining_percent,
          status: matched.status,
          reset_label: matched.reset_label || 'Làm mới 00:00 (GMT+7)',
        };
      }
    }
    return aiStatus?.quota || null;
  })();

  const quotaVisual = getQuotaVisual(activeQuota?.status);

  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages.length, isLoading, isOpen, scrollToBottom]);

  // Cleanup copy timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Fetch lightweight AI status on mount / scope change for floating button & telemetry
  const applyStatusPayload = useCallback((data, preferredModelId = '') => {
    if (!data || !(data.active_model || data.models || data.quota)) return;
    setAiStatus(data);
    setSelectedModel((prev) => {
      if (preferredModelId) return preferredModelId;
      if (prev && Array.isArray(data.models) && data.models.some((m) => m.id === prev)) {
        return prev;
      }
      return data.active_model?.id || data.default_model || '';
    });
  }, []);

  const fetchAiStatus = useCallback(
    async (preferredModelId = '') => {
      try {
        const res = await aiChatAPI.status(scopeKey, preferredModelId || undefined);
        applyStatusPayload(res?.data, preferredModelId);
      } catch {
        // Silent fallback if guest/unauthorized or offline
      }
    },
    [scopeKey, applyStatusPayload]
  );

  useEffect(() => {
    let active = true;
    aiChatAPI
      .status(scopeKey)
      .then((res) => {
        if (active) {
          applyStatusPayload(res?.data);
        }
      })
      .catch(() => {
        // Silent fallback
      });
    return () => {
      active = false;
    };
  }, [scopeKey, applyStatusPayload]);

  const loadHistory = useCallback(
    async (force = false) => {
      if (!force && isScopeLoaded) return;
      setIsHistoryLoading(true);
      try {
        const res = await aiChatAPI.history(scopeKey);
        const data = res?.data || {};
        // QUAN TRỌNG: Đọc data.items từ GET /api/v1/ai-chat/history
        const rawList = Array.isArray(data.items)
          ? data.items
          : Array.isArray(data.messages)
            ? data.messages
            : Array.isArray(data.history)
              ? data.history
              : Array.isArray(data)
                ? data
                : [];

        const normalized = rawList.map((m, idx) => ({
          id: m.id || m.message_id || `hist-${scopeKey}-${idx}`,
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.reply ?? m.content ?? m.message ?? '',
          reply: m.reply ?? m.content ?? m.message ?? '',
          is_blocked: Boolean(m.is_blocked),
          block_reason: m.block_reason || null,
          cards: Array.isArray(m.cards) ? m.cards : [],
          model_used: m.model_used || null,
          model_name: m.model_name || null,
          created_at: m.created_at || null,
        }));

        setMessagesByScope((prev) => ({
          ...prev,
          [scopeKey]: normalized,
        }));

        if (Array.isArray(data.suggested_questions) && data.suggested_questions.length > 0) {
          setCustomSuggestionsByScope((prev) => ({
            ...prev,
            [scopeKey]: data.suggested_questions,
          }));
        }

        if (data.ai_status) {
          applyStatusPayload(data.ai_status);
        } else {
          fetchAiStatus(selectedModel);
        }

        setLoadedScopes((prev) => ({ ...prev, [scopeKey]: true }));
      } catch {
        setLoadedScopes((prev) => ({ ...prev, [scopeKey]: true }));
        fetchAiStatus(selectedModel);
      } finally {
        setIsHistoryLoading(false);
      }
    },
    [scopeKey, isScopeLoaded, fetchAiStatus, applyStatusPayload, selectedModel]
  );

  // Auto-resize textarea cleanly
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 96);
    el.style.height = `${Math.max(40, nextHeight)}px`;
  }, [inputValue, isOpen]);

  // Close model dropdown on outside click
  useEffect(() => {
    if (!isModelMenuOpen) return undefined;
    const handlePointerDown = (e) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target)) {
        setIsModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isModelMenuOpen]);

  // Close model popover first on Escape, otherwise close chat window
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isModelMenuOpen) {
          e.preventDefault();
          setIsModelMenuOpen(false);
          modelTriggerRef.current?.focus();
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isModelMenuOpen]);

  // Move keyboard focus into listbox when opened
  useEffect(() => {
    if (!isModelMenuOpen) return undefined;
    const rafId = requestAnimationFrame(() => {
      modelOptionRefs.current[focusedModelIndex]?.focus();
    });
    return () => cancelAnimationFrame(rafId);
  }, [isModelMenuOpen, focusedModelIndex]);

  const handleToggleModelMenu = () => {
    if (!isModelMenuOpen) {
      const idx = Math.max(
        0,
        modelsList.findIndex((m) => m.id === activeModelId)
      );
      setFocusedModelIndex(idx);
    }
    setIsModelMenuOpen((prev) => !prev);
  };

  const handleToggleOpen = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    setIsModelMenuOpen(false);
    if (nextOpen) {
      loadHistory();
      setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
    }
  };

  const handleSelectModel = async (modelId) => {
    if (!modelId) return;
    setSelectedModel(modelId);
    setIsModelMenuOpen(false);
    modelTriggerRef.current?.focus();

    setIsSwitchingModel(true);
    try {
      const res = await aiChatAPI.status(scopeKey, modelId);
      if (res?.data) {
        setAiStatus(res.data);
      }
    } catch {
      // Keep local selection even if status refresh fails
    } finally {
      setIsSwitchingModel(false);
    }
  };

  const handleListboxKeyDown = (e) => {
    if (!modelsList.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (focusedModelIndex + 1) % modelsList.length;
      setFocusedModelIndex(next);
      modelOptionRefs.current[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (focusedModelIndex - 1 + modelsList.length) % modelsList.length;
      setFocusedModelIndex(prev);
      modelOptionRefs.current[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setFocusedModelIndex(0);
      modelOptionRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = modelsList.length - 1;
      setFocusedModelIndex(last);
      modelOptionRefs.current[last]?.focus();
    } else if (e.key === 'Tab') {
      setIsModelMenuOpen(false);
    }
  };

  const handleCopyMessage = async (msgId, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedMsgId(null);
      }, 1800);
    } catch {
      toast.error('Không thể sao chép vào bộ nhớ tạm.');
    }
  };

  const handleSendMessage = async (rawText) => {
    const text = (typeof rawText === 'string' ? rawText : inputValue).trim();
    if (!text || isLoading) return;

    msgSeqRef.current += 1;
    const currentSeq = msgSeqRef.current;

    const userMsg = {
      id: `user-${scopeKey}-${currentSeq}`,
      role: 'user',
      content: text,
      created_at: getCurrentIsoTimestamp(),
    };

    setMessagesByScope((prev) => ({
      ...prev,
      [scopeKey]: [...(prev[scopeKey] || []), userMsg],
    }));
    if (typeof rawText !== 'string') {
      setInputValue('');
    }
    setIsModelMenuOpen(false);
    setIsLoading(true);

    try {
      const res = await aiChatAPI.send({
        message: text,
        portal_scope: scopeKey,
        current_path: location.pathname,
        ...(activeModelId ? { model_version: activeModelId } : {}),
      });

      const data = res?.data || {};
      const payload = data.assistant_message || data;
      const replyText =
        payload.reply ??
        payload.content ??
        payload.message ??
        'Trợ lý AI đã xử lý yêu cầu của bạn.';

      msgSeqRef.current += 1;
      const aiSeq = msgSeqRef.current;

      const assistantMsg = {
        id: payload.id || payload.message_id || `ai-${scopeKey}-${aiSeq}`,
        role: 'assistant',
        content: replyText,
        reply: replyText,
        is_blocked: Boolean(payload.is_blocked ?? data.is_blocked),
        block_reason: payload.block_reason ?? data.block_reason ?? null,
        cards: Array.isArray(payload.cards)
          ? payload.cards
          : Array.isArray(data.cards)
            ? data.cards
            : [],
        model_used: payload.model_used ?? data.model_used ?? null,
        model_name: payload.model_name ?? data.model_name ?? null,
        created_at: payload.created_at || data.created_at || getCurrentIsoTimestamp(),
      };

      setMessagesByScope((prev) => ({
        ...prev,
        [scopeKey]: [...(prev[scopeKey] || []), assistantMsg],
      }));

      if (data.ai_status) {
        setAiStatus(data.ai_status);
      }

      if (Array.isArray(data.suggested_questions) && data.suggested_questions.length > 0) {
        setCustomSuggestionsByScope((prev) => ({
          ...prev,
          [scopeKey]: data.suggested_questions,
        }));
      }
    } catch (err) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail;
      const fallbackReply =
        typeof detail === 'string'
          ? detail
          : status === 403
            ? 'Yêu cầu bị từ chối do vượt quá phạm vi quyền hạn của phân hệ hiện tại.'
            : 'Không thể kết nối tới Trợ lý AI ngay lúc này. Vui lòng thử lại sau giây lát.';

      msgSeqRef.current += 1;
      const errSeq = msgSeqRef.current;

      setMessagesByScope((prev) => ({
        ...prev,
        [scopeKey]: [
          ...(prev[scopeKey] || []),
          {
            id: `err-${scopeKey}-${errSeq}`,
            role: 'assistant',
            content: fallbackReply,
            reply: fallbackReply,
            is_blocked: status === 403,
            block_reason: status === 403 ? 'privilege_violation' : null,
            cards: [],
            model_used: status === 403 ? 'agrixanh-guardrail' : null,
            model_name: status === 403 ? 'AgriXanh Guardrail' : 'Hệ thống AgriXanh',
            created_at: getCurrentIsoTimestamp(),
          },
        ],
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearHistory = async () => {
    if (isClearing || isLoading) return;
    setIsClearing(true);
    try {
      await aiChatAPI.clear(scopeKey);
      setMessagesByScope((prev) => ({
        ...prev,
        [scopeKey]: [],
      }));
      setCustomSuggestionsByScope((prev) => {
        const next = { ...prev };
        delete next[scopeKey];
        return next;
      });
      toast.success('Đã làm mới lịch sử trò chuyện AI');
    } catch {
      setMessagesByScope((prev) => ({
        ...prev,
        [scopeKey]: [],
      }));
      setCustomSuggestionsByScope((prev) => {
        const next = { ...prev };
        delete next[scopeKey];
        return next;
      });
      toast.success('Đã xóa hội thoại trên phiên hiện tại');
    } finally {
      setIsClearing(false);
    }
  };

  const handleKeyDownInput = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleCardNavigate = (link) => {
    if (!link) return;
    if (/^https?:\/\//i.test(link)) {
      window.open(link, '_blank', 'noopener,noreferrer');
    } else {
      navigate(link);
    }
  };

  const remainingPercent =
    typeof activeQuota?.remaining_percent === 'number'
      ? Math.max(0, Math.min(100, activeQuota.remaining_percent))
      : null;

  const quotaTooltip = activeQuota
    ? `${activeQuota.reset_label || 'Làm mới 00:00 (GMT+7)'} — Còn ${activeQuota.remaining}/${activeQuota.daily_limit} lượt hôm nay (${quotaVisual.label})`
    : 'Đang đồng bộ hạn mức AI…';

  const hasMessages = messages.length > 0;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end">
      {/* Chat Window — không dùng overflow-hidden trên khung ngoài để popover danh sách model không bị cắt */}
      {isOpen && (
        <section
          aria-label={config.title}
          className={`mb-3 flex flex-col bg-white border border-[#BBF7D0] rounded-3xl shadow-[0_20px_48px_-12px_rgba(20,83,45,0.24)] transition-[width,height] duration-200 ${
            isExpanded
              ? 'w-[calc(100vw-2rem)] sm:w-[560px] h-[calc(100vh-6.5rem)] sm:h-[700px]'
              : 'w-[calc(100vw-2rem)] sm:w-[420px] h-[580px] max-h-[calc(100vh-6.5rem)]'
          }`}
        >
          {/* Header */}
          <header className="rounded-t-[23px] bg-gradient-to-r from-[#14532D] via-[#15803D] to-[#166534] text-white px-4 py-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-2xl bg-white/15 border border-[#BBF7D0]/35 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <Bot className="w-4.5 h-4.5 text-[#DCFCE7]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2
                      className="text-[14px] sm:text-[15px] font-bold text-white truncate leading-tight"
                      style={{ fontFamily: 'var(--font-heading)' }}
                    >
                      {config.title}
                    </h2>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/20 border border-[#BBF7D0]/30 text-[10.5px] font-semibold text-[#DCFCE7] whitespace-nowrap max-w-full">
                      <ShieldCheck className="w-3 h-3 text-[#22C55E] shrink-0" aria-hidden="true" />
                      <span className="truncate">{config.scopeBadge}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Header Controls */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleClearHistory}
                  disabled={isClearing || isLoading}
                  title="Làm mới hội thoại"
                  aria-label="Làm mới hội thoại"
                  className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <RotateCcw
                    className={`w-3.5 h-3.5 ${isClearing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  title={isExpanded ? 'Thu gọn khung chat' : 'Mở rộng khung chat'}
                  aria-label={isExpanded ? 'Thu gọn khung chat' : 'Mở rộng khung chat'}
                  className="hidden sm:flex w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
                >
                  {isExpanded ? (
                    <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Đóng khung chat"
                  aria-label="Đóng khung chat"
                  className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          {/* Model & Quota Telemetry Bar */}
          <div
            ref={modelMenuRef}
            className="relative z-20 bg-[#F0FDF4] border-b border-[#BBF7D0] px-3.5 py-2 shrink-0"
          >
            <div className="flex items-center justify-between gap-2.5">
              {/* Left: Model Switcher Trigger */}
              <button
                ref={modelTriggerRef}
                type="button"
                onClick={handleToggleModelMenu}
                aria-haspopup="listbox"
                aria-expanded={isModelMenuOpen}
                aria-controls={modelListboxId}
                title={`Đổi mô hình AI (hiện tại: ${activeModelName})`}
                className="min-w-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#DCFCE7]/50 border border-[#BBF7D0] hover:border-[#15803D] text-[#14532D] transition-colors cursor-pointer shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#15803D]"
              >
                {isSwitchingModel ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#15803D] animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Cpu className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                )}
                <span className="text-[11.5px] font-bold truncate max-w-[138px] sm:max-w-[170px]">
                  {activeModelName}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#475569] shrink-0 transition-transform duration-200 ${
                    isModelMenuOpen ? 'rotate-180 text-[#15803D]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {/* Right: Live Quota Telemetry Indicator */}
              <div
                className="flex flex-col items-end min-w-[132px] sm:min-w-[152px] shrink-0"
                title={quotaTooltip}
              >
                <div className="flex items-center gap-1.5 text-[11px] leading-none">
                  {quotaVisual.isAlert ? (
                    <AlertTriangle
                      className={`w-3 h-3 shrink-0 ${quotaVisual.textClass}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Gauge
                      className={`w-3 h-3 shrink-0 ${quotaVisual.textClass}`}
                      aria-hidden="true"
                    />
                  )}
                  <span className={`font-bold tabular-nums whitespace-nowrap ${quotaVisual.textClass}`}>
                    {remainingPercent !== null
                      ? `Quota: ${remainingPercent.toFixed(1)}%`
                      : 'Quota: --'}
                  </span>
                </div>

                <div className="mt-1.5 w-full flex items-center gap-1.5">
                  <div
                    className={`flex-1 h-1.5 rounded-full overflow-hidden ${quotaVisual.trackClass}`}
                    role="progressbar"
                    aria-label="Phần trăm hạn mức AI còn lại trong ngày"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={remainingPercent ?? 0}
                  >
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ease-out ${quotaVisual.barClass}`}
                      style={{ width: `${remainingPercent ?? 0}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-semibold text-[#475569] tabular-nums whitespace-nowrap">
                    {activeQuota
                      ? `${activeQuota.used_today}/${activeQuota.daily_limit} lượt`
                      : 'Đang tải…'}
                  </span>
                </div>
              </div>
            </div>

            {/* Model Switcher Popover Dropdown */}
            {isModelMenuOpen && (
              <div
                id={modelListboxId}
                role="listbox"
                aria-label="Danh sách mô hình AI"
                onKeyDown={handleListboxKeyDown}
                className="absolute left-3 right-3 top-full mt-1.5 z-30 rounded-2xl bg-white border border-[#BBF7D0] shadow-[0_18px_38px_-10px_rgba(20,83,45,0.24)] p-2 max-h-[340px] overflow-y-auto"
              >
                <div className="flex items-center justify-between gap-2 px-2 py-1.5 border-b border-[#BBF7D0]/70 mb-1.5">
                  <span className="text-[11.5px] font-bold text-[#14532D]">
                    Chọn mô hình Gemini
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#475569] whitespace-nowrap">
                    <Clock className="w-3 h-3 text-[#15803D]" aria-hidden="true" />
                    <span>{activeQuota?.reset_label || 'Làm mới 00:00 (GMT+7)'}</span>
                  </span>
                </div>

                {aiStatus?.gemini_configured === false && (
                  <div className="mx-1 mb-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[10.5px] text-[#A16207] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Chưa cấu hình khóa Gemini API — đang dùng bộ phân tích nội bộ.</span>
                  </div>
                )}

                {modelsList.length === 0 ? (
                  <p className="px-2.5 py-3 text-xs text-[#475569] text-center">
                    Chưa nạp được danh sách mô hình. Vui lòng thử lại sau giây lát.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {modelsList.map((model, idx) => {
                      const isSelected = model.id === activeModelId;
                      const mVisual = getQuotaVisual(model.status);
                      const mRemainPct = Math.max(0, Math.min(100, Number(model.remaining_percent ?? 0)));
                      const tierText = TIER_LABELS[model.tier] || model.tier;

                      return (
                        <button
                          key={model.id}
                          ref={(el) => {
                            modelOptionRefs.current[idx] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectModel(model.id)}
                          className={`w-full text-left rounded-xl px-2.5 py-2 border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#15803D] ${
                            isSelected
                              ? 'bg-[#F0FDF4] border-[#15803D]'
                              : 'bg-white border-transparent hover:bg-[#F0FDF4]/70 hover:border-[#BBF7D0]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span className="text-[12px] font-bold text-[#14532D] leading-tight">
                                  {model.name}
                                </span>
                                {model.is_default && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9.5px] font-bold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0] whitespace-nowrap">
                                    Mặc định
                                  </span>
                                )}
                                {tierText && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold bg-[#F0FDF4] text-[#475569] border border-[#BBF7D0]/80 whitespace-nowrap">
                                    {tierText}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] font-mono text-[#475569] mt-0.5 truncate">
                                {model.id}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`text-[11px] font-bold tabular-nums whitespace-nowrap ${mVisual.textClass}`}
                              >
                                {mRemainPct.toFixed(1)}%
                              </span>
                              {isSelected ? (
                                <span className="w-4.5 h-4.5 rounded-full bg-[#15803D] text-white flex items-center justify-center">
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                </span>
                              ) : (
                                <span className="w-4.5 h-4.5 rounded-full border border-[#BBF7D0]" aria-hidden="true" />
                              )}
                            </div>
                          </div>

                          {model.description && (
                            <p className="mt-1 text-[10.5px] text-[#475569] leading-snug line-clamp-2">
                              {model.description}
                            </p>
                          )}

                          <div className="mt-1.5 flex items-center gap-2">
                            <div className={`flex-1 h-1.5 rounded-full overflow-hidden ${mVisual.trackClass}`}>
                              <div
                                className={`h-full rounded-full transition-[width] duration-300 ${mVisual.barClass}`}
                                style={{ width: `${mRemainPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-semibold text-[#475569] tabular-nums whitespace-nowrap">
                              {model.used_today}/{model.daily_limit} lượt
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Compact 1-line Permission Guardrail */}
          <div className="bg-white border-b border-[#BBF7D0]/70 px-3.5 py-1.5 flex items-center gap-1.5 text-[10.5px] text-[#475569] shrink-0">
            <Lock className="w-3 h-3 text-[#15803D] shrink-0" aria-hidden="true" />
            <span className="truncate font-medium" title={config.guardrailText}>
              {config.guardrailText}
            </span>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5 bg-[#F0FDF4]/45">
            {isHistoryLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2.5 text-xs text-[#475569]">
                <Loader2 className="w-5 h-5 animate-spin text-[#15803D]" aria-hidden="true" />
                <span className="font-medium">Đang đồng bộ lịch sử hội thoại…</span>
              </div>
            ) : !hasMessages ? (
              /* Welcome State — mời người dùng bắt đầu hội thoại */
              <div className="space-y-3 pt-1">
                <div className="p-4 rounded-2xl bg-white border border-[#BBF7D0] shadow-2xs">
                  <div className="flex items-center gap-2.5 mb-2">
                    <div
                      className="w-9 h-9 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <Sprout className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <h3
                        className="text-[15px] font-bold text-[#14532D] leading-snug"
                        style={{ fontFamily: 'var(--font-heading)' }}
                      >
                        {config.welcomeHeading}
                      </h3>
                      <p className="text-[11px] text-[#475569] font-medium">
                        Đang dùng {activeModelName}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {config.description}
                  </p>
                </div>

                {Array.isArray(suggestedQuestions) && suggestedQuestions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold text-[#15803D]">
                      <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Chọn nhanh câu hỏi để bắt đầu</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {suggestedQuestions.map((question, idx) => (
                        <button
                          key={`${scopeKey}-welcome-q-${idx}`}
                          type="button"
                          disabled={isLoading}
                          onClick={() => handleSendMessage(question)}
                          className="group w-full text-left flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white hover:bg-[#DCFCE7]/50 border border-[#BBF7D0] hover:border-[#15803D] text-xs font-semibold text-[#14532D] transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#15803D]"
                        >
                          <span className="leading-snug">{question}</span>
                          <ChevronRight
                            className="w-3.5 h-3.5 text-[#15803D] shrink-0 transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const timeLabel = formatMessageTime(msg.created_at);

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex flex-col items-end gap-1">
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#15803D] text-white px-3.5 py-2.5 text-[12.5px] sm:text-[13px] leading-relaxed shadow-xs whitespace-pre-line break-words">
                        {msg.content}
                      </div>
                      {timeLabel && (
                        <span className="text-[10px] font-medium text-[#475569] tabular-nums pr-1">
                          {timeLabel}
                        </span>
                      )}
                    </div>
                  );
                }

                const replyText = msg.reply || msg.content || '';
                const msgModelLabel = resolveModelLabel(msg.model_name, msg.model_used);
                const isCopied = copiedMsgId === msg.id;

                // Assistant blocked message (privilege violation or out of domain)
                if (msg.is_blocked) {
                  const isPrivilegeViolation = msg.block_reason === 'privilege_violation';
                  const blockLabel = isPrivilegeViolation
                    ? 'Từ chối truy cập: Vượt quyền phân hệ'
                    : msg.block_reason === 'out_of_domain'
                      ? 'Ngoài phạm vi hỗ trợ Nông sản & Hệ thống'
                      : 'Từ chối truy cập: Ngoài phạm vi cho phép';

                  const alertStyle = isPrivilegeViolation
                    ? 'border-red-200 bg-red-50 text-[#DC2626]'
                    : 'border-amber-300 bg-[#FEFCE8] text-[#A16207]';

                  return (
                    <div key={msg.id} className="flex flex-col items-start gap-1">
                      <div
                        role="alert"
                        className={`max-w-[92%] rounded-2xl rounded-bl-sm border p-3.5 shadow-2xs ${alertStyle}`}
                      >
                        <div className="flex items-center gap-2 font-bold text-xs mb-1.5">
                          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{blockLabel}</span>
                        </div>
                        <p className="text-xs leading-relaxed whitespace-pre-line">
                          {replyText}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 px-1 text-[10.5px] text-[#475569]">
                        {msgModelLabel && (
                          <span className="inline-flex items-center gap-1 font-medium">
                            <ShieldCheck className="w-3 h-3 text-[#475569]" aria-hidden="true" />
                            <span>{msgModelLabel}</span>
                          </span>
                        )}
                        {timeLabel && (
                          <span className="tabular-nums">{timeLabel}</span>
                        )}
                      </div>
                    </div>
                  );
                }

                // Normal valid assistant response
                return (
                  <div key={msg.id} className="flex flex-col items-start gap-1.5">
                    <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-white border border-[#BBF7D0] px-3.5 py-2.5 shadow-2xs">
                      <MarkdownContent text={replyText} idPrefix={msg.id} />
                    </div>

                    {/* Metadata line: actual model used + HH:mm + Quick Copy */}
                    <div className="flex items-center justify-between gap-3 w-full max-w-[92%] px-1 text-[10.5px] text-[#475569]">
                      <div className="flex items-center gap-2 min-w-0">
                        {msgModelLabel && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#15803D] truncate">
                            <Cpu className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{msgModelLabel}</span>
                          </span>
                        )}
                        {timeLabel && (
                          <span className="tabular-nums text-[#475569] shrink-0">
                            {timeLabel}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msg.id, replyText)}
                        aria-label={isCopied ? 'Đã sao chép nội dung' : 'Sao chép nội dung trả lời'}
                        title={isCopied ? 'Đã sao chép' : 'Sao chép nội dung'}
                        className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-[#DCFCE7] text-[#475569] hover:text-[#15803D] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#15803D]"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3 text-[#15803D]" aria-hidden="true" />
                            <span className="text-[#15803D] font-semibold">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Visual Data Cards */}
                    {Array.isArray(msg.cards) && msg.cards.length > 0 && (
                      <div className="w-full max-w-[92%] grid grid-cols-1 gap-2 mt-0.5">
                        {msg.cards.map((card, cIdx) => (
                          <ChatDataCard
                            key={card.id || `${msg.id}-card-${cIdx}`}
                            card={card}
                            onNavigate={handleCardNavigate}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Loading / Analyzing state */}
            {isLoading && (
              <div className="flex justify-start" role="status" aria-live="polite">
                <div className="max-w-[90%] rounded-2xl rounded-bl-sm bg-white border border-[#BBF7D0] px-3.5 py-2.5 text-xs text-[#14532D] flex items-center gap-2.5 shadow-2xs">
                  <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#15803D] animate-bounce [animation-delay:-0.24s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-bounce [animation-delay:-0.12s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#15803D] animate-bounce" />
                  </span>
                  <span className="font-medium text-[#15803D]">
                    {activeModelName} đang phân tích dữ liệu…
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompt Chips (hiển thị gọn khi đã có hội thoại) */}
          {hasMessages && Array.isArray(suggestedQuestions) && suggestedQuestions.length > 0 && (
            <div className="px-3.5 py-2 bg-[#F0FDF4]/85 border-t border-[#BBF7D0]/80 shrink-0">
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {suggestedQuestions.map((question, idx) => (
                  <button
                    key={`${scopeKey}-q-${idx}`}
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleSendMessage(question)}
                    className="shrink-0 max-w-[250px] truncate px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#DCFCE7] text-[#14532D] border border-[#BBF7D0] hover:border-[#15803D] text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#15803D]"
                    title={question}
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="rounded-b-[23px] p-3 bg-white border-t border-[#BBF7D0] flex items-end gap-2 shrink-0"
          >
            <label htmlFor={inputId} className="sr-only">
              Nhập câu hỏi cho {config.title}
            </label>
            <textarea
              id={inputId}
              ref={inputRef}
              rows={1}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDownInput}
              placeholder={config.placeholder}
              disabled={isLoading}
              className="flex-1 max-h-24 min-h-[40px] resize-none rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 px-3 py-2 text-xs sm:text-[13px] text-[#14532D] placeholder:text-[#475569]/75 focus:bg-white focus:border-[#15803D] focus:outline-none transition-colors disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              aria-label="Gửi tin nhắn"
              title="Gửi tin nhắn (Enter)"
              className="h-10 px-3.5 rounded-xl bg-[#15803D] hover:bg-[#14532D] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Gửi</span>
            </button>
          </form>
        </section>
      )}

      {/* Floating Trigger Button */}
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={isOpen}
        aria-label={isOpen ? `Đóng ${config.title}` : `Mở ${config.title}`}
        className="group inline-flex items-center gap-2.5 px-3.5 sm:px-4 py-2.5 sm:py-3 bg-[#15803D] hover:bg-[#14532D] text-white border border-[#BBF7D0]/45 shadow-[0_12px_28px_-6px_rgba(20,83,45,0.42)] hover:shadow-[0_16px_32px_-6px_rgba(20,83,45,0.5)] rounded-2xl transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
      >
        <span className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-white/15 border border-[#BBF7D0]/35 shrink-0">
          {isOpen ? (
            <X className="w-4 h-4 text-white" aria-hidden="true" />
          ) : (
            <Bot className="w-4 h-4 text-[#DCFCE7]" aria-hidden="true" />
          )}
          {!isOpen && (
            <span
              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#22C55E] ring-2 ring-[#15803D]"
              aria-hidden="true"
            />
          )}
        </span>

        <span className="text-left min-w-0">
          <span className="flex items-center gap-1.5 text-xs sm:text-[13px] font-bold leading-none whitespace-nowrap">
            <span>{config.shortLabel}</span>
            <Sparkles className="w-3.5 h-3.5 text-[#BBF7D0] shrink-0" aria-hidden="true" />
          </span>
          <span className="hidden sm:flex items-center gap-1 text-[10.5px] text-[#DCFCE7] font-medium mt-1 whitespace-nowrap">
            {aiStatus ? (
              <>
                <Cpu className="w-3 h-3 text-[#86EFAC] shrink-0" aria-hidden="true" />
                <span className="max-w-[130px] truncate">{activeModelName}</span>
              </>
            ) : (
              <span>{config.compactSubtitle}</span>
            )}
          </span>
        </span>
      </button>
    </div>
  );
}
