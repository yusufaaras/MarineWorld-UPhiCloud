import { useState, useEffect, useMemo } from "react";
import type { SectorConfig, CompanyEntity, CompanyProfile } from "@/lib/types";
import { PageMetadata } from "@/components/foundation/PageMetadata";
import { CompanyOperatingShell } from "@/components/company/CompanyOperatingShell";
import { EmptyState } from "@/components/foundation/EmptyState";
import { Icon } from "@/components/digione/icons";
import {
  getCompanyBySlug,
  getCompanyParentContext,
  getCompanyProductBySlug,
  getCompanyServiceBySlug,
} from "@/lib/registry";
import {
  getCompanyBySlug as getFirestoreCompanyBySlug,
  getCompanyById as getFirestoreCompanyById,
  getCompanyWithFullDetails,
} from "@/services/companyService";
import { getCompanyRecordSync, saveInMemoryCompany } from "@/lib/repositories/companyRepository";
import { getCurrentAuthSession } from "@/lib/services/securityService";
import {
  recordCompanyView,
  recordProductView,
  recordServiceView,
} from "@/lib/services/personalWorkspaceService";
import { buildCanonicalCompanyUrl } from "@/lib/services/companyIdentityService";
import { buildCanonicalOfferingUrl, fetchCompanyOfferingsAsync } from "@/lib/services/offeringEntityService";
import {
  buildCompanySchema,
  buildProductSchema,
  buildServiceSchema,
  injectJsonLd,
} from "@/lib/services/schemaOrgService";
import {
  getEcosystemOrganizationById,
  getEcosystemOrganizationByIdAsync,
  isInstitutionalOrganization,
  subscribeEcosystemOrganizationsRegistry,
  type EcosystemOrganizationSummary,
} from "@/lib/services/ecosystemOrganizationService";
import { PublicOrganizationProfile } from "@/components/organization/PublicOrganizationProfile";
import { NotFoundPage } from "@/pages/NotFoundPage";

function preloadCompanyCriticalMedia(comp?: CompanyEntity | CompanyProfile | null) {
  if (!comp || typeof window === "undefined") return;
  const urls = new Set<string>();
  const addUrl = (u?: any) => {
    if (typeof u === "string" && u.startsWith("http") && !u.toLowerCase().includes(".pdf")) {
      urls.add(u);
    }
  };
  addUrl((comp as any).logoUrl || (comp as any).logo);
  addUrl((comp as any).coverImage || (comp as any).heroImageUrl);
  const fac = (comp as any).registeredHeadquarters || (comp as any).physicalFacilities?.[0];
  addUrl(fac?.media?.[0]?.url || fac?.media?.[0]?.image);
  const offs = Array.isArray((comp as any).offerings) ? (comp as any).offerings : [];
  offs.slice(0, 6).forEach((o: any) => {
    addUrl(o?.coverImage || o?.primaryImage || o?.imageUrl || o?.mediaReferences?.[0]?.url);
  });
  urls.forEach((url) => {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
  });
}

export function CompanyPage({
  config,
  companySlug,
  initialModule,
  initialProductSlug,
  initialServiceSlug,
  initialOpenRfq = false,
  initialRfqMode = "OFFICIAL_OFFER",
  initialOpenContacts = false,
}: {
  config: SectorConfig;
  companySlug?: string;
  initialModule?: string;
  initialProductSlug?: string;
  initialServiceSlug?: string;
  initialOpenRfq?: boolean;
  initialRfqMode?: "INQUIRY" | "OFFICIAL_OFFER";
  initialOpenContacts?: boolean;
}) {
  const [activeModule, setActiveModule] = useState(initialModule || "overview");
  const [selectedProductSlug, setSelectedProductSlug] = useState<string | undefined>(initialProductSlug);
  const [selectedServiceSlug, setSelectedServiceSlug] = useState<string | undefined>(initialServiceSlug);

  useEffect(() => {
    setActiveModule(initialModule || "overview");
    setSelectedProductSlug(initialProductSlug);
    setSelectedServiceSlug(initialServiceSlug);
  }, [initialModule, initialProductSlug, initialServiceSlug]);

  // Reset scroll position to top whenever activeModule or tab changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      });
    }
  }, [activeModule]);

  // Extract slug from URL if not passed explicitly (strip trailing punctuation like "." from shared links)
  let resolvedSlug = companySlug
    ? companySlug.split("?")[0].split("#")[0].trim().replace(/[.,;:]+$/, "")
    : undefined;
  if (!resolvedSlug && typeof window !== "undefined") {
    const parts = window.location.pathname.split("/").filter(Boolean);
    if ((parts[0] === "company" || parts[0] === "companies") && parts[1]) {
      resolvedSlug = parts[1].split("?")[0].split("#")[0].trim().replace(/[.,;:]+$/, "");
    }
  }

  // Synchronous immediate resolution on frame 0 to avoid ANY loading flash (strictly silent, no listener notifications during render)
  const initialSyncCompany = useMemo<CompanyEntity | null>(() => {
    if (!resolvedSlug) return null;
    const clean = resolvedSlug.toLowerCase().trim();
    if (typeof window !== "undefined" && (window as any).__MW_PRELOADED_COMPANY__) {
      const pre = (window as any).__MW_PRELOADED_COMPANY__;
      if (
        String(pre.slug || "").toLowerCase() === clean ||
        String(pre.id || "").toLowerCase() === clean
      ) {
        saveInMemoryCompany(pre as CompanyEntity, false);
        return pre as CompanyEntity;
      }
    }
    const fromSync = getCompanyRecordSync(resolvedSlug) || getCompanyRecordSync(clean);
    if (fromSync) return fromSync;
    const fromRegistry = getCompanyBySlug(config, resolvedSlug);
    if (fromRegistry) return fromRegistry as unknown as CompanyEntity;
    return null;
  }, [resolvedSlug, config]);

  const [liveCompany, setLiveCompany] = useState<CompanyEntity | null>(initialSyncCompany);
  const [liveInstitutionalOrg, setLiveInstitutionalOrg] = useState<EcosystemOrganizationSummary | null>(
    () => getEcosystemOrganizationById(resolvedSlug || companySlug || "") || null
  );
  const [isLoadingCompany, setIsLoadingCompany] = useState(!initialSyncCompany && Boolean(resolvedSlug));
  const [companyFetchError, setCompanyFetchError] = useState<string | null>(null);

  // Resolve company strictly from verified sources matching THIS exact slug
  // Never display a stale previous company when navigating between different company slugs.
  const cleanResolvedSlug = (resolvedSlug || "").toLowerCase().trim();
  const liveCompanyMatchesSlug = Boolean(
    liveCompany &&
      (!cleanResolvedSlug ||
        String(liveCompany.id || "").toLowerCase() === cleanResolvedSlug ||
        String(liveCompany.slug || "").toLowerCase() === cleanResolvedSlug ||
        String((liveCompany as any).businessId || "").toLowerCase() === cleanResolvedSlug)
  );
  const realCompany =
    (liveCompanyMatchesSlug ? (liveCompany as unknown as CompanyProfile) : undefined) ||
    (resolvedSlug ? (getCompanyRecordSync(resolvedSlug) as unknown as CompanyProfile) : undefined) ||
    (resolvedSlug ? getCompanyBySlug(config, resolvedSlug) : undefined);

  const company = realCompany;

  // Check if target entity is an institutional organization or ecosystem organization
  const institutionalOrg =
    liveInstitutionalOrg || getEcosystemOrganizationById(resolvedSlug || companySlug || "");

  const effectiveIsInstitutional = Boolean(
    (institutionalOrg &&
      institutionalOrg.organizationType &&
      institutionalOrg.organizationType !== "COMPANY") ||
    isInstitutionalOrganization(resolvedSlug || companySlug || "")
  );

  // A commercial company is strictly NOT an ecosystem organization
  const isRealCommercialCompany = Boolean(
    !effectiveIsInstitutional &&
      realCompany &&
      (realCompany.organizationType === "COMPANY" ||
        !["ASSOCIATION", "CHAMBER", "FEDERATION", "INSTITUTION", "PUBLIC_ORGANIZATION", "CLUSTER"].includes(
          String(realCompany.organizationType || "").toUpperCase()
        ))
  );

  const orgData: EcosystemOrganizationSummary | undefined = effectiveIsInstitutional
    ? institutionalOrg
    : undefined;

  useEffect(() => {
    const targetKey = resolvedSlug || companySlug || "";
    if (!targetKey) return;
    if (!isInstitutionalOrganization(targetKey) && !getEcosystemOrganizationById(targetKey)) {
      return;
    }
    const syncFromRegistry = () => {
      const found = getEcosystemOrganizationById(targetKey);
      if (found) setLiveInstitutionalOrg(found);
    };
    syncFromRegistry();
    return subscribeEcosystemOrganizationsRegistry(syncFromRegistry);
  }, [resolvedSlug, companySlug]);

  // Normalize URL to human-readable clean slug if user entered via an ID (e.g. org-1795721183303 -> clean-slug)
  useEffect(() => {
    if (typeof window !== "undefined" && resolvedSlug) {
      const isNumOrOrgId = resolvedSlug.startsWith("org-") || /^\d+$/.test(resolvedSlug);
      if (isNumOrOrgId) {
        const targetCleanSlug = orgData?.slug || liveInstitutionalOrg?.slug || realCompany?.slug;
        if (targetCleanSlug && !targetCleanSlug.startsWith("org-") && !/^\d+$/.test(targetCleanSlug)) {
          const currentPath = window.location.pathname;
          const newPath = currentPath.replace(new RegExp(`/companies/${resolvedSlug}\\b`), `/companies/${targetCleanSlug}`);
          if (newPath !== currentPath) {
            window.history.replaceState(null, "", `${newPath}${window.location.search || ""}${window.location.hash || ""}`);
          }
        }
      }
    }
  }, [resolvedSlug, orgData?.slug, liveInstitutionalOrg?.slug, realCompany?.slug]);

  // Asynchronously resolve company from Firestore in parallel with fast first-frame hydration
  useEffect(() => {
    let isMounted = true;
    if (!resolvedSlug) {
      setIsLoadingCompany(false);
      return;
    }

    if (initialSyncCompany) {
      preloadCompanyCriticalMedia(initialSyncCompany);
    }

    async function loadCompany() {
      if (!liveCompany && !initialSyncCompany) {
        setIsLoadingCompany(true);
      }
      setCompanyFetchError(null);
      try {
        const shouldCheckEcosystemOrg =
          isInstitutionalOrganization(resolvedSlug) ||
          Boolean(getEcosystemOrganizationById(resolvedSlug!));

        const [asyncOrg, found] = await Promise.all([
          shouldCheckEcosystemOrg
            ? getEcosystemOrganizationByIdAsync(resolvedSlug!).catch(() => null)
            : Promise.resolve(null),
          getCompanyWithFullDetails(resolvedSlug!, (fastComp) => {
            if (isMounted && fastComp) {
              setLiveCompany(fastComp);
              saveInMemoryCompany(fastComp);
              setIsLoadingCompany(false);
              preloadCompanyCriticalMedia(fastComp);
            }
          }),
        ]);

        if (isMounted && asyncOrg) {
          setLiveInstitutionalOrg(asyncOrg);
        }
        if (isMounted && found) {
          setLiveCompany(found);
          saveInMemoryCompany(found);
          preloadCompanyCriticalMedia(found);
          fetchCompanyOfferingsAsync(found.id).catch(() => {});
        }
      } catch (err: any) {
        if (isMounted) {
          console.warn("[CompanyPage] Firestore company fetch fallback:", err);
          setCompanyFetchError(err?.message || "Failed to load live company data.");
        }
      } finally {
        if (isMounted) setIsLoadingCompany(false);
      }
    }

    loadCompany();

    return () => {
      isMounted = false;
    };
  }, [resolvedSlug]);

  // Record personal visitor view activity (unconditional hook)
  useEffect(() => {
    if (effectiveIsInstitutional || !company) return;
    const session = getCurrentAuthSession();
    if (!session || !session.uid) return;

    if (selectedProductSlug) {
      const prod = getCompanyProductBySlug(company, selectedProductSlug);
      if (prod) {
        recordProductView(session.uid, company.id, prod.id, prod.name, company.businessId);
      }
    } else if (selectedServiceSlug) {
      const serv = getCompanyServiceBySlug(company, selectedServiceSlug);
      if (serv) {
        recordServiceView(session.uid, company.id, serv.id, serv.name, company.businessId);
      }
    } else {
      recordCompanyView(session.uid, company.id, company.displayName || company.name || company.legalName || "Company", company.businessId);
    }
  }, [company?.id, selectedProductSlug, selectedServiceSlug, effectiveIsInstitutional]);

  // Resolve parent context (Primary Sector City & Industry Domain)
  const { primaryCity, parentDomain } = company
    ? getCompanyParentContext(config, company)
    : { primaryCity: undefined, parentDomain: undefined };

  const selectedProduct = company && selectedProductSlug ? getCompanyProductBySlug(company, selectedProductSlug) : undefined;
  const selectedService = company && selectedServiceSlug ? getCompanyServiceBySlug(company, selectedServiceSlug) : undefined;
  const canonicalSectorCity = primaryCity?.id || company?.primarySectorCityId || company?.sectorCityIds?.[0] || "shipyard";

  // Runtime JSON-LD Schema injection for external AI & machine discoverability (unconditional hook)
  useEffect(() => {
    if (effectiveIsInstitutional || !realCompany) return;
    const existingScript = typeof document !== "undefined" ? document.getElementById("schema-org-jsonld") : null;
    if (existingScript && existingScript.textContent && existingScript.textContent.length > 1500 && !selectedProduct && !selectedService) {
      // Preserve rich pre-rendered A-to-Z Schema.org JSON-LD graph if already present for this company
      if (existingScript.textContent.includes(realCompany.slug || realCompany.id)) {
        return;
      }
    }
    if (selectedProduct) {
      injectJsonLd(buildProductSchema(selectedProduct as any, realCompany as unknown as CompanyEntity), "schema-org-jsonld");
    } else if (selectedService) {
      injectJsonLd(buildServiceSchema(selectedService as any, realCompany as unknown as CompanyEntity), "schema-org-jsonld");
    } else {
      injectJsonLd(
        buildCompanySchema(
          realCompany as unknown as CompanyEntity,
          undefined,
          ((realCompany as any).offerings || realCompany.products) as any,
          realCompany.services as any
        ),
        "schema-org-jsonld"
      );
    }
  }, [realCompany, selectedProduct, selectedService, canonicalSectorCity, effectiveIsInstitutional]);

  // Redirect URL to /404 once loading completes and company is confirmed non-existent
  useEffect(() => {
    if (!isLoadingCompany && !company && !effectiveIsInstitutional && typeof window !== "undefined") {
      if (window.location.pathname !== "/404") {
        window.history.replaceState(
          { from: window.location.pathname, requestedSlug: resolvedSlug || companySlug },
          "",
          "/404"
        );
      }
    }
  }, [isLoadingCompany, company, effectiveIsInstitutional, resolvedSlug, companySlug]);

  // Institutional check
  if (effectiveIsInstitutional && orgData) {
    return (
      <PublicOrganizationProfile
        organization={orgData}
        config={config}
        initialTab={initialModule || "members"}
      />
    );
  }

  // Smooth matching skeleton shell ONLY if company data is truly not available yet
  if (isLoadingCompany && !company) {
    const formattedName = resolvedSlug
      ? resolvedSlug.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())
      : "Maritime Enterprise";
    return (
      <div className="min-h-screen bg-canvas font-sans text-graphite overflow-x-clip w-full max-w-full">
        <PageMetadata
          title={`${formattedName} | MarineWorld.City`}
          description={`Verified maritime enterprise operating environment for ${formattedName}.`}
        />
        <div className="border-b border-slate-200/80 bg-slate-50/95 h-10 sm:h-11" />
        <div className="border-b border-line bg-canvas">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-5">
            <div className="rounded-2xl border border-line bg-white p-4 sm:p-5 md:p-6 shadow-xs">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-slate-100 animate-pulse shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-6 w-48 bg-slate-100 rounded animate-pulse" />
                  <div className="h-4 w-64 bg-slate-50 rounded animate-pulse" />
                </div>
              </div>
            </div>
            <div className="h-11 pt-2" />
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="h-48 rounded-2xl bg-white border border-line p-6 animate-pulse" />
            <div className="h-48 rounded-2xl bg-white border border-line p-6 animate-pulse" />
            <div className="h-48 rounded-2xl bg-white border border-line p-6 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!company) {
    return (
      <NotFoundPage
        requestedSlug={resolvedSlug || companySlug}
        entityType="company"
      />
    );
  }

  const handleSelectModule = (moduleSlug: string) => {
    setActiveModule(moduleSlug);
    if (moduleSlug !== "products") {
      setSelectedProductSlug(undefined);
    }
    if (moduleSlug !== "services") {
      setSelectedServiceSlug(undefined);
    }
    const newPath = `/companies/${company.slug ?? company.id}/${moduleSlug}`;
    window.history.pushState({}, "", newPath);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      });
    }
  };

  const handleSelectProduct = (productSlug: string | undefined) => {
    setSelectedProductSlug(productSlug);
    const companyBase = `/companies/${company.slug ?? company.id}/products`;
    const newPath = productSlug ? `${companyBase}/${productSlug}` : companyBase;
    window.history.pushState({}, "", newPath);
  };

  const handleSelectService = (serviceSlug: string | undefined) => {
    setSelectedServiceSlug(serviceSlug);
    const companyBase = `/companies/${company.slug ?? company.id}/services`;
    const newPath = serviceSlug ? `${companyBase}/${serviceSlug}` : companyBase;
    window.history.pushState({}, "", newPath);
  };

  const companyName =
    company.displayName ||
    company.name ||
    (company as any).brandName ||
    company.legalName ||
    (resolvedSlug ? resolvedSlug.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()) : "Company");

  const cityDomain = primaryCity?.domain || (company.primarySectorCityId ? `${company.primarySectorCityId.toUpperCase()}.CITY` : "SECTOR CITY");
  const isProducts = activeModule === "products";
  const isServices = activeModule === "services";
  const isConnect = activeModule === "connect";
  const isPresence = activeModule === "presence";
  const isCorporate = activeModule === "corporate";
  const isGovernance = activeModule === "governance";

  const pageTitle = selectedProduct
    ? `${selectedProduct.name} | ${companyName} Products | MarineWorld.City`
    : selectedService
    ? `${selectedService.name} — ${companyName} | MarineWorld.City`
    : isConnect
    ? `${companyName} — Connect | MarineWorld.City`
    : isProducts
    ? `${companyName} — Products Catalog | MarineWorld.City`
    : isServices
    ? `${companyName} — Services | MarineWorld.City`
    : isGovernance
    ? `${companyName} — Governance | MarineWorld.City`
    : isCorporate
    ? `${companyName} — Corporate | MarineWorld.City`
    : isPresence
    ? `${companyName} — Presence | MarineWorld.City`
    : `${companyName} | ${cityDomain} | MarineWorld.City`;

  const pageDescription = selectedProduct
    ? `${selectedProduct.shortDescription} — Product specifications and data sheets from ${companyName}.`
    : selectedService
    ? `${selectedService.shortDescription} — Service specifications and capabilities from ${companyName}.`
    : isConnect
    ? `Initiate verified business interaction, technical RFQ routing, or formal connection requests with ${companyName}.`
    : isProducts
    ? `Canonical product catalog and technical specifications for ${companyName} within MarineWorld.City.`
    : isServices
    ? `Explore the services provided by ${companyName} within MarineWorld.City.`
    : isGovernance
    ? `Verification, trust, security and data governance records for ${companyName} within MarineWorld.City.`
    : isCorporate
    ? `The structured corporate identity and business profile for ${companyName} within MarineWorld.City.`
    : isPresence
    ? `Network presence and operational node mapping for ${companyName} across MarineWorld Sector Cities.`
    : `${companyName} — ${company.industry || "Marine & Maritime"} operating environment within ${cityDomain}.`;

  const companyCanonicalUrl = buildCanonicalCompanyUrl(company, canonicalSectorCity);

  const canonicalUrl = selectedProduct
    ? buildCanonicalOfferingUrl(selectedProduct.slug || selectedProduct.id || "product", company.slug || company.id || "company", canonicalSectorCity)
    : selectedService
    ? buildCanonicalOfferingUrl(selectedService.slug || selectedService.id || "service", company.slug || company.id || "company", canonicalSectorCity)
    : companyCanonicalUrl;

  return (
    <div className="min-h-screen bg-canvas font-sans text-graphite overflow-x-clip w-full max-w-full">
      <PageMetadata
        title={pageTitle}
        description={pageDescription}
        canonicalUrl={canonicalUrl}
      />
      <CompanyOperatingShell
        company={company}
        primaryCity={primaryCity}
        parentDomain={parentDomain}
        config={config}
        activeModule={activeModule}
        selectedProductSlug={selectedProductSlug}
        selectedServiceSlug={selectedServiceSlug}
        initialOpenRfq={initialOpenRfq}
        initialRfqMode={initialRfqMode}
        initialOpenContacts={initialOpenContacts}
        onSelectModule={handleSelectModule}
        onSelectProduct={handleSelectProduct}
        onSelectService={handleSelectService}
      />
    </div>
  );
}
