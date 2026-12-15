import React, { useState, useEffect, useMemo } from "react";
import type { SectorConfig, OfferingGroundingSource, OfferingMediaItem } from "@/lib/types";
import { hasActiveBlueprint } from "@/lib/types";
import {
  resolveCanonicalOffering,
  resolveCanonicalOfferingAsync,
  resolveVesselDigitalIdInfo,
  isPassiveOffering,
  ResolvedCanonicalOffering,
} from "@/lib/services/offeringEntityService";
import { getCurrentAuthSession } from "@/lib/services/securityService";
import { recordProductView, recordServiceView } from "@/lib/services/personalWorkspaceService";
import { injectJsonLd, buildProductSchema, buildServiceSchema } from "@/lib/services/schemaOrgService";

import { OfferingEntityHeader } from "@/components/offering/OfferingEntityHeader";
import { OfferingMediaHero } from "@/components/offering/OfferingMediaHero";
import { OfferingExecutiveSummary } from "@/components/offering/OfferingExecutiveSummary";
import { OfferingTechnicalRecord } from "@/components/offering/OfferingTechnicalRecord";
import { OfferingDocumentsSection } from "@/components/offering/OfferingDocumentsSection";
import { OfferingAIAdvisorPanel } from "@/components/offering/OfferingAIAdvisorPanel";
import { OfferingCommercialBar } from "@/components/offering/OfferingCommercialBar";
import { OfferingParentCompanyBox } from "@/components/offering/OfferingParentCompanyBox";
import {
  RequestOfferModal,
  CommercialRFQModal,
  DocumentViewerModal,
  MediaLightboxModal,
  ShareOfferingModal,
} from "@/components/offering/OfferingModals";
import { CompanyConnectPortalModal } from "@/components/company/CompanyConnectPortalModal";

import {
  ChevronRight,
  ShieldCheck,
  Building,
  ArrowLeft,
  Home,
  Layers,
  AlertCircle,
  ExternalLink,
  Package,
} from "lucide-react";

interface OfferingStandalonePageProps {
  config: SectorConfig;
  slug: string;
  sectorCityHint?: string;
  companyHint?: string;
  initialModal?: "rfq" | "offer" | "inquiry" | "connect";
  onNavigate?: (path: string) => void;
}

export function OfferingStandalonePage({
  config,
  slug,
  sectorCityHint,
  companyHint,
  initialModal,
  onNavigate,
}: OfferingStandalonePageProps) {
  const effectiveCompanyHint =
    companyHint ||
    (() => {
      if (typeof window !== "undefined") {
        const parts = window.location.pathname.split("/").filter(Boolean);
        if ((parts[0] === "companies" || parts[0] === "company") && parts[1]) {
          return parts[1];
        }
      }
      return undefined;
    })();

  const [resolved, setResolved] = useState<ResolvedCanonicalOffering | null>(() =>
    resolveCanonicalOffering(slug, sectorCityHint, effectiveCompanyHint)
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !resolved);

  // Modals state (auto-open when entered via independent RFQ / Offer / Connect URL)
  const [isRequestOfferOpen, setIsRequestOfferOpen] = useState(
    initialModal === "rfq" || initialModal === "offer"
  );
  const [isRFQOpen, setIsRFQOpen] = useState(initialModal === "inquiry");
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isConnectOpen, setIsConnectOpen] = useState(initialModal === "connect");
  const [activeViewerDoc, setActiveViewerDoc] = useState<OfferingGroundingSource | null>(null);
  const [activeLightboxMedia, setActiveLightboxMedia] = useState<OfferingMediaItem | null>(null);

  useEffect(() => {
    if (initialModal === "rfq" || initialModal === "offer") {
      setIsRequestOfferOpen(true);
      setIsRFQOpen(false);
    } else if (initialModal === "inquiry") {
      setIsRFQOpen(true);
      setIsRequestOfferOpen(false);
    } else if (initialModal === "connect") {
      setIsConnectOpen(true);
    }
  }, [initialModal, slug]);

  const pushRfqUrlOnOpen = () => {
    if (typeof window === "undefined") return;
    const currentPath = window.location.pathname.replace(/\/$/, "");
    if (!/-rfq$/i.test(currentPath) && !/\/(rfq|offer)(\/|$)/i.test(currentPath)) {
      const folder = resolved?.offering?.type === "service" ? "services" : "products";
      const targetSlug = resolved?.offering?.slug || slug;
      const nextPath =
        currentPath.toLowerCase().includes(targetSlug.toLowerCase())
          ? `${currentPath}-rfq`
          : `/${folder}/${targetSlug}-rfq`;
      window.history.pushState({}, "", nextPath);
    }
  };

  const handleOpenOfferModal = () => {
    setIsRequestOfferOpen(true);
    pushRfqUrlOnOpen();
  };

  const handleOpenRfqModal = () => {
    setIsRFQOpen(true);
    pushRfqUrlOnOpen();
  };

  const cleanRfqUrlOnClose = () => {
    if (typeof window === "undefined") return;
    const currentPath = window.location.pathname;
    const currentSearch = new URLSearchParams(window.location.search);
    const hasRfqParam =
      currentSearch.has("rfq") ||
      currentSearch.get("modal") === "rfq" ||
      currentSearch.get("modal") === "offer" ||
      currentSearch.get("action") === "rfq";

    if (/-rfq\/?$/i.test(currentPath)) {
      const basePath = currentPath.replace(/-rfq\/?$/i, "") || `/products/${slug}`;
      window.history.replaceState({}, "", basePath);
    } else if (/\/(rfq|offer)\/?$/i.test(currentPath)) {
      const basePath = currentPath.replace(/\/(rfq|offer)\/?$/i, "") || `/products/${slug}`;
      window.history.replaceState({}, "", basePath);
    } else if (/\/rfq\/[^/]+\/?$/i.test(currentPath)) {
      const targetBase = resolved?.offering?.type === "service"
        ? `/services/${resolved.offering.slug || slug}`
        : `/products/${resolved?.offering?.slug || slug}`;
      window.history.replaceState({}, "", targetBase);
    } else if (hasRfqParam) {
      currentSearch.delete("rfq");
      currentSearch.delete("modal");
      currentSearch.delete("action");
      currentSearch.delete("mode");
      const qs = currentSearch.toString();
      window.history.replaceState({}, "", qs ? `${currentPath}?${qs}` : currentPath);
    }
  };

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [slug]);

  useEffect(() => {
    let isMounted = true;
    const syncRes = resolveCanonicalOffering(slug, sectorCityHint, effectiveCompanyHint);
    if (syncRes) {
      setResolved(syncRes);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    resolveCanonicalOfferingAsync(slug, sectorCityHint, effectiveCompanyHint)
      .then((asyncRes) => {
        if (isMounted) {
          setResolved(asyncRes);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          console.warn("[OfferingStandalonePage] Async resolution error:", err);
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [slug, sectorCityHint, effectiveCompanyHint]);

  // Record workspace view & inject structured JSON-LD
  useEffect(() => {
    if (!resolved) return;
    const { offering, parentCompany, canonicalUrl } = resolved;

    // Document Title
    const companyDisplayName =
      parentCompany.displayName || (parentCompany as any).name || parentCompany.legalName || "MarineWorld";
    document.title = `${offering.name} — ${companyDisplayName} | MarineWorld`;

    // If this is a passive (Inventory URL / Link-Only) offering, normalize the browser URL
    // to its globally unique Digital ID route (/{port}/yacht-id/{digitalId}) so slug collisions never occur
    // (Skip while opened via an independent /rfq or /offer URL so the direct RFQ link stays intact)
    if (isPassiveOffering(offering) && typeof window !== "undefined") {
      const vesselInfo = resolveVesselDigitalIdInfo(offering, parentCompany);
      const currentPath = window.location.pathname;
      if (
        !initialModal &&
        !/-rfq\/?$/i.test(currentPath) &&
        !/\/(rfq|offer)(\/|$)/i.test(currentPath) &&
        !currentPath.includes(vesselInfo.digitalId) &&
        !/\/(digital-id|yacht-id|vessel-id|id)\//i.test(currentPath)
      ) {
        window.history.replaceState({}, "", vesselInfo.routePath);
      }
    }

    // Record view in personal workspace
    const session = getCurrentAuthSession();
    if (session && session.uid) {
      if (offering.type === "product") {
        recordProductView(
          session.uid,
          parentCompany.id,
          offering.id,
          offering.name,
          parentCompany.businessId
        );
      } else {
        recordServiceView(
          session.uid,
          parentCompany.id,
          offering.id,
          offering.name,
          parentCompany.businessId
        );
      }
    }

    // Inject structured SEO schema
    if (offering.type === "product") {
      const schema = buildProductSchema(
        offering as any,
        parentCompany as any
      );
      injectJsonLd(schema);
    } else if (offering.type === "service") {
      const schema = buildServiceSchema(
        offering as any,
        parentCompany as any
      );
      injectJsonLd(schema);
    }
  }, [resolved]);

  const allOfferingMedia: OfferingMediaItem[] = useMemo(() => {
    if (!resolved?.offering) return [];
    const off = resolved.offering;
    const list: OfferingMediaItem[] = [];
    const customMedia =
      off.mediaReferences && off.mediaReferences.length > 0
        ? off.mediaReferences
        : off.media && off.media.length > 0
        ? off.media
        : [];

    customMedia.forEach((m) => {
      if (m && m.url && !list.some((item) => item.url === m.url)) {
        list.push(m);
      }
    });

    if (hasActiveBlueprint(off) && off.technicalBlueprint?.drawings && off.technicalBlueprint.drawings.length > 0) {
      off.technicalBlueprint.drawings.forEach((d) => {
        const dwgUrl = d.previewImages && d.previewImages.length > 0 ? d.previewImages[0] : d.fileUrl;
        if (dwgUrl && !list.some((item) => item.url === dwgUrl)) {
          list.push({
            id: d.id,
            url: dwgUrl,
            title: d.label || `${off.name} — Technical Drawing`,
            type: "drawing",
          });
        }
      });
    }

    const primaryImg = (off as any).coverImage || (off as any).primaryImage;
    if (primaryImg && !list.some((item) => item.url === primaryImg)) {
      list.unshift({
        id: "primary-cover-img",
        url: primaryImg,
        title: `${off.name} — Cover Visual`,
        type: "cover",
      });
    }

    return list;
  }, [resolved?.offering]);

  // Loading State
  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col font-sans text-graphite">
        <header className="bg-white border-b border-line px-6 py-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <a href="/" className="flex items-center gap-2 text-sm font-bold text-graphite hover:text-royal transition">
              <Home className="w-4 h-4 text-royal" />
              <span>MarineWorld Ecosystem</span>
            </a>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-xl border border-line p-8 text-center space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-full bg-royal/10 text-royal flex items-center justify-center mx-auto animate-pulse">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-base font-bold text-graphite">Loading Maritime Offering Record</h1>
              <p className="text-xs text-stone mt-1">
                Synchronizing <code className="font-mono font-semibold text-royal">{slug}</code> from sovereign registry...
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 404 / Unresolved State
  if (!resolved) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col font-sans text-graphite">
        <header className="bg-white border-b border-line px-6 py-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <a href="/" className="flex items-center gap-2 text-sm font-bold text-graphite hover:text-royal transition">
              <Home className="w-4 h-4 text-royal" />
              <span>MarineWorld Ecosystem</span>
            </a>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-xl border border-line p-8 text-center space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-graphite">Offering Record Not Found</h1>
              <p className="text-xs text-stone mt-1">
                The identifier <code className="font-mono font-semibold text-royal">{slug}</code> is not registered in the sovereign maritime registry or may be archived.
              </p>
            </div>
            <div className="pt-2">
              <a
                href="/"
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-royal text-white text-xs font-bold hover:bg-blue-700 transition shadow-xs"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Ecosystem</span>
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const { offering, parentCompany, canonicalUrl, sectorCity, industryDomain } = resolved;
  const companyDisplayName =
    parentCompany.displayName || (parentCompany as any).name || parentCompany.legalName || "MarineWorld Enterprise";
  const companySlug = (parentCompany as any).slug || parentCompany.id;

  return (
    <div className="min-h-screen bg-canvas flex flex-col font-sans text-graphite antialiased">
      {/* Global Navigation & Breadcrumb Bar */}
      <nav className="bg-white border-b border-line sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
          {/* Mobile Back & Compact Context (Small screens only) */}
          <div className="flex sm:hidden items-center gap-2 min-w-0 flex-1">
            <a
              href={`/companies/${companySlug}`}
              className="inline-flex items-center gap-1 text-xs font-bold text-graphite hover:text-royal transition truncate"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-royal shrink-0" />
              <span className="truncate max-w-[140px]">{companyDisplayName}</span>
            </a>
            <span className="text-slate-300">/</span>
            <span className="text-[11px] font-medium text-stone truncate max-w-[120px]">
              {offering.name}
            </span>
          </div>

          {/* Desktop Breadcrumbs (Tablets and larger) */}
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-sans font-bold uppercase tracking-wider text-stone truncate">
            <a href="/" className="text-stone hover:text-royal transition flex items-center gap-1">
              <Home className="w-3.5 h-3.5 text-royal" />
              <span>MarineWorld</span>
            </a>
            <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
            <a
              href={`/cities/${sectorCity || "shipyard"}`}
              className="text-stone hover:text-royal transition uppercase truncate"
            >
              {sectorCity || "Shipyard"}.city
            </a>
            <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
            <a
              href={`/companies/${companySlug}`}
              className="text-stone hover:text-royal transition truncate max-w-[160px]"
            >
              {companyDisplayName}
            </a>
            <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
            <span className="text-graphite font-bold normal-case tracking-normal text-[12px] truncate max-w-[240px]">
              {offering.name}
            </span>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a
              href={`/companies/${companySlug}`}
              className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg border border-line bg-canvas hover:bg-white text-[11px] sm:text-xs font-semibold text-graphite transition flex items-center gap-1 sm:gap-1.5"
              title="Company Profile"
            >
              <Building className="w-3.5 h-3.5 text-royal" />
              <span className="hidden sm:inline">Company Profile</span>
              <span className="sm:hidden">Company</span>
            </a>
            <a
              href="/workspace"
              id="btn-nav-my-marineworld"
              className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg bg-royal hover:bg-royal-dark text-white text-[11px] sm:text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1"
            >
              <span className="hidden sm:inline">MY MARINEWORLD</span>
              <span className="sm:hidden">Workspace</span>
            </a>
          </div>
        </div>
      </nav>

      {/* 1. ENTITY HEADER */}
      <OfferingEntityHeader
        offering={offering}
        parentCompany={parentCompany}
        canonicalUrl={canonicalUrl}
        onOpenShare={() => setIsShareOpen(true)}
        onRequestOffer={handleOpenOfferModal}
        onOpenRFQ={handleOpenRfqModal}
      />

      {/* Main Structural Body */}
      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8 flex-1">
        {/* 2. HERO / MEDIA AREA */}
        <OfferingMediaHero
          offering={offering}
          onOpenLightbox={(media) => setActiveLightboxMedia(media)}
        />

        {/* 6. DEDICATED AI ADVISOR (CORE DIFFERENTIATOR - PROMINENTLY POSITIONED) */}
        <OfferingAIAdvisorPanel
          offering={offering}
          parentCompany={parentCompany}
          onRequestOffer={handleOpenOfferModal}
          onOpenRFQ={handleOpenRfqModal}
          onConnectCompany={() => setIsConnectOpen(true)}
        />

        {/* 3. EXECUTIVE SUMMARY */}
        <OfferingExecutiveSummary offering={offering} />

        {/* 4. TECHNICAL RECORD & SPECIFICATIONS */}
        <OfferingTechnicalRecord offering={offering} />

        {/* 5. AUTHORIZED DOCUMENTS & ATTACHMENTS */}
        <OfferingDocumentsSection
          offering={offering}
          onViewDocument={(doc) => setActiveViewerDoc(doc)}
        />

        {/* 7. INSTITUTIONAL COMMERCIAL ACTIONS & TERMS */}
        <OfferingCommercialBar
          offering={offering}
          parentCompany={parentCompany}
          onRequestOffer={handleOpenOfferModal}
          onOpenRFQ={handleOpenRfqModal}
          onConnectCompany={() => setIsConnectOpen(true)}
          onOpenShare={() => setIsShareOpen(true)}
        />

        {/* 8. PARENT COMPANY CONTEXT */}
        <OfferingParentCompanyBox
          parentCompany={parentCompany}
          sectorCity={sectorCity}
          onConnectCompany={() => setIsConnectOpen(true)}
        />
      </main>

      {/* Institutional Footer */}
      <footer className="bg-white border-t border-line mt-12 py-8 px-4 sm:px-6 lg:px-8 font-sans">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-sans text-stone">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-graphite">MarineWorld.City</span>
            <span>&bull;</span>
            <a
              href="https://uphi.cloud"
              target="_blank"
              rel="noopener noreferrer"
              className="text-stone hover:text-graphite font-sans transition-colors"
            >
              <span className="font-bold text-graphite">UPhi.Cloud</span> — AI-Native Industry & Enterprise Platform
            </a>
          </div>
          <div className="flex items-center gap-4">
            <span>CANONICAL: {canonicalUrl.replace("https://", "")}</span>
            <span>&bull;</span>
            <span className="text-emerald-700 font-semibold">STATUS: VERIFIED LIVE</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <RequestOfferModal
        isOpen={isRequestOfferOpen}
        onClose={() => {
          setIsRequestOfferOpen(false);
          cleanRfqUrlOnClose();
        }}
        offering={offering}
        parentCompany={parentCompany}
      />

      <CommercialRFQModal
        isOpen={isRFQOpen}
        onClose={() => {
          setIsRFQOpen(false);
          cleanRfqUrlOnClose();
        }}
        offering={offering}
        parentCompany={parentCompany}
      />

      <DocumentViewerModal
        isOpen={!!activeViewerDoc}
        onClose={() => setActiveViewerDoc(null)}
        document={activeViewerDoc}
        offeringName={offering.name}
      />

      <MediaLightboxModal
        isOpen={!!activeLightboxMedia}
        onClose={() => setActiveLightboxMedia(null)}
        activeMedia={activeLightboxMedia}
        mediaList={allOfferingMedia}
        offeringName={offering.name}
      />

      <ShareOfferingModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        offering={offering}
        canonicalUrl={
          isPassiveOffering(offering)
            ? `${typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}${resolveVesselDigitalIdInfo(offering, parentCompany).routePath}`
            : canonicalUrl
        }
      />

      <CompanyConnectPortalModal
        isOpen={isConnectOpen}
        onClose={() => setIsConnectOpen(false)}
        company={parentCompany as any}
      />
    </div>
  );
}
