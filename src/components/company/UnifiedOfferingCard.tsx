import React, { useState, useEffect, useMemo } from "react";
import { ArrowUpRight, CheckCircle2, Globe2, Award, Package, Building2, FileText, Wrench, Lock, AlertTriangle } from "lucide-react";
import type { CompanyOffering, CompanyProfile } from "@/lib/types";
import { SaveEntityButton } from "@/components/foundation/SaveEntityButton";
import { formatAvatarInitials } from "@/lib/registry";
import { extractOfferingCandidateImages } from "@/lib/services/offeringEntityService";

export interface UnifiedOfferingCardProps {
  offering: CompanyOffering;
  company: CompanyProfile;
  isFeatured?: boolean;
  layout?: "horizontal" | "vertical";
  onClick: () => void;
  index?: number;
  isPassiveByPlanLimit?: boolean;
  maxPlanLimit?: number;
  planName?: string;
}

export function UnifiedOfferingCard({
  offering,
  company,
  isFeatured = false,
  layout,
  onClick,
  index = 0,
  isPassiveByPlanLimit = false,
  maxPlanLimit = 0,
  planName = "Current Plan",
}: UnifiedOfferingCardProps) {
  // Extract all available candidate images and document sources across all data schemas
  const { images: candidateImages, pdfUrl } = useMemo(() => {
    return extractOfferingCandidateImages(offering, company);
  }, [offering, company]);

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [hasError, setHasError] = useState(false);

  // Automatically reset candidate index and error when offering ID updates
  useEffect(() => {
    setCandidateIndex(0);
    setHasError(false);
  }, [offering.id, offering.name]);

  const activeImage = candidateIndex < candidateImages.length ? candidateImages[candidateIndex] : null;
  const hasValidImage = Boolean(activeImage) && !hasError;
  const isPdf = !hasValidImage && Boolean(pdfUrl);

  const handleImageError = () => {
    // Gracefully try next image candidate in offering gallery if available
    if (candidateIndex + 1 < candidateImages.length) {
      setCandidateIndex((prev) => prev + 1);
    } else {
      setHasError(true);
    }
  };

  const displayName = company.displayName || company.name || "Company Node";
  const initials = formatAvatarInitials(company.initials, displayName);

  // Determine offering type for bookmarking
  const offeringType: "product" | "service" =
    offering.type === "service" || offering.id?.startsWith("serv-")
      ? "service"
      : "product";

  // Determine sector city label
  const rawCityId = (Array.isArray(company.sectorCityIds) && company.sectorCityIds[0]) || 
                    (Array.isArray(company.cityIds) && company.cityIds[0]) || 
                    "supplychain";
  const primarySectorCityId = typeof rawCityId === "string" ? rawCityId : "supplychain";
  const sectorCityLabel = primarySectorCityId.toLowerCase().endsWith(".city")
    ? primarySectorCityId.toUpperCase()
    : `${primarySectorCityId.toUpperCase()}.CITY`;

  // Price Calculation
  const priceVal = offering.price || offering.commercialInformation?.price;
  const currencyVal = offering.currency || offering.commercialInformation?.currency || "USD";
  const pricingType = offering.commercialInformation?.pricingType;
  const pricingGuidance = offering.commercialInformation?.pricingGuidance;

  let formattedPrice: string | null = null;
  if (priceVal) {
    const symbol = currencyVal === "EUR" ? "€" : currencyVal === "TRY" ? "₺" : currencyVal === "GBP" ? "£" : "$";
    const formattedAmount = priceVal.includes("$") || priceVal.includes("€") || priceVal.includes("₺") || priceVal.includes("£")
      ? priceVal
      : `${symbol}${priceVal}`;
    if (pricingType === "STARTING_FROM") {
      formattedPrice = `From ${formattedAmount}`;
    } else {
      formattedPrice = formattedAmount;
    }
  } else if (pricingGuidance) {
    formattedPrice = pricingGuidance;
  }

  // Optional SKU Code — shown ONLY when explicitly provided on the product
  const rawSku = (offering.sku || "").trim();
  const rawCode = (offering.code || "").trim();
  const skuCode =
    rawSku || (rawCode && !/^MW-[A-Z0-9]{1,3}-01$/i.test(rawCode) ? rawCode : "");

  // Decide effective layout: explicit layout or isFeatured
  const isHorizontal = layout === "horizontal" || (isFeatured && layout !== "vertical");

  // =========================================================================
  // HORIZONTAL / HERO FEATURED CARD LAYOUT (BÜYÜK UZUN YATAY KART)
  // =========================================================================
  if (isHorizontal) {
    return (
      <article
        onClick={() => {
          if (!isPassiveByPlanLimit) onClick();
        }}
        className={`group relative flex flex-col md:flex-row w-full rounded-2xl bg-white border shadow-2xs transition-all duration-300 overflow-hidden font-sans min-h-[380px] ${
          isPassiveByPlanLimit
            ? "border-dashed border-amber-400 bg-slate-50/80 opacity-85 cursor-not-allowed"
            : "border-line hover:border-royal/50 hover:shadow-md cursor-pointer"
        }`}
      >
        {/* 1. Large Image Container (Left side on desktop ~60% width) */}
        <div className={`relative w-full md:w-[58%] lg:w-[62%] shrink-0 min-h-[220px] sm:min-h-[280px] md:min-h-[400px] bg-slate-100 overflow-hidden border-b md:border-b-0 md:border-r border-line flex items-center justify-center ${isPassiveByPlanLimit ? "grayscale" : ""}`}>
          {hasValidImage ? (
            <img
              src={activeImage!}
              alt={offering.name}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              onError={handleImageError}
              className={`w-full h-full object-cover transition-all duration-300 ${isPassiveByPlanLimit ? "" : "group-hover:scale-105"}`}
            />
          ) : isPdf ? (
            <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center p-8 text-center group-hover:bg-slate-850 transition-colors">
              <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-3.5 shadow-inner group-hover:scale-105 transition-transform">
                <FileText className="w-8 h-8" />
              </div>
              <p className="font-bold text-sm text-white uppercase tracking-wider max-w-[85%] truncate mb-1.5">
                {offering.name}
              </p>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-rose-950/80 border border-rose-800/60 font-mono text-[10px] font-extrabold text-rose-400 uppercase tracking-widest shadow-sm">
                PDF BLUEPRINT & SPECIFICATION
              </span>
            </div>
          ) : (
            <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center p-6 text-slate-400">
              <div className="w-14 h-14 rounded-2xl bg-slate-200 border border-slate-300 flex items-center justify-center text-slate-500 mb-3 shadow-inner">
                {offeringType === "service" ? <Wrench className="w-7 h-7" /> : <Package className="w-7 h-7" />}
              </div>
              <p className="font-bold text-xs text-slate-700 uppercase tracking-wider max-w-[85%] truncate">
                {offering.name}
              </p>
              <span className="font-mono text-[9px] text-slate-500 mt-1 uppercase">
                {offeringType === "service" ? "SERVICE SPECIFICATION" : "PRODUCT SPECIFICATION"}
              </span>
            </div>
          )}

          {/* Top Badges — Ultra-compact and clear on mobile devices so photos remain unobscured */}
          <div className="absolute top-2.5 left-2.5 right-2.5 sm:top-4 sm:left-4 sm:right-4 flex items-center justify-between gap-1.5 sm:gap-2 z-10 pointer-events-none">
            {/* Availability Badge (VERIFIED ACTIVE / VERIFIED AVAILABLE / PASSIVE) — Text removed, translucent icon retained */}
            {isPassiveByPlanLimit ? (
              <span
                className="inline-flex items-center justify-center rounded-md sm:rounded-lg bg-amber-950/40 border border-amber-500/30 p-1 sm:p-1.5 text-amber-300 shadow-xs backdrop-blur-md opacity-75 transition-opacity"
                title="PASSIVE · PLAN LIMIT INSUFFICIENT"
              >
                <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
              </span>
            ) : (
              <span
                className="inline-flex items-center justify-center rounded-md sm:rounded-lg bg-emerald-50/50 sm:bg-emerald-50/60 border border-emerald-200/50 p-1 sm:p-1.5 text-emerald-800 shadow-xs backdrop-blur-md opacity-75 transition-opacity"
                title={offering.status ? `VERIFIED ${offering.status}` : "VERIFIED ACTIVE"}
              >
                <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
              </span>
            )}

            <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
              <span
                className="inline-flex items-center justify-center rounded-md sm:rounded-lg bg-brass-soft/50 sm:bg-brass-soft/60 border border-brass-border/50 text-brass-dark p-1 sm:p-1.5 shadow-xs backdrop-blur-md opacity-75 transition-opacity"
                title="FEATURED"
              >
                <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brass-dark shrink-0" />
              </span>

              <div className="relative z-10 shrink-0 scale-90 sm:scale-100 origin-right" onClick={(e) => e.stopPropagation()}>
                <SaveEntityButton
                  type={offeringType}
                  id={offering.id}
                  companyId={company.id}
                  variant="icon"
                  size="sm"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 2. Content Details (Right side on desktop) */}
        <div className="p-6 sm:p-8 flex flex-col justify-between flex-1 space-y-4 font-sans">
          <div className="space-y-2">
            {/* Category & Price Row */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-[11px] font-bold text-stone uppercase tracking-wider font-sans">
                {offeringType === "service" ? (
                  <Wrench className="w-4 h-4 text-royal shrink-0" />
                ) : (
                  <Package className="w-4 h-4 text-royal shrink-0" />
                )}
                <span className="truncate">{offering.category || offering.type || "Commercial Offering"}</span>
              </div>

              {formattedPrice && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200/90 text-emerald-800 font-sans text-xs font-bold shadow-2xs">
                  <span className="text-[10px] text-emerald-600 uppercase font-semibold">PRICE:</span>
                  <span>{formattedPrice}</span>
                </div>
              )}
            </div>

            {/* Title */}
            <h3 className="text-2xl sm:text-3xl font-bold font-sans text-graphite tracking-tight group-hover:text-royal transition-colors leading-tight">
              {offering.name}
            </h3>

            {/* SKU Code (shown only if added) */}
            {skuCode && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-mono text-slate-700 font-semibold w-fit">
                <span className="text-[10px] text-slate-500 uppercase font-bold">SKU:</span>
                <span>{skuCode}</span>
              </div>
            )}

            {/* Description */}
            <p className="text-sm font-sans font-normal text-stone leading-relaxed line-clamp-3 pt-1">
              {(offering.shortDescription || offering.detailedDescription || `Verified commercial offering provided directly by ${displayName}.`).replace(/\*\*/g, "")}
            </p>

            {isPassiveByPlanLimit && (
              <div className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Passive — Plan Product/Service Limit Insufficient</span>
                  <span className="text-amber-800">
                    Exceeds active catalog capacity ({maxPlanLimit} allowed on {planName}).
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Meta Grid (2 columns) */}
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-canvas border border-line text-xs font-sans">
            <div>
              <span className="text-[9.5px] font-bold uppercase text-stone tracking-wider block mb-1">
                SECTOR NODE
              </span>
              <span className="font-bold text-royal flex items-center gap-1 text-xs truncate">
                <Globe2 className="w-3.5 h-3.5 text-royal shrink-0" />
                <span className="truncate">{sectorCityLabel}</span>
              </span>
            </div>

            <div>
              <span className="text-[9.5px] font-bold uppercase text-stone tracking-wider block mb-1">
                VERIFICATION
              </span>
              <span className="font-bold text-emerald-800 flex items-center gap-1 text-xs truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">Audit Verified</span>
              </span>
            </div>
          </div>

          {/* Action Row */}
          <div className="pt-2 border-t border-line/60 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-canvas border border-line font-sans text-[10px] font-bold text-slate-700 uppercase">
                {initials}
              </div>
              <span className="text-xs font-semibold text-slate-700 truncate max-w-[140px] sm:max-w-[180px]">
                {displayName}
              </span>
            </div>

            {isPassiveByPlanLimit ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 px-3.5 py-2 text-xs font-bold font-sans shrink-0">
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>Passive (Limit Insufficient)</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClick();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-royal text-white px-4 py-2 text-xs font-bold transition-colors cursor-pointer shadow-xs font-sans shrink-0"
              >
                <span>Explore Offering</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  // =========================================================================
  // VERTICAL / STANDARD CATALOG CARD LAYOUT (KATALOG KARTI FOR SLIDER ROW)
  // =========================================================================
  return (
    <article
      onClick={() => {
        if (!isPassiveByPlanLimit) onClick();
      }}
      className={`group relative flex flex-col justify-between rounded-xl bg-white overflow-hidden transition-all duration-200 border shadow-2xs font-sans h-full min-w-[260px] xs:min-w-[280px] sm:min-w-[310px] max-w-[340px] ${
        isPassiveByPlanLimit
          ? "border-dashed border-amber-400 bg-slate-50/80 opacity-85 cursor-not-allowed"
          : "border-line hover:border-royal/60 hover:shadow-md cursor-pointer"
      }`}
    >
      {/* 1. Image Header Section */}
      <div className={`relative w-full aspect-[16/10] bg-slate-100 overflow-hidden border-b border-line flex items-center justify-center ${isPassiveByPlanLimit ? "grayscale" : ""}`}>
        {hasValidImage ? (
          <img
            src={activeImage!}
            alt={offering.name}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={handleImageError}
            className={`w-full h-full object-cover transition-all duration-300 ${isPassiveByPlanLimit ? "" : "group-hover:scale-105"}`}
          />
        ) : isPdf ? (
          <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center p-4 text-center group-hover:bg-slate-850 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-2 shadow-inner group-hover:scale-105 transition-transform">
              <FileText className="w-6 h-6" />
            </div>
            <p className="font-bold text-xs text-white uppercase tracking-wider max-w-[90%] truncate mb-1">
              {offering.name}
            </p>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-950/80 border border-rose-800/60 font-sans text-[8.5px] font-extrabold text-rose-400 uppercase tracking-widest">
              PDF BLUEPRINT
            </span>
          </div>
        ) : (
          <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center p-4 text-slate-400">
            <div className="w-10 h-10 rounded-xl bg-slate-200 border border-slate-300 flex items-center justify-center text-slate-500 mb-1.5 shadow-inner">
              {offeringType === "service" ? <Wrench className="w-5 h-5" /> : <Package className="w-5 h-5" />}
            </div>
            <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-slate-700 max-w-[90%] truncate">
              {offering.name}
            </span>
          </div>
        )}

        {/* Top Badges — Ultra-compact on mobile with translucent icons */}
        <div className="absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 flex items-center justify-between gap-1.5 sm:gap-2 z-10 pointer-events-none">
          {isPassiveByPlanLimit ? (
            <span
              className="inline-flex items-center justify-center rounded-md bg-amber-950/40 border border-amber-500/30 p-1 sm:p-1.5 text-amber-300 shadow-2xs backdrop-blur-xs opacity-75"
              title="PASSIVE · PLAN LIMIT INSUFFICIENT"
            >
              <Lock className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-amber-400 shrink-0" />
            </span>
          ) : (
            <span
              className="inline-flex items-center justify-center rounded-md bg-white/50 sm:bg-white/60 border border-emerald-300/50 p-1 sm:p-1.5 text-emerald-800 shadow-2xs backdrop-blur-xs opacity-75"
              title={offering.status ? `VERIFIED ${offering.status}` : "VERIFIED ACTIVE"}
            >
              <CheckCircle2 className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-emerald-600 shrink-0" />
            </span>
          )}

          <div className="flex items-center gap-1.5 pointer-events-auto">
            {isFeatured && (
              <span
                className="inline-flex items-center justify-center rounded-md bg-brass-soft/50 sm:bg-brass-soft/60 border border-brass-border/50 text-brass-dark p-1 sm:p-1.5 shadow-2xs backdrop-blur-xs opacity-75 pointer-events-none"
                title="FEATURED"
              >
                <Award className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-brass-dark shrink-0" />
              </span>
            )}
            <div className="relative z-10 shrink-0 scale-85 sm:scale-100 origin-right" onClick={(e) => e.stopPropagation()}>
              <SaveEntityButton
                type={offeringType}
                id={offering.id}
                companyId={company.id}
                variant="icon"
                size="sm"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Content Body */}
      <div className="p-5 flex flex-col flex-1 space-y-3.5 font-sans">
        
        {/* Eyebrow Category & Price Label */}
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone tracking-wider uppercase font-sans">
            <Package className="w-3.5 h-3.5 text-royal shrink-0" />
            <span className="truncate">{offering.category || offering.type || "Commercial Offering"}</span>
          </div>

          {formattedPrice && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200/90 text-emerald-800 font-sans text-[10.5px] font-bold shadow-2xs">
              <span>{formattedPrice}</span>
            </span>
          )}
        </div>

        {/* Title & Optional SKU Code */}
        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-bold font-sans text-graphite tracking-tight group-hover:text-royal transition-colors leading-snug line-clamp-2">
            {offering.name}
          </h3>
          {skuCode && (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-700 font-semibold w-fit">
              <span className="text-[9.5px] text-slate-500 uppercase font-bold">SKU:</span>
              <span>{skuCode}</span>
            </div>
          )}
        </div>

        {/* Description */}
        <p className="text-xs sm:text-[13px] font-sans font-normal text-stone leading-relaxed line-clamp-2">
          {(offering.shortDescription || offering.detailedDescription || `Verified commercial offering provided directly by ${displayName}.`).replace(/\*\*/g, "")}
        </p>

        {isPassiveByPlanLimit && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-[11px] leading-snug flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Passive:</strong> Plan product/service limit insufficient ({maxPlanLimit} allowed on {planName}).
            </span>
          </div>
        )}

        {/* Two-Column Standardized Meta Row */}
        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-canvas border border-line text-xs font-sans mt-auto">
          <div>
            <span className="text-[9px] font-bold uppercase text-stone tracking-wider block mb-0.5">
              SECTOR NODE
            </span>
            <span className="font-bold text-royal flex items-center gap-1 text-[10.5px] truncate">
              <Globe2 className="w-3 h-3 text-royal shrink-0" />
              <span className="truncate">{sectorCityLabel}</span>
            </span>
          </div>

          <div>
            <span className="text-[9px] font-bold uppercase text-stone tracking-wider block mb-0.5">
              VERIFICATION
            </span>
            <span className="font-bold text-emerald-800 flex items-center gap-1 text-[10.5px] truncate">
              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
              <span className="truncate">Audit Verified</span>
            </span>
          </div>
        </div>

        {/* Footer Row */}
        <div className="pt-3 border-t border-line/60 flex items-center justify-between gap-2 font-sans">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-canvas border border-line font-sans text-[9px] font-bold text-slate-700 uppercase">
              {initials}
            </div>
            <span className="text-xs font-semibold text-slate-700 truncate max-w-[110px]">
              {displayName}
            </span>
          </div>

          {isPassiveByPlanLimit ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 px-2.5 py-1.5 text-[11px] font-bold font-sans shrink-0">
              <Lock className="w-3 h-3 text-amber-700" />
              <span>Passive</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClick();
              }}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 hover:bg-royal text-white px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer shadow-2xs font-sans shrink-0"
            >
              <span>View offering</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

      </div>
    </article>
  );
}
