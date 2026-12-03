import { useState, useEffect, useRef } from "react";
import type { CompanyOffering, CompanyProfile } from "@/lib/types";
import { UnifiedOfferingCard } from "./UnifiedOfferingCard";
import { ProductExperienceModal } from "./ProductExperienceModal";
import { EmptyState } from "@/components/foundation/EmptyState";
import { Package, CheckCircle2, ChevronLeft, ChevronRight, Globe2, AlertTriangle, Lock } from "lucide-react";
import { getUserPlan, resolveCompanyOfferingPlanQuota } from "@/lib/repositories/userPlanRepository";
import {
  getCompanyOfferings,
  fetchCompanyOfferingsAsync,
  initializeCanonicalOfferingDefaults,
  sortOfferingsBySortOrder,
  doesOfferingBelongToCompany,
  isPassiveOffering,
} from "@/lib/services/offeringEntityService";

export function CompanySolutionsModule({
  company,
  initialOfferingSlug,
  onSelectProduct,
  onSelectService,
}: {
  company: CompanyProfile;
  initialOfferingSlug?: string;
  onSelectProduct?: (slug?: string) => void;
  onSelectService?: (slug?: string) => void;
}) {
  const [selectedOffering, setSelectedOffering] = useState<CompanyOffering | null>(null);
  const [activeFeaturedIndex, setActiveFeaturedIndex] = useState(0);
  const [asyncOfferings, setAsyncOfferings] = useState<CompanyOffering[]>([]);
  const [liveUserPlan, setLiveUserPlan] = useState<any>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!company?.id) return;
    setLiveUserPlan(null);
    getUserPlan(company.id)
      .then((p) => {
        if (p) setLiveUserPlan(p);
      })
      .catch(() => {});
  }, [company?.id]);

  const targetCompanyIds = Array.from(new Set([
    company.id,
    company.slug,
    (company as any).businessId,
    (company.id === "ra-powers" || company.slug === "ra-powers") ? "MW-RAPO-2037" : "",
    (company.id === "MW-RAPO-2037" || (company as any).businessId === "MW-RAPO-2037") ? "ra-powers" : "",
    (company.id === "sirena-yachts" || company.slug === "sirena-yachts") ? "MW-SIRE-4953" : "",
    (company.id === "MW-SIRE-4953") ? "sirena-yachts" : "",
  ].filter(Boolean) as string[]));

  // Sync offerings directly from Firestore on mount / company change (strictly scoped to this company)
  useEffect(() => {
    let mounted = true;
    setAsyncOfferings([]);
    setActiveFeaturedIndex(0);
    if (!company?.id) return;

    Promise.all(targetCompanyIds.map((id) => fetchCompanyOfferingsAsync(id))).then((results) => {
      if (!mounted) return;
      const allFound: CompanyOffering[] = [];
      const seen = new Set<string>();
      results.flat().forEach((off) => {
        if (off && off.id && !seen.has(off.id) && doesOfferingBelongToCompany(off, targetCompanyIds)) {
          seen.add(off.id);
          allFound.push(off);
        }
      });
      setAsyncOfferings(allFound);
    });

    return () => {
      mounted = false;
    };
  }, [company?.id, company?.slug, (company as any)?.businessId]);

  // Reactive listener for real-time offerings reordering from Studio (strictly matching company)
  useEffect(() => {
    const handleReordered = (e: Event) => {
      const custom = e as CustomEvent<{ companyId: string; offerings: CompanyOffering[] }>;
      const evtCompId = String(custom.detail?.companyId || "").toLowerCase().trim();
      const matchesTarget =
        !evtCompId || targetCompanyIds.some((tid) => tid.toLowerCase().trim() === evtCompId);
      if (!matchesTarget) return;
      if (custom.detail?.offerings && Array.isArray(custom.detail.offerings)) {
        setAsyncOfferings(
          custom.detail.offerings.filter((o) => doesOfferingBelongToCompany(o, targetCompanyIds))
        );
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("mw-offerings-reordered", handleReordered);
      window.addEventListener("mw-offerings-updated", handleReordered);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("mw-offerings-reordered", handleReordered);
        window.removeEventListener("mw-offerings-updated", handleReordered);
      }
    };
  }, [company?.id, company?.slug]);

  const canonicalList: CompanyOffering[] = [];
  const seenCanonicalIds = new Set<string>();
  targetCompanyIds.forEach((id) => {
    const list = getCompanyOfferings(id);
    list.forEach((off) => {
      if (off && off.id && !seenCanonicalIds.has(off.id) && doesOfferingBelongToCompany(off, targetCompanyIds)) {
        seenCanonicalIds.add(off.id);
        canonicalList.push(off);
      }
    });
  });

  const rawOfferings: CompanyOffering[] = [
    ...(Array.isArray(company.offerings) ? company.offerings : []),
    ...(Array.isArray(company.products) && typeof (company.products[0] as any) === "object" ? (company.products as any) : []),
    ...(Array.isArray(company.services) && typeof (company.services[0] as any) === "object" ? (company.services as any) : []),
  ].filter((off) => doesOfferingBelongToCompany(off, targetCompanyIds));
  
  // Merge and deduplicate offerings - preserving cover images and media
  const offeringMap = new Map<string, CompanyOffering>();

  const mergeOffering = (off: CompanyOffering) => {
    if (!off || !off.id || !doesOfferingBelongToCompany(off, targetCompanyIds)) return;
    const existing = offeringMap.get(off.id);
    if (!existing) {
      offeringMap.set(off.id, off);
      return;
    }
    const mergedCover = off.coverImage || existing.coverImage;
    const mergedPrimary = off.primaryImage || existing.primaryImage || mergedCover;
    const mergedUrl = off.imageUrl || existing.imageUrl || mergedCover;
    const mergedRefs = (Array.isArray(off.mediaReferences) && off.mediaReferences.length > 0)
      ? off.mediaReferences
      : existing.mediaReferences;
    const mergedMedia = (Array.isArray(off.media) && off.media.length > 0)
      ? off.media
      : existing.media;
    const mergedImages = (Array.isArray(off.images) && off.images.length > 0)
      ? off.images
      : existing.images;
    const mergedGallery = (Array.isArray(off.gallery) && off.gallery.length > 0)
      ? off.gallery
      : existing.gallery;
    const mergedSortOrder = off.sortOrder ?? existing.sortOrder;

    offeringMap.set(off.id, {
      ...existing,
      ...off,
      coverImage: mergedCover,
      primaryImage: mergedPrimary,
      imageUrl: mergedUrl,
      mediaReferences: mergedRefs,
      media: mergedMedia,
      images: mergedImages,
      gallery: mergedGallery,
      sortOrder: mergedSortOrder,
    });
  };

  [...rawOfferings, ...canonicalList].forEach(mergeOffering);
  asyncOfferings.forEach(mergeOffering);

  const allNormalizedOfferings: CompanyOffering[] = sortOfferingsBySortOrder(
    Array.from(offeringMap.values()).map((off) =>
      initializeCanonicalOfferingDefaults(off, company)
    )
  );

  // Public company page listing strictly excludes PASSIVE (link-only) & ARCHIVED offerings
  const normalizedOfferings: CompanyOffering[] = allNormalizedOfferings.filter(
    (off) =>
      !isPassiveOffering(off) &&
      String(off.status || "").toUpperCase() !== "ARCHIVED"
  );

  // Fallback normalization only for legacy string-array products/services (never fabricate fake capability offerings)
  if (normalizedOfferings.length === 0) {
    if (company.products && company.products.length > 0) {
      company.products.forEach((pName: any, idx) => {
        if (typeof pName !== "string" || !pName.trim()) return;
        normalizedOfferings.push({
          id: `${company.id}-prod-${idx}`,
          companyId: company.id,
          name: pName,
          type: "product",
          category: "Products & Goods",
          shortDescription: `${pName} supplied directly by ${company.displayName || company.name} under verified marine class standards.`,
          status: "AVAILABLE",
        });
      });
    }

    if (company.services && company.services.length > 0) {
      company.services.forEach((sName: any, idx) => {
        if (typeof sName !== "string" || !sName.trim()) return;
        normalizedOfferings.push({
          id: `${company.id}-serv-${idx}`,
          companyId: company.id,
          name: sName,
          type: "service",
          category: "Operational Services",
          shortDescription: `${sName} provided by ${company.displayName || company.name} across ${company.headquartersCity || "global nodes"}.`,
          status: "ACTIVE",
        });
      });
    }
  }

  // Auto-select offering when initialOfferingSlug or query params match (includes PASSIVE link-only products via direct URL!)
  useEffect(() => {
    const searchParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const targetSlug = initialOfferingSlug || searchParams.get("product") || searchParams.get("service") || searchParams.get("offering") || searchParams.get("slug");
    
    if (targetSlug && allNormalizedOfferings.length > 0) {
      const match = allNormalizedOfferings.find(
        (o) =>
          o.id === targetSlug ||
          (o as any).slug === targetSlug ||
          o.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") === targetSlug.toLowerCase() ||
          o.name.toLowerCase() === targetSlug.toLowerCase() ||
          targetSlug.toLowerCase().includes(o.id.toLowerCase()) ||
          o.id.toLowerCase().includes(targetSlug.toLowerCase())
      );
      if (match) {
        setSelectedOffering(match);
      }
    }
  }, [initialOfferingSlug, allNormalizedOfferings.length]);

  const totalCount = normalizedOfferings.length;
  const displayName = company.displayName || company.name;

  const planQuota = resolveCompanyOfferingPlanQuota(company, liveUserPlan);
  const passiveOfferingIds = new Set<string>();
  if (planQuota.shouldEnforceLimit) {
    normalizedOfferings.forEach((off, idx) => {
      if (idx >= planQuota.maxActiveOfferings && off.id) {
        passiveOfferingIds.add(off.id);
      }
    });
  }
  const passiveCount = passiveOfferingIds.size;
  const activeOfferingsOnly = normalizedOfferings.filter((o) => !passiveOfferingIds.has(o.id));

  // Derive featured items (prefer active items if available; otherwise top items shown as passive)
  const featuredSource = activeOfferingsOnly.length > 0 ? activeOfferingsOnly : normalizedOfferings;
  const featuredOfferings = featuredSource.length > 0 ? featuredSource.slice(0, Math.min(4, featuredSource.length)) : [];
  const currentFeatured = featuredOfferings[activeFeaturedIndex % (featuredOfferings.length || 1)] || normalizedOfferings[0];
  const isCurrentFeaturedPassive = Boolean(currentFeatured?.id && passiveOfferingIds.has(currentFeatured.id));

  // Featured slide navigation controls
  const handlePrevFeatured = () => {
    setActiveFeaturedIndex((prev) => (prev > 0 ? prev - 1 : featuredOfferings.length - 1));
  };

  const handleNextFeatured = () => {
    setActiveFeaturedIndex((prev) => (prev < featuredOfferings.length - 1 ? prev + 1 : 0));
  };

  // Horizontal catalog scroll controls
  const handleScrollLeft = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: -340, behavior: "smooth" });
    }
  };

  const handleScrollRight = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: 340, behavior: "smooth" });
    }
  };

  return (
    <div className="space-y-10 animate-in fade-in duration-200 font-sans pb-8">
      
      {/* ========================================================================= */}
      {/* 01. NO OFFERINGS EMPTY STATE                                              */}
      {/* ========================================================================= */}
      {totalCount === 0 && (
        <EmptyState
          icon="cube"
          title={`No showroom items published`}
          description={`${displayName} has not listed any offerings in this registry node yet.`}
        />
      )}

      {totalCount > 0 && (
        <>
          {passiveCount > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-3 shadow-2xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block sm:inline">
                  Insufficient Plan Product/Service Limit — {passiveCount} {passiveCount === 1 ? "offering is" : "offerings are"} currently PASSIVE ({planQuota.maxActiveOfferings} active allowed on {planQuota.planName}).
                </span>{" "}
                <span className="text-amber-800">
                  Items exceeding the active plan capacity are displayed in passive mode until the company upgrades its subscription plan.
                </span>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* 02. SECTION 1: FEATURED OFFERINGS (SLIDER AREA WITH BÜYÜK YATAY KART)      */}
          {/* ========================================================================= */}
          <section id="featured-offerings-section" className="space-y-4">
            
            {/* Header row with Title, View All & Slider Arrows */}
            <div className="flex items-center justify-between border-b border-line/80 pb-3">
              <div className="flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-royal" />
                <span className="font-sans text-[11px] font-bold text-stone uppercase tracking-wider">
                  FEATURED OFFERINGS
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById("all-offerings-section");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-royal transition-colors cursor-pointer"
                >
                  View all
                </button>

                {featuredOfferings.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePrevFeatured}
                      aria-label="Previous Featured Offering"
                      className="p-1.5 rounded-full border border-line bg-white text-graphite hover:bg-slate-100 transition shadow-2xs cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextFeatured}
                      aria-label="Next Featured Offering"
                      className="p-1.5 rounded-full border border-line bg-white text-graphite hover:bg-slate-100 transition shadow-2xs cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Large Horizontal Featured Showcase Card */}
            {currentFeatured && (
              <div className="relative">
                <UnifiedOfferingCard
                  key={currentFeatured.id || `featured-${activeFeaturedIndex}`}
                  offering={currentFeatured}
                  company={company}
                  isFeatured={true}
                  layout="horizontal"
                  index={activeFeaturedIndex}
                  isPassiveByPlanLimit={isCurrentFeaturedPassive}
                  maxPlanLimit={planQuota.maxActiveOfferings}
                  planName={planQuota.planName}
                  onClick={() => {
                    if (!isCurrentFeaturedPassive) setSelectedOffering(currentFeatured);
                  }}
                />
              </div>
            )}

            {/* Featured Pagination Dots */}
            {featuredOfferings.length > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                {featuredOfferings.map((_, idx) => (
                  <button
                    key={`dot-${idx}`}
                    onClick={() => setActiveFeaturedIndex(idx)}
                    aria-label={`Go to slide ${idx + 1}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === activeFeaturedIndex
                        ? "w-6 bg-royal"
                        : "w-2 bg-slate-300 hover:bg-slate-400"
                    }`}
                  />
                ))}
              </div>
            )}
          </section>

          {/* ========================================================================= */}
          {/* 03. SECTION 2: ALL OFFERINGS (SAĞA VE SOLA KAYAN KATALOG ROW)              */}
          {/* ========================================================================= */}
          <section id="all-offerings-section" className="space-y-4 pt-2">
            
            {/* Header row with Title, View All & Slider Controls */}
            <div className="flex items-center justify-between border-b border-line/80 pb-3">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-royal" />
                <span className="font-sans text-[11px] font-bold text-stone uppercase tracking-wider">
                  ALL OFFERINGS
                </span>
                <span className="ml-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-sans text-[10px] font-bold">
                  {totalCount}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-400 hidden sm:inline">
                  {totalCount} total items
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleScrollLeft}
                    aria-label="Scroll left catalog"
                    className="p-1.5 rounded-full border border-line bg-white text-graphite hover:bg-slate-100 transition shadow-2xs cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleScrollRight}
                    aria-label="Scroll right catalog"
                    className="p-1.5 rounded-full border border-line bg-white text-graphite hover:bg-slate-100 transition shadow-2xs cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Horizontal Scrollable Row for Catalog Cards (Sağa ve Sola Kayan) */}
            <div className="relative group w-full max-w-full overflow-hidden">
              <div
                ref={scrollContainerRef}
                className="flex gap-5 overflow-x-auto scrollbar-none snap-x snap-mandatory py-2 px-0.5 scroll-smooth"
              >
                {normalizedOfferings.map((item, idx) => {
                  const cardKey = `${item.id || idx}-${item.coverImage || item.primaryImage || (item as any).images?.[0] || 'card'}`;
                  const isPassive = Boolean(item.id && passiveOfferingIds.has(item.id));
                  return (
                    <div
                      key={item.id || `wrapper-${idx}`}
                      className="shrink-0 snap-start w-[280px] sm:w-[320px] lg:w-[340px]"
                    >
                      <UnifiedOfferingCard
                        key={cardKey}
                        offering={item}
                        company={company}
                        isFeatured={false}
                        layout="vertical"
                        index={idx}
                        isPassiveByPlanLimit={isPassive}
                        maxPlanLimit={planQuota.maxActiveOfferings}
                        planName={planQuota.planName}
                        onClick={() => {
                          if (!isPassive) setSelectedOffering(item);
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

          </section>

          {/* ========================================================================= */}
          {/* 04. BOTTOM SUMMARY BAR                                                   */}
          {/* ========================================================================= */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-5 py-3.5 text-xs text-slate-600">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-royal/10 text-royal font-bold">
                <Package className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-graphite">
                  OFFERINGS {totalCount} total offerings published
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Commercial products, technical services, and enterprise capabilities published by {displayName}.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 font-sans text-[10px] font-bold uppercase tracking-wider text-emerald-800 shadow-2xs">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>VERIFIED REGISTRY NODE</span>
              </span>
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* 05. PRODUCT EXPERIENCE / DETAIL MODAL                                    */}
      {/* ========================================================================= */}
      {selectedOffering && (
        <ProductExperienceModal
          offering={selectedOffering}
          company={company}
          allOfferings={normalizedOfferings}
          onClose={() => setSelectedOffering(null)}
        />
      )}

    </div>
  );
}
