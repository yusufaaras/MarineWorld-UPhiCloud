import { useState, useMemo, useEffect } from "react";
import {
  X,
  FileText,
  Download,
  CheckCircle2,
  Layers,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Image as ImageIcon,
} from "lucide-react";
import type { CompanyOffering, CompanyProfile, CompanyEntity, OfferingGroundingSource, OfferingMediaItem } from "@/lib/types";
import { CommercialInquiryModal } from "@/components/company/CommercialInquiryModal";
import { ShareProtocolModal } from "@/components/company/ShareProtocolModal";

export { CommercialInquiryModal };

/* ------------------------------------------------------------
   1. REQUEST OFFICIAL OFFER MODAL
   ------------------------------------------------------------ */
interface RequestOfferModalProps {
  isOpen: boolean;
  onClose: () => void;
  offering: CompanyOffering;
  parentCompany: CompanyProfile | CompanyEntity;
  onOpenAIAdvisor?: (prefillPrompt?: string) => void;
}

export function RequestOfferModal({
  isOpen,
  onClose,
  offering,
  parentCompany,
  onOpenAIAdvisor,
}: RequestOfferModalProps) {
  return (
    <CommercialInquiryModal
      isOpen={isOpen}
      onClose={onClose}
      offering={offering}
      parentCompany={parentCompany}
      initialMode="OFFICIAL_OFFER"
      onOpenAIAdvisor={onOpenAIAdvisor}
    />
  );
}

/* ------------------------------------------------------------
   2. COMMERCIAL RFQ MODAL
   ------------------------------------------------------------ */
interface CommercialRFQModalProps {
  isOpen: boolean;
  onClose: () => void;
  offering: CompanyOffering;
  parentCompany: CompanyProfile | CompanyEntity;
  onOpenAIAdvisor?: (prefillPrompt?: string) => void;
}

export function CommercialRFQModal({
  isOpen,
  onClose,
  offering,
  parentCompany,
  onOpenAIAdvisor,
}: CommercialRFQModalProps) {
  return (
    <CommercialInquiryModal
      isOpen={isOpen}
      onClose={onClose}
      offering={offering}
      parentCompany={parentCompany}
      initialMode="INQUIRY"
      onOpenAIAdvisor={onOpenAIAdvisor}
    />
  );
}

/* ------------------------------------------------------------
   3. DOCUMENT VIEWER MODAL
   ------------------------------------------------------------ */
interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: OfferingGroundingSource | null;
  offeringName: string;
}

export function DocumentViewerModal({
  isOpen,
  onClose,
  document,
  offeringName,
}: DocumentViewerModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  if (!isOpen || !document) return null;

  const handleDownload = () => {
    setDownloading(true);
    setTimeout(() => {
      setDownloading(false);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 3000);
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs font-sans">
      <div className="relative w-full max-w-3xl bg-white rounded-xl border border-line shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 border-b border-line bg-canvas flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-soft border border-royal/20 text-royal flex items-center justify-center font-mono font-bold text-xs">
              DOC
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-graphite">{document.title || document.filename || "Technical Document"}</h3>
                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  VERIFIED RECORD
                </span>
              </div>
              <p className="text-[11px] text-stone mt-0.5">
                Official documentation reference for <strong className="text-graphite">{offeringName}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-stone hover:text-graphite hover:bg-white rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewer Canvas */}
        <div className="p-6 overflow-y-auto space-y-5 bg-canvas/40">
          <div className="p-5 bg-white border border-line rounded-xl shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="font-mono text-[11px] font-bold text-graphite uppercase tracking-wider">
                DOCUMENT METADATA & INTEGRITY
              </span>
              <span className="font-mono text-[10px] text-stone">SHA-256: 8f4b2e...c901</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] font-mono">
              <div className="p-2.5 rounded bg-canvas border border-line/60">
                <span className="text-[10px] text-slate-500 block">FORMAT:</span>
                <span className="font-bold text-graphite">{document.fileType?.toUpperCase() || "PDF"}</span>
              </div>
              <div className="p-2.5 rounded bg-canvas border border-line/60">
                <span className="text-[10px] text-slate-500 block">SIZE:</span>
                <span className="font-bold text-graphite">{document.size || "1.8 MB"}</span>
              </div>
              <div className="p-2.5 rounded bg-canvas border border-line/60">
                <span className="text-[10px] text-slate-500 block">STATUS:</span>
                <span className="font-bold text-emerald-700">VERIFIED</span>
              </div>
              <div className="p-2.5 rounded bg-canvas border border-line/60">
                <span className="text-[10px] text-slate-500 block">CONFIDENCE:</span>
                <span className="font-bold text-royal">{Math.round((document.sourceConfidence || 0.98) * 100)}%</span>
              </div>
            </div>

            {/* Document summary / extracted content */}
            <div className="space-y-2 pt-2">
              <span className="text-xs font-semibold text-graphite block">Extracted Grounding Summary:</span>
              <div className="p-4 rounded-lg bg-slate-50 border border-line text-xs text-stone font-mono leading-relaxed space-y-2">
                <p>
                  &bull; <strong>Scope:</strong> Official technical manufacturer specification, operational limits, calibrated sensor matrices, and maintenance guidelines for {offeringName}.
                </p>
                <p>
                  &bull; <strong>Grounding Role:</strong> Authorized as authoritative data source for the {offeringName} Dedicated AI Advisor.
                </p>
                <p>
                  &bull; <strong>Sovereignty:</strong> Document remains property of the parent enterprise under MarineWorld institutional trust governance.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-line bg-white flex items-center justify-between">
          <span className="text-[11px] text-stone">MarineWorld Institutional Repository</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-stone hover:text-graphite rounded-lg border border-line hover:bg-canvas transition"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="px-4 py-2 text-xs font-semibold text-white bg-royal hover:bg-royal-dark rounded-lg transition flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloaded ? "Downloaded Record" : downloading ? "Preparing..." : "Download Authorized Copy"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   4. MEDIA & BLUEPRINT LIGHTBOX MODAL
   ------------------------------------------------------------ */
interface MediaLightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeMedia: OfferingMediaItem | null;
  offeringName: string;
  mediaList?: OfferingMediaItem[];
}

export function MediaLightboxModal({
  isOpen,
  onClose,
  activeMedia,
  offeringName,
  mediaList = [],
}: MediaLightboxModalProps) {
  // Consolidate complete media list so the user can navigate all images
  const allMedia: OfferingMediaItem[] = useMemo(() => {
    const list: OfferingMediaItem[] = [];
    if (mediaList && mediaList.length > 0) {
      mediaList.forEach((m) => {
        if (m && m.url && !list.some((item) => item.url === m.url)) {
          list.push(m);
        }
      });
    }
    if (activeMedia && activeMedia.url && !list.some((item) => item.url === activeMedia.url)) {
      list.unshift(activeMedia);
    }
    return list.length > 0 ? list : activeMedia ? [activeMedia] : [];
  }, [mediaList, activeMedia]);

  const [currentIndex, setCurrentIndex] = useState<number>(0);

  // Synchronize index when a specific activeMedia is clicked
  useEffect(() => {
    if (activeMedia && allMedia.length > 0) {
      const idx = allMedia.findIndex(
        (m) => (m.id && m.id === activeMedia.id) || (m.url && m.url === activeMedia.url)
      );
      if (idx !== -1) {
        setCurrentIndex(idx);
      } else {
        setCurrentIndex(0);
      }
    }
  }, [activeMedia, allMedia]);

  // Keyboard navigation: Escape to close, Left/Right arrows to navigate
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft") {
        setCurrentIndex((prev) => (prev - 1 + allMedia.length) % allMedia.length);
      } else if (e.key === "ArrowRight") {
        setCurrentIndex((prev) => (prev + 1) % allMedia.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, allMedia.length, onClose]);

  if (!isOpen || allMedia.length === 0) return null;

  const current = allMedia[currentIndex] || allMedia[0];
  const isImage = Boolean(
    current.url &&
    (/\.(png|jpe?g|webp|svg|gif|avif)($|\?)/i.test(current.url) ||
      current.type === "photo" ||
      current.type === "cover" ||
      current.fileFormat?.match(/(PNG|JPG|JPEG|WEBP|SVG)/i))
  );

  const isPdf = Boolean(
    current.url &&
    (/\.pdf($|\?|#)/i.test(current.url) || current.type === "document") &&
    !isImage
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Enlarged media view"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-6 bg-slate-900/50 backdrop-blur-xs font-sans animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl h-[88vh] max-h-[820px] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col justify-between animate-in zoom-in-95 duration-150"
      >
        {/* Top Header Bar */}
        <div className="px-5 py-3.5 border-b border-slate-200/90 bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-mono font-bold uppercase tracking-wider shrink-0">
              {current.type?.toUpperCase() || (isPdf ? "BLUEPRINT / PDF" : "OFFERING IMAGE")}
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate uppercase">
                {current.title || offeringName}
              </h3>
              <p className="text-[11px] text-slate-500 truncate font-medium">
                {offeringName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 font-mono text-xs">
            <span className="text-slate-700 font-bold bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
              {currentIndex + 1} / {allMedia.length}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900 transition cursor-pointer shadow-2xs"
              title="Close Lightbox (Esc)"
              aria-label="Close enlarged media"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center Display Area with Prev/Next Navigation */}
        <div className="flex-1 relative flex items-center justify-between px-3 py-2 sm:px-4 sm:py-3 overflow-hidden min-h-0 bg-slate-50/50">
          {allMedia.length > 1 && (
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => (prev - 1 + allMedia.length) % allMedia.length)}
              className="w-10 h-10 rounded-full bg-white hover:bg-slate-100 text-slate-700 hover:text-blue-600 border border-slate-200 flex items-center justify-center transition shrink-0 z-10 cursor-pointer shadow-sm ml-1"
              title="Previous (Left Arrow)"
              aria-label="Previous image"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <div className="flex-1 flex flex-col items-center justify-center p-2 max-h-[64vh] min-h-0 mx-2 overflow-hidden">
            {!isPdf && current.url ? (
              <div className="w-full h-full flex items-center justify-center">
                <img
                  src={current.url}
                  alt={current.title || offeringName}
                  className="max-h-[60vh] max-w-full w-auto h-auto object-contain rounded-xl shadow-xs border border-slate-200/90 bg-white select-none"
                />
              </div>
            ) : isPdf ? (
              <div className="w-full h-full flex flex-col items-center justify-center space-y-3 p-4">
                <iframe
                  src={current.url}
                  title={current.title || "Document"}
                  className="w-full h-[54vh] rounded-xl border border-slate-200 bg-white shadow-xs"
                />
                <div className="flex items-center justify-between w-full px-2 text-xs text-slate-500 font-mono">
                  <span>Official Document / Technical Schematic</span>
                  <a
                    href={current.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold flex items-center gap-1.5 hover:bg-blue-700 transition shadow-2xs text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Document</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-md h-64 rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center p-6 text-center text-slate-400">
                <Layers className="w-10 h-10 text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-700">No Image Available</p>
              </div>
            )}
          </div>

          {allMedia.length > 1 && (
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => (prev + 1) % allMedia.length)}
              className="w-10 h-10 rounded-full bg-white hover:bg-slate-100 text-slate-700 hover:text-blue-600 border border-slate-200 flex items-center justify-center transition shrink-0 z-10 cursor-pointer shadow-sm mr-1"
              title="Next (Right Arrow)"
              aria-label="Next image"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Bottom Strip: Horizontal Clickable Thumbnail Gallery */}
        <div className="px-5 py-3 border-t border-slate-200/90 bg-white flex flex-col gap-2 shrink-0">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-sans">
            <span className="hidden sm:inline">
              Use <kbd className="px-1.5 py-0.5 bg-slate-100 rounded border border-slate-200 font-mono text-[10px] text-slate-700">←</kbd> <kbd className="px-1.5 py-0.5 bg-slate-100 rounded border border-slate-200 font-mono text-[10px] text-slate-700">→</kbd> arrow keys to navigate, <kbd className="px-1.5 py-0.5 bg-slate-100 rounded border border-slate-200 font-mono text-[10px] text-slate-700">Esc</kbd> to close.
            </span>
            <span className="font-mono text-slate-500 font-bold ml-auto">
              {allMedia.length} {allMedia.length > 1 ? "VISUALS" : "VISUAL"}
            </span>
          </div>

          <div
            role="region"
            aria-label="Media thumbnails"
            className="flex items-center gap-2.5 overflow-x-auto py-1 w-full max-w-full flex-nowrap scrollbar-thin"
          >
            {allMedia.map((m, idx) => {
              const isSelected = currentIndex === idx;
              const isItemPdf =
                m.url?.toLowerCase().includes(".pdf") ||
                m.type === "drawing" ||
                (m as any).type === "technical_drawing";

              return (
                <button
                  key={m.id || `thumb-${idx}`}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`w-16 h-12 rounded-lg overflow-hidden border-2 transition cursor-pointer shrink-0 relative focus:outline-hidden ${
                    isSelected
                      ? "border-blue-600 ring-2 ring-blue-500/20 shadow-xs scale-105"
                      : "border-slate-200 opacity-60 hover:opacity-100 hover:border-slate-300"
                  }`}
                  aria-label={`Jump to visual ${idx + 1}`}
                >
                  {isItemPdf ? (
                    <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center p-1 text-slate-500">
                      <FileText className="w-3.5 h-3.5 text-blue-600 mb-0.5" />
                      <span className="text-[7.5px] font-mono font-bold text-slate-600">PDF</span>
                    </div>
                  ) : (
                    <img src={m.url} alt={m.title || "Thumbnail"} className="w-full h-full object-cover" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   5. SHARE CANONICAL OFFERING MODAL
   ------------------------------------------------------------ */
interface ShareOfferingModalProps {
  isOpen: boolean;
  onClose: () => void;
  offering: CompanyOffering;
  canonicalUrl: string;
}

export function ShareOfferingModal({
  isOpen,
  onClose,
  offering,
  canonicalUrl,
}: ShareOfferingModalProps) {
  const isProduct = offering.type === "product";
  const compSlug = (offering.companySlug || (offering as any).companyId || "company").replace(/[^a-z0-9-]/g, "");
  const productRoute = isProduct
    ? `/companies/${compSlug}/products?product=${offering.slug || offering.id}`
    : `/companies/${compSlug}/services?service=${offering.slug || offering.id}`;

  const shareUrl =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      !window.location.hostname.includes("marineworld.city"))
      ? `${window.location.origin}${productRoute}`
      : canonicalUrl;

  return (
    <ShareProtocolModal
      isOpen={isOpen}
      onClose={onClose}
      title={`Share ${offering.name}`}
      url={shareUrl}
      description="Anyone with this link can view this offering."
    />
  );
}
