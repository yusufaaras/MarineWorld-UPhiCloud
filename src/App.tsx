import { useEffect, useState } from "react";
import { marineSector as MARITIME_CONFIG } from "@/lib/sectors/marine";
import { LandingPage } from "@/pages/LandingPage";
import { PropertyGovernancePage } from "@/pages/PropertyGovernancePage";
import { ExplorePage } from "@/pages/ExplorePage";
import { SectorCitiesPage } from "@/pages/SectorCitiesPage";
import { IndustryDomainsPage } from "@/pages/IndustryDomainsPage";
import { IndustryDomainPage } from "@/pages/IndustryDomainPage";
import { SectorCityDirectoryPage } from "@/pages/SectorCityDirectoryPage";
import { SectorCityEntrancePage } from "@/pages/SectorCityEntrancePage";
import { SectorCityDetailsPage } from "@/pages/SectorCityDetailsPage";
import { CompanyPage } from "@/pages/CompanyPage";
import { CompanyOnboardingPage } from "@/pages/CompanyOnboardingPage";
import { CompanyStudioShell } from "@/components/studio/CompanyStudioShell";
import { LoginPage } from "@/pages/LoginPage";
import { PersonalLoginPage } from "@/pages/PersonalLoginPage";
import { PersonalWorkspacePage } from "@/pages/PersonalWorkspacePage";
import { AccessGatewayPage } from "@/pages/AccessGatewayPage";
import { EcosystemOrganizationPage } from "@/pages/EcosystemOrganizationPage";
import { AccessContextBar } from "@/components/foundation/AccessContextBar";
import { CityEntrancePrototype } from "@/pages/CityEntrancePrototype";
import { FlagshipPropertyPage } from "@/pages/FlagshipPropertyPage";
import { MarineWorldCommercialConsolePage } from "@/pages/MarineWorldCommercialConsolePage";
import { MarineWorldBillingPage } from "@/pages/MarineWorldBillingPage";
import { OfferingStandalonePage } from "@/pages/OfferingStandalonePage";
import { DigitalIdResolverPage } from "@/pages/DigitalIdResolverPage";
import { BillingSubView } from "@/components/studio/CompanyStudioBillingView";
import { CompaniesDirectoryPage } from "@/pages/CompaniesDirectoryPage";
import { InstitutionalLegalPage, type LegalDocTab } from "@/pages/InstitutionalLegalPage";
import { GettingStartedPage } from "@/pages/GettingStartedPage";
import { CookieConsentBanner } from "@/components/foundation/CookieConsentBanner";
import { PublicOrganizationProfile } from "@/components/organization/PublicOrganizationProfile";
import { EmailStudioPage } from "@/pages/EmailStudioPage";
import { PersonalizedCompanyIntroPage } from "@/pages/PersonalizedCompanyIntroPage";
import { HelpCenterPage } from "@/pages/HelpCenterPage";
import { ClaimCompanyPage } from "@/pages/ClaimCompanyPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import {
  getEcosystemOrganizationById,
  getEcosystemSessionToken,
  isInstitutionalOrganization,
  resolveRegionalDigitalCity,
  resolveValidMarineSectorCitySlug,
  subscribeEcosystemOrganizationsRegistry,
} from "@/lib/services/ecosystemOrganizationService";
import { getCompanyRecordSync } from "@/lib/repositories/companyRepository";

import { getCurrentAuthSession } from "@/lib/services/securityService";
import { isCompanyAccount, isEcosystemAccount } from "@/lib/services/accessContextService";

export default function App() {
  const [rawPath, setRawPath] = useState(() => window.location.pathname);
  const path = rawPath.split("?")[0].split("#")[0] || "/";
  const setPath = (nextPath: string) => {
    setRawPath((nextPath || "/").split("?")[0].split("#")[0] || "/");
  };
  const [, setOrgRegistryTick] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [path]);

  useEffect(() => {
    return subscribeEcosystemOrganizationsRegistry(() => {
      setOrgRegistryTick((t) => t + 1);
    });
  }, []);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPopState);

    // Intercept client-side link clicks for seamless SPA routing
    const handleLinkClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest("a");
      if (!target) return;
      const href = target.getAttribute("href");

      // Never intercept download links, API endpoints, new-tab targets, or external schemes
      if (
        !href ||
        target.hasAttribute("download") ||
        target.getAttribute("target") === "_blank" ||
        href.startsWith("/api/") ||
        href.startsWith("blob:") ||
        href.startsWith("data:")
      ) {
        return;
      }

      // Internal routing intercept for links starting with /
      if (href.startsWith("/") && !href.startsWith("//")) {
        e.preventDefault();
        try {
          const url = new URL(href, window.location.origin);
          window.history.pushState({}, "", href);
          setPath(url.pathname);
          if (url.hash) {
            const el = document.querySelector(url.hash);
            if (el) {
              el.scrollIntoView({ behavior: "smooth" });
              return;
            }
          }
          window.scrollTo({ top: 0, behavior: "smooth" });
        } catch {
          window.history.pushState({}, "", href);
          setPath(href);
        }
      }
    };

    document.addEventListener("click", handleLinkClick);
    return () => {
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("click", handleLinkClick);
    };
  }, []);

  const config = MARITIME_CONFIG;

  const renderContent = () => {
    // Canonical clean route path without trailing slashes and query strings
    const cleanRoutePath = path.split("?")[0].replace(/\/$/, "");
    const trimmedRoutePath = cleanRoutePath;
    const urlSearchParams = new URLSearchParams(window.location.search);
    const queryModeParam = (urlSearchParams.get("mode") || "").toLowerCase();
    const resolvedRfqMode: "INQUIRY" | "OFFICIAL_OFFER" =
      queryModeParam === "inquiry" ? "INQUIRY" : "OFFICIAL_OFFER";
    const queryModalParam = (
      urlSearchParams.get("modal") ||
      urlSearchParams.get("action") ||
      ""
    ).toLowerCase();
    const hasQueryRfqIntent =
      urlSearchParams.has("rfq") ||
      queryModalParam === "rfq" ||
      queryModalParam === "offer" ||
      queryModalParam === "official-offer" ||
      queryModalParam === "inquiry";
    const hasQueryContactsIntent =
      urlSearchParams.has("contacts") ||
      urlSearchParams.has("connects") ||
      queryModalParam === "contacts" ||
      queryModalParam === "connects" ||
      queryModalParam === "connect";
    const resolvedQueryOfferingModal: "rfq" | "offer" | "inquiry" | "connect" | undefined =
      urlSearchParams.has("rfq") ||
      queryModalParam === "rfq" ||
      queryModalParam === "offer" ||
      queryModalParam === "official-offer"
        ? queryModeParam === "inquiry"
          ? "inquiry"
          : "rfq"
        : queryModalParam === "inquiry"
        ? "inquiry"
        : queryModalParam === "connect"
        ? "connect"
        : undefined;

    // Never render client-side SPA fallback for native /api endpoints
    if (path.startsWith("/api/")) {
      window.location.replace(window.location.href);
      return null;
    }

    // Check if user is a company user attempting to visit visitor/personal workspace routes
    if (
      path.startsWith("/workspace") ||
      path.startsWith("/visitor") ||
      path === "/saved/companies" ||
      path === "/saved/products" ||
      path === "/saved/services" ||
      path === "/workspace/inquiries" ||
      path === "/inquiries" ||
      path === "/collections" ||
      path === "/workspace/collections" ||
      path === "/activity" ||
      path === "/workspace/activity" ||
      path === "/account"
    ) {
      const currentAuth = getCurrentAuthSession();
      if (currentAuth.uid && isEcosystemAccount(currentAuth)) {
        window.history.replaceState({}, "", "/ecosystem/dashboard");
        setPath("/ecosystem/dashboard");
        return null;
      }
      if (currentAuth.uid && isCompanyAccount(currentAuth)) {
        window.history.replaceState({}, "", "/studio");
        setPath("/studio");
        return null;
      }
    }
    // UNIVERSAL INDEPENDENT DIGITAL ID ROUTE: /digital-id/{mw-XXXXXX-XXXXX} (Primary clean format)
    const lowerCleanPath = decodeURIComponent(cleanRoutePath).toLowerCase();
    if (
      lowerCleanPath.startsWith("/digital-id/") ||
      lowerCleanPath.startsWith("/digital id/")
    ) {
      const parts = decodeURIComponent(cleanRoutePath).split("/").filter(Boolean);
      const digitalIdParam = parts[1];
      if (digitalIdParam) {
        return (
          <DigitalIdResolverPage
            config={config}
            digitalId={digitalIdParam}
            onNavigate={(newPath) => {
              window.history.pushState({}, "", newPath);
              setPath(newPath);
            }}
          />
        );
      }
    }

    // HIERARCHICAL REGIONAL DIGITAL CITY & 3-TIER ECOSYSTEM ROUTES:
    //  Layer 1 (Public):          /{port}                             -> Regional Digital Marine City Hub
    //  Tier 1 (Public Portal):    /{port}/yacht-id (or /vessel-id)    -> YACHT ID | {PORT} (IDENTITY.CITY)
    //  Tier 1 (Secret / URL):     /{port}/yacht-id/{mw-XXXXXX-XXXXX}  -> Sealed OKF Vessel Digital ID Passport
    //  Tier 2 (Public Showcase):  /{port}/go-charter (or /charter)    -> GO·CHARTER | {PORT} (CHARTER.CITY)
    //  Tier 3 (MLS / Brokerage):  /{port}/co-brokerage (or /brokerage)-> CO·BROKERAGE | {PORT} (YACHTSALES.CITY / BROKERAGE.CITY)
    //  Backward-compatible aliases: /yacht-id/{port}/{key}, /vessel-id/{port}/{key}, /id/{key}
    const routeSegments = cleanRoutePath.split("/").filter(Boolean);
    if (
      routeSegments.length >= 2 &&
      routeSegments[0].toLowerCase() !== "companies" &&
      routeSegments[0].toLowerCase() !== "company" &&
      routeSegments[0].toLowerCase() !== "cities" &&
      routeSegments[0].toLowerCase() !== "api"
    ) {
      const seg1 = routeSegments[1].toLowerCase();
      if (seg1 === "yacht-id" || seg1 === "vessel-id") {
        const portSlug = decodeURIComponent(routeSegments[0]);
        // Layer 3: /{port}/yacht-id/{digitalId} -> Sealed OKF Digital ID Passport
        if (routeSegments.length >= 3 && routeSegments[2]) {
          return (
            <DigitalIdResolverPage
              config={config}
              digitalId={decodeURIComponent(routeSegments[2])}
              onNavigate={(newPath) => {
                window.history.pushState({}, "", newPath);
                setPath(newPath);
              }}
            />
          );
        }

        // Tier 1 Portal: /{port}/yacht-id -> YACHT ID | {PORT}
        const regionalOrg = resolveRegionalDigitalCity(portSlug);
        return (
          <PublicOrganizationProfile
            key={`${regionalOrg.slug || regionalOrg.id}-vessel-ids`}
            organization={regionalOrg}
            config={config}
            initialTab="vessel-ids"
          />
        );
      }

      if (seg1 === "go-charter" || seg1 === "charter") {
        const portSlug = decodeURIComponent(routeSegments[0]);
        const regionalOrg = resolveRegionalDigitalCity(portSlug);
        return (
          <PublicOrganizationProfile
            key={`${regionalOrg.slug || regionalOrg.id}-go-charter`}
            organization={regionalOrg}
            config={config}
            initialTab="go-charter"
          />
        );
      }

      if (seg1 === "co-brokerage" || seg1 === "brokerage") {
        const portSlug = decodeURIComponent(routeSegments[0]);
        const regionalOrg = resolveRegionalDigitalCity(portSlug);
        return (
          <PublicOrganizationProfile
            key={`${regionalOrg.slug || regionalOrg.id}-co-brokerage`}
            organization={regionalOrg}
            config={config}
            initialTab="co-brokerage"
          />
        );
      }
    }

    if (path.startsWith("/yacht-id/") || path.startsWith("/vessel-id/") || path.startsWith("/id/")) {
      const parts = path.split("/").filter(Boolean);
      const digitalIdParam =
        (parts[0] === "yacht-id" || parts[0] === "vessel-id") && parts.length >= 3
          ? parts[2]
          : parts[1];
      if (digitalIdParam) {
        return (
          <DigitalIdResolverPage
            config={config}
            digitalId={decodeURIComponent(digitalIdParam)}
            onNavigate={(newPath) => {
              window.history.pushState({}, "", newPath);
              setPath(newPath);
            }}
          />
        );
      }
    }

    // CANONICAL STANDALONE PRODUCT & SERVICE ROUTES ({slug}.{sector}.marineworld.city / /products/:slug / /products/:slug-rfq / /products/:slug/rfq):
    if (path.startsWith("/products/") || path.startsWith("/services/") || path.startsWith("/offerings/")) {
      const parts = path.split("/").filter(Boolean);
      const rawOfferingSlug = parts[1];
      const hasRfqSuffix = Boolean(rawOfferingSlug && /-rfq$/i.test(rawOfferingSlug));
      const offeringSlug = hasRfqSuffix ? rawOfferingSlug.replace(/-rfq$/i, "") : rawOfferingSlug;
      const subAction = (parts[2] || "").toLowerCase();
      const initialModal: "rfq" | "offer" | "inquiry" | "connect" | undefined =
        hasRfqSuffix || subAction === "rfq" || subAction === "offer"
          ? queryModeParam === "inquiry"
            ? "inquiry"
            : "rfq"
          : subAction === "inquiry"
          ? "inquiry"
          : subAction === "connect"
          ? "connect"
          : resolvedQueryOfferingModal;
      if (offeringSlug) {
        return (
          <OfferingStandalonePage
            config={config}
            slug={offeringSlug}
            initialModal={initialModal}
            onNavigate={(newPath) => {
              window.history.pushState({}, "", newPath);
              setPath(newPath);
            }}
          />
        );
      }
    }

    // Check URL query parameter simulation for standalone offering
    const searchParams = new URLSearchParams(window.location.search);
    const queryOfferingSlug = searchParams.get("offering") || searchParams.get("product") || searchParams.get("service") || searchParams.get("slug");
    if (queryOfferingSlug) {
      let companyHint: string | undefined;
      if (path.startsWith("/companies/") || path.startsWith("/company/")) {
        const parts = path.split("/").filter(Boolean);
        companyHint = parts[1];
      }
      const isRfqPath = /\/(rfq|offer)\/?$/i.test(cleanRoutePath);
      const queryInitialModal = isRfqPath
        ? queryModeParam === "inquiry"
          ? "inquiry"
          : "rfq"
        : resolvedQueryOfferingModal;
      return (
        <OfferingStandalonePage
          config={config}
          slug={queryOfferingSlug}
          companyHint={companyHint}
          initialModal={queryInitialModal}
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
        />
      );
    }

    // Check Subdomain format e.g. {slug}.{sector}.marineworld.city
    const hostname = window.location.hostname;
    if (
      hostname.includes(".marineworld.city") &&
      !hostname.startsWith("www.") &&
      !hostname.startsWith("app.") &&
      hostname !== "marineworld.city"
    ) {
      const cleanSubdomain = hostname.replace(".marineworld.city", "");
      const parts = cleanSubdomain.split(".");
      if (parts.length >= 1 && parts[0] && parts[0] !== "localhost") {
        return (
          <OfferingStandalonePage
            config={config}
            slug={parts[0]}
            sectorCityHint={parts[1]}
            onNavigate={(newPath) => {
              window.history.pushState({}, "", newPath);
              setPath(newPath);
            }}
          />
        );
      }
    }

    // CANONICAL EMAIL STUDIO ROUTE (Dedicated internal team tool):
    const decodedLowerPath = decodeURIComponent(path).toLowerCase().trim();
    if (
      decodedLowerPath === "/email-studio" ||
      decodedLowerPath === "/email-studio/" ||
      decodedLowerPath === "/e-mail studio" ||
      decodedLowerPath === "/e-mail-studio" ||
      decodedLowerPath === "/emailstudio" ||
      decodedLowerPath === "/studio/email"
    ) {
      return (
        <EmailStudioPage
          config={config}
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
        />
      );
    }

    // CANONICAL LINKEDIN INTRO ROUTE (/intro/:companySlug/:seriesSlug):
    if (path.startsWith("/intro/") || path === "/intro") {
      const parts = path.split("/").filter(Boolean);
      const companySlug = parts[1] || "northstar-marine";
      const seriesSlug = parts[2] || "business-url";
      return (
        <PersonalizedCompanyIntroPage
          config={config}
          companySlug={companySlug}
          seriesSlug={seriesSlug}
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
        />
      );
    }

    // CANONICAL HELP CENTER ROUTE:
    if (
      path === "/help" ||
      path === "/help/" ||
      path === "/help-center" ||
      path === "/help-center/" ||
      path === "/support" ||
      path === "/support/"
    ) {
      return (
        <HelpCenterPage
          config={config}
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
        />
      );
    }

    // VISUAL PROTOTYPE ROUTE (ISOLATED)
    if (path === "/city-entrance-prototype") {
      return <CityEntrancePrototype />;
    }

    // CANONICAL DEDICATED GETTING STARTED ROUTE:
    if (
      path === "/getting-started" ||
      path === "/getting-started/" ||
      path === "/resources/getting-started" ||
      path === "/guide"
    ) {
      return <GettingStartedPage config={config} />;
    }

    // CANONICAL INSTITUTIONAL LEGAL & GOVERNANCE ROUTES:
    if (
      path === "/terms" ||
      path === "/acceptable-use" ||
      path === "/aup" ||
      path === "/intellectual-property" ||
      path === "/ip" ||
      path === "/platform-license" ||
      path === "/license" ||
      path === "/privacy" ||
      path === "/security" ||
      path === "/cookies" ||
      path === "/legal" ||
      path === "/contact"
    ) {
      let tab: LegalDocTab = "terms";
      if (path === "/acceptable-use" || path === "/aup") tab = "acceptable-use";
      else if (path === "/intellectual-property" || path === "/ip") tab = "intellectual-property";
      else if (path === "/platform-license" || path === "/license") tab = "platform-license";
      else if (path === "/privacy") tab = "privacy";
      else if (path === "/security") tab = "security";
      else if (path === "/cookies") tab = "cookies";
      else if (path === "/contact") tab = "contact";

      return (
        <InstitutionalLegalPage
          config={config}
          initialTab={tab}
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
        />
      );
    }

    // CANONICAL ACCESS GATEWAY ROUTE:
    if (path === "/gateway" || path === "/access" || path === "/enter") {
      return (
        <AccessGatewayPage
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
        />
      );
    }

    // CANONICAL ECOSYSTEM ORGANIZATION ROUTES:
    if (
      cleanRoutePath === "/ecosystem" ||
      cleanRoutePath.startsWith("/ecosystem/")
    ) {
      const currentAuth = getCurrentAuthSession();
      const ecoToken = getEcosystemSessionToken();
      // If user has NO active ecosystem token AND is strictly a company account, gate them out
      if (
        cleanRoutePath === "/ecosystem/dashboard" &&
        !ecoToken?.organizationId &&
        currentAuth.uid &&
        isCompanyAccount(currentAuth) &&
        !isEcosystemAccount(currentAuth)
      ) {
        window.history.replaceState({}, "", "/studio");
        return (
          <CompanyStudioShell
            onNavigateToPublicPage={(targetSlug) => {
              const targetPath = `/companies/${targetSlug}`;
              window.history.pushState({}, "", targetPath);
              setPath(targetPath);
            }}
          />
        );
      }

      return (
        <EcosystemOrganizationPage
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
        />
      );
    }

    // CANONICAL PERSONAL LOGIN ROUTE:
    if (path === "/login/personal") {
      return (
        <PersonalLoginPage
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
          onLoginSuccess={() => {
            const auth = getCurrentAuthSession();
            if (auth.uid && isEcosystemAccount(auth)) {
              window.history.pushState({}, "", "/ecosystem/dashboard");
              setPath("/ecosystem/dashboard");
              return;
            }
            if (auth.uid && isCompanyAccount(auth)) {
              window.history.pushState({}, "", "/studio");
              setPath("/studio");
              return;
            }
            window.history.pushState({}, "", "/workspace");
            setPath("/workspace");
          }}
        />
      );
    }

    // CANONICAL PERSONAL WORKSPACE & VISITOR ROUTES:
    if (
      path.startsWith("/workspace") ||
      path.startsWith("/visitor") ||
      path === "/saved/companies" ||
      path === "/saved/products" ||
      path === "/saved/services" ||
      path === "/workspace/inquiries" ||
      path === "/inquiries" ||
      path === "/collections" ||
      path === "/workspace/collections" ||
      path === "/activity" ||
      path === "/workspace/activity" ||
      path === "/account"
    ) {
      // SECURITY & ROUTING POLICY: Ecosystem accounts route to Ecosystem Hub; Company accounts route to Studio
      const auth = getCurrentAuthSession();
      if (auth.uid) {
        if (isEcosystemAccount(auth)) {
          window.history.replaceState({}, "", "/ecosystem/dashboard");
          return (
            <EcosystemOrganizationPage
              onNavigate={(newPath) => {
                window.history.pushState({}, "", newPath);
                setPath(newPath);
              }}
            />
          );
        }
        if (isCompanyAccount(auth)) {
          window.history.replaceState({}, "", "/studio");
          return (
            <CompanyStudioShell
              onNavigateToPublicPage={(targetSlug) => {
                const targetPath = `/companies/${targetSlug}`;
                window.history.pushState({}, "", targetPath);
                setPath(targetPath);
              }}
            />
          );
        }
      }

      let initialTab: "overview" | "companies" | "products" | "services" | "inquiries" | "collections" | "activity" | "account" = "overview";

      // Check search params first
      const searchParams = new URLSearchParams(window.location.search);
      const tabParam = searchParams.get("tab");
      if (tabParam === "saved-companies" || tabParam === "companies") initialTab = "companies";
      else if (tabParam === "saved-products" || tabParam === "products") initialTab = "products";
      else if (tabParam === "saved-services" || tabParam === "services") initialTab = "services";
      else if (tabParam === "inquiries" || tabParam === "my-inquiries") initialTab = "inquiries";
      else if (tabParam === "collections" || tabParam === "curated") initialTab = "collections";
      else if (tabParam === "activity" || tabParam === "history") initialTab = "activity";
      else if (tabParam === "account" || tabParam === "profile") initialTab = "account";
      else if (path === "/saved/companies") initialTab = "companies";
      else if (path === "/saved/products") initialTab = "products";
      else if (path === "/saved/services") initialTab = "services";
      else if (path === "/workspace/inquiries" || path === "/inquiries") initialTab = "inquiries";
      else if (path === "/collections" || path === "/workspace/collections") initialTab = "collections";
      else if (path === "/activity" || path === "/workspace/activity") initialTab = "activity";
      else if (path === "/account") initialTab = "account";

      return (
        <PersonalWorkspacePage
          initialTab={initialTab}
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath.split("?")[0]);
          }}
        />
      );
    }

    // CANONICAL AUTHENTICATION & LOGIN ROUTE:
    if (path === "/login") {
      return (
        <LoginPage
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
          onLoginSuccess={() => {
            window.history.pushState({}, "", "/studio");
            setPath("/studio");
          }}
        />
      );
    }

    // CANONICAL GOVERNANCE ROUTE:
    if (path === "/governance/properties") {
      return <PropertyGovernancePage />;
    }

    // CANONICAL INSTITUTIONAL BILLING & INVOICE ROUTES:
    if (
      path === "/invoices" ||
      path === "/invoice" ||
      path.startsWith("/invoices/") ||
      path.startsWith("/invoice/") ||
      path === "/billing" ||
      path === "/billing/invoices" ||
      path === "/billing/invoice" ||
      path === "/billing/payments" ||
      path === "/billing/payment" ||
      path === "/billing/subscription" ||
      path === "/billing/subscriptions" ||
      path === "/billing/agreements" ||
      path === "/billing/commercial-agreements" ||
      path === "/billing/methods" ||
      path === "/billing/payment-methods" ||
      path === "/company/billing" ||
      path === "/company/invoices" ||
      path.startsWith("/billing/")
    ) {
      let initialSubView: BillingSubView = "OVERVIEW";
      let agreementId: string | undefined = undefined;

      if (path === "/invoices" || path === "/invoice" || path === "/billing/invoices" || path === "/billing/invoice" || path === "/company/invoices" || path.startsWith("/invoices/") || path.startsWith("/invoice/")) {
        initialSubView = "INVOICES";
      } else if (path === "/billing/payments" || path === "/billing/payment") {
        initialSubView = "PAYMENTS";
      } else if (path === "/billing/subscription" || path === "/billing/subscriptions") {
        initialSubView = "PLATFORM_SUBSCRIPTION";
      } else if (path === "/billing/agreements" || path === "/billing/commercial-agreements") {
        initialSubView = "COMMERCIAL_AGREEMENTS";
      } else if (path === "/billing/methods" || path === "/billing/payment-methods") {
        initialSubView = "PAYMENT_METHODS";
      } else if (path.startsWith("/billing/")) {
        const parts = path.split("/").filter(Boolean);
        if (parts.length > 1 && !["invoices", "invoice", "payments", "payment", "subscription", "subscriptions", "agreements", "commercial-agreements", "methods", "payment-methods"].includes(parts[1])) {
          agreementId = parts[1];
          initialSubView = "AGREEMENT_DETAIL";
        }
      }

      return (
        <MarineWorldBillingPage
          initialSubView={initialSubView}
          agreementId={agreementId}
          onNavigate={(newPath) => {
            window.history.pushState({}, "", newPath);
            setPath(newPath);
          }}
        />
      );
    }

    // CANONICAL COMMERCIAL OPERATIONS ROUTES:
    if (path === "/commercial/properties" || path === "/commercial/inventory") {
      return <MarineWorldCommercialConsolePage initialTab="INVENTORY_PORTFOLIO" />;
    }
    if (path === "/commercial/agreements") {
      return <MarineWorldCommercialConsolePage initialTab="AGREEMENTS" />;
    }
    if (path === "/commercial/audit") {
      return <MarineWorldCommercialConsolePage initialTab="AUDIT_LEDGER" />;
    }
    if (path === "/commercial/billing" || path === "/commercial/marketplace") {
      return <MarineWorldCommercialConsolePage initialTab="DUAL_BILLING" />;
    }
    if (path === "/commercial" || path.startsWith("/commercial/")) {
      return <MarineWorldCommercialConsolePage initialTab="RESERVATIONS" />;
    }

    // CANONICAL ONBOARDING & STUDIO ROUTES:
    if (
      cleanRoutePath === "/company/onboarding" ||
      cleanRoutePath === "/onboarding" ||
      cleanRoutePath === "/ecosystem/onboarding"
    ) {
      return (
        <CompanyOnboardingPage
          config={config}
          onEnterStudio={() => {
            window.history.pushState({}, "", "/studio");
            setPath("/studio");
          }}
        />
      );
    }

    if (
      path === "/studio" ||
      path.startsWith("/studio/") ||
      path === "/company/studio" ||
      path.startsWith("/company/studio/")
    ) {
      const currentAuth = getCurrentAuthSession();
      if (!currentAuth.uid) {
        window.history.replaceState({}, "", "/login");
        return (
          <LoginPage
            onNavigate={(newPath) => {
              window.history.pushState({}, "", newPath);
              setPath(newPath);
            }}
            onLoginSuccess={() => {
              window.history.pushState({}, "", "/studio");
              setPath("/studio");
            }}
          />
        );
      }

      const cleanPath = path.replace(/^\/company\/studio/, "/studio");
      const parts = cleanPath.split("/").filter(Boolean);
      const initialModule = parts.length > 1 ? parts[1].toUpperCase() : undefined;

      return (
        <CompanyStudioShell
          initialModule={initialModule as any}
          onExitStudio={() => {
            window.history.pushState({}, "", "/");
            setPath("/");
          }}
          onNavigateToPublicPage={(companyId) => {
            window.history.pushState({}, "", `/companies/${companyId}`);
            setPath(`/companies/${companyId}`);
          }}
        />
      );
    }

    // ROUTE HIERARCHY MATCHING:
    // 1. /explore -> Global Maritime Discovery Layer & Ecosystem Explorer
    if (path === "/explore" || path === "/explore/") {
      return <ExplorePage config={config} />;
    }

    // 2. /cities -> Canonical 82 Sector City Directory
    if (path === "/cities" || path === "/cities/") {
      return <SectorCitiesPage config={config} />;
    }

    // 3. /sectors (or /categories, legacy /industries) -> Maritime Registry Taxonomy (8 Master Industry Domains)
    if (
      path === "/sectors" ||
      path === "/sectors/" ||
      path === "/industries" ||
      path === "/industries/" ||
      path === "/industries/maritime" ||
      path === "/categories"
    ) {
      return <IndustryDomainsPage config={config} />;
    }

    // 4. /companies -> Verified AI-Native Maritime Companies & General Products/Services Catalogs
    if (
      path === "/companies" ||
      path === "/companies/" ||
      path === "/network" ||
      path === "/products" ||
      path === "/services" ||
      path === "/offerings"
    ) {
      return <CompaniesDirectoryPage config={config} />;
    }

    // 2. /industries/:domainSlug -> Industry Domain Detail
    if (path.startsWith("/industries/")) {
      const parts = path.split("/").filter(Boolean);
      const domainSlug = parts[1] || "maritime-services";
      return <IndustryDomainPage config={config} domainSlug={domainSlug} />;
    }

    // 3. /cities/:citySlug / details -> Sector City Details
    if (path.startsWith("/cities/") && path.endsWith("/details")) {
      const parts = path.split("/").filter(Boolean);
      const citySlug = parts[1] || "shipyard";
      return <SectorCityDetailsPage config={config} citySlug={citySlug} />;
    }

    // 3.0. /cities/:citySlug / directory -> Sector City Directory
    if (path.startsWith("/cities/") && path.endsWith("/directory")) {
      const parts = path.split("/").filter(Boolean);
      const citySlug = parts[1] || "shipyard";
      return <SectorCityDirectoryPage config={config} citySlug={citySlug} />;
    }

    // 3.1. /cities/:citySlug / :regionSlug -> Sector City Entrance
    if (path.startsWith("/cities/")) {
      const parts = path.split("/").filter(Boolean);
      const citySlug = parts[1] || "shipyard";
      const regionSlug = parts[2] || undefined;
      return <SectorCityEntrancePage config={config} citySlug={citySlug} regionSlug={regionSlug} />;
    }

    // 3.5. /properties/flagship -> Flagship Digital Property
    if (path.startsWith("/properties/flagship")) {
      const url = new URL(window.location.href);
      const cityId = url.searchParams.get("city") || "charter";
      const regionSlug = url.searchParams.get("region") || "mediterranean";
      return <FlagshipPropertyPage config={config} cityId={cityId} regionSlug={regionSlug} />;
    }

    // 4. /companies/:companySlug / :moduleSlug / :productSlug | :serviceSlug (or /company/:slug) -> Company Operating Environment, Independent RFQ / Contacts Routes, or Public Organization Profile
    if ((path.startsWith("/companies/") || path.startsWith("/company/")) && !path.startsWith("/company/studio") && !path.startsWith("/company/onboarding") && !path.startsWith("/company/billing") && !path.startsWith("/company/invoices")) {
      const parts = path.split("/").filter(Boolean);
      const rawCompanySlug = (parts[1] || "crest-group-materials").replace(/[.,;:]+$/, "");
      const hasCompanyRfqSuffix = /-rfq$/i.test(rawCompanySlug);
      const companySlug = hasCompanyRfqSuffix ? rawCompanySlug.replace(/-rfq$/i, "") : rawCompanySlug;
      const explicitModuleSlug = parts[2];
      const lowerModule = (explicitModuleSlug || "").toLowerCase();
      const searchParams = new URLSearchParams(window.location.search);
      const queryProduct = searchParams.get("product") || searchParams.get("offering") || undefined;
      const queryService = searchParams.get("service") || searchParams.get("offering") || undefined;
      const productSlug = lowerModule === "products" ? (parts[3] || queryProduct) : queryProduct;
      const serviceSlug = lowerModule === "services" ? (parts[3] || queryService) : queryService;

      // INDEPENDENT COMPANY + OFFERING RFQ URLS:
      // - /companies/:companySlug/rfq/:offeringSlug
      // - /companies/:companySlug/products/:offeringSlug-rfq (and /services/, /offerings/)
      // - /companies/:companySlug/products/:offeringSlug/rfq (and /services/, /offerings/)
      if (
        (lowerModule === "rfq" || lowerModule === "offer") &&
        parts[3]
      ) {
        const rfqOfferingSlug = decodeURIComponent(parts[3]).replace(/[.,;:]+$/, "").replace(/-rfq$/i, "");
        return (
          <OfferingStandalonePage
            config={config}
            slug={rfqOfferingSlug}
            companyHint={companySlug}
            initialModal={queryModeParam === "inquiry" ? "inquiry" : "rfq"}
            onNavigate={(newPath) => {
              window.history.pushState({}, "", newPath);
              setPath(newPath);
            }}
          />
        );
      }

      if (
        (lowerModule === "products" || lowerModule === "services" || lowerModule === "offerings") &&
        parts[3] &&
        (/-rfq$/i.test(parts[3]) || ["rfq", "offer", "inquiry"].includes((parts[4] || "").toLowerCase()))
      ) {
        const rfqOfferingSlug = decodeURIComponent(parts[3]).replace(/[.,;:]+$/, "").replace(/-rfq$/i, "");
        const actionSeg = (parts[4] || "").toLowerCase();
        return (
          <OfferingStandalonePage
            config={config}
            slug={rfqOfferingSlug}
            companyHint={companySlug}
            initialModal={actionSeg === "inquiry" || queryModeParam === "inquiry" ? "inquiry" : "rfq"}
            onNavigate={(newPath) => {
              window.history.pushState({}, "", newPath);
              setPath(newPath);
            }}
          />
        );
      }

      const institutionalOrg = getEcosystemOrganizationById(companySlug);
      const isInstitutional =
        Boolean(institutionalOrg && institutionalOrg.organizationType && institutionalOrg.organizationType !== "COMPANY") ||
        isInstitutionalOrganization(companySlug);

      if (isInstitutional) {
        const resolvedOrg =
          institutionalOrg ||
          ({
            id: companySlug,
            slug: companySlug,
            name: companySlug.replace(/-/g, " ").toUpperCase(),
            organizationType: "INSTITUTION",
            status: "HUB_ACTIVE",
            hubStatus: "ACTIVE",
            verificationStatus: "VERIFIED",
            enrollmentCode: "MW-ECOS-2026",
          } as any);

        return (
          <PublicOrganizationProfile
            key={resolvedOrg.slug || resolvedOrg.id}
            organization={resolvedOrg}
            config={config}
            initialTab={explicitModuleSlug || "members"}
          />
        );
      }

      const isCompanyRfqRoute =
        hasCompanyRfqSuffix ||
        lowerModule === "rfq" ||
        lowerModule === "offer" ||
        hasQueryRfqIntent;
      const isCompanyContactsRoute =
        lowerModule === "contacts" ||
        lowerModule === "connects" ||
        hasQueryContactsIntent;

      return (
        <CompanyPage
          key={companySlug}
          config={config}
          companySlug={companySlug}
          initialModule={
            lowerModule === "rfq" || lowerModule === "offer" || lowerModule === "contacts" || lowerModule === "connects"
              ? "overview"
              : explicitModuleSlug
          }
          initialProductSlug={productSlug}
          initialServiceSlug={serviceSlug}
          initialOpenRfq={isCompanyRfqRoute}
          initialRfqMode={queryModalParam === "inquiry" ? "INQUIRY" : resolvedRfqMode}
          initialOpenContacts={isCompanyContactsRoute}
        />
      );
    }

    // 5. /enter/:citySlug -> Redirect to canonical sector city
    if (path.startsWith("/enter/")) {
      const parts = path.split("/").filter(Boolean);
      const citySlug = parts[1] || "shipyard";
      window.history.replaceState({}, "", `/cities/${citySlug}`);
      return <SectorCityEntrancePage config={config} citySlug={citySlug} />;
    }

    // 6. /:companySlug/claim -> Claim & Verification Page for Reserved Company
    const cleanNormalizedPath = path.replace(/\/$/, "");
    if (cleanNormalizedPath.endsWith("/claim")) {
      const parts = cleanNormalizedPath.split("/").filter(Boolean);
      // Handles /azimut-yacht/claim or /company/azimut-yacht/claim
      const targetSlug = parts.length >= 2 ? parts[parts.length - 2] : null;
      if (targetSlug && targetSlug !== "company" && targetSlug !== "companies") {
        return (
          <ClaimCompanyPage
            config={config}
            companySlug={targetSlug}
            onNavigate={(newPath) => {
              window.history.pushState({}, "", newPath);
              setPath(newPath);
            }}
          />
        );
      }
    }

    // Dedicated 404 Route
    if (cleanNormalizedPath === "/404" || cleanNormalizedPath === "/not-found") {
      const state = (typeof window !== "undefined" ? window.history.state : null) as
        | { from?: string; requestedSlug?: string }
        | null;
      return (
        <NotFoundPage
          requestedSlug={state?.requestedSlug}
          requestedPath={state?.from}
          entityType={state?.requestedSlug ? "company" : "page"}
        />
      );
    }

    // 6.5. /:companySlug/rfq, /:companySlug/rfq/:offeringSlug, /:companySlug/contacts, /:companySlug/connects -> Short Direct Business Twin Action Routes
    const shortRfqParts = cleanNormalizedPath.split("/").filter(Boolean);
    if (
      (shortRfqParts.length === 2 || shortRfqParts.length === 3) &&
      ["rfq", "offer", "contacts", "connects"].includes(shortRfqParts[1].toLowerCase())
    ) {
      const candidateSlug = shortRfqParts[0].toLowerCase().replace(/[.,;:]+$/, "");
      const shortAction = shortRfqParts[1].toLowerCase();
      const SHORT_RFQ_EXCLUDED_ROOTS = new Set([
        "companies",
        "company",
        "products",
        "services",
        "offerings",
        "cities",
        "sectors",
        "industries",
        "studio",
        "admin",
        "api",
        "workspace",
        "ecosystem",
        "billing",
        "commercial",
      ]);
      if (!SHORT_RFQ_EXCLUDED_ROOTS.has(candidateSlug)) {
        if (shortAction === "contacts" || shortAction === "connects") {
          return (
            <CompanyPage
              key={candidateSlug}
              config={config}
              companySlug={candidateSlug}
              initialModule="overview"
              initialOpenContacts={true}
            />
          );
        }
        if (shortRfqParts.length === 3 && shortRfqParts[2]) {
          const rfqOfferingSlug = decodeURIComponent(shortRfqParts[2]).replace(/[.,;:]+$/, "").replace(/-rfq$/i, "");
          return (
            <OfferingStandalonePage
              config={config}
              slug={rfqOfferingSlug}
              companyHint={candidateSlug}
              initialModal={queryModeParam === "inquiry" ? "inquiry" : "rfq"}
              onNavigate={(newPath) => {
                window.history.pushState({}, "", newPath);
                setPath(newPath);
              }}
            />
          );
        }
        return (
          <CompanyPage
            key={candidateSlug}
            config={config}
            companySlug={candidateSlug}
            initialModule="overview"
            initialOpenRfq={true}
            initialRfqMode={queryModalParam === "inquiry" ? "INQUIRY" : resolvedRfqMode}
          />
        );
      }
    }

    // 7. /:companySlug -> Business Twin direct URL (e.g. /azimut-yacht)
    const singlePathParts = cleanNormalizedPath.split("/").filter(Boolean);
    if (singlePathParts.length === 1) {
      const candidateSlug = singlePathParts[0].toLowerCase();
      const KNOWN_SYSTEM_ROOTS = new Set([
        "",
        "404",
        "not-found",
        "explore",
        "cities",
        "sectors",
        "companies",
        "onboarding",
        "ecosystem",
        "login",
        "register",
        "auth",
        "studio",
        "admin",
        "help",
        "help-center",
        "support",
        "terms",
        "acceptable-use",
        "aup",
        "intellectual-property",
        "ip",
        "platform-license",
        "license",
        "privacy",
        "privacy-policy",
        "getting-started",
        "guide",
        "gateway",
        "access",
        "email-studio",
        "intro",
        "city-entrance-prototype",
        "properties",
        "workspace",
        "visitor",
        "inquiries",
        "collections",
        "activity",
        "account",
      ]);

      if (!KNOWN_SYSTEM_ROOTS.has(candidateSlug)) {
        const singleInstitutionalOrg = getEcosystemOrganizationById(candidateSlug);
        if (singleInstitutionalOrg) {
          return (
            <PublicOrganizationProfile
              key={singleInstitutionalOrg.slug || singleInstitutionalOrg.id}
              organization={singleInstitutionalOrg}
              config={config}
            />
          );
        }

        const matchedSectorCitySlug = resolveValidMarineSectorCitySlug(candidateSlug);
        if (matchedSectorCitySlug) {
          return <SectorCityEntrancePage config={config} citySlug={matchedSectorCitySlug} />;
        }

        const hasRootRfqSuffix = /-rfq$/i.test(candidateSlug);
        const cleanCandidateSlug = hasRootRfqSuffix ? candidateSlug.replace(/-rfq$/i, "") : candidateSlug;
        return (
          <CompanyPage
            key={cleanCandidateSlug}
            config={config}
            companySlug={cleanCandidateSlug}
            initialOpenRfq={hasRootRfqSuffix || hasQueryRfqIntent}
            initialRfqMode={queryModalParam === "inquiry" ? "INQUIRY" : resolvedRfqMode}
            initialOpenContacts={hasQueryContactsIntent}
          />
        );
      }
    }

    // Default root route -> MarineWorld Master Landing Page
    if (cleanNormalizedPath === "" || cleanNormalizedPath === "/") {
      return <LandingPage config={config} />;
    }

    // Unmatched route -> 404 Not Found
    return <NotFoundPage requestedPath={path} entityType="page" />;
  };

  return (
    <>
      {renderContent()}
      <CookieConsentBanner />
    </>
  );
}
