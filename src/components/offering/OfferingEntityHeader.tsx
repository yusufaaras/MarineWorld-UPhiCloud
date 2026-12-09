import React, { useState } from "react";
import {
  Package,
  Wrench,
  Layers,
  ShieldCheck,
  Globe,
  Copy,
  Check,
  Building,
  Handshake,
  ExternalLink,
  Share2,
  Bookmark,
  CheckCircle2,
} from "lucide-react";
import type { CompanyOffering, CompanyProfile, CompanyEntity } from "@/lib/types";
import { SaveEntityButton } from "@/components/foundation/SaveEntityButton";
import { resolveVesselDigitalIdInfo, isPassiveOffering } from "@/lib/services/offeringEntityService";
import { AddToCollectionButton } from "@/components/foundation/AddToCollectionButton";

interface OfferingEntityHeaderProps {
  offering: CompanyOffering;
  parentCompany: CompanyProfile | CompanyEntity;
  canonicalUrl: string;
  onOpenShare: () => void;
  onRequestOffer: () => void;
  onOpenRFQ: () => void;
}

export function OfferingEntityHeader({
  offering,
  parentCompany,
  canonicalUrl,
  onOpenShare,
  onRequestOffer,
  onOpenRFQ,
}: OfferingEntityHeaderProps) {
  const [copied, setCopied] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const isProduct = offering.type?.toLowerCase() === "product" || !offering.type;
  const isService = offering.type?.toLowerCase() === "service";
  const TypeIcon = isProduct ? Package : isService ? Wrench : Layers;
  const isPassive = isPassiveOffering(offering);
  const vesselInfo = resolveVesselDigitalIdInfo(offering, parentCompany);

  const companyDisplayName =
    parentCompany.displayName || (parentCompany as any).name || parentCompany.legalName || "MarineWorld Enterprise";
  const companySlug = (parentCompany as any).slug || parentCompany.id;

  const productRoute = isPassive
    ? vesselInfo.routePath
    : isProduct
      ? `/products/${offering.slug || offering.id}`
      : `/services/${offering.slug || offering.id}`;

  const currentHost =
    typeof window !== "undefined" && window.location.host
      ? window.location.host
      : "marineworld.city";

  const currentOrigin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://marineworld.city";

  const publicShareableUrl = `${currentOrigin}${productRoute}`;
  const digitalIdShareUrl = `${currentOrigin}${vesselInfo.routePath}`;
  const displayCanonicalUrl = `${currentHost}${productRoute}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(publicShareableUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyDigitalId = () => {
    navigator.clipboard.writeText(digitalIdShareUrl);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const groundingStatus = offering.groundingStatus || "AI READY";

  const formattedIndustryDomain = (offering.industryDomain || "MARITIME SYSTEMS")
    .replace(/[-_]+/g, " ")
    .toUpperCase();

  const formattedSectorCity = (offering.sectorCity || "SHIPYARD.CITY").toUpperCase();

  const lastMarineCity = (() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = sessionStorage.getItem("mw_last_marine_city_context");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed?.name && parsed?.url ? (parsed as { name: string; url: string }) : null;
    } catch {
      return null;
    }
  })();

  return (
    <header className="bg-white border-b border-line font-sans">
      {/* Top Protocol & Sovereignty Banner - Aligned to exact max-w-7xl container grid */}
      <div className="border-b border-line/60 bg-canvas py-1.5 sm:py-2">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-[10px] sm:text-[11px] font-sans text-stone whitespace-nowrap">
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {lastMarineCity && (
              <>
                <a
                  href={lastMarineCity.url}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold border border-sky-200/80 text-[9.5px] sm:text-[10px] transition"
                  title={`Return to ${lastMarineCity.name}`}
                >
                  <span>← {lastMarineCity.name}</span>
                </a>
                <span className="text-slate-300">/</span>
              </>
            )}
            <span className="inline-flex items-center px-1.5 sm:px-2 py-0.5 rounded bg-royal/10 text-royal font-bold border border-royal/20 uppercase tracking-wider text-[9px] sm:text-[10px]">
              U-Commerce | EaaS
            </span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-graphite uppercase tracking-wider text-[9.5px] sm:text-[10.5px]">
              {formattedSectorCity}
            </span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <span className="font-semibold text-stone uppercase tracking-wider text-[9.5px] sm:text-[10.5px] hidden sm:inline">
              {formattedIndustryDomain}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900 text-white font-mono font-bold uppercase tracking-wider text-[9.5px] sm:text-[10px]">
              {vesselInfo.displayBadge}
            </span>
            <button
              type="button"
              onClick={handleCopyDigitalId}
              title={`Click to copy Digital ID URL: ${digitalIdShareUrl}`}
              className="inline-flex items-center gap-1.5 font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100/80 px-2.5 py-0.5 rounded border border-emerald-200/80 text-[10.5px] sm:text-[11px] transition cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Digital ID:</span>
              <span className="font-mono font-bold text-emerald-800 tracking-normal">
                {copiedId ? "Copied!" : vesselInfo.digitalId}
              </span>
              {copiedId ? (
                <Check className="w-3 h-3 text-emerald-600 shrink-0" />
              ) : (
                <Copy className="w-3 h-3 text-emerald-600/80 shrink-0" />
              )}
            </button>
            {(() => {
              const explicitSku =
                (offering.sku || "").trim() ||
                (offering.code && !/^MW-[A-Z0-9]{1,3}-01$/i.test(offering.code.trim()) ? offering.code.trim() : "");
              if (!explicitSku) return null;
              return (
                <span className="font-mono text-stone font-semibold uppercase tracking-wider text-[9.5px] sm:text-[10.5px] pl-1 border-l border-slate-200">
                  SKU: {explicitSku}
                </span>
              );
            })()}
          </div>
          </div>
        </div>
      </div>

      {/* Main Entity Title & Actions Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white px-5 sm:px-6 py-4 sm:py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 sm:gap-6 shadow-2xs">
          {/* Left: Clean 3-Row Identity & Hierarchy */}
          <div className="space-y-1.5 flex-1 min-w-0">
            {/* Row 1: Title + inline VERIFIED badge */}
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-[26px] lg:text-[28px] font-extrabold text-slate-900 tracking-tight leading-snug break-words">
                {offering.name}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-sans font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/80 shrink-0">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>VERIFIED</span>
              </span>
            </div>

            {/* Row 2: Authorized & Managed by */}
            <div className="flex items-center gap-1.5 flex-wrap text-[13px] text-slate-500 font-sans">
              <span className="font-medium">Authorized &amp; Managed by</span>
              <a
                href={`/companies/${companySlug}`}
                className="font-bold text-slate-900 hover:text-royal transition inline-flex items-center gap-1.5 group"
              >
                <Building className="w-3.5 h-3.5 text-slate-600 group-hover:text-royal shrink-0 transition" />
                <span>{companyDisplayName}</span>
              </a>
            </div>

            {/* Row 3: Dedicated Digital ID / Canonical URL line */}
            <div className="flex items-center gap-2 text-[13px] font-sans text-slate-500 pt-0.5 flex-wrap">
              <span className="text-[11.5px] font-bold uppercase tracking-wider text-slate-400">
                {isPassive ? "DIGITAL ID URL:" : "CANONICAL:"}
              </span>
              <a
                href={productRoute}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-slate-900 hover:text-royal hover:underline transition break-all sm:break-normal"
                title={isPassive ? "Open Digital ID passport URL in new tab" : "Open canonical offering URL in new tab"}
              >
                <span>{displayCanonicalUrl}</span>
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 text-slate-500 hover:text-royal transition cursor-pointer"
                title="Copy shareable offering URL"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-[11px] text-emerald-600 font-bold">Copied</span>
                  </>
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Right: Tidy 2-Row Utility & Commercial Actions */}
          <div className="w-full lg:w-auto pt-1 lg:pt-0 shrink-0">
            {/* Mobile View: Stacked action layout */}
            <div className="flex flex-col sm:hidden gap-2 w-full">
              <button
                type="button"
                onClick={onRequestOffer}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0f356c] hover:bg-[#0b2852] text-white text-[13px] font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <span>Request Official Offer</span>
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onOpenRFQ}
                  className="py-2 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 hover:bg-slate-50 transition flex items-center justify-center text-center cursor-pointer truncate"
                >
                  <span>RFQ</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenShare}
                  className="py-2 px-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 hover:text-slate-950 hover:bg-slate-50 transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-slate-700" />
                  <span>Share</span>
                </button>

                <div className="flex items-center justify-center">
                  <SaveEntityButton
                    type={offering.type === "product" ? "product" : "service"}
                    id={offering.id}
                    companyId={parentCompany.id}
                    businessId={parentCompany.businessId}
                    variant="button"
                    size="sm"
                    label="Save"
                    savedLabel="Saved"
                  />
                </div>
              </div>
            </div>

            {/* Desktop View: Two clean stacked rows (Utility links on top, Primary CTAs below) */}
            <div className="hidden sm:flex flex-col items-end gap-2.5 shrink-0">
              {/* Row 1: Subtle Utility Links */}
              <div className="flex items-center gap-4">
                <SaveEntityButton
                  type={offering.type === "product" ? "product" : "service"}
                  id={offering.id}
                  companyId={parentCompany.id}
                  businessId={parentCompany.businessId}
                  variant="button"
                  size="sm"
                  label={isProduct ? "Save Product" : "Save Service"}
                  savedLabel="Saved"
                  className="!border-0 !bg-transparent !shadow-none !px-1.5 !py-1 !text-[13px] !font-bold !normal-case !tracking-normal !text-slate-900 hover:!text-royal hover:!bg-slate-100/80 rounded-md"
                />

                <button
                  type="button"
                  onClick={onOpenShare}
                  className="inline-flex items-center gap-1.5 px-1.5 py-1 rounded-md text-[13px] font-bold text-slate-900 hover:text-royal hover:bg-slate-100/80 transition cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-slate-700" />
                  <span>Share</span>
                </button>
              </div>

              {/* Row 2: Primary Commercial CTAs */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenRFQ}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-[13px] font-bold text-slate-900 hover:bg-slate-50 hover:border-slate-400 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Commercial RFQ</span>
                </button>

                <button
                  type="button"
                  onClick={onRequestOffer}
                  className="px-5 py-2 rounded-lg bg-[#0f356c] hover:bg-[#0b2852] text-white text-[13px] font-bold transition flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <span>Request Official Offer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
