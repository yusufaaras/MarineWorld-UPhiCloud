import { useState, useEffect } from "react";
import type { CompanyProfile, SectorCity, IndustryDomainEntity, SectorConfig } from "@/lib/types";
import { getCompanyProductBySlug, getCompanyServiceBySlug } from "@/lib/registry";
import { CompanySovereignHeader } from "./CompanySovereignHeader";
import { CompanySolutionsModule } from "./CompanySolutionsModule";
import { CompanyDashboardView } from "./CompanyDashboardView";
import { CompanyConnectPortalModal } from "./CompanyConnectPortalModal";
import { CommercialInquiryModal } from "./CommercialInquiryModal";
import { ShareProtocolModal } from "./ShareProtocolModal";
import { CompanyBusinessTwinAIModal } from "./CompanyBusinessTwinAIModal";
import {
  CompanyPresenceModule,
  CompanyConnectModule,
  CompanyBusinessTwinModule,
  CompanyCorporateModule,
} from "./CompanyModules";
import { DigiContainer } from "@/components/digione/primitives";
import { resolveMarineWorldCompanyDigitalId, buildCanonicalCompanyUrl } from "@/lib/services/companyIdentityService";
import {
  CheckCircle2,
  Lock,
  Globe2,
  LayoutDashboard,
  Package,
  Cpu,
  Link2,
  Share2,
} from "lucide-react";

export function CompanyOperatingShell({
  company,
  primaryCity,
  parentDomain,
  config,
  activeModule = "company",
  selectedProductSlug,
  selectedServiceSlug,
  initialOpenRfq = false,
  initialRfqMode = "OFFICIAL_OFFER",
  initialOpenContacts = false,
  onSelectModule,
  onSelectProduct,
  onSelectService,
}: {
  company: CompanyProfile;
  primaryCity?: SectorCity;
  parentDomain?: IndustryDomainEntity;
  config?: SectorConfig;
  activeModule?: string;
  selectedProductSlug?: string;
  selectedServiceSlug?: string;
  initialOpenRfq?: boolean;
  initialRfqMode?: "INQUIRY" | "OFFICIAL_OFFER";
  initialOpenContacts?: boolean;
  onSelectModule: (moduleSlug: string) => void;
  onSelectProduct?: (productSlug: string | undefined) => void;
  onSelectService?: (serviceSlug: string | undefined) => void;
}) {
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(initialOpenContacts);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isTwinModalOpen, setIsTwinModalOpen] = useState(false);
  const [isCompanyRfqModalOpen, setIsCompanyRfqModalOpen] = useState(initialOpenRfq);

  useEffect(() => {
    if (initialOpenRfq) {
      setIsCompanyRfqModalOpen(true);
    }
  }, [initialOpenRfq, company.id]);

  useEffect(() => {
    if (initialOpenContacts) {
      setIsConnectModalOpen(true);
    }
  }, [initialOpenContacts, company.id]);

  const handleOpenConnectModal = () => {
    setIsConnectModalOpen(true);
    if (typeof window !== "undefined") {
      const targetSlug = company.slug ?? company.id;
      const contactsPath = `/companies/${targetSlug}/contacts`;
      if (!/\/(contacts|connects)\/?$/i.test(window.location.pathname)) {
        window.history.pushState({}, "", contactsPath);
      }
    }
  };

  const handleCloseConnectModal = () => {
    setIsConnectModalOpen(false);
    if (typeof window !== "undefined") {
      const currentPath = window.location.pathname;
      const currentSearch = new URLSearchParams(window.location.search);
      const hasContactsParam =
        currentSearch.has("contacts") ||
        currentSearch.get("modal") === "contacts" ||
        currentSearch.get("modal") === "connect";
      if (/\/(contacts|connects)\/?$/i.test(currentPath)) {
        const basePath =
          currentPath.replace(/\/(contacts|connects)\/?$/i, "") ||
          `/companies/${company.slug ?? company.id}`;
        window.history.replaceState({}, "", basePath);
      } else if (hasContactsParam) {
        currentSearch.delete("contacts");
        currentSearch.delete("modal");
        const qs = currentSearch.toString();
        window.history.replaceState({}, "", qs ? `${currentPath}?${qs}` : currentPath);
      }
    }
  };

  const handleCloseCompanyRfqModal = () => {
    setIsCompanyRfqModalOpen(false);
    if (typeof window !== "undefined") {
      const currentPath = window.location.pathname;
      const currentSearch = new URLSearchParams(window.location.search);
      const hasRfqParam =
        currentSearch.has("rfq") ||
        currentSearch.get("modal") === "rfq" ||
        currentSearch.get("modal") === "offer" ||
        currentSearch.get("action") === "rfq";
      if (/\/(rfq|offer)\/?$/i.test(currentPath)) {
        const basePath = currentPath.replace(/\/(rfq|offer)\/?$/i, "") || `/companies/${company.slug ?? company.id}`;
        window.history.replaceState({}, "", basePath);
      } else if (hasRfqParam) {
        currentSearch.delete("rfq");
        currentSearch.delete("modal");
        currentSearch.delete("action");
        currentSearch.delete("mode");
        const qs = currentSearch.toString();
        window.history.replaceState({}, "", qs ? `${currentPath}?${qs}` : currentPath);
      }
    }
  };

  // Automatically scroll to the top of the workspace whenever activeModule changes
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

  const totalOfferings = (company.offerings?.length ?? 0) ||
    ((company.products?.length ?? 0) + (company.services?.length ?? 0));

  const selectedProduct = selectedProductSlug ? getCompanyProductBySlug(company, selectedProductSlug) : undefined;
  const selectedService = selectedServiceSlug ? getCompanyServiceBySlug(company, selectedServiceSlug) : undefined;

  // Resolve immutable MarineWorld Company Digital ID credential
  const digitalIdInfo = resolveMarineWorldCompanyDigitalId({
    companyIdOrSlug: company.id,
    mwCompanyDigitalId: company.mwCompanyDigitalId,
    businessId: company.businessId,
    companyId6Digit: company.companyId6Digit,
    primaryRegistryCode: company.primaryRegistryCode,
    primarySectorCityId: company.sectorCityIds?.[0] || company.cityIds?.[0] || primaryCity?.id,
  });

  const displayName = company.displayName || company.name || "Enterprise Company";
  const legalName = company.legalName || company.name;
  const isVerified = String(company.verificationStatus || "VERIFIED").toLowerCase().includes("verified");
  const headquartersCity = company.headquartersCity || company.city || "Rotterdam";
  const country = company.country || company.registrationCountry || "Netherlands";

  // Authoritative Canonical Company URL (e.g. https://unabil.shipyard.marineworld.city/)
  const canonicalCompanyUrl = buildCanonicalCompanyUrl(
    company,
    primaryCity?.id || company.primarySectorCityId || company.sectorCityIds?.[0]
  );

  const renderActiveModule = () => {
    switch (activeModule) {
      case "company":
      case "overview":
        return (
          <CompanyDashboardView
            company={company}
            primaryCity={primaryCity}
            parentDomain={parentDomain}
            config={config}
            onSelectModule={onSelectModule}
            onOpenConnectModal={handleOpenConnectModal}
            onOpenTwinModal={() => setIsTwinModalOpen(true)}
            onOpenShareModal={() => setIsShareModalOpen(true)}
          />
        );
      case "offerings":
      case "showroom":
      case "solutions":
      case "products":
      case "services":
        return (
          <CompanySolutionsModule
            company={company}
            initialOfferingSlug={selectedProductSlug || selectedServiceSlug}
            onSelectProduct={onSelectProduct}
            onSelectService={onSelectService}
          />
        );
      case "presence":
      case "sector-city":
      case "network":
        return (
          <CompanyPresenceModule
            company={company}
            primaryCity={primaryCity}
            parentDomain={parentDomain}
            config={config}
          />
        );
      case "identity":
      case "corporate":
      case "governance":
        return (
          <CompanyCorporateModule
            company={company}
            primaryCity={primaryCity}
            parentDomain={parentDomain}
            config={config}
          />
        );
      case "business-twin":
      case "chat":
      case "ai":
        return <CompanyBusinessTwinModule company={company} onSelectModule={onSelectModule} />;
      case "connect":
        return (
          <CompanyConnectModule
            company={company}
            primaryCity={primaryCity}
            parentDomain={parentDomain}
            config={config}
            productSlug={selectedProductSlug}
            serviceSlug={selectedServiceSlug}
          />
        );
      default:
        return (
          <CompanyDashboardView
            company={company}
            primaryCity={primaryCity}
            parentDomain={parentDomain}
            config={config}
            onSelectModule={onSelectModule}
            onOpenConnectModal={handleOpenConnectModal}
            onOpenTwinModal={() => setIsTwinModalOpen(true)}
            onOpenShareModal={() => setIsShareModalOpen(true)}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-canvas pb-24 font-sans overflow-x-clip w-full max-w-full">
      {/* 01. Two-Layer Sovereign Navigation (Platform Chrome + Company Shell with persistent identity strip & tabs) */}
      <CompanySovereignHeader
        company={company}
        primaryCity={primaryCity}
        parentDomain={parentDomain}
        config={config}
        activeModule={activeModule}
        selectedProductName={selectedProduct?.name}
        selectedServiceName={selectedService?.name}
        onSelectModule={onSelectModule}
        offeringsCount={totalOfferings}
        onOpenConnectModal={handleOpenConnectModal}
        onOpenTwinModal={() => setIsTwinModalOpen(true)}
        onOpenShareModal={() => setIsShareModalOpen(true)}
      />

      {/* 02. Main Company Operating Workspace Shell */}
      <div className="py-6 sm:py-8 md:py-10 w-full max-w-full overflow-hidden">
        <DigiContainer className="w-full max-w-full overflow-hidden">
          <main aria-label="Company Active Module" className="w-full">
            {renderActiveModule()}
          </main>
        </DigiContainer>
      </div>

      {/* Real Company Connect Portal Modal / Slide-over Drawer */}
      <CompanyConnectPortalModal
        isOpen={isConnectModalOpen}
        onClose={handleCloseConnectModal}
        company={company}
        primaryCity={primaryCity}
        parentDomain={parentDomain}
      />

      {/* Independent Company-Level Commercial RFQ / Official Offer Modal */}
      <CommercialInquiryModal
        isOpen={isCompanyRfqModalOpen}
        onClose={handleCloseCompanyRfqModal}
        offering={(selectedProduct || selectedService) as any}
        parentCompany={company}
        primaryCity={primaryCity}
        parentDomain={parentDomain}
        initialMode={initialRfqMode}
        onOpenAIAdvisor={() => {
          handleCloseCompanyRfqModal();
          setIsTwinModalOpen(true);
        }}
      />

      {/* Share Modal */}
      <ShareProtocolModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        title={`Share ${displayName}`}
        url={canonicalCompanyUrl}
        description="Anyone with this link can view this company page."
      />

      {/* Autonomous Company Business Twin AI Representative Modal */}
      <CompanyBusinessTwinAIModal
        isOpen={isTwinModalOpen}
        onClose={() => setIsTwinModalOpen(false)}
        company={company}
        onOpenConnectModal={handleOpenConnectModal}
        onSelectModule={onSelectModule}
      />
    </div>
  );
}

