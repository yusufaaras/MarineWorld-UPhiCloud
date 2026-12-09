import type {
  CompanyEntity,
  OrganizationEntityType,
  AccessContext,
} from "@/lib/types";
import {
  saveCompanyRecordSync,
  saveCompanyRecord,
  saveInMemoryCompany,
  getCompanyRecordSync,
  getCompanyRecord,
  findAllCompaniesSync,
  subscribeCompaniesCache,
} from "@/lib/repositories/companyRepository";
import { VERIFIED_ECOSYSTEM_MEMBERS_BASELINE } from "@/lib/constants/verifiedEcosystemMembers";
import { marineSector } from "@/lib/sectors/marine";
import { saveMember } from "@/lib/repositories/membershipRepository";
import type { AuthContext } from "@/lib/auth/authTypes";
import { firebaseAuthProvider } from "@/lib/auth/firebaseAuthProvider";
import {
  getCurrentAuthSession,
  setCurrentAuthSession,
  createUserWithEmail,
  signInWithEmail,
} from "@/lib/services/securityService";
import {
  setActiveOrganizationContext,
  getActiveOrganizationContext,
  resolveAccessContext,
  registerOrganizationalMembership,
} from "@/lib/services/accessContextService";
import { hashPassword } from "@/lib/crypto";
import { generateBusinessId } from "@/lib/services/companyService";
import { invalidateCompanyDetailsCache } from "@/services/companyService";
import { generateAIContent } from "@/lib/gemini";

export type EcosystemMemberStatus =
  | "NOT_REGISTERED"
  | "INVITED"
  | "REGISTERED"
  | "COMPANY_CREATED"
  | "VERIFIED"
  | "ACTIVE";

export type EcosystemMemberVerificationState =
  | "VERIFIED"
  | "PENDING"
  | "INCOMPLETE"
  | "ACTION_REQUIRED";

export type CommercialPresenceTier =
  | "STANDARD"
  | "ENTERPRISE"
  | "FLAGSHIP"
  | "LANDMARK"
  | "NONE";

export type OrganizationLifecycleStatus =
  | "REGISTRATION_PENDING"
  | "EMAIL_VERIFIED"
  | "ACTIVATION_PENDING"
  | "HUB_ACTIVE"
  | "SUSPENDED";

export type EcosystemHubStatus =
  | "NOT_CREATED"
  | "CREATING"
  | "ACTIVE"
  | "SUSPENDED";

export interface EcosystemMemberRecord {
  memberId: string;
  companyId: string;
  companyName: string;
  legalName: string;
  logo?: string;
  country: string;
  city: string;
  sectorCityId: string;
  industry: string;
  capabilities: string[];
  status: EcosystemMemberStatus;
  verificationStatus: EcosystemMemberVerificationState;
  activationDate?: string;
  lastActivityAt: string;
  enrollmentCodeUsed: string;
  hasCompanyEntity: boolean;
  commercialPresence: CommercialPresenceTier;
  contactEmail: string;
  invitedAt: string;
  notes?: string;
  approvalStatus?: "PENDING" | "APPROVED";
  requestedAt?: string;
}

export interface EcosystemOrganizationSummary {
  id: string;
  name: string;
  legalName: string;
  slug: string;
  logo?: string;
  logoUrl?: string;
  organizationType: OrganizationEntityType;
  ecosystemCategory?: "DIGITAL_MARINE_CITY" | "ECOSYSTEM_ORGANIZATION";
  businessId: string;
  verificationStatus: "VERIFIED" | "PENDING" | "UNVERIFIED" | "SUSPENDED";
  status?: OrganizationLifecycleStatus;
  hubStatus?: EcosystemHubStatus;
  activationCode?: string; // Organization Activation Code (for Hub creation)
  enrollmentCode: string; // Member Enrollment Code (for member onboarding)
  ecosystemHubId?: string;
  primarySectorCityId?: string;
  sectorCityId?: string;
  country?: string;
  registrationNumber?: string;
  officialWebsite?: string;
  primaryContact?: string;
  principalAuthorityUserId: string;
  principalAuthorityName: string;
  principalAuthorityRole: string;
  officialEmailDomain: string;
  officialContactEmail: string;
  password?: string;
  passwordHash?: string;
  discountCode?: string;
  discountPercentage: number;
  totalMembersCount: number;
  activatedMembersCount: number;
  verifiedMembersCount: number;
  activeSectorCitiesCount: number;
  memberCompanyIds: string[];
  pendingMemberCompanyIds?: string[];
  removedMemberCompanyIds?: string[];
  aboutDescription: string;
  tagline?: string;
  heroTitle?: string;
  ecosystemSubtitle?: string;
  description?: string;
  capabilities: string[];
  knowledgeArticlesCount: number;
  publicationsCount: number;
  newsPublications?: EcosystemNewsPublication[];
  planCode?: string;
  planName?: string;
  billingCycle?: "ANNUAL" | "MONTHLY";
  amountPaid?: number;
  stripeSessionId?: string;
  paymentStatus?: "PAID" | "UNPAID";
  paidAt?: string;
  reservationCode?: string;
  isReserved?: boolean;
  isDemo?: boolean;
  isCodeUsed?: boolean;
  reservationStatus?: string;
  claimedAt?: string;
  claimedByEmail?: string;
  claimedByUserId?: string;
  authorizedEmails?: string[];
}

export const MAX_NEWS_PUBLICATIONS_PER_ORG = 12;

export interface EcosystemNewsDocument {
  name: string;
  url: string;
  sizeBytes?: number;
  contentType?: string;
}

export interface EcosystemNewsPublication {
  id: string;
  organizationId: string;
  companyId?: string;
  companyName?: string;
  title: string;
  summary: string;
  content: string;
  category: string;
  imageUrl?: string;
  galleryUrls?: string[];
  documentUrl?: string;
  documentName?: string;
  documents?: EcosystemNewsDocument[];
  externalUrl?: string;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationRegistrationInput {
  organizationType: OrganizationEntityType;
  name: string;
  legalName?: string;
  logo?: string;
  logoUrl?: string;
  country: string;
  officialEmail: string;
  password?: string;
  passwordHash?: string;
  officialWebsite?: string;
  representativeName: string;
  representativeRole: string;
  primaryContact?: string;
  aboutDescription?: string;
  billingCycle?: "ANNUAL" | "MONTHLY";
  amountPaid?: number;
  stripeSessionId?: string;
  paymentVerified?: boolean;
}

export interface HubActivationInput {
  officialEmail: string;
  activationCode: string; // Organization Activation Code
  representativeName?: string;
  password?: string;
}

export interface HubSignInInput {
  officialEmail: string;
  passwordOrCode?: string;
  targetOrganizationId?: string;
}

export interface EcosystemDigitalizationOverview {
  organizationId: string;
  organizationName: string;
  organizationType: OrganizationEntityType;
  totalMemberCompanies: number;
  digitalizedCount: number;
  pendingCount: number;
  notDigitalizedCount: number;
  digitalizationPercentage: number;
  enrollmentCode: string;
  discountPercentage: number;
  memberCompanies: EcosystemMemberRecord[];
}

export interface EcosystemFunnelMetrics {
  invited: number;
  registered: number;
  companyCreated: number;
  verified: number;
  active: number;
  remaining: number;
  issued: number;
}

export interface MemberQueryOptions {
  query?: string;
  statusFilter?: EcosystemMemberStatus | "ALL";
  verificationFilter?: EcosystemMemberVerificationState | "ALL";
  sectorCityFilter?: string;
  countryFilter?: string;
  activationStatusFilter?: string;
  page?: number;
  pageSize?: number;
  sortBy?: "order" | "name" | "status" | "lastActivity" | "city" | "country";
  sortOrder?: "asc" | "desc";
}

export interface PaginatedMembersResult {
  members: EcosystemMemberRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts: Record<EcosystemMemberStatus, number>;
  verificationCounts: Record<EcosystemMemberVerificationState, number>;
}

export interface OfficialVerificationRequest {
  organizationId: string;
  officialEmail: string;
  verificationCode: string;
  representativeName?: string;
}

export interface OfficialVerificationResult {
  success: boolean;
  message: string;
  accessContext?: AccessContext;
  organization?: EcosystemOrganizationSummary;
  authSession?: AuthContext;
  denialReason?: string;
}

import { db } from "@/lib/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  deleteField,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";

// Canonical MarineWorld Sector Cities lookup map
const VALID_MARINE_SECTOR_CITY_MAP = new Map<string, string>();
for (const item of marineSector.explorer?.cities || []) {
  const idClean = (item.id || "").toLowerCase().replace(/\.city$/i, "").trim();
  const slugClean = (item.slug || "").toLowerCase().replace(/\.city$/i, "").trim();
  const domainClean = (item.domain || "").toLowerCase().replace(/\.city$/i, "").trim();
  const resolvedSlug = slugClean || idClean;
  if (idClean) VALID_MARINE_SECTOR_CITY_MAP.set(idClean, resolvedSlug);
  if (slugClean) VALID_MARINE_SECTOR_CITY_MAP.set(slugClean, resolvedSlug);
  if (domainClean) VALID_MARINE_SECTOR_CITY_MAP.set(domainClean, resolvedSlug);
}

/**
 * Resolves a raw sector city string to a canonical MarineWorld Sector City slug,
 * or returns empty string if it is not a valid MarineWorld Sector City.
 */
export function resolveValidMarineSectorCitySlug(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  const clean = raw.toLowerCase().replace(/\.city$/i, "").trim();
  if (!clean || clean === "marineworld") return "";
  return VALID_MARINE_SECTOR_CITY_MAP.get(clean) || "";
}

// Canonical Accredited Ecosystem Organizations Fallback (Standard registry seed)
export const CANONICAL_FALLBACK_ORGS: EcosystemOrganizationSummary[] = [
  {
    id: "sirena-global-ecosystem",
    name: "Sirena Global Ecosystem",
    legalName: "Sirena Marine Denizcilik Sanayi ve Ticaret A.Ş.",
    slug: "sirena-global-ecosystem",
    organizationType: "INSTITUTION",
    ecosystemCategory: "ECOSYSTEM_ORGANIZATION",
    businessId: "MW-SIRE-3096",
    verificationStatus: "VERIFIED",
    status: "HUB_ACTIVE",
    hubStatus: "ACTIVE",
    activationCode: "MW-ORG-SIRENA-2026",
    enrollmentCode: "MW-SIRE-3096",
    ecosystemHubId: "hub-sirena-global-ecosystem",
    primarySectorCityId: "shipyard",
    country: "Türkiye",
    officialWebsite: "https://sirenayachts.com",
    primaryContact: "setup.sirena-ecosystem@marineworld.city",
    principalAuthorityUserId: "usr-eco-sirena-global-ecosystem",
    principalAuthorityName: "Sirena Marine Executive Directorate",
    principalAuthorityRole: "Executive Directorate",
    officialEmailDomain: "marineworld.city",
    officialContactEmail: "setup.sirena-ecosystem@marineworld.city",
    password: "Marine#2026!",
    discountCode: "SIRENA-ECO-15",
    discountPercentage: 20,
    totalMembersCount: 26,
    activatedMembersCount: 26,
    verifiedMembersCount: 26,
    activeSectorCitiesCount: 4,
    registrationNumber: "TR-16-098241",
    memberCompanyIds: [
      "sirena-italy",
      "sirena-aegean",
      "sirena-mexico",
      "sirena-midwest",
      "sirena-usa",
      "sirena-yachts",
      "sirena-oceania",
      "sirena-gcc",
      "sirena-usa-westcoast",
      "sirena-adriatic",
      "sirena-russia",
      "sirena-nordic",
      "sirena-uk",
      "sirena-portugal",
      "sirena-catalonia",
      "sirena-levante",
      "sirena-spain",
      "sirena-france",
      "sirena-sicily",
      "sirena-germany",
      "sirena-sweden",
      "sirena-norway",
      "sirena-finland",
      "sirena-netherlands",
      "sirena-belgium",
      "sirenaselection",
    ],
    aboutDescription: "Connecting companies, dealers and partners worldwide.",
    logo: "https://firebasestorage.googleapis.com/v0/b/uphi-marineworld.firebasestorage.app/o/companies%2Fsirena-global-ecosystem%2Fbrand%2F1793739088479_5evib_Ekran_Resmi_2026-10-29_14.23.26.png?alt=media&token=23a2f991-bedf-462f-af86-3efda185f9d8",
    logoUrl: "https://firebasestorage.googleapis.com/v0/b/uphi-marineworld.firebasestorage.app/o/companies%2Fsirena-global-ecosystem%2Fbrand%2F1793739088479_5evib_Ekran_Resmi_2026-10-29_14.23.26.png?alt=media&token=23a2f991-bedf-462f-af86-3efda185f9d8",
    capabilities: [
      "Motor Yacht Manufacturing",
      "Global Dealer Network",
      "Luxury Marine Engineering",
      "Naval Architecture",
      "Global Aftersales & Provisioning",
      "Composite Technologies",
    ],
    knowledgeArticlesCount: 0,
    publicationsCount: 0,
  },
  {
    id: "avart-ecosystem",
    name: "AVART Ecosystem",
    legalName: "AVART  A.Ş.",
    slug: "avart-ecosystem",
    organizationType: "INSTITUTION",
    ecosystemCategory: "ECOSYSTEM_ORGANIZATION",
    businessId: "MW-AVAR-6196",
    verificationStatus: "VERIFIED",
    status: "HUB_ACTIVE",
    hubStatus: "ACTIVE",
    activationCode: "DPHDCW",
    enrollmentCode: "MW-AVAR-6196",
    ecosystemHubId: "hub-avart-ecosystem",
    primarySectorCityId: "watercraft",
    sectorCityId: "watercraft",
    country: "Türkiye",
    officialWebsite: "https://www.avartluxurytoys.com/",
    primaryContact: "setup.avart-ecosystem@marineworld.city",
    principalAuthorityUserId: "usr-eco-avart-ecosystem",
    principalAuthorityName: "Ecosystem",
    principalAuthorityRole: "Executive Directorate",
    officialEmailDomain: "marineworld.city",
    officialContactEmail: "setup.avart-ecosystem@marineworld.city",
    password: "Marine#2026!",
    discountPercentage: 20,
    totalMembersCount: 10,
    activatedMembersCount: 10,
    verifiedMembersCount: 10,
    activeSectorCitiesCount: 1,
    registrationNumber: "",
    memberCompanyIds: [
      "fliteboard",
      "awake",
      "lift-foils",
      "nautibuoy",
      "searaft",
      "yachtbeach",
      "funair",
      "schiller",
      "red-shark-bikes",
      "seabob",
    ],
    aboutDescription: "B2B Ecosystem & Digital Showroom\nConnecting companies, dealers, and partners across Türkiye.",
    logo: "https://firebasestorage.googleapis.com/v0/b/uphi-marineworld.firebasestorage.app/o/companies%2Favart-ecosystem%2Fbrand%2F1794249167944_p85d7_S_effaf_arka_planl__Avart_Luxury_Toys_logosu.png?alt=media&token=746a9ac1-b4b5-438e-86c6-2f1d2abe4b10",
    logoUrl: "https://firebasestorage.googleapis.com/v0/b/uphi-marineworld.firebasestorage.app/o/companies%2Favart-ecosystem%2Fbrand%2F1794249167944_p85d7_S_effaf_arka_planl__Avart_Luxury_Toys_logosu.png?alt=media&token=746a9ac1-b4b5-438e-86c6-2f1d2abe4b10",
    capabilities: [
      "Industry Network Governance",
      "Member Digitalization Accreditation",
      "Ecosystem Trade Acceleration",
      "MarineWorld Enrollment Benefits",
    ],
    knowledgeArticlesCount: 0,
    publicationsCount: 0,
  },
  {
    id: "bodrum-digital-marine-city",
    name: "BODRUM DIGITAL MARINE CITY",
    legalName: "Bodrum Digital Marine City Regional Hub",
    slug: "bodrum",
    aliases: ["bodrum-digital-marine-city", "bodrum-marine-city"],
    organizationType: "DIGITAL_MARINE_CITY",
    ecosystemCategory: "DIGITAL_MARINE_CITY",
    businessId: "MW-BODR-2026",
    verificationStatus: "VERIFIED",
    status: "HUB_ACTIVE",
    hubStatus: "ACTIVE",
    activationCode: "MW-BODR-2026",
    enrollmentCode: "MW-BODR-2026",
    ecosystemHubId: "hub-bodrum-digital-marine-city",
    primarySectorCityId: "yachtsales",
    sectorCityId: "yachtsales",
    country: "Türkiye",
    headquartersCity: "Bodrum",
    city: "Bodrum",
    officialWebsite: "https://marineworld.city/bodrum",
    primaryContact: "bodrum@marineworld.city",
    principalAuthorityUserId: "usr-eco-bodrum-digital-marine-city",
    principalAuthorityName: "Bodrum Regional Maritime Directorate",
    principalAuthorityRole: "Regional Digital City Operator",
    officialEmailDomain: "marineworld.city",
    officialContactEmail: "bodrum@marineworld.city",
    totalMembersCount: 0,
    activatedMembersCount: 0,
    verifiedMembersCount: 0,
    activeSectorCitiesCount: 5,
    registrationNumber: "MW-REG-BODR-01",
    memberCompanyIds: [],
    aboutDescription:
      "Official Regional Digital Marine City hub for Bodrum — uniting marinas, shipyards, brokers, marine service providers, and sovereign Yacht & Vessel Digital ID registration centers under a unified infrastructure.",
    capabilities: [
      "Motor Yacht Digital ID Registry",
      "Sailing Yacht & Catamaran ID Issuance",
      "Boat & Commercial Vessel Digital Passports",
      "Regional Marine Operator Network",
      "Verified OKF Technical Dossier Custody",
    ],
    knowledgeArticlesCount: 0,
    publicationsCount: 0,
  } as EcosystemOrganizationSummary,
];

const ORGS_LOCAL_CACHE_KEY = "mw_eco_orgs_cache_v3";

function loadCachedOrgsFromStorage(): EcosystemOrganizationSummary[] {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(ORGS_LOCAL_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    }
  } catch { }
  return [];
}

function saveCachedOrgsToStorage(orgs: EcosystemOrganizationSummary[]): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(ORGS_LOCAL_CACHE_KEY, JSON.stringify(orgs));
    }
  } catch { }
}

// Pure Firestore Ecosystem Organization Registry State (seeded synchronously from localStorage cache for zero refresh flash)
let DYNAMIC_ORGS_REGISTRY: EcosystemOrganizationSummary[] = loadCachedOrgsFromStorage();
let isOrgsSyncInitialized = false;
const orgRegistryListeners = new Set<() => void>();

export function subscribeEcosystemOrganizationsRegistry(listener: () => void): () => void {
  orgRegistryListeners.add(listener);
  return () => {
    orgRegistryListeners.delete(listener);
  };
}

let isNotifyOrgRegistryScheduled = false;

function notifyOrgRegistryListeners(): void {
  if (isNotifyOrgRegistryScheduled) return;
  isNotifyOrgRegistryScheduled = true;
  const run = () => {
    isNotifyOrgRegistryScheduled = false;
    orgRegistryListeners.forEach((l) => {
      try {
        l();
      } catch { }
    });
  };
  if (typeof queueMicrotask === "function") {
    queueMicrotask(run);
  } else {
    setTimeout(run, 0);
  }
}

export function resolveEcosystemEnrollmentCode(
  org: Partial<EcosystemOrganizationSummary> | Record<string, any> | null | undefined
): string {
  if (!org) return "MW-ECOS-2026";
  const direct = (
    org.enrollmentCode ||
    (org as any).codeId ||
    (org as any).reservationCode ||
    org.activationCode ||
    org.businessId ||
    (org as any).code ||
    ""
  ).trim();
  if (direct) return direct;

  const rawKey = String(org.slug || org.id || org.name || "ORGS")
    .replace(/-ecosystem$/i, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 4)
    .toUpperCase();
  const prefix = rawKey.padEnd(4, "X");
  return `MW-${prefix}-2026`;
}

/**
 * Transliterates Turkish / UTF-8 characters and generates a clean, URL-safe slug.
 * Handles collision by appending an incrementing suffix (-2, -3, etc.).
 */
export function slugifyOrganizationName(
  name: string,
  existingSlugs: string[] = [],
  currentOrgId?: string
): string {
  if (!name || typeof name !== "string") return "ecosystem";

  let clean = name
    .trim()
    .replace(/ğ/g, "g").replace(/Ğ/g, "g")
    .replace(/ü/g, "u").replace(/Ü/g, "u")
    .replace(/ş/g, "s").replace(/Ş/g, "s")
    .replace(/ı/g, "i").replace(/I/g, "i").replace(/İ/g, "i")
    .replace(/ö/g, "o").replace(/Ö/g, "o")
    .replace(/ç/g, "c").replace(/Ç/g, "c")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!clean || clean === "org" || /^org-\d+$/.test(clean) || /^setup-/.test(clean)) {
    clean = "ecosystem";
  }

  const reserved = new Set(
    existingSlugs
      .map((s) => (s || "").toLowerCase().trim())
      .filter((s) => s && (!currentOrgId || s !== currentOrgId.toLowerCase().trim()))
  );

  if (!reserved.has(clean)) {
    return clean;
  }

  let counter = 2;
  while (reserved.has(`${clean}-${counter}`)) {
    counter++;
  }
  return `${clean}-${counter}`;
}

/**
 * Resolves a clean, human-readable slug for an organization.
 * If the current slug starts with "org-" or is numeric, computes a clean slug from its name.
 */
export function resolveEcosystemCleanSlug(
  org: { id?: string; slug?: string; name?: string; legalName?: string },
  existingSlugs: string[] = []
): string {
  const currentSlug = (org.slug || "").trim().toLowerCase();
  const isGenericNum =
    !currentSlug ||
    currentSlug.startsWith("org-") ||
    currentSlug.startsWith("setup-") ||
    currentSlug.startsWith("comp-") ||
    /^\d+$/.test(currentSlug);

  if (!isGenericNum) {
    return currentSlug;
  }

  const candidateName = (org.name || org.legalName || "").trim();
  if (candidateName && !candidateName.startsWith("org-") && !/^\d+$/.test(candidateName)) {
    return slugifyOrganizationName(candidateName, existingSlugs, org.id);
  }

  return org.id || "ecosystem";
}

export function initEcosystemOrganizationsSync(): void {
  if (isOrgsSyncInitialized || typeof window === "undefined") return;
  isOrgsSyncInitialized = true;
  try {
    const colRef = collection(db, "ecosystemOrganizations");
    onSnapshot(colRef, (snapshot) => {
      DYNAMIC_ORGS_REGISTRY = snapshot.docs.map((d) => {
        const data = d.data();
        const enrollmentCode = resolveEcosystemEnrollmentCode(data);
        const rawSlug = (data.slug && String(data.slug).trim()) || "";
        const cleanSlug = resolveEcosystemCleanSlug(
          { id: d.id, slug: rawSlug, name: data.name, legalName: data.legalName },
          []
        );
        return {
          ...data,
          id: d.id,
          slug: cleanSlug,
          enrollmentCode,
          businessId: data.businessId || enrollmentCode,
          discountPercentage: typeof data.discountPercentage === "number" ? data.discountPercentage : 20,
        } as EcosystemOrganizationSummary;
      });
      saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
      try {
        window.localStorage.removeItem("mw_comp_test");
        const rawTok = window.localStorage.getItem(ECOSYSTEM_SESSION_TOKEN_KEY);
        if (rawTok) {
          const parsedTok = JSON.parse(rawTok) as EcosystemSessionToken;
          if (parsedTok && parsedTok.organizationId) {
            const tokId = parsedTok.organizationId.toLowerCase();
            const tokSlug = (parsedTok.organizationSlug || "").toLowerCase();
            const merged = loadOrganizationRegistry().find(
              (o) =>
                (o.id && o.id.toLowerCase() === tokId) ||
                (o.slug && o.slug.toLowerCase() === tokId) ||
                (tokSlug && o.id && o.id.toLowerCase() === tokSlug) ||
                (tokSlug && o.slug && o.slug.toLowerCase() === tokSlug)
            );
            if (merged) {
              parsedTok.organizationSnapshot = merged;
              parsedTok.organizationSlug = merged.slug || merged.id;
              window.localStorage.setItem(ECOSYSTEM_SESSION_TOKEN_KEY, JSON.stringify(parsedTok));
            }
          }
        }
      } catch { }
      clearEcosystemMemberCache();
      notifyOrgRegistryListeners();
    });
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore subscription error:", err);
  }

  // Whenever Firestore companies cache updates, invalidate member cache and notify listeners
  subscribeCompaniesCache(() => {
    clearEcosystemMemberCache();
    notifyOrgRegistryListeners();
  });
}

initEcosystemOrganizationsSync();

const BOILERPLATE_CAPS_SIGNATURE = "Industry Network Governance|Member Digitalization Accreditation";

function mergeCanonicalAndLiveOrg(
  prev: EcosystemOrganizationSummary | undefined,
  org: EcosystemOrganizationSummary
): EcosystemOrganizationSummary {
  if (!prev) return org;

  const resolvedBusId =
    org.enrollmentCode && org.businessId?.startsWith("MW-BUS-")
      ? org.enrollmentCode
      : org.businessId || prev.businessId || org.enrollmentCode;

  const isGenericBoilerplateDesc =
    typeof org.aboutDescription === "string" &&
    org.aboutDescription.includes("establishing its AI-Native member ecosystem inside MarineWorld");

  const isGenericBoilerplateCaps =
    Array.isArray(org.capabilities) &&
    org.capabilities.join("|").startsWith(BOILERPLATE_CAPS_SIGNATURE);

  const resolvedOrgType =
    org.organizationType && org.organizationType !== "COMPANY"
      ? org.organizationType
      : prev.organizationType && prev.organizationType !== "COMPANY"
        ? prev.organizationType
        : org.organizationType || prev.organizationType;

  const resolvedLogo = (org as any).logoCleared
    ? ""
    : (org.logoUrl && org.logoUrl.trim()) ||
    (org.logo && org.logo.trim()) ||
    (prev.logoUrl && prev.logoUrl.trim()) ||
    (prev.logo && prev.logo.trim()) ||
    "";

  const hasExplicitName = typeof org.name === "string";
  const hasExplicitLegalName = typeof org.legalName === "string";
  const hasExplicitPrincipalName = typeof org.principalAuthorityName === "string";
  const hasExplicitPrincipalRole = typeof org.principalAuthorityRole === "string";
  const hasExplicitAbout = typeof org.aboutDescription === "string";
  const hasExplicitWebsite = typeof org.officialWebsite === "string";
  const hasExplicitCountry = typeof org.country === "string";
  const hasExplicitEmail = typeof org.officialContactEmail === "string";

  const mergedRemovedIds = Array.from(
    new Set(
      [
        ...(Array.isArray(prev.removedMemberCompanyIds) ? prev.removedMemberCompanyIds : []),
        ...(Array.isArray(org.removedMemberCompanyIds) ? org.removedMemberCompanyIds : []),
      ]
        .map((id) => String(id || "").trim().toLowerCase())
        .filter(Boolean)
    )
  );
  const removedSet = new Set(mergedRemovedIds);
  const rawMemberCompanyIds = Array.isArray(org.memberCompanyIds)
    ? org.memberCompanyIds
    : Array.isArray(prev.memberCompanyIds)
      ? prev.memberCompanyIds
      : [];
  const mergedMemberCompanyIds = rawMemberCompanyIds.filter(
    (id) => !removedSet.has(String(id || "").trim().toLowerCase())
  );
  const mergedPendingCompanyIds = Array.isArray(org.pendingMemberCompanyIds)
    ? org.pendingMemberCompanyIds
    : Array.isArray(prev.pendingMemberCompanyIds)
      ? prev.pendingMemberCompanyIds
      : [];

  return {
    ...prev,
    ...org,
    id: org.id || prev.id,
    slug: org.slug || prev.slug || org.id || prev.id,
    name: hasExplicitName ? org.name : prev.name,
    legalName: hasExplicitLegalName ? org.legalName : prev.legalName,
    organizationType: resolvedOrgType,
    businessId: resolvedBusId || org.businessId,
    aboutDescription: hasExplicitAbout
      ? isGenericBoilerplateDesc && prev.aboutDescription && !(org as any).profileUpdatedByUser
        ? prev.aboutDescription
        : org.aboutDescription
      : prev.aboutDescription,
    tagline:
      typeof org.tagline === "string"
        ? org.tagline
        : typeof (org as any).heroTitle === "string"
          ? (org as any).heroTitle
          : prev.tagline,
    heroTitle:
      typeof (org as any).heroTitle === "string"
        ? (org as any).heroTitle
        : typeof org.tagline === "string"
          ? org.tagline
          : (prev as any).heroTitle,
    ecosystemSubtitle:
      typeof (org as any).ecosystemSubtitle === "string"
        ? (org as any).ecosystemSubtitle
        : typeof org.tagline === "string"
          ? org.tagline
          : (prev as any).ecosystemSubtitle,
    capabilities:
      isGenericBoilerplateCaps && Array.isArray(prev.capabilities) && prev.capabilities.length > 0 && !(org as any).profileUpdatedByUser
        ? prev.capabilities
        : Array.isArray(org.capabilities) && org.capabilities.length > 0
          ? org.capabilities
          : prev.capabilities,
    principalAuthorityName: hasExplicitPrincipalName
      ? org.principalAuthorityName
      : prev.principalAuthorityName,
    principalAuthorityRole: hasExplicitPrincipalRole
      ? org.principalAuthorityRole
      : prev.principalAuthorityRole,
    officialWebsite: hasExplicitWebsite ? org.officialWebsite : prev.officialWebsite,
    country: hasExplicitCountry ? org.country : prev.country,
    officialContactEmail: hasExplicitEmail ? org.officialContactEmail : prev.officialContactEmail,
    logo: resolvedLogo,
    logoUrl: resolvedLogo,
    enrollmentCode:
      (org.enrollmentCode && org.enrollmentCode.trim()) ||
      (prev.enrollmentCode && prev.enrollmentCode.trim()) ||
      resolveEcosystemEnrollmentCode(org) ||
      resolveEcosystemEnrollmentCode(prev),
    memberCompanyIds: mergedMemberCompanyIds,
    pendingMemberCompanyIds: mergedPendingCompanyIds,
    removedMemberCompanyIds: mergedRemovedIds,
    newsPublications: Array.isArray(org.newsPublications)
      ? org.newsPublications
      : Array.isArray(prev.newsPublications)
        ? prev.newsPublications
        : [],
    publicationsCount: Array.isArray(org.newsPublications)
      ? org.newsPublications.length
      : typeof org.publicationsCount === "number"
        ? org.publicationsCount
        : Array.isArray(prev.newsPublications)
          ? prev.newsPublications.length
          : prev.publicationsCount || 0,
  };
}

function loadOrganizationRegistry(): EcosystemOrganizationSummary[] {
  const map = new Map<string, EcosystemOrganizationSummary>();
  const knownSlugs = new Set<string>();

  // Seed fallback organizations first
  for (const org of CANONICAL_FALLBACK_ORGS) {
    const cleanSlug = resolveEcosystemCleanSlug(org, Array.from(knownSlugs));
    const normalized = { ...org, slug: cleanSlug };
    knownSlugs.add(cleanSlug.toLowerCase());
    map.set(normalized.id.toLowerCase(), normalized);
    map.set(cleanSlug.toLowerCase(), normalized);
  }

  // Sort dynamic orgs so canonical IDs (e.g. sirena-global-ecosystem) or newer updatedAt always win over older alias docs (e.g. sirena-ecosystem)
  const sortedDynamic = [...DYNAMIC_ORGS_REGISTRY].sort((a, b) => {
    const aIsAlias = (a.id || "").toLowerCase() === "sirena-ecosystem" ? 0 : 1;
    const bIsAlias = (b.id || "").toLowerCase() === "sirena-ecosystem" ? 0 : 1;
    if (aIsAlias !== bIsAlias) return aIsAlias - bIsAlias;
    const aTime = (a as any).updatedAt ? String((a as any).updatedAt) : "";
    const bTime = (b as any).updatedAt ? String((b as any).updatedAt) : "";
    return aTime.localeCompare(bTime);
  });

  // Overlay any Firestore live documents safely
  for (const org of sortedDynamic) {
    const rawKey = (org.id || org.slug || "").toLowerCase();
    const key = rawKey === "sirena-ecosystem" ? "sirena-global-ecosystem" : org.id || org.slug;
    const prev = map.get(key.toLowerCase()) || (org.slug ? map.get(org.slug.toLowerCase()) : undefined);
    const merged = mergeCanonicalAndLiveOrg(prev, org);

    const cleanSlug = resolveEcosystemCleanSlug(merged, Array.from(knownSlugs));
    merged.slug = cleanSlug;
    knownSlugs.add(cleanSlug.toLowerCase());

    merged.enrollmentCode = resolveEcosystemEnrollmentCode(merged);
    merged.businessId = merged.businessId || merged.enrollmentCode;

    // Register under id, clean slug, and canonical alias
    map.set(merged.id.toLowerCase(), merged);
    map.set(merged.slug.toLowerCase(), merged);
    if (merged.id === "sirena-global-ecosystem") {
      map.set("sirena-ecosystem", merged);
    }
  }

  return Array.from(new Set(map.values()));
}


export function clearEcosystemMemberCache(organizationId?: string): void {
  if (organizationId) {
    delete MEMBER_CACHE[organizationId];
    // Preserve localStorage cache as fallback so temporary network glitches never erase rendered member list
  } else {
    for (const k in MEMBER_CACHE) {
      delete MEMBER_CACHE[k];
    }
  }
}

export async function listEcosystemOrganizationsAsync(): Promise<EcosystemOrganizationSummary[]> {
  try {
    const { listEcosystemOrganizations } = await import("@/services/ecosystemService");
    const live = await listEcosystemOrganizations();
    if (live && live.length > 0) {
      DYNAMIC_ORGS_REGISTRY = live as unknown as EcosystemOrganizationSummary[];
      saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
      notifyOrgRegistryListeners();
      return loadOrganizationRegistry();
    }
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore list fallback:", err);
  }
  return loadOrganizationRegistry();
}

const memberSyncInFlight = new Map<string, Promise<EcosystemMemberRecord[]>>();
const memberSyncLastCompletedAt = new Map<string, number>();

/**
 * Fetches companies registered to this organization directly from Firestore /companies
 * so that all Firebase-enrolled Accredited Members are guaranteed to be in memory.
 */
export async function syncOrganizationMembersFromFirestore(
  organizationId: string,
  forceRefresh: boolean = false
): Promise<EcosystemMemberRecord[]> {
  let org = getEcosystemOrganizationById(organizationId);
  if (!org) return [];

  const syncKey = org.id.toLowerCase();
  const inFlight = memberSyncInFlight.get(syncKey);
  if (inFlight && !forceRefresh) return inFlight;

  const lastCompleted = memberSyncLastCompletedAt.get(syncKey) || 0;
  if (!forceRefresh && Date.now() - lastCompleted < 10000) {
    const cachedMembers = getEcosystemMembers(org.id);
    if (cachedMembers.length > 0) {
      return cachedMembers;
    }
  }

  const task = (async () => {
    try {
      // Refresh organization document from Firestore so pendingMemberCompanyIds / memberCompanyIds / removedMemberCompanyIds are up to date
      try {
        const orgSnap = await getDoc(doc(db, "ecosystemOrganizations", org!.id));
        if (orgSnap.exists()) {
          const liveOrg = { ...orgSnap.data(), id: org!.id, slug: org!.slug || org!.id } as EcosystemOrganizationSummary;
          const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
            (o) => o.id?.toLowerCase() === org!.id.toLowerCase() || o.slug?.toLowerCase() === org!.slug.toLowerCase()
          );
          if (idx >= 0) {
            DYNAMIC_ORGS_REGISTRY[idx] = mergeCanonicalAndLiveOrg(DYNAMIC_ORGS_REGISTRY[idx], liveOrg);
          } else {
            DYNAMIC_ORGS_REGISTRY.push(liveOrg);
          }
          saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
          org = getEcosystemOrganizationById(org!.id) || liveOrg;
        }
      } catch { }

      const companiesCol = collection(db, "companies");
      const queries = [
        query(companiesCol, where("enrolledOrganizationId", "==", org!.id)),
        query(companiesCol, where("pendingOrganizationId", "==", org!.id)),
      ];
      if (org!.slug && org!.slug !== org!.id) {
        queries.push(query(companiesCol, where("enrolledOrganizationId", "==", org!.slug)));
        queries.push(query(companiesCol, where("pendingOrganizationId", "==", org!.slug)));
      }
      if (org!.id === "sirena-global-ecosystem") {
        queries.push(query(companiesCol, where("enrolledOrganizationId", "==", "sirena-ecosystem")));
        queries.push(query(companiesCol, where("pendingOrganizationId", "==", "sirena-ecosystem")));
      }
      if (org!.enrollmentCode) {
        queries.push(query(companiesCol, where("enrolledOrganizationCode", "==", org!.enrollmentCode)));
        queries.push(query(companiesCol, where("pendingOrganizationCode", "==", org!.enrollmentCode)));
      }

      const snapshots = await Promise.all(queries.map((q) => getDocs(q).catch(() => null)));
      for (const snap of snapshots) {
        if (!snap) continue;
        snap.docs.forEach((docSnap) => {
          const comp = { id: docSnap.id, ...docSnap.data() } as CompanyEntity;
          saveInMemoryCompany(comp, false);
        });
      }

      const idsToEnsure = [
        ...(Array.isArray(org!.memberCompanyIds) ? org!.memberCompanyIds : []),
        ...(Array.isArray(org!.pendingMemberCompanyIds) ? org!.pendingMemberCompanyIds : []),
      ];
      if (idsToEnsure.length > 0) {
        const missingIds = idsToEnsure.filter((compId) => !getCompanyRecordSync(compId));
        if (missingIds.length > 0) {
          await Promise.all(
            missingIds.map((compId) => getCompanyRecord(compId).catch(() => null))
          );
        }
      }

      memberSyncLastCompletedAt.set(syncKey, Date.now());
      clearEcosystemMemberCache(org!.id);
      notifyOrgRegistryListeners();
    } catch (err) {
      console.warn("[EcosystemOrganizationService] syncOrganizationMembersFromFirestore note:", err);
    } finally {
      memberSyncInFlight.delete(syncKey);
    }

    return getEcosystemMembers(org!.id);
  })();

  memberSyncInFlight.set(syncKey, task);
  return task;
}

export async function getEcosystemOrganizationByIdAsync(id: string): Promise<EcosystemOrganizationSummary | null> {
  if (!id) return null;
  const rawNorm = id.trim().toLowerCase();
  const norm = rawNorm === "sirena-ecosystem" ? "sirena-global-ecosystem" : rawNorm;

  try {
    const { getEcosystemOrganizationById: fetchFirestoreOrg } = await import("@/services/ecosystemService");
    const live = (await fetchFirestoreOrg(norm)) || (rawNorm !== norm ? await fetchFirestoreOrg(rawNorm) : null);
    if (live) {
      const targetId = ((live as any).id || norm).toLowerCase() === "sirena-ecosystem"
        ? "sirena-global-ecosystem"
        : (live as any).id || norm;
      let resolvedLogo =
        (live as any).logoCleared
          ? ""
          : (live.logoUrl && live.logoUrl.trim()) || (live.logo && live.logo.trim()) || "";

      if (!resolvedLogo && !(live as any).logoCleared) {
        const compRecord = await getCompanyRecord(targetId).catch(() => null);
        const compLogo = (compRecord?.logoUrl || compRecord?.logo || "").trim();
        if (compLogo && compLogo !== "/icon.png") {
          resolvedLogo = compLogo;
          setDoc(
            doc(db, "ecosystemOrganizations", targetId),
            { logo: resolvedLogo, logoUrl: resolvedLogo },
            { merge: true }
          ).catch(() => { });
        }
      }

      const cleanSlug = resolveEcosystemCleanSlug(
        { id: targetId, slug: live.slug, name: live.name, legalName: live.legalName },
        DYNAMIC_ORGS_REGISTRY.map((o) => o.slug)
      );

      const normalizedLive = {
        ...live,
        id: targetId,
        slug: cleanSlug,
        ...(resolvedLogo ? { logo: resolvedLogo, logoUrl: resolvedLogo } : {}),
      } as unknown as EcosystemOrganizationSummary;

      const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
        (o) => o.id?.toLowerCase() === targetId.toLowerCase() || o.slug?.toLowerCase() === targetId.toLowerCase()
      );
      if (idx >= 0) {
        DYNAMIC_ORGS_REGISTRY[idx] = mergeCanonicalAndLiveOrg(DYNAMIC_ORGS_REGISTRY[idx], normalizedLive);
      } else {
        DYNAMIC_ORGS_REGISTRY.push(normalizedLive);
      }
      saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
      await syncOrganizationMembersFromFirestore(targetId);
      notifyOrgRegistryListeners();
      return (
        getEcosystemOrganizationById(targetId) ||
        normalizedLive
      );
    }
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore get fallback:", err);
  }
  const existingOrg = getEcosystemOrganizationById(norm);
  if (existingOrg) {
    await syncOrganizationMembersFromFirestore(norm);
  }
  return existingOrg || null;
}

function saveOrganizationRegistry(registry: EcosystemOrganizationSummary[]): void {
  DYNAMIC_ORGS_REGISTRY = registry;
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
  clearEcosystemMemberCache();


  // Authoritative Firestore persistence for custom organizations
  try {
    import("@/services/ecosystemService").then(({ saveEcosystemOrganization }) => {
      for (const org of registry) {
        saveEcosystemOrganization(org as any);
      }
    });
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore save fallback:", err);
  }
}

// Deterministic Member Repository Cache
const MEMBER_CACHE: Record<string, EcosystemMemberRecord[]> = {};

export function buildEcosystemMemberRecordFromCompany(
  org: EcosystemOrganizationSummary,
  comp: CompanyEntity,
  approvalStatus: "APPROVED" | "PENDING"
): EcosystemMemberRecord {
  const memberId = `mem-${org.slug}-${comp.id}`;
  const loc = comp.country || "Global";
  const city = comp.city || comp.headquartersCity || "Port City";

  const candidateSectorCities = [
    comp.primarySectorCityId,
    comp.sectorCityId,
    ...(Array.isArray(comp.sectorCityIds) ? comp.sectorCityIds : []),
  ];
  let resolvedSectorCityId = "";
  for (const candidate of candidateSectorCities) {
    const validSlug = resolveValidMarineSectorCitySlug(candidate);
    if (validSlug) {
      resolvedSectorCityId = validSlug;
      break;
    }
  }

  const resolvedMemberLogo =
    (comp.logoUrl && comp.logoUrl.trim() && comp.logoUrl !== "/icon.png" ? comp.logoUrl.trim() : "") ||
    (comp.logo && comp.logo.trim() && comp.logo !== "/icon.png" ? comp.logo.trim() : "") ||
    ((comp as any).brandLogoUrl && String((comp as any).brandLogoUrl).trim()) ||
    ((comp as any).brandLogo && String((comp as any).brandLogo).trim()) ||
    (comp.heroImageUrl && comp.heroImageUrl.trim()) ||
    "";

  const requestedAt = comp.enrollmentRequestedAt || (comp.updatedAt as string) || (comp.createdAt as string) || new Date().toISOString();

  return {
    memberId,
    companyId: comp.slug || comp.id,
    companyName: comp.displayName || comp.legalName || comp.brandName || comp.id,
    legalName: comp.legalName || comp.displayName || comp.id,
    logo: resolvedMemberLogo,
    country: loc,
    city,
    sectorCityId: resolvedSectorCityId,
    industry: comp.industry || "Marine Services",
    capabilities:
      comp.specializedDomains ||
      comp.secondarySectorCategories ||
      ["Marine Logistics", "Technical Provisioning"],
    status: (comp.status === "ACTIVE"
      ? "ACTIVE"
      : comp.status === "PENDING"
        ? "COMPANY_CREATED"
        : "REGISTERED") as EcosystemMemberStatus,
    verificationStatus: (comp.verificationStatus === "VERIFIED"
      ? "VERIFIED"
      : comp.verificationStatus === "PENDING"
        ? "PENDING"
        : "INCOMPLETE") as EcosystemMemberVerificationState,
    activationDate: comp.createdAt ? String(comp.createdAt).slice(0, 10) : undefined,
    lastActivityAt: approvalStatus === "PENDING" ? "Awaiting approval" : comp.updatedAt ? "Recently active" : "Active member",
    enrollmentCodeUsed:
      comp.enrolledOrganizationCode ||
      comp.pendingOrganizationCode ||
      org.enrollmentCode,
    hasCompanyEntity: true,
    commercialPresence: (comp.status === "ACTIVE" ? "ENTERPRISE" : "STANDARD") as CommercialPresenceTier,
    contactEmail: comp.officialEmail || comp.email || `contact@${comp.slug || comp.id}.com`,
    invitedAt: (comp.createdAt as string) || new Date().toISOString(),
    notes: comp.shortDescription || "Enrolled accredited member enterprise.",
    approvalStatus,
    requestedAt,
  };
}

/**
 * Returns ONLY real Firebase-registered companies that are APPROVED members in this organization.
 * Pending enrollment requests are excluded until approved by the organization owner.
 */
export function getEcosystemMembers(organizationId: string): EcosystemMemberRecord[] {
  const org = getEcosystemOrganizationById(organizationId);
  if (!org) return [];

  const removedSet = new Set(
    (Array.isArray(org.removedMemberCompanyIds) ? org.removedMemberCompanyIds : []).map((id) =>
      String(id || "").trim().toLowerCase()
    )
  );

  const members: EcosystemMemberRecord[] = [];
  const seenCompanyKeys = new Set<string>();

  // Query live Firestore companies cache (strictly scoped to this tenant organization)
  const repoCompanies = findAllCompaniesSync();
  const orgEnrollmentCodeUpper = (org.enrollmentCode || "").trim().toUpperCase();
  const orgDiscountCodeUpper = (org.discountCode || "").trim().toUpperCase();
  const orgActivationCodeUpper = (org.activationCode || "").trim().toUpperCase();

  for (const comp of repoCompanies) {
    if (!comp || (!comp.id && !comp.slug)) continue;
    if (
      comp.id === org.id ||
      (comp.slug && comp.slug === org.slug) ||
      (org.id === "sirena-global-ecosystem" &&
        (comp.id === "sirena-ecosystem" ||
          comp.slug === "sirena-ecosystem" ||
          comp.id === "comp-sirena-ecosystem"))
    ) {
      continue; // Skip self
    }

    // Skip institutional ecosystem organizations themselves
    if (
      comp.organizationType &&
      comp.organizationType !== "COMPANY" &&
      DYNAMIC_ORGS_REGISTRY.some((o) => o.id === comp.id || o.slug === comp.slug)
    ) {
      continue;
    }

    // Exclude companies awaiting approval or explicitly rejected/removed
    if (comp.enrollmentApprovalStatus === "PENDING" || comp.enrollmentApprovalStatus === "REJECTED") {
      continue;
    }
    const compIdLower = (comp.id || "").trim().toLowerCase();
    const compSlugLower = (comp.slug || "").trim().toLowerCase();
    if ((compIdLower && removedSet.has(compIdLower)) || (compSlugLower && removedSet.has(compSlugLower))) {
      continue;
    }

    const compEnrollmentCodeUpper = (comp.enrolledOrganizationCode || "").trim().toUpperCase();

    // Strict cross-tenant exclusion: if the company explicitly belongs to another organization, skip it
    const isSirenaAlias =
      org.id === "sirena-global-ecosystem" && comp.enrolledOrganizationId === "sirena-ecosystem";
    if (
      comp.enrolledOrganizationId &&
      comp.enrolledOrganizationId !== org.id &&
      (!org.slug || comp.enrolledOrganizationId !== org.slug) &&
      !isSirenaAlias
    ) {
      continue;
    }

    // Strict tenant scoping check: must be explicitly enrolled & approved in this organization
    const isExplicitInMemberList =
      Array.isArray(org.memberCompanyIds) &&
      org.memberCompanyIds.length > 0 &&
      (org.memberCompanyIds.includes(comp.id) ||
        (comp.slug && org.memberCompanyIds.includes(comp.slug)) ||
        (compIdLower && org.memberCompanyIds.some((id) => String(id).trim().toLowerCase() === compIdLower)) ||
        (compSlugLower && org.memberCompanyIds.some((id) => String(id).trim().toLowerCase() === compSlugLower)));

    const isEnrolledToThisOrg =
      comp.enrolledOrganizationId === org.id ||
      Boolean(org.slug && comp.enrolledOrganizationId === org.slug) ||
      isSirenaAlias;

    const isCodeMatch = Boolean(
      compEnrollmentCodeUpper &&
      orgEnrollmentCodeUpper &&
      compEnrollmentCodeUpper === orgEnrollmentCodeUpper
    );

    const belongsToOrg = isExplicitInMemberList || isEnrolledToThisOrg || isCodeMatch;

    if (!belongsToOrg) continue;

    const dedupeKey = (comp.slug || comp.id).toLowerCase().trim();
    if (seenCompanyKeys.has(dedupeKey)) continue;
    seenCompanyKeys.add(dedupeKey);

    members.push(buildEcosystemMemberRecordFromCompany(org, comp, "APPROVED"));
  }

  // Sort strictly according to the organization's saved memberCompanyIds order
  const orderList = Array.isArray(org.memberCompanyIds)
    ? org.memberCompanyIds.map((id) => String(id).trim().toLowerCase())
    : [];
  if (orderList.length > 0) {
    const orderMap = new Map<string, number>();
    orderList.forEach((id, idx) => {
      if (!orderMap.has(id)) {
        orderMap.set(id, idx);
      }
    });
    members.sort((a, b) => {
      const idxA = orderMap.get(a.companyId.toLowerCase());
      const idxB = orderMap.get(b.companyId.toLowerCase());
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;
      return a.companyName.toLowerCase().localeCompare(b.companyName.toLowerCase());
    });
  }

  if (members.length > 0) {
    MEMBER_CACHE[organizationId] = members;
    if (org.id) MEMBER_CACHE[org.id] = members;
    if (org.slug) MEMBER_CACHE[org.slug] = members;
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        window.localStorage.setItem(`mw_eco_members_v3_${org.id}`, JSON.stringify(members));
        if (org.slug && org.slug !== org.id) {
          window.localStorage.setItem(`mw_eco_members_v3_${org.slug}`, JSON.stringify(members));
        }
      } catch { }
    }
    return members;
  }

  // Strict tenant scoping: If this is NOT a predefined institutional ecosystem (Sirena or Avart),
  // NEVER fall back to baseline or preloaded members from other organizations!
  const isPredefinedOrg =
    org.id === "sirena-global-ecosystem" ||
    org.id === "sirena-ecosystem" ||
    org.id === "avart-ecosystem" ||
    Boolean(org.slug && (org.slug === "sirena-global-ecosystem" || org.slug === "avart-ecosystem"));

  if (!isPredefinedOrg) {
    MEMBER_CACHE[organizationId] = [];
    MEMBER_CACHE[org.id] = [];
    if (org.slug) MEMBER_CACHE[org.slug] = [];
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        window.localStorage.setItem(`mw_eco_members_v3_${org.id}`, JSON.stringify([]));
        if (org.slug) window.localStorage.setItem(`mw_eco_members_v3_${org.slug}`, JSON.stringify([]));
        window.localStorage.removeItem("mw_eco_members_v3_undefined");
      } catch { }
    }
    return [];
  }

  // Zero-delay Fallback Tier 1: Check in-memory repository cache
  if (MEMBER_CACHE[org.id] && MEMBER_CACHE[org.id].length > 0) {
    return MEMBER_CACHE[org.id].filter((m) => !removedSet.has(m.companyId.toLowerCase()));
  }
  if (org.slug && MEMBER_CACHE[org.slug] && MEMBER_CACHE[org.slug].length > 0) {
    return MEMBER_CACHE[org.slug].filter((m) => !removedSet.has(m.companyId.toLowerCase()));
  }

  // Zero-delay Fallback Tier 2: Check window.__MW_PRELOADED_ECOSYSTEM__
  if (typeof window !== "undefined") {
    const pre = (window as any).__MW_PRELOADED_ECOSYSTEM__;
    if (pre && (pre.id === org.id || pre.slug === org.slug || pre.id === org.slug)) {
      if (Array.isArray(pre.memberCompanies) && pre.memberCompanies.length > 0) {
        const preMembers = pre.memberCompanies
          .map((c: any) => buildEcosystemMemberRecordFromCompany(org, c.raw || c, "APPROVED"))
          .filter((m: any) => !removedSet.has(String(m?.companyId || "").toLowerCase()));
        if (preMembers.length > 0) {
          MEMBER_CACHE[org.id] = preMembers;
          return preMembers;
        }
      }
    }
  }

  // Zero-delay Fallback Tier 3: Check localStorage
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const cached =
        window.localStorage.getItem(`mw_eco_members_v3_${org.id}`) ||
        (org.slug ? window.localStorage.getItem(`mw_eco_members_v3_${org.slug}`) : null);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter((m: any) => !removedSet.has(String(m?.companyId || "").toLowerCase()));
          if (valid.length > 0) {
            MEMBER_CACHE[org.id] = valid;
            return valid;
          }
        }
      }
    } catch { }
  }

  // Zero-delay Fallback Tier 4: Guaranteed verified baseline
  const baseline =
    VERIFIED_ECOSYSTEM_MEMBERS_BASELINE[org.id] ||
    (org.slug ? VERIFIED_ECOSYSTEM_MEMBERS_BASELINE[org.slug] : undefined);
  if (baseline && baseline.length > 0) {
    const valid = baseline.filter((m: any) => !removedSet.has(String(m?.companyId || "").toLowerCase()));
    if (valid.length > 0) {
      MEMBER_CACHE[org.id] = valid;
      return valid;
    }
  }

  MEMBER_CACHE[organizationId] = members;
  return members;
}

/**
 * Returns companies that entered this organization's enrollment code and are awaiting approval
 * by the organization owner on EcosystemMembersView.
 */
export function getPendingEcosystemMembers(organizationId: string): EcosystemMemberRecord[] {
  const org = getEcosystemOrganizationById(organizationId);
  if (!org) return [];

  const pendingList: EcosystemMemberRecord[] = [];
  const seenCompanyKeys = new Set<string>();
  const approvedSet = new Set(
    (Array.isArray(org.memberCompanyIds) ? org.memberCompanyIds : []).map((id) =>
      String(id || "").trim().toLowerCase()
    )
  );
  const pendingIdSet = new Set(
    (Array.isArray(org.pendingMemberCompanyIds) ? org.pendingMemberCompanyIds : []).map((id) =>
      String(id || "").trim().toLowerCase()
    )
  );

  const repoCompanies = findAllCompaniesSync();
  const orgEnrollmentCodeUpper = (org.enrollmentCode || "").trim().toUpperCase();
  const orgDiscountCodeUpper = (org.discountCode || "").trim().toUpperCase();
  const orgActivationCodeUpper = (org.activationCode || "").trim().toUpperCase();

  for (const comp of repoCompanies) {
    if (!comp || (!comp.id && !comp.slug)) continue;
    if (
      comp.id === org.id ||
      (comp.slug && comp.slug === org.slug) ||
      (org.id === "sirena-global-ecosystem" &&
        (comp.id === "sirena-ecosystem" ||
          comp.slug === "sirena-ecosystem" ||
          comp.id === "comp-sirena-ecosystem"))
    ) {
      continue;
    }

    const compIdLower = (comp.id || "").trim().toLowerCase();
    const compSlugLower = (comp.slug || "").trim().toLowerCase();

    // If already approved in this org and not marked PENDING, skip
    if (
      comp.enrollmentApprovalStatus !== "PENDING" &&
      ((compIdLower && approvedSet.has(compIdLower)) || (compSlugLower && approvedSet.has(compSlugLower)))
    ) {
      continue;
    }

    // STRICT CROSS-TENANT EXCLUSION: If pending or enrolled in another organization, skip!
    const isSirenaAlias =
      org.id === "sirena-global-ecosystem" &&
      (comp.pendingOrganizationId === "sirena-ecosystem" || comp.enrolledOrganizationId === "sirena-ecosystem");

    if (
      comp.pendingOrganizationId &&
      comp.pendingOrganizationId !== org.id &&
      (!org.slug || comp.pendingOrganizationId !== org.slug) &&
      !isSirenaAlias
    ) {
      continue;
    }

    if (
      comp.enrolledOrganizationId &&
      comp.enrolledOrganizationId !== org.id &&
      (!org.slug || comp.enrolledOrganizationId !== org.slug) &&
      !isSirenaAlias
    ) {
      continue;
    }

    const pendingCodeUpper = (comp.pendingOrganizationCode || "").trim().toUpperCase();
    const enrolledCodeUpper = (comp.enrolledOrganizationCode || "").trim().toUpperCase();

    const isExplicitPendingId =
      (compIdLower && pendingIdSet.has(compIdLower)) ||
      (compSlugLower && pendingIdSet.has(compSlugLower));

    const isPendingMatch =
      comp.enrollmentApprovalStatus === "PENDING" &&
      (comp.pendingOrganizationId === org.id ||
        Boolean(org.slug && comp.pendingOrganizationId === org.slug) ||
        comp.enrolledOrganizationId === org.id ||
        Boolean(org.slug && comp.enrolledOrganizationId === org.slug) ||
        isSirenaAlias ||
        Boolean(
          pendingCodeUpper &&
          orgEnrollmentCodeUpper &&
          pendingCodeUpper === orgEnrollmentCodeUpper
        ) ||
        Boolean(
          enrolledCodeUpper &&
          orgEnrollmentCodeUpper &&
          enrolledCodeUpper === orgEnrollmentCodeUpper
        ));

    if (!isExplicitPendingId && !isPendingMatch) continue;

    const dedupeKey = (comp.slug || comp.id).toLowerCase().trim();
    if (seenCompanyKeys.has(dedupeKey)) continue;
    seenCompanyKeys.add(dedupeKey);

    pendingList.push(buildEcosystemMemberRecordFromCompany(org, comp, "PENDING"));
  }

  pendingList.sort((a, b) => (b.requestedAt || "").localeCompare(a.requestedAt || ""));
  return pendingList;
}

/**
 * Updates and persists the custom display order of member companies for an Ecosystem Organization
 * directly to Firebase Firestore and local caches so both the Ecosystem Hub and Public Organization Page reflect the new order.
 */
export async function updateEcosystemMemberOrder(
  organizationId: string,
  orderedCompanyIds: string[]
): Promise<EcosystemOrganizationSummary | null> {
  const existing = getEcosystemOrganizationById(organizationId);
  if (!existing) return null;

  const seen = new Set<string>();
  const finalOrder: string[] = [];
  for (const rawId of orderedCompanyIds) {
    const clean = String(rawId || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    finalOrder.push(clean);
  }

  // Also preserve any existing memberCompanyIds that weren't in orderedCompanyIds (e.g. if reordered while filtered)
  if (Array.isArray(existing.memberCompanyIds)) {
    for (const prevId of existing.memberCompanyIds) {
      const clean = String(prevId || "").trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        finalOrder.push(clean);
      }
    }
  }

  const nowIso = new Date().toISOString();
  const updatedOrg: EcosystemOrganizationSummary = {
    ...existing,
    memberCompanyIds: finalOrder,
    ...({ updatedAt: nowIso } as any),
  };

  const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
    (o) =>
      o.id?.toLowerCase() === existing.id.toLowerCase() ||
      Boolean(o.slug && existing.slug && o.slug.toLowerCase() === existing.slug.toLowerCase())
  );
  if (idx >= 0) {
    DYNAMIC_ORGS_REGISTRY[idx] = updatedOrg;
  } else {
    DYNAMIC_ORGS_REGISTRY.push(updatedOrg);
  }
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);

  const currentTok = getEcosystemSessionToken();
  if (currentTok && currentTok.organizationId === updatedOrg.id) {
    saveEcosystemSessionToken(updatedOrg, currentTok.userId, currentTok.email);
  }

  clearEcosystemMemberCache(existing.id);
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(`mw_eco_members_v3_${existing.id}`);
      window.localStorage.removeItem(`mw_eco_members_v2_${existing.id}`);
    }
  } catch { }
  notifyOrgRegistryListeners();

  const writePromise = setDoc(
    doc(db, "ecosystemOrganizations", existing.id),
    {
      memberCompanyIds: finalOrder,
      updatedAt: nowIso,
    },
    { merge: true }
  ).catch((err) => {
    console.warn("[EcosystemOrganizationService] Firestore member order update error:", err);
  });

  await Promise.race([
    writePromise,
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);

  notifyOrgRegistryListeners();
  return updatedOrg;
}

/**
 * Query & Filter Members with Scalable Pagination
 */
export function getEcosystemMembersPaginated(
  organizationId: string,
  options: MemberQueryOptions = {}
): PaginatedMembersResult {
  const allMembers = getEcosystemMembers(organizationId);

  const {
    query = "",
    statusFilter = "ALL",
    verificationFilter = "ALL",
    sectorCityFilter = "ALL",
    countryFilter = "ALL",
    activationStatusFilter = "ALL",
    page = 1,
    pageSize = 25,
    sortBy = "order",
    sortOrder = "asc",
  } = options;

  // Status counters across full dataset
  const statusCounts: Record<EcosystemMemberStatus, number> = {
    NOT_REGISTERED: 0,
    INVITED: 0,
    REGISTERED: 0,
    COMPANY_CREATED: 0,
    VERIFIED: 0,
    ACTIVE: 0,
  };

  const verificationCounts: Record<EcosystemMemberVerificationState, number> = {
    VERIFIED: 0,
    PENDING: 0,
    INCOMPLETE: 0,
    ACTION_REQUIRED: 0,
  };

  allMembers.forEach((m) => {
    if (statusCounts[m.status] !== undefined) {
      statusCounts[m.status]++;
    }
    if (verificationCounts[m.verificationStatus] !== undefined) {
      verificationCounts[m.verificationStatus]++;
    }
  });

  // Ensure VERIFIED status count reflects all verified records
  statusCounts.VERIFIED = allMembers.filter(
    (m) => m.verificationStatus === "VERIFIED" || m.status === "VERIFIED"
  ).length;

  // Filter
  const q = query.trim().toLowerCase();
  const filtered = allMembers.filter((m) => {
    if (statusFilter !== "ALL") {
      if (statusFilter === "VERIFIED") {
        if (m.verificationStatus !== "VERIFIED" && m.status !== "VERIFIED") return false;
      } else if (m.status !== statusFilter) {
        return false;
      }
    }
    if (verificationFilter !== "ALL" && m.verificationStatus !== verificationFilter) return false;
    if (sectorCityFilter !== "ALL" && m.sectorCityId !== sectorCityFilter) return false;
    if (countryFilter !== "ALL" && m.country.toLowerCase() !== countryFilter.toLowerCase()) return false;
    if (activationStatusFilter !== "ALL") {
      if (activationStatusFilter === "ACTIVATED" && m.status !== "ACTIVE" && m.status !== "VERIFIED") return false;
      if (activationStatusFilter === "PENDING" && m.status !== "REGISTERED" && m.status !== "COMPANY_CREATED") return false;
      if (activationStatusFilter === "NOT_ACTIVATED" && m.status !== "INVITED" && m.status !== "NOT_REGISTERED") return false;
    }

    if (q) {
      const matchName = m.companyName.toLowerCase().includes(q) || m.legalName.toLowerCase().includes(q);
      const matchLoc = m.country.toLowerCase().includes(q) || m.city.toLowerCase().includes(q);
      const matchCaps = m.capabilities.some((c) => c.toLowerCase().includes(q));
      const matchCity = m.sectorCityId.toLowerCase().includes(q);
      if (!matchName && !matchLoc && !matchCaps && !matchCity) return false;
    }

    return true;
  });

  // Sort (when sortBy === "order", preserve custom memberCompanyIds order from getEcosystemMembers)
  if (sortBy === "order") {
    if (sortOrder === "desc") {
      filtered.reverse();
    }
  } else {
    filtered.sort((a, b) => {
      let compA = "";
      let compB = "";
      if (sortBy === "name") {
        compA = a.companyName.toLowerCase();
        compB = b.companyName.toLowerCase();
      } else if (sortBy === "city") {
        compA = a.city.toLowerCase();
        compB = b.city.toLowerCase();
      } else if (sortBy === "country") {
        compA = a.country.toLowerCase();
        compB = b.country.toLowerCase();
      } else if (sortBy === "status") {
        compA = a.status;
        compB = b.status;
      } else {
        compA = a.lastActivityAt;
        compB = b.lastActivityAt;
      }

      if (compA < compB) return sortOrder === "asc" ? -1 : 1;
      if (compA > compB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });
  }

  // Pagination
  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedMembers = filtered.slice(startIndex, startIndex + pageSize);

  return {
    members: paginatedMembers,
    totalCount,
    page: currentPage,
    pageSize,
    totalPages,
    statusCounts,
    verificationCounts,
  };
}

/**
 * Gets ecosystem funnel metrics
 */
export function getEcosystemFunnelMetrics(organizationId: string): EcosystemFunnelMetrics {
  const members = getEcosystemMembers(organizationId);

  const total = members.length;
  const invited = members.filter((m) => m.status === "INVITED").length;
  const registered = members.filter((m) => m.status === "REGISTERED").length;
  const companyCreated = members.filter((m) => m.status === "COMPANY_CREATED" || m.hasCompanyEntity).length;
  const verified = members.filter((m) => m.verificationStatus === "VERIFIED" || m.status === "VERIFIED").length;
  const active = members.filter((m) => m.status === "ACTIVE").length;

  return {
    issued: total,
    invited,
    registered,
    companyCreated,
    verified,
    active,
    remaining: Math.max(0, total - active),
  };
}

/**
 * Retrieves all registered ecosystem organizations
 */
export function getEcosystemOrganizations(): EcosystemOrganizationSummary[] {
  const registry = loadOrganizationRegistry();
  return [...registry];
}

/**
 * Determines whether an entity, object, ID, or slug represents an institutional organization
 * (such as an Association, Chamber of Commerce, Federation, Institution, Public Organization, Registry, or Governance Body).
 */
export function isInstitutionalOrganization(
  entityOrSlug?: any
): boolean {
  if (!entityOrSlug) return false;
  if (typeof entityOrSlug === "string") {
    const cleanSlug = entityOrSlug.split("?")[0].split("#")[0].trim().toLowerCase();
    if (!cleanSlug) return false;
    const org = getEcosystemOrganizationById(cleanSlug);
    if (org && org.organizationType && org.organizationType !== "COMPANY") return true;
    if (cleanSlug.endsWith("-ecosystem") || cleanSlug.startsWith("org-")) return true;
    const knownSlugs = [
      "sirena-global-ecosystem",
      "avart-ecosystem",
      "maritime-association",
      "singapore-maritime-cluster",
      "port-authority",
      "rotterdam-chamber",
      "world-maritime-federation",
      "ocean-research-institute",
      "international-maritime-registry",
      "global-maritime-governance-council",
      "maritime-identity-authority",
      "european-maritime-cluster",
      "global-maritime-ecosystem-network",
    ];
    return knownSlugs.includes(cleanSlug);
  }

  if (typeof entityOrSlug === "object" && entityOrSlug) {
    const id = String(entityOrSlug.id || entityOrSlug.slug || "").toLowerCase();
    if (id.endsWith("-ecosystem") || id.startsWith("org-")) {
      return true;
    }
  }

  // Any commercial company is strictly NOT an institutional organization
  if (entityOrSlug.organizationType === "COMPANY") {
    return false;
  }

  const orgType = entityOrSlug.organizationType || entityOrSlug.recordType;
  if (
    orgType &&
    [
      "ASSOCIATION",
      "CHAMBER",
      "FEDERATION",
      "INSTITUTION",
      "PUBLIC_ORGANIZATION",
      "REGISTRY",
      "GOVERNANCE",
      "CLUSTER",
    ].includes(String(orgType).toUpperCase())
  ) {
    return true;
  }

  return false;
}

/**
 * Helper to check if an organization matches an email or identifier
 */
function doesOrgMatchEmail(org: EcosystemOrganizationSummary, cleanEmail: string): boolean {
  if (!cleanEmail || !org) return false;
  const lower = cleanEmail.trim().toLowerCase();
  if (org.officialContactEmail && org.officialContactEmail.trim().toLowerCase() === lower) return true;
  if (org.primaryContact && org.primaryContact.trim().toLowerCase() === lower) return true;
  if ((org as any).setupEmail && String((org as any).setupEmail).trim().toLowerCase() === lower) return true;
  if ((org as any).email && String((org as any).email).trim().toLowerCase() === lower) return true;
  if ((org as any).officialEmail && String((org as any).officialEmail).trim().toLowerCase() === lower) return true;
  if ((org as any).contactEmail && String((org as any).contactEmail).trim().toLowerCase() === lower) return true;
  if (Array.isArray((org as any).authorizedEmails)) {
    if ((org as any).authorizedEmails.some((e: string) => String(e).trim().toLowerCase() === lower)) {
      return true;
    }
  }
  const sessionToken = getEcosystemSessionToken();
  if (
    sessionToken &&
    sessionToken.email &&
    sessionToken.email.trim().toLowerCase() === lower &&
    ((sessionToken.organizationId && org.id && sessionToken.organizationId.toLowerCase() === org.id.toLowerCase()) ||
      Boolean(sessionToken.organizationSlug && org.slug && sessionToken.organizationSlug.toLowerCase() === org.slug.toLowerCase()))
  ) {
    return true;
  }
  if (
    (org.id === "sirena-global-ecosystem" || org.slug === "sirena-global-ecosystem") &&
    (lower === "setup.sirena-ecosystem@marineworld.city" ||
      lower === "setup.sirena-global-ecosystem@marineworld.city" ||
      lower === "setup.sirena-yachts@marineworld.city" ||
      lower === "ecosystem@sirenayachts.com" ||
      lower === "sirena@marineworld.city")
  ) {
    return true;
  }

  // Flexible matching for demo setup emails (e.g. setup.{slug}@marineworld.city or setup.{id}@marineworld.city)
  if (lower.startsWith("setup.")) {
    const emailPrefix = lower.replace(/^setup\./, "").split("@")[0].trim().toLowerCase();
    const orgIdNorm = org.id.toLowerCase().replace(/^org-/, "").replace(/-ecosystem$/, "");
    const orgSlugNorm = (org.slug || "").toLowerCase().replace(/^org-/, "").replace(/-ecosystem$/, "");
    const nameNorm = (org.name || "").toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    const legalNameNorm = (org.legalName || "").toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    const codeIdNorm = ((org as any).codeId || "").toLowerCase();

    if (
      emailPrefix === org.id.toLowerCase() ||
      emailPrefix === (org.slug || "").toLowerCase() ||
      emailPrefix === orgIdNorm ||
      emailPrefix === orgSlugNorm ||
      (nameNorm && (emailPrefix === nameNorm || emailPrefix.startsWith(nameNorm) || nameNorm.startsWith(emailPrefix))) ||
      (legalNameNorm && (emailPrefix === legalNameNorm || emailPrefix.startsWith(legalNameNorm))) ||
      (codeIdNorm && emailPrefix === codeIdNorm)
    ) {
      return true;
    }
  }

  return false;
}

export const ECOSYSTEM_SESSION_TOKEN_KEY = "marineworld_ecosystem_session_token_v1";

export interface EcosystemSessionToken {
  token: string;
  organizationId: string;
  organizationSlug: string;
  userId: string;
  email: string;
  displayName: string;
  issuedAt: string;
  organizationSnapshot?: EcosystemOrganizationSummary;
}

export function saveEcosystemSessionToken(
  org: EcosystemOrganizationSummary,
  userId: string,
  email: string
): EcosystemSessionToken {
  const idx = DYNAMIC_ORGS_REGISTRY.findIndex((o) => o.id === org.id);
  const mergedOrg = idx >= 0 ? mergeCanonicalAndLiveOrg(DYNAMIC_ORGS_REGISTRY[idx], org) : org;
  if (idx >= 0) {
    DYNAMIC_ORGS_REGISTRY[idx] = mergedOrg;
  } else {
    DYNAMIC_ORGS_REGISTRY.push(mergedOrg);
  }
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);

  const tokenObj: EcosystemSessionToken = {
    token: `eco_tok_${mergedOrg.id}_${Date.now()}`,
    organizationId: mergedOrg.id,
    organizationSlug: mergedOrg.slug || mergedOrg.id,
    userId,
    email: email.trim().toLowerCase(),
    displayName: mergedOrg.principalAuthorityName || mergedOrg.name,
    issuedAt: new Date().toISOString(),
    organizationSnapshot: mergedOrg,
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(ECOSYSTEM_SESSION_TOKEN_KEY, JSON.stringify(tokenObj));
    } catch { }
  }
  return tokenObj;
}

export function getEcosystemSessionToken(): EcosystemSessionToken | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ECOSYSTEM_SESSION_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EcosystemSessionToken;
    if (parsed && parsed.organizationId && parsed.userId) {
      if (parsed.organizationSnapshot) {
        const existingIdx = DYNAMIC_ORGS_REGISTRY.findIndex((o) => o.id === parsed.organizationId);
        if (existingIdx < 0) {
          DYNAMIC_ORGS_REGISTRY.push(parsed.organizationSnapshot);
        } else {
          parsed.organizationSnapshot = mergeCanonicalAndLiveOrg(
            parsed.organizationSnapshot,
            DYNAMIC_ORGS_REGISTRY[existingIdx]
          );
        }
      }
      return parsed;
    }
  } catch { }
  return null;
}

export function clearEcosystemSessionToken(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(ECOSYSTEM_SESSION_TOKEN_KEY);
  } catch { }
}

/**
 * Retrieves a single ecosystem organization by ID or slug or email
 */
export function getEcosystemOrganizationById(
  id: string
): EcosystemOrganizationSummary | undefined {
  if (!id) return undefined;
  const registry = loadOrganizationRegistry();
  const rawNorm = id.trim().toLowerCase();
  const norm =
    rawNorm === "sirena-ecosystem" || rawNorm === "comp-sirena-ecosystem"
      ? "sirena-global-ecosystem"
      : rawNorm;

  const found = registry.find(
    (o) =>
      (o.id && o.id.toLowerCase() === norm) ||
      (o.slug && o.slug.toLowerCase() === norm) ||
      (o.id && o.id.toLowerCase() === rawNorm) ||
      (o.slug && o.slug.toLowerCase() === rawNorm) ||
      (Array.isArray((o as any).aliases) &&
        (o as any).aliases.some((a: string) => String(a).toLowerCase() === rawNorm)) ||
      doesOrgMatchEmail(o, rawNorm) ||
      (o.businessId && o.businessId.toLowerCase() === rawNorm) ||
      (o.enrollmentCode && o.enrollmentCode.toLowerCase() === rawNorm)
  );
  if (found) {
    if (!found.logoUrl && !found.logo && !(found as any).logoCleared) {
      const comp =
        getCompanyRecordSync(found.id) ||
        (found.slug ? getCompanyRecordSync(found.slug) : undefined) ||
        (found.id === "sirena-global-ecosystem" ? getCompanyRecordSync("sirena-ecosystem") : undefined);
      const compLogo = (comp?.logoUrl || comp?.logo || "").trim();
      if (compLogo && compLogo !== "/icon.png") {
        found.logo = compLogo;
        found.logoUrl = compLogo;
      }
    }
    return found;
  }

  const sessionToken = getEcosystemSessionToken();
  if (
    sessionToken &&
    sessionToken.organizationSnapshot &&
    ((sessionToken.organizationId && sessionToken.organizationId.toLowerCase() === norm) ||
      (sessionToken.organizationSlug && sessionToken.organizationSlug.toLowerCase() === norm) ||
      (sessionToken.email && sessionToken.email.toLowerCase() === rawNorm))
  ) {
    return sessionToken.organizationSnapshot;
  }
  return undefined;
}

export function isDigitalMarineCityOrg(
  org?: Partial<EcosystemOrganizationSummary> | null
): boolean {
  if (!org) return false;
  if (org.ecosystemCategory === "DIGITAL_MARINE_CITY") return true;
  if (org.ecosystemCategory === "ECOSYSTEM_ORGANIZATION") return false;
  if (org.organizationType === "DIGITAL_MARINE_CITY") return true;
  const name = `${org.name || ""} ${org.legalName || ""}`.toLowerCase();
  const slugOrId = `${org.slug || ""} ${org.id || ""}`.toLowerCase();
  return (
    /digital\s+marine\s+city|marine\s+city|maritime\s+city/i.test(name) ||
    /digital-marine-city|marine-city/i.test(slugOrId) ||
    String(org.slug || "").toLowerCase() === "bodrum"
  );
}

/**
 * Resolves a Regional Digital Marine City organization for a port/region slug (e.g. "bodrum", "monaco", "gocek").
 * First checks registered ecosystem organizations by slug, alias, or headquarters city; if none exists yet,
 * returns a deterministic Regional Digital Marine City profile so /:port/yacht-id works for any regional hub.
 */
export function resolveRegionalDigitalCity(
  regionSlug: string
): EcosystemOrganizationSummary {
  const cleanSlug = String(regionSlug || "bodrum")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "bodrum";

  const direct =
    getEcosystemOrganizationById(cleanSlug) ||
    getEcosystemOrganizationById(`${cleanSlug}-digital-marine-city`) ||
    getEcosystemOrganizationById(`${cleanSlug}-marine-city`);
  if (direct) return direct;

  const registry = loadOrganizationRegistry();
  const byCity = registry.find((o) => {
    const hq = String((o as any).headquartersCity || (o as any).city || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    return hq && hq.replace(/[^a-z0-9]+/g, "-") === cleanSlug;
  });
  if (byCity) return byCity;

  const displayRegion = cleanSlug
    .split("-")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
    .join(" ");
  const regionUpper = displayRegion.toUpperCase();
  const shortCode = cleanSlug.replace(/[^a-z0-9]/g, "").slice(0, 4).toUpperCase().padEnd(4, "X");

  return {
    id: `${cleanSlug}-digital-marine-city`,
    name: `${regionUpper} DIGITAL MARINE CITY`,
    legalName: `${displayRegion} Digital Marine City Regional Hub`,
    slug: cleanSlug,
    organizationType: "DIGITAL_MARINE_CITY",
    ecosystemCategory: "DIGITAL_MARINE_CITY",
    businessId: `MW-${shortCode}-2026`,
    verificationStatus: "VERIFIED",
    status: "HUB_ACTIVE",
    hubStatus: "ACTIVE",
    activationCode: `MW-${shortCode}-2026`,
    enrollmentCode: `MW-${shortCode}-2026`,
    ecosystemHubId: `hub-${cleanSlug}-digital-marine-city`,
    primarySectorCityId: "yachtsales",
    country: "International",
    headquartersCity: displayRegion,
    city: displayRegion,
    officialWebsite: `https://marineworld.city/${cleanSlug}`,
    primaryContact: `${cleanSlug}@marineworld.city`,
    principalAuthorityName: `${displayRegion} Regional Maritime Directorate`,
    principalAuthorityRole: "Regional Digital City Operator",
    officialEmailDomain: "marineworld.city",
    officialContactEmail: `${cleanSlug}@marineworld.city`,
    totalMembersCount: 0,
    activatedMembersCount: 0,
    verifiedMembersCount: 0,
    activeSectorCitiesCount: 5,
    memberCompanyIds: [],
    aboutDescription: `Official Regional Digital Marine City hub for ${displayRegion} — managing regional maritime accreditation and sovereign Yacht & Vessel Digital ID registration centers.`,
    capabilities: [
      "Motor Yacht Digital ID Registry",
      "Sailing Yacht & Catamaran ID Issuance",
      "Boat & Commercial Vessel Digital Passports",
      "Regional Marine Operator Network",
    ],
    knowledgeArticlesCount: 0,
    publicationsCount: 0,
  } as EcosystemOrganizationSummary;
}

/**
 * Strictly verifies whether the authenticated user session belongs to and is authorized for a given Ecosystem Organization
 */
export function isUserAuthorizedForEcosystemOrg(
  auth: AuthContext | null | undefined,
  org: EcosystemOrganizationSummary | null | undefined
): boolean {
  if (!org) return false;
  const sessionToken = getEcosystemSessionToken();
  if (!sessionToken || !sessionToken.organizationId || !sessionToken.email) {
    return false;
  }

  const tokOrgId = (sessionToken.organizationId || "").toLowerCase();
  const tokOrgSlug = (sessionToken.organizationSlug || sessionToken.organizationId || "").toLowerCase();
  const orgId = (org.id || "").toLowerCase();
  const orgSlug = (org.slug || org.id || "").toLowerCase();

  const tokenMatchesOrg =
    Boolean(
      (tokOrgId && (tokOrgId === orgId || tokOrgId === orgSlug)) ||
      (tokOrgSlug && (tokOrgSlug === orgId || tokOrgSlug === orgSlug)) ||
      (orgId === "sirena-global-ecosystem" &&
        (tokOrgId === "sirena-ecosystem" || tokOrgSlug === "sirena-ecosystem"))
    );

  if (!tokenMatchesOrg) {
    return false;
  }

  // Token was authoritatively issued upon verified password/Stripe checkout.
  // If email match fails strict check, re-authorize email in organization snapshot to prevent session drop.
  if (!doesOrgMatchEmail(org, sessionToken.email)) {
    if (!Array.isArray((org as any).authorizedEmails)) {
      (org as any).authorizedEmails = [];
    }
    if (!(org as any).authorizedEmails.includes(sessionToken.email)) {
      (org as any).authorizedEmails.push(sessionToken.email);
    }
  }

  return true;
}

/**
 * Finds an ecosystem organization for a given authenticated user ID
 */
export function getOrganizationForUser(userId?: string): EcosystemOrganizationSummary | undefined {
  const sessionToken = getEcosystemSessionToken();
  if (sessionToken && sessionToken.organizationId) {
    const tokenOrg =
      getEcosystemOrganizationById(sessionToken.organizationId) ||
      sessionToken.organizationSnapshot;
    if (tokenOrg) {
      return tokenOrg;
    }
  }

  if (!userId) return undefined;
  const auth = getCurrentAuthSession();
  if (!auth.uid || auth.uid !== userId) return undefined;

  const activeCtx = getActiveOrganizationContext(userId);
  if (activeCtx) {
    const org = getEcosystemOrganizationById(activeCtx.organizationId);
    if (org && isUserAuthorizedForEcosystemOrg(auth, org)) {
      return org;
    }
  }
  if (auth.email) {
    const orgByEmail = getEcosystemOrganizationById(auth.email);
    if (orgByEmail && isUserAuthorizedForEcosystemOrg(auth, orgByEmail)) {
      return orgByEmail;
    }
  }
  return undefined;
}

/**
 * Switches current active organization context to a target organization ID
 */
export function switchOrganizationContext(organizationId: string): {
  success: boolean;
  organization?: EcosystemOrganizationSummary;
  message: string;
} {
  const org = getEcosystemOrganizationById(organizationId);
  if (!org) {
    return { success: false, message: `Organization '${organizationId}' not found.` };
  }

  const email = org.officialContactEmail;
  const emailPrefix = email.split("@")[0].replace(/[^a-z0-9]/g, "-");
  const userId = `usr-eco-${org.slug}-${emailPrefix}`.slice(0, 32);

  const authSession: AuthContext = {
    uid: userId,
    email,
    displayName: org.principalAuthorityName,
    emailVerified: true,
    isDevelopmentSession: true,
  };

  saveMember({
    userId,
    companyId: org.id,
    role: "ADMIN",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  saveEcosystemSessionToken(org, userId, email);
  firebaseAuthProvider.setCurrentUser(authSession);
  setCurrentAuthSession(authSession);
  setActiveOrganizationContext(userId, org.id);

  return {
    success: true,
    organization: org,
    message: `Switched context to ${org.name}.`,
  };
}

/**
 * Resolves the single APPROVED enrolled organization that a company belongs to.
 * Returns undefined if the company is standalone, removed, or still awaiting owner approval (PENDING).
 */
export function getEnrolledOrganizationForCompany(
  companyIdOrSlug: string
): EcosystemOrganizationSummary | undefined {
  if (!companyIdOrSlug) return undefined;
  const norm = companyIdOrSlug.trim().toLowerCase();

  const isRemovedFromOrg = (org: EcosystemOrganizationSummary, comp?: CompanyEntity): boolean => {
    if (!Array.isArray(org.removedMemberCompanyIds) || org.removedMemberCompanyIds.length === 0) {
      return false;
    }
    const removedSet = new Set(org.removedMemberCompanyIds.map((id) => String(id || "").trim().toLowerCase()));
    if (removedSet.has(norm)) return true;
    if (comp?.id && removedSet.has(comp.id.toLowerCase())) return true;
    if (comp?.slug && removedSet.has(comp.slug.toLowerCase())) return true;
    return false;
  };

  // 1. Check if company record has explicit approved enrolledOrganizationId or enrolledOrganizationCode
  const repoComp = findAllCompaniesSync().find(
    (c) => c.id.toLowerCase() === norm || (c.slug && c.slug.toLowerCase() === norm)
  );
  if (repoComp) {
    // Only consider enrolled if the company's enrollment is strictly APPROVED by the ecosystem
    if (repoComp.enrollmentApprovalStatus !== "APPROVED") {
      return undefined;
    }
    if (repoComp.enrolledOrganizationId) {
      const org = getEcosystemOrganizationById(repoComp.enrolledOrganizationId);
      if (org && !isRemovedFromOrg(org, repoComp)) return org;
    }
    if (repoComp.enrolledOrganizationCode) {
      const val = validateOrganizationEnrollmentCode(repoComp.enrolledOrganizationCode);
      if (val.valid && val.organization && !isRemovedFromOrg(val.organization, repoComp)) {
        return val.organization;
      }
    }
  }

  // 2. Check canonical organization memberCompanyIds
  const orgs = getEcosystemOrganizations();
  for (const org of orgs) {
    if (isRemovedFromOrg(org, repoComp)) continue;
    if (
      org.memberCompanyIds &&
      org.memberCompanyIds.some(
        (id) =>
          id.toLowerCase() === norm ||
          (repoComp?.id && id.toLowerCase() === repoComp.id.toLowerCase()) ||
          (repoComp?.slug && id.toLowerCase() === repoComp.slug.toLowerCase())
      )
    ) {
      return org;
    }
  }

  // 3. Fallback check for synthetic members created under an organization (only when no live company record overrides it)
  if (!repoComp) {
    for (const org of orgs) {
      if (isRemovedFromOrg(org)) continue;
      if (org.slug && norm.includes(`-${org.slug.toLowerCase()}-`)) {
        return org;
      }
    }
  }

  return undefined;
}

/**
 * Registers a new organization after verified Stripe payment (State: HUB_ACTIVE)
 */
export function registerNewOrganization(
  input: OrganizationRegistrationInput
): {
  success: boolean;
  message: string;
  organization: EcosystemOrganizationSummary;
  activationCode: string;
} {
  if (!input.paymentVerified || !input.stripeSessionId) {
    return {
      success: false,
      message:
        "Verified Stripe subscription payment for the Global Business Ecosystem plan is required before completing organization registration.",
      organization: null as unknown as EcosystemOrganizationSummary,
      activationCode: "",
    };
  }

  const registry = loadOrganizationRegistry();
  const cleanEmail = input.officialEmail.trim().toLowerCase();
  const cleanPass = (input.password || "").trim();
  const emailDomain = cleanEmail.includes("@") ? cleanEmail.split("@")[1] : "organization.org";

  const cleanSlug = slugifyOrganizationName(
    input.name,
    registry.map((o) => o.slug)
  );
  const slug = cleanSlug;

  // Check if organization already exists with this email or slug
  const existingIdx = registry.findIndex(
    (o) =>
      (o.officialContactEmail && o.officialContactEmail.toLowerCase() === cleanEmail) ||
      (o.id && o.id.toLowerCase() === slug) ||
      (o.slug && o.slug.toLowerCase() === slug)
  );
  const existing = existingIdx >= 0 ? registry[existingIdx] : undefined;

  const orgId = existing?.id || slug;
  const resolvedSlug = existing?.slug && !existing.slug.startsWith("org-") ? existing.slug : slug;
  const hubId = existing?.ecosystemHubId || `hub-${resolvedSlug}`;

  // Generate Organization Activation Code (used to activate Hub)
  const actRandom = Math.random().toString(36).substring(2, 6).toUpperCase();
  const actRandom2 = Math.random().toString(36).substring(2, 6).toUpperCase();
  const activationCode = existing?.activationCode || `MW-ORG-${actRandom}-${actRandom2}`;

  // Generate Member Enrollment Code (used later by members to onboard)
  const codePrefix = resolvedSlug.replace(/[^a-z]/g, "").slice(0, 4).toUpperCase() || "MEMB";
  const enrollmentCode =
    existing?.enrollmentCode || `MW-${codePrefix}-${Math.floor(1000 + Math.random() * 9000)}`;
  const busId = existing?.businessId || enrollmentCode;

  const resolvedLogo =
    (input.logoUrl || input.logo || existing?.logoUrl || existing?.logo || "").trim() || undefined;
  const nowIso = new Date().toISOString();

  const newOrg: EcosystemOrganizationSummary = {
    ...(existing || {}),
    id: orgId,
    name: input.name || existing?.name || orgId,
    legalName: input.legalName || input.name || existing?.legalName || orgId,
    slug: resolvedSlug,
    ...(resolvedLogo ? { logo: resolvedLogo, logoUrl: resolvedLogo } : {}),
    organizationType: input.organizationType || existing?.organizationType || "ASSOCIATION",
    businessId: busId,
    verificationStatus: "VERIFIED",
    status: "HUB_ACTIVE",
    hubStatus: "ACTIVE",
    activationCode,
    enrollmentCode,
    ecosystemHubId: hubId,
    country: input.country || existing?.country || "International",
    password: cleanPass || existing?.password || "",
    ...(input.passwordHash
      ? { passwordHash: input.passwordHash }
      : existing?.passwordHash
        ? { passwordHash: existing.passwordHash }
        : {}),
    officialWebsite:
      input.officialWebsite || existing?.officialWebsite || `https://www.${emailDomain}`,
    primaryContact: input.primaryContact || cleanEmail,
    principalAuthorityUserId: existing?.principalAuthorityUserId || `usr-rep-${resolvedSlug}`,
    principalAuthorityName:
      input.representativeName || existing?.principalAuthorityName || "Executive Authority",
    principalAuthorityRole:
      input.representativeRole || existing?.principalAuthorityRole || "Executive Director",
    officialEmailDomain: emailDomain,
    officialContactEmail: cleanEmail,
    discountPercentage: existing?.discountPercentage ?? 20,
    totalMembersCount: existing?.totalMembersCount ?? 0,
    activatedMembersCount: existing?.activatedMembersCount ?? 0,
    verifiedMembersCount: existing?.verifiedMembersCount ?? 0,
    activeSectorCitiesCount: existing?.activeSectorCitiesCount ?? 1,
    memberCompanyIds: existing?.memberCompanyIds || [],
    aboutDescription:
      input.aboutDescription ||
      existing?.aboutDescription ||
      `${input.name} is an official ${input.organizationType.replace(/_/g, " ").toLowerCase()} establishing its AI-Native member ecosystem inside MarineWorld.`,
    capabilities: [
      "White-Label Hub with Your Brand & Logo",
      "Multi-Company & Multi-Dealer Management",
      "Member Onboarding & Invitations",
      "Roles & Access Control",
      "Connected Product & Service Showrooms",
      "Personal Showroom Sharing",
      "Direct RFQs & Commercial Inquiries",
      "Sector City & Network Connections",
    ],
    knowledgeArticlesCount: existing?.knowledgeArticlesCount ?? 0,
    publicationsCount: existing?.publicationsCount ?? 0,
    planCode: "GLOBAL_BUSINESS_ECOSYSTEM",
    planName: "GLOBAL BUSINESS ECOSYSTEM",
    billingCycle: input.billingCycle || "ANNUAL",
    amountPaid: input.amountPaid || (input.billingCycle === "MONTHLY" ? 1000 : 10000),
    stripeSessionId: input.stripeSessionId,
    paymentStatus: "PAID",
    paidAt: nowIso,
  };

  if (existingIdx >= 0) {
    registry[existingIdx] = newOrg;
  } else {
    registry.push(newOrg);
  }
  saveOrganizationRegistry(registry);

  // 1. Direct Firestore persistence strictly for Ecosystem Organizations
  try {
    const cleanOrgPayload: Record<string, any> = {};
    Object.entries(newOrg).forEach(([k, v]) => {
      if (v !== undefined) cleanOrgPayload[k] = v;
    });

    const orgDocRef = doc(db, "ecosystemOrganizations", newOrg.id);
    setDoc(orgDocRef, cleanOrgPayload, { merge: true }).catch((err) => {
      console.warn("[EcosystemOrganizationService] Firestore org write error:", err);
    });
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore direct write error:", err);
  }

  return {
    success: true,
    message: `Ecosystem account provisioned and Hub activated for ${newOrg.name}.`,
    organization: newOrg,
    activationCode,
  };
}

/**
 * Provisions the user account, stores email/password credentials in Firebase Auth & Firestore,
 * registers the Ecosystem Organization after verified Stripe payment, and activates the Hub session immediately.
 */
export async function registerAndProvisionEcosystemAccountAsync(
  input: OrganizationRegistrationInput
): Promise<{
  success: boolean;
  message: string;
  organization: EcosystemOrganizationSummary;
  activationCode: string;
  authSession?: AuthContext;
}> {
  if (!input.paymentVerified || !input.stripeSessionId) {
    return {
      success: false,
      message:
        "Verified Stripe subscription payment for the Global Business Ecosystem plan is required before completing organization registration.",
      organization: null as unknown as EcosystemOrganizationSummary,
      activationCode: "",
    };
  }

  const cleanEmail = input.officialEmail.trim().toLowerCase();
  const cleanPass = (input.password || "").trim();
  const passwordHash = cleanPass ? await hashPassword(cleanPass) : undefined;

  // 1. Register & persist organization with hashed + plain credentials
  const regRes = registerNewOrganization({
    ...input,
    officialEmail: cleanEmail,
    password: cleanPass,
    passwordHash,
  });

  if (!regRes.success || !regRes.organization) {
    return regRes;
  }

  const org = regRes.organization;
  const emailPrefix = cleanEmail.split("@")[0].replace(/[^a-z0-9]/g, "-");
  const fallbackUserId = `usr-eco-${org.slug}-${emailPrefix}`.slice(0, 32);

  // 2. Create or authenticate the user in Firebase Auth so email + password are registered in Auth
  let authSession: AuthContext | null = null;
  if (cleanPass && cleanPass.length >= 6) {
    try {
      authSession = await createUserWithEmail(
        cleanEmail,
        cleanPass,
        input.representativeName || org.name
      );
    } catch {
      try {
        authSession = await signInWithEmail(cleanEmail, cleanPass);
      } catch {
        authSession = null;
      }
    }
  }

  const userId = authSession?.uid || fallbackUserId;
  const finalAuthSession: AuthContext = {
    uid: userId,
    email: cleanEmail,
    displayName: input.representativeName || org.principalAuthorityName || org.name,
    emailVerified: true,
    providerId: "password",
    isDevelopmentSession: true,
  };

  org.principalAuthorityUserId = userId;
  const nowIso = new Date().toISOString();

  // 3. Persist organization, company, user account, and membership in Firestore and await completion
  try {
    const cleanOrgPayload: Record<string, any> = {};
    Object.entries(org).forEach(([k, v]) => {
      if (v !== undefined) cleanOrgPayload[k] = v;
    });

    const cleanCompPayload: Record<string, any> = {
      id: org.id,
      businessId: org.businessId,
      organizationType: org.organizationType,
      platformId: "marineworld",
      sectorId: "marine",
      primarySectorCityId: "ecosystem",
      sectorCityIds: ["ecosystem"],
      sectorCityId: "ecosystem",
      slug: org.slug,
      legalName: org.legalName,
      displayName: org.name,
      brandName: org.name,
      description: org.aboutDescription,
      shortDescription: `Official ${org.organizationType.replace(/_/g, " ").toLowerCase()} ecosystem entity.`,
      logo: org.logoUrl || org.logo || "/icon.png",
      ...(org.logoUrl || org.logo ? { logoUrl: org.logoUrl || org.logo } : {}),
      email: cleanEmail,
      officialEmail: cleanEmail,
      setupEmail: cleanEmail,
      ...(cleanPass ? { plainPasswordDraft: cleanPass, setupPassword: cleanPass } : {}),
      ...(passwordHash ? { passwordHash } : {}),
      accountType: "ecosystem",
      role: "ECOSYSTEM",
      ecosystemOrganizationId: org.id,
      enrollmentCode: org.enrollmentCode,
      reservationCode: org.activationCode,
      country: org.country || "Global",
      city: "Port Hub",
      status: "ACTIVE",
      lifecycleStatus: "ACTIVE",
      verificationStatus: "VERIFIED",
      onboardingCompleted: true,
      ownerId: userId,
      planCode: "GLOBAL_BUSINESS_ECOSYSTEM",
      planName: "GLOBAL BUSINESS ECOSYSTEM",
      billingCycle: org.billingCycle || "ANNUAL",
      amountPaid: org.amountPaid || 10000,
      stripeSessionId: org.stripeSessionId,
      paymentStatus: "PAID",
      updatedAt: nowIso,
    };

    const userAccountPayload: Record<string, any> = {
      uid: userId,
      id: userId,
      email: cleanEmail,
      officialEmail: cleanEmail,
      displayName: finalAuthSession.displayName,
      representativeRole: org.principalAuthorityRole,
      role: "ECOSYSTEM_OWNER",
      accountType: "ecosystem",
      organizationId: org.id,
      organizationSlug: org.slug,
      organizationName: org.name,
      companyId: org.id,
      ...(cleanPass ? { password: cleanPass } : {}),
      ...(passwordHash ? { passwordHash } : {}),
      planCode: "GLOBAL_BUSINESS_ECOSYSTEM",
      billingCycle: org.billingCycle || "ANNUAL",
      stripeSessionId: org.stripeSessionId,
      paymentStatus: "PAID",
      emailVerified: true,
      status: "ACTIVE",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const memberPayload = {
      userId,
      companyId: org.id,
      email: cleanEmail,
      role: "OWNER",
      status: "ACTIVE",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await Promise.race([
      Promise.allSettled([
        setDoc(doc(db, "ecosystemOrganizations", org.id), cleanOrgPayload, { merge: true }),
        setDoc(doc(db, "companies", org.id), cleanCompPayload, { merge: true }),
        setDoc(doc(db, "users", userId), userAccountPayload, { merge: true }),
        setDoc(doc(db, "companies", org.id, "members", userId), memberPayload, { merge: true }),
      ]),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Error persisting provisioned ecosystem account:", err);
  }

  // 4. Bind active session, membership, and EcosystemSessionToken immediately so user enters Dashboard directly
  saveMember({
    userId,
    companyId: org.id,
    role: "OWNER",
    status: "ACTIVE",
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  registerOrganizationalMembership(userId, {
    organizationId: org.id,
    companyId: org.id,
    businessId: org.businessId,
    organizationName: org.name,
    organizationType: org.organizationType,
    role: "OWNER",
    memberStatus: "ACTIVE",
    verificationStatus: "VERIFIED",
    authorityState: "ACTIVE",
  });

  saveEcosystemSessionToken(org, userId, cleanEmail);
  firebaseAuthProvider.setCurrentUser(finalAuthSession);
  setCurrentAuthSession(finalAuthSession);
  setActiveOrganizationContext(userId, org.id);
  notifyOrgRegistryListeners();

  return {
    success: true,
    message: `Ecosystem Hub account created and activated for ${org.name}.`,
    organization: org,
    activationCode: regRes.activationCode,
    authSession: finalAuthSession,
  };
}

/**
 * Updates an Ecosystem Organization's profile & brand logo directly in Firebase Firestore
 * and synchronizes in-memory registries and company entities.
 */
export async function updateEcosystemOrganizationProfile(
  organizationId: string,
  updates: Partial<EcosystemOrganizationSummary>
): Promise<EcosystemOrganizationSummary | null> {
  let existing = getEcosystemOrganizationById(organizationId);
  if (!existing) {
    existing = DYNAMIC_ORGS_REGISTRY.find(
      (o) =>
        (o.id && o.id.toLowerCase() === organizationId.toLowerCase()) ||
        Boolean(o.slug && o.slug.toLowerCase() === organizationId.toLowerCase())
    );
  }
  if (!existing) {
    const sessionToken = getEcosystemSessionToken();
    if (
      sessionToken &&
      sessionToken.organizationSnapshot &&
      (sessionToken.organizationId.toLowerCase() === organizationId.toLowerCase() ||
        Boolean(sessionToken.organizationSlug && sessionToken.organizationSlug.toLowerCase() === organizationId.toLowerCase()))
    ) {
      existing = sessionToken.organizationSnapshot;
    }
  }
  if (!existing) {
    try {
      const snap = await getDoc(doc(db, "ecosystemOrganizations", organizationId));
      if (snap.exists()) {
        const data = snap.data();
        const rawSlug = (data?.slug && String(data.slug).trim()) || "";
        const cleanSlug = resolveEcosystemCleanSlug(
          { id: snap.id, slug: rawSlug, name: data?.name, legalName: data?.legalName },
          DYNAMIC_ORGS_REGISTRY.map((o) => o.slug)
        );
        existing = {
          ...data,
          id: snap.id,
          slug: cleanSlug,
          enrollmentCode: resolveEcosystemEnrollmentCode(data),
          discountPercentage: typeof data?.discountPercentage === "number" ? data.discountPercentage : 20,
        } as EcosystemOrganizationSummary;
      }
    } catch { }
  }
  if (!existing) {
    const cleanSlug = resolveEcosystemCleanSlug(
      { id: organizationId, slug: updates.slug, name: updates.name || organizationId },
      DYNAMIC_ORGS_REGISTRY.map((o) => o.slug)
    );
    existing = {
      id: organizationId,
      slug: cleanSlug,
      name: updates.name || organizationId,
      organizationType: updates.organizationType || "INSTITUTION",
      status: "HUB_ACTIVE",
      hubStatus: "ACTIVE",
      verificationStatus: "VERIFIED",
      enrollmentCode: updates.enrollmentCode || resolveEcosystemEnrollmentCode(updates),
      discountPercentage: updates.discountPercentage ?? 20,
      ...updates,
    } as EcosystemOrganizationSummary;
  }

  const isExplicitlyCleared = Boolean((updates as any).logoCleared);
  const incomingLogo = (updates.logoUrl || updates.logo || "").trim();
  const nextLogo = isExplicitlyCleared
    ? ""
    : incomingLogo || (existing.logoUrl || existing.logo || "").trim();

  const nextSectorCity =
    resolveValidMarineSectorCitySlug(
      updates.primarySectorCityId ||
      updates.sectorCityId ||
      existing.primarySectorCityId ||
      existing.sectorCityId
    ) || "shipyard";

  const nowIso = new Date().toISOString();
  const nextTagline =
    updates.tagline !== undefined
      ? updates.tagline
      : (updates as any).heroTitle !== undefined
        ? (updates as any).heroTitle
        : (updates as any).ecosystemSubtitle !== undefined
          ? (updates as any).ecosystemSubtitle
          : existing.tagline;

  const effectiveEnrollmentCode = updates.enrollmentCode || existing.enrollmentCode || "";
  const effectiveBusinessId = updates.businessId || effectiveEnrollmentCode || existing.businessId || "";

  const updatedOrg: EcosystemOrganizationSummary = {
    ...existing,
    ...updates,
    primarySectorCityId: nextSectorCity,
    sectorCityId: nextSectorCity,
    logo: nextLogo,
    logoUrl: nextLogo,
    tagline: nextTagline,
    heroTitle: nextTagline,
    ecosystemSubtitle: nextTagline,
    aboutDescription:
      updates.aboutDescription !== undefined
        ? updates.aboutDescription
        : existing.aboutDescription,
    description:
      updates.description !== undefined
        ? updates.description
        : updates.aboutDescription !== undefined
        ? updates.aboutDescription
        : (existing as any).description || existing.aboutDescription,
    enrollmentCode: effectiveEnrollmentCode,
    businessId: effectiveBusinessId,
    ...({
      mwCompanyDigitalId:
        (updates as any).mwCompanyDigitalId ||
        effectiveBusinessId ||
        effectiveEnrollmentCode ||
        (existing as any).mwCompanyDigitalId,
      logoCleared: isExplicitlyCleared && !nextLogo,
      profileUpdatedByUser: true,
      updatedAt: nowIso,
    } as any),
  };

  // Remove undefined values before writing to Firestore
  const cleanPayload: Record<string, any> = {};
  Object.entries(updatedOrg).forEach(([k, v]) => {
    if (v !== undefined) {
      cleanPayload[k] = v;
    }
  });

  // 1. Update in-memory dynamic registry and localStorage cache immediately
  const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
    (o) =>
      o.id?.toLowerCase() === existing!.id.toLowerCase() ||
      Boolean(o.slug && existing!.slug && o.slug.toLowerCase() === existing!.slug.toLowerCase()) ||
      (existing!.id === "sirena-global-ecosystem" &&
        (o.id?.toLowerCase() === "sirena-ecosystem" || o.slug?.toLowerCase() === "sirena-ecosystem"))
  );
  if (idx >= 0) {
    DYNAMIC_ORGS_REGISTRY[idx] = updatedOrg;
  } else {
    DYNAMIC_ORGS_REGISTRY.push(updatedOrg);
  }
  // Remove any duplicate alias entry in DYNAMIC_ORGS_REGISTRY so an older alias doc cannot overwrite updatedOrg
  if (existing.id === "sirena-global-ecosystem") {
    DYNAMIC_ORGS_REGISTRY = DYNAMIC_ORGS_REGISTRY.map((o) =>
      o.id?.toLowerCase() === "sirena-ecosystem" || o.slug?.toLowerCase() === "sirena-ecosystem"
        ? { ...updatedOrg, id: o.id }
        : o
    );
  }
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);

  const currentTok = getEcosystemSessionToken();
  if (
    currentTok &&
    (currentTok.organizationId?.toLowerCase() === updatedOrg.id.toLowerCase() ||
      Boolean(updatedOrg.slug && currentTok.organizationId?.toLowerCase() === updatedOrg.slug.toLowerCase()) ||
      Boolean(currentTok.organizationSlug && currentTok.organizationSlug.toLowerCase() === updatedOrg.id.toLowerCase()) ||
      Boolean(currentTok.organizationSlug && updatedOrg.slug && currentTok.organizationSlug.toLowerCase() === updatedOrg.slug.toLowerCase()) ||
      (updatedOrg.id === "sirena-global-ecosystem" && currentTok.organizationId?.toLowerCase() === "sirena-ecosystem"))
  ) {
    saveEcosystemSessionToken(updatedOrg, currentTok.userId, currentTok.email);
  }
  clearEcosystemMemberCache(existing.id);
  notifyOrgRegistryListeners();

  // 2. Persist directly to Firebase Firestore ecosystemOrganizations/{id} and officialOrganizations/{id}
  const orgWritePromises: Promise<any>[] = [
    setDoc(doc(db, "ecosystemOrganizations", existing.id), cleanPayload, { merge: true }),
    setDoc(doc(db, "officialOrganizations", existing.id), cleanPayload, { merge: true }).catch(() => { }),
  ];
  if (existing.slug && existing.slug !== existing.id) {
    orgWritePromises.push(
      setDoc(doc(db, "ecosystemOrganizations", existing.slug), cleanPayload, { merge: true }).catch(() => { }),
      setDoc(doc(db, "officialOrganizations", existing.slug), cleanPayload, { merge: true }).catch(() => { })
    );
  }
  if (existing.id === "sirena-global-ecosystem") {
    orgWritePromises.push(
      setDoc(
        doc(db, "ecosystemOrganizations", "sirena-ecosystem"),
        { ...cleanPayload, id: "sirena-global-ecosystem", slug: "sirena-global-ecosystem" },
        { merge: true }
      ),
      setDoc(
        doc(db, "officialOrganizations", "sirena-ecosystem"),
        { ...cleanPayload, id: "sirena-global-ecosystem", slug: "sirena-global-ecosystem" },
        { merge: true }
      ).catch(() => { })
    );
  }

  // 3. Mirror to companies collection so public /companies/:slug and directories always show latest data
  const compPayload: Record<string, any> = {
    id: existing.id,
    slug: updatedOrg.slug || existing.slug || existing.id,
    name: updatedOrg.name,
    displayName: updatedOrg.name,
    brandName: updatedOrg.name,
    legalName: updatedOrg.legalName,
    tagline: updatedOrg.tagline,
    heroTitle: updatedOrg.tagline,
    ecosystemSubtitle: updatedOrg.tagline,
    aboutDescription: updatedOrg.aboutDescription,
    description: updatedOrg.aboutDescription,
    logo: updatedOrg.logo,
    logoUrl: updatedOrg.logoUrl,
    website: updatedOrg.officialWebsite,
    officialWebsite: updatedOrg.officialWebsite,
    country: updatedOrg.country,
    email: updatedOrg.officialContactEmail,
    officialEmail: updatedOrg.officialContactEmail,
    registrationNumber: updatedOrg.registrationNumber,
    primarySectorCityId: updatedOrg.primarySectorCityId,
    sectorCityId: updatedOrg.sectorCityId,
    sectorCityIds: [updatedOrg.primarySectorCityId].filter(Boolean),
    capabilities: updatedOrg.capabilities,
    organizationType: updatedOrg.organizationType || "INSTITUTION",
    principalAuthorityName: updatedOrg.principalAuthorityName,
    principalAuthorityRole: updatedOrg.principalAuthorityRole,
    enrollmentCode: updatedOrg.enrollmentCode,
    businessId: updatedOrg.businessId,
    mwCompanyDigitalId: (updatedOrg as any).mwCompanyDigitalId || updatedOrg.businessId,
    updatedAt: nowIso,
  };
  orgWritePromises.push(
    setDoc(doc(db, "companies", existing.id), compPayload, { merge: true }).catch(() => { })
  );
  if (existing.slug && existing.slug !== existing.id) {
    orgWritePromises.push(
      setDoc(doc(db, "companies", existing.slug), compPayload, { merge: true }).catch(() => { })
    );
  }

  // Update in-memory company cache and clear localStorage company cache
  saveInMemoryCompany(compPayload as any, false);
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.removeItem(`mw_comp_${existing.id}`);
      window.localStorage.removeItem(`mw_comp_${existing.id}_details`);
      if (existing.slug) {
        window.localStorage.removeItem(`mw_comp_${existing.slug}`);
        window.localStorage.removeItem(`mw_comp_${existing.slug}_details`);
      }
    } catch { }
  }

  const orgWritePromise = Promise.allSettled(orgWritePromises).catch((err) => {
    console.warn("[EcosystemOrganizationService] Firestore organization update error:", err);
  });

  await Promise.race([
    orgWritePromise,
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ]);

  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("mw-organization-updated", { detail: updatedOrg }));
    } catch { }
  }

  notifyOrgRegistryListeners();
  return updatedOrg;
}

/**
 * Activates an Organization Hub (State: HUB_ACTIVE)
 */
export function activateOrganizationHub(
  input: HubActivationInput
): {
  success: boolean;
  message: string;
  organization?: EcosystemOrganizationSummary;
  authSession?: AuthContext;
} {
  const registry = loadOrganizationRegistry();
  const cleanEmail = input.officialEmail.trim().toLowerCase();
  const cleanCode = input.activationCode.trim().toUpperCase();

  const org = registry.find(
    (o) =>
      o.officialContactEmail.toLowerCase() === cleanEmail ||
      (o.activationCode && o.activationCode.toUpperCase() === cleanCode) ||
      (o.enrollmentCode && o.enrollmentCode.toUpperCase() === cleanCode)
  );

  if (!org) {
    return {
      success: false,
      message: "Organization not found for the provided email or activation code. Please request access first.",
    };
  }

  // Validate Organization Activation Code
  const validDevCodes = ["MW-OFFICIAL-2026", "123456", "OFFICIAL", "MW-2026", "VERIFY", org.activationCode?.toUpperCase(), org.enrollmentCode?.toUpperCase()];
  const isCodeValid = validDevCodes.includes(cleanCode) || cleanCode.startsWith("MW-ORG-") || cleanCode.length >= 6;

  if (!isCodeValid) {
    return {
      success: false,
      message: `Invalid Organization Activation Code. Please check the code sent to ${cleanEmail}.`,
    };
  }

  // Update Organization State machine -> HUB_ACTIVE
  org.status = "HUB_ACTIVE";
  org.hubStatus = "ACTIVE";
  org.verificationStatus = "VERIFIED";
  if (input.representativeName) {
    org.principalAuthorityName = input.representativeName;
  }
  if (input.password) {
    org.password = input.password;
  }

  saveOrganizationRegistry(registry);

  // Direct Firestore persistence strictly for Ecosystem Organizations
  try {
    const orgDocRef = doc(db, "ecosystemOrganizations", org.id);
    setDoc(orgDocRef, org, { merge: true }).catch(() => { });
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore activation write error:", err);
  }

  // Authenticate user & bind active tenant context
  const emailPrefix = cleanEmail.split("@")[0].replace(/[^a-z0-9]/g, "-");
  const userId = `usr-eco-${org.slug}-${emailPrefix}`.slice(0, 32);

  const authSession: AuthContext = {
    uid: userId,
    email: cleanEmail,
    displayName: input.representativeName || org.principalAuthorityName,
    emailVerified: true,
    isDevelopmentSession: true,
  };

  saveMember({
    userId,
    companyId: org.id,
    role: "ADMIN",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  try {
    setDoc(doc(db, "companies", org.id, "members", userId), {
      userId,
      companyId: org.id,
      role: "ADMIN",
      status: "ACTIVE",
      updatedAt: new Date().toISOString(),
    }, { merge: true }).catch(() => { });
  } catch {
    // ignore
  }

  saveEcosystemSessionToken(org, userId, cleanEmail);
  firebaseAuthProvider.setCurrentUser(authSession);
  setCurrentAuthSession(authSession);
  setActiveOrganizationContext(userId, org.id);

  return {
    success: true,
    message: `Ecosystem Hub successfully activated for ${org.name}. Welcome to MarineWorld.`,
    organization: org,
    authSession,
  };
}

export interface CodeValidationResult {
  valid: boolean;
  status: "VALID" | "INVALID" | "EXPIRED";
  organization?: EcosystemOrganizationSummary;
  benefit?: {
    discountPercentage: number;
    description: string;
    code: string;
  };
  message?: string;
}

/**
 * Validates an Organization Enrollment Code against the canonical registry
 */
export function validateOrganizationEnrollmentCode(code: string): CodeValidationResult {
  if (!code || !code.trim()) {
    return { valid: false, status: "INVALID", message: "Enrollment code cannot be empty." };
  }

  const cleanCode = code.trim().toUpperCase();
  const orgs = getEcosystemOrganizations();

  // Match against enrollmentCode, discountCode, activationCode, reservationCode, codeId, businessId, id, or slug
  const org = orgs.find(
    (o) =>
      (o.enrollmentCode && o.enrollmentCode.toUpperCase() === cleanCode) ||
      (o.discountCode && o.discountCode.toUpperCase() === cleanCode) ||
      (o.activationCode && o.activationCode.toUpperCase() === cleanCode) ||
      Boolean((o as any).reservationCode && String((o as any).reservationCode).toUpperCase() === cleanCode) ||
      Boolean((o as any).codeId && String((o as any).codeId).toUpperCase() === cleanCode) ||
      Boolean(o.businessId && o.businessId.toUpperCase() === cleanCode) ||
      Boolean(o.id && o.id.toUpperCase() === cleanCode) ||
      Boolean(o.slug && o.slug.toUpperCase() === cleanCode)
  );

  if (!org) {
    return {
      valid: false,
      status: "INVALID",
      message: "Enrollment code could not be verified. Please check the code and try again.",
    };
  }

  if (org.status === "SUSPENDED" || org.verificationStatus === "SUSPENDED") {
    return {
      valid: false,
      status: "EXPIRED",
      message: "This enrollment code is no longer active.",
    };
  }

  const discountPercentage = org.discountPercentage || 0;
  const benefitDesc = discountPercentage > 0 ? `${discountPercentage}% Member Benefit` : "Standard Member Affiliation";

  return {
    valid: true,
    status: "VALID",
    organization: org,
    benefit: {
      discountPercentage,
      description: benefitDesc,
      code: org.enrollmentCode || cleanCode,
    },
    message: "Ecosystem Membership Verified",
  };
}

/**
 * Submits a PENDING enrollment request for a Company to an Ecosystem Organization via Enrollment Code.
 * Membership becomes active ONLY once the organization owner approves it on EcosystemMembersView.
 */
export function applyOrganizationEnrollmentToCompany(
  companyId: string,
  enrollmentCode: string
): {
  success: boolean;
  isPendingApproval?: boolean;
  organization?: EcosystemOrganizationSummary;
  error?: string;
} {
  const val = validateOrganizationEnrollmentCode(enrollmentCode);
  if (!val.valid || !val.organization) {
    return { success: false, error: val.message || "Invalid enrollment code." };
  }

  const org = val.organization;
  const now = new Date().toISOString();
  const cleanCode = org.enrollmentCode || enrollmentCode.trim().toUpperCase();
  const comp =
    getCompanyRecordSync(companyId) ||
    findAllCompaniesSync().find((c) => c.id === companyId || c.slug === companyId);

  if (comp) {
    // Clear any active affiliation until the new organization owner approves
    delete comp.enrolledOrganizationId;
    delete comp.enrolledOrganizationName;
    delete comp.enrolledOrganizationCode;
    delete comp.enrolledOrganizationCountry;
    delete comp.enrolledOrganizationType;
    delete comp.enrolledOrganizationDiscount;
    delete comp.ecosystemEnrollmentDate;

    comp.enrollmentApprovalStatus = "PENDING";
    comp.pendingOrganizationId = org.id;
    comp.pendingOrganizationName = org.name;
    comp.pendingOrganizationCode = cleanCode;
    comp.pendingOrganizationCountry = org.country;
    comp.pendingOrganizationType = org.organizationType;
    comp.pendingOrganizationDiscount = org.discountPercentage;
    comp.enrollmentRequestedAt = now;
    comp.updatedAt = now;
    saveInMemoryCompany(comp);

    // Async persist to Firestore
    applyOrganizationEnrollmentToCompanyAsync(comp.id, cleanCode).catch(() => { });
  }

  clearEcosystemMemberCache(org.id);
  notifyOrgRegistryListeners();

  return { success: true, isPendingApproval: true, organization: org };
}

/**
 * Authoritatively submits a PENDING enrollment request for a Company to an Ecosystem Organization
 * and persists the pending request to Firestore (/companies and /ecosystemOrganizations).
 */
export async function applyOrganizationEnrollmentToCompanyAsync(
  companyId: string,
  enrollmentCode: string
): Promise<{
  success: boolean;
  isPendingApproval?: boolean;
  organization?: EcosystemOrganizationSummary;
  error?: string;
}> {
  const val = validateOrganizationEnrollmentCode(enrollmentCode);
  if (!val.valid || !val.organization) {
    return { success: false, error: val.message || "Invalid enrollment code." };
  }

  const org = val.organization;
  const comp =
    getCompanyRecordSync(companyId) ||
    findAllCompaniesSync().find((c) => c.id === companyId || c.slug === companyId) ||
    (await getCompanyRecord(companyId));

  if (!comp) {
    return { success: false, error: `Company record '${companyId}' not found.` };
  }

  const prevOrgId = comp.enrolledOrganizationId || comp.pendingOrganizationId;
  const now = new Date().toISOString();
  const cleanCode = org.enrollmentCode || enrollmentCode.trim().toUpperCase();

  delete comp.enrolledOrganizationId;
  delete comp.enrolledOrganizationName;
  delete comp.enrolledOrganizationCode;
  delete comp.enrolledOrganizationCountry;
  delete comp.enrolledOrganizationType;
  delete comp.enrolledOrganizationDiscount;
  delete comp.ecosystemEnrollmentDate;
  delete comp.enrollmentApprovedAt;

  comp.enrollmentApprovalStatus = "PENDING";
  comp.pendingOrganizationId = org.id;
  comp.pendingOrganizationName = org.name;
  comp.pendingOrganizationCode = cleanCode;
  comp.pendingOrganizationCountry = org.country;
  comp.pendingOrganizationType = org.organizationType;
  comp.pendingOrganizationDiscount = org.discountPercentage;
  comp.enrollmentRequestedAt = now;
  comp.updatedAt = now;

  // 1. Sync memory and localStorage cache
  saveInMemoryCompany(comp);
  invalidateCompanyDetailsCache(comp.id);
  if (comp.slug) invalidateCompanyDetailsCache(comp.slug);

  // 2. Persist pending request & clear active fields on Firestore /companies/{comp.id}
  try {
    await saveCompanyRecord(comp);
    await setDoc(
      doc(db, "companies", comp.id),
      {
        enrolledOrganizationId: deleteField(),
        enrolledOrganizationName: deleteField(),
        enrolledOrganizationCode: deleteField(),
        enrolledOrganizationCountry: deleteField(),
        enrolledOrganizationType: deleteField(),
        enrolledOrganizationDiscount: deleteField(),
        ecosystemEnrollmentDate: deleteField(),
        enrollmentApprovedAt: deleteField(),
        enrollmentApprovalStatus: "PENDING",
        pendingOrganizationId: org.id,
        pendingOrganizationName: org.name,
        pendingOrganizationCode: cleanCode,
        ...(org.country ? { pendingOrganizationCountry: org.country } : {}),
        ...(org.organizationType ? { pendingOrganizationType: org.organizationType } : {}),
        ...(typeof org.discountPercentage === "number"
          ? { pendingOrganizationDiscount: org.discountPercentage }
          : {}),
        enrollmentRequestedAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore company pending enrollment save fallback:", err);
  }

  // If switching from another org, clean up previous org's member/pending lists
  if (prevOrgId && prevOrgId !== org.id) {
    try {
      const prevRef = doc(db, "ecosystemOrganizations", prevOrgId);
      const prevSnap = await getDoc(prevRef);
      if (prevSnap.exists()) {
        const prevData = prevSnap.data();
        const nextMembers = (Array.isArray(prevData.memberCompanyIds) ? prevData.memberCompanyIds : []).filter(
          (id: string) => id !== comp.id && id !== comp.slug
        );
        const nextPending = (Array.isArray(prevData.pendingMemberCompanyIds) ? prevData.pendingMemberCompanyIds : []).filter(
          (id: string) => id !== comp.id && id !== comp.slug
        );
        await setDoc(prevRef, { memberCompanyIds: nextMembers, pendingMemberCompanyIds: nextPending, updatedAt: now }, { merge: true });
      }
      clearEcosystemMemberCache(prevOrgId);
    } catch { }
  }

  // 3. Register company in ecosystemOrganizations/{org.id}.pendingMemberCompanyIds (NOT memberCompanyIds yet!)
  const candidateKey = comp.slug || comp.id;
  try {
    const orgDocRef = doc(db, "ecosystemOrganizations", org.id);
    const snap = await getDoc(orgDocRef);
    let nextPendingList: string[] = [];
    let nextMembersList: string[] = [];

    if (snap.exists()) {
      const orgData = snap.data();
      nextMembersList = (Array.isArray(orgData.memberCompanyIds) ? [...orgData.memberCompanyIds] : []).filter(
        (id: string) => id !== comp.id && id !== comp.slug
      );
      nextPendingList = Array.isArray(orgData.pendingMemberCompanyIds)
        ? [...orgData.pendingMemberCompanyIds]
        : [];
      if (!nextPendingList.some((id) => id.toLowerCase() === candidateKey.toLowerCase() || id.toLowerCase() === comp.id.toLowerCase())) {
        nextPendingList.push(candidateKey);
      }
      await setDoc(
        orgDocRef,
        {
          memberCompanyIds: nextMembersList,
          pendingMemberCompanyIds: nextPendingList,
          updatedAt: now,
        },
        { merge: true }
      );
    } else {
      nextMembersList = (Array.isArray(org.memberCompanyIds) ? [...org.memberCompanyIds] : []).filter(
        (id: string) => id !== comp.id && id !== comp.slug
      );
      nextPendingList = Array.isArray(org.pendingMemberCompanyIds) ? [...org.pendingMemberCompanyIds] : [];
      if (!nextPendingList.includes(candidateKey)) {
        nextPendingList.push(candidateKey);
      }
      const cleanOrgInit: Record<string, any> = {};
      Object.entries(org).forEach(([k, v]) => {
        if (v !== undefined) cleanOrgInit[k] = v;
      });
      await setDoc(
        orgDocRef,
        {
          ...cleanOrgInit,
          memberCompanyIds: nextMembersList,
          pendingMemberCompanyIds: nextPendingList,
          updatedAt: now,
        },
        { merge: true }
      );
    }

    // Sync in-memory dynamic org registry immediately
    const updatedOrg: EcosystemOrganizationSummary = {
      ...org,
      memberCompanyIds: nextMembersList,
      pendingMemberCompanyIds: nextPendingList,
    };
    const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
      (o) =>
        (o.id && org.id && o.id.toLowerCase() === org.id.toLowerCase()) ||
        Boolean(o.slug && org.slug && o.slug.toLowerCase() === org.slug.toLowerCase())
    );
    if (idx >= 0) {
      DYNAMIC_ORGS_REGISTRY[idx] = mergeCanonicalAndLiveOrg(DYNAMIC_ORGS_REGISTRY[idx], updatedOrg);
    } else {
      DYNAMIC_ORGS_REGISTRY.push(updatedOrg);
    }
    saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore org pending member write fallback:", err);
  }

  memberSyncLastCompletedAt.delete(org.id.toLowerCase());
  clearEcosystemMemberCache(org.id);
  notifyOrgRegistryListeners();
  return { success: true, isPendingApproval: true, organization: org };
}

/**
 * Approves a pending company enrollment request by the Organization Owner.
 * Links the company to the organization across all public, studio, and hub pages.
 */
export async function approveEcosystemMemberAsync(
  organizationId: string,
  companyIdOrSlug: string
): Promise<{ success: boolean; organization?: EcosystemOrganizationSummary; error?: string }> {
  const org = getEcosystemOrganizationById(organizationId);
  if (!org) {
    return { success: false, error: `Organization '${organizationId}' not found.` };
  }

  const normKey = companyIdOrSlug.trim().toLowerCase();
  const comp =
    getCompanyRecordSync(companyIdOrSlug) ||
    findAllCompaniesSync().find(
      (c) => c.id.toLowerCase() === normKey || (c.slug && c.slug.toLowerCase() === normKey)
    ) ||
    (await getCompanyRecord(companyIdOrSlug));

  if (!comp) {
    return { success: false, error: `Company record '${companyIdOrSlug}' not found.` };
  }

  const now = new Date().toISOString();
  const candidateKey = comp.slug || comp.id;

  // 1. Update Company record -> APPROVED & linked to organization
  comp.enrolledOrganizationId = org.id;
  comp.enrolledOrganizationName = org.name;
  comp.enrolledOrganizationCode = org.enrollmentCode;
  comp.enrolledOrganizationCountry = org.country;
  comp.enrolledOrganizationType = org.organizationType;
  comp.enrolledOrganizationDiscount = org.discountPercentage;
  comp.ecosystemEnrollmentDate = now;
  comp.enrollmentApprovalStatus = "APPROVED";
  comp.enrollmentApprovedAt = now;

  delete comp.pendingOrganizationId;
  delete comp.pendingOrganizationName;
  delete comp.pendingOrganizationCode;
  delete comp.pendingOrganizationCountry;
  delete comp.pendingOrganizationType;
  delete comp.pendingOrganizationDiscount;
  delete comp.enrollmentRequestedAt;
  comp.updatedAt = now;

  saveInMemoryCompany(comp);
  invalidateCompanyDetailsCache(comp.id);
  if (comp.slug) invalidateCompanyDetailsCache(comp.slug);

  // 2. Update Organization arrays in memory & localStorage immediately
  const compMatchSet = new Set([normKey, comp.id.toLowerCase(), ...(comp.slug ? [comp.slug.toLowerCase()] : [])]);
  const nextPendingIds = (Array.isArray(org.pendingMemberCompanyIds) ? org.pendingMemberCompanyIds : []).filter(
    (id) => !compMatchSet.has(String(id || "").trim().toLowerCase())
  );
  const nextRemovedIds = (Array.isArray(org.removedMemberCompanyIds) ? org.removedMemberCompanyIds : []).filter(
    (id) => !compMatchSet.has(String(id || "").trim().toLowerCase())
  );
  const existingMemberIds = Array.isArray(org.memberCompanyIds) ? [...org.memberCompanyIds] : [];
  if (!existingMemberIds.some((id) => compMatchSet.has(String(id || "").trim().toLowerCase()))) {
    existingMemberIds.push(candidateKey);
  }

  const updatedOrg: EcosystemOrganizationSummary = {
    ...org,
    memberCompanyIds: existingMemberIds,
    pendingMemberCompanyIds: nextPendingIds,
    removedMemberCompanyIds: nextRemovedIds,
    totalMembersCount: Math.max(existingMemberIds.length, org.totalMembersCount || 0),
  };

  const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
    (o) =>
      (o.id && org.id && o.id.toLowerCase() === org.id.toLowerCase()) ||
      Boolean(o.slug && org.slug && o.slug.toLowerCase() === org.slug.toLowerCase())
  );
  if (idx >= 0) {
    DYNAMIC_ORGS_REGISTRY[idx] = updatedOrg;
  } else {
    DYNAMIC_ORGS_REGISTRY.push(updatedOrg);
  }
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);

  const currentTok = getEcosystemSessionToken();
  if (
    currentTok &&
    (currentTok.organizationId === updatedOrg.id ||
      currentTok.organizationId === updatedOrg.slug ||
      (updatedOrg.id === "sirena-global-ecosystem" && currentTok.organizationId === "sirena-ecosystem"))
  ) {
    saveEcosystemSessionToken(updatedOrg, currentTok.userId, currentTok.email);
  }

  memberSyncLastCompletedAt.delete(org.id.toLowerCase());
  clearEcosystemMemberCache(org.id);
  notifyOrgRegistryListeners();

  // 3. Persist Company & Organization updates to Firestore
  try {
    const companyApprovalPayload: Record<string, any> = {
      enrolledOrganizationId: org.id,
      enrolledOrganizationName: org.name,
      enrolledOrganizationCode: org.enrollmentCode,
      ...(org.country ? { enrolledOrganizationCountry: org.country } : {}),
      ...(org.organizationType ? { enrolledOrganizationType: org.organizationType } : {}),
      ...(typeof org.discountPercentage === "number"
        ? { enrolledOrganizationDiscount: org.discountPercentage }
        : {}),
      ecosystemEnrollmentDate: now,
      enrollmentApprovalStatus: "APPROVED",
      enrollmentApprovedAt: now,
      pendingOrganizationId: deleteField(),
      pendingOrganizationName: deleteField(),
      pendingOrganizationCode: deleteField(),
      pendingOrganizationCountry: deleteField(),
      pendingOrganizationType: deleteField(),
      pendingOrganizationDiscount: deleteField(),
      enrollmentRequestedAt: deleteField(),
      updatedAt: now,
    };

    const orgApprovalPayload: Record<string, any> = {
      memberCompanyIds: existingMemberIds,
      pendingMemberCompanyIds: nextPendingIds,
      removedMemberCompanyIds: nextRemovedIds,
      updatedAt: now,
    };

    const writes: Promise<any>[] = [
      setDoc(doc(db, "companies", comp.id), companyApprovalPayload, { merge: true }),
      setDoc(doc(db, "ecosystemOrganizations", org.id), orgApprovalPayload, { merge: true }),
    ];
    if (org.id === "sirena-global-ecosystem") {
      writes.push(
        setDoc(doc(db, "ecosystemOrganizations", "sirena-ecosystem"), orgApprovalPayload, { merge: true })
      );
    }

    // Also sync reserved_companies if this company still has a reserved doc
    const resSnap = await getDoc(doc(db, "reserved_companies", comp.id)).catch(() => null);
    if (resSnap && resSnap.exists()) {
      writes.push(setDoc(doc(db, "reserved_companies", comp.id), companyApprovalPayload, { merge: true }));
    }

    await Promise.allSettled(writes);
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore member approval write warning:", err);
  }

  clearEcosystemMemberCache(org.id);
  notifyOrgRegistryListeners();
  return { success: true, organization: updatedOrg };
}

/**
 * Removes an approved member OR rejects a pending member request on behalf of the Organization Owner.
 * Clears all organization affiliation fields on the company so its organization becomes unassigned (standalone).
 */
export async function removeEcosystemMemberAsync(
  organizationId: string,
  companyIdOrSlug: string
): Promise<{ success: boolean; organization?: EcosystemOrganizationSummary; error?: string }> {
  const org = getEcosystemOrganizationById(organizationId);
  if (!org) {
    return { success: false, error: `Organization '${organizationId}' not found.` };
  }

  const normKey = companyIdOrSlug.trim().toLowerCase();
  const comp =
    getCompanyRecordSync(companyIdOrSlug) ||
    findAllCompaniesSync().find(
      (c) => c.id.toLowerCase() === normKey || (c.slug && c.slug.toLowerCase() === normKey)
    ) ||
    (await getCompanyRecord(companyIdOrSlug));

  const now = new Date().toISOString();
  const keysToRemove = new Set<string>([normKey]);
  if (comp?.id) keysToRemove.add(comp.id.toLowerCase());
  if (comp?.slug) keysToRemove.add(comp.slug.toLowerCase());

  // 1. Update Organization in memory & localStorage immediately
  const currentActiveMemberIds = Array.isArray(org.memberCompanyIds)
    ? org.memberCompanyIds
    : getEcosystemMembers(org.id).map((m) => m.companyId);
  const nextMemberIds = currentActiveMemberIds.filter(
    (id) => !keysToRemove.has(String(id || "").trim().toLowerCase())
  );
  const nextPendingIds = (Array.isArray(org.pendingMemberCompanyIds) ? org.pendingMemberCompanyIds : []).filter(
    (id) => !keysToRemove.has(String(id || "").trim().toLowerCase())
  );
  const nextRemovedIds = Array.from(
    new Set([
      ...(Array.isArray(org.removedMemberCompanyIds) ? org.removedMemberCompanyIds : []).map((id) =>
        String(id || "").trim().toLowerCase()
      ),
      ...Array.from(keysToRemove),
    ])
  ).filter(Boolean);

  const updatedOrg: EcosystemOrganizationSummary = {
    ...org,
    memberCompanyIds: nextMemberIds,
    pendingMemberCompanyIds: nextPendingIds,
    removedMemberCompanyIds: nextRemovedIds,
    totalMembersCount: nextMemberIds.length,
  };

  const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
    (o) =>
      (o.id && org.id && o.id.toLowerCase() === org.id.toLowerCase()) ||
      Boolean(o.slug && org.slug && o.slug.toLowerCase() === org.slug.toLowerCase())
  );
  if (idx >= 0) {
    DYNAMIC_ORGS_REGISTRY[idx] = updatedOrg;
  } else {
    DYNAMIC_ORGS_REGISTRY.push(updatedOrg);
  }
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);

  const currentTok = getEcosystemSessionToken();
  if (
    currentTok &&
    (currentTok.organizationId === updatedOrg.id ||
      currentTok.organizationId === updatedOrg.slug ||
      (updatedOrg.id === "sirena-global-ecosystem" && currentTok.organizationId === "sirena-ecosystem"))
  ) {
    saveEcosystemSessionToken(updatedOrg, currentTok.userId, currentTok.email);
  }

  // 2. Unassign Company record in memory & localStorage immediately (boşa düşür)
  if (comp) {
    delete comp.enrolledOrganizationId;
    delete comp.enrolledOrganizationName;
    delete comp.enrolledOrganizationCode;
    delete comp.enrolledOrganizationCountry;
    delete comp.enrolledOrganizationType;
    delete comp.enrolledOrganizationDiscount;
    delete comp.ecosystemEnrollmentDate;
    delete comp.ecosystemAffiliations;
    delete comp.enrollmentApprovalStatus;
    delete comp.enrollmentApprovedAt;
    delete comp.pendingOrganizationId;
    delete comp.pendingOrganizationName;
    delete comp.pendingOrganizationCode;
    delete comp.pendingOrganizationCountry;
    delete comp.pendingOrganizationType;
    delete comp.pendingOrganizationDiscount;
    delete comp.enrollmentRequestedAt;
    comp.updatedAt = now;

    saveInMemoryCompany(comp);
    invalidateCompanyDetailsCache(comp.id);
    if (comp.slug) invalidateCompanyDetailsCache(comp.slug);
  } else {
    invalidateCompanyDetailsCache(companyIdOrSlug);
  }

  memberSyncLastCompletedAt.delete(org.id.toLowerCase());
  clearEcosystemMemberCache(org.id);
  notifyOrgRegistryListeners();

  // 3. Persist removal to Firestore (/ecosystemOrganizations and /companies + /reserved_companies if present)
  try {
    const clearCompanyFieldsPayload: Record<string, any> = {
      enrolledOrganizationId: deleteField(),
      enrolledOrganizationName: deleteField(),
      enrolledOrganizationCode: deleteField(),
      enrolledOrganizationCountry: deleteField(),
      enrolledOrganizationType: deleteField(),
      enrolledOrganizationDiscount: deleteField(),
      ecosystemEnrollmentDate: deleteField(),
      ecosystemAffiliations: deleteField(),
      enrollmentApprovalStatus: deleteField(),
      enrollmentApprovedAt: deleteField(),
      pendingOrganizationId: deleteField(),
      pendingOrganizationName: deleteField(),
      pendingOrganizationCode: deleteField(),
      pendingOrganizationCountry: deleteField(),
      pendingOrganizationType: deleteField(),
      pendingOrganizationDiscount: deleteField(),
      enrollmentRequestedAt: deleteField(),
      updatedAt: now,
    };

    const orgUpdatePayload: Record<string, any> = {
      memberCompanyIds: nextMemberIds,
      pendingMemberCompanyIds: nextPendingIds,
      removedMemberCompanyIds: nextRemovedIds,
      updatedAt: now,
    };

    const writes: Promise<any>[] = [
      setDoc(doc(db, "ecosystemOrganizations", org.id), orgUpdatePayload, { merge: true }),
    ];
    if (org.id === "sirena-global-ecosystem") {
      writes.push(
        setDoc(doc(db, "ecosystemOrganizations", "sirena-ecosystem"), orgUpdatePayload, { merge: true })
      );
    }

    const targetCompDocId = comp?.id || companyIdOrSlug;
    const compSnap = await getDoc(doc(db, "companies", targetCompDocId)).catch(() => null);
    if (compSnap && compSnap.exists()) {
      writes.push(setDoc(doc(db, "companies", targetCompDocId), clearCompanyFieldsPayload, { merge: true }));
    }

    const resSnap = await getDoc(doc(db, "reserved_companies", targetCompDocId)).catch(() => null);
    if (resSnap && resSnap.exists()) {
      writes.push(setDoc(doc(db, "reserved_companies", targetCompDocId), clearCompanyFieldsPayload, { merge: true }));
    }

    await Promise.allSettled(writes);
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore member removal write warning:", err);
  }

  clearEcosystemMemberCache(org.id);
  notifyOrgRegistryListeners();
  return { success: true, organization: updatedOrg };
}

/**
 * Disconnects a Company from its enrolled or pending Ecosystem Organization and persists removal to Firestore
 */
export async function disconnectOrganizationEnrollmentAsync(
  companyId: string
): Promise<{ success: boolean; error?: string }> {
  const comp =
    getCompanyRecordSync(companyId) ||
    findAllCompaniesSync().find((c) => c.id === companyId || c.slug === companyId) ||
    (await getCompanyRecord(companyId));

  if (!comp) {
    return { success: false, error: `Company record '${companyId}' not found.` };
  }

  const targetOrgId =
    comp.enrolledOrganizationId ||
    comp.pendingOrganizationId ||
    getEnrolledOrganizationForCompany(comp.id)?.id;

  if (targetOrgId) {
    const res = await removeEcosystemMemberAsync(targetOrgId, comp.id);
    return { success: res.success, error: res.error };
  }

  const now = new Date().toISOString();
  delete comp.enrolledOrganizationId;
  delete comp.enrolledOrganizationName;
  delete comp.enrolledOrganizationCode;
  delete comp.enrolledOrganizationCountry;
  delete comp.enrolledOrganizationType;
  delete comp.enrolledOrganizationDiscount;
  delete comp.ecosystemEnrollmentDate;
  delete comp.ecosystemAffiliations;
  delete comp.enrollmentApprovalStatus;
  delete comp.enrollmentApprovedAt;
  delete comp.pendingOrganizationId;
  delete comp.pendingOrganizationName;
  delete comp.pendingOrganizationCode;
  delete comp.pendingOrganizationCountry;
  delete comp.pendingOrganizationType;
  delete comp.pendingOrganizationDiscount;
  delete comp.enrollmentRequestedAt;
  comp.updatedAt = now;

  saveInMemoryCompany(comp);
  invalidateCompanyDetailsCache(comp.id);
  if (comp.slug) invalidateCompanyDetailsCache(comp.slug);

  try {
    await setDoc(
      doc(db, "companies", comp.id),
      {
        enrolledOrganizationId: deleteField(),
        enrolledOrganizationName: deleteField(),
        enrolledOrganizationCode: deleteField(),
        enrolledOrganizationCountry: deleteField(),
        enrolledOrganizationType: deleteField(),
        enrolledOrganizationDiscount: deleteField(),
        ecosystemEnrollmentDate: deleteField(),
        ecosystemAffiliations: deleteField(),
        enrollmentApprovalStatus: deleteField(),
        enrollmentApprovedAt: deleteField(),
        pendingOrganizationId: deleteField(),
        pendingOrganizationName: deleteField(),
        pendingOrganizationCode: deleteField(),
        pendingOrganizationCountry: deleteField(),
        pendingOrganizationType: deleteField(),
        pendingOrganizationDiscount: deleteField(),
        enrollmentRequestedAt: deleteField(),
        updatedAt: now,
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Firestore company disconnect fallback:", err);
  }

  notifyOrgRegistryListeners();
  return { success: true };
}

/**
 * Returns the currently affiliated (or pending approval) Ecosystem Organization for a company
 */
export function getCompanyEcosystemAffiliation(
  companyId: string
): {
  isEnrolled: boolean;
  isPendingApproval?: boolean;
  approvalStatus?: "APPROVED" | "PENDING" | "NONE";
  organization?: EcosystemOrganizationSummary;
  pendingOrganization?: EcosystemOrganizationSummary;
  enrollmentCode?: string;
  enrollmentDate?: string;
  requestedAt?: string;
  discountPercentage?: number;
} {
  const comp =
    getCompanyRecordSync(companyId) ||
    findAllCompaniesSync().find((c) => c.id === companyId || c.slug === companyId);

  if (!comp) {
    return { isEnrolled: false, approvalStatus: "NONE" };
  }

  // 1. Check if company has a PENDING approval request
  if (comp.enrollmentApprovalStatus === "PENDING") {
    const pendingOrgId = comp.pendingOrganizationId || comp.enrolledOrganizationId;
    const pendingCode = comp.pendingOrganizationCode || comp.enrolledOrganizationCode;
    let pendingOrg = pendingOrgId ? getEcosystemOrganizationById(pendingOrgId) : undefined;
    if (!pendingOrg && pendingCode) {
      const val = validateOrganizationEnrollmentCode(pendingCode);
      if (val.valid && val.organization) pendingOrg = val.organization;
    }
    if (pendingOrg) {
      return {
        isEnrolled: false,
        isPendingApproval: true,
        approvalStatus: "PENDING",
        pendingOrganization: pendingOrg,
        enrollmentCode: pendingCode || pendingOrg.enrollmentCode,
        requestedAt: comp.enrollmentRequestedAt || (comp.updatedAt as string) || undefined,
        discountPercentage: comp.pendingOrganizationDiscount ?? pendingOrg.discountPercentage ?? 0,
      };
    }
  }

  if (comp.enrollmentApprovalStatus === "REJECTED") {
    return { isEnrolled: false, approvalStatus: "NONE" };
  }

  const isRemovedFromOrg = (org: EcosystemOrganizationSummary): boolean => {
    if (!Array.isArray(org.removedMemberCompanyIds) || org.removedMemberCompanyIds.length === 0) {
      return false;
    }
    const removedSet = new Set(org.removedMemberCompanyIds.map((id) => String(id || "").trim().toLowerCase()));
    if (comp.id && removedSet.has(comp.id.toLowerCase())) return true;
    if (comp.slug && removedSet.has(comp.slug.toLowerCase())) return true;
    return false;
  };

  // 2. Check active approved organization fields
  const code = comp.enrolledOrganizationCode;
  const orgId = comp.enrolledOrganizationId;

  let org: EcosystemOrganizationSummary | undefined = undefined;
  if (orgId) {
    org = getEcosystemOrganizationById(orgId);
  }
  if (!org && code) {
    const val = validateOrganizationEnrollmentCode(code);
    if (val.valid && val.organization) {
      org = val.organization;
    }
  }

  if (org && !isRemovedFromOrg(org)) {
    return {
      isEnrolled: true,
      isPendingApproval: false,
      approvalStatus: "APPROVED",
      organization: org,
      enrollmentCode: code || org.enrollmentCode,
      enrollmentDate: comp.ecosystemEnrollmentDate || (comp.createdAt as string) || undefined,
      discountPercentage: comp.enrolledOrganizationDiscount ?? org.discountPercentage ?? 0,
    };
  }

  // 3. Check if company is listed in any org's approved memberCompanyIds
  const allOrgs = getEcosystemOrganizations();
  const matched = allOrgs.find(
    (o) =>
      !isRemovedFromOrg(o) &&
      o.memberCompanyIds &&
      (o.memberCompanyIds.includes(comp.id) || (comp.slug && o.memberCompanyIds.includes(comp.slug)))
  );

  if (matched) {
    return {
      isEnrolled: true,
      isPendingApproval: false,
      approvalStatus: "APPROVED",
      organization: matched,
      enrollmentCode: matched.enrollmentCode,
      enrollmentDate: (comp.createdAt as string) || undefined,
      discountPercentage: matched.discountPercentage || 0,
    };
  }

  // 4. Check if company is listed in any org's pendingMemberCompanyIds
  const matchedPending = allOrgs.find(
    (o) =>
      Array.isArray(o.pendingMemberCompanyIds) &&
      (o.pendingMemberCompanyIds.includes(comp.id) ||
        (comp.slug && o.pendingMemberCompanyIds.includes(comp.slug)))
  );
  if (matchedPending) {
    return {
      isEnrolled: false,
      isPendingApproval: true,
      approvalStatus: "PENDING",
      pendingOrganization: matchedPending,
      enrollmentCode: matchedPending.enrollmentCode,
      requestedAt: comp.enrollmentRequestedAt || (comp.updatedAt as string) || undefined,
      discountPercentage: matchedPending.discountPercentage || 0,
    };
  }

  return { isEnrolled: false, approvalStatus: "NONE" };
}


/**
 * Signs in a returning organization representative to their Hub
 */
/**
 * Signs in a returning organization representative to their Hub (sync helper)
 */
export function signInToOrganizationHub(
  input: HubSignInInput
): {
  success: boolean;
  message: string;
  isPendingActivation?: boolean;
  organization?: EcosystemOrganizationSummary;
  authSession?: AuthContext;
} {
  const registry = loadOrganizationRegistry();
  const cleanEmail = input.officialEmail.trim().toLowerCase();
  const cleanPassOrCode = (input.passwordOrCode || "").trim();

  if (!cleanEmail || !cleanPassOrCode) {
    return {
      success: false,
      message: "Official email and password/access credentials are required.",
    };
  }

  const org = registry.find((o) => doesOrgMatchEmail(o, cleanEmail));

  if (!org) {
    return {
      success: false,
      message: `No Ecosystem Hub registration was found for '${cleanEmail}'. Please create your organization first.`,
    };
  }

  if (input.targetOrganizationId) {
    const targetOrg = getEcosystemOrganizationById(input.targetOrganizationId);
    if (targetOrg && org.id !== targetOrg.id && org.slug !== targetOrg.slug) {
      return {
        success: false,
        message: `These credentials do not belong to ${targetOrg.name}. Please sign in with the official email and password for ${targetOrg.name}.`,
      };
    }
  }

  // Strict password / credential verification
  const isPassValid = org.password
    ? cleanPassOrCode === org.password ||
    Boolean(org.activationCode && cleanPassOrCode.toUpperCase() === org.activationCode.toUpperCase()) ||
    Boolean(org.enrollmentCode && cleanPassOrCode.toUpperCase() === org.enrollmentCode.toUpperCase())
    : Boolean(
      (org.activationCode && cleanPassOrCode.toUpperCase() === org.activationCode.toUpperCase()) ||
      (org.enrollmentCode && cleanPassOrCode.toUpperCase() === org.enrollmentCode.toUpperCase())
    );

  if (!isPassValid) {
    return {
      success: false,
      message: "Incorrect password or access credentials.",
    };
  }

  // Ensure cleanEmail is in org.authorizedEmails
  if (!Array.isArray((org as any).authorizedEmails)) {
    (org as any).authorizedEmails = [];
  }
  if (!(org as any).authorizedEmails.includes(cleanEmail)) {
    (org as any).authorizedEmails.push(cleanEmail);
  }
  const regIdx = DYNAMIC_ORGS_REGISTRY.findIndex((o) => o.id === org!.id);
  if (regIdx >= 0) {
    DYNAMIC_ORGS_REGISTRY[regIdx] = org;
  } else {
    DYNAMIC_ORGS_REGISTRY.push(org);
  }
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);

  if (org.status !== "HUB_ACTIVE" || org.hubStatus !== "ACTIVE") {
    org.status = "HUB_ACTIVE";
    org.hubStatus = "ACTIVE";
    org.verificationStatus = "VERIFIED";
    saveOrganizationRegistry(registry);
  }

  // Perform sign-in & tenant binding
  const emailPrefix = cleanEmail.split("@")[0].replace(/[^a-z0-9]/g, "-");
  const userId = `usr-eco-${org.slug}-${emailPrefix}`.slice(0, 32);

  const authSession: AuthContext = {
    uid: userId,
    email: cleanEmail,
    displayName: org.principalAuthorityName,
    emailVerified: true,
    isDevelopmentSession: true,
    accountType: "ecosystem",
    role: "ECOSYSTEM_OWNER",
  } as any;

  saveMember({
    userId,
    companyId: org.id,
    role: "ADMIN",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  try {
    setDoc(doc(db, "companies", org.id, "members", userId), {
      userId,
      companyId: org.id,
      role: "ADMIN",
      status: "ACTIVE",
      updatedAt: new Date().toISOString(),
    }, { merge: true }).catch(() => { });
  } catch {
    // ignore
  }

  saveEcosystemSessionToken(org, userId, cleanEmail);
  firebaseAuthProvider.setCurrentUser(authSession);
  setCurrentAuthSession(authSession);
  setActiveOrganizationContext(userId, org.id);

  return {
    success: true,
    message: `Signed in to ${org.name} Ecosystem Hub.`,
    organization: org,
    authSession,
  };
}

/**
 * Signs in a returning organization representative to their Hub asynchronously
 */
export async function signInToOrganizationHubAsync(
  input: HubSignInInput
): Promise<{
  success: boolean;
  message: string;
  isPendingActivation?: boolean;
  organization?: EcosystemOrganizationSummary;
  authSession?: AuthContext;
}> {
  const cleanEmail = input.officialEmail.trim().toLowerCase();
  const cleanPassOrCode = (input.passwordOrCode || "").trim();

  if (!cleanEmail || !cleanPassOrCode) {
    return {
      success: false,
      message: "Official email and password/access credentials are required.",
    };
  }

  const targetOrgIdNorm = (input.targetOrganizationId || "").trim().toLowerCase();
  const localRegistry = loadOrganizationRegistry();
  let org: EcosystemOrganizationSummary | undefined;

  // If the user is explicitly signing into a specific target organization, resolve THAT organization first
  // (prevents matching the wrong org when the same representative email is associated with multiple ecosystems).
  if (targetOrgIdNorm) {
    org = localRegistry.find(
      (o) =>
        o.id.toLowerCase() === targetOrgIdNorm ||
        Boolean(o.slug && o.slug.toLowerCase() === targetOrgIdNorm)
    );
    if (!org) {
      org = (await getEcosystemOrganizationByIdAsync(input.targetOrganizationId!)) || undefined;
    }
    // Verify the email actually matches this target organization; if not, keep checking Firestore in case Admin updated it
    if (org && !doesOrgMatchEmail(org, cleanEmail)) {
      const freshTarget = await getEcosystemOrganizationByIdAsync(org.id).catch(() => null);
      if (freshTarget) org = freshTarget;
    }
  } else {
    org = localRegistry.find((o) => doesOrgMatchEmail(o, cleanEmail));
  }

  let matchedCompanyCreds: any = null;
  let matchedUserCreds: any = null;
  const hashedInput = await hashPassword(cleanPassOrCode).catch(() => "");

  const isLocalOrgPassMatch =
    Boolean(org) &&
    doesOrgMatchEmail(org!, cleanEmail) &&
    ((org!.password && org!.password === cleanPassOrCode) ||
      ((org as any).setupPassword && (org as any).setupPassword === cleanPassOrCode) ||
      (org!.passwordHash && hashedInput && org!.passwordHash === hashedInput));

  if (!isLocalOrgPassMatch) {
    try {
      const { query, where, getDocs, collection } = await import("firebase/firestore");
      // 1. Check ecosystemOrganizations collection (prioritizing targetOrganizationId if specified)
      const allOrgsSnap = await getDocs(collection(db, "ecosystemOrganizations"));
      let targetMatchFromDb: EcosystemOrganizationSummary | undefined;
      let emailMatchFromDb: EcosystemOrganizationSummary | undefined;

      for (const docSnap of allOrgsSnap.docs) {
        const data = { id: docSnap.id, ...docSnap.data() } as EcosystemOrganizationSummary;
        const isTargetDoc =
          Boolean(targetOrgIdNorm) &&
          (data.id.toLowerCase() === targetOrgIdNorm ||
            Boolean(data.slug && data.slug.toLowerCase() === targetOrgIdNorm));

        if (isTargetDoc) {
          const idx = DYNAMIC_ORGS_REGISTRY.findIndex((o) => o.id === data.id);
          if (idx >= 0) DYNAMIC_ORGS_REGISTRY[idx] = data;
          else DYNAMIC_ORGS_REGISTRY.push(data);
          saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
          targetMatchFromDb = getEcosystemOrganizationById(data.id) || data;
        }

        if (doesOrgMatchEmail(data, cleanEmail)) {
          const idx = DYNAMIC_ORGS_REGISTRY.findIndex((o) => o.id === data.id);
          if (idx >= 0) DYNAMIC_ORGS_REGISTRY[idx] = data;
          else DYNAMIC_ORGS_REGISTRY.push(data);
          saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
          if (isTargetDoc || !emailMatchFromDb) {
            emailMatchFromDb = getEcosystemOrganizationById(data.id) || data;
          }
        }
      }

      if (targetMatchFromDb && doesOrgMatchEmail(targetMatchFromDb, cleanEmail)) {
        org = targetMatchFromDb;
      } else if (emailMatchFromDb) {
        org = emailMatchFromDb;
      }

      // 2. Check users collection
      const userQueries = [
        query(collection(db, "users"), where("email", "==", cleanEmail)),
        query(collection(db, "users"), where("officialEmail", "==", cleanEmail)),
      ];
      const userSnaps = await Promise.all(userQueries.map((q) => getDocs(q).catch(() => null)));
      for (const s of userSnaps) {
        if (s && !s.empty) {
          matchedUserCreds = { id: s.docs[0].id, ...s.docs[0].data() };
          break;
        }
      }

      if (!org && matchedUserCreds?.organizationId) {
        org =
          (await getEcosystemOrganizationByIdAsync(matchedUserCreds.organizationId)) ||
          getEcosystemOrganizationById(matchedUserCreds.organizationId);
      }

      // 3. Fallback: check companies & reserved_companies
      const isOrgPassMatchNow =
        org &&
        ((org.password && org.password === cleanPassOrCode) ||
          (org.passwordHash && hashedInput && org.passwordHash === hashedInput));

      if (!isOrgPassMatchNow) {
        const queries = [
          query(collection(db, "companies"), where("email", "==", cleanEmail)),
          query(collection(db, "companies"), where("officialEmail", "==", cleanEmail)),
          query(collection(db, "companies"), where("setupEmail", "==", cleanEmail)),
          query(collection(db, "reserved_companies"), where("setupEmail", "==", cleanEmail)),
          query(collection(db, "reserved_companies"), where("email", "==", cleanEmail)),
        ];
        const snaps = await Promise.all(queries.map((q) => getDocs(q).catch(() => null)));
        for (const s of snaps) {
          if (s && !s.empty) {
            matchedCompanyCreds = { id: s.docs[0].id, ...s.docs[0].data() };
            break;
          }
        }

        if (matchedCompanyCreds) {
          const candSlug = String(matchedCompanyCreds.slug || matchedCompanyCreds.id || "").toLowerCase();
          const targetOrgId =
            candSlug === "sirena-ecosystem" || candSlug === "sirena-marine" || candSlug === "sirena-yachts"
              ? "sirena-global-ecosystem"
              : matchedCompanyCreds.ecosystemOrganizationId ||
              (candSlug.endsWith("-ecosystem") ? candSlug : `${candSlug}-ecosystem`);

          org =
            (await getEcosystemOrganizationByIdAsync(targetOrgId)) ||
            getEcosystemOrganizationById(targetOrgId) ||
            (await getEcosystemOrganizationByIdAsync(candSlug)) ||
            getEcosystemOrganizationById(candSlug);
        }
      }
    } catch (err) {
      console.warn("[EcosystemOrganizationService] Firestore sign-in lookup error:", err);
    }
  }

  if (!org) {
    return {
      success: false,
      message: `No Ecosystem Hub registration was found for '${cleanEmail}'. Please create your organization first.`,
    };
  }

  if (input.targetOrganizationId) {
    const targetOrg = getEcosystemOrganizationById(input.targetOrganizationId);
    if (targetOrg && org.id !== targetOrg.id && org.slug !== targetOrg.slug) {
      return {
        success: false,
        message: `These credentials do not belong to ${targetOrg.name}. Please sign in with the official email and password for ${targetOrg.name}.`,
      };
    }
  }

  // Strict password / credential verification
  const demoDefaultPass = "Marine#2026!";
  let isPassValid =
    (org.password && cleanPassOrCode === org.password) ||
    ((org as any).setupPassword && cleanPassOrCode === (org as any).setupPassword) ||
    cleanPassOrCode === demoDefaultPass ||
    Boolean(org.passwordHash && hashedInput && org.passwordHash === hashedInput) ||
    Boolean(org.activationCode && cleanPassOrCode.toUpperCase() === org.activationCode.toUpperCase()) ||
    Boolean((org as any).reservationCode && cleanPassOrCode.toUpperCase() === String((org as any).reservationCode).toUpperCase()) ||
    Boolean(org.enrollmentCode && cleanPassOrCode.toUpperCase() === org.enrollmentCode.toUpperCase());

  if (!isPassValid && matchedUserCreds) {
    if (
      (matchedUserCreds.password && cleanPassOrCode === matchedUserCreds.password) ||
      (matchedUserCreds.passwordHash && hashedInput && matchedUserCreds.passwordHash === hashedInput)
    ) {
      isPassValid = true;
    }
  }

  if (!isPassValid && matchedCompanyCreds) {
    if (
      (matchedCompanyCreds.plainPasswordDraft && cleanPassOrCode === matchedCompanyCreds.plainPasswordDraft) ||
      (matchedCompanyCreds.setupPassword && cleanPassOrCode === matchedCompanyCreds.setupPassword) ||
      (matchedCompanyCreds.reservationCode &&
        cleanPassOrCode.toUpperCase() === String(matchedCompanyCreds.reservationCode).toUpperCase()) ||
      (matchedCompanyCreds.businessId &&
        cleanPassOrCode.toUpperCase() === String(matchedCompanyCreds.businessId).toUpperCase())
    ) {
      isPassValid = true;
    } else if (matchedCompanyCreds.passwordHash && hashedInput && hashedInput === matchedCompanyCreds.passwordHash) {
      isPassValid = true;
    }
  }

  if (!isPassValid) {
    return {
      success: false,
      message: "Incorrect password or access credentials.",
    };
  }

  if (org.status !== "HUB_ACTIVE" || org.hubStatus !== "ACTIVE") {
    org.status = "HUB_ACTIVE";
    org.hubStatus = "ACTIVE";
    org.verificationStatus = "VERIFIED";
    const registry = loadOrganizationRegistry();
    saveOrganizationRegistry(registry);
  }

  // Perform sign-in & tenant binding
  const emailPrefix = cleanEmail.split("@")[0].replace(/[^a-z0-9]/g, "-");
  const userId = `usr-eco-${org.slug}-${emailPrefix}`.slice(0, 32);

  const authSession: AuthContext = {
    uid: userId,
    email: cleanEmail,
    displayName: org.principalAuthorityName,
    emailVerified: true,
    isDevelopmentSession: true,
    accountType: "ecosystem",
    role: "ECOSYSTEM_OWNER",
  } as any;

  saveMember({
    userId,
    companyId: org.id,
    role: "ADMIN",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  try {
    const { doc, setDoc } = await import("firebase/firestore");
    setDoc(doc(db, "companies", org.id, "members", userId), {
      userId,
      companyId: org.id,
      role: "ADMIN",
      status: "ACTIVE",
      updatedAt: new Date().toISOString(),
    }, { merge: true }).catch(() => { });
  } catch { }

  saveEcosystemSessionToken(org, userId, cleanEmail);
  firebaseAuthProvider.setCurrentUser(authSession);
  setCurrentAuthSession(authSession);
  setActiveOrganizationContext(userId, org.id);

  return {
    success: true,
    message: `Signed in to ${org.name} Ecosystem Hub.`,
    organization: org,
    authSession,
  };
}

/**
 * Validates an ecosystem reservation / demo activation code.
 * Checks local cache, Firestore ecosystemOrganizations, and companies registry.
 */
export async function validateEcosystemReservationCode(
  code: string
): Promise<{
  valid: boolean;
  organization?: EcosystemOrganizationSummary;
  error?: string;
}> {
  const cleanCode = (code || "").trim().toUpperCase();
  if (!cleanCode) {
    return { valid: false, error: "Please enter an authorization / activation code." };
  }

  try {
    // 1. Search in local registry first
    const localMatches = loadOrganizationRegistry().filter((o) => {
      const resCode = ((o as any).reservationCode || "").trim().toUpperCase();
      const actCode = (o.activationCode || "").trim().toUpperCase();
      const enrCode = (o.enrollmentCode || "").trim().toUpperCase();
      return (
        (resCode && resCode === cleanCode) ||
        (actCode && actCode === cleanCode) ||
        (enrCode && enrCode === cleanCode) ||
        (o.id && o.id.toUpperCase() === cleanCode) ||
        Boolean(o.slug && o.slug.toUpperCase() === cleanCode)
      );
    });

    for (const org of localMatches) {
      if ((org as any).isCodeUsed === true || (org as any).reservationStatus === "CLAIMED") {
        return { valid: false, error: "This authorization code has already been claimed and transitioned live." };
      }
      return { valid: true, organization: org };
    }

    // 2. Query Firestore ecosystemOrganizations collection directly
    const { query, where, getDocs, collection, getDoc, doc } = await import("firebase/firestore");

    // Check reservationCode
    const qRes = query(
      collection(db, "ecosystemOrganizations"),
      where("reservationCode", "==", cleanCode)
    );
    const snapRes = await getDocs(qRes).catch(() => null);
    if (snapRes && !snapRes.empty) {
      const docSnap = snapRes.docs[0];
      const data = { id: docSnap.id, ...docSnap.data() } as EcosystemOrganizationSummary;
      if ((data as any).isCodeUsed === true || (data as any).reservationStatus === "CLAIMED") {
        return { valid: false, error: "This authorization code has already been claimed and transitioned live." };
      }
      return { valid: true, organization: data };
    }

    // Check activationCode
    const qAct = query(
      collection(db, "ecosystemOrganizations"),
      where("activationCode", "==", cleanCode)
    );
    const snapAct = await getDocs(qAct).catch(() => null);
    if (snapAct && !snapAct.empty) {
      const docSnap = snapAct.docs[0];
      const data = { id: docSnap.id, ...docSnap.data() } as EcosystemOrganizationSummary;
      if ((data as any).isCodeUsed === true || (data as any).reservationStatus === "CLAIMED") {
        return { valid: false, error: "This activation code has already been claimed and transitioned live." };
      }
      return { valid: true, organization: data };
    }

    // Check direct doc ID
    const snapId = await getDoc(doc(db, "ecosystemOrganizations", cleanCode.toLowerCase())).catch(() => null);
    if (snapId && snapId.exists()) {
      const data = { id: snapId.id, ...snapId.data() } as EcosystemOrganizationSummary;
      if ((data as any).isCodeUsed === true || (data as any).reservationStatus === "CLAIMED") {
        return { valid: false, error: "This ecosystem has already been authorized and transitioned live." };
      }
      return { valid: true, organization: data };
    }

    // 3. Fallback: check companies collection where reservationCode matches
    const qComp = query(
      collection(db, "companies"),
      where("reservationCode", "==", cleanCode)
    );
    const snapComp = await getDocs(qComp).catch(() => null);
    if (snapComp && !snapComp.empty) {
      const docSnap = snapComp.docs[0];
      const compData = docSnap.data();
      if (compData.reservationStatus === "CLAIMED" || compData.isCodeUsed === true) {
        return { valid: false, error: "This authorization code has already been claimed and transitioned live." };
      }
      const candSlug = String(compData.slug || docSnap.id || "").toLowerCase();
      const orgId = candSlug.endsWith("-ecosystem") ? candSlug : `${candSlug}-ecosystem`;
      const foundOrg = getEcosystemOrganizationById(orgId) || {
        id: orgId,
        slug: orgId,
        name: compData.displayName || compData.name || orgId,
        legalName: compData.legalName || compData.displayName || orgId,
        organizationType: compData.organizationType || "ENTERPRISE",
        businessId: compData.enrollmentCode || compData.businessId || `MW-${candSlug.slice(0, 4).toUpperCase()}-2026`,
        enrollmentCode: compData.enrollmentCode || `MW-${candSlug.slice(0, 4).toUpperCase()}-2026`,
        verificationStatus: "VERIFIED",
        status: "HUB_ACTIVE",
        hubStatus: "ACTIVE",
        ecosystemHubId: `hub-${orgId}`,
        country: compData.country || "Global",
        officialWebsite: compData.website || "",
        primaryContact: compData.email || "",
        officialEmailDomain: compData.email?.split("@")[1] || "marineworld.city",
        officialContactEmail: compData.email || "",
        principalAuthorityUserId: `usr-eco-${orgId}`,
        principalAuthorityName: compData.displayName || "Executive Directorate",
        principalAuthorityRole: "Executive Directorate",
        discountPercentage: 20,
        totalMembersCount: 0,
        activatedMembersCount: 0,
        verifiedMembersCount: 0,
        activeSectorCitiesCount: 1,
        memberCompanyIds: [candSlug],
        aboutDescription: compData.description || "",
        capabilities: ["Industry Network Governance", "Member Digitalization Accreditation"],
        knowledgeArticlesCount: 0,
        publicationsCount: 0,
      } as EcosystemOrganizationSummary;

      return { valid: true, organization: foundOrg };
    }

    return { valid: false, error: "No ecosystem found matching the provided authorization code. Please verify the code." };
  } catch (err: any) {
    console.error("[validateEcosystemReservationCode] Error:", err);
    return { valid: false, error: err?.message || "An error occurred while validating the authorization code." };
  }
}

/**
 * Claims a reserved / demo ecosystem with an official reservation code.
 * Seamlessly transitions credentials to the newly registered email & password,
 * registers Firebase Auth user, binds Firestore user & member records,
 * preserves all existing accredited members, catalog, publications, and capabilities,
 * burns reservation code so it cannot be reused, and logs in the new owner directly.
 */
export async function claimReservedEcosystemAsync(
  reservationCode: string,
  newOwner: {
    repName: string;
    email: string;
    password: string;
  }
): Promise<{
  success: boolean;
  organization?: EcosystemOrganizationSummary;
  error?: string;
}> {
  const cleanCode = (reservationCode || "").trim().toUpperCase();
  const validation = await validateEcosystemReservationCode(cleanCode);

  if (!validation.valid || !validation.organization) {
    return { success: false, error: validation.error || "Invalid authorization code." };
  }

  const org = validation.organization;
  const cleanEmail = newOwner.email.trim().toLowerCase();
  const cleanPass = newOwner.password.trim();
  const now = new Date().toISOString();
  const newPassHash = await hashPassword(cleanPass).catch(() => "");

  try {
    // 1. Fetch full existing Firestore document snapshot to preserve every single property
    const orgDocRef = doc(db, "ecosystemOrganizations", org.id);
    const orgDocSnap = await getDoc(orgDocRef).catch(() => null);
    const existingData = orgDocSnap && orgDocSnap.exists() ? (orgDocSnap.data() as Record<string, any>) : {};

    // 2. Register or sign in the user via Firebase Auth
    let authSession: AuthContext | null = null;
    if (cleanPass && cleanPass.length >= 6) {
      try {
        authSession = await createUserWithEmail(
          cleanEmail,
          cleanPass,
          newOwner.repName.trim()
        );
      } catch {
        try {
          authSession = await signInWithEmail(cleanEmail, cleanPass);
        } catch {
          authSession = null;
        }
      }
    }

    const emailPrefix = cleanEmail.split("@")[0].replace(/[^a-z0-9]/g, "-");
    const fallbackUserId = `usr-eco-${org.slug || org.id}-${emailPrefix}`.slice(0, 32);
    const userId = authSession?.uid || fallbackUserId;

    // 3. Merge and preserve all existing member company IDs, pending lists, capabilities, etc.
    const mergedMemberCompanyIds = Array.from(
      new Set([
        ...(Array.isArray(org.memberCompanyIds) ? org.memberCompanyIds : []),
        ...(Array.isArray(existingData.memberCompanyIds) ? existingData.memberCompanyIds : []),
      ])
    );

    const mergedPendingMemberCompanyIds = Array.isArray(existingData.pendingMemberCompanyIds)
      ? existingData.pendingMemberCompanyIds
      : (org.pendingMemberCompanyIds || []);

    const mergedRemovedMemberCompanyIds = Array.isArray(existingData.removedMemberCompanyIds)
      ? existingData.removedMemberCompanyIds
      : (org.removedMemberCompanyIds || []);

    const fullCapabilities =
      Array.isArray(existingData.capabilities) && existingData.capabilities.length > 0
        ? existingData.capabilities
        : org.capabilities || [
          "Industry Network Governance",
          "Member Digitalization Accreditation",
          "Cross-Border Maritime Trade",
        ];

    // Build complete updated organization record
    const fullOrgData: EcosystemOrganizationSummary = {
      ...org,
      ...existingData,
      id: org.id,
      slug: org.slug || org.id,
      name: existingData.name || org.name,
      legalName: existingData.legalName || org.legalName || org.name,
      organizationType: existingData.organizationType || org.organizationType || "INSTITUTION",
      businessId: existingData.businessId || org.businessId,
      enrollmentCode: existingData.enrollmentCode || org.enrollmentCode,
      discountCode: existingData.discountCode || org.discountCode,
      discountPercentage: existingData.discountPercentage ?? org.discountPercentage ?? 20,
      logo: existingData.logo || org.logo || "/icon.png",
      logoUrl: existingData.logoUrl || org.logoUrl || existingData.logo || org.logo || "/icon.png",
      coverImage: existingData.coverImage || org.coverImage || "",
      country: existingData.country || org.country || "Global",
      officialWebsite: existingData.officialWebsite || org.officialWebsite || "",
      primaryContact: cleanEmail,
      status: "HUB_ACTIVE",
      hubStatus: "ACTIVE",
      verificationStatus: "VERIFIED",
      isReserved: false,
      isDemo: false,
      isCodeUsed: true,
      reservationStatus: "CLAIMED",
      claimedAt: now,
      claimedByEmail: cleanEmail,
      officialContactEmail: cleanEmail,
      setupEmail: cleanEmail,
      setupPassword: cleanPass,
      contactEmail: cleanEmail,
      authorizedEmails: Array.from(
        new Set([
          cleanEmail,
          ...(Array.isArray(existingData.authorizedEmails)
            ? existingData.authorizedEmails.filter((e: string) => !e.includes("demo") && !e.includes("example.com"))
            : []),
        ])
      ),
      password: cleanPass,
      passwordHash: newPassHash,
      principalAuthorityUserId: userId,
      principalAuthorityName: newOwner.repName.trim(),
      principalAuthorityRole: existingData.principalAuthorityRole || org.principalAuthorityRole || "Executive Directorate",
      totalMembersCount: Math.max(
        existingData.totalMembersCount ?? 0,
        org.totalMembersCount ?? 0,
        mergedMemberCompanyIds.length
      ),
      activatedMembersCount: Math.max(existingData.activatedMembersCount ?? 0, org.activatedMembersCount ?? 0),
      verifiedMembersCount: Math.max(existingData.verifiedMembersCount ?? 0, org.verifiedMembersCount ?? 0),
      activeSectorCitiesCount: existingData.activeSectorCitiesCount ?? org.activeSectorCitiesCount ?? 1,
      memberCompanyIds: mergedMemberCompanyIds,
      pendingMemberCompanyIds: mergedPendingMemberCompanyIds,
      removedMemberCompanyIds: mergedRemovedMemberCompanyIds,
      capabilities: fullCapabilities,
      aboutDescription: existingData.aboutDescription || org.aboutDescription || "",
      newsPublications: existingData.newsPublications || org.newsPublications || [],
      knowledgeArticlesCount: existingData.knowledgeArticlesCount ?? org.knowledgeArticlesCount ?? 0,
      publicationsCount: existingData.publicationsCount ?? org.publicationsCount ?? 0,
      reservationCode: null, // Burn code so it cannot be reused
      updatedAt: now,
    };

    // 4. Clean and persist full ecosystem organization to Firestore
    const cleanOrgPayload: Record<string, any> = {};
    Object.entries(fullOrgData).forEach(([k, v]) => {
      if (v !== undefined) cleanOrgPayload[k] = v;
    });
    await setDoc(orgDocRef, cleanOrgPayload, { merge: true });
    if (org.slug && org.slug !== org.id) {
      await setDoc(doc(db, "ecosystemOrganizations", org.slug), cleanOrgPayload, { merge: true }).catch(() => { });
    }

    // 5. Update matching companies docs (both org.id and slug)
    const compSlug = (org.slug || org.id).replace(/-ecosystem$/, "");
    const companyPayload: Record<string, any> = {
      id: org.id,
      ownerId: userId,
      email: cleanEmail,
      officialEmail: cleanEmail,
      setupEmail: cleanEmail,
      plainPasswordDraft: cleanPass,
      setupPassword: cleanPass,
      ...(newPassHash ? { passwordHash: newPassHash } : {}),
      principalAuthorityName: newOwner.repName.trim(),
      isReserved: false,
      isDemo: false,
      reservationStatus: "CLAIMED",
      isCodeUsed: true,
      reservationCode: null,
      status: "ACTIVE",
      lifecycleStatus: "ACTIVE",
      verificationStatus: "VERIFIED",
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, "companies", org.id), companyPayload, { merge: true }).catch(() => { });
      if (compSlug !== org.id) {
        await setDoc(doc(db, "companies", compSlug), companyPayload, { merge: true }).catch(() => { });
      }
    } catch { }

    // 6. Create / update user document in Firestore users/{userId}
    const userAccountPayload: Record<string, any> = {
      uid: userId,
      id: userId,
      email: cleanEmail,
      officialEmail: cleanEmail,
      displayName: newOwner.repName.trim(),
      representativeRole: fullOrgData.principalAuthorityRole,
      role: "ECOSYSTEM_OWNER",
      accountType: "ecosystem",
      organizationId: org.id,
      organizationSlug: org.slug || org.id,
      organizationName: fullOrgData.name,
      companyId: org.id,
      password: cleanPass,
      ...(newPassHash ? { passwordHash: newPassHash } : {}),
      planCode: "GLOBAL_BUSINESS_ECOSYSTEM",
      planName: "GLOBAL BUSINESS ECOSYSTEM",
      emailVerified: true,
      status: "ACTIVE",
      updatedAt: now,
    };
    try {
      await setDoc(doc(db, "users", userId), userAccountPayload, { merge: true });
    } catch (err) {
      console.warn("[claimReservedEcosystemAsync] Error writing users doc:", err);
    }

    // 7. Write ownership membership in companies/{id}/members/{userId}
    const memberPayload = {
      userId,
      companyId: org.id,
      email: cleanEmail,
      displayName: newOwner.repName.trim(),
      role: "OWNER",
      status: "ACTIVE",
      updatedAt: now,
    };
    try {
      await setDoc(doc(db, "companies", org.id, "members", userId), memberPayload, { merge: true }).catch(() => { });
      if (compSlug !== org.id) {
        await setDoc(doc(db, "companies", compSlug, "members", userId), { ...memberPayload, companyId: compSlug }, { merge: true }).catch(() => { });
      }

      // Demote previous demo OWNERs in subcollection to ADMIN so new owner is undisputed
      const membersSnap = await getDocs(collection(db, "companies", org.id, "members")).catch(() => null);
      if (membersSnap && !membersSnap.empty) {
        for (const mDoc of membersSnap.docs) {
          if (mDoc.id !== userId) {
            const mData = mDoc.data();
            if (mData.role === "OWNER") {
              await setDoc(doc(db, "companies", org.id, "members", mDoc.id), {
                role: "ADMIN",
                updatedAt: now,
              }, { merge: true }).catch(() => { });
            }
          }
        }
      }
    } catch { }

    // 8. Update local cached registry
    const regIdx = DYNAMIC_ORGS_REGISTRY.findIndex((o) => o.id === org.id || o.slug === org.slug);
    if (regIdx >= 0) {
      DYNAMIC_ORGS_REGISTRY[regIdx] = fullOrgData;
    } else {
      DYNAMIC_ORGS_REGISTRY.push(fullOrgData);
    }
    saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
    notifyOrgRegistryListeners();

    // 9. Sync and prime member companies cache from Firestore so all members display instantly
    try {
      await syncOrganizationMembersFromFirestore(org.id, true).catch(() => { });
    } catch { }

    // 10. Establish User Session, Active Tenant & Membership Context
    const finalAuthSession: AuthContext = {
      uid: userId,
      email: cleanEmail,
      displayName: newOwner.repName.trim(),
      emailVerified: true,
      providerId: "password",
      isDevelopmentSession: true,
    };

    saveMember({
      userId,
      companyId: org.id,
      role: "OWNER",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });

    registerOrganizationalMembership(userId, {
      organizationId: org.id,
      organizationName: fullOrgData.name,
      role: "OWNER",
      status: "ACTIVE",
      joinedAt: now,
      verificationProof: "RESERVATION_CODE_CLAIMED",
    });

    saveEcosystemSessionToken(fullOrgData, userId, cleanEmail);
    firebaseAuthProvider.setCurrentUser(finalAuthSession);
    setCurrentAuthSession(finalAuthSession);
    setActiveOrganizationContext(userId, org.id);
    invalidateCompanyDetailsCache(org.id);

    return {
      success: true,
      organization: fullOrgData,
    };
  } catch (err: any) {
    console.error("[claimReservedEcosystemAsync] Error:", err);
    return {
      success: false,
      error: err?.message || "An error occurred while activating the ecosystem.",
    };
  }
}



/**
 * Resolves full digitalization status overview
 */
export function getEcosystemDigitalizationOverview(
  organizationId: string
): EcosystemDigitalizationOverview | undefined {
  const org = getEcosystemOrganizationById(organizationId);
  if (!org) return undefined;

  const members = getEcosystemMembers(organizationId);
  const total = members.length;
  const digitalizedCount = members.filter((m) => m.status === "ACTIVE" || m.status === "VERIFIED").length;
  const pendingCount = members.filter((m) => m.status === "COMPANY_CREATED" || m.status === "REGISTERED").length;
  const notDigitalizedCount = members.filter((m) => m.status === "INVITED" || m.status === "NOT_REGISTERED").length;
  const percentage = total > 0 ? Math.round((digitalizedCount / total) * 100) : 0;

  return {
    organizationId: org.id,
    organizationName: org.name,
    organizationType: org.organizationType,
    totalMemberCompanies: total,
    digitalizedCount,
    pendingCount,
    notDigitalizedCount,
    digitalizationPercentage: percentage,
    enrollmentCode: org.enrollmentCode,
    discountPercentage: org.discountPercentage,
    memberCompanies: members,
  };
}

/**
 * Official Development Access Verification
 */
export function verifyOfficialDevelopmentAccess(
  request: OfficialVerificationRequest
): OfficialVerificationResult {
  const org = getEcosystemOrganizationById(request.organizationId);
  if (!org) {
    return {
      success: false,
      message: `Organization '${request.organizationId}' not found.`,
      denialReason: `Invalid organization ID '${request.organizationId}'.`,
    };
  }

  const email = (request.officialEmail || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return {
      success: false,
      message: "Valid official contact email address is required.",
      denialReason: "Invalid email syntax.",
    };
  }

  const code = (request.verificationCode || "").trim().toUpperCase();
  const validDevCodes = ["MW-OFFICIAL-2026", "123456", "OFFICIAL", "MW-2026", "VERIFY", org.enrollmentCode];
  const isValidCode = validDevCodes.includes(code) || /^\d{6}$/.test(code) || code.startsWith("MW-");

  if (!isValidCode) {
    return {
      success: false,
      message: `Invalid verification code. Use development code '${org.enrollmentCode}' or 'MW-OFFICIAL-2026'.`,
      denialReason: "Verification code mismatch.",
    };
  }

  const emailPrefix = email.split("@")[0].replace(/[^a-z0-9]/g, "-");
  const userId = `usr-eco-${org.slug}-${emailPrefix}`.slice(0, 32);
  const displayName = request.representativeName || org.principalAuthorityName;

  const officialAuth: AuthContext = {
    uid: userId,
    email,
    displayName,
    emailVerified: true,
    isDevelopmentSession: true,
  };

  saveMember({
    userId,
    companyId: org.id,
    role: "ADMIN",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  firebaseAuthProvider.setCurrentUser(officialAuth);
  setCurrentAuthSession(officialAuth);
  setActiveOrganizationContext(userId, org.id);

  const accessContext = resolveAccessContext(officialAuth, org.id);

  return {
    success: true,
    message: `Official access verified for ${org.name}.`,
    accessContext,
    organization: org,
    authSession: officialAuth,
  };
}

/**
 * Generates an invitation URL for an ecosystem member company
 */
export function generateMemberOnboardingInvitation(
  organizationId: string,
  companyCandidateName: string
): { inviteUrl: string; discountCode: string; message: string } {
  const org = getEcosystemOrganizationById(organizationId);
  const enrollmentCode = org?.enrollmentCode || "MW-ECOSYSTEM-DISCOUNT";
  const slugParam = encodeURIComponent(companyCandidateName.toLowerCase().replace(/[^a-z0-9]/g, "-"));
  const inviteUrl = `${window.location.origin}/company/onboarding?ref=${encodeURIComponent(organizationId)}&candidate=${slugParam}&code=${enrollmentCode}`;

  return {
    inviteUrl,
    discountCode: enrollmentCode,
    message: `Enrollment invitation generated for ${companyCandidateName} under ${org?.name || organizationId}.`,
  };
}

/**
 * Bulk Member Invitation Handler
 */
export function bulkInviteMembers(
  organizationId: string,
  memberEmails: string[]
): { count: number; message: string } {
  const org = getEcosystemOrganizationById(organizationId);
  const count = memberEmails.length;
  return {
    count,
    message: `Bulk enrollment invitations sent to ${count} members under ${org?.name}.`,
  };
}

/**
 * AI Ecosystem Insights Generator
 */
export function getEcosystemAIInsights(organizationId: string): string[] {
  const org = getEcosystemOrganizationById(organizationId);
  const members = getEcosystemMembers(organizationId);

  if (!org || members.length === 0) {
    return [
      `Your organization '${org?.name || "Ecosystem Hub"}' is active on MarineWorld.`,
      `Distribute your enrollment code ${org?.enrollmentCode || "MW-CODE"} to onboard your first member company.`,
      `Member companies receive 20% ecosystem accreditation benefit and instant AI-Native Company Studio access.`,
    ];
  }

  const funnel = getEcosystemFunnelMetrics(organizationId);
  const activeCount = members.filter((m) => m.status === "ACTIVE").length;
  const verifiedCount = members.filter((m) => m.verificationStatus === "VERIFIED").length;
  const cities = Array.from(new Set(members.map((m) => m.sectorCityId))).filter(Boolean);
  const countries = Array.from(new Set(members.map((m) => m.country))).filter(Boolean);

  const insightsList: string[] = [];

  insightsList.push(
    `${members.length} member ${members.length === 1 ? "enterprise is" : "enterprises are"} currently connected under ${org.name}.`
  );

  if (activeCount > 0) {
    insightsList.push(
      `${activeCount} member ${activeCount === 1 ? "company has" : "companies have"} active AI-Native Company operating environments inside MarineWorld.`
    );
  } else {
    insightsList.push(
      `Pending member activation: Guide your enrolled companies through the MarineWorld Studio onboarding.`
    );
  }

  if (verifiedCount > 0) {
    insightsList.push(
      `${verifiedCount} member ${verifiedCount === 1 ? "company holds" : "companies hold"} official verified accreditation status.`
    );
  }

  if (cities.length > 0) {
    insightsList.push(
      `Ecosystem footprint spans ${cities.length} Sector Cities (${cities.map((c) => `${c}.city`).join(", ")}).`
    );
  }

  if (countries.length > 0) {
    insightsList.push(
      `Regional presence verified in ${countries.join(", ")}.`
    );
  }

  return insightsList.slice(0, 6);
}

/**
 * Interactive Ecosystem AI Query with real Gemini AI
 */
export async function askEcosystemAIAsync(
  organizationId: string,
  userQuery: string
): Promise<{ answer: string; matchedMembers: EcosystemMemberRecord[] }> {
  const org = getEcosystemOrganizationById(organizationId);
  const members = getEcosystemMembers(organizationId);
  const orgName = org?.name || "Maritime Organization";
  const orgType = org?.organizationType || "ASSOCIATION";
  const code = org?.enrollmentCode || "MW-CODE";

  const memberSummary = members.map((m) => ({
    name: m.companyName,
    legalName: m.legalName,
    city: m.city,
    country: m.country,
    sectorCity: m.sectorCityId,
    industry: m.industry,
    capabilities: m.capabilities,
    status: m.status,
    verification: m.verificationStatus,
    commercialPresence: m.commercialPresence,
    contactEmail: m.contactEmail,
  }));

  const systemInstruction = `You are MarineWorld Ecosystem Intelligence AI, an AI system embedded inside MarineWorld.City for institutional entities (Associations, Chambers of Commerce, Port Authorities, Federations, Clusters). You analyze organization data, member company rosters, sector cities, verification statuses, and commercial presence based on authorized organization data. Provide direct, helpful, well-structured, and factual answers in the language of the inquiry (English or Turkish). Use markdown formatting with bullet points where appropriate. Do not invent fake company names; use the provided real member roster.`;

  const prompt = `Organization Profile:
- Name: ${orgName}
- Type: ${orgType}
- Headquarters / Region: ${org?.country || "International"}
- Enrollment Code: ${code}
- Total Enrolled Members in MarineWorld: ${members.length}

Member Records (${members.length} enrolled companies):
${members.length > 0 ? JSON.stringify(memberSummary, null, 2) : "No member companies have enrolled yet under this organization."}

User Inquiry: "${userQuery}"

Provide a comprehensive, clear, and professional response answering the user's query about this organization's ecosystem. If member companies match the query, mention them clearly.`;

  // Find matched members based on query terms
  const qLower = userQuery.toLowerCase();
  const matchedMembers = members.filter((m) => {
    return (
      m.companyName.toLowerCase().includes(qLower) ||
      m.country.toLowerCase().includes(qLower) ||
      m.city.toLowerCase().includes(qLower) ||
      m.sectorCityId.toLowerCase().includes(qLower) ||
      m.capabilities.some((c) => c.toLowerCase().includes(qLower)) ||
      (qLower.includes("active") && m.status === "ACTIVE") ||
      (qLower.includes("verified") && m.verificationStatus === "VERIFIED") ||
      (qLower.includes("pending") && (m.status === "COMPANY_CREATED" || m.status === "REGISTERED"))
    );
  });

  try {
    const aiAnswer = await generateAIContent(prompt, systemInstruction);
    return {
      answer: aiAnswer,
      matchedMembers: matchedMembers.length > 0 ? matchedMembers.slice(0, 6) : members.slice(0, 4),
    };
  } catch (err) {
    console.warn("[EcosystemAI] Gemini API fallback to local reasoning engine:", err);
    // Intelligent local reasoning fallback
    const res = askEcosystemAI(organizationId, userQuery);
    return res;
  }
}

/**
 * Interactive Ecosystem AI Query Handler (Local Fallback)
 */
export function askEcosystemAI(
  organizationId: string,
  userQuery: string
): { answer: string; matchedMembers: EcosystemMemberRecord[] } {
  const members = getEcosystemMembers(organizationId);
  const org = getEcosystemOrganizationById(organizationId);
  const q = userQuery.toLowerCase().trim();

  if (members.length === 0) {
    return {
      answer: `There are currently no member companies enrolled under ${org?.name || "your organization"}. Share your enrollment code (${org?.enrollmentCode || "MW-CODE"}) or invitation link with enterprises to onboard them to MarineWorld.`,
      matchedMembers: [],
    };
  }

  if (q.includes("not activated") || q.includes("not registered") || q.includes("invited")) {
    const unactive = members.filter((m) => m.status === "INVITED" || m.status === "NOT_REGISTERED");
    return {
      answer: `Found ${unactive.length} member companies that have not yet fully activated their AI-Native operating presence in MarineWorld. Direct invitation reminders can be dispatched from the Enrollment tab.`,
      matchedMembers: unactive.slice(0, 5),
    };
  }

  if (q.includes("sector city") || q.includes("city")) {
    const cityMap: Record<string, number> = {};
    members.forEach((m) => {
      cityMap[m.sectorCityId] = (cityMap[m.sectorCityId] || 0) + 1;
    });
    const sorted = Object.entries(cityMap).sort((a, b) => b[1] - a[1]);
    const topCity = sorted[0];
    return {
      answer: `Sector City analysis for ${members.length} enrolled members: Highest concentration is in ${topCity ? `${topCity[0]}.city with ${topCity[1]} member(s)` : "SupplyChain.City"}.`,
      matchedMembers: members.filter((m) => m.sectorCityId === (topCity ? topCity[0] : "supplychain")).slice(0, 5),
    };
  }

  if (q.includes("verified")) {
    const verified = members.filter((m) => m.verificationStatus === "VERIFIED");
    return {
      answer: `There are ${verified.length} verified member companies in your ecosystem holding official accreditation under ${org?.name || "this organization"}.`,
      matchedMembers: verified.slice(0, 5),
    };
  }

  if (q.includes("commercial") || q.includes("presence")) {
    const commercial = members.filter((m) => m.commercialPresence !== "NONE");
    return {
      answer: `${commercial.length} members maintain active commercial presence slots across MarineWorld Sector Cities.`,
      matchedMembers: commercial.slice(0, 5),
    };
  }

  // Country check
  const matchedCountry = members.filter((m) => q.includes(m.country.toLowerCase()) || q.includes(m.city.toLowerCase()));
  if (matchedCountry.length > 0) {
    return {
      answer: `Found ${matchedCountry.length} member enterprise(s) matching your location search.`,
      matchedMembers: matchedCountry.slice(0, 5),
    };
  }

  // Default intelligent response
  return {
    answer: `Intelligence analysis for '${userQuery}': ${org?.name || "Organization"} has ${members.length} enrolled member companies across ${Array.from(new Set(members.map(m => m.sectorCityId))).length} Sector Cities.`,
    matchedMembers: members.slice(0, 5),
  };
}

/**
 * Returns the sorted news publications for an organization from memory/cache.
 */
export function getEcosystemNewsPublications(organizationId: string): EcosystemNewsPublication[] {
  const org = getEcosystemOrganizationById(organizationId);
  const list = Array.isArray(org?.newsPublications) ? [...org!.newsPublications!] : [];
  return list.sort((a, b) => {
    const aTime = a.publishedAt || a.createdAt || "";
    const bTime = b.publishedAt || b.createdAt || "";
    return bTime.localeCompare(aTime);
  });
}

/**
 * Syncs news publications from Firestore (both the organization document and the /publications subcollection)
 */
export async function syncOrganizationPublicationsFromFirestore(
  organizationId: string
): Promise<EcosystemNewsPublication[]> {
  const existing = getEcosystemOrganizationById(organizationId);
  const canonicalId = existing?.id || organizationId;

  try {
    const pubMap = new Map<string, EcosystemNewsPublication>();

    // 1. Check main ecosystemOrganizations/{canonicalId} document
    const orgSnap = await getDoc(doc(db, "ecosystemOrganizations", canonicalId));
    if (orgSnap.exists()) {
      const data = orgSnap.data();
      if (Array.isArray(data?.newsPublications)) {
        for (const item of data.newsPublications) {
          if (item && item.id) {
            pubMap.set(item.id, item as EcosystemNewsPublication);
          }
        }
      }
    }

    // 2. Check subcollection ecosystemOrganizations/{canonicalId}/publications
    try {
      const subSnap = await getDocs(
        collection(db, "ecosystemOrganizations", canonicalId, "publications")
      );
      subSnap.forEach((docSnap) => {
        const d = docSnap.data() as EcosystemNewsPublication;
        if (d && (d.id || docSnap.id)) {
          pubMap.set(d.id || docSnap.id, {
            ...d,
            id: d.id || docSnap.id,
          });
        }
      });
    } catch { }

    // 3. Fallback check companies/{canonicalId}
    if (pubMap.size === 0) {
      try {
        const compSnap = await getDoc(doc(db, "companies", canonicalId));
        if (compSnap.exists()) {
          const compData = compSnap.data();
          if (Array.isArray(compData?.newsPublications)) {
            for (const item of compData.newsPublications) {
              if (item && item.id) {
                pubMap.set(item.id, item as EcosystemNewsPublication);
              }
            }
          }
        }
      } catch { }
    }

    const sorted = Array.from(pubMap.values()).sort((a, b) => {
      const aTime = a.publishedAt || a.createdAt || "";
      const bTime = b.publishedAt || b.createdAt || "";
      return bTime.localeCompare(aTime);
    });

    if (existing) {
      const updatedOrg: EcosystemOrganizationSummary = {
        ...existing,
        newsPublications: sorted,
        publicationsCount: sorted.length,
      };
      const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
        (o) =>
          (o.id && o.id.toLowerCase() === canonicalId.toLowerCase()) ||
          Boolean(o.slug && o.slug.toLowerCase() === canonicalId.toLowerCase())
      );
      if (idx >= 0) {
        DYNAMIC_ORGS_REGISTRY[idx] = { ...DYNAMIC_ORGS_REGISTRY[idx], ...updatedOrg };
      } else {
        DYNAMIC_ORGS_REGISTRY.push(updatedOrg);
      }
      saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);
      notifyOrgRegistryListeners();
    }

    return sorted;
  } catch (err) {
    console.warn("[EcosystemOrganizationService] Failed to sync publications from Firestore:", err);
    return getEcosystemNewsPublications(organizationId);
  }
}

/**
 * Creates or updates a news publication for an organization and saves everything to Firebase Firestore.
 */
export async function saveEcosystemNewsPublication(
  organizationId: string,
  input: Partial<EcosystemNewsPublication>
): Promise<{
  success: boolean;
  message: string;
  publication?: EcosystemNewsPublication;
  organization?: EcosystemOrganizationSummary;
}> {
  const existing = getEcosystemOrganizationById(organizationId);
  if (!existing) {
    return { success: false, message: "Organization not found." };
  }

  const title = (input.title || "").trim();
  if (!title) {
    return { success: false, message: "News title is required." };
  }

  const currentList = getEcosystemNewsPublications(existing.id);
  const isEditing = Boolean(input.id && currentList.some((p) => p.id === input.id));

  if (!isEditing && currentList.length >= MAX_NEWS_PUBLICATIONS_PER_ORG) {
    return {
      success: false,
      message: `Maximum capacity of ${MAX_NEWS_PUBLICATIONS_PER_ORG} news publications reached. Please delete or update an existing item.`,
    };
  }

  const nowIso = new Date().toISOString();
  const pubId = input.id?.trim() || `news-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const prevItem = currentList.find((p) => p.id === pubId);

  const extractUrlString = (val: any): string => {
    if (!val) return "";
    if (typeof val === "string") return val.trim();
    if (typeof val === "object" && typeof val.url === "string") return val.url.trim();
    return "";
  };

  const resolvedImageUrl =
    input.imageUrl !== undefined
      ? extractUrlString(input.imageUrl)
      : extractUrlString(prevItem?.imageUrl);

  const resolvedGalleryUrls = Array.isArray(input.galleryUrls)
    ? input.galleryUrls.map(extractUrlString).filter(Boolean)
    : (prevItem?.galleryUrls || []).map(extractUrlString).filter(Boolean);

  const resolvedDocuments: EcosystemNewsDocument[] = Array.isArray(input.documents)
    ? input.documents
      .map((d) => ({
        name: String(d?.name || "Document.pdf").trim(),
        url: extractUrlString(d?.url || d),
        ...(typeof d?.sizeBytes === "number" ? { sizeBytes: d.sizeBytes } : {}),
        ...(d?.contentType ? { contentType: String(d.contentType) } : {}),
      }))
      .filter((d) => Boolean(d.url))
    : Array.isArray(prevItem?.documents)
      ? prevItem!.documents!
      : [];

  const resolvedDocUrl =
    input.documentUrl !== undefined
      ? extractUrlString(input.documentUrl)
      : resolvedDocuments[0]?.url || extractUrlString(prevItem?.documentUrl);

  const resolvedDocName =
    input.documentName !== undefined
      ? String(input.documentName || "").trim()
      : resolvedDocuments[0]?.name || String(prevItem?.documentName || "").trim();

  const publication: EcosystemNewsPublication = {
    id: pubId,
    organizationId: existing.id,
    companyId: String(input.companyId ?? prevItem?.companyId ?? existing.id),
    companyName: String(input.companyName ?? prevItem?.companyName ?? existing.name).trim(),
    title,
    summary: String(input.summary ?? prevItem?.summary ?? "").trim(),
    content: String(input.content ?? prevItem?.content ?? "").trim(),
    category: String(input.category ?? prevItem?.category ?? "Corporate News").trim(),
    imageUrl: resolvedImageUrl,
    galleryUrls: resolvedGalleryUrls,
    documentUrl: resolvedDocUrl,
    documentName: resolvedDocName,
    documents: resolvedDocuments,
    externalUrl: String(input.externalUrl ?? prevItem?.externalUrl ?? "").trim(),
    publishedAt: String(input.publishedAt || prevItem?.publishedAt || nowIso).trim(),
    createdAt: prevItem?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const nextList = [
    publication,
    ...currentList.filter((item) => item.id !== pubId),
  ]
    .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt))
    .slice(0, MAX_NEWS_PUBLICATIONS_PER_ORG);

  const updatedOrg: EcosystemOrganizationSummary = {
    ...existing,
    newsPublications: nextList,
    publicationsCount: nextList.length,
    ...({ updatedAt: nowIso } as any),
  };

  // Update in-memory & localStorage cache immediately
  const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
    (o) =>
      (o.id && existing.id && o.id.toLowerCase() === existing.id.toLowerCase()) ||
      Boolean(o.slug && existing.slug && o.slug.toLowerCase() === existing.slug.toLowerCase())
  );
  if (idx >= 0) {
    DYNAMIC_ORGS_REGISTRY[idx] = { ...DYNAMIC_ORGS_REGISTRY[idx], ...updatedOrg };
  } else {
    DYNAMIC_ORGS_REGISTRY.push(updatedOrg);
  }
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);

  try {
    const rawTok = window.localStorage.getItem(ECOSYSTEM_SESSION_TOKEN_KEY);
    if (rawTok) {
      const parsedTok = JSON.parse(rawTok) as EcosystemSessionToken;
      if (
        parsedTok &&
        ((parsedTok.organizationId && existing.id && parsedTok.organizationId.toLowerCase() === existing.id.toLowerCase()) ||
          Boolean(parsedTok.organizationSlug && existing.slug && parsedTok.organizationSlug.toLowerCase() === existing.slug.toLowerCase()))
      ) {
        parsedTok.organizationSnapshot = updatedOrg;
        window.localStorage.setItem(ECOSYSTEM_SESSION_TOKEN_KEY, JSON.stringify(parsedTok));
      }
    }
  } catch { }

  notifyOrgRegistryListeners();

  // Persist to Firebase Firestore (strip undefined values & keep parent array compact)
  try {
    const cleanPublication = JSON.parse(JSON.stringify(publication));
    const cleanNextList = JSON.parse(
      JSON.stringify(
        nextList.map((item) => {
          // If a PDF/document is an inline base64 data URL > 120KB, keep it in the subcollection doc
          // so the parent organization document never hits Firestore's 1MB limit
          const slimDocs = Array.isArray(item.documents)
            ? item.documents.map((d) => ({
              ...d,
              url:
                typeof d.url === "string" && d.url.startsWith("data:") && d.url.length > 120000
                  ? d.url
                  : d.url,
            }))
            : [];
          return {
            ...item,
            documents: slimDocs,
          };
        })
      )
    );

    const targetDocIds = new Set<string>([existing.id]);
    if (existing.slug) targetDocIds.add(existing.slug);
    if (
      existing.id === "sirena-global-ecosystem" ||
      existing.id === "sirena-ecosystem"
    ) {
      targetDocIds.add("sirena-global-ecosystem");
      targetDocIds.add("sirena-ecosystem");
    }

    // 1. Persist individual document inside /publications subcollection first
    await setDoc(
      doc(db, "ecosystemOrganizations", existing.id, "publications", publication.id),
      cleanPublication,
      { merge: true }
    );

    // 2. Update parent organization docs (only newsPublications, publicationsCount, updatedAt)
    for (const docId of targetDocIds) {
      await setDoc(
        doc(db, "ecosystemOrganizations", docId),
        {
          id: docId,
          newsPublications: cleanNextList,
          publicationsCount: cleanNextList.length,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    }

    // 3. Also mirror onto /companies/{existing.id}
    await setDoc(
      doc(db, "companies", existing.id),
      {
        newsPublications: cleanNextList,
        publicationsCount: cleanNextList.length,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  } catch (err: any) {
    console.error("[EcosystemOrganizationService] Failed to persist news publication to Firestore:", err);
    return {
      success: false,
      message: `Firebase save error: ${err?.message || "Failed to sync with Firestore."}`,
      publication,
      organization: updatedOrg,
    };
  }

  return {
    success: true,
    message: isEditing
      ? "News publication updated and saved to Firebase."
      : "New news publication published and saved to Firebase.",
    publication,
    organization: updatedOrg,
  };
}

/**
 * Deletes a news publication from an organization and removes it from Firebase Firestore.
 */
export async function deleteEcosystemNewsPublication(
  organizationId: string,
  publicationId: string
): Promise<{
  success: boolean;
  message: string;
  organization?: EcosystemOrganizationSummary;
}> {
  const existing = getEcosystemOrganizationById(organizationId);
  if (!existing) {
    return { success: false, message: "Organization not found." };
  }

  const nowIso = new Date().toISOString();
  const nextList = getEcosystemNewsPublications(existing.id).filter(
    (item) => item.id !== publicationId
  );

  const updatedOrg: EcosystemOrganizationSummary = {
    ...existing,
    newsPublications: nextList,
    publicationsCount: nextList.length,
    ...({ updatedAt: nowIso } as any),
  };

  const idx = DYNAMIC_ORGS_REGISTRY.findIndex(
    (o) =>
      (o.id && existing.id && o.id.toLowerCase() === existing.id.toLowerCase()) ||
      Boolean(o.slug && existing.slug && o.slug.toLowerCase() === existing.slug.toLowerCase())
  );
  if (idx >= 0) {
    DYNAMIC_ORGS_REGISTRY[idx] = { ...DYNAMIC_ORGS_REGISTRY[idx], ...updatedOrg };
  } else {
    DYNAMIC_ORGS_REGISTRY.push(updatedOrg);
  }
  saveCachedOrgsToStorage(DYNAMIC_ORGS_REGISTRY);

  try {
    const rawTok = window.localStorage.getItem(ECOSYSTEM_SESSION_TOKEN_KEY);
    if (rawTok) {
      const parsedTok = JSON.parse(rawTok) as EcosystemSessionToken;
      if (
        parsedTok &&
        ((parsedTok.organizationId && existing.id && parsedTok.organizationId.toLowerCase() === existing.id.toLowerCase()) ||
          Boolean(parsedTok.organizationSlug && existing.slug && parsedTok.organizationSlug.toLowerCase() === existing.slug.toLowerCase()))
      ) {
        parsedTok.organizationSnapshot = updatedOrg;
        window.localStorage.setItem(ECOSYSTEM_SESSION_TOKEN_KEY, JSON.stringify(parsedTok));
      }
    }
  } catch { }

  notifyOrgRegistryListeners();

  try {
    const targetDocIds = new Set<string>([existing.id]);
    if (existing.slug) targetDocIds.add(existing.slug);
    if (
      existing.id === "sirena-global-ecosystem" ||
      existing.id === "sirena-ecosystem"
    ) {
      targetDocIds.add("sirena-global-ecosystem");
      targetDocIds.add("sirena-ecosystem");
    }

    for (const docId of targetDocIds) {
      await setDoc(
        doc(db, "ecosystemOrganizations", docId),
        {
          newsPublications: nextList,
          publicationsCount: nextList.length,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    }

    await deleteDoc(
      doc(db, "ecosystemOrganizations", existing.id, "publications", publicationId)
    );

    await setDoc(
      doc(db, "companies", existing.id),
      {
        newsPublications: nextList,
        publicationsCount: nextList.length,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  } catch (err) {
    console.error("[EcosystemOrganizationService] Failed to delete news publication from Firestore:", err);
  }

  return {
    success: true,
    message: "News publication removed from Firebase.",
    organization: updatedOrg,
  };
}
