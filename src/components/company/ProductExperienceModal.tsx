import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  X,
  Share2,
  Download,
  RotateCcw,
  Send,
  Handshake,
  CheckCircle2,
  Layers,
  Building2,
  FileText,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  FileBadge,
  SlidersHorizontal,
  Image as ImageIcon,
  FolderDown,
  Globe2,
  Check,
  Bookmark,
  MessageSquare,
  Play,
  Copy,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Eye,
  FileCode,
  Info,
  Clock,
  Anchor,
  Award,
  Truck,
  Compass,
  Zap,
  Gauge,
  Tag,
  ArrowUpRight,
  Package,
  Wrench,
  Box,
} from "lucide-react";
import { type CompanyOffering, type CompanyProfile, hasActiveBlueprint } from "@/lib/types";
import { getCompanyProducts, getCompanyServices } from "@/lib/registry";
import { getCompanyRecordSync } from "@/lib/repositories/companyRepository";
import { ShareProtocolModal } from "./ShareProtocolModal";
import { CommercialInquiryModal } from "./CommercialInquiryModal";
import { answerOfferingAdvisorQuery, answerOfferingAdvisorQueryAsync, resolvePdfAsBase64, pdfBase64Cache, stripOKFTerminology } from "@/lib/services/offeringAIService";
import { initializeCanonicalOfferingDefaults } from "@/lib/services/offeringEntityService";
import type { OKFDocument } from "@/lib/types/okf";
import { buildOKFDocument, getCompanyOKFDocuments, buildCompleteOKFDocumentFromOffering } from "@/lib/services/okfService";
import { OKFDocumentViewerModal } from "@/components/studio/knowledge/OKFDocumentViewerModal";
import { getCurrentAuthSession, subscribeAuthState, isCompanyOwner, isCompanyAdmin } from "@/lib/services/securityService";
import { resolveAccessContext } from "@/lib/services/accessContextService";
import type { AuthContext } from "@/lib/auth/developmentAuthProvider";
import { buildOKFSchemaOrg, injectOKFMetaAndLinks, injectJsonLd } from "@/lib/services/schemaOrgService";
import { TechnicalBlueprint3DViewer } from "@/components/offering/TechnicalBlueprint3DViewer";

export type ModalTab = "overview" | "media" | "blueprint" | "okf" | "downloads" | "company";

export const formatMediaImageUrl = (url?: string): string => {
  if (!url) return "";
  const match = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}`;
  }
  return url;
};

export const getEmbeddableDocumentUrl = (url?: string): string => {
  if (!url) return "";
  const match = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  if (url.includes("firebasestorage.googleapis.com") || url.endsWith(".pdf")) {
    return url;
  }
  return `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=true`;
};

/**
 * Maps attribute labels to semantic icons consistent with the platform standard
 */
function getAttributeIcon(label: string): React.ComponentType<{ className?: string }> {
  const l = label.toLowerCase();
  if (
    l.includes("lead") ||
    l.includes("time") ||
    l.includes("schedule") ||
    l.includes("turnaround") ||
    l.includes("availability") ||
    l.includes("dispatch")
  ) {
    return Clock;
  }
  if (
    l.includes("scope") ||
    l.includes("vessel") ||
    l.includes("anchor") ||
    l.includes("marine") ||
    l.includes("drydock") ||
    l.includes("berth") ||
    l.includes("hull")
  ) {
    return Anchor;
  }
  if (
    l.includes("class") ||
    l.includes("compliance") ||
    l.includes("cert") ||
    l.includes("standard") ||
    l.includes("approval") ||
    l.includes("quality") ||
    l.includes("audit") ||
    l.includes("society")
  ) {
    return Award;
  }
  if (
    l.includes("delivery") ||
    l.includes("incoterm") ||
    l.includes("logistics") ||
    l.includes("shipping") ||
    l.includes("freight") ||
    l.includes("transport") ||
    l.includes("basis")
  ) {
    return Truck;
  }
  if (
    l.includes("application") ||
    l.includes("domain") ||
    l.includes("suitability") ||
    l.includes("sector") ||
    l.includes("category")
  ) {
    return Compass;
  }
  if (
    l.includes("power") ||
    l.includes("electric") ||
    l.includes("voltage") ||
    l.includes("energy") ||
    l.includes("current") ||
    l.includes("output") ||
    l.includes("kw") ||
    l.includes("hp")
  ) {
    return Zap;
  }
  if (
    l.includes("dimension") ||
    l.includes("capacity") ||
    l.includes("weight") ||
    l.includes("pressure") ||
    l.includes("speed") ||
    l.includes("gauge") ||
    l.includes("rating") ||
    l.includes("tolerance") ||
    l.includes("load") ||
    l.includes("size") ||
    l.includes("thrust") ||
    l.includes("diameter") ||
    l.includes("length")
  ) {
    return Gauge;
  }
  return Tag;
}

export interface MediaItem {
  id: string;
  type: "photo" | "technical_drawing" | "video";
  typeLabel: "Photo" | "Technical Drawing" | "Video";
  title: string;
  url: string;
  badgeTag: string;
}

interface ChatMessage {
  id: string;
  sender: "user" | "advisor";
  timestamp: string;
  text: string;
  detailedNotes?: string;
  outputTag?: string;
  isOfferSealed?: boolean;
  offerDetails?: {
    referenceCode: string;
    issuingEntity: string;
    incotermsRules?: string;
    jurisdiction: string;
    milestonePricing: string;
    leadTime?: string;
    warranty?: string;
  };
  sources?: string[];
  actionSuggestion?: {
    label: string;
    type: "DOWNLOAD_PDF" | "RFQ" | "SPECS" | "AVAILABILITY";
  };
}

interface ProductExperienceModalProps {
  offering: CompanyOffering;
  company: CompanyProfile;
  onClose: () => void;
  allOfferings?: CompanyOffering[];
  onOpenConnectModal?: (itemRef?: string) => void;
  onSelectOffering?: (offering: CompanyOffering) => void;
  isOwner?: boolean;
}

export function ProductExperienceModal({
  offering: initialOffering,
  company,
  onClose,
  allOfferings: providedOfferings,
  onOpenConnectModal,
  onSelectOffering,
  isOwner: propIsOwner,
}: ProductExperienceModalProps) {
  // Consolidate full catalogue of offerings for bottom browse strip
  const allOfferings = useMemo(() => {
    if (providedOfferings && providedOfferings.length > 0) {
      return providedOfferings.map((o) => initializeCanonicalOfferingDefaults(o, company));
    }
    const list: CompanyOffering[] = [];
    if (company.offerings && company.offerings.length > 0) {
      list.push(...company.offerings.map((o) => initializeCanonicalOfferingDefaults(o, company)));
    }
    const prods = getCompanyProducts(company);
    if (prods && prods.length > 0) {
      prods.forEach((p, idx) => {
        if (!list.some((item) => item.id === p.id || item.name === p.name)) {
          const offItem: CompanyOffering = {
            id: p.id || `${company.id}-prod-${idx}`,
            slug: p.slug,
            companyId: company.id,
            companySlug: p.companySlug || company.slug || company.id,
            name: p.name,
            type: "product",
            canonicalUrl: p.canonicalUrl,
            category: p.category || "Marine Propulsion & Systems",
            shortDescription: p.shortDescription || p.description || "Certified marine engineering equipment.",
            status: (p.availability as any) || "AVAILABLE",
            code: p.productCode || `PROP-${p.id.slice(0, 4).toUpperCase()}-${idx + 100}`,
            specifications: p.specifications as any,
            coverImage: (p as any).coverImage || (p as any).primaryImage || (p as any).imageUrl || (p as any).mediaReferences?.[0]?.url,
            mediaReferences: (p as any).mediaReferences || (p as any).media || [],
            media: (p as any).media,
            gallery: (p as any).gallery,
            groundingSources: (p as any).groundingSources,
            commercialInformation: (p as any).commercialInformation,
            applications: (p as any).applications,
            certifications: (p as any).certifications,
          };
          list.push(initializeCanonicalOfferingDefaults(offItem, company));
        }
      });
    }
    const servs = getCompanyServices(company);
    if (servs && servs.length > 0) {
      servs.forEach((s, idx) => {
        if (!list.some((item) => item.id === s.id || item.name === s.name)) {
          const offItem: CompanyOffering = {
            id: s.id || `${company.id}-serv-${idx}`,
            slug: s.slug,
            companyId: company.id,
            companySlug: s.companySlug || company.slug || company.id,
            name: s.name,
            type: "service",
            canonicalUrl: s.canonicalUrl,
            category: s.category || "Naval Engineering & Drydock",
            shortDescription: s.shortDescription || s.description || "Comprehensive lifecycle marine operations.",
            status: "ACTIVE",
            code: `SRV-${company.id.slice(0, 3).toUpperCase()}-${idx + 200}`,
            specifications: (s as any).specifications,
            coverImage: (s as any).coverImage || (s as any).primaryImage || (s as any).imageUrl || (s as any).mediaReferences?.[0]?.url,
            mediaReferences: (s as any).mediaReferences || (s as any).media || [],
            media: (s as any).media,
            gallery: (s as any).gallery,
            groundingSources: (s as any).groundingSources,
            commercialInformation: (s as any).commercialInformation,
            applications: (s as any).applications,
            certifications: (s as any).certifications,
          };
          list.push(initializeCanonicalOfferingDefaults(offItem, company));
        }
      });
    }
    if (list.length === 0) {
      list.push(initializeCanonicalOfferingDefaults(initialOffering, company));
    }
    return list;
  }, [company, providedOfferings, initialOffering]);

  // Active offering state
  const [activeOfferingRaw, setActiveOfferingRaw] = useState<CompanyOffering>(initialOffering);
  const [activeTab, setActiveTab] = useState<ModalTab>("overview");
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
  const [inquiryModalMode, setInquiryModalMode] = useState<"INQUIRY" | "OFFICIAL_OFFER">("INQUIRY");

  const openInquiryModalWithUrl = (mode: "INQUIRY" | "OFFICIAL_OFFER") => {
    setInquiryModalMode(mode);
    setIsInquiryModalOpen(true);
    if (typeof window !== "undefined") {
      const currentPath = window.location.pathname.replace(/\/$/, "");
      if (!/-rfq$/i.test(currentPath) && !/\/(rfq|offer)$/i.test(currentPath)) {
        const activeSlug = activeOffering?.slug || activeOffering?.id;
        const compSlug = company.slug || company.id;
        const folder = activeOffering?.type === "service" ? "services" : "products";
        const rfqPath =
          activeSlug && currentPath.toLowerCase().includes(activeSlug.toLowerCase())
            ? `${currentPath}-rfq`
            : activeSlug
            ? `/companies/${compSlug}/${folder}/${activeSlug}-rfq`
            : `/companies/${compSlug}/rfq`;
        window.history.pushState({}, "", rfqPath);
      }
    }
  };

  const closeInquiryModalWithUrl = () => {
    setIsInquiryModalOpen(false);
    if (typeof window !== "undefined") {
      const currentPath = window.location.pathname;
      if (/-rfq\/?$/i.test(currentPath)) {
        window.history.replaceState({}, "", currentPath.replace(/-rfq\/?$/i, ""));
      } else if (/\/(rfq|offer)\/?$/i.test(currentPath)) {
        window.history.replaceState({}, "", currentPath.replace(/\/(rfq|offer)\/?$/i, ""));
      }
    }
  };
  const [advisorInput, setAdvisorInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [showFullSpecs, setShowFullSpecs] = useState(false);
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [isBlueprintExpanded, setIsBlueprintExpanded] = useState(false);
  const [copiedOkf, setCopiedOkf] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [okfFilter, setOkfFilter] = useState<string>("ALL");
  const [showRawOkf, setShowRawOkf] = useState(false);
  const [isMobileAdvisorOpen, setIsMobileAdvisorOpen] = useState(false);
  // Focus trap refs
  const modalContainerRef = useRef<HTMLDivElement>(null);
  const lightboxContainerRef = useRef<HTMLDivElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  // Chat conversation state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeOffering = useMemo(() => {
    return initializeCanonicalOfferingDefaults(activeOfferingRaw, company);
  }, [activeOfferingRaw, company]);

  const canShowBlueprint = useMemo(() => {
    return hasActiveBlueprint(activeOffering);
  }, [activeOffering]);

  useEffect(() => {
    if (activeTab === "blueprint" && !canShowBlueprint) {
      setActiveTab("overview");
    }
  }, [activeTab, canShowBlueprint]);

  // Track active auth session & check if current user is strictly the owner of this offering's company
  const [authSession, setAuthSession] = useState<AuthContext>(() => getCurrentAuthSession());

  useEffect(() => {
    const unsubscribe = subscribeAuthState((newAuth) => {
      setAuthSession(newAuth);
    });
    return () => unsubscribe();
  }, []);

  // Determine if the current viewer is strictly the company owner or authorized admin of THIS company
  const isAuthorizedOwner = useMemo(() => {
    // If caller explicitly passed ownership boolean (e.g. from studio: true, or from public company page: false)
    if (typeof propIsOwner === "boolean") return propIsOwner;

    // Unauthenticated or guest users NEVER see OKF
    if (!authSession || !authSession.uid) return false;

    const targetCompanyId = company?.id || activeOffering?.companyId || activeOfferingRaw?.companyId;
    if (!targetCompanyId) return false;

    // 1. Direct match with company profile ownerId
    if (company?.ownerId && company.ownerId === authSession.uid) {
      return true;
    }

    // 2. Canonical isCompanyOwner / isCompanyAdmin check for this specific company
    if (isCompanyOwner(targetCompanyId, authSession) || isCompanyAdmin(targetCompanyId, authSession)) {
      return true;
    }

    // 3. Check accessContext active organization or memberships for this specific company
    try {
      const accessCtx = resolveAccessContext(authSession);
      if (
        accessCtx.activeOrganization &&
        (accessCtx.activeOrganization.companyId === targetCompanyId ||
          accessCtx.activeOrganization.organizationId === targetCompanyId) &&
        (accessCtx.activeOrganization.role === "OWNER" || accessCtx.activeOrganization.role === "ADMIN")
      ) {
        return true;
      }

      if (
        accessCtx.availableMemberships &&
        accessCtx.availableMemberships.some(
          (m) =>
            (m.companyId === targetCompanyId || m.organizationId === targetCompanyId) &&
            (m.role === "OWNER" || m.role === "ADMIN") &&
            m.memberStatus === "ACTIVE"
        )
      ) {
        return true;
      }
    } catch {
      // Ignore resolution issues
    }

    // 4. Contact / official company email match
    const compEmail =
      (company as any)?.officialEmail || (company as any)?.email || (company as any)?.contactEmail || (company as any)?.setupEmail;
    if (
      compEmail &&
      authSession.email &&
      compEmail.trim().toLowerCase() === authSession.email.trim().toLowerCase()
    ) {
      return true;
    }

    // Default to strictly FALSE: any other user, visitor, or stranger cannot view OKF
    return false;
  }, [propIsOwner, authSession, company, activeOffering?.companyId, activeOfferingRaw?.companyId]);

  // If not authorized as company owner and activeTab is set to "okf", fallback to "overview"
  useEffect(() => {
    if (!isAuthorizedOwner && activeTab === "okf") {
      setActiveTab("overview");
    }
  }, [isAuthorizedOwner, activeTab]);

  const handleCopyOkfMarkdown = () => {
    if (activeOfferingOKFDoc?.fullOkfMarkdown) {
      navigator.clipboard.writeText(activeOfferingOKFDoc.fullOkfMarkdown);
      setCopiedOkf(true);
      setTimeout(() => setCopiedOkf(false), 2000);
    }
  };

  const handleDownloadOkfMarkdown = () => {
    if (activeOfferingOKFDoc?.fullOkfMarkdown) {
      const blob = new Blob([activeOfferingOKFDoc.fullOkfMarkdown], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(activeOfferingOKFDoc.title || "offering").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.okf.md`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const [isOKFModalOpen, setIsOKFModalOpen] = useState(false);
  const [firestoreOKFDoc, setFirestoreOKFDoc] = useState<OKFDocument | null>(null);

  // Fetch Firestore OKF documents on mount or offering change (accessible to all viewers for AI and SEO grounding)
  useEffect(() => {
    if (company?.id) {
      getCompanyOKFDocuments(company.id)
        .then((docs) => {
          const match = docs.find(
            (d) =>
              d.offeringId === activeOffering.id ||
              d.title.toLowerCase().trim() === activeOffering.name.toLowerCase().trim() ||
              (activeOffering.name && d.title.toLowerCase().includes(activeOffering.name.toLowerCase()))
          );
          if (match) {
            setFirestoreOKFDoc(match);
          }
        })
        .catch((err) => console.warn("[ProductExperienceModal] OKF fetch error:", err));
    }
  }, [company?.id, activeOffering.id, activeOffering.name]);

  // Sealed OKF Document Resolution for this offering - Fully aggregates all specs, PDF text, media, drawings & standards
  const activeOfferingOKFDoc = useMemo<OKFDocument>(() => {
    return buildCompleteOKFDocumentFromOffering(activeOffering, company, firestoreOKFDoc);
  }, [activeOffering, company, firestoreOKFDoc]);

  const isOkfTurkish = activeOfferingOKFDoc?.language === "tr";

  const isService = activeOffering.type === "service";

  // Company identity variables (hydrated from live Studio canonical record + company prop)
  const studioRecord =
    getCompanyRecordSync(company.id) ||
    (company.slug ? getCompanyRecordSync(company.slug) : undefined);
  const studioAny = (studioRecord || {}) as any;
  const compAny = (company || {}) as any;

  const displayName =
    studioRecord?.displayName ||
    studioAny.brandName ||
    company.displayName ||
    company.name ||
    studioRecord?.legalName ||
    "Enterprise Shipyard";
  const logoSrc =
    studioRecord?.logoUrl ||
    studioRecord?.logo ||
    company.logoUrl ||
    compAny.logo ||
    null;
  const [logoError, setLogoError] = useState(false);

  const studioHqFacility =
    studioAny.registeredHeadquarters ||
    (Array.isArray(studioAny.physicalFacilities)
      ? studioAny.physicalFacilities.find((f: any) => f?.isHeadquarters) || studioAny.physicalFacilities[0]
      : undefined) ||
    compAny.registeredHeadquarters ||
    (Array.isArray(compAny.physicalFacilities)
      ? compAny.physicalFacilities.find((f: any) => f?.isHeadquarters) || compAny.physicalFacilities[0]
      : undefined);

  const companyCountry =
    studioRecord?.country ||
    studioHqFacility?.country ||
    studioAny.registrationCountry ||
    company.country ||
    compAny.registrationCountry ||
    "";

  const candidateIdentityCity =
    studioRecord?.city ||
    studioAny.headquartersCity ||
    company.headquartersCity ||
    company.city ||
    "";

  const isUnconfiguredRotterdamFallback =
    candidateIdentityCity === "Rotterdam" &&
    companyCountry &&
    companyCountry.toLowerCase() !== "netherlands";

  const headquartersCity =
    (!isUnconfiguredRotterdamFallback && candidateIdentityCity) ||
    studioHqFacility?.city ||
    compAny.contacts?.city ||
    (isUnconfiguredRotterdamFallback ? "" : candidateIdentityCity);

  const companyLocationLabel =
    headquartersCity && companyCountry
      ? `${headquartersCity}, ${companyCountry}`
      : headquartersCity || companyCountry || company.location || "";

  const rawCityId =
    studioAny.registeredSectorCity ||
    studioRecord?.primarySectorCityId ||
    studioRecord?.sectorCityId ||
    (Array.isArray(studioRecord?.sectorCityIds) && studioRecord.sectorCityIds[0]) ||
    compAny.registeredSectorCity ||
    compAny.primarySectorCityId ||
    compAny.sectorCityId ||
    (Array.isArray(company.sectorCityIds) && company.sectorCityIds[0]) ||
    (Array.isArray(company.cityIds) && company.cityIds[0]) ||
    "shipyard";
  const primarySectorCityId = typeof rawCityId === "string" && rawCityId.trim() ? rawCityId.trim() : "shipyard";
  const sectorCityLabel = primarySectorCityId.toLowerCase().endsWith(".city")
    ? primarySectorCityId.toUpperCase()
    : `${primarySectorCityId.toUpperCase()}.CITY`;

  const studioSectorCityLabels: string[] = useMemo(() => {
    const rawList: string[] =
      (Array.isArray(studioAny.participatingSectorCities) && studioAny.participatingSectorCities.length > 0
        ? studioAny.participatingSectorCities
        : undefined) ||
      (Array.isArray(studioRecord?.sectorCityIds) && studioRecord.sectorCityIds.length > 0
        ? studioRecord.sectorCityIds
        : undefined) ||
      (Array.isArray(compAny.participatingSectorCities) && compAny.participatingSectorCities.length > 0
        ? compAny.participatingSectorCities
        : undefined) ||
      (Array.isArray(company.sectorCityIds) && company.sectorCityIds.length > 0
        ? company.sectorCityIds
        : undefined) ||
      (Array.isArray(company.cityIds) && company.cityIds.length > 0
        ? company.cityIds
        : undefined) ||
      [primarySectorCityId];

    const ordered = [
      primarySectorCityId,
      ...rawList.filter((c) => typeof c === "string" && c.trim()),
    ];
    const uniqueLabels: string[] = [];
    for (const id of ordered) {
      const clean = id.trim();
      if (!clean) continue;
      const formatted = clean.toLowerCase().endsWith(".city")
        ? clean.toUpperCase()
        : `${clean.toUpperCase()}.CITY`;
      if (!uniqueLabels.includes(formatted)) {
        uniqueLabels.push(formatted);
      }
    }
    return uniqueLabels.length > 0 ? uniqueLabels : [sectorCityLabel];
  }, [studioAny, studioRecord, compAny, company.sectorCityIds, company.cityIds, primarySectorCityId, sectorCityLabel]);

  const offeringCode = activeOffering.code || `REF-${activeOffering.id.slice(-6).toUpperCase()}`;
  const isVerified = String(company.verificationStatus || "VERIFIED").toLowerCase().includes("verified");

  // Multi-item Media Gallery Generation from Real Uploaded Offering Media (Firebase-first)
  const primaryCoverImg =
    (activeOffering as any).coverImage ||
    (activeOffering as any).primaryImage ||
    (activeOffering as any).imageUrl;

  const mediaGallery: MediaItem[] = useMemo(() => {
    const items: MediaItem[] = [];
    const seenUrls = new Set<string>();

    const addPhoto = (
      rawUrl: string,
      title?: string,
      isCover?: boolean,
      type: "photo" | "technical_drawing" | "video" = "photo"
    ) => {
      if (!rawUrl || typeof rawUrl !== "string") return;
      const cleanUrl = rawUrl.trim();
      if (!cleanUrl) return;
      const lower = cleanUrl.toLowerCase();
      // Exclude non-image documents (PDFs, docx, etc.) from photo gallery
      if (
        lower.includes(".pdf") ||
        lower.includes(".docx") ||
        lower.includes(".xlsx") ||
        lower.includes(".txt") ||
        lower.includes(".dwg") ||
        lower.includes(".cad")
      ) {
        return;
      }
      const formatted = formatMediaImageUrl(cleanUrl);
      if (seenUrls.has(formatted) || seenUrls.has(cleanUrl)) return;
      seenUrls.add(formatted);
      seenUrls.add(cleanUrl);

      const typeLabel: "Technical Drawing" | "Video" | "Photo" =
        type === "video" ? "Video" : type === "technical_drawing" ? "Technical Drawing" : "Photo";
      items.push({
        id: `med-${items.length}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        typeLabel,
        title: title || `${activeOffering.name} Asset ${items.length + 1}`,
        url: formatted,
        badgeTag: isCover
          ? "PRIMARY COVER"
          : type === "video"
          ? "VIDEO"
          : type === "technical_drawing"
          ? "BLUEPRINT"
          : "PHOTO ASSET",
      });
    };

    // 1. Cover Image first if available
    if (primaryCoverImg) {
      addPhoto(primaryCoverImg, activeOffering.name, true);
    }

    // 2. Canonical mediaReferences and media
    const rawRefs = (activeOffering as any).mediaReferences || (activeOffering as any).media;
    if (Array.isArray(rawRefs)) {
      rawRefs.forEach((m: any, idx: number) => {
        if (!m) return;
        if (typeof m === "string") {
          addPhoto(m, `${activeOffering.name} Photo ${idx + 1}`);
        } else {
          const u = m.url || m.src;
          const isDoc = m.type === "drawing" || m.type === "document" || m.type === "datasheet";
          if (!isDoc && u) {
            addPhoto(
              u,
              m.title || m.caption || `${activeOffering.name} Photo ${idx + 1}`,
              m.isCover,
              m.type === "video" ? "video" : "photo"
            );
          }
        }
      });
    }

    // 3. Firestore gallery array (both strings and objects)
    const rawGallery = (activeOffering as any).gallery;
    if (Array.isArray(rawGallery)) {
      rawGallery.forEach((item: any, idx: number) => {
        const u = typeof item === "string" ? item : item?.url || item?.src;
        if (u) addPhoto(u, `${activeOffering.name} Gallery ${idx + 1}`);
      });
    }

    // 4. Firestore images array (both strings and objects)
    const rawImages = (activeOffering as any).images;
    if (Array.isArray(rawImages)) {
      rawImages.forEach((item: any, idx: number) => {
        const u = typeof item === "string" ? item : item?.url || item?.src;
        if (u) addPhoto(u, `${activeOffering.name} Photo ${idx + 1}`);
      });
    }

    // 5. Add user-uploaded technical blueprint drawings if available
    if (canShowBlueprint) {
      const tbDrawings = activeOffering.technicalBlueprint?.drawings || [];
      tbDrawings.forEach((d, idx) => {
        const dwgUrl = d.previewImages && d.previewImages.length > 0 ? d.previewImages[0] : d.fileUrl;
        if (dwgUrl) {
          addPhoto(
            dwgUrl,
            d.label || `${activeOffering.name} — Technical Drawing`,
            false,
            "technical_drawing"
          );
        }
      });
    }

    return items;
  }, [activeOffering, primaryCoverImg, canShowBlueprint]);

  // Fix 1: Helper to locate the first media item with non-empty URL and not failed
  const getFirstValidMediaIndex = (items: MediaItem[], failed: Record<string, boolean>) => {
    if (!items || items.length === 0) return 0;
    const idx = items.findIndex((m) => Boolean(m.url && m.url.trim() && !failed[m.url]));
    return idx !== -1 ? idx : 0;
  };

  // Sync if initialOffering prop changes externally
  useEffect(() => {
    setActiveOfferingRaw(initialOffering);
    setChatMessages([]);
    setShowFullSpecs(false);
    setExpandedNotes({});
  }, [initialOffering]);

  // Reset chat & select default valid media item when switching offering
  useEffect(() => {
    setChatMessages([]);
    setShowFullSpecs(false);
    setExpandedNotes({});
    const initialValidIdx = getFirstValidMediaIndex(mediaGallery, failedImages);
    setActiveMediaIndex(initialValidIdx);
  }, [activeOffering.id, mediaGallery]);

  const handleImageError = (url: string) => {
    setFailedImages((prev) => {
      const updated = { ...prev, [url]: true };
      setActiveMediaIndex((currentIdx) => {
        if (mediaGallery[currentIdx]?.url === url) {
          return getFirstValidMediaIndex(mediaGallery, updated);
        }
        return currentIdx;
      });
      setLightboxIndex((currentIdx) => {
        if (mediaGallery[currentIdx]?.url === url) {
          return getFirstValidMediaIndex(mediaGallery, updated);
        }
        return currentIdx;
      });
      return updated;
    });
  };

  // Open Lightbox handler with real content preference
  const handleOpenLightbox = (indexToOpen?: number) => {
    const targetIdx = typeof indexToOpen === "number" ? indexToOpen : activeMediaIndex;
    const item = mediaGallery[targetIdx];
    if (item && item.url && !failedImages[item.url]) {
      setLightboxIndex(targetIdx);
    } else {
      setLightboxIndex(getFirstValidMediaIndex(mediaGallery, failedImages));
    }
    setIsLightboxOpen(true);
  };

  // Focus Trap and Keyboard Navigation for Modal & Lightbox
  useEffect(() => {
    previousActiveElementRef.current = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";

    // Auto focus close button or first focusable control
    const focusTimeout = setTimeout(() => {
      const firstFocusable = modalContainerRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if (e.key === "Escape") {
        e.preventDefault();
        if (isLightboxOpen) {
          setIsLightboxOpen(false);
        } else {
          onClose();
        }
        return;
      }

      if (e.key === "Tab") {
        const activeContainer = isLightboxOpen ? lightboxContainerRef.current : modalContainerRef.current;
        if (!activeContainer) return;

        const focusableElements = activeContainer.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        const focusable = Array.from(focusableElements).filter(
          (el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement
        );

        if (focusable.length === 0) return;

        const firstElement = focusable[0];
        const lastElement = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement || !activeContainer.contains(document.activeElement)) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement || !activeContainer.contains(document.activeElement)) {
            e.preventDefault();
            firstElement.focus();
          }
        }
        return;
      }

      if (!isInput && e.key === "ArrowLeft") {
        e.preventDefault();
        if (isLightboxOpen) {
          setLightboxIndex((prev) => (prev - 1 + mediaGallery.length) % mediaGallery.length);
        } else {
          setActiveMediaIndex((prev) => (prev - 1 + mediaGallery.length) % mediaGallery.length);
        }
      } else if (!isInput && e.key === "ArrowRight") {
        e.preventDefault();
        if (isLightboxOpen) {
          setLightboxIndex((prev) => (prev + 1) % mediaGallery.length);
        } else {
          setActiveMediaIndex((prev) => (prev + 1) % mediaGallery.length);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearTimeout(focusTimeout);
      document.body.style.overflow = "auto";
      window.removeEventListener("keydown", handleKeyDown);
      previousActiveElementRef.current?.focus();
    };
  }, [isLightboxOpen, mediaGallery.length, onClose]);

  // Derive Key Specifications from actual offering specifications
  const keySpecs = useMemo(() => {
    const specs = activeOffering.specifications || {};
    const entries = Object.entries(specs);

    const list = entries.length > 0
      ? entries.map(([k, v]) => ({ label: k, value: String(v) }))
      : [];

    const priceVal = activeOffering.price || activeOffering.commercialInformation?.price;
    const currencyVal = activeOffering.currency || activeOffering.commercialInformation?.currency || "USD";
    const symbol = currencyVal === "EUR" ? "€" : currencyVal === "TRY" ? "₺" : currencyVal === "GBP" ? "£" : "$";
    const formattedPrice = priceVal
      ? (priceVal.includes("$") || priceVal.includes("€") || priceVal.includes("₺") || priceVal.includes("£") ? priceVal : `${symbol}${priceVal}`)
      : activeOffering.commercialInformation?.pricingGuidance;

    if (formattedPrice) {
      list.unshift({ label: "PRICE / GUIDANCE", value: formattedPrice });
    }

    if (list.length === 0 || (list.length === 1 && formattedPrice)) {
      if (activeOffering.category) {
        list.push({ label: "CATEGORY", value: activeOffering.category });
      }
      if (activeOffering.commercialInformation?.leadTime) {
        list.push({ label: "LEAD TIME", value: activeOffering.commercialInformation.leadTime });
      }
      if (activeOffering.certifications && activeOffering.certifications.length > 0) {
        list.push({ label: "CERTIFICATIONS", value: activeOffering.certifications.join(" • ") });
      }
      if (activeOffering.commercialInformation?.incoterms) {
        list.push({ label: "INCOTERMS", value: activeOffering.commercialInformation.incoterms });
      }
    }
    return list;
  }, [activeOffering]);

  const allSpecEntries = useMemo(() => {
    return Object.entries(activeOffering.specifications || {});
  }, [activeOffering]);

  // Certified Real Engineering Documents (Grounding Sources & Attached PDF Blueprints)
  const downloadDocs = useMemo(() => {
    const docs: Array<{
      id: string;
      title: string;
      type: string;
      size: string;
      badge: string;
      code: string;
      url?: string;
      isDrive?: boolean;
    }> = [];

    // Add Grounding Sources
    if (Array.isArray(activeOffering.groundingSources)) {
      activeOffering.groundingSources.forEach((src, idx) => {
        const isDrive = src.origin === "GOOGLE_DRIVE" || Boolean(src.drivePath) || src.url?.includes("drive.google.com");
        docs.push({
          id: src.id || `gsrc-${idx}`,
          title: src.title || src.filename || `${activeOffering.name} Datasheet`,
          type: (src.fileType?.toLowerCase().includes("pdf") ? "PDF" : (src.fileType || "PDF SPEC")).toUpperCase(),
          size: src.size || "1.5 MB",
          badge: isDrive ? "GOOGLE DRIVE" : "VERIFIED DOC",
          code: src.filename || `DOC-${offeringCode}-${idx + 1}`,
          url: src.url,
          isDrive,
        });
      });
    }

    // Add PDF Blueprints / Documents from media references if not already in list
    const mediaSources =
      (activeOffering as any).mediaReferences ||
      (activeOffering as any).media ||
      [];
    if (Array.isArray(mediaSources)) {
      mediaSources.forEach((m: any, idx: number) => {
        const lower = (m.url || "").toLowerCase();
        const isDoc =
          lower.includes(".pdf") ||
          lower.includes(".docx") ||
          lower.includes(".xlsx") ||
          lower.includes(".txt") ||
          m.type === "drawing" ||
          m.type === "document";

        if (isDoc && !docs.some((d) => d.url === m.url)) {
          const isDrive = m.url?.includes("drive.google.com");
          docs.push({
            id: m.id || `med-pdf-${idx}`,
            title: m.title || `${activeOffering.name} — Technical Blueprint / Schematic`,
            type: lower.includes(".xlsx") ? "XLSX SPREADSHEET" : lower.includes(".docx") ? "DOCX SPEC" : "PDF DOCUMENT",
            size: "Technical Doc",
            badge: isDrive ? "GOOGLE DRIVE" : "TECHNICAL RESOURCE",
            code: `CAD-${offeringCode}-${idx + 1}`,
            url: m.url,
            isDrive,
          });
        }
      });
    }

    return docs;
  }, [activeOffering, offeringCode]);

  // Scroll chat (only on active message interaction, not initial mount)
  const isChatInitialMount = useRef(true);
  useEffect(() => {
    if (isChatInitialMount.current) {
      isChatInitialMount.current = false;
      return;
    }
    if (chatMessages.length > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, isGenerating]);

  // Send message to AI Advisor
  const handleSendMessage = async (textToSend?: string) => {
    const q = (textToSend || advisorInput).trim();
    if (!q || isGenerating) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: "user",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      text: q,
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setAdvisorInput("");
    setIsGenerating(true);

    try {
      // Enrich grounding sources with cached base64 from memory or sessionStorage
      const sourcesWithB64 = (activeOffering.groundingSources || []).map((src) => {
        if ((src as any).base64Data) return src;
        const fromCache = pdfBase64Cache.get(src.filename) || pdfBase64Cache.get(src.title) || pdfBase64Cache.get(activeOffering.id);
        const fromSession = typeof sessionStorage !== "undefined"
          ? (sessionStorage.getItem(`mw_pdf_${src.filename}`) || sessionStorage.getItem(`mw_pdf_${src.title}`) || sessionStorage.getItem(`mw_pdf_${activeOffering.id}`))
          : null;
        if (fromCache || fromSession) {
          return {
            ...src,
            base64Data: fromCache || fromSession,
          };
        }
        return src;
      });

      const enrichedForAdvisor: CompanyOffering = {
        ...activeOffering,
        groundingSources: sourcesWithB64,
        okfDocument: activeOfferingOKFDoc,
      };
      const response = await generateAdvisorAnswer(q, enrichedForAdvisor, displayName, sectorCityLabel);

      const isSealed = q.toLowerCase().includes("official offer") || q.toLowerCase().includes("commercial offer") || q.toLowerCase().includes("package");

      const advisorMsg: ChatMessage = {
        id: `adv-${Date.now()}`,
        sender: "advisor",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        outputTag: "OUT [AI]: ADVISOR DIRECTIVE",
        text: response.text,
        detailedNotes: response.detailedNotes,
        isOfferSealed: isSealed,
        offerDetails: isSealed
          ? {
            referenceCode: offeringCode,
            issuingEntity: displayName,
            incotermsRules: activeOffering.commercialInformation?.incoterms || "EXW / FOB Shipyard Gate",
            jurisdiction: sectorCityLabel,
            milestonePricing: "30% Advance Deposit / 70% Milestone Settlement upon FAT",
            leadTime: activeOffering.commercialInformation?.leadTime || "Standard production slot",
            warranty: activeOffering.commercialInformation?.warranty || "24-Month Marine Guarantee",
          }
          : undefined,
        sources: response.sources,
        actionSuggestion: response.action,
      };
      setChatMessages((prev) => [...prev, advisorMsg]);
    } catch (err) {
      console.warn("[ProductExperienceModal] Advisor answer error:", err);
    } finally {
      setIsGenerating(false);
    }
  };

  // Consolidated Quick Prompt Chips (NO DUPLICATES, NO REDUNDANT RFQ CHIP)
  const quickPromptChips = useMemo(() => [
    { label: "Technical Specs", query: `What are the certified technical specifications and operational parameters for ${activeOffering.name}?` },
    { label: "Suitability & Applications", query: `What are the primary operational applications and vessel use cases for ${activeOffering.name}?` },
    { label: "Compliance & Class", query: `Which classification society approvals (DNV, ABS, LR) and standards apply to ${activeOffering.name}?` },
    { label: "Availability & Delivery", query: `What is the delivery timeline, production lead time, and availability?` },
    { label: "Commercial Terms & Pricing", query: `What are the commercial milestone terms, pricing guidance, and Incoterms?` },
  ], [activeOffering]);

  // File Download / Open Handler
  const handleDownloadDoc = (docTitle: string, docCode: string, docUrl?: string) => {
    if (docUrl) {
      window.open(docUrl, "_blank", "noopener,noreferrer");
      return;
    }

    const content = `=================================================================\n` +
      `MARINEWORLD CANONICAL RECORD — OFFICIAL TECHNICAL SPECIFICATION\n` +
      `Entity: ${activeOffering.name}\n` +
      `Reference ID: ${docCode}\n` +
      `Issuing Node: ${displayName} (${sectorCityLabel})\n` +
      `Verification Timestamp: ${new Date().toISOString()}\n` +
      `=================================================================\n\n` +
      `EXECUTIVE SUMMARY:\n${activeOffering.shortDescription || (activeOffering as any).description || ""}\n\n` +
      `SPECIFICATION PARAMETERS:\n` +
      Object.entries(activeOffering.specifications || {}).map(([k, v]) => `• ${k}: ${v}`).join("\n") +
      `\n\nCOMMERCIAL & INCOTERMS RULES:\n` +
      `• Delivery Basis: ${activeOffering.commercialInformation?.incoterms || "EXW / FOB"}\n` +
      `• Lead Time: ${activeOffering.commercialInformation?.leadTime || "Standard"}\n` +
      `\n=================================================================\n` +
      `Digitally Sealed by MarineWorld Network Protocol.\n`;

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${String(activeOffering.name || "offering").toLowerCase().replace(/[^a-z0-9]/g, "-")}-${docCode}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Construct direct link to this offering modal based on current origin & routing
  const directOfferingUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const origin = window.location.origin;
    const compSlug =
      company?.slug ||
      company?.id ||
      activeOffering?.companySlug ||
      activeOffering?.companyId ||
      "company";
    const offSlug =
      activeOffering?.slug ||
      activeOffering?.id ||
      activeOffering?.name?.toLowerCase().replace(/[^a-z0-9]+/g, "-") ||
      "offering";
    const isServiceType = activeOffering?.type === "service";
    const moduleName = isServiceType ? "services" : "products";

    const basePath = window.location.pathname.startsWith("/company/") ? "/company" : "/companies";
    return `${origin}${basePath}/${encodeURIComponent(compSlug)}/${moduleName}/${encodeURIComponent(offSlug)}`;
  }, [company, activeOffering]);

  // Stage 14.5 — Universal AI & Google SEO Rich Metadata / JSON-LD Injection
  // Exposes 100% of the OKF dataset (specifications, certifications, boundaries, commercial parameters)
  // to Googlebot, GPTBot, ClaudeBot, PerplexityBot, Gemini, and search engines.
  useEffect(() => {
    if (!activeOfferingOKFDoc) return;
    const schema = buildOKFSchemaOrg(activeOfferingOKFDoc, company, directOfferingUrl);
    injectJsonLd(schema, "okf-offering-dataset-jsonld");

    const cleanupMeta = injectOKFMetaAndLinks(activeOfferingOKFDoc, company, directOfferingUrl);
    return () => {
      cleanupMeta();
      const s = document.getElementById("okf-offering-dataset-jsonld");
      if (s && s.parentNode) {
        s.parentNode.removeChild(s);
      }
    };
  }, [activeOfferingOKFDoc, company, directOfferingUrl]);

  const handleCopyLink = async () => {
    if (!directOfferingUrl) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(directOfferingUrl);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = directOfferingUrl;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        textArea.remove();
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (err) {
      console.warn("Failed to copy link:", err);
    }
  };

  const canonicalUrl = activeOffering.canonicalUrl || directOfferingUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 md:p-6 lg:p-8 font-sans"
    >
      {/* Dark backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-md transition-opacity"
        onClick={onClose}
      />

      {/* Main Dual-Pane Modal Container */}
      <div
        ref={modalContainerRef}
        tabIndex={-1}
        className="relative w-full max-w-7xl h-[96dvh] sm:h-[94vh] max-h-[920px] bg-white rounded-xl sm:rounded-card-lg border border-line shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 z-10 focus:outline-hidden"
      >
        {/* Universal AI Grounding & Crawler Semantic OKF Knowledge Base (Hidden visually, readable by Gemini, ChatGPT, Web Crawlers) */}
        <div
          id="ai-knowledge-base-okf"
          className="sr-only select-none pointer-events-none"
          aria-hidden="false"
          data-ai-grounding="okf-open-knowledge-format"
          data-seal-id={activeOfferingOKFDoc?.knowledgeCatalogSeal?.sealId}
        >
          <article>
            <h2>{activeOfferingOKFDoc?.title} — {isOkfTurkish ? "Doğrulanmış Teknik Şartname & OKF Veri Seti" : "Verified Engineering OKF Datasheet"}</h2>
            <p>{activeOfferingOKFDoc?.summaryText}</p>
            <pre>{activeOfferingOKFDoc?.fullOkfMarkdown}</pre>
          </article>
        </div>

        {/* TOP COMPACT VERIFIED OFFERING RECORD BAR (FIX 1) */}
        <div className="px-3.5 py-1.5 sm:px-6 sm:py-2 bg-canvas/80 border-b border-line flex items-center justify-between gap-2 sm:gap-3 font-sans text-xs shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="text-[11px] sm:text-xs font-semibold text-graphite truncate">
              Verified offering record
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-card-xs bg-white border border-line px-2 sm:px-2.5 py-1 text-[10.5px] sm:text-[11px] font-bold text-graphite hover:text-royal hover:border-royal transition cursor-pointer shadow-2xs focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
              title={`Copy direct link: ${directOfferingUrl}`}
              aria-label={copiedLink ? "Link copied" : "Copy link"}
            >
              {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-stone" />}
              <span>{copiedLink ? "COPIED" : "Copy link"}</span>
            </button>
          </div>
        </div>

        {/* FULL-WIDTH 3D TECHNICAL BLUEPRINT & SCHEMATICS STUDIO VIEW (WHEN USER EXPANDS FULLSCREEN) */}
        {isBlueprintExpanded ? (
          <div className="flex-1 flex flex-col overflow-hidden bg-white">
            <TechnicalBlueprint3DViewer
              offering={activeOffering}
              mediaGallery={mediaGallery as any}
              operationalImageryCount={mediaGallery.length}
              isExpanded={true}
              onToggleExpand={() => setIsBlueprintExpanded(false)}
              onSwitchToOperationalImagery={() => {
                setIsBlueprintExpanded(false);
                setActiveTab("overview");
              }}
              onOpenLightbox={(mediaItem) => {
                const idx = mediaGallery.findIndex(
                  (m) => m.id === mediaItem.id || m.url === mediaItem.url
                );
                if (idx !== -1) {
                  setActiveMediaIndex(idx);
                  setLightboxIndex(idx);
                }
                setIsLightboxOpen(true);
              }}
              onClose={onClose}
              className="flex-1"
            />
          </div>
        ) : (
          /* TOP DUAL-PANE BODY AREA (LEFT: PRODUCT/SERVICE | RIGHT: AI ADVISOR) */
          <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden min-h-0 lg:divide-x divide-line">

          {/* LEFT PANE (50%): OFFERING SPECIFICATION RECORD */}
          <div className="shrink-0 lg:shrink lg:flex-1 lg:w-1/2 flex flex-col lg:overflow-hidden bg-white">

            {/* Header Bar */}
            <div className="px-3.5 py-2.5 sm:px-6 sm:py-3 border-b border-line flex items-center justify-between gap-2 sm:gap-4 shrink-0 bg-white">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  id="btn-offering-modal-close"
                  onClick={onClose}
                  className="w-8 h-8 rounded-card-xs border border-line bg-canvas hover:bg-soft text-stone hover:text-graphite flex items-center justify-center transition shrink-0 cursor-pointer shadow-2xs focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                  title="Close Modal"
                  aria-label="Close offering details modal"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="min-w-0 flex items-center gap-1.5 sm:gap-2">
                  <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-[0.1em] sm:tracking-[0.14em] text-royal bg-soft px-2 sm:px-2.5 py-0.5 sm:py-1 rounded border border-royal/20 truncate">
                    {isService ? "SERVICE SPECIFICATION" : "PRODUCT SPECIFICATION"}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-mono font-bold text-stone truncate max-w-[90px] sm:max-w-none">
                    {offeringCode}
                  </span>
                </div>
              </div>

              {/* U-Commerce AI-Native Network Badge */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded bg-royal/10 text-royal font-mono font-bold text-[9.5px] sm:text-[10.5px] border border-royal/20 uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-royal shrink-0" />
                  <span className="hidden sm:inline">U-Commerce | EaaS</span>
                  <span className="sm:hidden">U-COMMERCE</span>
                </span>
              </div>
            </div>

            {/* Navigation Tabs (OVERVIEW | MEDIA | DOCUMENTS | COMPANY) */}
            <div
              role="tablist"
              aria-label="Offering sections"
              className="sticky top-0 z-20 lg:static px-3.5 py-2 sm:px-6 sm:py-2 bg-canvas/95 backdrop-blur-xs lg:bg-canvas border-b border-line flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
            >
              {[
                { id: "overview", label: "OVERVIEW", icon: Info },
                { id: "media", label: `MEDIA (${mediaGallery.length})`, icon: ImageIcon },
                ...(canShowBlueprint ? [{ id: "blueprint" as ModalTab, label: "3D BLUEPRINT", icon: Box }] : []),
                ...(isAuthorizedOwner ? [{ id: "okf" as ModalTab, label: `OKF DATASHEET (${activeOfferingOKFDoc.specifications.length || allSpecEntries.length})`, icon: ShieldCheck, isOkf: true }] : []),
                { id: "downloads", label: `DOCUMENTS (${downloadDocs.length})`, icon: FolderDown },
                { id: "company", label: "COMPANY", icon: Building2 },
              ].map((tab) => {
                const isSelected = activeTab === tab.id;
                const TabIcon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={`tabpanel-${tab.id}`}
                    type="button"
                    id={`btn-tab-${tab.id}`}
                    onClick={() => setActiveTab(tab.id as ModalTab)}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-card-xs text-[10px] sm:text-[10.5px] font-bold uppercase tracking-[0.1em] sm:tracking-[0.12em] transition shrink-0 cursor-pointer focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden ${isSelected
                      ? tab.isOkf
                        ? "bg-slate-900 text-cyan-300 border border-cyan-500/40 shadow-xs"
                        : "bg-white text-royal border border-line shadow-2xs"
                      : tab.isOkf
                        ? "text-cyan-700 hover:text-cyan-900 hover:bg-cyan-50/70 border border-cyan-200/60"
                        : "text-stone hover:text-graphite hover:bg-white/60"
                      }`}
                  >
                    <TabIcon className={`w-3.5 h-3.5 ${tab.isOkf ? (isSelected ? "text-cyan-400" : "text-cyan-600") : "text-royal"}`} />
                    <span>{tab.label}</span>
                    {tab.isOkf && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Left Pane Tab Content */}
            <div className={`flex-1 flex flex-col ${activeTab === "blueprint" ? "min-h-[420px] sm:min-h-[500px] lg:min-h-0 overflow-hidden p-0" : "lg:overflow-y-auto p-3.5 sm:p-5 lg:p-6 space-y-4 sm:space-y-5"}`}>

              {/* TAB 1: OVERVIEW */}
              {activeTab === "overview" && (
                <div
                  role="tabpanel"
                  id="tabpanel-overview"
                  aria-labelledby="btn-tab-overview"
                  className="space-y-4 sm:space-y-5 animate-in fade-in duration-150"
                >

                  {/* KICKER LINE + TITLE + ELEVATED COMPANY IDENTITY CARD (FIX 2) */}
                  <div className="space-y-2.5">
                    {/* Quiet Kicker Line above the offering title */}
                    <div className="text-[10.5px] sm:text-[11px] font-bold text-stone uppercase tracking-wider flex items-center gap-1.5 flex-wrap font-sans">
                      <span>{isService ? "Service specification" : "Product specification"}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-500">Ref {offeringCode}</span>
                    </div>

                    <div className="flex items-start sm:items-center justify-between gap-2.5 sm:gap-3 flex-wrap">
                      <h1
                        id="product-modal-title"
                        className="text-lg sm:text-2xl font-extrabold text-graphite tracking-tight leading-snug uppercase font-sans break-words"
                      >
                        {activeOffering.name}
                      </h1>

                      {(() => {
                        const priceVal = activeOffering.price || activeOffering.commercialInformation?.price;
                        const currencyVal = activeOffering.currency || activeOffering.commercialInformation?.currency || "USD";
                        const symbol = currencyVal === "EUR" ? "€" : currencyVal === "TRY" ? "₺" : currencyVal === "GBP" ? "£" : "$";
                        const formattedPrice = priceVal
                          ? (priceVal.includes("$") || priceVal.includes("€") || priceVal.includes("₺") || priceVal.includes("£") ? priceVal : `${symbol}${priceVal}`)
                          : activeOffering.commercialInformation?.pricingGuidance;
                        if (!formattedPrice) return null;
                        return (
                          <span className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono font-bold text-xs sm:text-sm shadow-2xs">
                            <span className="text-[10px] text-emerald-600 font-medium">PRICE:</span>
                            <span>{formattedPrice}</span>
                          </span>
                        );
                      })()}
                    </div>

                    {/* Elevated Company Identity Card matching Business Twin standard */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 p-3 rounded-card-md border border-line bg-canvas">
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        {/* Medallion avatar (double ring style) */}
                        <div className="relative flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full border border-royal p-[2px] bg-white shadow-2xs">
                          <div className="flex h-full w-full items-center justify-center rounded-full border border-line bg-canvas overflow-hidden font-sans text-xs font-bold text-graphite">
                            {logoSrc && !logoError ? (
                              <img
                                src={logoSrc}
                                alt={displayName}
                                className="h-full w-full object-contain p-0.5 rounded-full"
                                onError={() => setLogoError(true)}
                              />
                            ) : (
                              <span>{company.initials || displayName.slice(0, 2).toUpperCase()}</span>
                            )}
                          </div>
                        </div>

                        {/* Name, inline verification, and quiet second line */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-graphite text-[13px] sm:text-[13.5px] truncate">
                              {displayName}
                            </span>
                            {isVerified && (
                              <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-emerald-700 whitespace-nowrap">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Verified</span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10.5px] sm:text-[11px] text-stone font-medium mt-0.5 truncate">
                            <span className="shrink-0">{sectorCityLabel}</span>
                            <span className="text-slate-300 shrink-0">·</span>
                            <span className="truncate">{activeOffering.category}</span>
                          </div>
                        </div>
                      </div>

                      {/* Right side: View company button */}
                      <button
                        type="button"
                        id="btn-view-company-from-offering"
                        onClick={() => {
                          const compPath = `/companies/${company.slug || company.id}`;
                          window.history.pushState({}, "", compPath);
                          window.dispatchEvent(new PopStateEvent("popstate"));
                          onClose();
                        }}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1 rounded-card-xs border border-line bg-white hover:bg-slate-50 text-slate-700 hover:text-royal px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0 shadow-2xs focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                        aria-label={`View ${displayName} company profile`}
                      >
                        <span>View company</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-stone" />
                      </button>
                    </div>

                    <p className="text-[12.5px] sm:text-[13px] text-stone leading-relaxed">
                      {activeOffering.shortDescription}
                    </p>
                  </div>

                  {/* MEDIA GALLERY WITH THUMBNAILS & LIGHTBOX (PROBLEM 2 FIX) */}
                  <div className="space-y-2.5">
                    {/* Main Active Media Preview */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`Open enlarged view of ${mediaGallery[activeMediaIndex]?.title || "media"}`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          if (mediaGallery.length > 0) {
                            setLightboxIndex(activeMediaIndex);
                            setIsLightboxOpen(true);
                          }
                        }
                      }}
                      onClick={() => {
                        if (mediaGallery.length > 0) {
                          setLightboxIndex(activeMediaIndex);
                          setIsLightboxOpen(true);
                        }
                      }}
                      className="group relative w-full h-48 sm:h-60 rounded-card-md overflow-hidden bg-slate-100 border border-line shadow-xs cursor-pointer select-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden flex items-center justify-center"
                    >
                      {mediaGallery.length === 0 ? (
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-400 bg-slate-100">
                          <ImageIcon className="w-10 h-10 text-slate-400 mb-2" />
                          <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">No Visual Media Uploaded</p>
                          <p className="text-[10.5px] text-slate-500 mt-1">Photos and technical drawings added in Studio will appear here</p>
                        </div>
                      ) : mediaGallery[activeMediaIndex]?.url?.toLowerCase().includes(".pdf") ? (
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-900 text-white">
                          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-3 shadow-inner group-hover:scale-105 transition-transform">
                            <FileText className="w-7 h-7" />
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-white max-w-[85%] truncate mb-1">
                            {mediaGallery[activeMediaIndex]?.title}
                          </p>
                          <span className="text-[9.5px] font-mono text-rose-400 font-extrabold uppercase tracking-wider bg-rose-950/60 px-2.5 py-1 rounded border border-rose-800/50">
                            PDF BLUEPRINT / SCHEMATIC
                          </span>
                        </div>
                      ) : !failedImages[mediaGallery[activeMediaIndex]?.url] ? (
                        <img
                          src={mediaGallery[activeMediaIndex]?.url}
                          alt={mediaGallery[activeMediaIndex]?.title}
                          onError={() => handleImageError(mediaGallery[activeMediaIndex]?.url)}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-400 bg-slate-100">
                          <ImageIcon className="w-10 h-10 text-slate-400 mb-2" />
                          <p className="text-xs font-bold text-slate-700">Image Record Unavailable</p>
                          <p className="text-[10.5px] text-slate-500 mt-1">{mediaGallery[activeMediaIndex]?.title}</p>
                        </div>
                      )}

                      {/* Top Left Media Type Badge (hidden for regular photos) */}
                      {mediaGallery.length > 0 && mediaGallery[activeMediaIndex]?.type !== "photo" && (
                        <div className="absolute top-3 left-3 flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 rounded-card-xs bg-royal text-white px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.12em] shadow-xs">
                            {mediaGallery[activeMediaIndex]?.type === "video" ? (
                              <Play className="w-3 h-3 fill-current" />
                            ) : (
                              <FileCode className="w-3 h-3" />
                            )}
                            <span>{mediaGallery[activeMediaIndex]?.typeLabel}</span>
                          </span>
                        </div>
                      )}

                      {/* Top Right Position Counter & Enlarge Hint */}
                      {mediaGallery.length > 0 && (
                        <div className="absolute top-3 right-3 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-card-xs bg-slate-950/80 backdrop-blur-md text-white text-[10.5px] font-mono font-bold border border-white/20 shadow-xs">
                            {activeMediaIndex + 1} / {mediaGallery.length}
                          </span>
                          <div className="w-7 h-7 rounded-card-xs bg-slate-950/80 backdrop-blur-md text-white flex items-center justify-center border border-white/20 group-hover:bg-royal transition">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      )}

                      {/* Video Play Button Overlay if Video */}
                      {mediaGallery[activeMediaIndex]?.type === "video" && !failedImages[mediaGallery[activeMediaIndex]?.url] && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="w-12 h-12 rounded-full bg-white/95 text-royal flex items-center justify-center shadow-xl group-hover:scale-110 transition">
                            <Play className="w-6 h-6 fill-current ml-1" />
                          </div>
                        </div>
                      )}

                      {/* Bottom Right Click to Enlarge Bar */}
                      <div className="absolute bottom-3 right-3 flex items-center pointer-events-none">
                        <span className="text-[10px] font-bold text-royal bg-white/90 px-2 py-0.5 rounded uppercase tracking-wider shrink-0">
                          Click to enlarge
                        </span>
                      </div>
                    </div>

                    {/* Thumbnail Strip */}
                    <div
                      role="region"
                      aria-label="Media thumbnails"
                      className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 w-full max-w-full flex-nowrap"
                    >
                      {mediaGallery.map((m, idx) => {
                        const isActive = activeMediaIndex === idx;
                        const isPdf = m.url?.toLowerCase().includes(".pdf") || m.type === "technical_drawing";
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setActiveMediaIndex(idx)}
                            className={`group relative w-16 h-12 sm:w-20 sm:h-14 rounded-card-xs overflow-hidden border transition shrink-0 cursor-pointer text-left focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden ${isActive
                              ? "border-royal ring-2 ring-royal/40 shadow-sm scale-105"
                              : "border-line opacity-75 hover:opacity-100 hover:border-slate-400"
                              }`}
                            title={m.title}
                            aria-label={`View thumbnail ${idx + 1} of ${mediaGallery.length}: ${m.title}`}
                          >
                            {isPdf ? (
                              <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center p-1 text-center group-hover:bg-slate-850 transition-colors">
                                <div className="w-6 h-6 rounded-md bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-0.5">
                                  <FileText className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[7.5px] font-mono font-bold text-rose-300 uppercase tracking-tighter truncate max-w-[90%]">
                                  PDF
                                </span>
                              </div>
                            ) : !failedImages[m.url] ? (
                              <img src={m.url} alt={m.title} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full bg-slate-800 flex items-center justify-center text-slate-400">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}

                            <div className="absolute inset-0 bg-black/15 group-hover:bg-transparent transition" />

                            {(isPdf || m.type === "video") && (
                              <span className={`absolute bottom-0.5 left-0.5 px-1 py-0.2 rounded text-[7.5px] font-bold uppercase tracking-tighter ${isPdf ? "bg-rose-950/95 text-rose-300 border border-rose-800/60" : "bg-slate-950/90 text-white"
                                }`}>
                                {isPdf ? "PDF" : "VIDEO"}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3D Blueprint Quick Access Banner */}
                  {canShowBlueprint && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveTab("blueprint")}
                        className="w-full flex items-center justify-between p-3 rounded-card-sm border border-cyan-500/30 bg-gradient-to-r from-slate-900 via-slate-850 to-cyan-950 text-white hover:border-cyan-400 hover:shadow-md transition group text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-400 shrink-0 group-hover:scale-105 transition">
                            <Box className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                                3D Technical Blueprint & Schematics
                              </span>
                              {activeOffering.technicalBlueprint?.drawingNumber && (
                                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/80 text-cyan-400 border border-cyan-500/40">
                                  {activeOffering.technicalBlueprint.drawingNumber}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 truncate">
                              Interactive CAD vector model, general arrangement cutaway & engineering specs
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] font-mono font-bold text-cyan-400 uppercase tracking-wider shrink-0 bg-cyan-500/10 px-2.5 py-1 rounded border border-cyan-400/30 group-hover:bg-cyan-500/20 transition ml-2">

                          <ChevronRight className="w-3.5 h-3.5" />
                        </div>
                      </button>
                    </div>
                  )}

                  {/* TWO CLEARLY DIFFERENTIATED CTAs (PROBLEM 4 FIX) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {/* Primary CTA (Solid fill): Formal RFQ */}
                    <button
                      type="button"
                      id="btn-request-official-offer"
                      onClick={() => openInquiryModalWithUrl("OFFICIAL_OFFER")}
                      className="flex items-center justify-center gap-2 rounded-card-xs bg-royal hover:bg-royal-dark text-white px-4 py-3 text-xs font-extrabold transition shadow-2xs cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                      aria-label="Request official offer for this offering"
                    >
                      <Bookmark className="w-4 h-4" />
                      <span>Request official offer</span>
                    </button>

                    {/* Secondary CTA (Outline/Ghost): Informal Question via Connect */}
                    <button
                      type="button"
                      id="btn-message-company"
                      onClick={() => {
                        if (onOpenConnectModal) {
                          onOpenConnectModal(activeOffering.name);
                        } else {
                          openInquiryModalWithUrl("INQUIRY");
                        }
                      }}
                      className="flex items-center justify-center gap-2 rounded-card-xs border border-line bg-canvas hover:bg-soft text-graphite hover:text-royal px-4 py-3 text-xs font-extrabold transition shadow-2xs cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                      aria-label="Message company directly with an informal question"
                    >
                      <MessageSquare className="w-4 h-4 text-stone" />
                      <span>Message company</span>
                    </button>
                  </div>

                  {/* Key Specifications / Attributes (FIX 3: Icon-Led Fact Rows matching Business Twin standard) */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between border-b border-line pb-1.5 gap-2">
                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-royal" />
                        <h3 className="text-[10.5px] font-bold text-graphite uppercase tracking-[0.14em]">
                          {isService ? "Key Service Attributes" : "Key Specifications"}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2">
                        {isAuthorizedOwner && (
                          <button
                            type="button"
                            onClick={() => setActiveTab("okf")}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 text-cyan-300 hover:bg-slate-800 border border-cyan-500/40 text-[10.5px] font-mono font-bold transition shadow-2xs hover:border-cyan-400 cursor-pointer"
                            title="Open Verified Open Knowledge Format (OKF) Datasheet (Owner & AI Only)"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                            <span>OKF DATASHEET</span>
                            <span className="px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-300 text-[9px] border border-cyan-500/40">
                              SEALED
                            </span>
                          </button>
                        )}

                        {allSpecEntries.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowFullSpecs(!showFullSpecs)}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-royal hover:underline cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden rounded"
                            aria-expanded={showFullSpecs}
                          >
                            <span>{showFullSpecs ? "Hide Full Specs" : `View Full Specs (${allSpecEntries.length})`}</span>
                            {showFullSpecs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 4 Highlight Metric Cards - Icon-Led Fact Rows matching Business Twin standard */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 text-xs">
                      {keySpecs.map((item, idx) => {
                        const SpecIcon = getAttributeIcon(item.label);
                        return (
                          <div
                            key={idx}
                            className="flex items-start sm:items-center gap-3 sm:gap-3.5 p-3 sm:p-3.5 rounded-card-md border border-line bg-canvas"
                          >
                            <div className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 flex items-center justify-center rounded-card-sm border border-line bg-white text-stone shadow-2xs">
                              <SpecIcon className="h-4 w-4 text-slate-600" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="text-[10.5px] sm:text-[11px] font-bold text-stone uppercase tracking-wider block break-words sm:truncate">
                                {item.label}
                              </span>
                              <span className="font-semibold text-graphite text-[13px] sm:text-[13.5px] block break-words sm:truncate">
                                {item.value}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Progressive Disclosure: Full Specifications Expansion */}
                    {showFullSpecs && allSpecEntries.length > 0 && (
                      <div className="p-3 sm:p-4 rounded-card-sm border border-royal/30 bg-soft/40 space-y-3 animate-in fade-in duration-200">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-royal">
                            Complete Specification Dataset
                          </span>
                          <span className="text-[10px] text-stone font-mono">
                            {allSpecEntries.length} Parameters
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                          {allSpecEntries.map(([k, v], i) => {
                            const SpecIcon = getAttributeIcon(k);
                            return (
                              <div key={i} className="flex items-start sm:items-center gap-2.5 p-2.5 rounded-card-xs bg-white border border-line">
                                <div className="h-7 w-7 shrink-0 flex items-center justify-center rounded-card-xs border border-line bg-canvas text-stone">
                                  <SpecIcon className="h-3.5 w-3.5 text-slate-600" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <span className="text-[10px] font-bold text-stone uppercase tracking-wider block break-words sm:truncate">{k}</span>
                                  <span className="font-semibold text-graphite text-xs block break-words sm:truncate">{String(v)}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* TAB 2: MEDIA (ALL ITEMS GRID) */}
              {activeTab === "media" && (
                <div
                  role="tabpanel"
                  id="tabpanel-media"
                  aria-labelledby="btn-tab-media"
                  className="space-y-4 animate-in fade-in duration-150"
                >
                  <div className="flex items-center justify-between border-b border-line pb-2">
                    <h3 className="text-[10.5px] font-bold text-graphite uppercase tracking-[0.14em] flex items-center gap-2">
                      <ImageIcon className="w-3.5 h-3.5 text-royal" />
                      <span>Media Assets & Drawings ({mediaGallery.length})</span>
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {mediaGallery.map((m, idx) => (
                      <div
                        key={m.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Open media: ${m.title}`}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setActiveMediaIndex(idx);
                            setLightboxIndex(idx);
                            setIsLightboxOpen(true);
                          }
                        }}
                        onClick={() => {
                          setActiveMediaIndex(idx);
                          setLightboxIndex(idx);
                          setIsLightboxOpen(true);
                        }}
                        className={`group relative rounded-card-md overflow-hidden border transition cursor-pointer focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden ${activeMediaIndex === idx ? "border-royal ring-1 ring-royal/20" : "border-line hover:border-slate-400"
                          }`}
                      >
                        <div className="aspect-video relative bg-slate-100">
                          {!failedImages[m.url] ? (
                            <img
                              src={m.url}
                              alt={m.title}
                              onError={() => handleImageError(m.url)}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-slate-400 bg-slate-100">
                              <ImageIcon className="w-8 h-8 text-slate-400 mb-1" />
                              <p className="text-[11px] font-bold text-slate-700">No media uploaded yet</p>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />

                          {m.type !== "photo" && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-card-xs text-[9px] font-bold bg-royal text-white uppercase tracking-wider">
                              {m.typeLabel}
                            </span>
                          )}

                          {m.type === "video" && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <div className="w-9 h-9 rounded-full bg-white/90 text-royal flex items-center justify-center shadow-md group-hover:scale-110 transition">
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </div>
                            </div>
                          )}

                          <div className="absolute bottom-2 left-2 right-2">
                            <p className="text-[11px] font-bold text-white truncate uppercase">{m.title}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: 3D BLUEPRINT / SCHEMATICS */}
              {activeTab === "blueprint" && (
                <div
                  role="tabpanel"
                  id="tabpanel-blueprint"
                  aria-labelledby="btn-tab-blueprint"
                  className="flex-1 flex flex-col h-full overflow-hidden animate-in fade-in duration-150"
                >
                  <TechnicalBlueprint3DViewer
                    offering={activeOffering}
                    mediaGallery={mediaGallery as any}
                    operationalImageryCount={mediaGallery.length}
                    isExpanded={false}
                    onToggleExpand={() => setIsBlueprintExpanded(true)}
                    onSwitchToOperationalImagery={() => setActiveTab("overview")}
                    onOpenLightbox={(mediaItem) => {
                      const idx = mediaGallery.findIndex(
                        (m) => m.id === mediaItem.id || m.url === mediaItem.url
                      );
                      if (idx !== -1) {
                        setActiveMediaIndex(idx);
                        setLightboxIndex(idx);
                      }
                      setIsLightboxOpen(true);
                    }}
                    onClose={onClose}
                    className="flex-1"
                  />
                </div>
              )}

              {/* TAB 3: DOCUMENTS */}
              {activeTab === "downloads" && (
                <div
                  role="tabpanel"
                  id="tabpanel-downloads"
                  aria-labelledby="btn-tab-downloads"
                  className="space-y-4 animate-in fade-in duration-150"
                >
                  <div className="flex items-center justify-between border-b border-line pb-2">
                    <h3 className="text-[10.5px] font-bold text-graphite uppercase tracking-[0.14em] flex items-center gap-2">
                      <FolderDown className="w-3.5 h-3.5 text-royal" />
                      <span>Certified Engineering Documents ({downloadDocs.length})</span>
                    </h3>
                  </div>

                  {downloadDocs.length === 0 ? (
                    <div className="p-8 rounded-card-md border border-dashed border-slate-300 bg-slate-50 text-center space-y-2">
                      <FolderDown className="w-8 h-8 mx-auto text-slate-400" />
                      <p className="text-xs font-bold text-graphite uppercase">No Official Documents Attached</p>
                      <p className="text-xs text-stone">
                        Datasheets, certifications and blueprints uploaded in Studio will appear here for direct access.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {downloadDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-2 p-3 sm:p-3.5 rounded-card-sm border border-line bg-white hover:border-royal/60 hover:shadow-2xs transition"
                        >
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-card-xs bg-soft text-royal flex items-center justify-center shrink-0 border border-royal/20">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11.5px] sm:text-[12px] font-bold text-graphite truncate uppercase">{doc.title}</p>
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[9.5px] sm:text-[10px] text-stone font-medium mt-0.5">
                                <span className="font-bold text-graphite truncate max-w-[140px] sm:max-w-none">{doc.code}</span>
                                <span>•</span>
                                <span>{doc.size}</span>
                                <span>•</span>
                                <span className="text-emerald-600 font-bold uppercase">{doc.badge}</span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(doc.title, doc.code, doc.url)}
                            className="inline-flex items-center gap-1.5 rounded-card-xs bg-canvas hover:bg-slate-950 hover:text-white text-graphite px-2.5 sm:px-3 py-1.5 text-xs font-bold transition cursor-pointer shrink-0 ml-1 sm:ml-3 border border-line focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                            aria-label={`Download ${doc.title} (${doc.code})`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline uppercase tracking-wider">{doc.url ? "Open / View" : "Download"}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3.5: OKF VERIFIED DATASHEET SECTION (COMPLETELY COMPREHENSIVE & FLAWLESS - OWNER ONLY) */}
              {activeTab === "okf" && isAuthorizedOwner && (
                <div
                  role="tabpanel"
                  id="tabpanel-okf"
                  aria-labelledby="btn-tab-okf"
                  className="space-y-5 animate-in fade-in duration-150 font-sans"
                >
                  {/* Google Knowledge Catalog Seal & Digital Notarization Hero Header */}
                  <div className="relative overflow-hidden rounded-2xl border border-cyan-500/40 bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 p-5 text-white shadow-md">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-400 shrink-0 shadow-xs">
                          <ShieldCheck className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              SEALED OKF v1.0 • NOTARIZED
                            </span>
                            <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-500/30">
                              ID: {activeOfferingOKFDoc.knowledgeCatalogSeal.sealId}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-white tracking-tight mt-1 truncate">
                            {activeOfferingOKFDoc.title}
                          </h3>
                          <p className="text-xs text-slate-300/90 mt-0.5 line-clamp-2">
                            {activeOfferingOKFDoc.summaryText || `${activeOffering.name} verified engineering datasheet & technical specifications dataset.`}
                          </p>
                        </div>
                      </div>

                      {/* Header Actions */}
                      <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                        <button
                          type="button"
                          onClick={() => setIsOKFModalOpen(true)}
                          className="px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                          title="Open Full Knowledge Catalog Seal Inspector"
                        >
                          <Eye className="w-3.5 h-3.5 text-cyan-300" />
                          <span>Inspect Seal</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleCopyOkfMarkdown}
                          className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-medium transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                          title="Copy Authoritative OKF Markdown (.okf.md)"
                        >
                          {copiedOkf ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-300" />}
                          <span>{copiedOkf ? "Copied!" : "Copy OKF"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleDownloadOkfMarkdown}
                          className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition shadow-2xs cursor-pointer"
                          title="Download .okf.md"
                          aria-label="Download OKF Document"
                        >
                          <Download className="w-4 h-4 text-slate-300" />
                        </button>
                      </div>
                    </div>

                    {/* Notarization Ledger Line */}
                    <div className="mt-4 pt-3 border-t border-cyan-500/20 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] font-mono">
                      <div className="flex items-center gap-1.5 text-slate-400">
                        <span className="text-slate-500">Authority:</span>
                        <span className="text-slate-200 truncate">{activeOfferingOKFDoc.knowledgeCatalogSeal.authority}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-400">
                        <span className="text-slate-500">SHA-256:</span>
                        <span className="text-cyan-300 truncate font-semibold" title={activeOfferingOKFDoc.knowledgeCatalogSeal.hashSha256}>
                          {activeOfferingOKFDoc.knowledgeCatalogSeal.hashSha256.slice(0, 16)}...
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(activeOfferingOKFDoc.knowledgeCatalogSeal.hashSha256);
                            setCopiedHash(true);
                            setTimeout(() => setCopiedHash(false), 2000);
                          }}
                          className="text-slate-400 hover:text-white"
                          title="Copy SHA-256 Digest"
                        >
                          {copiedHash ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-400">
                        <span className="text-slate-500">Origin:</span>
                        <span className="text-emerald-300 truncate font-medium">
                          {activeOfferingOKFDoc.lineage.sourceOrigin} ({activeOfferingOKFDoc.lineage.originalFileName || "Direct Verified Input"})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* SECTION 1: EXHAUSTIVE TECHNICAL SPECIFICATION MATRIX */}
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-2">
                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="w-4 h-4 text-royal" />
                        <h4 className="text-xs font-bold text-graphite uppercase tracking-wider">
                          {isOkfTurkish ? "Doğrulanmış Teknik Parametre Matrisi" : "Verified Technical Specifications Matrix"}
                        </h4>
                        <span className="px-2 py-0.5 rounded-full bg-soft text-royal text-[10px] font-mono font-bold">
                          {activeOfferingOKFDoc.specifications.length > 0 ? activeOfferingOKFDoc.specifications.length : allSpecEntries.length} {isOkfTurkish ? "Parametre" : "Parameters"}
                        </span>
                      </div>

                      {/* Category Filter Pills */}
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                        {["ALL", "PHYSICAL", "ELECTRICAL", "PERFORMANCE", "GENERAL"].map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setOkfFilter(cat)}
                            className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-mono font-bold transition shrink-0 cursor-pointer ${
                              okfFilter === cat
                                ? "bg-royal text-white shadow-2xs"
                                : "bg-canvas text-stone hover:bg-soft hover:text-graphite border border-line"
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Specification Table */}
                    <div className="rounded-xl border border-line bg-white overflow-x-auto shadow-2xs">
                      <table className="w-full text-left text-xs border-collapse min-w-[480px] sm:min-w-0">
                        <thead>
                          <tr className="bg-canvas border-b border-line text-[10.5px] font-mono font-bold text-stone uppercase tracking-wider">
                            <th className="py-2.5 px-4 w-1/3">{isOkfTurkish ? "Parametre" : "Parameter"}</th>
                            <th className="py-2.5 px-4">{isOkfTurkish ? "Değer / Derece" : "Value / Rating"}</th>
                            <th className="py-2.5 px-3 text-center w-28">{isOkfTurkish ? "Kategori" : "Category"}</th>
                            <th className="py-2.5 px-3 text-right w-24">{isOkfTurkish ? "Doğrulama" : "Verification"}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line/70">
                          {activeOfferingOKFDoc.specifications.length > 0 ? (
                            activeOfferingOKFDoc.specifications
                              .filter((spec) => {
                                if (okfFilter === "ALL") return true;
                                return (spec.category || "GENERAL").toUpperCase() === okfFilter;
                              })
                              .map((spec, idx) => (
                                <tr key={idx} className="hover:bg-canvas/60 transition-colors">
                                  <td className="py-2.5 px-4 font-semibold text-graphite text-xs">
                                    {spec.label || spec.key}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono font-bold text-slate-800 text-xs">
                                    {spec.value} {spec.unit ? <span className="text-stone font-normal">{spec.unit}</span> : null}
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    <span className="px-2 py-0.5 rounded text-[9.5px] font-mono font-bold bg-soft text-royal border border-royal/20 uppercase">
                                      {spec.category || "GENERAL"}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      {((spec.confidence || 0.99) * 100).toFixed(0)}%
                                    </span>
                                  </td>
                                </tr>
                              ))
                          ) : allSpecEntries.length > 0 ? (
                            allSpecEntries.map(([k, v], idx) => (
                              <tr key={idx} className="hover:bg-canvas/60 transition-colors">
                                <td className="py-2.5 px-4 font-semibold text-graphite text-xs">{k}</td>
                                <td className="py-2.5 px-4 font-mono font-bold text-slate-800 text-xs">{String(v)}</td>
                                <td className="py-2.5 px-3 text-center">
                                  <span className="px-2 py-0.5 rounded text-[9.5px] font-mono font-bold bg-soft text-royal border border-royal/20 uppercase">
                                    GENERAL
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    99%
                                  </span>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="py-6 text-center text-xs text-stone italic">
                                {isOkfTurkish ? "Tanımlı teknik parametre bulunmuyor. Şartnameler kaynak belgelerden türetilmektedir." : "No technical parameters defined. Specifications are derived from source datasheets."}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* SECTION 2: CLASSIFICATION APPROVALS & STANDARDS */}
                  {((activeOfferingOKFDoc.certifications && activeOfferingOKFDoc.certifications.length > 0) ||
                    (activeOfferingOKFDoc.standards && activeOfferingOKFDoc.standards.length > 0)) && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 border-b border-line pb-1.5">
                        <Award className="w-4 h-4 text-emerald-600" />
                        <h4 className="text-xs font-bold text-graphite uppercase tracking-wider">
                          {isOkfTurkish ? "Klas Kuruluşları & Düzenleyici Standartlar" : "Classification Societies & Regulatory Standards"}
                        </h4>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {Array.from(new Set([
                          ...(activeOfferingOKFDoc.certifications || []),
                          ...(activeOfferingOKFDoc.standards || []),
                        ])).map((item, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-center gap-2.5 shadow-2xs"
                          >
                            <span className="w-7 h-7 rounded-lg bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-700 shrink-0">
                              <ShieldCheck className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <span className="text-[10px] font-mono text-emerald-800 font-bold block uppercase tracking-wider">
                                {isOkfTurkish ? "AKREDİTASYON" : "ACCREDITATION"}
                              </span>
                              <span className="text-xs font-bold text-slate-900 truncate block">
                                {item}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SECTION 3: OPERATIONAL BOUNDARIES & APPLICATION DOMAINS */}
                  {(activeOfferingOKFDoc.operationalBoundaries && activeOfferingOKFDoc.operationalBoundaries.length > 0) && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 border-b border-line pb-1.5">
                        <Compass className="w-4 h-4 text-royal" />
                        <h4 className="text-xs font-bold text-graphite uppercase tracking-wider">
                          {isOkfTurkish ? "Operasyonel Sınırlar & Hedef Tekne Uyumluluğu" : "Operational Boundaries & Target Vessel Compatibility"}
                        </h4>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {activeOfferingOKFDoc.operationalBoundaries.map((app, idx) => (
                          <span
                            key={idx}
                            className="px-3 py-1.5 rounded-lg border border-line bg-canvas text-graphite text-xs font-medium flex items-center gap-1.5 shadow-2xs"
                          >
                            <Anchor className="w-3.5 h-3.5 text-royal shrink-0" />
                            <span>{app}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SECTION 4: COMMERCIAL PARAMETERS & RFQ TERMS */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 border-b border-line pb-1.5">
                      <Tag className="w-4 h-4 text-royal" />
                      <h4 className="text-xs font-bold text-graphite uppercase tracking-wider">
                        {isOkfTurkish ? "Ticari Parametreler & RFQ Yönetimi" : "Commercial Parameters & RFQ Governance"}
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
                      <div className="p-3 rounded-xl border border-line bg-canvas space-y-1">
                        <span className="text-[10px] font-mono text-stone font-bold uppercase tracking-wider block">
                          {isOkfTurkish ? "Fiyatlandırma Modeli" : "Pricing Mode"}
                        </span>
                        <span className="text-xs font-bold text-graphite block truncate">
                          {activeOfferingOKFDoc.commercialParameters?.pricingModel || (isOkfTurkish ? "Talep Üzerine / RFQ" : "Available upon RFQ")}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl border border-line bg-canvas space-y-1">
                        <span className="text-[10px] font-mono text-stone font-bold uppercase tracking-wider block">
                          {isOkfTurkish ? "Teslimat Şekli" : "Incoterms"}
                        </span>
                        <span className="text-xs font-bold text-graphite block truncate">
                          {activeOfferingOKFDoc.commercialParameters?.paymentTerms || (isOkfTurkish ? "EXW Tersane Teslim" : "EXW / FOB Shipyard Gate")}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl border border-line bg-canvas space-y-1">
                        <span className="text-[10px] font-mono text-stone font-bold uppercase tracking-wider block">
                          {isOkfTurkish ? "Teslimat Süresi" : "Lead Time"}
                        </span>
                        <span className="text-xs font-bold text-graphite block truncate">
                          {activeOfferingOKFDoc.commercialParameters?.leadTimeDays
                            ? `${activeOfferingOKFDoc.commercialParameters.leadTimeDays} ${isOkfTurkish ? "Gün" : "Days"}`
                            : (isOkfTurkish ? "4 - 8 Hafta" : "4 - 8 Weeks")}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl border border-line bg-canvas space-y-1">
                        <span className="text-[10px] font-mono text-stone font-bold uppercase tracking-wider block">
                          {isOkfTurkish ? "Garanti Şartları" : "Warranty Terms"}
                        </span>
                        <span className="text-xs font-bold text-graphite block truncate" title={activeOfferingOKFDoc.commercialParameters?.warrantyPeriod || (isOkfTurkish ? "24 Ay Kapsamlı Üretici Garantisi" : "24-Month Comprehensive Marine Manufacturer Warranty")}>
                          {activeOfferingOKFDoc.commercialParameters?.warrantyPeriod || (isOkfTurkish ? "24 Ay Kapsamlı Üretici Garantisi" : "24-Month Comprehensive Marine Manufacturer Warranty")}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* SECTION 5: INTERACTIVE RAW OKF SPECIFICATION CODE VIEWER */}
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between border-b border-line pb-1.5">
                      <button
                        type="button"
                        onClick={() => setShowRawOkf(!showRawOkf)}
                        className="flex items-center gap-2 text-xs font-bold text-royal hover:underline cursor-pointer"
                      >
                        <FileCode className="w-4 h-4 text-royal" />
                        <span className="uppercase tracking-wider">
                          {showRawOkf
                            ? (isOkfTurkish ? "Kanonik .okf.md Şemasını Gizle" : "Hide Canonical .okf.md Schema")
                            : (isOkfTurkish ? "Kanonik .okf.md Şemasını İncele" : "Inspect Canonical .okf.md Schema")}
                        </span>
                        {showRawOkf ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>

                      {showRawOkf && (
                        <button
                          type="button"
                          onClick={handleCopyOkfMarkdown}
                          className="text-[11px] font-mono font-bold text-stone hover:text-graphite flex items-center gap-1 cursor-pointer"
                        >
                          {copiedOkf ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedOkf ? "Copied" : "Copy Schema"}</span>
                        </button>
                      )}
                    </div>

                    {showRawOkf && (
                      <div className="relative rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs font-mono text-slate-300 overflow-x-auto max-h-80 animate-in fade-in duration-150">
                        <pre className="text-[11px] leading-relaxed whitespace-pre-wrap">
                          {activeOfferingOKFDoc.fullOkfMarkdown}
                        </pre>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: COMPANY PROFILE (FIX 4: ENHANCED VISUAL HIERARCHY) */}
              {activeTab === "company" && (
                <div
                  role="tabpanel"
                  id="tabpanel-company"
                  aria-labelledby="btn-tab-company"
                  className="space-y-4 animate-in fade-in duration-150"
                >
                  <div className="p-3.5 sm:p-5 rounded-card-md border border-line bg-canvas space-y-4 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                      <div className="min-w-0">
                        <span className="text-[9.5px] font-bold text-royal uppercase tracking-widest block">
                          ISSUING COMPANY
                        </span>
                        <h3 className="text-sm sm:text-base font-extrabold text-graphite uppercase mt-0.5 tracking-tight break-words">{displayName}</h3>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-card-xs bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200 shadow-2xs shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        AUDIT VERIFIED
                      </span>
                    </div>

                    <div className="flex items-center gap-3 sm:gap-3.5">
                      <div className="relative flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full border border-royal p-[2px] bg-white shadow-2xs">
                        <div className="flex h-full w-full items-center justify-center rounded-full border border-line bg-canvas overflow-hidden font-sans text-sm font-bold text-graphite">
                          {logoSrc && !logoError ? (
                            <img
                              src={logoSrc}
                              alt={displayName}
                              className="h-full w-full object-contain p-0.5 rounded-full"
                              onError={() => setLogoError(true)}
                            />
                          ) : (
                            <span>{company.initials || displayName.slice(0, 2).toUpperCase()}</span>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0">
                        {companyLocationLabel && (
                          <p className="text-xs font-bold text-graphite">{companyLocationLabel}</p>
                        )}
                        <p className="text-[11px] text-royal font-mono font-bold mt-0.5 break-words">
                          {studioSectorCityLabels.join(" • ")}
                        </p>
                      </div>
                    </div>

                    <p className="text-[12.5px] text-stone leading-relaxed">
                      {studioRecord?.description || company.description || `${displayName} is an accredited marine engineering corporation maintaining certified facilities across global maritime corridors.`}
                    </p>

                    <div className="pt-3 border-t border-line/70 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {studioSectorCityLabels.map((cityLabel) => (
                          <span
                            key={cityLabel}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-card-xs bg-white text-royal text-[10.5px] font-bold border border-line shadow-2xs"
                          >
                            <Globe2 className="w-3.5 h-3.5 text-royal" />
                            {cityLabel}
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        id="btn-open-company-profile"
                        onClick={() => {
                          const compPath = `/companies/${company.slug || company.id}`;
                          window.history.pushState({}, "", compPath);
                          window.dispatchEvent(new PopStateEvent("popstate"));
                          onClose();
                        }}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-card-xs bg-slate-950 hover:bg-slate-800 text-white text-[11px] font-bold uppercase tracking-wider transition shadow-2xs cursor-pointer focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                        aria-label={`Open complete profile for ${displayName}`}
                      >
                        <span>OPEN COMPANY PROFILE</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>

          {/* RIGHT PANE (50%): AI SPECIALIST ADVISOR WORKSPACE */}
          <div
            id="advisor-pane"
            className={`${
              isMobileAdvisorOpen
                ? "absolute inset-0 z-40 flex flex-col bg-white overflow-hidden lg:static lg:inset-auto lg:z-auto"
                : "hidden lg:flex"
            } shrink-0 lg:shrink lg:flex-1 lg:w-1/2 flex-col bg-white lg:overflow-hidden`}
          >
            {/* Generic Short Header (Problem 1 Fix: No full title repetition) */}
            <div className="px-3.5 py-3 sm:px-6 sm:py-3.5 border-b border-line flex items-center justify-between gap-3 sm:gap-4 shrink-0 bg-white">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 rounded-card-xs bg-royal/10 border border-royal/20 flex items-center justify-center text-royal shrink-0 shadow-2xs">
                  <Handshake className="w-4 h-4" />
                </div>

                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-extrabold text-graphite tracking-tight uppercase truncate">
                    {isService ? "Ask about this service" : "Ask about this product"}
                  </h3>
                  <p className="text-[10.5px] sm:text-[11px] font-medium text-stone truncate">
                    Direct Commercial & Technical Advisory
                  </p>
                </div>
              </div>

              {/* Action Icons */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  id="btn-advisor-reset"
                  onClick={() => setChatMessages([])}
                  className="w-8 h-8 rounded-card-xs border border-line bg-canvas text-stone hover:text-royal hover:bg-soft transition flex items-center justify-center cursor-pointer shadow-2xs focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                  title="Reset Conversation"
                  aria-label="Reset AI conversation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  id="btn-advisor-share"
                  onClick={() => setIsShareModalOpen(true)}
                  className="w-8 h-8 rounded-card-xs border border-line bg-canvas text-stone hover:text-royal hover:bg-soft transition flex items-center justify-center cursor-pointer shadow-2xs focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                  title="Share Offering"
                  aria-label="Share offering details"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  id="btn-advisor-mobile-close"
                  onClick={() => setIsMobileAdvisorOpen(false)}
                  className="lg:hidden w-8 h-8 rounded-card-xs border border-line bg-canvas text-stone hover:text-graphite hover:bg-soft transition flex items-center justify-center cursor-pointer shadow-2xs focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                  title="Close AI Chat"
                  aria-label="Close AI Advisor Chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Conversation Area */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 bg-canvas/30">

              {/* Initial Clean Workspace with SINGLE UNIFIED Quick-Prompt Chips (Problem 3 Fix) */}
              {chatMessages.length === 0 && (
                <div className="h-full flex flex-col justify-center items-center text-center p-2 sm:p-4 space-y-4 animate-in fade-in duration-200">
                  <div className="w-10 h-10 rounded-full bg-royal/10 text-royal flex items-center justify-center border border-royal/20 shadow-2xs">
                    <Handshake className="w-5 h-5" />
                  </div>

                  <div className="max-w-md space-y-1">
                    <h4 className="text-sm sm:text-base font-extrabold text-graphite uppercase tracking-tight">
                      HOW CAN I HELP?
                    </h4>
                    <p className="text-xs text-stone leading-relaxed">
                      Ask the {isService ? "service" : "product"} specialist about technical specifications, certified applications, class compliance, or commercial terms.
                    </p>
                  </div>

                  {/* Single Unified Quick Prompt Chips Row */}
                  <div className="w-full max-w-lg space-y-2 text-left">
                    <span className="text-[9.5px] font-bold uppercase tracking-widest text-mute block text-center">
                      QUICK ADVISORY TOPICS
                    </span>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {quickPromptChips.map((chip, cIdx) => (
                        <button
                          key={cIdx}
                          type="button"
                          onClick={() => handleSendMessage(chip.query)}
                          className="px-3 py-1.5 rounded-card-xs border border-line bg-white hover:border-royal hover:text-royal text-left text-[11px] font-bold text-graphite transition shadow-2xs cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                          aria-label={`Ask topic: ${chip.label}`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-[10.5px] text-mute font-medium">
                    Click any prompt or type a custom question below.
                  </p>
                </div>
              )}

              {/* Chat Message Stream */}
              {chatMessages.map((msg) => (
                <div key={msg.id} className="space-y-1 animate-in fade-in duration-150">

                  {/* User Message */}
                  {msg.sender === "user" ? (
                    <div className="flex flex-col items-end">
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] font-bold text-stone uppercase tracking-wider">
                        <span>YOU</span>
                        <span className="text-slate-300">•</span>
                        <span>{msg.timestamp}</span>
                      </div>
                      <div className="max-w-[90%] sm:max-w-[85%] rounded-card-md rounded-tr-xs bg-slate-950 text-white p-3.5 text-[12.5px] leading-relaxed font-medium shadow-xs">
                        {msg.text}
                      </div>
                    </div>
                  ) : (
                    /* Advisor Message */
                    <div className="flex flex-col items-start w-full">
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[10.5px] font-bold text-royal uppercase tracking-[0.14em]">
                        <span className="h-1.5 w-1.5 rounded-full bg-royal" />
                        <span>ADVISOR DIRECTIVE</span>
                        <span className="text-slate-300">•</span>
                        <span className="text-[10px] text-mute font-medium">{msg.timestamp}</span>
                      </div>

                      <div className="w-full rounded-card-md bg-white border border-line p-4 space-y-3 shadow-xs text-[12.5px] text-slate-800 leading-relaxed">

                        {/* Sealed Offer Box if applicable */}
                        {msg.isOfferSealed && msg.offerDetails ? (
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-graphite font-bold text-[13px] uppercase">
                              <FileBadge className="w-4 h-4 text-royal" />
                              <span>Commercial Package Configured</span>
                            </div>

                            <p className="leading-relaxed text-stone text-xs">
                              Official commercial parameters compiled under reference <strong className="font-mono text-royal">{msg.offerDetails.referenceCode}</strong>.
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-card-xs border border-line bg-canvas text-[11px]">
                              <div>
                                <span className="text-mute font-bold uppercase text-[9px] block">Incoterms:</span>
                                <span className="font-semibold text-graphite break-words sm:truncate block">{msg.offerDetails.incotermsRules}</span>
                              </div>
                              <div>
                                <span className="text-mute font-bold uppercase text-[9px] block">Milestones:</span>
                                <span className="font-semibold text-graphite break-words sm:truncate block">{msg.offerDetails.milestonePricing}</span>
                              </div>
                            </div>

                            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                              <p className="text-[10.5px] text-stone">
                                Digitally verified by {displayName}.
                              </p>
                              <button
                                type="button"
                                onClick={() => handleDownloadDoc(`B2B Offer - ${activeOffering.name}`, msg.offerDetails!.referenceCode)}
                                className="inline-flex items-center gap-1.5 rounded-card-xs bg-slate-950 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer uppercase tracking-wider shrink-0 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                                aria-label={`Export sealed offer ${msg.offerDetails.referenceCode} as PDF`}
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Export PDF</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {/* Exact Answer Rendered with clean Markdown / Bullet Points */}
                            {renderAdvisorMessageText(msg.text)}

                            {/* Expandable Deeper Context / Notes */}
                            {msg.detailedNotes && (
                              <div className="pt-1">
                                <button
                                  type="button"
                                  onClick={() => setExpandedNotes((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-royal hover:underline cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden rounded"
                                  aria-expanded={expandedNotes[msg.id]}
                                >
                                  <span>{expandedNotes[msg.id] ? "Hide Technical Context" : "View Details"}</span>
                                  {expandedNotes[msg.id] ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>
                                {expandedNotes[msg.id] && (
                                  <div className="mt-1.5 p-2.5 rounded-card-xs bg-canvas border border-line text-xs text-stone leading-relaxed animate-in fade-in duration-150">
                                    {msg.detailedNotes}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Intelligent Action Buttons */}
                            {msg.actionSuggestion && (
                              <div className="pt-1 flex flex-wrap gap-2">
                                {msg.actionSuggestion.type === "RFQ" && (
                                  <button
                                    type="button"
                                    onClick={() => openInquiryModalWithUrl("OFFICIAL_OFFER")}
                                    className="inline-flex items-center gap-1.5 rounded-card-xs bg-royal hover:bg-royal-dark text-white px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                                    aria-label="Request official offer"
                                  >
                                    <Bookmark className="w-3.5 h-3.5" />
                                    <span>Request official offer</span>
                                  </button>
                                )}

                                {msg.actionSuggestion.type === "AVAILABILITY" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleSendMessage(`Please provide detailed production slots, delivery lead times, and availability for ${activeOffering.name}.`);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-card-xs bg-royal hover:bg-royal-dark text-white px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                                    aria-label="Request production slots and availability schedule"
                                  >
                                    <Bookmark className="w-3.5 h-3.5" />
                                    <span>Request Availability Slot</span>
                                  </button>
                                )}

                                {msg.actionSuggestion.type === "SPECS" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveTab("overview");
                                      setShowFullSpecs(true);
                                      setIsMobileAdvisorOpen(false);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-card-xs border border-line bg-canvas hover:bg-white text-graphite hover:text-royal px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                                    aria-label="View full technical specifications"
                                  >
                                    <SlidersHorizontal className="w-3.5 h-3.5 text-royal" />
                                    <span>View Full Specifications</span>
                                  </button>
                                )}

                                {msg.actionSuggestion.type === "DOWNLOAD_PDF" && (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadDoc(`Datasheet - ${activeOffering.name}`, offeringCode)}
                                    className="inline-flex items-center gap-1.5 rounded-card-xs bg-slate-950 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer uppercase tracking-wider focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                                    aria-label="Download product datasheet PDF"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Download Datasheet</span>
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Grounding Attribution */}
                            {msg.sources && (
                              <div className="pt-2 border-t border-line/60 flex flex-wrap items-center gap-1.5">
                                <span className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-mute">
                                  Source:
                                </span>
                                {msg.sources.map((s, idx) => (
                                  <span key={idx} className="inline-flex items-center gap-1 rounded-card-xs bg-canvas border border-line px-2 py-0.5 text-[9.5px] font-semibold text-stone">
                                    <ShieldCheck className="w-3 h-3 text-royal" />
                                    {s}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                      </div>
                    </div>
                  )}

                </div>
              ))}

              {isGenerating && (
                <div className="space-y-1 animate-in fade-in duration-100">
                  <div className="flex items-center gap-2 px-1 text-[10.5px] font-bold text-royal uppercase tracking-[0.14em]">
                    <span className="h-1.5 w-1.5 rounded-full bg-royal animate-ping" />
                    <span>SYNTHESIZING GROUNDED ANSWER...</span>
                  </div>
                  <div className="rounded-card-md bg-white border border-line p-3.5 text-xs text-stone flex items-center gap-3 shadow-xs">
                    <div className="flex gap-1">
                      <span className="w-2 h-2 rounded-full bg-royal animate-bounce" />
                      <span className="w-2 h-2 rounded-full bg-royal animate-bounce [animation-delay:0.2s]" />
                      <span className="w-2 h-2 rounded-full bg-royal animate-bounce [animation-delay:0.4s]" />
                    </div>
                    <span className="font-medium">Accessing verified technical data & terms...</span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Bottom Chat Input Bar */}
            <div className="p-2.5 sm:p-3.5 bg-white border-t border-line shrink-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-1.5 sm:gap-2 rounded-card-sm border border-line bg-canvas p-1 shadow-2xs focus-within:border-royal focus-within:bg-white transition"
              >
                <input
                  ref={inputRef}
                  type="text"
                  id="input-product-ai-query"
                  aria-label="Ask about specifications, applications, class compliance, or commercial terms"
                  value={advisorInput}
                  onChange={(e) => setAdvisorInput(e.target.value)}
                  placeholder={`Ask about specs, applications, class compliance, or terms...`}
                  className="flex-1 min-w-0 bg-transparent px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm text-graphite placeholder:text-mute focus:outline-none font-medium"
                  disabled={isGenerating}
                />

                <button
                  type="submit"
                  id="btn-product-ai-send"
                  disabled={!advisorInput.trim() || isGenerating}
                  className="px-3 sm:px-3.5 py-1.5 rounded-card-xs bg-royal hover:bg-royal-dark text-white disabled:opacity-40 disabled:hover:bg-royal transition shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer text-xs font-bold uppercase tracking-wider shrink-0 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                  title="Send Query"
                  aria-label="Send AI advisor query"
                >
                  <span>Transmit</span>
                  <Send className="w-3 h-3" />
                </button>
              </form>
            </div>

          </div>

          {/* MOBILE/TABLET CATALOG ITEMS CAROUSEL (Inside scroll on < lg: so it never steals fixed screen height) */}
          <div className="lg:hidden px-3.5 pt-3 pb-16 sm:px-6 bg-canvas border-t border-line flex flex-col gap-2 shrink-0 font-sans">
            <div className="flex items-center justify-between gap-2 leading-tight">
              <div className="text-[10px] font-bold text-graphite uppercase tracking-[0.12em] truncate">
                MORE FROM {displayName}
              </div>
              <div className="text-[9px] font-bold text-royal uppercase tracking-wider shrink-0">
                {sectorCityLabel}
              </div>
            </div>

            <div
              role="region"
              aria-label="Other offerings from company"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
            >
              {allOfferings.map((item) => {
                const isCurrent = item.id === activeOffering.id || item.name === activeOffering.name;
                const rawImage =
                  (item as any).coverImage ||
                  (item as any).primaryImage ||
                  (item as any).imageUrl ||
                  item.mediaReferences?.find((m: any) => m.isCover)?.url ||
                  item.mediaReferences?.[0]?.url ||
                  (item as any).media?.[0]?.url ||
                  (item as any).gallery?.[0]?.url ||
                  "";
                const isPdf = Boolean(rawImage && rawImage.toLowerCase().includes(".pdf"));

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveOfferingRaw(item);
                      if (onSelectOffering) onSelectOffering(item);
                      document.getElementById("btn-tab-overview")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`flex items-center gap-2 p-1.5 pr-3 rounded-card-sm border transition-all shrink-0 cursor-pointer text-left focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden ${isCurrent
                      ? "bg-white border-royal ring-1 ring-royal/30 shadow-xs"
                      : "bg-white/80 border-line hover:border-slate-300 hover:bg-white"
                      }`}
                    aria-label={`View offering: ${item.name}`}
                  >
                    <div className="w-9 h-7 rounded-card-xs overflow-hidden bg-slate-100 border border-line flex items-center justify-center shrink-0">
                      {isPdf ? (
                        <div className="w-full h-full bg-slate-900 text-rose-400 flex items-center justify-center">
                          <FileText className="w-3.5 h-3.5" />
                        </div>
                      ) : rawImage ? (
                        <img
                          src={rawImage}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-slate-100 text-stone flex items-center justify-center">
                          {item.type === "service" ? (
                            <Wrench className="w-3.5 h-3.5" />
                          ) : (
                            <Package className="w-3.5 h-3.5" />
                          )}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 max-w-[130px] sm:max-w-[160px]">
                      <div className="text-[10.5px] font-bold text-graphite truncate uppercase">
                        {item.name}
                      </div>
                      <div className="text-[8.5px] font-semibold text-stone uppercase truncate">
                        {item.type === "service" ? "SERVICE" : "PRODUCT"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

        </div>
        )}

        {/* MOBILE FLOATING BOTTOM-LEFT AI ADVISOR CHAT ICON (ONLY ON MOBILE < lg:) */}
        {!isBlueprintExpanded && !isMobileAdvisorOpen && (
          <button
            type="button"
            id="btn-mobile-floating-ai-advisor"
            onClick={() => setIsMobileAdvisorOpen(true)}
            className="lg:hidden absolute bottom-3.5 left-3.5 z-30 w-12 h-12 rounded-full bg-royal hover:bg-royal-dark text-white shadow-xl border-2 border-white flex items-center justify-center transition-all active:scale-95 cursor-pointer focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
            title={isService ? "Ask AI about this service" : "Ask AI about this product"}
            aria-label="Open AI Advisor Chat"
          >
            <MessageSquare className="w-5 h-5 text-white" />
            <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white" />
            {chatMessages.length > 0 && (
              <span className="absolute -bottom-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-slate-950 text-white text-[9px] font-extrabold flex items-center justify-center border border-white">
                {chatMessages.length}
              </span>
            )}
          </button>
        )}

        {/* DESKTOP BOTTOM ROW: CATALOG ITEMS CAROUSEL (PROBLEM 5 FIX: SINGLE BROWSE STRIP) */}
        <div className="hidden lg:flex px-6 py-2.5 bg-canvas border-t border-line flex-col sm:flex-row sm:items-center gap-3 shrink-0 font-sans">
          <div className="shrink-0 leading-tight">
            <div className="text-[10px] font-bold text-graphite uppercase tracking-[0.12em]">
              MORE FROM {displayName}
            </div>
            <div className="text-[9px] font-bold text-royal uppercase tracking-wider">
              {sectorCityLabel}
            </div>
          </div>

          <div
            role="region"
            aria-label="Other offerings from company"
            className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
          >
            {allOfferings.map((item) => {
              const isCurrent = item.id === activeOffering.id || item.name === activeOffering.name;
              const rawImage =
                (item as any).coverImage ||
                (item as any).primaryImage ||
                (item as any).imageUrl ||
                item.mediaReferences?.find((m: any) => m.isCover)?.url ||
                item.mediaReferences?.[0]?.url ||
                (item as any).media?.[0]?.url ||
                (item as any).gallery?.[0]?.url ||
                "";
              const isPdf = Boolean(rawImage && rawImage.toLowerCase().includes(".pdf"));

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveOfferingRaw(item);
                    if (onSelectOffering) onSelectOffering(item);
                  }}
                  className={`flex items-center gap-2 p-1.5 pr-3 rounded-card-sm border transition-all shrink-0 cursor-pointer text-left focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden ${isCurrent
                    ? "bg-white border-royal ring-1 ring-royal/30 shadow-xs"
                    : "bg-white/80 border-line hover:border-slate-300 hover:bg-white"
                    }`}
                  aria-label={`View offering: ${item.name}`}
                >
                  <div className="w-9 h-7 rounded-card-xs overflow-hidden bg-slate-100 border border-line flex items-center justify-center shrink-0">
                    {isPdf ? (
                      <div className="w-full h-full bg-slate-900 text-rose-400 flex items-center justify-center">
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                    ) : rawImage ? (
                      <img
                        src={rawImage}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-slate-100 text-stone flex items-center justify-center">
                        {item.type === "service" ? (
                          <Wrench className="w-3.5 h-3.5" />
                        ) : (
                          <Package className="w-3.5 h-3.5" />
                        )}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 max-w-[130px] sm:max-w-[160px]">
                    <div className="text-[10.5px] font-bold text-graphite truncate uppercase">
                      {item.name}
                    </div>
                    <div className="text-[8.5px] font-semibold text-stone uppercase truncate">
                      {item.type === "service" ? "SERVICE" : "PRODUCT"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

      </div>

      {/* LIGHTBOX OVERLAY (INSTITUTIONAL LIGHT THEME + ACCESSIBILITY FOCUS TRAP) */}
      {isLightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged media view"
          className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 md:p-6 animate-in fade-in duration-200 font-sans"
          onClick={() => setIsLightboxOpen(false)}
        >
          <div
            ref={lightboxContainerRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl h-[92dvh] sm:h-[88vh] max-h-[820px] bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col justify-between p-3 sm:p-5 overflow-hidden animate-in zoom-in-95 duration-200 focus:outline-hidden"
          >
            {/* Lightbox Top Bar */}
            <div className="flex items-center justify-between gap-2 sm:gap-4 border-b border-slate-200/90 pb-2.5 sm:pb-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate uppercase">
                  {mediaGallery[lightboxIndex]?.title}
                </h3>
                <p className="text-[10.5px] sm:text-[11px] text-slate-500 truncate font-medium">
                  {activeOffering.name} — <span className="font-semibold text-slate-800">{displayName}</span>
                </p>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0 font-mono text-xs">
                <span className="text-slate-700 font-bold bg-slate-100 border border-slate-200 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs">
                  {lightboxIndex + 1} / {mediaGallery.length}
                </span>
                <button
                  type="button"
                  onClick={() => setIsLightboxOpen(false)}
                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center transition cursor-pointer shadow-2xs focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                  title="Close Lightbox (Esc)"
                  aria-label="Close enlarged media lightbox"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Lightbox Center Content */}
            <div className="flex-1 relative flex items-center justify-between my-2 sm:my-3 overflow-hidden min-h-0">
              <button
                type="button"
                onClick={() => setLightboxIndex((prev) => (prev - 1 + mediaGallery.length) % mediaGallery.length)}
                className="max-sm:absolute max-sm:left-2 max-sm:bg-white/90 max-sm:backdrop-blur-xs w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-slate-100 text-slate-700 hover:text-royal border border-slate-200 flex items-center justify-center transition shrink-0 z-10 cursor-pointer shadow-sm sm:ml-1 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                title="Previous Media (Left Arrow)"
                aria-label="View previous media item"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex-1 flex flex-col items-center justify-center p-1.5 sm:p-2 max-h-[68dvh] sm:max-h-[62vh] min-h-0 bg-slate-50/50 rounded-xl border border-slate-200/80 sm:mx-2 overflow-auto">
                {mediaGallery[lightboxIndex]?.url?.toLowerCase().includes(".pdf") ? (
                  <div className="w-full h-full flex flex-col items-center justify-center space-y-3 p-2 sm:p-4">
                    <iframe
                      src={getEmbeddableDocumentUrl(mediaGallery[lightboxIndex]?.url)}
                      title={mediaGallery[lightboxIndex]?.title || "PDF Document"}
                      className="w-full h-[55vh] rounded-xl border border-slate-300 bg-white shadow-sm"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full px-2 text-xs text-stone">
                      <span>Official PDF Blueprint Document</span>
                      <a
                        href={mediaGallery[lightboxIndex]?.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-1.5 rounded-lg bg-royal text-white font-bold flex items-center gap-1.5 hover:bg-royal/90 transition shadow-2xs text-xs"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open in New Tab</span>
                      </a>
                    </div>
                  </div>
                ) : !failedImages[mediaGallery[lightboxIndex]?.url] ? (
                  <div className="relative max-h-full max-w-full flex items-center justify-center">
                    <img
                      src={formatMediaImageUrl(mediaGallery[lightboxIndex]?.url)}
                      alt={mediaGallery[lightboxIndex]?.title}
                      onError={() => handleImageError(mediaGallery[lightboxIndex]?.url)}
                      className="max-h-[62dvh] sm:max-h-[58vh] max-w-full sm:max-w-[75vw] object-contain rounded-card-sm shadow-xs"
                    />
                    {mediaGallery[lightboxIndex]?.type === "video" && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/20 rounded-card-sm">
                        <div className="w-14 h-14 rounded-full bg-white text-royal flex items-center justify-center shadow-xl hover:scale-110 transition">
                          <Play className="w-7 h-7 fill-current ml-1" />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-full max-w-md h-64 rounded-card-md bg-canvas border border-line flex flex-col items-center justify-center p-6 text-center">
                    <ImageIcon className="w-10 h-10 text-stone mb-2" />
                    <p className="text-xs font-bold text-graphite">No media uploaded yet</p>
                    <p className="text-[11px] text-stone mt-1">Image preview record is currently unavailable</p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setLightboxIndex((prev) => (prev + 1) % mediaGallery.length)}
                className="max-sm:absolute max-sm:right-2 max-sm:bg-white/90 max-sm:backdrop-blur-xs w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-soft text-graphite hover:text-royal border border-line flex items-center justify-center transition shrink-0 z-10 cursor-pointer shadow-xs sm:mr-1 focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden"
                title="Next Media (Right Arrow)"
                aria-label="View next media item"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Lightbox Bottom Strip */}
            <div className="flex items-center justify-between border-t border-line pt-3 gap-4 shrink-0">
              <div className="text-[11px] text-stone hidden sm:block font-sans">
                Use <kbd className="px-1.5 py-0.5 bg-canvas rounded border border-line font-mono text-[10px] text-graphite">←</kbd> <kbd className="px-1.5 py-0.5 bg-canvas rounded border border-line font-mono text-[10px] text-graphite">→</kbd> arrow keys to navigate, <kbd className="px-1.5 py-0.5 bg-canvas rounded border border-line font-mono text-[10px] text-graphite">Esc</kbd> to exit.
              </div>

              <div
                role="region"
                aria-label="Lightbox thumbnails"
                className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 w-full max-w-full flex-nowrap"
              >
                {mediaGallery.map((m, idx) => {
                  const isPdf = m.url?.toLowerCase().includes(".pdf") || m.type === "technical_drawing";
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className={`w-14 h-10 rounded-card-xs overflow-hidden border transition cursor-pointer shrink-0 relative focus-visible:ring-2 focus-visible:ring-royal focus-visible:outline-hidden ${lightboxIndex === idx ? "border-royal ring-2 ring-royal/30 shadow-xs" : "border-line opacity-60 hover:opacity-100"
                        }`}
                      aria-label={`Jump to media ${idx + 1}: ${m.title}`}
                    >
                      {isPdf ? (
                        <div className="w-full h-full bg-slate-900 flex items-center justify-center text-rose-400">
                          <FileText className="w-4 h-4" />
                        </div>
                      ) : (
                        <img src={m.url} alt={m.title} className="w-full h-full object-cover" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      <ShareProtocolModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        title={`Share ${activeOffering.name}`}
        url={directOfferingUrl || canonicalUrl || ""}
        description="Anyone with this link can view this offering."
      />

      {/* Commercial Inquiry & Official Offer Modal */}
      <CommercialInquiryModal
        isOpen={isInquiryModalOpen}
        onClose={closeInquiryModalWithUrl}
        offering={activeOffering}
        parentCompany={company}
        initialMode={inquiryModalMode}
        onOpenAIAdvisor={(prefillPrompt) => {
          closeInquiryModalWithUrl();
          setIsMobileAdvisorOpen(true);
          if (prefillPrompt) {
            handleSendMessage(prefillPrompt);
          }
        }}
      />

      {/* Sealed OKF Document & Knowledge Catalog Seal Inspector Modal (Owner only) */}
      {isOKFModalOpen && isAuthorizedOwner && (
        <OKFDocumentViewerModal
          isOpen={isOKFModalOpen && isAuthorizedOwner}
          onClose={() => setIsOKFModalOpen(false)}
          okfDoc={activeOfferingOKFDoc}
        />
      )}

      {/* 
        Stage 14.5 — Universal AI & Google SEO Semantic Grounding Microdata Section
        Accessible to Googlebot, GPTBot, ClaudeBot, Gemini, Perplexity, and Web Crawlers.
        Injects full microdata & technical specifications directly into the DOM tree.
      */}
      <section
        id="okf-structured-dataset"
        className="sr-only"
        aria-label="Authoritative Technical Datasheet for AI and Search Engine Indexing"
        itemScope
        itemType={activeOffering.type === "service" ? "https://schema.org/Service" : "https://schema.org/Product"}
      >
        <meta itemProp="name" content={activeOfferingOKFDoc.title} />
        <meta itemProp="description" content={activeOfferingOKFDoc.summaryText} />
        <meta itemProp="sku" content={activeOfferingOKFDoc.knowledgeCatalogSeal.sealId} />
        <meta itemProp="url" content={directOfferingUrl} />
        <span itemProp="brand" itemScope itemType="https://schema.org/Organization">
          <meta itemProp="name" content={displayName} />
        </span>

        <h2>{activeOfferingOKFDoc.title} — {isOkfTurkish ? "Doğrulanmış Teknik Şartname & Veri Seti" : "Verified Engineering Datasheet"}</h2>
        <p>{activeOfferingOKFDoc.summaryText}</p>

        <div>
          <h3>{isOkfTurkish ? "Google Knowledge Catalog Mührü & Dijital Noter Onayı" : "Google Knowledge Catalog Seal & Digital Notarization"}</h3>
          <p>{isOkfTurkish ? "Mühür ID" : "Seal ID"}: {activeOfferingOKFDoc.knowledgeCatalogSeal.sealId}</p>
          <p>{isOkfTurkish ? "Kriptografik Özet SHA-256" : "Cryptographic Digest SHA-256"}: {activeOfferingOKFDoc.knowledgeCatalogSeal.hashSha256}</p>
          <p>{isOkfTurkish ? "Durum" : "Status"}: {activeOfferingOKFDoc.knowledgeCatalogSeal.status}</p>
          <p>{isOkfTurkish ? "Yetkili Otorite" : "Authority"}: {activeOfferingOKFDoc.knowledgeCatalogSeal.authority}</p>
          <p>{isOkfTurkish ? "Kaynak Menşei" : "Source Origin"}: {activeOfferingOKFDoc.lineage.sourceOrigin} ({activeOfferingOKFDoc.lineage.originalFileName || (isOkfTurkish ? "Doğrudan Giriş" : "Direct Input")})</p>
        </div>

        {activeOfferingOKFDoc.specifications.length > 0 && (
          <div>
            <h3>{isOkfTurkish ? "Doğrulanmış Teknik Parametreler" : "Verified Technical Specifications"}</h3>
            <table>
              <thead>
                <tr>
                  <th>{isOkfTurkish ? "Parametre" : "Parameter"}</th>
                  <th>{isOkfTurkish ? "Değer" : "Value"}</th>
                  <th>{isOkfTurkish ? "Birim" : "Unit"}</th>
                  <th>{isOkfTurkish ? "Doğrulama" : "Confidence"}</th>
                </tr>
              </thead>
              <tbody>
                {activeOfferingOKFDoc.specifications.map((spec, idx) => (
                  <tr key={idx} itemProp="additionalProperty" itemScope itemType="https://schema.org/PropertyValue">
                    <td itemProp="name">{spec.label || spec.key}</td>
                    <td itemProp="value">{spec.value}</td>
                    <td>{spec.unit || ""}</td>
                    <td itemProp="valueReference">{(spec.confidence * 100).toFixed(0)}% {isOkfTurkish ? "AI Doğrulandı" : "AI Verified"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeOfferingOKFDoc.certifications.length > 0 && (
          <div>
            <h3>{isOkfTurkish ? "Klas Standartları & Sertifikalar" : "Certifications & Class Standards"}</h3>
            <ul>
              {activeOfferingOKFDoc.certifications.map((cert, idx) => (
                <li key={idx} itemProp="hasCertification" itemScope itemType="https://schema.org/Certification">
                  <span itemProp="name">{cert}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {activeOfferingOKFDoc.commercialParameters && (
          <div itemProp="offers" itemScope itemType="https://schema.org/Offer">
            <h3>{isOkfTurkish ? "Ticari Koşullar & Şartname" : "Commercial Terms"}</h3>
            <p>
              {isOkfTurkish ? "Fiyat" : "Price"}: <span itemProp="price">{activeOfferingOKFDoc.commercialParameters.price || (isOkfTurkish ? "Resmi Teklif İsteyiniz" : "Contact for Quote")}</span>{" "}
              <span itemProp="priceCurrency">{activeOfferingOKFDoc.commercialParameters.currency || "USD"}</span>
            </p>
            <p>{isOkfTurkish ? "Fiyatlandırma Modeli" : "Pricing Model"}: {activeOfferingOKFDoc.commercialParameters.pricingModel || (isOkfTurkish ? "Standart" : "Standard")}</p>
            {activeOfferingOKFDoc.commercialParameters.leadTimeDays && (
              <p>{isOkfTurkish ? "Teslimat Süresi" : "Lead Time"}: {activeOfferingOKFDoc.commercialParameters.leadTimeDays} {isOkfTurkish ? "gün" : "days"}</p>
            )}
          </div>
        )}

        {activeOfferingOKFDoc.operationalBoundaries && activeOfferingOKFDoc.operationalBoundaries.length > 0 && (
          <div>
            <h3>{isOkfTurkish ? "Operasyonel Kapsam & Uygulamalar" : "Operational Scope & Applications"}</h3>
            <ul>
              {activeOfferingOKFDoc.operationalBoundaries.map((b, idx) => (
                <li key={idx}>{b}</li>
              ))}
            </ul>
          </div>
        )}

        <article>
          <h3>Open Knowledge Format Raw Specification</h3>
          <pre>{activeOfferingOKFDoc.fullOkfMarkdown}</pre>
        </article>
      </section>
    </div>
  );
}

/**
 * Intelligent Grounded Response Generator for Product/Service AI Advisor
 */
async function generateAdvisorAnswer(
  query: string,
  offering: CompanyOffering,
  companyName: string,
  sectorCity?: string
): Promise<{
  text: string;
  detailedNotes?: string;
  sources: string[];
  action?: { label: string; type: "DOWNLOAD_PDF" | "RFQ" | "SPECS" | "AVAILABILITY" };
}> {
  const result = await answerOfferingAdvisorQueryAsync(offering, query, companyName, sectorCity);

  let action: { label: string; type: "DOWNLOAD_PDF" | "RFQ" | "SPECS" | "AVAILABILITY" } | undefined;
  if (result.suggestedAction === "REQUEST_OFFER" || result.suggestedAction === "COMMERCIAL_RFQ") {
    action = { label: "Request official offer", type: "RFQ" };
  } else if (result.suggestedAction === "VIEW_SPECS") {
    action = { label: "View Full Specs", type: "SPECS" };
  } else if (result.suggestedAction === "REQUEST_AVAILABILITY") {
    action = { label: "Request Availability / Slot", type: "AVAILABILITY" };
  }

  return {
    text: stripOKFTerminology(result.answer),
    detailedNotes: result.detailedNotes ? stripOKFTerminology(result.detailedNotes) : undefined,
    sources: (result.sourcesUsed || []).map(stripOKFTerminology),
    action,
  };
}

/**
 * Text renderer helper to parse markdown bold, italic, code, and bullet lists cleanly without raw asterisks
 */
function renderAdvisorMessageText(text: string) {
  if (!text) return null;

  const lines = text.split("\n");
  return (
    <div className="space-y-2 text-[12.5px] leading-relaxed text-slate-800">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        // Detect if line is a bullet item (e.g., "* ", "- ", "• ", "  * ", "* *", etc.)
        const isSubBullet = rawLine.startsWith("    ") || rawLine.startsWith("\t") || rawLine.startsWith("  *") || rawLine.startsWith("  -");
        const isBullet = isSubBullet || trimmed.startsWith("* ") || trimmed.startsWith("- ") || trimmed.startsWith("• ") || trimmed.startsWith("* *");

        // Clean out leading bullet symbols from text content
        let contentLine = trimmed;
        if (isBullet) {
          contentLine = contentLine.replace(/^(\*\s*|\-\s*|•\s*)+/, "").trim();
        }

        // Parse inline markdown: **bold**, `code`, *italic*
        const parts = contentLine.split(/(\*\*.*?\*\*|\*.*?\*|`.*?`)/g);

        const parsedContent = parts.map((part, pIdx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            const inner = part.slice(2, -2).trim();
            const cleanedInner = inner.replace(/^\*+|\*+$/g, "");
            return (
              <strong key={pIdx} className="font-bold text-graphite">
                {cleanedInner}
              </strong>
            );
          }
          if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
            return (
              <span key={pIdx} className="font-medium text-graphite">
                {part.slice(1, -1)}
              </span>
            );
          }
          if (part.startsWith("`") && part.endsWith("`")) {
            return (
              <code key={pIdx} className="font-mono text-royal bg-canvas border border-line px-1 py-0.5 rounded text-[11px]">
                {part.slice(1, -1)}
              </code>
            );
          }
          // Clean stray asterisks from text parts
          const cleanedText = part.replace(/\*\*\*/g, "").replace(/\*\*/g, "");
          return <span key={pIdx}>{cleanedText}</span>;
        });

        if (isBullet) {
          return (
            <div key={idx} className={`flex items-start gap-2 ${isSubBullet ? "pl-4 text-slate-700" : "pl-0.5 text-slate-800"}`}>
              <span className="text-royal font-bold select-none text-[13px] leading-tight">
                {isSubBullet ? "›" : "•"}
              </span>
              <div className="flex-1 leading-relaxed">
                {parsedContent}
              </div>
            </div>
          );
        }

        return (
          <p key={idx} className="leading-relaxed text-slate-800">
            {parsedContent}
          </p>
        );
      })}
    </div>
  );
}
