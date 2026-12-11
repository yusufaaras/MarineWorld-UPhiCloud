import React, { useState } from "react";
import {
  Package,
  Wrench,
  Cpu,
  Edit2,
  Trash2,
  Eye,
  FileText,
  Layers,
  CheckCircle2,
  AlertCircle,
  Archive,
  ArrowUpRight,
  ShieldCheck,
  Image as ImageIcon,
  Copy,
  Check,
  Globe,
  AlertTriangle,
  Box,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Lock,
} from "lucide-react";
import type { CompanyOffering } from "@/lib/types";
import { computeOfferingGroundingStatus } from "@/lib/services/offeringAIService";
import {
  getOfferingCanonicalUrl,
  getOfferingDirectShareUrl,
  resolveVesselDigitalIdInfo,
  isPassiveOffering,
  extractOfferingCandidateImages,
  formatMediaImageUrl,
} from "@/lib/services/offeringEntityService";
import { OfferingKnowledgeCoverageBadge } from "@/components/studio/knowledge/KnowledgeCoverageBadge";
import { getOfferingDocumentConflicts, type DocumentConflictResolution } from "@/lib/services/knowledgeConflictService";
import { DocumentConflictModal } from "@/components/studio/knowledge/DocumentConflictModal";

interface OfferingCardItemProps {
  offering: CompanyOffering;
  orderIndex?: number;
  totalCount?: number;
  onEdit: (offering: CompanyOffering) => void;
  onViewLive: (offering: CompanyOffering) => void;
  onStatusChange: (offeringId: string, newStatus: "ACTIVE" | "PASSIVE" | "DRAFT" | "ARCHIVED") => void;
  onToggleRegionalChannel?: (
    offeringId: string,
    channel: "charter" | "brokerage",
    brokerageVisibility?: "PUBLIC" | "BROKER_NETWORK"
  ) => void;
  onDelete: (offeringId: string) => void;
  onManageBlueprint?: (offering: CompanyOffering) => void;
  onMovePrev?: () => void;
  onMoveNext?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
  onDragStart?: (e: React.DragEvent, id: string) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent, id: string) => void;
  isDragging?: boolean;
  isPassiveByPlanLimit?: boolean;
  maxPlanLimit?: number;
  planName?: string;
  onUpgradePlan?: () => void;
}

export const OfferingCardItem: React.FC<OfferingCardItemProps> = ({
  offering,
  orderIndex,
  totalCount,
  onEdit,
  onViewLive,
  onStatusChange,
  onToggleRegionalChannel,
  onDelete,
  onManageBlueprint,
  onMovePrev,
  onMoveNext,
  isFirst,
  isLast,
  onDragStart,
  onDragOver,
  onDrop,
  isDragging,
  isPassiveByPlanLimit = false,
  maxPlanLimit = 0,
  planName = "Current Plan",
  onUpgradePlan,
}) => {
  const [copied, setCopied] = useState(false);
  const [activeConflict, setActiveConflict] = useState<DocumentConflictResolution | null>(null);
  const isProduct = offering.type === "product";
  const isService = offering.type === "service";
  const TypeIcon = isProduct ? Package : isService ? Wrench : Layers;
  
  const groundingStatus = offering.groundingStatus || computeOfferingGroundingStatus(offering);

  // Accurate, deduplicated Specifications count
  const specsCount = React.useMemo(() => {
    const rawSpecs = offering.specifications || (offering as any).specs;
    if (!rawSpecs) return 0;
    if (Array.isArray(rawSpecs)) {
      return rawSpecs.filter((s: any) => (s?.key || s?.name) && String(s?.value ?? "").trim().length > 0).length;
    }
    if (typeof rawSpecs === "object") {
      return Object.entries(rawSpecs).filter(([k, v]) => k.trim().length > 0 && String(v ?? "").trim().length > 0).length;
    }
    return 0;
  }, [offering.specifications, (offering as any).specs]);

  // Accurate, deduplicated Sources count (Grounding documents, attached PDF blueprints & datasheets)
  const sourcesCount = React.useMemo(() => {
    const sourcesSet = new Set<string>();
    if (Array.isArray(offering.groundingSources)) {
      offering.groundingSources.forEach((s) => {
        const id = s.id || s.filename || s.title || s.url;
        if (id) sourcesSet.add(id);
      });
    }
    if (Array.isArray((offering as any).sources)) {
      (offering as any).sources.forEach((s: any) => {
        const id = s.id || s.filename || s.title || s.url || String(s);
        if (id) sourcesSet.add(id);
      });
    }
    if (Array.isArray((offering as any).documents)) {
      (offering as any).documents.forEach((d: any) => {
        const id = d.id || d.filename || d.title || d.url || String(d);
        if (id) sourcesSet.add(id);
      });
    }
    // Technical drawings and PDF blueprints in mediaReferences
    if (Array.isArray(offering.mediaReferences)) {
      offering.mediaReferences.forEach((m: any) => {
        if (!m || typeof m !== "object") return;
        const mUrl = typeof m.url === "string" ? m.url.toLowerCase() : "";
        if (m.type === "drawing" || m.type === "technical_drawing" || mUrl.includes(".pdf")) {
          const id = m.id || m.filename || m.title || m.url;
          if (id) sourcesSet.add(String(id));
        }
      });
    }
    return sourcesSet.size;
  }, [offering.groundingSources, (offering as any).sources, (offering as any).documents, offering.mediaReferences]);

  // Accurate, deduplicated Media count (Photos, Videos, Image Gallery)
  const mediaCount = React.useMemo(() => {
    const mediaSet = new Set<string>();
    const allMediaItems = [
      ...(offering.mediaReferences || []),
      ...(offering.media || []),
      ...(Array.isArray((offering as any).gallery) ? (offering as any).gallery : []),
      ...(Array.isArray((offering as any).images) ? (offering as any).images : []),
    ];

    allMediaItems.forEach((m: any) => {
      if (!m) return;
      const rawUrl = typeof m === "string" ? m : typeof m.url === "string" ? m.url : "";
      const urlStr = rawUrl.toLowerCase();
      const isPdf = urlStr.includes(".pdf");
      const isDrawing = !isPdf && typeof m === "object" && (m.type === "drawing" || m.type === "technical_drawing");
      // Visual photo/video media items
      if (!isPdf && !isDrawing) {
        const key = typeof m === "string" ? m : m.url || m.id || m.title;
        const keyStr = key != null ? String(key).trim() : "";
        if (keyStr.length > 0) {
          mediaSet.add(keyStr);
        }
      }
    });

    // If no media array entries but single coverImage / primaryImage is defined (and not a PDF)
    const singleImg = (offering as any).coverImage || (offering as any).primaryImage || (offering as any).imageUrl;
    if (mediaSet.size === 0 && typeof singleImg === "string" && !singleImg.toLowerCase().includes(".pdf")) {
      return 1;
    }

    return mediaSet.size;
  }, [
    offering.mediaReferences,
    offering.media,
    (offering as any).gallery,
    (offering as any).images,
    (offering as any).coverImage,
    (offering as any).primaryImage,
    (offering as any).imageUrl,
  ]);

  const conflicts = getOfferingDocumentConflicts(offering.companyId, offering.id);
  const openConflicts = conflicts.filter((c) => c.status === "OPEN");

  const status = (offering.status as string)?.toUpperCase() || "ACTIVE";
  const isArchived = status === "ARCHIVED";
  const isDraft = status === "DRAFT";
  const isPassiveLinkOnly = isPassiveOffering(offering);
  const isActive = !isPassiveLinkOnly && (status === "ACTIVE" || status === "AVAILABLE" || status === "PUBLISHED");

  const canonicalUrl = isPassiveLinkOnly
    ? getOfferingDirectShareUrl(offering)
    : getOfferingCanonicalUrl(offering);

  const handleCopyLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(canonicalUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getGroundingBadge = () => {
    switch (groundingStatus) {
      case "AI READY":
        return {
          label: "AI READY",
          color: "bg-emerald-50 text-emerald-800 border-emerald-200",
          icon: Cpu,
        };
      case "GROUNDED":
        return {
          label: "GROUNDED",
          color: "bg-blue-50 text-blue-800 border-blue-200",
          icon: ShieldCheck,
        };
      case "GROUNDING REQUIRED":
        return {
          label: "GROUNDING REQUIRED",
          color: "bg-amber-50 text-amber-800 border-amber-200",
          icon: AlertCircle,
        };
      default:
        return {
          label: "NOT GROUNDED",
          color: "bg-slate-100 text-slate-700 border-slate-200",
          icon: FileText,
        };
    }
  };

  const badge = getGroundingBadge();
  const BadgeIcon = badge.icon;

  const { images: candidateImages } = React.useMemo(() => {
    return extractOfferingCandidateImages(offering, null);
  }, [offering]);

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  React.useEffect(() => {
    setCandidateIndex(0);
    setImgFailed(false);
  }, [offering.id, offering.name, candidateImages[0], candidateImages.length]);

  const activeImage = candidateIndex < candidateImages.length ? candidateImages[candidateIndex] : null;

  const handleImageError = () => {
    if (candidateIndex + 1 < candidateImages.length) {
      setCandidateIndex((prev) => prev + 1);
    } else {
      setImgFailed(true);
    }
  };

  return (
    <article
      id={`studio-offering-card-${offering.id}`}
      draggable={Boolean(onDragStart) && !isPassiveByPlanLimit}
      onDragStart={(e) => {
        if (isPassiveByPlanLimit) {
          e.preventDefault();
          return;
        }
        onDragStart?.(e, offering.id);
      }}
      onDragOver={(e) => {
        if (isPassiveByPlanLimit) return;
        onDragOver?.(e);
      }}
      onDrop={(e) => {
        if (isPassiveByPlanLimit) return;
        onDrop?.(e, offering.id);
      }}
      className={`group rounded-2xl border transition-all duration-200 flex flex-col justify-between overflow-hidden bg-white shadow-xs hover:shadow-md ${
        isDragging ? "opacity-40 scale-[0.98] border-dashed border-royal" : ""
      } ${
        isPassiveByPlanLimit
          ? "border-dashed border-amber-400 opacity-80 bg-slate-50/80"
          : isArchived
          ? "border-dashed border-slate-300 opacity-75 bg-slate-50/50"
          : "border-line hover:border-slate-300"
      }`}
    >
      {/* 00. Reorder & Placement Control Strip */}
      {typeof orderIndex === "number" && (
        <div className="bg-slate-900 border-b border-slate-800 px-3.5 py-1.5 flex items-center justify-between gap-2 text-xs select-none">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded bg-royal text-white font-mono font-bold text-[10.5px] shadow-2xs">
              #{orderIndex}
            </span>
            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider font-sans">
              {isPassiveByPlanLimit
                ? "PASSIVE · INSUFFICIENT PLAN PRODUCT LIMIT"
                : isPassiveLinkOnly
                ? "INVENTORY URL PRODUCT"
                : "Showcase Order"}
            </span>
          </div>

          {!isPassiveByPlanLimit ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                id={`btn-move-prev-${offering.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onMovePrev?.();
                }}
                disabled={isFirst}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold transition shadow-2xs ${
                  isFirst
                    ? "bg-slate-800/60 text-slate-500 cursor-not-allowed border border-slate-700/40"
                    : "bg-slate-800 hover:bg-royal text-white border border-slate-700 cursor-pointer active:scale-95"
                }`}
                title={isFirst ? "Already first in order" : "Move Left / Earlier in Showcase"}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Move Left</span>
              </button>

              <button
                type="button"
                id={`btn-move-next-${offering.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveNext?.();
                }}
                disabled={isLast}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold transition shadow-2xs ${
                  isLast
                    ? "bg-slate-800/60 text-slate-500 cursor-not-allowed border border-slate-700/40"
                    : "bg-slate-800 hover:bg-royal text-white border border-slate-700 cursor-pointer active:scale-95"
                }`}
                title={isLast ? "Already last in order" : "Move Right / Later in Showcase"}
              >
                <span className="hidden sm:inline">Move Right</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <div
                className="p-1 rounded text-slate-400 hover:text-white cursor-grab active:cursor-grabbing ml-0.5"
                title="Drag to reorder"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </div>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono font-bold text-[10px] uppercase">
              <Lock className="w-3 h-3" />
              <span>PASSIVE · LOCKED</span>
            </span>
          )}
        </div>
      )}

      {/* Visual Product / Service Media Banner from Firebase */}
      <div
        className={`relative h-44 w-full bg-slate-950 overflow-hidden group/img shrink-0 border-b border-line/60 ${
          isPassiveByPlanLimit ? "cursor-not-allowed grayscale" : "cursor-pointer"
        }`}
        onClick={() => {
          if (!isPassiveByPlanLimit) onEdit(offering);
        }}
      >
        {activeImage && !imgFailed ? (
          <img
            src={formatMediaImageUrl(activeImage)}
            alt={offering.name}
            className="w-full h-full object-cover object-center group-hover/img:scale-105 transition-transform duration-300"
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={handleImageError}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-slate-500 space-y-2">
            <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400">
              <TypeIcon className="w-5 h-5 text-royal" />
            </div>
            <span className="text-[10px] font-mono tracking-wider uppercase text-slate-400">
              No Visual Media Uploaded
            </span>
          </div>
        )}

        {/* Gradient Overlay for legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40 pointer-events-none" />

        {/* Floating Top Pills */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none z-10">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/85 backdrop-blur-md text-white font-mono text-[10px] font-bold uppercase tracking-wider border border-white/15 shadow-sm">
            <TypeIcon className="w-3 h-3 text-cyan-400" />
            <span>{isProduct ? "PRODUCT" : isService ? "SERVICE" : "CAPABILITY"}</span>
          </span>

          <div className="flex items-center gap-1.5">
            {mediaCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/85 backdrop-blur-md text-cyan-300 font-mono text-[10px] font-bold border border-cyan-500/30 shadow-sm">
                <ImageIcon className="w-3 h-3 text-cyan-400" />
                <span>{mediaCount} {mediaCount === 1 ? "IMAGE" : "IMAGES"}</span>
              </span>
            )}
            {isPassiveByPlanLimit ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-950/90 backdrop-blur-md border border-amber-500/40 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 shadow-sm">
                <Lock className="w-3 h-3 text-amber-400" />
                PASSIVE
              </span>
            ) : (
              <>
                {isActive && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-950/90 backdrop-blur-md border border-emerald-500/40 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300 shadow-sm">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    ACTIVE
                  </span>
                )}
                {isDraft && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-950/90 backdrop-blur-md border border-amber-500/40 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 shadow-sm">
                    <AlertCircle className="w-3 h-3 text-amber-400" />
                    DRAFT
                  </span>
                )}
                {isArchived && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/90 backdrop-blur-md border border-slate-600 px-2.5 py-0.5 text-[10px] font-mono font-bold text-slate-300 shadow-sm">
                    <Archive className="w-3 h-3" />
                    ARCHIVED
                  </span>
                )}
              </>
            )}
            <button
              type="button"
              id={`btn-card-banner-delete-${offering.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(offering.id);
              }}
              className="p-1 rounded-md bg-slate-950/90 hover:bg-rose-600 border border-white/20 hover:border-rose-500 text-rose-300 hover:text-white transition shadow-sm cursor-pointer pointer-events-auto"
              title="Delete this offering"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Bottom Banner Details */}
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white text-xs font-mono pointer-events-none z-10">
          <span className="text-[10px] text-slate-300 font-bold truncate">
            {offering.code || offering.sku || `REF-${String(offering.id || "000000").slice(-6).toUpperCase()}`}
          </span>
          {offering.price && (
            <span className="px-2 py-0.5 rounded bg-emerald-500/30 text-emerald-300 font-bold border border-emerald-400/40 text-[10px]">
              {offering.price} {offering.currency || "USD"}
            </span>
          )}
        </div>
      </div>

      <div className="p-5 space-y-4">

        {/* Title & Category */}
        <div className="space-y-2">
          <h3
            onClick={() => {
              if (!isPassiveByPlanLimit) onEdit(offering);
            }}
            className={`text-base font-extrabold text-graphite tracking-tight leading-snug transition-colors ${
              isPassiveByPlanLimit ? "cursor-not-allowed text-slate-500" : "group-hover:text-royal cursor-pointer"
            }`}
          >
            {offering.name}
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-royal/10 text-royal px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider">
              {offering.category}
            </span>

            {/* AI Grounding Status badge */}
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-mono font-bold border uppercase tracking-wider ${badge.color}`}
            >
              <BadgeIcon className="w-3 h-3" />
              <span>{badge.label}</span>
            </span>

            {isPassiveLinkOnly && (
              <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-mono font-bold border bg-indigo-50 text-indigo-700 border-indigo-200 uppercase tracking-wider">
                <Eye className="w-3 h-3" />
                <span>INVENTORY URL</span>
              </span>
            )}

            {(() => {
              const vInfo = resolveVesselDigitalIdInfo(offering);
              return (
                <span
                  translate="no"
                  className="notranslate inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-mono font-bold border bg-emerald-50 text-emerald-800 border-emerald-200 tracking-normal"
                  title={`Digital ID: ${vInfo.digitalId} (${vInfo.routePath})`}
                >
                  <span>Digital ID: {vInfo.digitalId}</span>
                </span>
              );
            })()}
          </div>

          {/* Canonical / Direct Share URL chip */}
          <div
            className={`flex items-center justify-between gap-2 p-2 rounded-lg border font-mono text-[10px] ${
              isPassiveLinkOnly
                ? "bg-indigo-50/70 border-indigo-200 text-indigo-900"
                : "bg-canvas border-line/60 text-slate-500"
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              <Globe className={`w-3 h-3 shrink-0 ${isPassiveLinkOnly ? "text-indigo-600" : "text-royal"}`} />
              <span className="truncate text-graphite font-medium">{canonicalUrl}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded font-bold text-[10px] transition cursor-pointer shrink-0 ${
                copied
                  ? "bg-emerald-600 text-white"
                  : isPassiveLinkOnly
                  ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                  : "hover:bg-white text-stone hover:text-royal"
              }`}
              title={isPassiveLinkOnly ? "Copy Direct Share Link (Only accessible via this URL)" : "Copy Canonical Entity URL"}
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>COPIED</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  {isPassiveLinkOnly && <span>COPY URL</span>}
                </>
              )}
            </button>
          </div>

          {/* Direct Active / Passive (Link-Only) Checkbox Toggle */}
          {!isPassiveByPlanLimit && !isArchived && (
            <label
              onClick={(e) => e.stopPropagation()}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer select-none transition ${
                isPassiveLinkOnly
                  ? "bg-indigo-50/70 border-indigo-200 text-indigo-900"
                  : "bg-slate-50/80 border-line text-graphite hover:border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isPassiveLinkOnly}
                  onChange={() => onStatusChange(offering.id, isPassiveLinkOnly ? "ACTIVE" : "PASSIVE")}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                <span className="font-bold text-[11px]">
                  {isPassiveLinkOnly ? "Inventory URL" : "Set as Inventory URL"}
                </span>
              </div>
              <span
                className={`text-[9.5px] font-mono font-bold uppercase px-1.5 py-0.5 rounded ${
                  isPassiveLinkOnly
                    ? "bg-indigo-600 text-white"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {isPassiveLinkOnly ? "INVENTORY URL" : "ACTIVE"}
              </span>
            </label>
          )}

          {isPassiveLinkOnly && (
            <div className="text-[11px] text-indigo-700 bg-indigo-50/50 border border-indigo-100 rounded-lg px-2.5 py-1.5 leading-snug">
              Hidden on your public company page. Visitors can view this product <strong>only via the copied share link</strong>.
            </div>
          )}

          {/* 1-Click 3-Tier Regional Ecosystem Syndication (Single Record -> Digital ID / GO·CHARTER / CO·BROKERAGE) */}
          {!isPassiveByPlanLimit && !isArchived && onToggleRegionalChannel && (() => {
            const portLabel = String(offering.registeredPort || "").split(",")[0].trim().toUpperCase();
            const charterOn = Boolean(offering.charterEnabled);
            const brokerageOn = Boolean(offering.brokerageEnabled);
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[9.5px] font-mono font-bold uppercase tracking-wider text-slate-500">
                  <span>{portLabel ? `1-CLICK ECOSYSTEM SYNC · ${portLabel}` : "1-CLICK ECOSYSTEM SYNC"}</span>
                  <span className="text-emerald-700">DIGITAL ID SEALED</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleRegionalChannel(offering.id, "charter")}
                    title="Sync this same OKF record to GO·CHARTER & CHARTER.CITY with zero data re-entry"
                    className={`px-2 py-1.5 rounded-md border text-[10px] font-bold transition flex items-center justify-between gap-1 cursor-pointer ${
                      charterOn
                        ? "bg-sky-600 text-white border-sky-700 shadow-2xs"
                        : "bg-white text-slate-700 border-slate-200 hover:border-sky-300 hover:text-sky-700"
                    }`}
                  >
                    <span className="truncate">GO·CHARTER</span>
                    <span className="font-mono text-[9px] opacity-90">{charterOn ? "ON" : "OFF"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleRegionalChannel(offering.id, "brokerage")}
                    title="Sync this same OKF record to CO·BROKERAGE & YACHTSALES.CITY with zero data re-entry"
                    className={`px-2 py-1.5 rounded-md border text-[10px] font-bold transition flex items-center justify-between gap-1 cursor-pointer ${
                      brokerageOn
                        ? "bg-[#0f356c] text-white border-[#0b2852] shadow-2xs"
                        : "bg-white text-slate-700 border-slate-200 hover:border-[#0f356c]/40 hover:text-[#0f356c]"
                    }`}
                  >
                    <span className="truncate">CO·BROKERAGE</span>
                    <span className="font-mono text-[9px] opacity-90">{brokerageOn ? "ON" : "OFF"}</span>
                  </button>
                </div>
              </div>
            );
          })()}

          <p className="text-xs text-stone line-clamp-2 leading-relaxed">
            {offering.shortDescription || "No short description provided."}
          </p>

          {/* Compact Deterministic Knowledge Coverage & AI Readiness */}
          <div className="pt-1 border-t border-line/60">
            <OfferingKnowledgeCoverageBadge offering={offering} />
          </div>

          {isPassiveByPlanLimit && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] leading-relaxed space-y-1">
              <div className="flex items-center gap-1.5 font-extrabold text-amber-900 uppercase tracking-wide">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Passive — Plan Product/Service Limit Insufficient</span>
              </div>
              <p className="text-amber-800">
                Your <strong>{planName}</strong> plan includes up to <strong>{maxPlanLimit}</strong> active products/services. Upgrade your plan to activate this {isService ? "service" : "product"} on your live profile.
              </p>
            </div>
          )}

          {/* Open Conflict Alert if present */}
          {openConflicts.length > 0 && (
            <div className="flex items-center justify-between p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
              <div className="flex items-center gap-1.5 font-bold font-mono">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{openConflicts.length} SOURCE CONFLICT</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveConflict(openConflicts[0])}
                className="px-2 py-0.5 rounded bg-white border border-amber-300 font-bold text-[10px] text-amber-900 hover:bg-amber-100 transition"
              >
                Resolve
              </button>
            </div>
          )}
        </div>

        {/* Verification & Metrics Ribbon */}
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-slate-50/70 p-2.5 font-mono text-[10.5px]">
          <div className="flex flex-col items-center justify-center p-1 rounded-lg bg-white border border-line/60">
            <div className="flex items-center gap-1 text-graphite font-bold">
              <FileText className="w-3 h-3 text-royal" />
              <span>{sourcesCount}</span>
            </div>
            <span className="text-[9px] text-stone uppercase tracking-wider mt-0.5">Sources</span>
          </div>

          <div className="flex flex-col items-center justify-center p-1 rounded-lg bg-white border border-line/60">
            <div className="flex items-center gap-1 text-graphite font-bold">
              <Layers className="w-3 h-3 text-emerald-600" />
              <span>{specsCount}</span>
            </div>
            <span className="text-[9px] text-stone uppercase tracking-wider mt-0.5">Specs</span>
          </div>

          <div className="flex flex-col items-center justify-center p-1 rounded-lg bg-white border border-line/60">
            <div className="flex items-center gap-1 text-graphite font-bold">
              <ImageIcon className="w-3 h-3 text-amber-600" />
              <span>{mediaCount}</span>
            </div>
            <span className="text-[9px] text-stone uppercase tracking-wider mt-0.5">Media</span>
          </div>
        </div>
      </div>

      {/* Footer Controls */}
      <div className="border-t border-line bg-slate-50/80 p-3 flex items-center justify-between gap-2">
        {isPassiveByPlanLimit ? (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Passive (Insufficient Plan Limit)</span>
            </div>
            {onUpgradePlan && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpgradePlan();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10.5px] uppercase tracking-wider transition cursor-pointer shadow-2xs"
              >
                <ArrowUpRight className="w-3 h-3" />
                <span>Upgrade Plan</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              id={`btn-edit-offering-${offering.id}`}
              onClick={() => onEdit(offering)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-bold text-graphite hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-all shadow-2xs cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>EDIT</span>
            </button>

            <button
              type="button"
              id={`btn-view-live-offering-${offering.id}`}
              onClick={() => onViewLive(offering)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-royal/30 bg-royal/10 px-3 py-1.5 text-xs font-bold text-royal hover:bg-royal hover:text-white transition-all shadow-2xs cursor-pointer"
              title="Preview Live Public Offering with AI Advisor"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>VIEW LIVE</span>
            </button>

            {onManageBlueprint && (
              <button
                type="button"
                id={`btn-blueprint-offering-${offering.id}`}
                onClick={() => onManageBlueprint(offering)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all shadow-2xs cursor-pointer"
                title="Add or Manage Technical 3D Blueprint & Schematics"
              >
                <Box className="w-3.5 h-3.5" />
                <span>BLUEPRINT</span>
                {offering.technicalBlueprint?.drawings && offering.technicalBlueprint.drawings.length > 0 && (
                  <span className="w-4 h-4 rounded-full bg-blue-600 group-hover:bg-white text-white text-[9px] font-mono font-bold flex items-center justify-center">
                    {offering.technicalBlueprint.drawings.length}
                  </span>
                )}
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-1">
          {/* Quick status dropdown / toggle (hidden when passive due to plan limit) */}
          {!isPassiveByPlanLimit && (
            isActive ? (
              <>
                <button
                  type="button"
                  onClick={() => onStatusChange(offering.id, "PASSIVE")}
                  className="p-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white transition shadow-2xs cursor-pointer"
                  title="Move to Inventory URL (hidden on company page, frees 1 active slot)"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStatusChange(offering.id, "ARCHIVED")}
                  className="p-1.5 rounded-lg border border-line bg-white text-stone hover:text-amber-700 hover:bg-amber-50 hover:border-amber-200 transition shadow-2xs cursor-pointer"
                  title="Archive Offering (Frees up 1 active slot)"
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onStatusChange(offering.id, "ACTIVE")}
                className="p-1.5 rounded-lg border border-line bg-white text-stone hover:text-emerald-700 hover:bg-emerald-50 hover:border-emerald-200 transition shadow-2xs cursor-pointer"
                title="Publish to Active Company Page"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
              </button>
            )
          )}

          <button
            type="button"
            id={`btn-delete-offering-${offering.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(offering.id);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white hover:border-rose-600 transition shadow-2xs font-bold text-xs cursor-pointer"
            title="Permanently Delete Offering"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>DELETE</span>
          </button>
        </div>
      </div>

      {activeConflict && (
        <DocumentConflictModal
          conflict={activeConflict}
          isOpen={Boolean(activeConflict)}
          onClose={() => setActiveConflict(null)}
          onResolved={() => {
            setActiveConflict(null);
          }}
        />
      )}
    </article>
  );
};
