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

  return (
    <header className="bg-white border-b border-line font-sans">
      {/* Top Protocol & Sovereignty Banner - Streamlined and Mobile-Optimized */}
      <div className="border-b border-line/60 bg-canvas px-3 sm:px-6 lg:px-8 py-1.5 sm:py-2">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-[10px] sm:text-[11px] font-sans text-stone whitespace-nowrap">
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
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
            <button
              type="button"
              onClick={handleCopyDigitalId}
              title={`Click to copy Digital ID URL: ${digitalIdShareUrl}`}
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100/80 px-2.5 py-0.5 rounded border border-emerald-200/80 text-[10px] sm:text-[11px] transition cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Digital ID:</span>
              <span className="font-mono font-bold text-emerald-800 tracking-normal">
                {copiedId ? "Copied!" : vesselInfo.digitalId}
              </span>
              {copiedId ? (
                <Check className="w-3 h-3 text-emerald-600 shrink-0" />
              ) : (
                <Copy className="w-2.5 h-2.5 text-emerald-600/70 shrink-0" />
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

      {/* Main Entity Title & Actions Header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 sm:gap-6">
          {/* Left: Identity & Hierarchy */}
          <div className="space-y-2 sm:space-y-3 flex-1 min-w-0">
            {/* Badges row - Clean, compact and responsive */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-canvas border border-line text-[10px] sm:text-[11px] font-sans font-bold text-stone uppercase tracking-wider">
                <TypeIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-royal" />
                <span className="hidden sm:inline">
                  {isProduct ? "INTERACTIVE SHOWROOM" : (offering.type?.toUpperCase() || "OFFERING")}
                </span>
                <span className="sm:hidden">
                  {isProduct ? "SHOWROOM" : (offering.type?.toUpperCase() || "OFFERING")}
                </span>
              </span>

              {offering.category && (
                <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-canvas border border-line text-[10px] sm:text-[11px] font-sans font-bold uppercase tracking-wider text-stone truncate max-w-[180px] sm:max-w-none">
                  {offering.category}
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-sans font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Handshake className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600" />
                <span>VERIFIED</span>
              </span>
            </div>

            {/* Title */}
            <div>
              <h1 className="text-xl sm:text-2xl lg:text-4xl font-extrabold text-graphite tracking-tight leading-tight break-words">
                {offering.name}
              </h1>
            </div>

            {/* Parent company & verified credentials line */}
            <div className="flex flex-wrap items-center gap-y-1.5 gap-x-3 text-[11px] sm:text-xs text-stone font-sans pt-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-stone">Authorized &amp; Managed by</span>
                <a
                  href={`/companies/${companySlug}`}
                  className="font-bold text-graphite hover:text-royal transition inline-flex items-center gap-1 group"
                >
                  <Building className="w-3.5 h-3.5 text-royal shrink-0" />
                  <span>{companyDisplayName}</span>
                  <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity hidden sm:inline" />
                </a>
              </div>

              <span className="text-slate-300 hidden sm:inline">&bull;</span>

              <div className="flex items-center gap-1 text-[11px] font-sans text-stone">
                <span className="font-bold uppercase tracking-wider text-slate-400">
                  {isPassive ? "DIGITAL ID URL:" : "CANONICAL:"}
                </span>
                <a
                  href={productRoute}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-graphite hover:text-royal hover:underline transition hidden sm:inline truncate max-w-[260px]"
                  title={isPassive ? "Open Digital ID passport URL in new tab" : "Open canonical offering URL in new tab"}
                >
                  <span>{displayCanonicalUrl}</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-canvas text-stone hover:text-royal transition cursor-pointer border border-transparent hover:border-line"
                  title="Copy shareable offering URL"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-[10px] text-emerald-600 font-bold">COPIED</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span className="text-[10px] sm:hidden font-medium">Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Institutional Commercial Action Triggers */}
          <div className="w-full lg:w-auto pt-2 lg:pt-0">
            {/* Mobile View: High-impact stacked action layout */}
            <div className="flex flex-col sm:hidden gap-2 w-full">
              <button
                type="button"
                onClick={onRequestOffer}
                className="w-full py-2.5 px-4 rounded-xl bg-royal hover:bg-royal-dark text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <span>Request Official Offer</span>
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onOpenRFQ}
                  className="py-2 px-2 rounded-lg border border-line bg-white text-[11px] font-semibold text-graphite hover:bg-canvas transition flex items-center justify-center text-center cursor-pointer shadow-2xs truncate"
                >
                  <span>RFQ</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenShare}
                  className="py-2 px-2 rounded-lg border border-line bg-white text-[11px] font-semibold text-stone hover:text-graphite hover:bg-canvas transition flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                >
                  <Share2 className="w-3 h-3 text-stone" />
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
                  />
                </div>
              </div>
            </div>

            {/* Desktop View: Sleek horizontal button row */}
            <div className="hidden sm:flex flex-wrap items-center gap-2.5 shrink-0 self-start">
              <SaveEntityButton
                type={offering.type === "product" ? "product" : "service"}
                id={offering.id}
                companyId={parentCompany.id}
                businessId={parentCompany.businessId}
                variant="button"
                size="md"
              />

              <button
                type="button"
                onClick={onOpenShare}
                className="px-3.5 py-2 rounded-lg border border-line bg-white text-xs font-semibold text-stone hover:text-graphite hover:bg-canvas transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Share2 className="w-3.5 h-3.5 text-stone" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={onOpenRFQ}
                className="px-4 py-2 rounded-lg border border-line bg-white text-xs font-semibold text-graphite hover:bg-canvas transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <span>Commercial RFQ</span>
              </button>

              <button
                type="button"
                onClick={onRequestOffer}
                className="px-5 py-2 rounded-lg bg-royal hover:bg-royal-dark text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <span>Request Official Offer</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
