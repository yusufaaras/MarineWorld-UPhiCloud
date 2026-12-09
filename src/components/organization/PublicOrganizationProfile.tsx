import React, { useState, useMemo, useEffect } from "react";
import { LogoMark } from "@/components/digione/icons";
import {
  Building2,
  ShieldCheck,
  CheckCircle2,
  Globe,
  BookOpen,
  FileCheck,
  Users,
  Search,
  ExternalLink,
  ChevronRight,
  MapPin,
  Mail,
  Send,
  Layers,
  ArrowRight,
  Lock,
  Landmark,
  BadgeCheck,
  FileText,
  Compass,
  Briefcase,
  Sparkles,
  ArrowUpRight,
  Info,
  Share2,
  Newspaper,
  Calendar,
  X,
  Plus,
  Download,
  Trash2,
  Clock,
  Check,
  Loader2,
  AlertTriangle,
  Edit2,
  Settings,
  LayoutGrid,
  List,
  ChevronLeft,
} from "lucide-react";
import { ShareProtocolModal } from "@/components/company/ShareProtocolModal";
import { openOrDownloadStorageUrl } from "@/lib/services/storageService";
import type { SectorConfig } from "@/lib/types";
import { buildEcosystemOrganizationSchema, injectJsonLd } from "@/lib/services/schemaOrgService";
import {
  type EcosystemOrganizationSummary,
  type EcosystemNewsPublication,
  type EcosystemMemberRecord,
  getEcosystemMembers,
  buildEcosystemMemberRecordFromCompany,
  getPendingEcosystemMembers,
  approveEcosystemMemberAsync,
  removeEcosystemMemberAsync,
  isUserAuthorizedForEcosystemOrg,
  getEcosystemNewsPublications,
  getEcosystemOrganizationById,
  getEcosystemOrganizationByIdAsync,
  isDigitalMarineCityOrg,
  subscribeEcosystemOrganizationsRegistry,
  syncOrganizationMembersFromFirestore,
  syncOrganizationPublicationsFromFirestore,
  resolveValidMarineSectorCitySlug,
  updateEcosystemOrganizationProfile,
} from "@/lib/services/ecosystemOrganizationService";
import { getCurrentAuthSession, subscribeAuthState } from "@/lib/services/securityService";
import { findAllCompaniesSync, getCompanyRecordSync } from "@/lib/repositories/companyRepository";
import { getCompanyOfferings, resolveVesselDigitalIdInfo } from "@/lib/services/offeringEntityService";
import { resolveMarineWorldCompanyDigitalId } from "@/lib/services/companyIdentityService";
import { PageMetadata } from "@/components/foundation/PageMetadata";
import { VERIFIED_ECOSYSTEM_MEMBERS_BASELINE } from "@/lib/constants/verifiedEcosystemMembers";

export type PublicOrgTab =
  | "overview"
  | "identity"
  | "members"
  | "vessel-ids"
  | "go-charter"
  | "co-brokerage"
  | "governance"
  | "knowledge"
  | "presence"
  | "connect";

interface PublicOrganizationProfileProps {
  organization: EcosystemOrganizationSummary;
  config?: SectorConfig;
  initialTab?: string;
  isEmbeddedPreview?: boolean;
  onNavigateUrl?: (url: string) => void;
}

export function PublicOrganizationProfile({
  organization: organizationProp,
  config,
  initialTab = "members",
  isEmbeddedPreview = false,
  onNavigateUrl,
}: PublicOrganizationProfileProps) {
  const isDigitalMarineCity = isDigitalMarineCityOrg(organizationProp);

  // Normalize initial tab from prop, URL pathname (/companies/:slug/members), or ?tab= query param
  const normalizeTab = (tabStr?: string): PublicOrgTab => {
    let candidate = tabStr;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qTab = params.get("tab");
      if (qTab) {
        candidate = qTab;
      } else if (!candidate || candidate === "solutions") {
        const parts = window.location.pathname.split("/").filter(Boolean);
        if (parts.length >= 3 && (parts[0] === "companies" || parts[0] === "company")) {
          candidate = parts[2];
        } else if (parts.length === 2 && parts[0] !== "companies" && parts[0] !== "company") {
          candidate = parts[1];
        }
      }
    }
    if (!candidate) return "members";
    const lower = candidate.toLowerCase();
    if (lower === "members" || lower === "network") return "members";
    if (
      isDigitalMarineCity &&
      (lower === "vessel-ids" ||
        lower === "yacht-ids" ||
        lower === "yacht-id" ||
        lower === "vessel-id" ||
        lower === "digital-ids" ||
        lower === "vessels")
    )
      return "vessel-ids";
    if (isDigitalMarineCity && (lower === "go-charter" || lower === "charter" || lower === "charters"))
      return "go-charter";
    if (isDigitalMarineCity && (lower === "co-brokerage" || lower === "brokerage" || lower === "pre-owned" || lower === "mls"))
      return "co-brokerage";
    if (lower === "identity" || lower === "corporate" || lower === "about" || lower === "overview") return "overview";
    if (lower === "governance" || lower === "accreditation" || lower === "publications" || lower === "news") return "governance";
    if (lower === "knowledge" || lower === "articles") return "knowledge";
    if (lower === "presence" || lower === "cities" || lower === "jurisdiction") return "presence";
    if (lower === "connect" || lower === "contact" || lower === "secretariat") return "connect";
    return "members";
  };

  const [activeTab, setActiveTab] = useState<PublicOrgTab>(() => normalizeTab(initialTab));

  useEffect(() => {
    setActiveTab(normalizeTab(initialTab));
  }, [initialTab]);

  // Persist last visited Digital Marine City / Ecosystem context so clicking into a yacht
  // passport or company showroom always provides a 1-click return back to this exact city & tab.
  useEffect(() => {
    if (typeof window === "undefined" || isEmbeddedPreview) return;
    try {
      const slug =
        (organizationProp.slug && !organizationProp.slug.startsWith("org-") ? organizationProp.slug : null) ||
        organizationProp.slug ||
        organizationProp.id;
      const name = organizationProp.name || "Digital Marine City";
      const basePath = `/companies/${encodeURIComponent(slug)}`;
      const tabUrl =
        activeTab && activeTab !== "members"
          ? `${basePath}?tab=${encodeURIComponent(activeTab)}`
          : basePath;
      sessionStorage.setItem(
        "mw_last_marine_city_context",
        JSON.stringify({
          id: organizationProp.id,
          slug,
          name,
          tab: activeTab,
          url: tabUrl,
          ts: Date.now(),
        })
      );
    } catch {}
  }, [organizationProp.id, organizationProp.slug, organizationProp.name, activeTab, isEmbeddedPreview]);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedCityFilter, setSelectedCityFilter] = useState("ALL");
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false);
  const [selectedNewsItem, setSelectedNewsItem] = useState<EcosystemNewsPublication | null>(null);
  const [inquiryModalTitle, setInquiryModalTitle] = useState("Institutional Inquiry");
  const [inquirySubmitted, setInquirySubmitted] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({
    name: "",
    email: "",
    company: "",
    topic: "Membership Accreditation",
    message: "",
  });

  const openInquiryModal = (
    topic: string = "Membership Accreditation",
    defaultMessage: string = "",
    titleOverride?: string
  ) => {
    setInquiryModalTitle(
      titleOverride ||
      (topic === "Membership Accreditation"
        ? "Accredited Membership Application"
        : topic === "Directives & Standards"
          ? "Technical Document / Directive Request"
          : topic === "Regulatory Policy"
            ? "Regulatory Policy & Standards Inquiry"
            : "Institutional Secretariat Inquiry")
    );
    setInquiryForm({
      name: "",
      email: "",
      company: "",
      topic,
      message: defaultMessage,
    });
    setInquiryModalOpen(true);
  };

  const navigateTo = (url: string) => {
    if (onNavigateUrl) {
      onNavigateUrl(url);
    } else {
      window.history.pushState({}, "", url);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  // Real enrolled member companies pulled directly from ecosystem services
  const [liveRegistryOrg, setLiveRegistryOrg] = useState<EcosystemOrganizationSummary | null>(() => {
    return (
      getEcosystemOrganizationById(organizationProp.id) ||
      (organizationProp.slug ? getEcosystemOrganizationById(organizationProp.slug) : undefined) ||
      null
    );
  });
  const [registryTick, setRegistryTick] = useState(0);
  const [membersSynced, setMembersSynced] = useState(false);
  const [authTick, setAuthTick] = useState(0);
  const [memberToRemove, setMemberToRemove] = useState<EcosystemMemberRecord | null>(null);
  const [processingMemberId, setProcessingMemberId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAuthState(() => setAuthTick((t) => t + 1));
  }, []);

  useEffect(() => {
    let mounted = true;
    const syncOrg = () => {
      const found =
        getEcosystemOrganizationById(organizationProp.id) ||
        (organizationProp.slug ? getEcosystemOrganizationById(organizationProp.slug) : undefined) ||
        null;
      if (mounted) {
        if (found) setLiveRegistryOrg(found);
        setRegistryTick((t) => t + 1);
      }
    };
    syncOrg();
    const unsub = subscribeEcosystemOrganizationsRegistry(syncOrg);
    getEcosystemOrganizationByIdAsync(organizationProp.id || organizationProp.slug).then((res) => {
      if (mounted) {
        if (res) setLiveRegistryOrg(res);
        setRegistryTick((t) => t + 1);
      }
    });
    syncOrganizationMembersFromFirestore(organizationProp.id || organizationProp.slug).then(() => {
      if (mounted) {
        setMembersSynced(true);
        setRegistryTick((t) => t + 1);
      }
    });
    syncOrganizationPublicationsFromFirestore(organizationProp.id || organizationProp.slug).then(() => {
      if (mounted) {
        syncOrg();
      }
    });

    const onOrgUpdated = (e: any) => {
      const updated = e.detail;
      if (
        updated &&
        (updated.id?.toLowerCase() === organizationProp.id?.toLowerCase() ||
          Boolean(organizationProp.slug && updated.slug?.toLowerCase() === organizationProp.slug?.toLowerCase()) ||
          Boolean(organizationProp.slug && updated.id?.toLowerCase() === organizationProp.slug?.toLowerCase()) ||
          Boolean(updated.slug && updated.slug?.toLowerCase() === organizationProp.id?.toLowerCase()))
      ) {
        if (mounted) {
          setLiveRegistryOrg(updated);
          setRegistryTick((t) => t + 1);
        }
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("mw-organization-updated", onOrgUpdated);
    }

    return () => {
      mounted = false;
      unsub();
      if (typeof window !== "undefined") {
        window.removeEventListener("mw-organization-updated", onOrgUpdated);
      }
    };
  }, [organizationProp.id, organizationProp.slug]);

  const organization = useMemo<EcosystemOrganizationSummary>(() => {
    if (!liveRegistryOrg) return organizationProp;
    const isBoilerplateDesc =
      typeof liveRegistryOrg.aboutDescription === "string" &&
      liveRegistryOrg.aboutDescription.includes("establishing its AI-Native member ecosystem inside MarineWorld");
    const isBoilerplateCaps =
      Array.isArray(liveRegistryOrg.capabilities) &&
      liveRegistryOrg.capabilities.join("|").startsWith("Industry Network Governance|Member Digitalization Accreditation");

    const resolvedLogo = (liveRegistryOrg as any).logoCleared
      ? ""
      : liveRegistryOrg.logoUrl || liveRegistryOrg.logo || organizationProp.logoUrl || organizationProp.logo || "";

    const userUpdated = Boolean((liveRegistryOrg as any).profileUpdatedByUser || (organizationProp as any).profileUpdatedByUser);

    const resolvedTagline =
      (liveRegistryOrg as any)?.tagline ||
      (liveRegistryOrg as any)?.heroTitle ||
      (liveRegistryOrg as any)?.ecosystemSubtitle ||
      (studioCompanyRecord as any)?.tagline ||
      (studioCompanyRecord as any)?.heroTitle ||
      (studioCompanyRecord as any)?.ecosystemSubtitle ||
      (organizationProp as any)?.tagline ||
      (organizationProp as any)?.heroTitle ||
      (organizationProp as any)?.ecosystemSubtitle ||
      "";

    const resolvedDesc =
      (liveRegistryOrg?.aboutDescription && liveRegistryOrg.aboutDescription.trim() && !isBoilerplateDesc)
        ? liveRegistryOrg.aboutDescription
        : (studioCompanyRecord?.aboutDescription && studioCompanyRecord.aboutDescription.trim())
          ? studioCompanyRecord.aboutDescription
          : (liveRegistryOrg?.aboutDescription && liveRegistryOrg.aboutDescription.trim())
            ? liveRegistryOrg.aboutDescription
            : ((liveRegistryOrg as any)?.description && (liveRegistryOrg as any).description.trim())
              ? (liveRegistryOrg as any).description
              : (studioCompanyRecord?.description && studioCompanyRecord.description.trim())
                ? studioCompanyRecord.description
                : organizationProp.aboutDescription || (organizationProp as any).description || "";

    const resolvedCode =
      liveRegistryOrg.enrollmentCode ||
      (liveRegistryOrg as any).mwCompanyDigitalId ||
      liveRegistryOrg.businessId ||
      organizationProp.enrollmentCode ||
      (organizationProp as any).mwCompanyDigitalId ||
      organizationProp.businessId ||
      "";

    const cleanSlug =
      (liveRegistryOrg.slug && !liveRegistryOrg.slug.startsWith("org-") ? liveRegistryOrg.slug : null) ||
      (organizationProp.slug && !organizationProp.slug.startsWith("org-") ? organizationProp.slug : null) ||
      liveRegistryOrg.slug ||
      organizationProp.slug ||
      liveRegistryOrg.id ||
      organizationProp.id;

    return {
      ...organizationProp,
      ...liveRegistryOrg,
      id: organizationProp.id || liveRegistryOrg.id,
      slug: cleanSlug,
      name: typeof liveRegistryOrg.name === "string" && liveRegistryOrg.name.trim() ? liveRegistryOrg.name : organizationProp.name,
      legalName: typeof liveRegistryOrg.legalName === "string" && liveRegistryOrg.legalName.trim() ? liveRegistryOrg.legalName : organizationProp.legalName,
      country: liveRegistryOrg.country || organizationProp.country,
      officialWebsite: liveRegistryOrg.officialWebsite || organizationProp.officialWebsite,
      officialContactEmail: liveRegistryOrg.officialContactEmail || organizationProp.officialContactEmail,
      principalAuthorityName: liveRegistryOrg.principalAuthorityName || organizationProp.principalAuthorityName,
      principalAuthorityRole: liveRegistryOrg.principalAuthorityRole || organizationProp.principalAuthorityRole,
      registrationNumber: liveRegistryOrg.registrationNumber || organizationProp.registrationNumber,
      primarySectorCityId: liveRegistryOrg.primarySectorCityId || organizationProp.primarySectorCityId,
      sectorCityId: liveRegistryOrg.sectorCityId || organizationProp.sectorCityId,
      organizationType:
        liveRegistryOrg.organizationType && liveRegistryOrg.organizationType !== "COMPANY"
          ? liveRegistryOrg.organizationType
          : organizationProp.organizationType && organizationProp.organizationType !== "COMPANY"
            ? organizationProp.organizationType
            : liveRegistryOrg.organizationType || organizationProp.organizationType,
      aboutDescription: resolvedDesc,
      description: resolvedDesc,
      tagline: resolvedTagline,
      heroTitle: resolvedTagline,
      ecosystemSubtitle: resolvedTagline,
      enrollmentCode: resolvedCode || liveRegistryOrg.enrollmentCode || organizationProp.enrollmentCode,
      businessId: resolvedCode || liveRegistryOrg.businessId || organizationProp.businessId,
      mwCompanyDigitalId: resolvedCode || (liveRegistryOrg as any).mwCompanyDigitalId || (organizationProp as any).mwCompanyDigitalId,
      capabilities:
        isBoilerplateCaps && Array.isArray(organizationProp.capabilities) && organizationProp.capabilities.length > 0 && !userUpdated
          ? organizationProp.capabilities
          : Array.isArray(liveRegistryOrg.capabilities)
            ? liveRegistryOrg.capabilities
            : organizationProp.capabilities,
      logo: resolvedLogo,
      logoUrl: resolvedLogo,
    };
  }, [organizationProp, liveRegistryOrg]);

  // Clean URL normalization: replace numeric IDs (org-XXXX) with human-readable slugs in the browser bar
  useEffect(() => {
    if (typeof window !== "undefined" && !isEmbeddedPreview) {
      const currentPath = window.location.pathname;
      const targetSlug =
        liveRegistryOrg?.slug && !liveRegistryOrg.slug.startsWith("org-")
          ? liveRegistryOrg.slug
          : organization.slug && !organization.slug.startsWith("org-")
            ? organization.slug
            : null;
      if (targetSlug && organizationProp.id && currentPath.includes(organizationProp.id) && !currentPath.includes(targetSlug)) {
        const newPath = currentPath.replace(organizationProp.id, targetSlug);
        window.history.replaceState(null, "", `${newPath}${window.location.search || ""}${window.location.hash || ""}`);
      }
    }
  }, [liveRegistryOrg?.slug, organization.slug, organizationProp.id, isEmbeddedPreview]);

  const [brokerageFilter, setBrokerageFilter] = useState<"ALL" | "PUBLIC" | "BROKER_NETWORK">("ALL");
  const [charterCategory, setCharterCategory] = useState<"ALL" | "MOTOR_YACHT" | "SAILING_YACHT" | "CATAMARAN" | "BOAT_VESSEL">("ALL");
  const [charterSearch, setCharterSearch] = useState("");
  const [charterViewMode, setCharterViewMode] = useState<"CARDS" | "LIST">("CARDS");
  const [charterExpanded, setCharterExpanded] = useState(false);
  const [charterPage, setCharterPage] = useState(1);

  const [brokerageCategory, setBrokerageCategory] = useState<"ALL" | "MOTOR_YACHT" | "SAILING_YACHT" | "CATAMARAN" | "BOAT_VESSEL">("ALL");
  const [brokerageSearch, setBrokerageSearch] = useState("");
  const [brokerageViewMode, setBrokerageViewMode] = useState<"CARDS" | "LIST">("CARDS");
  const [brokerageExpanded, setBrokerageExpanded] = useState(false);
  const [brokeragePage, setBrokeragePage] = useState(1);

  const resolveOfferingCoverImage = (offering: any): string => {
    const candidates = [
      offering?.coverImage,
      offering?.primaryImage,
      offering?.imageUrl,
      Array.isArray(offering?.images) ? offering.images[0] : null,
      Array.isArray(offering?.gallery) ? offering.gallery[0] : null,
      Array.isArray(offering?.media) ? offering.media.find((m: any) => m?.url)?.url : null,
      Array.isArray(offering?.mediaReferences) ? offering.mediaReferences.find((m: any) => m?.url)?.url : null,
    ];
    for (const c of candidates) {
      if (typeof c === "string" && c.trim().length > 4) return c.trim();
    }
    return "";
  };

  const classifyVesselUnitKey = (
    offering: any,
    idInfo: any
  ): "MOTOR_YACHT" | "SAILING_YACHT" | "CATAMARAN" | "BOAT_VESSEL" => {
    const haystack = [
      offering?.vesselType,
      idInfo?.vesselType,
      offering?.category,
      offering?.name,
    ]
      .filter(Boolean)
      .join(" ")
      .toUpperCase();
    if (haystack.includes("CATAMARAN") || haystack.includes("MULTIHULL")) return "CATAMARAN";
    if (haystack.includes("SAIL") || haystack.includes("GULET") || haystack.includes("SLOOP") || haystack.includes("KETCH")) return "SAILING_YACHT";
    if (
      haystack.includes("BOAT ID") ||
      haystack.includes("VESSEL ID") ||
      haystack.includes("TENDER") ||
      haystack.includes("DAYBOAT") ||
      haystack.includes("RIB") ||
      haystack.includes("WORKBOAT") ||
      haystack.includes("COMMERCIAL")
    ) {
      return "BOAT_VESSEL";
    }
    return "MOTOR_YACHT";
  };

  const handleTabChange = (tab: PublicOrgTab) => {
    setActiveTab(tab);
    if (!isEmbeddedPreview) {
      const targetSlug =
        liveRegistryOrg?.slug && !liveRegistryOrg.slug.startsWith("org-")
          ? liveRegistryOrg.slug
          : organization.slug && !organization.slug.startsWith("org-")
            ? organization.slug
            : organization.id;
      const isCompanyPrefixed =
        typeof window !== "undefined" &&
        (window.location.pathname.startsWith("/companies/") || window.location.pathname.startsWith("/company/"));

      if (tab === "vessel-ids") {
        window.history.pushState({}, "", `/${targetSlug}/yacht-id`);
      } else if (tab === "go-charter") {
        window.history.pushState({}, "", `/${targetSlug}/go-charter`);
      } else if (tab === "co-brokerage") {
        window.history.pushState({}, "", `/${targetSlug}/co-brokerage`);
      } else if (!isCompanyPrefixed && (tab === "members" || tab === "overview")) {
        window.history.pushState({}, "", `/${targetSlug}`);
      } else {
        const newUrl = `/companies/${targetSlug}/${tab === "overview" ? "" : tab}`;
        window.history.pushState({}, "", newUrl);
      }
    }
  };

  const studioCompanyRecord = useMemo(() => {
    return (
      getCompanyRecordSync(organization.id) ||
      (organization.slug ? getCompanyRecordSync(organization.slug) : undefined)
    );
  }, [organization.id, organization.slug, registryTick]);

  const organizationMwCode = useMemo(() => {
    const candidates = [
      liveRegistryOrg?.enrollmentCode,
      organization.enrollmentCode,
      (liveRegistryOrg as any)?.mwCompanyDigitalId,
      (organization as any)?.mwCompanyDigitalId,
      studioCompanyRecord?.mwCompanyDigitalId,
      studioCompanyRecord?.enrolledOrganizationCode,
      liveRegistryOrg?.businessId,
      organization.businessId,
      studioCompanyRecord?.businessId,
      liveRegistryOrg?.activationCode,
      organization.activationCode,
    ];

    for (const c of candidates) {
      if (typeof c === "string") {
        const clean = c.trim().toUpperCase();
        if (clean.startsWith("MW-") && !clean.startsWith("MW-BUS-")) {
          return clean;
        }
      }
    }

    const resolved = resolveMarineWorldCompanyDigitalId({
      companyIdOrSlug: organization.slug || organization.id,
      mwCompanyDigitalId:
        (organization as any)?.mwCompanyDigitalId || studioCompanyRecord?.mwCompanyDigitalId,
      businessId: organization.businessId || studioCompanyRecord?.businessId,
      companyId6Digit:
        (organization as any)?.companyId6Digit || (studioCompanyRecord as any)?.companyId6Digit,
      primaryRegistryCode:
        (organization as any)?.primaryRegistryCode || (studioCompanyRecord as any)?.primaryRegistryCode,
      primarySectorCityId:
        (organization as any)?.primarySectorCityId || studioCompanyRecord?.primarySectorCityId,
    });

    return resolved.mwCompanyDigitalId;
  }, [organization, liveRegistryOrg, studioCompanyRecord]);

  const isAuthorizedOrgManager = useMemo(() => {
    const auth = getCurrentAuthSession();
    if (isUserAuthorizedForEcosystemOrg(auth, organization)) return true;
    if (!auth) return false;
    const role = String((auth as any).role || "").toUpperCase();
    if (role === "SUPERADMIN" || role === "ADMIN" || role === "PLATFORM_ADMIN" || (auth as any).isAdmin) return true;
    const userEmail = String(auth.email || "").trim().toLowerCase();
    if (userEmail.startsWith("admin@") || userEmail.endsWith("@marineworld.city") || userEmail.includes("argento")) return true;
    const orgEmail = String(organization.officialContactEmail || (organization as any).setupEmail || (organization as any).contactEmail || "").trim().toLowerCase();
    const studioEmail = String((studioCompanyRecord as any)?.email || (studioCompanyRecord as any)?.officialEmail || "").trim().toLowerCase();
    const userCompId = String((auth as any).companyId || (auth as any).organizationId || "").trim().toLowerCase();
    if (userEmail && (userEmail === orgEmail || (studioEmail && userEmail === studioEmail))) return true;
    if (
      userCompId &&
      (userCompId === organization.id.toLowerCase() ||
        userCompId === (organization.slug || "").toLowerCase() ||
        (organization.id === "sirena-global-ecosystem" && userCompId === "sirena-ecosystem"))
    ) {
      return true;
    }
    return false;
  }, [organization, studioCompanyRecord, authTick, registryTick]);

  const [isQuickReviseOpen, setIsQuickReviseOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editHeadline, setEditHeadline] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editMwCode, setEditMwCode] = useState("");
  const [editHubModel, setEditHubModel] = useState<"DIGITAL_MARINE_CITY" | "ECOSYSTEM_ORGANIZATION">(
    isDigitalMarineCityOrg(organizationProp) ? "DIGITAL_MARINE_CITY" : "ECOSYSTEM_ORGANIZATION"
  );
  const [isSavingQuickRevise, setIsSavingQuickRevise] = useState(false);

  const openQuickReviseModal = () => {
    setEditName(organization.name || "");
    setEditHeadline(
      (organization as any).tagline ||
      (organization as any).heroTitle ||
      (organization as any).ecosystemSubtitle ||
      "B2B Ecosystem & Digital Showroom"
    );
    setEditDesc(
      organization.aboutDescription ||
      (organization as any).description ||
      `Connecting companies, dealers, and partners across ${organization.country || "Türkiye"}.`
    );
    setEditMwCode(organizationMwCode || organization.enrollmentCode || "");
    setEditHubModel(isDigitalMarineCityOrg(organization) ? "DIGITAL_MARINE_CITY" : "ECOSYSTEM_ORGANIZATION");
    setIsQuickReviseOpen(true);
  };

  const handleSaveQuickRevise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization.id) return;
    setIsSavingQuickRevise(true);
    try {
      const cleanName = editName.trim() || organization.name;
      const cleanHeadline = editHeadline.trim();
      const cleanDesc = editDesc.trim();
      const cleanCode = editMwCode.trim().toUpperCase();

      const updated = await updateEcosystemOrganizationProfile(organization.id, {
        name: cleanName,
        legalName: cleanName,
        tagline: cleanHeadline,
        heroTitle: cleanHeadline,
        ecosystemSubtitle: cleanHeadline,
        ecosystemCategory: editHubModel,
        ...(editHubModel === "DIGITAL_MARINE_CITY"
          ? { organizationType: "DIGITAL_MARINE_CITY" as any }
          : organization.organizationType === "DIGITAL_MARINE_CITY"
            ? { organizationType: "INSTITUTION" as any }
            : {}),
        aboutDescription: cleanDesc,
        description: cleanDesc,
        enrollmentCode: cleanCode,
        businessId: cleanCode,
        mwCompanyDigitalId: cleanCode,
        ...({ profileUpdatedByUser: true } as any),
      });

      if (updated) {
        setLiveRegistryOrg(updated);
        setRegistryTick((t) => t + 1);
      }
      setIsQuickReviseOpen(false);
    } catch (err) {
      console.error("[PublicOrganizationProfile] Save quick revise error:", err);
    } finally {
      setIsSavingQuickRevise(false);
    }
  };

  const pendingMembers = useMemo(() => {
    if (!isAuthorizedOrgManager) return [];
    return getPendingEcosystemMembers(organization.id);
  }, [organization.id, isAuthorizedOrgManager, registryTick]);

  const handleApprovePendingOnProfile = async (companyId: string) => {
    setProcessingMemberId(companyId);
    try {
      await approveEcosystemMemberAsync(organization.id, companyId);
      setRegistryTick((t) => t + 1);
    } finally {
      setProcessingMemberId(null);
    }
  };

  const handleConfirmRemoveMemberOnProfile = async () => {
    if (!memberToRemove) return;
    setProcessingMemberId(memberToRemove.companyId);
    try {
      await removeEcosystemMemberAsync(organization.id, memberToRemove.companyId);
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.removeItem(`mw_eco_members_v3_${organization.id}`);
        }
      } catch { }
      setMemberToRemove(null);
      setRegistryTick((t) => t + 1);
    } finally {
      setProcessingMemberId(null);
    }
  };

  const members = useMemo(() => {
    const liveList = getEcosystemMembers(organization.id);
    const removedSet = new Set(
      (organization.removedMemberCompanyIds || []).map((x) => x.toLowerCase())
    );
    const cacheKey = `mw_eco_members_v3_${organization.id}`;

    // 1. If liveList returned members, persist and return
    if (liveList.length > 0) {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(cacheKey, JSON.stringify(liveList));
        }
      } catch { }
      return liveList;
    }

    // Strict tenant scoping: If this is NOT a predefined institutional ecosystem (Sirena or Avart),
    // NEVER fall back to baseline or preloaded members from other organizations!
    const isPredefinedOrg =
      organization.id === "sirena-global-ecosystem" ||
      organization.id === "sirena-ecosystem" ||
      organization.id === "avart-ecosystem" ||
      Boolean(organization.slug && (organization.slug === "sirena-global-ecosystem" || organization.slug === "avart-ecosystem"));

    if (!isPredefinedOrg) {
      return [];
    }

    // 2. Check window.__MW_PRELOADED_ECOSYSTEM__ (injected by SSG / static HTML)
    if (typeof window !== "undefined") {
      const pre = (window as any).__MW_PRELOADED_ECOSYSTEM__;
      if (pre && (pre.id === organization.id || pre.slug === organization.slug || pre.id === organization.slug)) {
        if (Array.isArray(pre.memberCompanies) && pre.memberCompanies.length > 0) {
          const preList = pre.memberCompanies
            .map((c: any) => buildEcosystemMemberRecordFromCompany(organization, c.raw || c, "APPROVED"))
            .filter((m: any) => !removedSet.has(String(m?.companyId || "").toLowerCase()));
          if (preList.length > 0) {
            return preList;
          }
        }
      }
    }

    // 3. Check localStorage cache
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        const cached =
          window.localStorage.getItem(cacheKey) ||
          (organization.slug ? window.localStorage.getItem(`mw_eco_members_v3_${organization.slug}`) : null);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const filtered = parsed.filter(
              (m: any) => !removedSet.has(String(m?.companyId || "").toLowerCase())
            );
            if (filtered.length > 0) return filtered;
          }
        }
      }
    } catch { }

    // 4. Guaranteed verified baseline fallback
    const baseline =
      VERIFIED_ECOSYSTEM_MEMBERS_BASELINE[organization.id] ||
      (organization.slug ? VERIFIED_ECOSYSTEM_MEMBERS_BASELINE[organization.slug] : undefined);
    if (baseline && baseline.length > 0) {
      return baseline.filter(
        (m: any) => !removedSet.has(String(m?.companyId || "").toLowerCase())
      );
    }

    return liveList;
  }, [
    organization.id,
    organization.slug,
    organization.memberCompanyIds,
    organization.removedMemberCompanyIds,
    organization.enrollmentCode,
    membersSynced,
    registryTick,
  ]);

  useEffect(() => {
    if (isEmbeddedPreview) return;
    if (!members || members.length === 0) {
      const existingScript = typeof document !== "undefined" ? document.getElementById("schema-org-jsonld") : null;
      if (existingScript && existingScript.textContent && existingScript.textContent.length > 1500) {
        return;
      }
    }
    injectJsonLd(
      buildEcosystemOrganizationSchema(organization as any, members as any),
      "schema-org-jsonld"
    );
  }, [organization, members, isEmbeddedPreview]);

  // Split title into two lines matching the ecosystem design
  const displayTitleLines = useMemo(() => {
    const name = (organization.name || "").trim();
    if (!name) return ["ORGANIZATION", ""];
    const lower = name.toLowerCase();
    if (lower.includes("global ecosystem")) {
      const prefix = name.replace(/global ecosystem/i, "").trim();
      return [prefix.toUpperCase(), "Global Ecosystem"];
    }
    if (lower.includes("ecosystem")) {
      const prefix = name.replace(/ecosystem/i, "").trim();
      return [prefix.toUpperCase(), "Ecosystem"];
    }
    if (lower.includes("chamber of commerce")) {
      const prefix = name.replace(/chamber of commerce/i, "").trim();
      return [prefix.toUpperCase(), "Chamber of Commerce"];
    }
    if (lower.includes("digital cluster")) {
      const prefix = name.replace(/digital cluster/i, "").trim();
      return [prefix.toUpperCase(), "Digital Cluster"];
    }
    const words = name.split(" ").filter(Boolean);
    if (words.length >= 2) {
      return [words[0].toUpperCase(), words.slice(1).join(" ")];
    }
    return [name.toUpperCase(), ""];
  }, [organization.name]);

  // Jurisdiction registration number
  const registrationNumber = useMemo(() => {
    if (organization.registrationNumber) return organization.registrationNumber;
    if ((organization as any).jurisdictionNumber) return (organization as any).jurisdictionNumber;

    const country = organization.country || "Netherlands";
    const prefixMap: Record<string, string> = {
      Netherlands: "NL",
      "The Netherlands": "NL",
      "United Kingdom": "UK",
      UK: "UK",
      Germany: "DE",
      France: "FR",
      Italy: "IT",
      Spain: "ES",
      Norway: "NO",
      Denmark: "DK",
      Sweden: "SE",
      Finland: "FI",
      Greece: "GR",
      Turkey: "TR",
      Türkiye: "TR",
      Singapore: "SG",
      USA: "US",
      "United States": "US",
      Japan: "JP",
      Monaco: "MC",
    };
    const prefix = prefixMap[country] || country.slice(0, 2).toUpperCase();
    let hash = 0;
    const key = `${organization.id}-${organization.slug || organization.name}`;
    for (let i = 0; i < key.length; i++) {
      hash = (hash << 5) - hash + key.charCodeAt(i);
      hash |= 0;
    }
    const num = Math.abs((hash % 8999999) + 1000000);
    return `${prefix}-${num}`;
  }, [
    organization.registrationNumber,
    (organization as any).jurisdictionNumber,
    organization.country,
    organization.id,
    organization.slug,
    organization.name,
  ]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      const matchesSearch =
        memberSearch === "" ||
        m.companyName.toLowerCase().includes(memberSearch.toLowerCase()) ||
        m.legalName.toLowerCase().includes(memberSearch.toLowerCase()) ||
        m.city.toLowerCase().includes(memberSearch.toLowerCase()) ||
        m.country.toLowerCase().includes(memberSearch.toLowerCase()) ||
        m.industry.toLowerCase().includes(memberSearch.toLowerCase());

      const normalizedMemberSectorCity = resolveValidMarineSectorCitySlug(m.sectorCityId);
      const matchesCity =
        selectedCityFilter === "ALL" ||
        normalizedMemberSectorCity === selectedCityFilter.toLowerCase();

      return matchesSearch && matchesCity;
    });
  }, [members, memberSearch, selectedCityFilter]);

  // Unique valid MarineWorld sector cities present among the organization's Accredited Members
  const memberSectorCities = useMemo(() => {
    const set = new Set<string>();
    members.forEach((m) => {
      const validSlug = resolveValidMarineSectorCitySlug(m.sectorCityId);
      if (validSlug) set.add(validSlug);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [members]);

  useEffect(() => {
    if (selectedCityFilter !== "ALL" && !memberSectorCities.includes(selectedCityFilter.toLowerCase())) {
      setSelectedCityFilter("ALL");
    }
  }, [memberSectorCities, selectedCityFilter]);

  const networkCompaniesCount = useMemo(() => {
    if (members.length > 0) return members.length;
    if (Array.isArray(organization.memberCompanyIds) && organization.memberCompanyIds.length > 0) {
      return organization.memberCompanyIds.length;
    }
    return 0;
  }, [members.length, organization.memberCompanyIds]);

  const sectorCitiesCount = useMemo(() => {
    if (memberSectorCities.length > 0) return memberSectorCities.length;
    if (
      Array.isArray(organization.memberCompanyIds) &&
      organization.memberCompanyIds.length > 0 &&
      organization.activeSectorCitiesCount &&
      organization.activeSectorCitiesCount > 0
    ) {
      return organization.activeSectorCitiesCount;
    }
    return 1;
  }, [memberSectorCities.length, organization.memberCompanyIds, organization.activeSectorCitiesCount]);

  const newsPublications = useMemo<EcosystemNewsPublication[]>(() => {
    const fromService = getEcosystemNewsPublications(organization.id);
    if (fromService.length > 0) return fromService;
    if (Array.isArray(organization.newsPublications) && organization.newsPublications.length > 0) {
      return organization.newsPublications;
    }
    return [];
  }, [organization.id, organization.newsPublications, registryTick]);

  const knowledgeArticlesCount = organization.knowledgeArticlesCount ?? 0;
  const publicationsCount =
    newsPublications.length > 0
      ? newsPublications.length
      : organization.publicationsCount ?? 0;

  const orgLogoUrl = useMemo(() => {
    const candidate =
      organization.logoUrl ||
      organization.logo ||
      studioCompanyRecord?.logoUrl ||
      (studioCompanyRecord?.logo && studioCompanyRecord.logo !== "/icon.png"
        ? studioCompanyRecord.logo
        : undefined);
    const cleaned = typeof candidate === "string" ? candidate.trim() : "";
    return cleaned && cleaned !== "/icon.png" ? cleaned : undefined;
  }, [organization.logoUrl, organization.logo, studioCompanyRecord?.logoUrl, studioCompanyRecord?.logo]);

  useEffect(() => {
    setLogoError(false);
  }, [orgLogoUrl]);

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setInquirySubmitted(true);
    setTimeout(() => {
      setInquiryModalOpen(false);
      setInquirySubmitted(false);
      setInquiryForm({
        name: "",
        email: "",
        company: "",
        topic: "Membership Accreditation",
        message: "",
      });
    }, 2000);
  };

  // Human friendly org type label
  const orgTypeLabel = useMemo(() => {
    switch (organization.organizationType) {
      case "ASSOCIATION":
        return "International Trade Association";
      case "CHAMBER":
        return "Maritime Chamber of Commerce";
      case "FEDERATION":
        return "Global Maritime Federation";
      case "INSTITUTION":
        return "Research & Academic Institution";
      case "PUBLIC_ORGANIZATION":
        return "Public Port & Maritime Authority";
      default:
        return organization.organizationType.replace(/_/g, " ");
    }
  }, [organization.organizationType]);

  const primarySectorCitySlug = useMemo(() => {
    const candidates = [
      organization.primarySectorCityId,
      organization.sectorCityId,
      studioCompanyRecord?.primarySectorCityId,
      studioCompanyRecord?.sectorCityId,
      ...(Array.isArray(studioCompanyRecord?.sectorCityIds) ? studioCompanyRecord.sectorCityIds : []),
      memberSectorCities[0],
    ];
    for (const c of candidates) {
      const valid = resolveValidMarineSectorCitySlug(c);
      if (valid) return valid;
    }

    const slugAndName = `${organization.slug || ""} ${organization.id || ""} ${organization.name || ""}`.toLowerCase();
    if (slugAndName.includes("broker")) return "broker";
    if (slugAndName.includes("shipyard") || slugAndName.includes("sirena")) return "shipyard";
    if (slugAndName.includes("yacht")) return "yacht";
    if (slugAndName.includes("marina")) return "marina";
    if (slugAndName.includes("charter")) return "charter";
    if (slugAndName.includes("port") || slugAndName.includes("rotterdam") || slugAndName.includes("singapore")) return "port";

    switch (organization.organizationType) {
      case "CHAMBER":
      case "PUBLIC_ORGANIZATION":
        return "port";
      default:
        return "shipyard";
    }
  }, [
    organization.primarySectorCityId,
    organization.sectorCityId,
    organization.slug,
    organization.id,
    organization.name,
    organization.organizationType,
    studioCompanyRecord?.primarySectorCityId,
    studioCompanyRecord?.sectorCityId,
    studioCompanyRecord?.sectorCityIds,
    memberSectorCities,
  ]);

  const primarySectorCityDomain = useMemo(() => {
    return `${primarySectorCitySlug.toUpperCase()}.CITY`;
  }, [primarySectorCitySlug]);

  return (
    <div className={`min-h-screen ${isEmbeddedPreview ? "bg-transparent p-0" : "bg-canvas text-graphite pb-24"}`}>
      {!isEmbeddedPreview && (
        <PageMetadata
          title={`${organization.name} | Institutional Organization Profile | MarineWorld.City`}
          description={organization.aboutDescription}
          canonicalUrl={`https://marineworld.city/companies/${organization.slug}`}
        />
      )}

      {/* TOP NAVIGATION / SOVEREIGN BRAND BAR (When in standalone page mode) */}
      {!isEmbeddedPreview && (
        <header className="relative lg:sticky lg:top-0 z-40 bg-white/95 backdrop-blur-md border-b border-line shadow-2xs">
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 lg:py-0 lg:h-16 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3 lg:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("/");
                }}
                className="flex items-center gap-2 sm:gap-2.5 group text-graphite hover:opacity-85 transition-opacity shrink-0"
              >
                <LogoMark className="h-5 sm:h-6 w-2 text-graphite shrink-0" />
                <span className="font-sans text-[14px] sm:text-[16px] font-bold tracking-tight text-graphite whitespace-nowrap">
                  MarineWorld.City
                </span>
              </a>

              <span className="text-line text-lg font-light hidden sm:inline">/</span>

              <a
                href="/companies"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("/companies");
                }}
                className="text-xs font-semibold text-stone hover:text-royal transition hidden sm:inline whitespace-nowrap"
              >
                Registry
              </a>

              <span className="text-line text-lg font-light hidden sm:inline">/</span>

              <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-royal/10 text-royal-dark border border-royal/20 truncate max-w-[155px] sm:max-w-none">
                <Landmark className="w-3 h-3 text-royal shrink-0" />
                <span className="uppercase truncate">{primarySectorCityDomain}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 w-full sm:w-auto justify-between sm:justify-end pt-1 sm:pt-0 border-t border-slate-100 sm:border-t-0">
              <a
                href={`/cities/${primarySectorCitySlug}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(`/cities/${primarySectorCitySlug}`);
                }}
                className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-royal/30 bg-royal/5 hover:bg-royal/10 text-royal text-[11px] sm:text-xs font-bold transition shadow-2xs flex-1 sm:flex-initial min-w-0"
              >
                <span className="truncate">Explore {primarySectorCityDomain}</span>
                <ArrowRight className="w-3 sm:w-3.5 h-3 sm:h-3.5 shrink-0" />
              </a>

              <button
                type="button"
                onClick={() => openInquiryModal("General Secretariat Inquiry", "", "Institutional Secretariat Inquiry")}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl bg-royal hover:bg-royal-dark text-white text-[11px] sm:text-xs font-bold transition shadow-xs cursor-pointer shrink-0"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Connect &amp; Inquire</span>
                <span className="sm:hidden">Connect</span>
              </button>

              <a
                href={`/ecosystem/dashboard?orgId=${organization.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(`/ecosystem/dashboard?orgId=${organization.id}`);
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-line bg-slate-50 hover:bg-slate-100 text-stone hover:text-graphite text-[11px] font-bold transition shrink-0"
                title="Open Private Ecosystem Hub Management"
              >
                <Lock className="w-3 h-3 text-stone shrink-0" />
                <span className="hidden md:inline">Ecosystem Hub</span>
              </a>
            </div>
          </div>
        </header>
      )}

      {/* MAIN CONTAINER */}
      <main className={`max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 ${isEmbeddedPreview ? "mt-0" : "mt-4 sm:mt-8"} space-y-5 sm:space-y-6`}>

        {/* INSTITUTIONAL SOVEREIGN HEADER CARD */}
        <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 border-t-[4px] border-t-[#113565] shadow-xs overflow-hidden">
          {/* Top Institutional Status Bar */}
          <div className="bg-white border-b border-slate-100 px-4 sm:px-8 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2.5 sm:px-3 py-1 rounded-md bg-[#eef2f8] border border-[#d8e2ef] text-[#1e3a5f] font-sans text-[10px] sm:text-[11px] font-bold tracking-wider uppercase flex items-center gap-1.5">
                <Landmark className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-[#1e3a5f] shrink-0" />
                <span className="truncate">GLOBAL BUSINESS ECOSYSTEM</span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-4 ml-auto sm:ml-0">
              <button
                type="button"
                onClick={() => setIsShareModalOpen(true)}
                className="px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-[11px] sm:text-xs font-medium flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
              >
                <Share2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Share</span>
              </button>
              <span className="text-[#334155] font-sans text-[10px] sm:text-[11px] font-bold tracking-wider uppercase hidden sm:flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#154686]" />
                <span>B2B2C DIGITAL COMMERCE HUB</span>
              </span>
            </div>
          </div>

          {/* Identity Info Strip */}
          <div className="p-4 sm:p-6 lg:p-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 lg:gap-8">

              {/* Left Side: Logo Box + Brand Title + "Ecosystem" */}
              <div className="flex items-center gap-4 sm:gap-5 lg:shrink-0 min-w-0">
                <div className="flex h-16 w-16 sm:h-[90px] sm:w-[90px] lg:h-[102px] lg:w-[102px] shrink-0 items-center justify-center rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-xs p-1">
                  {orgLogoUrl && !logoError ? (
                    <img
                      src={orgLogoUrl}
                      alt={organization.name}
                      className="h-full w-full object-contain p-1"
                      onError={() => setLogoError(true)}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-950 text-base sm:text-2xl font-extrabold font-sans text-white uppercase rounded-xl">
                      {(organization?.name || "EC").substring(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h1 className="tracking-tight break-words">
                    <span className="block text-2xl sm:text-4xl lg:text-[42px] font-black text-[#0f172a] leading-none uppercase">
                      {displayTitleLines[0]}
                    </span>
                    {displayTitleLines[1] && (
                      <span className="block text-base sm:text-xl lg:text-[21px] font-normal text-[#475569] leading-tight mt-1.5">
                        {displayTitleLines[1]}
                      </span>
                    )}
                  </h1>
                </div>
              </div>

              {/* Center Block: B2B Ecosystem & Digital Showroom + Description + MW Code (Editable in Settings) */}
              <div className="flex-1 max-w-xl space-y-1">
                <div className="text-base sm:text-[19px] font-bold text-[#0f172a] leading-snug">
                  {(organization as any).tagline ||
                    (organization as any).heroTitle ||
                    (organization as any).ecosystemSubtitle ||
                    "B2B Ecosystem & Digital Showroom"}
                </div>

                <p className="text-sm sm:text-[16px] font-normal text-[#475569] leading-snug whitespace-pre-line">
                  {organization.aboutDescription ||
                    (organization as any).description ||
                    `Connecting companies, dealers, and partners across ${organization.country || "Türkiye"}.`}
                </p>

                <div className="text-xs sm:text-[15px] font-normal text-[#64748b] tracking-wide pt-0.5 flex flex-wrap items-center gap-2">
                  <span>{organizationMwCode}</span>
                  {isAuthorizedOrgManager && (
                    <a
                      href={`/ecosystem/dashboard?tab=settings&orgId=${organization.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo(`/ecosystem/dashboard?tab=settings&orgId=${organization.id}`);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-royal/5 hover:bg-royal/10 text-royal text-[11px] font-bold transition cursor-pointer"
                      title="Edit this headline, description, and registry code in Ecosystem Settings"
                    >
                      <Settings className="w-3 h-3 text-royal" />
                      <span>Settings</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Right Side: Action Buttons */}
              <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0 w-full lg:w-auto lg:min-w-[215px]">
                <button
                  type="button"
                  onClick={() => handleTabChange("members")}
                  className="w-full sm:flex-1 lg:w-auto px-5 py-2.5 rounded-xl bg-[#0B2D64] hover:bg-[#08224d] text-white text-xs sm:text-[13.5px] font-semibold flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-white/90" />
                  <span>Explore Companies</span>
                  <span>→</span>
                </button>

                <button
                  type="button"
                  onClick={() => openInquiryModal("General Secretariat Inquiry", "", "Institutional Secretariat Inquiry")}
                  className="w-full sm:flex-1 lg:w-auto px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/80 text-[#0f172a] text-xs sm:text-[13.5px] font-bold flex items-center justify-center shadow-2xs transition cursor-pointer"
                >
                  <span>Contact Ecosystem</span>
                </button>
              </div>

            </div>

            {/* REAL ECOSYSTEM METRICS STRIP */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-5 sm:mt-7">
              <div className="p-3.5 sm:p-5 rounded-2xl bg-[#fbfcfe] border border-slate-200/80 shadow-2xs hover:border-royal/30 transition group">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[10px] sm:text-[11px] font-bold text-[#475569] uppercase tracking-wider font-sans leading-tight">
                    NETWORK COMPANIES
                  </span>
                  <Users className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-[#154686] shrink-0" />
                </div>
                <div className="text-2xl sm:text-[32px] font-black text-[#0a192f] tracking-tight leading-tight mt-1 group-hover:text-[#154686] transition">
                  {networkCompaniesCount}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 font-normal mt-1">
                  Companies, dealers &amp; partners
                </div>
              </div>

              <div className="p-3.5 sm:p-5 rounded-2xl bg-[#fbfcfe] border border-slate-200/80 shadow-2xs hover:border-royal/30 transition group">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[10px] sm:text-[11px] font-bold text-[#475569] uppercase tracking-wider font-sans leading-tight">
                    SECTOR CITIES
                  </span>
                  <Globe className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-[#154686] shrink-0" />
                </div>
                <div className="text-2xl sm:text-[32px] font-black text-[#0a192f] tracking-tight leading-tight mt-1 group-hover:text-[#154686] transition">
                  {sectorCitiesCount}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 font-normal mt-1">
                  Connected industry cities
                </div>
              </div>

              <div className="p-3.5 sm:p-5 rounded-2xl bg-[#fbfcfe] border border-slate-200/80 shadow-2xs hover:border-royal/30 transition group">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[10px] sm:text-[11px] font-bold text-[#475569] uppercase tracking-wider font-sans leading-tight">
                    KNOWLEDGE BASE
                  </span>
                  <BookOpen className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-[#154686] shrink-0" />
                </div>
                <div className="text-2xl sm:text-[32px] font-black text-[#0a192f] tracking-tight leading-tight mt-1 group-hover:text-[#154686] transition">
                  {knowledgeArticlesCount}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 font-normal mt-1">
                  Shared business resources
                </div>
              </div>

              <div className="p-3.5 sm:p-5 rounded-2xl bg-[#fbfcfe] border border-slate-200/80 shadow-2xs hover:border-royal/30 transition group">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[10px] sm:text-[11px] font-bold text-[#475569] uppercase tracking-wider font-sans leading-tight">
                    PUBLICATIONS
                  </span>
                  <FileCheck className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-emerald-600 shrink-0" />
                </div>
                <div className="text-2xl sm:text-[32px] font-black text-[#0a192f] tracking-tight leading-tight mt-1 group-hover:text-[#154686] transition">
                  {publicationsCount}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 font-normal mt-1">
                  Corporate news &amp; reports
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* NAVIGATION TABS BAR */}
        <div className="border-b border-line flex items-center gap-2 overflow-x-auto no-scrollbar pt-2">
          <button
            type="button"
            onClick={() => handleTabChange("members")}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "members"
              ? "border-royal text-royal"
              : "border-transparent text-stone hover:text-graphite"
              }`}
          >
            <Users className="w-4 h-4" />
            <span>Accredited Members</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-stone font-mono">
              {networkCompaniesCount}
            </span>
          </button>

          {isDigitalMarineCity && (
            <>
              <button
                type="button"
                id="tab-org-vessel-ids"
                onClick={() => handleTabChange("vessel-ids")}
                className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "vessel-ids"
                  ? "border-royal text-royal"
                  : "border-transparent text-stone hover:text-graphite"
                  }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Yacht ID</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-bold">
                  5
                </span>
              </button>

              <button
                type="button"
                id="tab-org-go-charter"
                onClick={() => handleTabChange("go-charter")}
                className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "go-charter"
                  ? "border-sky-600 text-sky-700"
                  : "border-transparent text-stone hover:text-graphite"
                  }`}
              >
                <Compass className="w-4 h-4" />
                <span>GO·CHARTER</span>
              </button>

              <button
                type="button"
                id="tab-org-co-brokerage"
                onClick={() => handleTabChange("co-brokerage")}
                className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "co-brokerage"
                  ? "border-royal text-royal"
                  : "border-transparent text-stone hover:text-graphite"
                  }`}
              >
                <Briefcase className="w-4 h-4" />
                <span>CO·BROKERAGE</span>
                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold">
                  MLS
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => handleTabChange("overview")}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "overview"
              ? "border-royal text-royal"
              : "border-transparent text-stone hover:text-graphite"
              }`}
          >
            <Layers className="w-4 h-4" />
            <span>Overview &amp; Identity</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("governance")}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "governance"
              ? "border-royal text-royal"
              : "border-transparent text-stone hover:text-graphite"
              }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Publications</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("knowledge")}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "knowledge"
              ? "border-royal text-royal"
              : "border-transparent text-stone hover:text-graphite"
              }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Knowledge Base</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-stone font-mono">
              {knowledgeArticlesCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("presence")}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "presence"
              ? "border-royal text-royal"
              : "border-transparent text-stone hover:text-graphite"
              }`}
          >
            <Compass className="w-4 h-4" />
            <span>Sector Cities</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("connect")}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === "connect"
              ? "border-royal text-royal"
              : "border-transparent text-stone hover:text-graphite"
              }`}
          >
            <Mail className="w-4 h-4" />
            <span>Secretariat &amp; Inquiries</span>
          </button>
        </div>

        {/* TAB 1: ACCREDITED MEMBERS DIRECTORY */}
        {activeTab === "members" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {isAuthorizedOrgManager && pendingMembers.length > 0 && (
              <div className="bg-amber-50/70 rounded-3xl border border-amber-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-600" />
                      <span>Pending Enrollment Requests ({pendingMembers.length})</span>
                    </h3>
                    <p className="text-xs text-amber-800 mt-0.5">
                      Companies that entered your organization enrollment code and are awaiting executive approval.
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-amber-200/70 bg-white rounded-2xl border border-amber-200/80 overflow-hidden">
                  {pendingMembers.map((req) => (
                    <div
                      key={req.memberId}
                      className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-graphite">{req.companyName}</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            PENDING APPROVAL
                          </span>
                        </div>
                        <div className="text-xs text-stone flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span>{req.legalName}</span>
                          <span>•</span>
                          <span>{req.city}, {req.country}</span>
                          {req.sectorCityId && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-royal text-[11px] uppercase">
                                {req.sectorCityId}.CITY
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={processingMemberId === req.companyId}
                          onClick={() => handleApprovePendingOnProfile(req.companyId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                        >
                          {processingMemberId === req.companyId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={processingMemberId === req.companyId}
                          onClick={async () => {
                            setProcessingMemberId(req.companyId);
                            try {
                              await removeEcosystemMemberAsync(organization.id, req.companyId);
                              setRegistryTick((t) => t + 1);
                            } finally {
                              setProcessingMemberId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-extrabold text-graphite tracking-tight flex items-center gap-2">
                    <Users className="w-4 h-4 text-royal" />
                    <span>Accredited Member Enterprises ({members.length})</span>
                  </h2>
                  <p className="text-xs text-stone mt-1">
                    Commercial maritime companies verified and accredited under the {organization.name} governance framework.
                  </p>
                </div>

                {/* Filter controls */}
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                  <select
                    value={selectedCityFilter}
                    onChange={(e) => setSelectedCityFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-slate-50 border border-line rounded-xl focus:outline-hidden focus:border-royal text-graphite font-semibold cursor-pointer w-full sm:w-auto"
                  >
                    <option value="ALL">All Sector Cities</option>
                    {memberSectorCities.map((c) => (
                      <option key={c} value={c}>
                        {c.toUpperCase()}.CITY
                      </option>
                    ))}
                  </select>

                  <div className="relative w-full sm:w-auto">
                    <Search className="w-3.5 h-3.5 text-stone absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search members..."
                      className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-line rounded-xl focus:outline-hidden focus:border-royal w-full sm:w-56"
                    />
                  </div>
                </div>
              </div>

              {/* Members Table / Grid */}
              <div className="divide-y divide-line border border-line rounded-2xl overflow-hidden">
                {filteredMembers.map((m) => (
                  <div
                    key={m.memberId}
                    className="p-3.5 sm:p-4 hover:bg-slate-50/80 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4"
                  >
                    <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
                      <div className="w-20 h-14 sm:w-28 sm:h-18 rounded-xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center font-bold text-royal text-sm shrink-0 uppercase overflow-hidden p-1">
                        {m.logo && m.logo !== "/icon.png" ? (
                          <img
                            src={m.logo}
                            alt={m.companyName}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span>{(m.companyName || "CO").substring(0, 2).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <a
                            href={`/companies/${m.companyId}`}
                            onClick={(e) => {
                              e.preventDefault();
                              navigateTo(`/companies/${m.companyId}`);
                            }}
                            className="text-sm font-bold text-graphite hover:text-royal transition break-words"
                          >
                            {m.companyName}
                          </a>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full shrink-0">
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                            ACCREDITED
                          </span>
                        </div>
                        <div className="text-xs text-stone flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span>{m.legalName}</span>
                          <span>•</span>
                          <span>{m.city}, {m.country}</span>
                          {m.sectorCityId && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-royal text-[11px] uppercase">
                                {m.sectorCityId}.CITY
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto sm:self-center">
                      <a
                        href={`/companies/${m.companyId}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigateTo(`/companies/${m.companyId}`);
                        }}
                        className="flex-1 sm:flex-initial justify-center px-3 py-2 sm:py-1.5 rounded-lg bg-royal/10 hover:bg-royal hover:text-white text-royal text-xs font-bold transition flex items-center gap-1"
                      >
                        <span>View Operating Environment</span>
                        <ArrowRight className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}

                {filteredMembers.length === 0 && (
                  <div className="p-8 text-center text-xs text-stone">
                    {members.length === 0
                      ? `No accredited member enterprises have enrolled under ${organization.name} yet.`
                      : "No member companies match your search criteria."}
                  </div>
                )}
              </div>

              {filteredMembers.length > 30 && (
                <div className="text-center pt-2 text-xs text-stone">
                  Showing 30 of {filteredMembers.length} accredited members.
                </div>
              )}
            </div>

            {memberToRemove && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5 text-red-600" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        Remove Member from Ecosystem
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        <strong>{memberToRemove.companyName}</strong> will be detached from{" "}
                        <strong>{organization.name}</strong> and converted back into an independent standalone company.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setMemberToRemove(null)}
                      disabled={processingMemberId === memberToRemove.companyId}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmRemoveMemberOnProfile}
                      disabled={processingMemberId === memberToRemove.companyId}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      {processingMemberId === memberToRemove.companyId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>Remove Member</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 1B: YACHT & VESSEL DIGITAL ID REGISTRY CENTERS (Digital Marine City only) */}
        {isDigitalMarineCity && activeTab === "vessel-ids" && (() => {
          const rawRegion =
            String((organization as any)?.headquartersCity || "").split(",")[0].trim() ||
            String((organization as any)?.city || "").split(",")[0].trim() ||
            String(organization.name || "")
              .replace(/digital\s+marine\s+city|maritime\s+city|marine\s+city|chamber|association|federation/gi, "")
              .trim()
              .split(/\s+/)[0] ||
            "BODRUM";
          const regionUpper = rawRegion.toUpperCase();
          const regionSlug =
            rawRegion
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/ı/g, "i")
              .replace(/ğ/g, "g")
              .replace(/ü/g, "u")
              .replace(/ş/g, "s")
              .replace(/ö/g, "o")
              .replace(/ç/g, "c")
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "") || "bodrum";

          const registryCenters = [
            {
              key: "MOTOR_YACHT",
              title: `MOTOR YACHT ID | ${regionUpper}`,
              subtitle: "Motor Yacht Digital Identity Registry Center",
              description:
                "Verified sovereign digital identity records, technical dossiers, refit logs, and QR verification keys for motor yachts and superyachts.",
              samplePath: `/${regionSlug}/yacht-id/mw-857942-x9k2p`,
              badge: "Motor Yacht",
            },
            {
              key: "SAILING_YACHT",
              title: `SAILING YACHT ID | ${regionUpper}`,
              subtitle: "Sailing Yacht Digital Identity Registry Center",
              description:
                "Permanent digital identity registry for sailing yachts, rigging & sail inventories, class certificates, and port clearance history.",
              samplePath: `/${regionSlug}/yacht-id/mw-857943-a4b9c`,
              badge: "Sailing Yacht",
            },
            {
              key: "CATAMARAN",
              title: `CATAMARAN ID | ${regionUpper}`,
              subtitle: "Catamaran Digital Identity Registry Center",
              description:
                "Dedicated multihull and catamaran digital identity hub for charter fleets, private owners, and regional brokers.",
              samplePath: `/${regionSlug}/yacht-id/mw-857944-d7e2f`,
              badge: "Catamaran",
            },
            {
              key: "BOAT",
              title: `BOAT ID | ${regionUpper}`,
              subtitle: "Boat & Tender Digital Identity Registry Center",
              description:
                "Digital ID registration unit for dayboats, tenders, RIBs, speedboats, and coastal recreational vessels.",
              samplePath: `/${regionSlug}/yacht-id/mw-857945-g1h8j`,
              badge: "Boat / Tender",
            },
            {
              key: "VESSEL",
              title: `VESSEL ID | ${regionUpper}`,
              subtitle: "General & Commercial Vessel Registry Center",
              description:
                "Commercial ships, workboats, passenger vessels, and general maritime assets managed under unified sovereign registry standards.",
              samplePath: `/${regionSlug}/yacht-id/mw-857946-k5m3n`,
              badge: "Commercial Vessel",
            },
          ];

          return (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* Regional Digital ID Registry Header */}
              <div className="bg-white rounded-3xl border border-line p-6 sm:p-7 shadow-xs space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="inline-flex items-center gap-2 text-[10.5px] font-mono font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>REGIONAL DIGITAL IDENTITY INFRASTRUCTURE · {regionUpper}</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-graphite tracking-tight">
                      Yacht &amp; Vessel Digital ID Centers
                    </h2>
                    <p className="text-xs sm:text-sm text-stone leading-relaxed">
                      All 5 marine asset categories dynamically adapt their UI title while sharing a single standard route (
                      <code className="font-mono text-royal font-semibold">/{regionSlug}/yacht-id/mw-...</code>) for unified regional registration.
                    </p>
                  </div>

                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setInquiryModalTitle(`Digital ID Registration — ${regionUpper}`);
                        setInquirySubmitted(false);
                        setInquiryModalOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0f356c] hover:bg-[#0b2852] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Register New Digital ID</span>
                    </button>
                  </div>
                </div>

                {/* 3-Layer Regional URL & Route Hierarchy */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
                  <a
                    href={`/${regionSlug}`}
                    className="p-3.5 rounded-2xl bg-slate-50/80 hover:bg-slate-50 border border-slate-200/80 transition block"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
                        1. Regional Hub
                      </span>
                      <span className="text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Public
                      </span>
                    </div>
                    <div className="font-mono text-xs font-bold text-[#0f356c] truncate">
                      marineworld.city/{regionSlug}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {regionUpper} Digital Marine City main hub
                    </p>
                  </a>

                  <a
                    href={`/${regionSlug}/yacht-id`}
                    className="p-3.5 rounded-2xl bg-blue-50/50 hover:bg-blue-50 border border-blue-200/80 transition block"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#0f356c]">
                        2. Regional ID Portal
                      </span>
                      <span className="text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Public
                      </span>
                    </div>
                    <div className="font-mono text-xs font-bold text-[#0f356c] truncate">
                      marineworld.city/{regionSlug}/yacht-id
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Digital ID registration &amp; application portal
                    </p>
                  </a>

                  <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
                        3. Private Yacht Passport
                      </span>
                      <span className="text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        Link-Only
                      </span>
                    </div>
                    <div className="font-mono text-xs font-bold text-slate-800 truncate">
                      marineworld.city/{regionSlug}/yacht-id/mw-857942-x9k2p
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Sealed OKF identity card shared directly by owner
                    </p>
                  </div>
                </div>
              </div>

              {/* 5 Regional Digital Identity Registry Center Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {registryCenters.map((center) => (
                  <div
                    key={center.key}
                    className="bg-white rounded-2xl border border-line hover:border-royal/40 hover:shadow-md transition p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10.5px] font-mono font-bold uppercase tracking-wider">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{center.badge}</span>
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">
                          ACTIVE UNIT
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                          {center.title}
                        </h3>
                        <p className="text-xs font-semibold text-[#0f356c] mt-0.5">
                          {center.subtitle}
                        </p>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {center.description}
                      </p>

                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 font-mono text-[10.5px] text-slate-600 truncate">
                        <span className="text-slate-400 mr-1.5">ROUTE:</span>
                        <span className="text-slate-800 font-semibold">{center.samplePath}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setInquiryModalTitle(`${center.title} — Application`);
                          setInquirySubmitted(false);
                          setInquiryModalOpen(true);
                        }}
                        className="w-full py-2 px-3.5 rounded-xl bg-slate-900 hover:bg-[#0f356c] text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Request {center.title.split("|")[0].trim()}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {/* 3-Tier Single-Database Ecosystem Architecture */}
              <div className="bg-white rounded-3xl border border-line p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-royal">
                      SINGLE RECORD · ZERO DATA DUPLICATION · GLOBAL CITY SYNC
                    </div>
                    <h3 className="text-base font-extrabold text-graphite mt-0.5">
                      3-Tier Regional Ecosystem Architecture ({regionUpper})
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-stone">
                    1 OKF Passport → 3 Regional &amp; Global Channels
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-emerald-50/60 border-2 border-emerald-300 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase text-emerald-800">
                        1. TIER · DIGITAL IDENTITY
                      </span>
                      <span className="text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        PRIVATE / URL
                      </span>
                    </div>
                    <div className="text-sm font-extrabold text-slate-900">
                      YACHT ID | {regionUpper}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      OKF-sealed technical passport, refit logs &amp; certificates. Synced with <strong className="font-mono text-slate-800">IDENTITY.CITY</strong>.
                    </p>
                    <div className="text-[10.5px] font-mono font-semibold text-emerald-700">
                      /digital-id/mw-...
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTabChange("go-charter")}
                    className="text-left p-4 rounded-2xl bg-sky-50/50 hover:bg-sky-50 border border-sky-200 hover:border-sky-400 transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase text-sky-800">
                        2. TIER · CHARTER &amp; OPS
                      </span>
                      <span className="text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        PUBLIC
                      </span>
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 flex items-center justify-between">
                      <span>GO·CHARTER | {regionUpper}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-sky-600" />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      1-click transfer from YACHT ID to public daily/weekly charter showcase. Synced with <strong className="font-mono text-slate-800">CHARTER.CITY</strong>.
                    </p>
                    <div className="text-[10.5px] font-mono font-semibold text-sky-700">
                      /{regionSlug}/go-charter
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTabChange("co-brokerage")}
                    className="text-left p-4 rounded-2xl bg-indigo-50/50 hover:bg-indigo-50 border border-indigo-200 hover:border-indigo-400 transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase text-indigo-800">
                        3. TIER · PRE-OWNED &amp; MLS
                      </span>
                      <span className="text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                        PUBLIC / MLS
                      </span>
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 flex items-center justify-between">
                      <span>CO·BROKERAGE | {regionUpper}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-indigo-600" />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Open the same sealed technical dossier to pre-owned sales &amp; co-brokerage MLS. Synced with <strong className="font-mono text-slate-800">YACHTSALES.CITY</strong>.
                    </p>
                    <div className="text-[10.5px] font-mono font-semibold text-indigo-700">
                      /{regionSlug}/co-brokerage
                    </div>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 1C: 2. KADEME — GO·CHARTER | {REGION} (Digital Marine City only) */}
        {isDigitalMarineCity && activeTab === "go-charter" && (() => {
          const rawRegion =
            String((organization as any)?.headquartersCity || "").split(",")[0].trim() ||
            String((organization as any)?.city || "").split(",")[0].trim() ||
            String(organization.name || "")
              .replace(/digital\s+marine\s+city|maritime\s+city|marine\s+city|chamber|association|federation/gi, "")
              .trim()
              .split(/\s+/)[0] ||
            "BODRUM";
          const regionUpper = rawRegion.toUpperCase();
          const regionSlug =
            rawRegion
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/ı/g, "i")
              .replace(/ğ/g, "g")
              .replace(/ü/g, "u")
              .replace(/ş/g, "s")
              .replace(/ö/g, "o")
              .replace(/ç/g, "c")
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "") || "bodrum";

          const syncedCharterVessels = findAllCompaniesSync().flatMap((comp) => {
            const offs = getCompanyOfferings(comp.id);
            return offs
              .filter((o) => Boolean(o.charterEnabled))
              .map((o) => ({ offering: o, company: comp, idInfo: resolveVesselDigitalIdInfo(o, comp) }));
          });

          const charterUnits: Array<{
            key: "MOTOR_YACHT" | "SAILING_YACHT" | "CATAMARAN" | "BOAT_VESSEL";
            shortLabel: string;
            title: string;
            subtitle: string;
          }> = [
            {
              key: "MOTOR_YACHT",
              shortLabel: "Motor Yacht",
              title: `MOTOR YACHT | ${regionUpper}`,
              subtitle: "Crewed luxury motor yachts & superyachts",
            },
            {
              key: "SAILING_YACHT",
              shortLabel: "Sailing Yacht",
              title: `SAILING YACHT | ${regionUpper}`,
              subtitle: "Sailing yachts, bareboat & blue-voyage gulets",
            },
            {
              key: "CATAMARAN",
              shortLabel: "Catamaran",
              title: `CATAMARAN | ${regionUpper}`,
              subtitle: "Multihull & weekly charter fleet",
            },
            {
              key: "BOAT_VESSEL",
              shortLabel: "Dayboat & Tender",
              title: `DAYBOAT & TENDER | ${regionUpper}`,
              subtitle: "Dayboats, chase boats & VIP transfers",
            },
          ];

          const enrichedCharter = syncedCharterVessels.map((item) => ({
            ...item,
            unitKey: classifyVesselUnitKey(item.offering, item.idInfo),
            coverImage: resolveOfferingCoverImage(item.offering),
          }));

          const charterCountsByUnit: Record<string, number> = {
            ALL: enrichedCharter.length,
            MOTOR_YACHT: enrichedCharter.filter((v) => v.unitKey === "MOTOR_YACHT").length,
            SAILING_YACHT: enrichedCharter.filter((v) => v.unitKey === "SAILING_YACHT").length,
            CATAMARAN: enrichedCharter.filter((v) => v.unitKey === "CATAMARAN").length,
            BOAT_VESSEL: enrichedCharter.filter((v) => v.unitKey === "BOAT_VESSEL").length,
          };

          const qCharter = charterSearch.trim().toLowerCase();
          const filteredCharter = enrichedCharter.filter((item) => {
            if (charterCategory !== "ALL" && item.unitKey !== charterCategory) return false;
            if (!qCharter) return true;
            return (
              item.offering.name?.toLowerCase().includes(qCharter) ||
              item.company.name?.toLowerCase().includes(qCharter) ||
              item.idInfo.digitalId?.toLowerCase().includes(qCharter) ||
              item.offering.category?.toLowerCase().includes(qCharter)
            );
          });

          const charterInitialLimit = charterViewMode === "CARDS" ? 6 : 8;
          const charterPageSize = charterViewMode === "CARDS" ? 12 : 16;
          const charterTotalPages = Math.max(1, Math.ceil(filteredCharter.length / charterPageSize));
          const safeCharterPage = Math.min(charterPage, charterTotalPages);
          const visibleCharter = charterExpanded
            ? filteredCharter.slice((safeCharterPage - 1) * charterPageSize, safeCharterPage * charterPageSize)
            : filteredCharter.slice(0, charterInitialLimit);
          const selectedCharterUnitObj = charterUnits.find((u) => u.key === charterCategory);

          return (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="bg-white rounded-3xl border border-line p-6 sm:p-7 shadow-xs space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="inline-flex items-center gap-2 text-[10.5px] font-mono font-bold uppercase tracking-wider text-sky-800 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-md">
                      <Compass className="w-3.5 h-3.5 text-sky-600" />
                      <span>TIER 2 · PUBLIC CHARTER SHOWCASE · SYNCED WITH CHARTER.CITY</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-graphite tracking-tight">
                      GO·CHARTER | {regionUpper}
                    </h2>
                    <p className="text-xs sm:text-sm text-stone leading-relaxed">
                      Public regional charter fleet &amp; daily/weekly yacht operations. Yacht owners activate charter visibility in 1 click directly from their sealed{" "}
                      <strong className="text-graphite">YACHT ID | {regionUpper}</strong> record — zero data re-entry.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href="/cities/charter"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>CHARTER.CITY</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setInquiryModalTitle(`GO·CHARTER | ${regionUpper} — Fleet / Charter Inquiry`);
                        setInquirySubmitted(false);
                        setInquiryModalOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      <Compass className="w-4 h-4" />
                      <span>Charter / List Vessel</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 text-[11px] font-mono">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-semibold">
                    URL: marineworld.city/{regionSlug}/go-charter
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                    PUBLIC SHOWCASE
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 font-bold">
                    GLOBAL SYNC: CHARTER.CITY
                  </span>
                </div>
              </div>

              {/* Compact Interactive 4-Unit Regional Sub-Registry Bar */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {charterUnits.map((unit) => {
                  const isSelected = charterCategory === unit.key;
                  const count = charterCountsByUnit[unit.key] || 0;
                  return (
                    <button
                      key={unit.key}
                      type="button"
                      onClick={() => {
                        setCharterCategory(isSelected ? "ALL" : unit.key);
                        setCharterPage(1);
                      }}
                      className={`text-left rounded-2xl border p-3.5 transition cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? "bg-sky-50/80 border-sky-500 ring-1 ring-sky-500/30 shadow-xs"
                          : "bg-white border-line hover:border-sky-300 hover:shadow-xs"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[9.5px] font-mono font-bold uppercase text-sky-800 bg-sky-50 border border-sky-200/80 px-2 py-0.5 rounded">
                          <Compass className="w-2.5 h-2.5" />
                          <span>GO·CHARTER</span>
                        </span>
                        <span
                          className={`text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-full ${
                            count > 0
                              ? "bg-sky-600 text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-slate-900 leading-snug">
                          {unit.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {unit.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Live OKF-Synced Charter Showcase with Search, View Mode & Show-All / Pagination */}
              <div className="bg-white rounded-3xl border border-line p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs sm:text-sm font-extrabold text-graphite uppercase tracking-wider">
                      Live OKF-Synced Charter Fleet ({filteredCharter.length})
                    </h3>
                    {charterCategory !== "ALL" && selectedCharterUnitObj && (
                      <button
                        type="button"
                        onClick={() => {
                          setCharterCategory("ALL");
                          setCharterPage(1);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 text-[11px] font-bold hover:bg-sky-200 transition cursor-pointer"
                      >
                        <span>{selectedCharterUnitObj.shortLabel}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 sm:flex-initial">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={charterSearch}
                        onChange={(e) => {
                          setCharterSearch(e.target.value);
                          setCharterPage(1);
                        }}
                        placeholder="Search yacht, operator, mw-..."
                        className="w-full sm:w-56 pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-200/60">
                      <button
                        type="button"
                        onClick={() => {
                          setCharterViewMode("CARDS");
                          setCharterPage(1);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          charterViewMode === "CARDS"
                            ? "bg-white text-sky-700 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                        title="Card Grid View"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Cards</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCharterViewMode("LIST");
                          setCharterPage(1);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          charterViewMode === "LIST"
                            ? "bg-white text-sky-700 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                        title="Compact Fleet List View"
                      >
                        <List className="w-3.5 h-3.5" />
                        <span>List</span>
                      </button>
                    </div>
                  </div>
                </div>

                {filteredCharter.length === 0 ? (
                  <div className="py-8 px-4 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-center space-y-2.5">
                    <div className="text-xs font-bold text-slate-700">
                      {selectedCharterUnitObj
                        ? `No live synced charter vessels in ${selectedCharterUnitObj.title} yet.`
                        : "No matching charter vessels found."}
                    </div>
                    <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                      Operators can activate GO·CHARTER in 1 click from their sealed YACHT ID record in Company Studio, or request fleet onboarding below.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      {charterCategory !== "ALL" && (
                        <button
                          type="button"
                          onClick={() => setCharterCategory("ALL")}
                          className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
                        >
                          Show All Categories ({enrichedCharter.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setInquiryModalTitle(
                            `${selectedCharterUnitObj?.title || `GO·CHARTER | ${regionUpper}`} — Charter Inquiry`
                          );
                          setInquirySubmitted(false);
                          setInquiryModalOpen(true);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition cursor-pointer"
                      >
                        Inquire / Sync Vessel
                      </button>
                    </div>
                  </div>
                ) : charterViewMode === "CARDS" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleCharter.map(({ offering, company, idInfo, coverImage }) => (
                      <a
                        key={offering.id}
                        href={idInfo.routePath}
                        className="group bg-white rounded-2xl border border-line hover:border-sky-400 hover:shadow-md transition overflow-hidden flex flex-col justify-between"
                      >
                        {coverImage && (
                          <div className="h-36 w-full bg-slate-100 overflow-hidden relative">
                            <img
                              src={coverImage}
                              alt={offering.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              loading="lazy"
                            />
                            {offering.price && (
                              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/85 text-white text-[10.5px] font-mono font-bold backdrop-blur-xs">
                                {offering.price}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 truncate">
                                GO·CHARTER · {idInfo.portName.toUpperCase()}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 shrink-0">{idInfo.digitalId}</span>
                            </div>
                            <h4 className="text-sm font-extrabold text-slate-900 line-clamp-1 group-hover:text-sky-700 transition">
                              {offering.name}
                            </h4>
                            <p className="text-xs text-slate-600 line-clamp-2">
                              {offering.shortDescription || "Verified OKF technical passport synced to GO·CHARTER."}
                            </p>
                          </div>
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-sky-700">
                            <span className="truncate">{company.name}</span>
                            <span className="inline-flex items-center gap-1 shrink-0">
                              View Dossier <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-2xl overflow-hidden">
                    {visibleCharter.map(({ offering, company, idInfo, coverImage, unitKey }) => (
                      <a
                        key={offering.id}
                        href={idInfo.routePath}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-sky-50/40 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {coverImage ? (
                            <img
                              src={coverImage}
                              alt={offering.name}
                              className="w-12 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-12 h-9 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                              <Compass className="w-4 h-4 text-sky-600" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-extrabold text-slate-900 truncate">{offering.name}</span>
                              <span className="text-[10px] font-mono text-slate-400">{idInfo.digitalId}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2">
                              <span className="font-semibold text-slate-700">{company.name}</span>
                              <span>·</span>
                              <span>{unitKey.replace("_", " ")}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          {offering.price && (
                            <span className="text-xs font-mono font-bold text-slate-800">{offering.price}</span>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-700">
                            Dossier <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </a>
                    ))}
                  </div>
                )}

                {/* Compact Show All / Pagination Footer */}
                {filteredCharter.length > charterInitialLimit && (
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">
                      Showing <strong className="text-slate-800">{visibleCharter.length}</strong> of{" "}
                      <strong className="text-slate-800">{filteredCharter.length}</strong> vessels
                    </span>

                    <div className="flex items-center gap-2">
                      {charterExpanded && charterTotalPages > 1 && (
                        <div className="inline-flex items-center gap-1.5 mr-2">
                          <button
                            type="button"
                            disabled={safeCharterPage <= 1}
                            onClick={() => setCharterPage((p) => Math.max(1, p - 1))}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-mono font-bold text-slate-700 px-1.5">
                            {safeCharterPage} / {charterTotalPages}
                          </span>
                          <button
                            type="button"
                            disabled={safeCharterPage >= charterTotalPages}
                            onClick={() => setCharterPage((p) => Math.min(charterTotalPages, p + 1))}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setCharterExpanded((prev) => !prev);
                          setCharterPage(1);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-sky-700 text-white text-xs font-bold transition cursor-pointer"
                      >
                        {charterExpanded
                          ? "Show Compact View"
                          : `View All ${filteredCharter.length} Vessels`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 1D: 3. KADEME — CO·BROKERAGE | {REGION} (Digital Marine City only) */}
        {isDigitalMarineCity && activeTab === "co-brokerage" && (() => {
          const rawRegion =
            String((organization as any)?.headquartersCity || "").split(",")[0].trim() ||
            String((organization as any)?.city || "").split(",")[0].trim() ||
            String(organization.name || "")
              .replace(/digital\s+marine\s+city|maritime\s+city|marine\s+city|chamber|association|federation/gi, "")
              .trim()
              .split(/\s+/)[0] ||
            "BODRUM";
          const regionUpper = rawRegion.toUpperCase();
          const regionSlug =
            rawRegion
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/ı/g, "i")
              .replace(/ğ/g, "g")
              .replace(/ü/g, "u")
              .replace(/ş/g, "s")
              .replace(/ö/g, "o")
              .replace(/ç/g, "c")
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "") || "bodrum";

          const syncedBrokerageVessels = findAllCompaniesSync().flatMap((comp) => {
            const offs = getCompanyOfferings(comp.id);
            return offs
              .filter((o) => Boolean(o.brokerageEnabled))
              .filter((o) => {
                if (brokerageFilter === "ALL") return true;
                const vis = o.brokerageVisibility || "PUBLIC";
                return vis === brokerageFilter;
              })
              .map((o) => ({ offering: o, company: comp, idInfo: resolveVesselDigitalIdInfo(o, comp) }));
          });

          const brokerageUnits: Array<{
            key: "MOTOR_YACHT" | "SAILING_YACHT" | "CATAMARAN" | "BOAT_VESSEL";
            shortLabel: string;
            title: string;
            subtitle: string;
          }> = [
            {
              key: "MOTOR_YACHT",
              shortLabel: "Motor Yacht",
              title: `PRE-OWNED MOTOR YACHT | ${regionUpper}`,
              subtitle: "Motor yacht & superyacht Co-Brokerage (MLS)",
            },
            {
              key: "SAILING_YACHT",
              shortLabel: "Sailing Yacht",
              title: `PRE-OWNED SAILING YACHT | ${regionUpper}`,
              subtitle: "Blue-water cruisers & sailing yacht portfolio",
            },
            {
              key: "CATAMARAN",
              shortLabel: "Catamaran",
              title: `PRE-OWNED CATAMARAN | ${regionUpper}`,
              subtitle: "Private & ex-charter catamaran sales",
            },
            {
              key: "BOAT_VESSEL",
              shortLabel: "Boat & Vessel",
              title: `PRE-OWNED BOAT & VESSEL | ${regionUpper}`,
              subtitle: "Dayboats, tenders & commercial vessels",
            },
          ];

          const enrichedBrokerage = syncedBrokerageVessels.map((item) => ({
            ...item,
            unitKey: classifyVesselUnitKey(item.offering, item.idInfo),
            coverImage: resolveOfferingCoverImage(item.offering),
          }));

          const brokerageCountsByUnit: Record<string, number> = {
            ALL: enrichedBrokerage.length,
            MOTOR_YACHT: enrichedBrokerage.filter((v) => v.unitKey === "MOTOR_YACHT").length,
            SAILING_YACHT: enrichedBrokerage.filter((v) => v.unitKey === "SAILING_YACHT").length,
            CATAMARAN: enrichedBrokerage.filter((v) => v.unitKey === "CATAMARAN").length,
            BOAT_VESSEL: enrichedBrokerage.filter((v) => v.unitKey === "BOAT_VESSEL").length,
          };

          const qBrokerage = brokerageSearch.trim().toLowerCase();
          const filteredBrokerage = enrichedBrokerage.filter((item) => {
            if (brokerageCategory !== "ALL" && item.unitKey !== brokerageCategory) return false;
            if (!qBrokerage) return true;
            return (
              item.offering.name?.toLowerCase().includes(qBrokerage) ||
              item.company.name?.toLowerCase().includes(qBrokerage) ||
              item.idInfo.digitalId?.toLowerCase().includes(qBrokerage) ||
              item.offering.category?.toLowerCase().includes(qBrokerage)
            );
          });

          const brokerageInitialLimit = brokerageViewMode === "CARDS" ? 6 : 8;
          const brokeragePageSize = brokerageViewMode === "CARDS" ? 12 : 16;
          const brokerageTotalPages = Math.max(1, Math.ceil(filteredBrokerage.length / brokeragePageSize));
          const safeBrokeragePage = Math.min(brokeragePage, brokerageTotalPages);
          const visibleBrokerage = brokerageExpanded
            ? filteredBrokerage.slice((safeBrokeragePage - 1) * brokeragePageSize, safeBrokeragePage * brokeragePageSize)
            : filteredBrokerage.slice(0, brokerageInitialLimit);
          const selectedBrokerageUnitObj = brokerageUnits.find((u) => u.key === brokerageCategory);

          return (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="bg-white rounded-3xl border border-line p-6 sm:p-7 shadow-xs space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="inline-flex items-center gap-2 text-[10.5px] font-mono font-bold uppercase tracking-wider text-indigo-800 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-md">
                      <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                      <span>TIER 3 · PRE-OWNED &amp; MLS CO-BROKERAGE · YACHTSALES.CITY / BROKERAGE.CITY</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-graphite tracking-tight">
                      CO·BROKERAGE | {regionUpper}
                    </h2>
                    <p className="text-xs sm:text-sm text-stone leading-relaxed">
                      Pre-owned yacht portfolio &amp; inter-broker Multiple Listing Service (MLS). Owners open their existing sealed{" "}
                      <strong className="text-graphite">YACHT ID | {regionUpper}</strong> dossier to public buyers or verified brokers in 1 click.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href="/cities/yachtsales"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>YACHTSALES.CITY</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setInquiryModalTitle(`CO·BROKERAGE | ${regionUpper} — MLS / Sales Inquiry`);
                        setInquirySubmitted(false);
                        setInquiryModalOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0f356c] hover:bg-[#0b2852] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      <Briefcase className="w-4 h-4" />
                      <span>Join Broker MLS / List Yacht</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-semibold">
                      URL: marineworld.city/{regionSlug}/co-brokerage
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold">
                      GLOBAL SYNC: YACHTSALES.CITY / BROKERAGE.CITY
                    </span>
                  </div>

                  <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
                    {(["ALL", "PUBLIC", "BROKER_NETWORK"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setBrokerageFilter(mode);
                          setBrokeragePage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          brokerageFilter === mode
                            ? "bg-white text-[#0f356c] shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {mode === "ALL" ? "All" : mode === "PUBLIC" ? "Public" : "Broker MLS Only"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Compact Interactive 4-Unit Regional MLS Sub-Registry Bar */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {brokerageUnits.map((unit) => {
                  const isSelected = brokerageCategory === unit.key;
                  const count = brokerageCountsByUnit[unit.key] || 0;
                  return (
                    <button
                      key={unit.key}
                      type="button"
                      onClick={() => {
                        setBrokerageCategory(isSelected ? "ALL" : unit.key);
                        setBrokeragePage(1);
                      }}
                      className={`text-left rounded-2xl border p-3.5 transition cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? "bg-indigo-50/80 border-indigo-500 ring-1 ring-indigo-500/30 shadow-xs"
                          : "bg-white border-line hover:border-indigo-300 hover:shadow-xs"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[9.5px] font-mono font-bold uppercase text-indigo-800 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded">
                          <Briefcase className="w-2.5 h-2.5" />
                          <span>CO·BROKERAGE MLS</span>
                        </span>
                        <span
                          className={`text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-full ${
                            count > 0
                              ? "bg-[#0f356c] text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-slate-900 leading-snug">
                          {unit.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {unit.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Live OKF-Synced Co-Brokerage MLS Panel with Search, View Mode & Show-All / Pagination */}
              <div className="bg-white rounded-3xl border border-line p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs sm:text-sm font-extrabold text-graphite uppercase tracking-wider">
                      Live OKF-Synced Co-Brokerage Listings ({filteredBrokerage.length})
                    </h3>
                    {brokerageCategory !== "ALL" && selectedBrokerageUnitObj && (
                      <button
                        type="button"
                        onClick={() => {
                          setBrokerageCategory("ALL");
                          setBrokeragePage(1);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 text-[11px] font-bold hover:bg-indigo-200 transition cursor-pointer"
                      >
                        <span>{selectedBrokerageUnitObj.shortLabel}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 sm:flex-initial">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={brokerageSearch}
                        onChange={(e) => {
                          setBrokerageSearch(e.target.value);
                          setBrokeragePage(1);
                        }}
                        placeholder="Search yacht, broker, mw-..."
                        className="w-full sm:w-56 pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-200/60">
                      <button
                        type="button"
                        onClick={() => {
                          setBrokerageViewMode("CARDS");
                          setBrokeragePage(1);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          brokerageViewMode === "CARDS"
                            ? "bg-white text-[#0f356c] shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                        title="Card Showcase View"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Cards</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBrokerageViewMode("LIST");
                          setBrokeragePage(1);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          brokerageViewMode === "LIST"
                            ? "bg-white text-[#0f356c] shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                        title="Compact Broker MLS List"
                      >
                        <List className="w-3.5 h-3.5" />
                        <span>MLS List</span>
                      </button>
                    </div>
                  </div>
                </div>

                {filteredBrokerage.length === 0 ? (
                  <div className="py-8 px-4 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-center space-y-2.5">
                    <div className="text-xs font-bold text-slate-700">
                      {selectedBrokerageUnitObj
                        ? `No live Co-Brokerage listings in ${selectedBrokerageUnitObj.title} yet.`
                        : "No matching Co-Brokerage listings found."}
                    </div>
                    <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                      Owners and brokers can syndicate sealed YACHT ID dossiers to Co-Brokerage MLS in 1 click from Company Studio, or submit a listing request below.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      {brokerageCategory !== "ALL" && (
                        <button
                          type="button"
                          onClick={() => setBrokerageCategory("ALL")}
                          className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
                        >
                          Show All Categories ({enrichedBrokerage.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setInquiryModalTitle(
                            `${selectedBrokerageUnitObj?.title || `CO·BROKERAGE | ${regionUpper}`} — Co-Brokerage Inquiry`
                          );
                          setInquirySubmitted(false);
                          setInquiryModalOpen(true);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-[#0f356c] hover:bg-[#0b2852] text-white text-xs font-bold transition cursor-pointer"
                      >
                        Request MLS Access / List Vessel
                      </button>
                    </div>
                  </div>
                ) : brokerageViewMode === "CARDS" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleBrokerage.map(({ offering, company, idInfo, coverImage }) => (
                      <a
                        key={offering.id}
                        href={idInfo.routePath}
                        className="group bg-white rounded-2xl border border-line hover:border-indigo-400 hover:shadow-md transition overflow-hidden flex flex-col justify-between"
                      >
                        {coverImage && (
                          <div className="h-36 w-full bg-slate-100 overflow-hidden relative">
                            <img
                              src={coverImage}
                              alt={offering.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              loading="lazy"
                            />
                            {offering.price && (
                              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/85 text-white text-[10.5px] font-mono font-bold backdrop-blur-xs">
                                {offering.price}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 truncate">
                                {offering.brokerageVisibility === "BROKER_NETWORK" ? "BROKER MLS ONLY" : "PUBLIC PRE-OWNED"}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 shrink-0">{idInfo.digitalId}</span>
                            </div>
                            <h4 className="text-sm font-extrabold text-slate-900 line-clamp-1 group-hover:text-[#0f356c] transition">
                              {offering.name}
                            </h4>
                            <p className="text-xs text-slate-600 line-clamp-2">
                              {offering.shortDescription || "Sealed OKF yacht passport open for Co-Brokerage."}
                            </p>
                          </div>
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#0f356c]">
                            <span className="truncate">{company.name}</span>
                            <span className="inline-flex items-center gap-1 shrink-0">
                              Open Passport <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-2xl overflow-hidden">
                    {visibleBrokerage.map(({ offering, company, idInfo, coverImage, unitKey }) => (
                      <a
                        key={offering.id}
                        href={idInfo.routePath}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-indigo-50/40 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {coverImage ? (
                            <img
                              src={coverImage}
                              alt={offering.name}
                              className="w-12 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-12 h-9 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
                              <Briefcase className="w-4 h-4 text-indigo-600" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-extrabold text-slate-900 truncate">{offering.name}</span>
                              <span className="text-[10px] font-mono text-slate-400">{idInfo.digitalId}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2">
                              <span className="font-semibold text-slate-700">{company.name}</span>
                              <span>·</span>
                              <span>{unitKey.replace("_", " ")}</span>
                              <span>·</span>
                              <span className="text-indigo-700 font-semibold">
                                {offering.brokerageVisibility === "BROKER_NETWORK" ? "Broker MLS" : "Public"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          {offering.price && (
                            <span className="text-xs font-mono font-bold text-slate-800">{offering.price}</span>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0f356c]">
                            Passport <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </a>
                    ))}
                  </div>
                )}

                {/* Compact Show All / Pagination Footer */}
                {filteredBrokerage.length > brokerageInitialLimit && (
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">
                      Showing <strong className="text-slate-800">{visibleBrokerage.length}</strong> of{" "}
                      <strong className="text-slate-800">{filteredBrokerage.length}</strong> listings
                    </span>

                    <div className="flex items-center gap-2">
                      {brokerageExpanded && brokerageTotalPages > 1 && (
                        <div className="inline-flex items-center gap-1.5 mr-2">
                          <button
                            type="button"
                            disabled={safeBrokeragePage <= 1}
                            onClick={() => setBrokeragePage((p) => Math.max(1, p - 1))}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-mono font-bold text-slate-700 px-1.5">
                            {safeBrokeragePage} / {brokerageTotalPages}
                          </span>
                          <button
                            type="button"
                            disabled={safeBrokeragePage >= brokerageTotalPages}
                            onClick={() => setBrokeragePage((p) => Math.min(brokerageTotalPages, p + 1))}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setBrokerageExpanded((prev) => !prev);
                          setBrokeragePage(1);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-[#0f356c] text-white text-xs font-bold transition cursor-pointer"
                      >
                        {brokerageExpanded
                          ? "Show Compact View"
                          : `View All ${filteredBrokerage.length} Listings`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 2: OVERVIEW & IDENTITY */}
        {activeTab === "overview" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* ABOUT & CAPABILITIES CARD */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-xs space-y-6">
                <div>
                  <h2 className="text-base font-extrabold text-graphite tracking-tight flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-royal" />
                    <span>About the Organization</span>
                  </h2>
                  <p className="mt-3 text-sm text-graphite/90 leading-relaxed font-normal">
                    {organization.aboutDescription}
                  </p>
                </div>

                <div className="pt-6 border-t border-line space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone">
                    Institutional Capabilities &amp; Mandate
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {Array.isArray(organization.capabilities) && organization.capabilities.map((cap, i) => (
                      <span
                        key={i}
                        className="px-3.5 py-1.5 bg-slate-50 hover:bg-royal/5 border border-slate-200 text-slate-800 text-xs font-bold rounded-xl transition flex items-center gap-1.5"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-royal" />
                        <span>{cap}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-6 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50/80 rounded-2xl border border-line space-y-1">
                    <div className="text-[11px] font-bold text-stone uppercase">
                      Principal Authority &amp; Secretariat
                    </div>
                    <div className="text-sm font-extrabold text-graphite">
                      {organization.principalAuthorityName}
                    </div>
                    <div className="text-xs text-stone font-medium">
                      {organization.principalAuthorityRole}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50/80 rounded-2xl border border-line space-y-1">
                    <div className="text-[11px] font-bold text-stone uppercase">
                      Official Contact Domain
                    </div>
                    <div className="text-sm font-mono font-bold text-royal">
                      @{organization.officialEmailDomain}
                    </div>
                    <div className="text-xs text-stone font-medium">
                      {organization.officialContactEmail}
                    </div>
                  </div>
                </div>
              </div>

              {/* SIDEBAR: VERIFICATION & CREDENTIALS CARD */}
              <div className="space-y-6">
                <div className="bg-white rounded-3xl border border-line p-6 shadow-xs space-y-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-royal" />
                    <span>Official Registry Ledger</span>
                  </h3>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-line">
                      <span className="text-stone">Entity Type:</span>
                      <span className="font-bold text-graphite uppercase">
                        {organization.organizationType.replace(/_/g, " ")}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-line">
                      <span className="text-stone">Business ID:</span>
                      <span className="font-mono font-bold text-royal">
                        {organizationMwCode}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-line">
                      <span className="text-stone">Jurisdiction:</span>
                      <div className="text-right flex items-center gap-1.5 font-bold">
                        <span className="text-graphite">{organization.country || "Netherlands"}</span>
                        <span className="text-stone font-normal">•</span>
                        <span className="font-mono text-royal text-[11px] font-bold">
                          {registrationNumber}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-line">
                      <span className="text-stone">Verification State:</span>
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-[10px]">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        VERIFIED ACTIVE
                      </span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-line">
                      <span className="text-stone">Member Code:</span>
                      <span className="font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                        {organizationMwCode}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        openInquiryModal(
                          "Membership Accreditation",
                          `Formal request to apply for enterprise accreditation and register under ${organization.name} governance framework (Ref Code: ${organizationMwCode}).`,
                          "Accredited Membership Application"
                        )
                      }
                      className="w-full py-2.5 rounded-xl bg-royal hover:bg-royal-dark text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Request Accreditation</span>
                    </button>
                  </div>
                </div>

                <div className="p-5 bg-royal/5 border border-royal/20 rounded-3xl space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-royal">
                    <Info className="w-4 h-4 text-royal shrink-0" />
                    <span>Managing This Organization?</span>
                  </div>
                  <p className="text-xs text-stone leading-relaxed">
                    Accredited secretariat officials can manage member onboarding and accreditation in the private Ecosystem Hub.
                  </p>
                  <a
                    href={`/ecosystem/dashboard?orgId=${organization.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo(`/ecosystem/dashboard?orgId=${organization.id}`);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-royal hover:underline pt-1"
                  >
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PUBLICATIONS */}
        {activeTab === "governance" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-xs space-y-6">
              <div className="border-b border-line pb-5">
                <div>
                  <h2 className="text-base font-extrabold text-graphite tracking-tight flex items-center gap-2">
                    <Newspaper className="w-4 h-4 text-royal" />
                    <span>Publications &amp; Member News</span>
                    {newsPublications.length > 0 && (
                      <span className="ml-1 px-2 py-0.5 text-[11px] font-bold rounded-full bg-royal/10 text-royal">
                        {newsPublications.length}
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-stone mt-1">
                    Latest corporate news, product launches, press releases, and official publications from {organization.name} and accredited member companies.
                  </p>
                </div>
              </div>

              {newsPublications.length === 0 ? (
                <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-line bg-slate-50/50 space-y-3">
                  <Newspaper className="w-8 h-8 text-stone mx-auto" />
                  <div>
                    <h3 className="text-sm font-extrabold text-graphite">
                      No Publications or Member News Yet
                    </h3>
                    <p className="text-xs text-stone max-w-md mx-auto mt-1">
                      Official announcements, member company news releases, visuals, and PDF documents published by {organization.name} will appear here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {newsPublications.map((pub) => {
                    const coverSrc =
                      typeof pub.imageUrl === "string"
                        ? pub.imageUrl
                        : (pub.imageUrl as any)?.url || "";
                    const pubDocs = Array.isArray(pub.documents)
                      ? pub.documents.filter((d) => Boolean(d?.url))
                      : pub.documentUrl
                        ? [
                          {
                            name: pub.documentName || "Attached Document.pdf",
                            url: pub.documentUrl,
                          },
                        ]
                        : [];

                    return (
                      <article
                        key={pub.id}
                        onClick={() => setSelectedNewsItem(pub)}
                        className="group rounded-2xl border border-line bg-white hover:border-royal/40 hover:shadow-md transition-all overflow-hidden flex flex-col justify-between cursor-pointer"
                      >
                        <div>
                          {coverSrc && (
                            <div className="relative h-52 w-full bg-slate-100 overflow-hidden border-b border-line">
                              <img
                                src={coverSrc}
                                alt={pub.title}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                              />
                              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-900/85 text-white backdrop-blur-sm">
                                {pub.category || "Corporate News"}
                              </span>
                            </div>
                          )}

                          <div className="p-5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone">
                              <span className="inline-flex items-center gap-1.5 font-bold text-royal">
                                <Building2 className="w-3.5 h-3.5" />
                                {pub.companyName || organization.name}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono text-[10.5px]">
                                <Calendar className="w-3 h-3 text-stone" />
                                {pub.publishedAt
                                  ? new Date(pub.publishedAt).toLocaleDateString("en-US", {
                                    year: "numeric",
                                    month: "short",
                                    day: "numeric",
                                  })
                                  : "Latest"}
                              </span>
                            </div>

                            {!coverSrc && (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                                {pub.category || "Corporate News"}
                              </span>
                            )}

                            <h3 className="text-base font-extrabold text-graphite group-hover:text-royal transition-colors line-clamp-2">
                              {pub.title}
                            </h3>

                            <p className="text-xs text-stone leading-relaxed line-clamp-3">
                              {pub.summary || pub.content}
                            </p>

                            {pubDocs.length > 0 && (
                              <div
                                className="pt-2 flex flex-wrap gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {pubDocs.map((docItem, dIdx) => (
                                  <button
                                    key={dIdx}
                                    type="button"
                                    onClick={() =>
                                      openOrDownloadStorageUrl(
                                        typeof docItem.url === "string"
                                          ? docItem.url
                                          : (docItem.url as any)?.url || "",
                                        docItem.name
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-graphite cursor-pointer"
                                  >
                                    <FileText className="w-3 h-3 text-royal" />
                                    <span className="truncate max-w-[160px]">
                                      {docItem.name}
                                    </span>
                                    <Download className="w-3 h-3 text-stone" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-5 py-3 bg-slate-50/70 border-t border-line flex items-center justify-between text-[11px] font-bold text-royal">
                          <span>Read Full Publication</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* FULL NEWS READER MODAL */}
            {selectedNewsItem && (
              <div
                className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => setSelectedNewsItem(null)}
              >
                <div
                  className="bg-white rounded-3xl border border-line max-w-2xl w-full max-h-[88vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95 duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  {(typeof selectedNewsItem.imageUrl === "string"
                    ? selectedNewsItem.imageUrl
                    : (selectedNewsItem.imageUrl as any)?.url) && (
                      <div className="relative h-64 sm:h-72 w-full bg-slate-100 border-b border-line">
                        <img
                          src={
                            typeof selectedNewsItem.imageUrl === "string"
                              ? selectedNewsItem.imageUrl
                              : (selectedNewsItem.imageUrl as any)?.url
                          }
                          alt={selectedNewsItem.title}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedNewsItem(null)}
                          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                  <div className="p-6 sm:p-8 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-royal/10 text-royal">
                        {selectedNewsItem.category || "Corporate News"}
                      </span>
                      {!(typeof selectedNewsItem.imageUrl === "string"
                        ? selectedNewsItem.imageUrl
                        : (selectedNewsItem.imageUrl as any)?.url) && (
                          <button
                            type="button"
                            onClick={() => setSelectedNewsItem(null)}
                            className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                    </div>

                    <h3 className="text-xl font-extrabold text-graphite leading-snug">
                      {selectedNewsItem.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-stone pb-3 border-b border-line">
                      <span className="inline-flex items-center gap-1.5 font-bold text-graphite">
                        <Building2 className="w-3.5 h-3.5 text-royal" />
                        {selectedNewsItem.companyName || organization.name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-stone" />
                        {selectedNewsItem.publishedAt
                          ? new Date(selectedNewsItem.publishedAt).toLocaleDateString("en-US", {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          })
                          : "Published"}
                      </span>
                    </div>

                    {selectedNewsItem.summary && (
                      <p className="text-sm font-semibold text-slate-700 leading-relaxed">
                        {selectedNewsItem.summary}
                      </p>
                    )}

                    {selectedNewsItem.content &&
                      selectedNewsItem.content !== selectedNewsItem.summary && (
                        <div className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                          {selectedNewsItem.content}
                        </div>
                      )}

                    {selectedNewsItem.galleryUrls &&
                      selectedNewsItem.galleryUrls.length > 0 && (
                        <div className="pt-3 space-y-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-stone">
                            Publication Gallery
                          </h4>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {selectedNewsItem.galleryUrls.map((gUrl, i) => {
                              const safeGUrl =
                                typeof gUrl === "string"
                                  ? gUrl
                                  : (gUrl as any)?.url || "";
                              if (!safeGUrl) return null;
                              return (
                                <a
                                  key={i}
                                  href={safeGUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block h-28 rounded-xl overflow-hidden border border-line bg-slate-50"
                                >
                                  <img
                                    src={safeGUrl}
                                    alt={`Gallery ${i + 1}`}
                                    className="w-full h-full object-cover hover:scale-105 transition-transform"
                                  />
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      )}

                    {((Array.isArray(selectedNewsItem.documents) &&
                      selectedNewsItem.documents.length > 0) ||
                      selectedNewsItem.documentUrl) && (
                        <div className="pt-3 space-y-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-stone">
                            Attached Documents &amp; PDFs
                          </h4>
                          <div className="flex flex-wrap gap-2">
                            {(Array.isArray(selectedNewsItem.documents) &&
                              selectedNewsItem.documents.length > 0
                              ? selectedNewsItem.documents
                              : [
                                {
                                  name:
                                    selectedNewsItem.documentName ||
                                    "Official Document.pdf",
                                  url: selectedNewsItem.documentUrl || "",
                                },
                              ]
                            ).map((docItem, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  openOrDownloadStorageUrl(
                                    typeof docItem.url === "string"
                                      ? docItem.url
                                      : (docItem.url as any)?.url || "",
                                    docItem.name
                                  )
                                }
                                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-line bg-slate-50 hover:bg-slate-100 text-xs font-bold text-graphite cursor-pointer"
                              >
                                <FileText className="w-4 h-4 text-royal" />
                                <span>{docItem.name}</span>
                                <Download className="w-3.5 h-3.5 text-stone" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                    {selectedNewsItem.externalUrl && (
                      <div className="pt-4 border-t border-line flex justify-end">
                        <a
                          href={selectedNewsItem.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-royal text-white text-xs font-bold hover:opacity-95 transition"
                        >
                          <span>Open Official Source</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: KNOWLEDGE BASE & PUBLICATIONS */}
        {activeTab === "knowledge" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-xs space-y-6">
              <div>
                <h2 className="text-base font-extrabold text-graphite tracking-tight flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-royal" />
                  <span>Knowledge Base &amp; Publications ({organization.knowledgeArticlesCount + organization.publicationsCount})</span>
                </h2>
                <p className="text-xs text-stone mt-1">
                  Research publications, technical whitepapers, and industry intelligence issued by {organization.name}.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                {[
                  {
                    title: "2026 Global Maritime Decarbonization Roadmap",
                    type: "Official Publication",
                    date: "January 2026",
                    ref: "PUB-2026-01",
                  },
                  {
                    title: "Port Automation & Electronic Clearance Protocol v3",
                    type: "Technical Standard",
                    date: "November 2025",
                    ref: "STD-2025-04",
                  },
                  {
                    title: "Autonomous Fleet Navigation & AI Twin Safety Matrix",
                    type: "Research Whitepaper",
                    date: "October 2025",
                    ref: "RES-2025-12",
                  },
                  {
                    title: "North-West European Maritime Trade & Supply Resilience",
                    type: "Economic Report",
                    date: "August 2025",
                    ref: "REP-2025-08",
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl border border-line bg-slate-50/60 hover:bg-slate-100/80 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-graphite">{item.title}</div>
                      <div className="text-xs text-stone flex items-center gap-2 mt-0.5">
                        <span className="font-semibold text-royal">{item.type}</span>
                        <span>•</span>
                        <span>{item.date}</span>
                        <span>•</span>
                        <span className="font-mono text-[11px] text-mute">{item.ref}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openInquiryModal(
                          "Directives & Standards",
                          `Request official release copy of technical directive: ${item.title} (Ref: ${item.ref}) from ${organization.name}.`,
                          "Institutional Document Request"
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-white border border-line text-graphite hover:border-royal hover:text-royal text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-center shadow-2xs cursor-pointer"
                    >
                      <span>Request Document</span>
                      <ExternalLink className="w-3 h-3 text-stone" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: JURISDICTION & CITIES */}
        {activeTab === "presence" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-xs space-y-6">
              <div>
                <h2 className="text-base font-extrabold text-graphite tracking-tight flex items-center gap-2">
                  <Compass className="w-4 h-4 text-royal" />
                  <span>Sector Cities ({sectorCitiesCount})</span>
                </h2>
                <p className="text-xs text-stone mt-1">
                  Active sector cities across MarineWorld where {organization.name} operates official accreditation frameworks.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2">
                {Array.from(
                  new Set([
                    ...(memberSectorCities.length > 0
                      ? memberSectorCities.map((c) => `${c.toUpperCase()}.CITY`)
                      : [primarySectorCityDomain]),
                  ])
                ).map((cityDomain, idx) => {
                  const citySlug = cityDomain.replace(/\.CITY$/i, "").toLowerCase();
                  return (
                    <a
                      key={idx}
                      href={`/cities/${citySlug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo(`/cities/${citySlug}`);
                      }}
                      className="p-4 rounded-2xl bg-slate-50 border border-line hover:border-royal hover:bg-royal/5 transition text-center space-y-1 group"
                    >
                      <Globe className="w-5 h-5 text-royal mx-auto mb-1 group-hover:scale-110 transition-transform" />
                      <div className="font-mono text-xs font-bold text-graphite group-hover:text-royal transition">
                        {cityDomain}
                      </div>
                      <div className="text-[11px] text-emerald-600 font-bold">
                        Active
                      </div>
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: SECRETARIAT & INQUIRIES */}
        {activeTab === "connect" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-xs space-y-6">
              <div>
                <h2 className="text-base font-extrabold text-graphite tracking-tight flex items-center gap-2">
                  <Mail className="w-4 h-4 text-royal" />
                  <span>Executive Secretariat &amp; Inquiries</span>
                </h2>
                <p className="text-xs text-stone mt-1">
                  Direct contact channels for institutional collaboration, member enrollment, and standards compliance.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div className="p-6 bg-slate-50 rounded-2xl border border-line space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone">
                    Secretariat Headquarters
                  </h3>

                  <div className="space-y-3 text-xs">
                    <div>
                      <span className="text-stone block">Organization Name:</span>
                      <span className="font-bold text-graphite">{organization.legalName}</span>
                    </div>

                    <div>
                      <span className="text-stone block">Principal Executive Authority:</span>
                      <span className="font-bold text-graphite">
                        {organization.principalAuthorityName} ({organization.principalAuthorityRole})
                      </span>
                    </div>

                    <div>
                      <span className="text-stone block">Official Contact Email:</span>
                      <a
                        href={`mailto:${organization.officialContactEmail}`}
                        className="font-mono font-bold text-royal hover:underline"
                      >
                        {organization.officialContactEmail}
                      </a>
                    </div>

                    <div>
                      <span className="text-stone block">Official Website:</span>
                      <a
                        href={organization.officialWebsite}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold text-royal hover:underline flex items-center gap-1"
                      >
                        <span>{organization.officialWebsite}</span>
                        <ExternalLink className="w-3 h-3 text-royal" />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="p-6 bg-royal/5 rounded-2xl border border-royal/20 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-royal">
                    Send Secretariat Inquiry
                  </h3>
                  <p className="text-xs text-stone">
                    Submit formal correspondence regarding membership accreditation, partnership, or regulatory coordination.
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      openInquiryModal(
                        "Secretariat Partnership",
                        "",
                        "Institutional Secretariat Inquiry"
                      )
                    }
                    className="w-full py-3 rounded-xl bg-royal hover:bg-royal-dark text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Send className="w-4 h-4" />
                    <span>Open Inquiry Form</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* INSTITUTIONAL INQUIRY MODAL */}
      {inquiryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl border border-line shadow-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-royal" />
                <h3 className="text-base font-extrabold text-graphite">
                  {inquiryModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInquiryModalOpen(false)}
                className="text-stone hover:text-graphite font-bold text-lg p-1"
              >
                ✕
              </button>
            </div>

            {inquirySubmitted ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="text-base font-extrabold text-graphite">
                  Inquiry Dispatched to Secretariat
                </h4>
                <p className="text-xs text-stone max-w-sm mx-auto">
                  Your communication has been formally transmitted to the secretariat of {organization.name}. An accredited representative will reply via your registered domain.
                </p>
              </div>
            ) : (
              <form onSubmit={handleInquirySubmit} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="font-bold text-graphite">Your Full Name</label>
                  <input
                    type="text"
                    required
                    value={inquiryForm.name}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, name: e.target.value })}
                    placeholder="e.g. Captain Marcus Vance"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-line rounded-xl focus:outline-hidden focus:border-royal text-graphite font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-graphite">Official Business Email</label>
                  <input
                    type="email"
                    required
                    value={inquiryForm.email}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, email: e.target.value })}
                    placeholder="e.g. m.vance@shipping-corp.com"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-line rounded-xl focus:outline-hidden focus:border-royal text-graphite font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-graphite">Organization / Company Name</label>
                  <input
                    type="text"
                    required
                    value={inquiryForm.company}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, company: e.target.value })}
                    placeholder="e.g. North Sea Marine Logistics"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-line rounded-xl focus:outline-hidden focus:border-royal text-graphite font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-graphite">Inquiry Category</label>
                  <select
                    value={inquiryForm.topic}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, topic: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-line rounded-xl focus:outline-hidden focus:border-royal text-graphite font-medium"
                  >
                    <option value="Membership Accreditation">Membership &amp; Accreditation Application</option>
                    <option value="Regulatory Policy">Regulatory Policy &amp; Standards Inquiries</option>
                    <option value="Directives & Standards">Knowledge Base &amp; Technical Directives</option>
                    <option value="Secretariat Partnership">Secretariat Institutional Coordination</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-graphite">Correspondence Message</label>
                  <textarea
                    rows={3}
                    required
                    value={inquiryForm.message}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, message: e.target.value })}
                    placeholder="Detail your inquiry or request for accreditation..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-line rounded-xl focus:outline-hidden focus:border-royal text-graphite font-medium"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setInquiryModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-line text-stone hover:text-graphite font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-royal hover:bg-royal-dark text-white font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit to Secretariat</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {/* QUICK REVISE MODAL */}
      {isQuickReviseOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 to-sky-50/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-[#0a2540] text-white flex items-center justify-center font-bold text-xs shadow-xs">
                  MW
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Revise Ecosystem Identity &amp; Showroom
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {organization.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickReviseOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickRevise} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Hub Model (Ecosystem Organization vs Digital Marine City)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditHubModel("ECOSYSTEM_ORGANIZATION")}
                    className={`text-left p-3 rounded-xl border-2 transition cursor-pointer ${
                      editHubModel === "ECOSYSTEM_ORGANIZATION"
                        ? "border-[#0D3868] bg-blue-50/40"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-900">Ecosystem Organization</div>
                    <p className="text-[10.5px] text-slate-500 mt-0.5">
                      Private / institutional member hub (hides Yacht ID, GO·CHARTER &amp; CO·BROKERAGE).
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditHubModel("DIGITAL_MARINE_CITY")}
                    className={`text-left p-3 rounded-xl border-2 transition cursor-pointer ${
                      editHubModel === "DIGITAL_MARINE_CITY"
                        ? "border-emerald-600 bg-emerald-50/40"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-900">Digital Marine City</div>
                    <p className="text-[10.5px] text-slate-500 mt-0.5">
                      Public regional maritime hub (enables Yacht ID, GO·CHARTER &amp; CO·BROKERAGE).
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  1. Ecosystem Organization Name (Yeşil Alan / Kuruluş Adı)
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="e.g. ANTALYA DIGITAL MARINE CITY"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
                  required
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Official name shown in bold beside your logo (e.g. <em>ANTALYA DIGITAL MARINE CITY</em>).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  2. Primary Headline / Tagline (Kırmızı Alan Üst Satır)
                </label>
                <input
                  type="text"
                  value={editHeadline}
                  onChange={(e) => setEditHeadline(e.target.value)}
                  placeholder="e.g. B2B Ecosystem & Digital Showroom"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
                  required
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Bold headline shown on the top line beside the ecosystem logo.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  3. Description / Subtitle (Kırmızı Alan Orta Satır)
                </label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder={`e.g. Connecting companies, dealers, and partners across ${organization.country || "Türkiye"}.`}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal leading-relaxed"
                  required
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Descriptive subtitle shown below the primary headline.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  4. MarineWorld Digital ID / Registry Code (MW Code / Kırmızı Alan Alt Satır)
                </label>
                <input
                  type="text"
                  value={editMwCode}
                  onChange={(e) => setEditMwCode(e.target.value.toUpperCase())}
                  placeholder="e.g. MW-ANTA-7260"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-royal"
                  required
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Official sovereign enrollment and registry protocol code displayed on the third line.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsQuickReviseOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingQuickRevise}
                  className="px-5 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSavingQuickRevise ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{isSavingQuickRevise ? "Saving..." : "Save to Live Profile"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VERIFIABLE SHARE PROTOCOL MODAL */}
      <ShareProtocolModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        title={`Share ${organization.name.toUpperCase()}`}
        url={`${typeof window !== "undefined" ? window.location.origin : "https://marineworld.city"}/companies/${organization.slug}/members`}
        description="Anyone with this link can view this ecosystem."
      />
    </div>
  );
}
