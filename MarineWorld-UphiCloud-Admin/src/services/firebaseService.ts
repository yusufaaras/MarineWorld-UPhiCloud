import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "../firebase";
import type {
  AdminCompanyRecord,
  OfficialOrganizationRecord,
  AdvertisementRecord,
  SupportMessageRecord,
  AuditEvent,
  AdminUser,
  TelemetryRevenueData,
  CommercialDigitalProperty,
  CommercialReservationIntent,
  CommercialOffer,
  CommercialAgreement,
  CommercialPropertyTier,
  EmailStudioUser,
  EmailStudioCampaign,
  HelpRequest,
  ReservedCompany,
  ReservedCompanyCollection,
  ReservedCollectionColor,
  ExchangeInviteCode,
  ExchangeUser,
} from "../types";
import { SECTOR_CITIES as STATIC_SECTOR_CITIES, type SectorCityOption } from "../constants/sectorData";
import {
  INITIAL_ORGANIZATIONS,
  INITIAL_ADVERTISEMENTS,
  INITIAL_SUPPORT_MESSAGES,
  INITIAL_AUDIT_LOGS,
  INITIAL_ADMIN_USERS,
  INITIAL_REVENUE_TELEMETRY,
  generateCompaniesDataset,
} from "./seedService";

// Collection Names (Global Canonical Collections)
const COLL_COMPANIES = "companies";
const COLL_ORGS = "ecosystemOrganizations";
const COLL_PROPERTIES = "properties";
const COLL_INTENTS = "reservationIntents";
const COLL_OFFERS = "commercialOffers";
const COLL_AGREEMENTS = "commercialAgreements";
const COLL_SUPPORT = "inquiries";
const COLL_AUDIT = "auditEvents";
const COLL_ADMIN_USERS = "adminUsers";
const COLL_EMAIL_STUDIO_USERS = "email_studio_users";
const COLL_EMAIL_STUDIO_CAMPAIGNS = "email_studio_campaigns";
const COLL_HELP_REQUESTS = "help_requests";
const COLL_RESERVED_COMPANIES = "reserved_companies";
const COLL_RESERVED_COLLECTIONS = "reserved_company_collections";
const COLL_SECTOR_CITIES = "sectorCities";

// =============================================================
// Instant 0ms Persistent Storage Caching Helpers
// =============================================================
export function getAdminStorageCache<T>(key: string, fallback: T): T {
  if (typeof window === "undefined" || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(`mw_admin_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) ? parsed.length > 0 : parsed != null) {
        return parsed as T;
      }
    }
  } catch (e) {
    console.warn(`[AdminCache] Error reading ${key}:`, e);
  }
  return fallback;
}

export function setAdminStorageCache<T>(key: string, data: T): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    if (Array.isArray(data) && data.length === 0) return;
    window.localStorage.setItem(`mw_admin_${key}`, JSON.stringify(data));
  } catch (e) {
    console.warn(`[AdminCache] Error writing ${key}:`, e);
  }
}

// Local Caches for fast immediate UI rendering (0ms instant render)
let companiesCache: AdminCompanyRecord[] = getAdminStorageCache<AdminCompanyRecord[]>("companies", []);
let orgsCache: OfficialOrganizationRecord[] = getAdminStorageCache<OfficialOrganizationRecord[]>("organizations", INITIAL_ORGANIZATIONS);
let propertiesCache: CommercialDigitalProperty[] = getAdminStorageCache<CommercialDigitalProperty[]>("properties", []);
let intentsCache: CommercialReservationIntent[] = getAdminStorageCache<CommercialReservationIntent[]>("intents", []);
let offersCache: CommercialOffer[] = getAdminStorageCache<CommercialOffer[]>("offers", []);
let agreementsCache: CommercialAgreement[] = getAdminStorageCache<CommercialAgreement[]>("agreements", []);
let supportCache: SupportMessageRecord[] = getAdminStorageCache<SupportMessageRecord[]>("support", INITIAL_SUPPORT_MESSAGES);
let auditCache: AuditEvent[] = getAdminStorageCache<AuditEvent[]>("audit", INITIAL_AUDIT_LOGS);
let adminUsersCache: AdminUser[] = getAdminStorageCache<AdminUser[]>("admin_users", INITIAL_ADMIN_USERS);
let emailUsersCache: EmailStudioUser[] = getAdminStorageCache<EmailStudioUser[]>("email_users", []);
let emailCampaignsCache: EmailStudioCampaign[] = getAdminStorageCache<EmailStudioCampaign[]>("email_campaigns", []);
let helpRequestsCache: HelpRequest[] = getAdminStorageCache<HelpRequest[]>("help_requests", []);
let reservedCompaniesCache: ReservedCompany[] = getAdminStorageCache<ReservedCompany[]>("reserved_companies", []);
let reservedCollectionsCache: ReservedCompanyCollection[] = getAdminStorageCache<ReservedCompanyCollection[]>("reserved_collections", []);
let exchangeCodesCache: ExchangeInviteCode[] = getAdminStorageCache<ExchangeInviteCode[]>("exchange_codes", []);
let exchangeUsersCache: ExchangeUser[] = getAdminStorageCache<ExchangeUser[]>("exchange_users", []);
let sectorCitiesCache: SectorCityOption[] | null = null;

// =============================================================
// Synchronous Initial Getters for React Component States (0ms Frame 0)
// =============================================================
export function getInitialCompanies(): AdminCompanyRecord[] {
  if (companiesCache.length > 0) return companiesCache;
  const stored = getAdminStorageCache<AdminCompanyRecord[]>("companies", []);
  if (stored.length > 0) {
    companiesCache = stored;
    return stored;
  }
  try {
    const fallback = generateCompaniesDataset();
    if (fallback.length > 0) {
      companiesCache = fallback;
      return fallback;
    }
  } catch {}
  return [];
}

export function getInitialOrganizations(): OfficialOrganizationRecord[] {
  if (orgsCache.length > 0) return orgsCache;
  const stored = getAdminStorageCache<OfficialOrganizationRecord[]>("organizations", []);
  if (stored.length > 0) {
    orgsCache = stored;
    return stored;
  }
  return INITIAL_ORGANIZATIONS;
}

export function getInitialAdvertisements(): AdvertisementRecord[] {
  const stored = getAdminStorageCache<AdvertisementRecord[]>("advertisements", []);
  if (stored.length > 0) return stored;
  try {
    const list = synthesizeAdsList();
    if (list.length > 0) return list;
  } catch {}
  return INITIAL_ADVERTISEMENTS;
}

export function getInitialSupportMessages(): SupportMessageRecord[] {
  if (supportCache.length > 0) return supportCache;
  const stored = getAdminStorageCache<SupportMessageRecord[]>("support", []);
  if (stored.length > 0) {
    supportCache = stored;
    return stored;
  }
  return INITIAL_SUPPORT_MESSAGES;
}

export function getInitialAuditLogs(): AuditEvent[] {
  if (auditCache.length > 0) return auditCache;
  const stored = getAdminStorageCache<AuditEvent[]>("audit", []);
  if (stored.length > 0) {
    auditCache = stored;
    return stored;
  }
  return INITIAL_AUDIT_LOGS;
}

export function getInitialAdminUsers(): AdminUser[] {
  if (adminUsersCache.length > 0) return adminUsersCache;
  const stored = getAdminStorageCache<AdminUser[]>("admin_users", []);
  if (stored.length > 0) {
    adminUsersCache = stored;
    return stored;
  }
  return INITIAL_ADMIN_USERS;
}

export function getInitialEmailStudioUsers(): EmailStudioUser[] {
  if (emailUsersCache.length > 0) return emailUsersCache;
  const stored = getAdminStorageCache<EmailStudioUser[]>("email_users", []);
  if (stored.length > 0) {
    emailUsersCache = stored;
    return stored;
  }
  return [];
}

export function getInitialEmailStudioCampaigns(): EmailStudioCampaign[] {
  if (emailCampaignsCache.length > 0) return emailCampaignsCache;
  const stored = getAdminStorageCache<EmailStudioCampaign[]>("email_campaigns", []);
  if (stored.length > 0) {
    emailCampaignsCache = stored;
    return stored;
  }
  return [];
}

export function getInitialHelpRequests(): HelpRequest[] {
  if (helpRequestsCache.length > 0) return helpRequestsCache;
  const stored = getAdminStorageCache<HelpRequest[]>("help_requests", []);
  if (stored.length > 0) {
    helpRequestsCache = stored;
    return stored;
  }
  return [];
}

export function getInitialReservedCompanies(): ReservedCompany[] {
  if (reservedCompaniesCache.length > 0) return reservedCompaniesCache;
  const stored = getAdminStorageCache<ReservedCompany[]>("reserved_companies", []);
  if (stored.length > 0) {
    reservedCompaniesCache = stored;
    return stored;
  }
  return [];
}

export function getInitialReservedCollections(): ReservedCompanyCollection[] {
  if (reservedCollectionsCache.length > 0) return reservedCollectionsCache;
  const stored = getAdminStorageCache<ReservedCompanyCollection[]>("reserved_collections", []);
  if (stored.length > 0) {
    reservedCollectionsCache = stored;
    return stored;
  }
  return [];
}

export function getInitialExchangeInviteCodes(): ExchangeInviteCode[] {
  if (exchangeCodesCache.length > 0) return exchangeCodesCache;
  const stored = getAdminStorageCache<ExchangeInviteCode[]>("exchange_codes", []);
  if (stored.length > 0) {
    exchangeCodesCache = stored;
    return stored;
  }
  return [];
}

export function getInitialExchangeUsers(): ExchangeUser[] {
  if (exchangeUsersCache.length > 0) return exchangeUsersCache;
  const stored = getAdminStorageCache<ExchangeUser[]>("exchange_users", []);
  if (stored.length > 0) {
    exchangeUsersCache = stored;
    return stored;
  }
  return [];
}

// Helper to sanitize doc IDs
export function sanitizeDocKey(rawKey?: string | null): string {
  if (!rawKey || typeof rawKey !== "string") return "";
  return rawKey.replace(/[:\/]/g, "__");
}

export function sanitizeUndefined<T>(val: T): T {
  if (val === undefined || val === null) {
    return val;
  }
  if (Array.isArray(val)) {
    return val
      .filter((item) => item !== undefined)
      .map((item) => (typeof item === "object" && item !== null ? sanitizeUndefined(item) : item)) as unknown as T;
  }
  if (typeof val === "object") {
    const res: Record<string, any> = {};
    for (const [k, v] of Object.entries(val as Record<string, any>)) {
      if (v !== undefined) {
        if (typeof v === "object" && v !== null) {
          res[k] = sanitizeUndefined(v);
        } else {
          res[k] = v;
        }
      }
    }
    return res as T;
  }
  return val;
}

/**
 * Initialize / ensure core collections exist in Firestore
 */
export async function initializeAdminData(): Promise<void> {
  try {
    const compRef = collection(db, COLL_COMPANIES);
    const snap = await getDocs(query(compRef, limit(1)));
    console.log(`[Firebase Admin] Firestore connected successfully. Collections ready.`);
  } catch (err) {
    console.warn("[Firebase Admin] Firestore initialization check:", err);
  }
}

// -------------------------------------------------------------
// 1. COMPANIES & SETUP PACKAGES (100% Live Firestore)
// -------------------------------------------------------------

export function subscribeCompanies(callback: (companies: AdminCompanyRecord[]) => void): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialCompanies();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(collection(db, COLL_COMPANIES));
    return onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const remoteData = snapshot.docs.map((d) => {
          const data = d.data();
          const name = data.name || data.displayName || data.legalName || d.id;
          const pkg = data.packageTier || data.commercialTier || "GROWTH";
          const price = data.packagePriceMonthly || (pkg === "ENTERPRISE" ? 2499 : pkg === "SOVEREIGN" ? 11920 : pkg === "STARTER" ? 299 : 599);
          
          return {
            id: d.id,
            name,
            legalName: data.legalName || name,
            tagline: data.tagline || data.shortDescription || "",
            slug: data.slug || d.id,
            logo: data.logo || "",
            sectorCityId: data.sectorCityId || (data.sectorCityIds && data.sectorCityIds[0]) || "shipyard-city",
            sectorCityName: data.sectorCityName || "SHIPYARD.CITY",
            country: data.country || "Monaco",
            countryCode: data.countryCode || "MC",
            city: data.city || "Monaco",
            enrollmentCode: data.enrollmentCode || "",
            enrollmentOrganizationName: data.enrollmentOrganizationName || "",
            discountRate: data.discountRate || 0,
            packageTier: pkg,
            packagePriceMonthly: price,
            packagePriceDisplay: data.packagePriceDisplay || `$${price}/ay`,
            operatingStatus: data.operatingStatus || (data.status === "ACTIVE" ? "AKTİF" : "ONAY_BEKLİYOR"),
            accreditationStatus: data.accreditationStatus || (data.verified ? "ONAYLI" : "STANDART"),
            contactEmail: data.contactEmail || data.officialEmail || data.email || "",
            contactPhone: data.contactPhone || data.phone || "",
            website: data.website || "",
            logoUrl: data.logoUrl || data.logo || data.coverImage || "",
            industry: data.industry || data.sector || "Maritime Services",
            description: data.description || data.shortDescription || data.about || "",
            coverImage: data.coverImage || data.heroImage || "",
            phone: data.phone || data.contactPhone || "",
            verificationStatus: data.verificationStatus || (data.verified ? "VERIFIED" : "UNVERIFIED"),
            createdAt: data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt || new Date().toISOString(),
          } as AdminCompanyRecord;
        });

        companiesCache = remoteData;
        setAdminStorageCache("companies", remoteData);
        callback(remoteData);
        if (adsGlobalListenerCallback) {
          adsGlobalListenerCallback(synthesizeAdsList());
        }
      }
    }, (err) => {
      console.warn("[Firestore] Company subscription error:", err);
    });
  } catch (err) {
    console.warn("[Firestore] Company subscribe catch:", err);
    return () => {};
  }
}

export async function approveCompany(companyId: string): Promise<void> {
  const docRef = doc(db, COLL_COMPANIES, sanitizeDocKey(companyId));
  const updates = {
    operatingStatus: "AKTİF",
    status: "ACTIVE",
    accreditationStatus: "ONAYLI",
    verified: true,
    updatedAt: new Date().toISOString(),
  };

  await updateDoc(docRef, updates).catch(() => setDoc(docRef, updates, { merge: true }));

  await recordAuditEvent({
    eventType: "COMPANY_APPROVAL",
    actorEmail: "admin@mw.city",
    actorName: "Capt. Arthur Vance",
    actorRole: "SUPERADMIN",
    actionSummary: `${companyId} firması kurulumu onaylandı ve ekosistemde AKTİF edildi.`,
    timestamp: new Date().toISOString(),
  });
}

export async function updateCompanyPackage(
  companyId: string,
  packageTier: AdminCompanyRecord["packageTier"],
  customPriceMonthly?: number
): Promise<void> {
  const docRef = doc(db, COLL_COMPANIES, sanitizeDocKey(companyId));
  const price = customPriceMonthly ?? (packageTier === "ENTERPRISE" ? 2499 : packageTier === "SOVEREIGN" ? 11920 : packageTier === "STARTER" ? 299 : 599);
  
  const updates = {
    packageTier,
    packagePriceMonthly: price,
    packagePriceDisplay: `$${price}/ay`,
    updatedAt: new Date().toISOString(),
  };

  await updateDoc(docRef, updates).catch(() => setDoc(docRef, updates, { merge: true }));
}

// -------------------------------------------------------------
// 2. OFFICIAL ORGANIZATIONS (100% Live Firestore)
// -------------------------------------------------------------

export function deduplicateOrganizations(orgs: OfficialOrganizationRecord[]): OfficialOrganizationRecord[] {
  const result: OfficialOrganizationRecord[] = [];
  const seenKeyToIndex = new Map<string, number>();

  const normalizeNameKey = (name?: string) =>
    (name || "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();

  const getCanonicalGroupKey = (org: OfficialOrganizationRecord): string => {
    const rawId = (org.id || "").toLowerCase().trim();
    if (rawId === "sirena-ecosystem" || rawId === "sirena-marine" || rawId === "comp-sirena-ecosystem" || rawId === "sirena-global-ecosystem") {
      return "slug:sirena-global-ecosystem";
    }
    const rawSlug = (org.slug || "").toLowerCase().trim();
    if (rawSlug && rawSlug !== "ecosystem" && !rawSlug.startsWith("org-")) {
      return `slug:${rawSlug}`;
    }
    const normName = normalizeNameKey(org.name);
    if (normName) {
      return `name:${normName}`;
    }
    return `id:${rawId}`;
  };

  for (const org of orgs) {
    const groupKey = getCanonicalGroupKey(org);
    const existingIdx = seenKeyToIndex.get(groupKey);

    if (existingIdx !== undefined) {
      const existingOrg = result[existingIdx];
      const isCurClaimed =
        org.reservationStatus === "CLAIMED" ||
        Boolean(org.claimedByEmail) ||
        (org as any).isCodeUsed === true ||
        org.isReserved === false;
      const isExClaimed =
        existingOrg.reservationStatus === "CLAIMED" ||
        Boolean(existingOrg.claimedByEmail) ||
        (existingOrg as any).isCodeUsed === true ||
        existingOrg.isReserved === false;

      const curIsCleanId = !(org.id || "").startsWith("org-");
      const exIsCleanId = !(existingOrg.id || "").startsWith("org-");

      let winner: OfficialOrganizationRecord;
      if (isCurClaimed && !isExClaimed) {
        winner = { ...existingOrg, ...org };
      } else if (!isCurClaimed && isExClaimed) {
        winner = { ...org, ...existingOrg };
      } else if (curIsCleanId && !exIsCleanId) {
        winner = { ...existingOrg, ...org };
      } else if (!curIsCleanId && exIsCleanId) {
        winner = { ...org, ...existingOrg };
      } else {
        const curTime = new Date(org.updatedAt || org.createdAt || 0).getTime();
        const exTime = new Date(existingOrg.updatedAt || existingOrg.createdAt || 0).getTime();
        winner = curTime >= exTime ? { ...existingOrg, ...org } : { ...org, ...existingOrg };
      }

      // Always prefer a clean non-org-* id and slug when merging duplicate records
      if (curIsCleanId && !exIsCleanId) {
        winner.id = org.id;
      } else if (exIsCleanId && !curIsCleanId) {
        winner.id = existingOrg.id;
      }
      winner.slug =
        (org.slug && !org.slug.startsWith("org-") ? org.slug : "") ||
        (existingOrg.slug && !existingOrg.slug.startsWith("org-") ? existingOrg.slug : "") ||
        winner.slug ||
        "";

      if (isCurClaimed || isExClaimed) {
        winner.reservationStatus = "CLAIMED";
        winner.isReserved = false;
        winner.reservationCode = "";
        winner.claimedByEmail =
          winner.claimedByEmail || org.claimedByEmail || existingOrg.claimedByEmail || winner.setupEmail || winner.contactEmail;
        winner.setupEmail = winner.claimedByEmail;
        winner.contactEmail = winner.claimedByEmail;
      }

      result[existingIdx] = winner;
      continue;
    }

    seenKeyToIndex.set(groupKey, result.length);
    result.push(org);
  }

  return result.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
}

export function subscribeOrganizations(callback: (orgs: OfficialOrganizationRecord[]) => void): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialOrganizations();
  if (initial.length > 0) {
    callback(deduplicateOrganizations(initial));
  }

  try {
    const q = query(collection(db, COLL_ORGS));
    return onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const remoteData = snapshot.docs.map((d) => {
          const data = d.data();
          const isClaimed =
            data.reservationStatus === "CLAIMED" ||
            data.isCodeUsed === true ||
            data.isReserved === false ||
            Boolean(data.claimedByEmail) ||
            Boolean(data.claimedAt);

          const liveEmail =
            (data.claimedByEmail || data.officialContactEmail || data.contactEmail || data.setupEmail || "").trim();

          const reservationCode = isClaimed
            ? ""
            : (data.reservationCode || data.activationCode || "");

          return {
            id: d.id,
            slug: data.slug || "",
            name: data.name || data.legalName || d.id,
            codeId: data.codeId || d.id,
            legalName: data.legalName || data.name || "",
            officialContactEmail: data.officialContactEmail || liveEmail,
            category: data.category || "DEVLET_LIMAN",
            orgTypeDisplay: data.orgTypeDisplay || (data.organizationType ? String(data.organizationType).replace(/_/g, " ") : "LİMAN BAŞKANLIĞI / OTORİTE"),
            city: data.city || "Global Hub",
            country: data.country || "International",
            countryCode: data.countryCode || "GL",
            region: data.region || "GLOBAL",
            enrollmentCode: data.enrollmentCode || "MW-PARTNER-2026",
            discountRate: data.discountRate || 20,
            memberCompanyCount: data.memberCompanyCount || (Array.isArray(data.memberCompanyIds) ? data.memberCompanyIds.length : 0),
            accreditation: data.accreditation || "SOVEREIGN_PARTNER",
            status: data.status || "AKREDİTE",
            officialWebsite: data.officialWebsite || "",
            contactEmail: liveEmail,
            reservationCode,
            isReserved: !isClaimed,
            reservationStatus: isClaimed ? "CLAIMED" : (reservationCode ? "RESERVED" : undefined),
            setupPassword: data.password || data.setupPassword || "",
            setupEmail: liveEmail,
            claimedAt: data.claimedAt || "",
            claimedByEmail: isClaimed ? (data.claimedByEmail || liveEmail) : "",
            principalAuthorityName: data.principalAuthorityName || data.repName || "",
            createdAt: data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt || new Date().toISOString(),
          } as OfficialOrganizationRecord;
        });

        const deduplicated = deduplicateOrganizations(remoteData);
        orgsCache = deduplicated;
        setAdminStorageCache("organizations", deduplicated);
        callback(deduplicated);
      }
    }, (err) => {
      console.warn("[Firestore] Organization subscription error:", err);
    });
  } catch (err) {
    return () => {};
  }
}

export function getAllExistingCodes(): Set<string> {
  const codes = new Set<string>();

  // Collect from organizations cache
  for (const org of orgsCache) {
    if (org.enrollmentCode) codes.add(org.enrollmentCode.trim().toUpperCase());
    if (org.reservationCode) codes.add(org.reservationCode.trim().toUpperCase());
    if (org.codeId) codes.add(org.codeId.trim().toUpperCase());
    if (org.id) codes.add(org.id.trim().toUpperCase());
  }

  // Collect from companies cache
  for (const comp of companiesCache) {
    if ((comp as any).enrollmentCode) codes.add(String((comp as any).enrollmentCode).trim().toUpperCase());
    if ((comp as any).businessId) codes.add(String((comp as any).businessId).trim().toUpperCase());
    if (comp.slug) codes.add(comp.slug.trim().toUpperCase());
    if (comp.id) codes.add(comp.id.trim().toUpperCase());
  }

  return codes;
}

export function generateUniqueEnrollmentCode(seedName?: string): string {
  const existing = getAllExistingCodes();
  const cleanSeed = (seedName || "ORG")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 4)
    .padEnd(4, "X");

  let candidate = "";
  let attempts = 0;
  do {
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    candidate = `MW-${cleanSeed}-${randomDigits}`;
    attempts++;
  } while (existing.has(candidate) && attempts < 1000);

  return candidate;
}

export function generateUniqueReservationCode(): string {
  const existing = getAllExistingCodes();
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let candidate = "";
  let attempts = 0;
  do {
    let rand = "";
    for (let i = 0; i < 6; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    candidate = rand;
    attempts++;
  } while (existing.has(candidate) && attempts < 1000);

  return candidate;
}

export function getAllExistingEmails(): Set<string> {
  const emails = new Set<string>();

  for (const org of orgsCache) {
    if (org.setupEmail) emails.add(org.setupEmail.trim().toLowerCase());
    if (org.contactEmail) emails.add(org.contactEmail.trim().toLowerCase());
  }

  for (const comp of companiesCache) {
    if ((comp as any).setupEmail) emails.add(String((comp as any).setupEmail).trim().toLowerCase());
    if ((comp as any).officialEmail) emails.add(String((comp as any).officialEmail).trim().toLowerCase());
    if ((comp as any).email) emails.add(String((comp as any).email).trim().toLowerCase());
  }

  return emails;
}

export function generateUniqueSetupEmail(seedName?: string): string {
  const existing = getAllExistingEmails();
  const cleanSeed = (seedName || "org")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24) || "org";

  let candidate = `setup.${cleanSeed}@marineworld.city`;
  let counter = 2;
  while (existing.has(candidate)) {
    candidate = `setup.${cleanSeed}-${counter}@marineworld.city`;
    counter++;
  }

  return candidate;
}

export function generateUniqueSlug(
  name: string,
  existingSlugs: string[] = []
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
    existingSlugs.map((s) => (s || "").toLowerCase().trim()).filter(Boolean)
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

export async function addOfficialOrganization(
  org: Omit<OfficialOrganizationRecord, "id" | "createdAt" | "updatedAt">
): Promise<OfficialOrganizationRecord> {
  const existingSlugs = orgsCache
    .map((o) => (o.slug || "").toLowerCase().trim())
    .concat(orgsCache.map((o) => (o.id || "").toLowerCase().trim()))
    .filter(Boolean);

  const cleanSlug = generateUniqueSlug(org.name || org.city || "ecosystem", existingSlugs);
  const id = cleanSlug;

  // 1. Ensure collision-free Enrollment Code
  let finalEnrollmentCode = (org.enrollmentCode || "").trim().toUpperCase();
  if (!finalEnrollmentCode) {
    finalEnrollmentCode = generateUniqueEnrollmentCode(org.name || org.city);
  }

  // 2. Ensure collision-free Claim / Reservation Code
  let finalReservationCode = (org.reservationCode || "").trim().toUpperCase();
  let finalIsReserved = org.isReserved;
  if (!finalReservationCode) {
    finalReservationCode = generateUniqueReservationCode();
    finalIsReserved = true;
  }

  // 3. Ensure strictly unique collision-free setup credentials for demo / reserved ecosystems
  let finalSetupEmail = (org.setupEmail || "").trim().toLowerCase();
  if (!finalSetupEmail) {
    finalSetupEmail = generateUniqueSetupEmail(cleanSlug || org.name || org.city || "org");
  }
  const finalSetupPassword = (org.setupPassword || "Marine#2026!").trim();
  const slug = cleanSlug;

  const record: OfficialOrganizationRecord = {
    ...org,
    id,
    slug,
    enrollmentCode: finalEnrollmentCode,
    reservationCode: finalReservationCode,
    isReserved: Boolean(finalReservationCode ? finalIsReserved : false),
    reservationStatus: finalReservationCode ? (finalIsReserved ? "RESERVED" : "CLAIMED") : undefined,
    setupEmail: finalSetupEmail,
    setupPassword: finalSetupPassword,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const docRef = doc(db, COLL_ORGS, sanitizeDocKey(id));
  await setDoc(docRef, record, { merge: true });

  // Synchronize to ecosystemOrganizations, officialOrganizations and companies collections so public and hub routes resolve immediately
  try {
    await Promise.allSettled([
      setDoc(doc(db, "ecosystemOrganizations", sanitizeDocKey(id)), record, { merge: true }),
      setDoc(doc(db, "officialOrganizations", sanitizeDocKey(id)), record, { merge: true }),
      setDoc(doc(db, "companies", sanitizeDocKey(id)), {
        ...record,
        displayName: record.name,
        brandName: record.name,
        legalName: record.legalName || record.name,
        accountType: "ecosystem",
        role: "ECOSYSTEM",
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      }, { merge: true }),
    ]);
  } catch {}

  // Update local cache immediately
  orgsCache.unshift(record);
  setAdminStorageCache("organizations", orgsCache);

  await recordAuditEvent({
    eventType: "ORG_ENROLLMENT",
    actorEmail: "admin@mw.city",
    actorName: "Capt. Arthur Vance",
    actorRole: "SUPERADMIN",
    actionSummary: `Yeni Ekosistem Kuruluşu Eklendi: ${record.name} (Katılım Protokol Kodu: ${record.enrollmentCode}, Yetki Kodu: ${record.reservationCode})`,
    timestamp: new Date().toISOString(),
  });

  return record;
}

export async function updateOfficialOrganizationReservationCode(
  orgId: string,
  reservationCode: string,
  isReserved: boolean = true,
  setupEmail?: string,
  setupPassword?: string
): Promise<void> {
  const cleanCode = (reservationCode || "").trim().toUpperCase();
  const docRef = doc(db, COLL_ORGS, sanitizeDocKey(orgId));
  const now = new Date().toISOString();

  const updates: Record<string, any> = {
    reservationCode: cleanCode || null,
    activationCode: cleanCode || null,
    isReserved: Boolean(cleanCode ? isReserved : false),
    reservationStatus: cleanCode ? (isReserved ? "RESERVED" : "CLAIMED") : null,
    updatedAt: now,
  };

  if (setupEmail !== undefined && setupEmail.trim()) {
    updates.setupEmail = setupEmail.trim().toLowerCase();
  }
  if (setupPassword !== undefined && setupPassword.trim()) {
    updates.setupPassword = setupPassword.trim();
  }

  await updateDoc(docRef, updates).catch(() => setDoc(docRef, updates, { merge: true }));

  // Update local cache
  const idx = orgsCache.findIndex((o) => o.id === orgId);
  if (idx >= 0) {
    orgsCache[idx] = {
      ...orgsCache[idx],
      reservationCode: cleanCode,
      isReserved: Boolean(cleanCode ? isReserved : false),
      reservationStatus: cleanCode ? (isReserved ? "RESERVED" : "CLAIMED") : undefined,
      ...(updates.setupEmail ? { setupEmail: updates.setupEmail } : {}),
      ...(updates.setupPassword ? { setupPassword: updates.setupPassword } : {}),
      updatedAt: now,
    };
    setAdminStorageCache("organizations", orgsCache);
  }

  await recordAuditEvent({
    eventType: "ORG_ENROLLMENT",
    actorEmail: "admin@mw.city",
    actorName: "Capt. Arthur Vance",
    actorRole: "SUPERADMIN",
    actionSummary: `Ekosistem Kuruluşu Yetki Kodu ve Giriş Bilgileri Güncellendi: ${orgId} (Yetki Kodu: ${cleanCode || "TEMİZLENDİ"}, Demo/Rezerve: ${isReserved ? "EVET" : "HAYIR"}${updates.setupEmail ? `, Email: ${updates.setupEmail}` : ""})`,
    timestamp: now,
  });
}

export async function updateOfficialOrganization(
  orgId: string,
  updates: Partial<OfficialOrganizationRecord>
): Promise<void> {
  const cleanId = sanitizeDocKey(orgId);
  const docRef = doc(db, COLL_ORGS, cleanId);
  const now = new Date().toISOString();

  const payload: Record<string, any> = {
    ...updates,
    updatedAt: now,
  };
  if (updates.tagline) {
    payload.tagline = updates.tagline;
    payload.heroTitle = updates.tagline;
    payload.ecosystemSubtitle = updates.tagline;
  }
  if (updates.aboutDescription) {
    payload.aboutDescription = updates.aboutDescription;
    payload.description = updates.aboutDescription;
  }
  if (updates.enrollmentCode) {
    payload.enrollmentCode = updates.enrollmentCode.trim().toUpperCase();
    payload.businessId = payload.enrollmentCode;
    payload.mwCompanyDigitalId = payload.enrollmentCode;
  }

  await setDoc(docRef, payload, { merge: true });
  try {
    await Promise.allSettled([
      setDoc(doc(db, "officialOrganizations", cleanId), payload, { merge: true }),
      setDoc(doc(db, "companies", cleanId), payload, { merge: true }),
    ]);
    if (updates.slug && updates.slug !== cleanId) {
      const slugKey = sanitizeDocKey(updates.slug);
      await Promise.allSettled([
        setDoc(doc(db, COLL_ORGS, slugKey), { ...payload, id: orgId, slug: updates.slug }, { merge: true }),
        setDoc(doc(db, "officialOrganizations", slugKey), { ...payload, id: orgId, slug: updates.slug }, { merge: true }),
        setDoc(doc(db, "companies", slugKey), { ...payload, id: orgId, slug: updates.slug }, { merge: true }),
      ]);
    }
  } catch {}

  const idx = orgsCache.findIndex((o) => o.id === orgId || o.slug === orgId);
  if (idx >= 0) {
    orgsCache[idx] = {
      ...orgsCache[idx],
      ...payload,
    };
    setAdminStorageCache("organizations", orgsCache);
  }

  await recordAuditEvent({
    eventType: "ORG_ENROLLMENT",
    actorEmail: "admin@mw.city",
    actorName: "Capt. Arthur Vance",
    actorRole: "SUPERADMIN",
    actionSummary: `Ekosistem Kuruluşu Bilgileri Güncellendi: ${updates.name || orgId}`,
    timestamp: now,
  });
}

export async function deleteOfficialOrganization(orgId: string): Promise<void> {
  const cleanId = sanitizeDocKey(orgId);
  const targetOrg = orgsCache.find((o) => o.id === orgId);
  const orgName = targetOrg?.name || orgId;

  // 1. Delete from Firestore ecosystemOrganizations
  await deleteDoc(doc(db, COLL_ORGS, cleanId)).catch((err) => {
    console.warn("[deleteOfficialOrganization] Failed to delete from ecosystemOrganizations:", err);
  });

  if (cleanId !== orgId.toLowerCase()) {
    await deleteDoc(doc(db, COLL_ORGS, orgId.toLowerCase())).catch(() => {});
  }

  // 2. Update local cache immediately
  orgsCache = orgsCache.filter((o) => o.id !== orgId && o.id !== cleanId);
  setAdminStorageCache("organizations", orgsCache);

  // 3. Record audit event
  await recordAuditEvent({
    eventType: "ORG_ENROLLMENT",
    actorEmail: "admin@mw.city",
    actorName: "Capt. Arthur Vance",
    actorRole: "SUPERADMIN",
    actionSummary: `Ekosistem Kuruluşu Silindi: ${orgName} (${orgId})`,
    timestamp: new Date().toISOString(),
  });
}

// -------------------------------------------------------------
// 3. SECTOR CITY ADVERTISEMENTS & DIGITAL PROPERTIES
// -------------------------------------------------------------

/**
 * Builds unified live AdvertisementRecord list by merging:
 * 1. Live Firestore `reservationIntents`
 * 2. Live Firestore `commercialOffers`
 * 3. Live Firestore `commercialAgreements`
 * 4. Live Firestore `properties`
 */
function synthesizeAdsList(): AdvertisementRecord[] {
  const recordsMap = new Map<string, AdvertisementRecord>();

  // 1. All Reservation Intents from Firestore (Applications from Company Studio)
  intentsCache.forEach((intent) => {
    const price = intent.commercialTermsSnapshot?.price || 18000;
    const monthlyPrice = Math.round(price / 12);
    const tier = intent.commercialTermsSnapshot?.tier || "FLAGSHIP";

    // Check if there is an explicit admin approval offer or active agreement in Firestore
    const matchedAg = agreementsCache.find(
      (a) =>
        (a.reservationIntentId && a.reservationIntentId === intent.intentId) ||
        (intent.canonicalPropertyKey && a.canonicalPropertyKey === intent.canonicalPropertyKey && (a.contractStatus as any) !== "CANCELLED" && (a.contractStatus as any) !== "TERMINATED")
    );
    const matchedOffer = offersCache.find(
      (o) =>
        (o.reservationIntentId && o.reservationIntentId === intent.intentId) ||
        (intent.canonicalPropertyKey && o.canonicalPropertyKey === intent.canonicalPropertyKey && (o.status as any) !== "CANCELLED" && (o.status as any) !== "EXPIRED")
    );

    let status: "İNCELEMEDE" | "ONAYLANDI" | "ÖDEME_BEKLİYOR" | "YAYINDA" | "REDDEDİLDİ" = "İNCELEMEDE";
    if ((intent.status as any) === "DECLINED" || (intent.status as any) === "CANCELLED" || (intent.status as any) === "REJECTED") {
      status = "REDDEDİLDİ";
    } else if (matchedAg && matchedAg.contractStatus === "ACTIVE") {
      status = "YAYINDA";
    } else if (matchedAg && (matchedAg.contractStatus === "PAYMENT_CONFIRMED" || matchedAg.billingStatus === "PAID")) {
      status = "ONAYLANDI";
    } else if (matchedOffer && (intent.status === "OFFER_CREATED" || matchedOffer.status === "ISSUED")) {
      status = "ONAYLANDI";
    } else {
      // STRICTLY PENDING REVIEW (Yeni başvuru onaylanmadan kesinlikle ONAYLI olamaz)
      status = "İNCELEMEDE";
    }

    const rawReqTime = intent.requestedAt || (intent as any).createdAt || (intent as any).timestamp;
    let createdDate: string;
    if (rawReqTime) {
      createdDate = typeof rawReqTime === "number" ? new Date(rawReqTime).toISOString() : new Date(rawReqTime).toISOString();
    } else {
      const match = (intent.intentId || "").match(/intent-(\d+)/);
      if (match) {
        createdDate = new Date(parseInt(match[1], 10)).toISOString();
      } else {
        createdDate = new Date().toISOString();
      }
    }

    recordsMap.set(intent.intentId, {
      id: intent.intentId,
      intentId: intent.intentId,
      offerId: matchedOffer?.offerId,
      agreementId: matchedAg?.agreementId,
      canonicalPropertyKey: intent.canonicalPropertyKey,
      sponsorCompanyName: intent.companyName || intent.companyId,
      sponsorCompanyId: intent.companyId,
      campaignTitle: (intent as any).creativeHeadline || intent.notes || `${tier} Real Estate Placement Application`,
      creativeHeadline: (intent as any).creativeHeadline,
      reservationNotes: intent.notes,
      requestedBy: (intent as any).applicantName || intent.requestedBy,
      companyEmail: (intent as any).companyEmail,
      companyPhone: (intent as any).companyPhone,
      sectorCityId: intent.cityId,
      sectorCityName: `${(intent.cityId || "").toUpperCase()}.CITY`,
      country: intent.regionCode === "MEDITERRANEAN" ? "Monaco" : intent.regionCode === "NORTHERN_EUROPE" ? "Norway" : "Netherlands",
      countryCode: intent.regionCode === "MEDITERRANEAN" ? "MC" : intent.regionCode === "NORTHERN_EUROPE" ? "NO" : "NL",
      slotType: tier === "LANDMARK" ? "DIGITAL_PROPERTY_FLAGSHIP" : "DIGITAL_PROPERTY_DISTRICTS",
      slotTypeName: `DIGITAL PROPERTY ${tier}`,
      regionEdition: intent.regionCode,
      monthlyPrice,
      monthlyPriceDisplay: `$${monthlyPrice}/ay`,
      annualPrice: price,
      status,
      paymentDueAt: matchedOffer?.expiresAt,
      startDate: matchedAg?.startDate || matchedOffer?.startDate,
      endDate: matchedAg?.endDate || matchedOffer?.endDate,
      paymentStatus: matchedAg?.billingStatus === "PAID" || matchedAg?.contractStatus === "ACTIVE" ? "PAID" : "UNPAID",
      isPaid: matchedAg?.billingStatus === "PAID" || matchedAg?.contractStatus === "ACTIVE" || false,
      paidAmount: (matchedAg?.billingStatus === "PAID" || matchedAg?.contractStatus === "ACTIVE") ? (matchedAg.totalContractValue || matchedAg.annualRate || price) : 0,
      createdAt: createdDate,
      updatedAt: createdDate,
    } as AdvertisementRecord);
  });

  // 2. All Commercial Offers (3-Day Payment Window)
  offersCache.forEach((off) => {
    const monthlyPrice = Math.round((off.annualRate || 18000) / 12);
    const id = off.reservationIntentId || off.offerId;
    const isCancelled = off.status === "CANCELLED" || off.status === "EXPIRED" || off.status === "DECLINED";

    if (recordsMap.has(id)) {
      const existing = recordsMap.get(id)!;
      let newStatus = existing.status;
      if (isCancelled) {
        if (existing.status !== "YAYINDA") {
          newStatus = "REDDEDİLDİ";
        }
      } else if (existing.status === "İNCELEMEDE" && (off.status === "ISSUED" || off.status === "ACCEPTED")) {
        newStatus = "ONAYLANDI";
      }

      recordsMap.set(id, {
        ...existing,
        offerId: off.offerId,
        canonicalPropertyKey: off.canonicalPropertyKey || existing.canonicalPropertyKey,
        status: newStatus,
        paymentDueAt: off.expiresAt,
        startDate: off.startDate || existing.startDate,
        endDate: off.endDate || existing.endDate,
        annualPrice: off.annualRate || existing.annualPrice,
        monthlyPrice,
        monthlyPriceDisplay: `$${monthlyPrice}/ay`,
      });
    } else {
      recordsMap.set(off.offerId, {
        id: off.offerId,
        offerId: off.offerId,
        intentId: off.reservationIntentId,
        canonicalPropertyKey: off.canonicalPropertyKey,
        sponsorCompanyName: off.companyName,
        sponsorCompanyId: off.companyId,
        campaignTitle: `${off.tier} Showroom Placement (3 Gün Ödeme Süresi)`,
        sectorCityId: off.cityId,
        sectorCityName: `${(off.cityId || "").toUpperCase()}.CITY`,
        country: off.regionCode === "MEDITERRANEAN" ? "Monaco" : "International",
        countryCode: "GL",
        slotType: off.tier === "LANDMARK" ? "DIGITAL_PROPERTY_FLAGSHIP" : "DIGITAL_PROPERTY_DISTRICTS",
        slotTypeName: `DIGITAL PROPERTY ${off.tier}`,
        regionEdition: off.regionCode,
        monthlyPrice,
        monthlyPriceDisplay: `$${monthlyPrice}/ay`,
        annualPrice: off.annualRate,
        status: isCancelled ? "REDDEDİLDİ" : "ONAYLANDI",
        paymentDueAt: off.expiresAt,
        paymentStatus: "UNPAID",
        isPaid: false,
        startDate: off.startDate,
        endDate: off.endDate,
        createdAt: off.createdAt || new Date().toISOString(),
        updatedAt: off.createdAt || new Date().toISOString(),
      } as AdvertisementRecord);
    }
  });

  // 3. All Commercial Agreements (1-Year Active Live & Confirmed Payments)
  agreementsCache.forEach((ag) => {
    const isAct = ag.contractStatus === "ACTIVE";
    const isCancelled = (ag.contractStatus as any) === "CANCELLED" || (ag.contractStatus as any) === "TERMINATED" || (ag.billingStatus as any) === "CANCELLED";
    const isPaid = isAct || ag.contractStatus === "PAYMENT_CONFIRMED" || ag.billingStatus === "PAID" || ag.billingStatus === "CONFIRMED";
    const isPayPending = !isPaid && (ag.contractStatus === "PAYMENT_PENDING" || ag.contractStatus === "CONTRACT_PENDING" || ag.billingStatus === "PENDING");
    const monthlyPrice = Math.round((ag.annualRate || 18000) / 12);
    
    // Find matching record by reservationIntentId, offerId, agreementId, or canonicalPropertyKey
    let matchedKey: string | null = null;
    if (ag.reservationIntentId && recordsMap.has(ag.reservationIntentId)) {
      matchedKey = ag.reservationIntentId;
    } else if (ag.offerId && recordsMap.has(ag.offerId)) {
      matchedKey = ag.offerId;
    } else if (recordsMap.has(ag.agreementId)) {
      matchedKey = ag.agreementId;
    } else if (ag.canonicalPropertyKey) {
      for (const [key, rec] of recordsMap.entries()) {
        if (rec.canonicalPropertyKey === ag.canonicalPropertyKey) {
          matchedKey = key;
          break;
        }
      }
    }

    if (matchedKey && recordsMap.has(matchedKey)) {
      const existing = recordsMap.get(matchedKey)!;
      let newStatus = existing.status;
      if (isCancelled) {
        newStatus = "REDDEDİLDİ";
      } else if (isAct) {
        newStatus = "YAYINDA";
      } else if (isPaid) {
        newStatus = "ONAYLANDI";
      } else if (isPayPending) {
        newStatus = "ÖDEME_BEKLİYOR";
      }

      recordsMap.set(matchedKey, {
        ...existing,
        agreementId: ag.agreementId,
        offerId: ag.offerId || existing.offerId,
        canonicalPropertyKey: ag.canonicalPropertyKey || existing.canonicalPropertyKey,
        status: newStatus,
        startDate: ag.startDate || existing.startDate,
        endDate: ag.endDate || existing.endDate,
        annualPrice: ag.annualRate || existing.annualPrice,
        monthlyPrice,
        monthlyPriceDisplay: `$${monthlyPrice}/ay`,
        paymentStatus: isPaid ? "PAID" : isPayPending ? "PENDING" : existing.paymentStatus,
        isPaid: isPaid || existing.isPaid,
        paidAmount: isPaid ? (ag.totalContractValue || ag.annualRate || existing.annualPrice) : existing.paidAmount,
        paidAt: isPaid ? (ag.activatedAt || ag.acceptedAt || ag.createdAt) : undefined,
        billingMethod: ag.billingMethod || existing.billingMethod || "STRIPE",
        paymentReference: ag.billingSubscriptionRef || ag.billingCustomerRef || ag.billingAgreementRef,
        updatedAt: ag.activatedAt || ag.acceptedAt || ag.createdAt || existing.updatedAt,
      });
    } else if (!isCancelled) {
      recordsMap.set(ag.agreementId, {
        id: ag.agreementId,
        agreementId: ag.agreementId,
        offerId: ag.offerId,
        reservationIntentId: ag.reservationIntentId,
        canonicalPropertyKey: ag.canonicalPropertyKey,
        sponsorCompanyName: ag.companyName,
        sponsorCompanyId: ag.companyId,
        campaignTitle: `${ag.tier} Landmark Sponsorship & Spatial Billboard`,
        sectorCityId: ag.cityId,
        sectorCityName: `${(ag.cityId || "").toUpperCase()}.CITY`,
        country: ag.regionCode === "MEDITERRANEAN" ? "Monaco" : ag.regionCode === "NORTHERN_EUROPE" ? "Norway" : "Netherlands",
        countryCode: ag.regionCode === "MEDITERRANEAN" ? "MC" : ag.regionCode === "NORTHERN_EUROPE" ? "NO" : "NL",
        slotType: ag.tier === "LANDMARK" ? "DIGITAL_PROPERTY_FLAGSHIP" : "DIGITAL_PROPERTY_DISTRICTS",
        slotTypeName: `DIGITAL PROPERTY ${ag.tier}`,
        regionEdition: ag.regionCode,
        monthlyPrice,
        monthlyPriceDisplay: `$${monthlyPrice}/ay`,
        annualPrice: ag.annualRate,
        status: isAct ? "YAYINDA" : isPaid ? "ONAYLANDI" : isPayPending ? "ÖDEME_BEKLİYOR" : "ONAYLANDI",
        paymentStatus: isPaid ? "PAID" : isPayPending ? "PENDING" : "UNPAID",
        isPaid,
        paidAmount: isPaid ? (ag.totalContractValue || ag.annualRate) : 0,
        paidAt: isPaid ? (ag.activatedAt || ag.acceptedAt || ag.createdAt) : undefined,
        billingMethod: ag.billingMethod || "STRIPE",
        paymentReference: ag.billingSubscriptionRef || ag.billingCustomerRef || ag.billingAgreementRef,
        startDate: ag.startDate,
        endDate: ag.endDate,
        createdAt: ag.createdAt || new Date().toISOString(),
        updatedAt: ag.activatedAt || ag.acceptedAt || ag.createdAt,
      } as AdvertisementRecord);
    }
  });

  // 4. Any direct active tenant properties in Firestore
  propertiesCache.forEach((prop) => {
    if (prop.tenantCompanyId && (prop.commercialStatus === "ACTIVE" || prop.availabilityStatus === "ACTIVE")) {
      const propId = `prop-${sanitizeDocKey(prop.canonicalPropertyKey)}`;
      const hasMatch = Array.from(recordsMap.values()).some(
        (r) =>
          r.canonicalPropertyKey === prop.canonicalPropertyKey ||
          (r.sponsorCompanyId === prop.tenantCompanyId && (r.id === propId || r.campaignTitle === prop.propertyName))
      );
      if (!hasMatch) {
        const monthlyPrice = Math.round((prop.price || 18000) / 12);
        recordsMap.set(propId, {
          id: propId,
          canonicalPropertyKey: prop.canonicalPropertyKey,
          sponsorCompanyName: prop.tenantCompanyName || prop.tenantCompanyId,
          sponsorCompanyId: prop.tenantCompanyId,
          campaignTitle: prop.propertyName || prop.frontageDescription,
          frontageDescription: prop.frontageDescription,
          sectorCityId: prop.cityId,
          sectorCityName: `${(prop.cityId || "").toUpperCase()}.CITY`,
          country: "Monaco",
          countryCode: "MC",
          slotType: prop.tier === "LANDMARK" ? "DIGITAL_PROPERTY_FLAGSHIP" : "DIGITAL_PROPERTY_DISTRICTS",
          slotTypeName: `DIGITAL PROPERTY ${prop.tier}`,
          regionEdition: prop.regionCode,
          monthlyPrice,
          monthlyPriceDisplay: `$${monthlyPrice}/ay`,
          annualPrice: prop.price || 18000,
          status: "YAYINDA",
          paymentStatus: "PAID",
          isPaid: true,
          paidAmount: prop.price || 18000,
          startDate: prop.termDetails?.startDate,
          endDate: prop.termDetails?.endDate,
          createdAt: (prop as any).updatedAt || prop.termDetails?.startDate || "2024-01-01T00:00:00.000Z",
          updatedAt: (prop as any).updatedAt || "2024-01-01T00:00:00.000Z",
        } as AdvertisementRecord);
      }
    }
  });

  // 5. Enrich all advertisement records with live company profile and creative metadata
  const enrichedList = Array.from(recordsMap.values()).map((rec) => {
    const sponsorCompId = (rec.sponsorCompanyId || "").trim().toLowerCase();
    const sponsorCompName = (rec.sponsorCompanyName || "").trim().toLowerCase();

    const comp = companiesCache.find((c) => {
      if (!c) return false;
      const cId = (c.id || "").trim().toLowerCase();
      const cSlug = (c.slug || "").trim().toLowerCase();
      const cName = (c.name || "").trim().toLowerCase();
      const cLegal = (c.legalName || "").trim().toLowerCase();

      return (
        (sponsorCompId && (cId === sponsorCompId || cSlug === sponsorCompId)) ||
        (sponsorCompName && (cName === sponsorCompName || cLegal === sponsorCompName))
      );
    });

    const prop = propertiesCache.find((p) => {
      if (!p) return false;
      const canonicalKey = (p.canonicalPropertyKey || "").trim();
      const recKey = (rec.canonicalPropertyKey || "").trim();
      const recId = (rec.id || "").trim();
      const tenantCompId = (p.tenantCompanyId || "").trim().toLowerCase();

      return (
        (recKey && canonicalKey === recKey) ||
        (recId && canonicalKey === recId) ||
        (canonicalKey && sanitizeDocKey(canonicalKey) === recId.replace(/^prop-/, "")) ||
        (sponsorCompId && tenantCompId && tenantCompId === sponsorCompId)
      );
    });

    const creative = (prop as any)?.creative;

    const companyLegalName = comp?.legalName || comp?.name || rec.companyLegalName || rec.sponsorCompanyName;
    const companyEmail = rec.companyEmail || comp?.contactEmail || (comp as any)?.email || "";
    const companyPhone = rec.companyPhone || comp?.contactPhone || comp?.phone || "";
    const requestedBy = rec.requestedBy || (rec as any)?.applicantName || companyEmail || "Yetkili";
    const reservationNotes = rec.reservationNotes || (rec as any)?.notes || "";
    const creativeHeadline = rec.creativeHeadline || creative?.headline || rec.campaignTitle;

    return {
      ...rec,
      companyLegalName,
      companyEmail,
      companyPhone,
      requestedBy,
      reservationNotes,
      creativeHeadline,
      companyWebsite: comp?.website || rec.companyWebsite,
      companyIndustry: comp?.industry || rec.companyIndustry || "Maritime Services",
      companyCity: comp?.city || rec.companyCity,
      companyCountry: comp?.country || rec.companyCountry || rec.country,
      companyLogoUrl: comp?.logoUrl || comp?.coverImage || creative?.logoUrl || rec.companyLogoUrl,
      companyCoverImage: comp?.coverImage || rec.companyCoverImage,
      companyDescription: comp?.description || (comp as any)?.shortDescription || rec.companyDescription,
      companyVerificationStatus: comp?.verificationStatus || rec.companyVerificationStatus,
      creativeSubheadline: creative?.subheadline || rec.creativeSubheadline,
      creativeDescription: creative?.description || prop?.frontageDescription || rec.frontageDescription || rec.creativeDescription,
      creativeMediaUrl: creative?.mediaUrl || creative?.bannerUrl || comp?.coverImage || rec.bannerImageUrl || rec.creativeMediaUrl,
      creativeLogoUrl: creative?.logoUrl || comp?.coverImage || rec.creativeLogoUrl,
      creativeCtaLabel: creative?.ctaLabel || rec.creativeCtaLabel || "EXPLORE SHOWROOM",
      creativeCtaHref: creative?.ctaHref || rec.creativeCtaHref || `/companies/${rec.sponsorCompanyId}`,
      frontageDescription: prop?.frontageDescription || rec.frontageDescription,
    };
  });

  const getRecordTimestamp = (rec: AdvertisementRecord): number => {
    const idMatch = (rec.id || "").match(/(?:intent|off|agr)-(\d{10,14})/) || (rec.intentId || "").match(/intent-(\d{10,14})/);
    const idTs = idMatch ? parseInt(idMatch[1], 10) : 0;
    let createdTs = 0;
    if (rec.createdAt) {
      const parsed = new Date(rec.createdAt).getTime();
      if (!isNaN(parsed) && parsed > 0) createdTs = parsed;
    }
    let updatedTs = 0;
    if (rec.updatedAt) {
      const parsed = new Date(rec.updatedAt).getTime();
      if (!isNaN(parsed) && parsed > 0) updatedTs = parsed;
    }
    return Math.max(idTs, createdTs, updatedTs);
  };

  return enrichedList.sort((a, b) => getRecordTimestamp(b) - getRecordTimestamp(a));
}

let adsGlobalListenerCallback: ((ads: AdvertisementRecord[]) => void) | null = null;

export function subscribeAdvertisements(callback: (ads: AdvertisementRecord[]) => void): Unsubscribe {
  adsGlobalListenerCallback = callback;
  const unsubs: Unsubscribe[] = [];

  const updateAll = () => {
    const list = synthesizeAdsList();
    if (list.length > 0) {
      setAdminStorageCache("advertisements", list);
    }
    callback(list);
  };

  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialAdvertisements();
  if (initial.length > 0) {
    callback(initial);
  }

  // Immediate initial load from Firestore
  (async () => {
    try {
      const [intentsSnap, offersSnap, agreementsSnap, propsSnap] = await Promise.all([
        getDocs(collection(db, COLL_INTENTS)).catch(() => null),
        getDocs(collection(db, COLL_OFFERS)).catch(() => null),
        getDocs(collection(db, COLL_AGREEMENTS)).catch(() => null),
        getDocs(collection(db, COLL_PROPERTIES)).catch(() => null),
      ]);

      if (intentsSnap && !intentsSnap.empty) {
        intentsCache = intentsSnap.docs.map((d) => ({ ...d.data(), intentId: d.id } as CommercialReservationIntent));
        setAdminStorageCache("intents", intentsCache);
      }
      if (offersSnap && !offersSnap.empty) {
        offersCache = offersSnap.docs.map((d) => ({ ...d.data(), offerId: d.id } as CommercialOffer));
        setAdminStorageCache("offers", offersCache);
      }
      if (agreementsSnap && !agreementsSnap.empty) {
        agreementsCache = agreementsSnap.docs.map((d) => ({ ...d.data(), agreementId: d.id } as CommercialAgreement));
        setAdminStorageCache("agreements", agreementsCache);
      }
      if (propsSnap && !propsSnap.empty) {
        propertiesCache = propsSnap.docs.map((d) => d.data() as CommercialDigitalProperty);
        setAdminStorageCache("properties", propertiesCache);
      }
      updateAll();
    } catch (err) {
      console.warn("[Firestore] Initial ads fetch fallback:", err);
      updateAll();
    }
  })();

  try {
    // Listen to Intents
    unsubs.push(
      onSnapshot(collection(db, COLL_INTENTS), (snap) => {
        intentsCache = snap.docs.map((d) => ({ ...d.data(), intentId: d.id } as CommercialReservationIntent));
        setAdminStorageCache("intents", intentsCache);
        updateAll();
      })
    );

    // Listen to Offers
    unsubs.push(
      onSnapshot(collection(db, COLL_OFFERS), (snap) => {
        offersCache = snap.docs.map((d) => ({ ...d.data(), offerId: d.id } as CommercialOffer));
        setAdminStorageCache("offers", offersCache);
        updateAll();
      })
    );

    // Listen to Agreements
    unsubs.push(
      onSnapshot(collection(db, COLL_AGREEMENTS), (snap) => {
        agreementsCache = snap.docs.map((d) => ({ ...d.data(), agreementId: d.id } as CommercialAgreement));
        setAdminStorageCache("agreements", agreementsCache);
        updateAll();
      })
    );

    // Listen to Properties
    unsubs.push(
      onSnapshot(collection(db, COLL_PROPERTIES), (snap) => {
        propertiesCache = snap.docs.map((d) => d.data() as CommercialDigitalProperty);
        setAdminStorageCache("properties", propertiesCache);
        updateAll();
      })
    );
  } catch (err) {
    console.warn("[Firestore] Advertisements multi-collection subscription fallback:", err);
    updateAll();
  }

  return () => {
    unsubs.forEach((u) => u());
    adsGlobalListenerCallback = null;
  };
}

/**
 * ADMIN ACTION: Onayla (Approve reservation intent, generate offer with 3-day payment deadline)
 */
export async function approveReservationIntentAndIssueOffer(
  intentIdOrAdId: string,
  operatorActor: string = "Capt. Arthur Vance"
): Promise<{ success: boolean; offerId?: string }> {
  const allAds = synthesizeAdsList();
  const matchedAd = allAds.find(
    (a) =>
      a.id === intentIdOrAdId ||
      a.intentId === intentIdOrAdId ||
      a.offerId === intentIdOrAdId ||
      a.agreementId === intentIdOrAdId
  );

  // 1. Try finding intent in cache or matched ad
  let intent = intentsCache.find(
    (i) =>
      i.intentId === intentIdOrAdId ||
      i.canonicalPropertyKey === intentIdOrAdId ||
      (matchedAd?.intentId && i.intentId === matchedAd.intentId)
  );
  
  if (!intent) {
    try {
      const snap = await getDoc(doc(db, COLL_INTENTS, intentIdOrAdId));
      if (snap.exists()) {
        intent = snap.data() as CommercialReservationIntent;
      }
    } catch {
      // Continue search
    }
  }

  // 2. Try matching via property in cache
  if (!intent) {
    const cleanKey = intentIdOrAdId.replace(/^prop-/, "").replace(/__/g, "::");
    const prop = propertiesCache.find(
      (p) =>
        p.canonicalPropertyKey === intentIdOrAdId ||
        p.canonicalPropertyKey === cleanKey ||
        sanitizeDocKey(p.canonicalPropertyKey) === intentIdOrAdId.replace(/^prop-/, "") ||
        p.slotId === intentIdOrAdId ||
        p.slotId === cleanKey
    );

    if (prop) {
      const companyId = prop.tenantCompanyId || matchedAd?.sponsorCompanyId || "platform-company";
      const companyName = prop.tenantCompanyName || matchedAd?.sponsorCompanyName || companyId;
      intent = {
        intentId: matchedAd?.intentId || `intent-${Date.now()}`,
        companyId,
        companyName,
        cityId: prop.cityId || matchedAd?.sectorCityId || "supplychain",
        regionCode: prop.regionCode || matchedAd?.regionEdition || "GLOBAL",
        slotId: prop.slotId || cleanKey,
        canonicalPropertyKey: prop.canonicalPropertyKey,
        status: "PENDING_REVIEW",
        requestedAt: new Date().toISOString(),
        requestedBy: "company-studio",
        commercialTermsSnapshot: {
          tier: prop.tier || "FLAGSHIP",
          pricingModel: prop.pricingModel || "ANNUAL",
          price: prop.price || matchedAd?.annualPrice || 18000,
          currency: prop.currency || "USD",
          billingPeriod: prop.billingPeriod || "YEAR",
          termLengthMonths: 12,
          autoRenew: true,
        },
      };
    }
  }

  // 3. If still not found, construct directly from matched advertisement record
  if (!intent && matchedAd) {
    const cleanKey = matchedAd.id.replace(/^prop-/, "").replace(/__/g, "::");
    intent = {
      intentId: matchedAd.intentId || `intent-${Date.now()}`,
      companyId: matchedAd.sponsorCompanyId || "unassigned-company",
      companyName: matchedAd.sponsorCompanyName || "Maritime Partner",
      cityId: matchedAd.sectorCityId || "supplychain",
      regionCode: matchedAd.regionEdition || "GLOBAL",
      slotId: matchedAd.id,
      canonicalPropertyKey: cleanKey,
      status: "PENDING_REVIEW",
      requestedAt: matchedAd.createdAt || new Date().toISOString(),
      requestedBy: "company-studio",
      commercialTermsSnapshot: {
        tier: matchedAd.slotType === "DIGITAL_PROPERTY_FLAGSHIP" ? "LANDMARK" : "FLAGSHIP",
        pricingModel: "ANNUAL",
        price: matchedAd.annualPrice || 18000,
        currency: "USD",
        billingPeriod: "YEAR",
        termLengthMonths: 12,
        autoRenew: true,
      },
    };
  }

  if (!intent) {
    throw new Error(`Reservation Intent or Advertisement ${intentIdOrAdId} not found.`);
  }

  // Quota enforcement: Landmark max 1, Districts max 3, Presence max 3
  const targetCity = (intent.cityId || "").toLowerCase();
  const targetRegion = (intent.regionCode || "GLOBAL").toUpperCase();
  const targetTier = intent.commercialTermsSnapshot?.tier || "FLAGSHIP";
  const maxQuota = targetTier === "LANDMARK" ? 1 : 3;

  const currentOccupiedCount = allAds.filter((a) => {
    if (a.id === intentIdOrAdId || a.intentId === intent?.intentId) return false;
    const aCity = (a.sectorCityId || "").toLowerCase();
    const aRegion = (a.regionEdition || "GLOBAL").toUpperCase();
    const aTier = a.slotType === "DIGITAL_PROPERTY_FLAGSHIP" ? "LANDMARK" : a.slotType === "DIGITAL_PROPERTY_COMPANY_PRESENCE" ? "PRESENCE" : "FLAGSHIP";
    const isOccupied = a.status === "YAYINDA" || a.status === "ONAYLANDI" || a.status === "ÖDEME_BEKLİYOR";
    return aCity === targetCity && aRegion === targetRegion && aTier === targetTier && isOccupied;
  }).length;

  if (currentOccupiedCount >= maxQuota) {
    throw new Error(
      `Kapasite Kısıtlaması: ${targetCity.toUpperCase()} (${targetRegion}) için ${targetTier} alanında maksimum ${maxQuota} onaylı sponsor limiti dolmuştur. 4. kişi onaylanamaz.`
    );
  }

  const now = new Date();
  // EXACT 3 DAYS DEADLINE FOR PAYMENT
  const expiresAt = new Date(now.getTime() + 3 * 24 * 3600 * 1000).toISOString();
  
  // 1 YEAR TERM LENGTH (365 Days)
  const termStartDate = now.toISOString();
  const termEndDate = new Date(now.getTime() + 365 * 24 * 3600 * 1000).toISOString();

  const offerId = `off-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const annualRate = intent.commercialTermsSnapshot.price || 18000;

  const offer: CommercialOffer = {
    offerId,
    reservationIntentId: intent.intentId,
    companyId: intent.companyId,
    companyName: intent.companyName,
    propertyKey: intent.canonicalPropertyKey,
    canonicalPropertyKey: intent.canonicalPropertyKey,
    cityId: intent.cityId,
    regionCode: intent.regionCode,
    slotId: intent.slotId,
    tier: intent.commercialTermsSnapshot.tier,
    price: annualRate,
    currency: intent.commercialTermsSnapshot.currency || "USD",
    billingPeriod: "YEAR",
    termMonths: 12,
    annualRate,
    totalContractValue: annualRate,
    startDate: termStartDate,
    endDate: termEndDate,
    autoRenew: true,
    createdBy: operatorActor,
    createdAt: now.toISOString(),
    expiresAt, // 3-DAY DEADLINE
    status: "ISSUED",
    isImmutable: true,
    conditions: [
      "Başvuru onaylandı. 3 gün içerisinde ödeme tamamlanmalıdır.",
      "Ödeme sonrası reklamınız 1 yıl boyunca kesintisiz yayında olacaktır.",
      "Stripe ve Google Cloud Marketplace faturalandırma desteği mevcuttur.",
    ],
  };

  const batch = writeBatch(db);

  // 1. Save Offer
  const offerRef = doc(db, COLL_OFFERS, offerId);
  batch.set(offerRef, sanitizeUndefined(offer), { merge: true });

  // 2. Update Intent
  const intentRef = doc(db, COLL_INTENTS, intent.intentId);
  batch.set(
    intentRef,
    sanitizeUndefined({
      status: "OFFER_CREATED",
      offerId,
      reviewedBy: operatorActor,
      reviewedAt: now.toISOString(),
      reviewNotes: "Admin tarafından onaylandı. 3 gün ödeme süreli teklif iletildi.",
    }),
    { merge: true }
  );

  // 3. Update Property
  const safePropKey = sanitizeDocKey(intent.canonicalPropertyKey);
  const propRef = doc(db, COLL_PROPERTIES, safePropKey);
  batch.set(
    propRef,
    sanitizeUndefined({
      availabilityStatus: "RESERVED",
      commercialStatus: "OFFERED",
      tenantCompanyId: intent.companyId,
      tenantCompanyName: intent.companyName,
      heldAt: now.toISOString(),
      holdExpiresAt: expiresAt,
    }),
    { merge: true }
  );

  // 4. Update tenant subcollections
  const tenantOfferRef = doc(db, COLL_COMPANIES, intent.companyId, "commercialOffers", offerId);
  batch.set(tenantOfferRef, sanitizeUndefined(offer), { merge: true });

  const tenantIntentRef = doc(db, COLL_COMPANIES, intent.companyId, "reservationIntents", intent.intentId);
  batch.set(
    tenantIntentRef,
    sanitizeUndefined({
      status: "OFFER_CREATED",
      offerId,
      reviewedBy: operatorActor,
      reviewedAt: now.toISOString(),
    }),
    { merge: true }
  );

  await batch.commit();

  await recordAuditEvent({
    eventType: "PROPERTY_OFFER_ISSUED",
    actorEmail: "admin@mw.city",
    actorName: operatorActor,
    actorRole: "SUPERADMIN",
    actionSummary: `${intent.companyName} firmasının ${intent.canonicalPropertyKey} mülk başvurusu onaylandı. 3 gün ödeme süreli teklif iletildi ($${annualRate}/yıl).`,
    timestamp: now.toISOString(),
  });

  return { success: true, offerId };
}

/**
 * ADMIN ACTION: Reddet / İptal Et (Decline/Cancel reservation intent or offer)
 */
export async function declineReservationIntent(
  intentIdOrAdId: string,
  reason: string = "Operatör tarafından reddedildi."
): Promise<void> {
  const allAds = synthesizeAdsList();
  const matchedAd = allAds.find(
    (a) =>
      a.id === intentIdOrAdId ||
      a.intentId === intentIdOrAdId ||
      a.offerId === intentIdOrAdId ||
      a.agreementId === intentIdOrAdId ||
      a.canonicalPropertyKey === intentIdOrAdId
  );

  const targetIntentId = matchedAd?.intentId || (intentIdOrAdId.startsWith("intent-") ? intentIdOrAdId : undefined);
  const targetOfferId = matchedAd?.offerId || (intentIdOrAdId.startsWith("off-") ? intentIdOrAdId : undefined);
  const targetAgreementId = matchedAd?.agreementId || (intentIdOrAdId.startsWith("agr-") ? intentIdOrAdId : undefined);
  const targetCanonicalKey = matchedAd?.canonicalPropertyKey || (intentIdOrAdId.includes("::") ? intentIdOrAdId : undefined);
  const companyId = matchedAd?.sponsorCompanyId;

  const now = new Date().toISOString();

  // 1. Update intent in Firestore
  if (targetIntentId) {
    try {
      const intentRef = doc(db, COLL_INTENTS, targetIntentId);
      await setDoc(intentRef, {
        status: "DECLINED",
        reviewNotes: reason,
        reviewedAt: now,
      }, { merge: true });

      if (companyId) {
        await setDoc(doc(db, COLL_COMPANIES, companyId, "reservationIntents", targetIntentId), {
          status: "DECLINED",
          reviewNotes: reason,
          reviewedAt: now,
        }, { merge: true }).catch(() => {});
      }
    } catch (err) {
      console.warn("[Firebase Admin] Decline intent Firestore update:", err);
    }
  }

  // 2. Cancel offer if exists
  if (targetOfferId) {
    try {
      await setDoc(doc(db, COLL_OFFERS, targetOfferId), {
        status: "CANCELLED",
        updatedAt: now,
      }, { merge: true });

      if (companyId) {
        await setDoc(doc(db, COLL_COMPANIES, companyId, "commercialOffers", targetOfferId), {
          status: "CANCELLED",
          updatedAt: now,
        }, { merge: true }).catch(() => {});
      }
    } catch {}
  }

  // 3. Cancel agreement if exists
  if (targetAgreementId) {
    try {
      await setDoc(doc(db, COLL_AGREEMENTS, targetAgreementId), {
        contractStatus: "CANCELLED",
        billingStatus: "CANCELLED",
        updatedAt: now,
      }, { merge: true });

      if (companyId) {
        await setDoc(doc(db, COLL_COMPANIES, companyId, "commercialAgreements", targetAgreementId), {
          contractStatus: "CANCELLED",
          billingStatus: "CANCELLED",
          updatedAt: now,
        }, { merge: true }).catch(() => {});
      }
    } catch {}
  }

  // 4. Release property hold in Firestore
  if (targetCanonicalKey) {
    try {
      const safeKey = sanitizeDocKey(targetCanonicalKey);
      if (safeKey) {
        const propPayload = {
          availabilityStatus: "AVAILABLE",
          commercialStatus: "AVAILABLE",
          tenantCompanyId: null,
          tenantCompanyName: null,
          updatedAt: now,
        };
        await setDoc(doc(db, COLL_PROPERTIES, safeKey), propPayload, { merge: true });

        if (companyId) {
          const slotId = targetCanonicalKey?.split("::")[2] || "lm-01";
          await setDoc(doc(db, COLL_COMPANIES, companyId, "commercialInventory", slotId), propPayload, { merge: true }).catch(() => {});
        }
      }
    } catch (err) {
      console.warn("[Firebase Admin] Release property on decline:", err);
    }
  }

  // 5. Update local caches immediately
  if (targetIntentId || targetCanonicalKey) {
    intentsCache = intentsCache.map((i) =>
      (targetIntentId && i.intentId === targetIntentId) || (targetCanonicalKey && i.canonicalPropertyKey === targetCanonicalKey)
        ? { ...i, status: "DECLINED", reviewNotes: reason }
        : i
    );
  }
  if (targetOfferId || targetCanonicalKey || targetIntentId) {
    offersCache = offersCache.map((o) =>
      (targetOfferId && o.offerId === targetOfferId) ||
      (targetIntentId && o.reservationIntentId === targetIntentId) ||
      (targetCanonicalKey && o.canonicalPropertyKey === targetCanonicalKey)
        ? { ...o, status: "CANCELLED" }
        : o
    );
  }
  if (targetAgreementId || targetCanonicalKey || targetIntentId) {
    agreementsCache = agreementsCache.map((a) =>
      (targetAgreementId && a.agreementId === targetAgreementId) ||
      (targetIntentId && a.reservationIntentId === targetIntentId) ||
      (targetCanonicalKey && a.canonicalPropertyKey === targetCanonicalKey)
        ? { ...a, contractStatus: "CANCELLED" as any, billingStatus: "CANCELLED" as any }
        : a
    );
  }
  if (targetCanonicalKey) {
    propertiesCache = propertiesCache.map((p) =>
      p.canonicalPropertyKey === targetCanonicalKey
        ? { ...p, availabilityStatus: "AVAILABLE", commercialStatus: "AVAILABLE", tenantCompanyId: undefined, tenantCompanyName: undefined }
        : p
    );
  }

  if (adsGlobalListenerCallback) {
    adsGlobalListenerCallback(synthesizeAdsList());
  }

  await recordAuditEvent({
    eventType: "PROPERTY_RELEASED",
    actorEmail: "admin@mw.city",
    actorName: "Capt. Arthur Vance",
    actorRole: "SUPERADMIN",
    actionSummary: `${matchedAd?.sponsorCompanyName || "Başvuru"} için yapılan ${targetCanonicalKey || targetIntentId} mülk başvurusu/teklifi reddedildi ve iptal edildi.`,
    timestamp: now,
  });
}

/**
 * ADMIN ACTION: Yayına Al / Doğrudan Aktif Et (Activate for 1 full year)
 */
export async function activateCommercialPropertyDirectly(
  propertyKeyOrAgreementId: string,
  operatorActor: string = "Capt. Arthur Vance"
): Promise<void> {
  const allAds = synthesizeAdsList();
  const matchedAd = allAds.find(
    (a) =>
      a.id === propertyKeyOrAgreementId ||
      a.intentId === propertyKeyOrAgreementId ||
      a.offerId === propertyKeyOrAgreementId ||
      a.agreementId === propertyKeyOrAgreementId ||
      a.canonicalPropertyKey === propertyKeyOrAgreementId
  );

  const now = new Date();
  const termStartDate = now.toISOString();
  const termEndDate = new Date(now.getTime() + 365 * 24 * 3600 * 1000).toISOString(); // 1 FULL YEAR (365 DAYS)

  const companyId = matchedAd?.sponsorCompanyId || "platform-client";
  const companyName = matchedAd?.companyLegalName || matchedAd?.sponsorCompanyName || companyId;
  const canonicalPropertyKey = matchedAd?.canonicalPropertyKey || propertyKeyOrAgreementId;
  const cityId = matchedAd?.sectorCityId || "global";
  const regionCode = matchedAd?.regionEdition || "GLO";
  const slotId = canonicalPropertyKey.includes("::") ? canonicalPropertyKey.split("::")[2] : "lm-01";
  const tier = matchedAd?.slotType === "DIGITAL_PROPERTY_FLAGSHIP" ? "LANDMARK" : matchedAd?.slotType === "DIGITAL_PROPERTY_COMPANY_PRESENCE" ? "PRESENCE" : "FLAGSHIP";
  const maxQuota = tier === "LANDMARK" ? 1 : 3;
  const targetCity = (matchedAd?.sectorCityId || cityId || "").toLowerCase();
  const targetRegion = (matchedAd?.regionEdition || regionCode || "GLOBAL").toUpperCase();

  const currentOccupiedCount = allAds.filter((a) => {
    if (a.id === propertyKeyOrAgreementId || (matchedAd?.intentId && a.intentId === matchedAd.intentId) || (matchedAd?.agreementId && a.agreementId === matchedAd.agreementId)) return false;
    const aCity = (a.sectorCityId || "").toLowerCase();
    const aRegion = (a.regionEdition || "GLOBAL").toUpperCase();
    const aTier = a.slotType === "DIGITAL_PROPERTY_FLAGSHIP" ? "LANDMARK" : a.slotType === "DIGITAL_PROPERTY_COMPANY_PRESENCE" ? "PRESENCE" : "FLAGSHIP";
    const isOccupied = a.status === "YAYINDA";
    return aCity === targetCity && aRegion === targetRegion && aTier === tier && isOccupied;
  }).length;

  if (currentOccupiedCount >= maxQuota) {
    throw new Error(
      `Yayın Kısıtlaması: ${targetCity.toUpperCase()} (${targetRegion}) için ${tier} alanında maksimum ${maxQuota} yayında sponsor kapasitesi dolmuştur. 4. kişi yayına alınamaz.`
    );
  }

  const annualRate = matchedAd?.annualPrice || 18000;
  const currency = "USD";

  const agreementId = matchedAd?.agreementId || `agr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const offerId = matchedAd?.offerId;
  const intentId = matchedAd?.intentId;

  const finalAgreement: any = {
    agreementId,
    offerId,
    reservationIntentId: intentId,
    companyId,
    companyName,
    propertyKey: canonicalPropertyKey,
    canonicalPropertyKey,
    cityId,
    regionCode,
    slotId,
    tier,
    currency,
    annualRate,
    termMonths: 12,
    totalContractValue: annualRate,
    startDate: termStartDate,
    endDate: termEndDate,
    autoRenew: true,
    contractStatus: "ACTIVE",
    billingStatus: "PAID",
    billingMethod: matchedAd?.billingMethod || "STRIPE",
    createdAt: matchedAd?.createdAt || now.toISOString(),
    createdBy: operatorActor,
    acceptedAt: now.toISOString(),
    acceptedBy: operatorActor,
    activatedAt: now.toISOString(),
    activatedBy: operatorActor,
  };

  // 1. Save CommercialAgreement to global & company subcollection
  const agrRef = doc(db, COLL_AGREEMENTS, agreementId);
  const tenantAgrRef = doc(db, COLL_COMPANIES, companyId, "commercialAgreements", agreementId);
  await Promise.all([
    setDoc(agrRef, finalAgreement, { merge: true }),
    setDoc(tenantAgrRef, finalAgreement, { merge: true }),
  ]);

  // 2. Update Property to ACTIVE with 1-Year Term
  const safeKey = sanitizeDocKey(canonicalPropertyKey);
  if (safeKey) {
    const propRef = doc(db, COLL_PROPERTIES, safeKey);
    const tenantPropRef = doc(db, COLL_COMPANIES, companyId, "commercialInventory", slotId);
    const propertyPayload = {
      canonicalPropertyKey,
      propertyKey: canonicalPropertyKey,
      cityId,
      regionCode,
      slotId,
      tier,
      availabilityStatus: "ACTIVE",
      commercialStatus: "ACTIVE",
      tenantCompanyId: companyId,
      tenantCompanyName: companyName,
      termDetails: {
        startDate: termStartDate,
        endDate: termEndDate,
        termLengthMonths: 12,
        autoRenew: true,
      },
      updatedAt: now.toISOString(),
    };

    await Promise.all([
      setDoc(propRef, propertyPayload, { merge: true }),
      setDoc(tenantPropRef, propertyPayload, { merge: true }),
    ]);

    // Update in-memory propertiesCache
    const propIndex = propertiesCache.findIndex((p) => p.canonicalPropertyKey === canonicalPropertyKey);
    if (propIndex >= 0) {
      propertiesCache[propIndex] = {
        ...propertiesCache[propIndex],
        ...propertyPayload,
      } as any;
    } else {
      propertiesCache.push(propertyPayload as any);
    }
  }

  // 3. Update Offer if exists
  if (offerId) {
    const offRef = doc(db, COLL_OFFERS, offerId);
    const tenantOffRef = doc(db, COLL_COMPANIES, companyId, "commercialOffers", offerId);
    await Promise.all([
      setDoc(offRef, { status: "ACCEPTED", updatedAt: now.toISOString() }, { merge: true }),
      setDoc(tenantOffRef, { status: "ACCEPTED", updatedAt: now.toISOString() }, { merge: true }),
    ]);
    offersCache = offersCache.map((o) =>
      o.offerId === offerId ? { ...o, status: "ACCEPTED" } : o
    );
  }

  // 4. Update Reservation Intent if exists
  if (intentId) {
    const intRef = doc(db, COLL_INTENTS, intentId);
    const tenantIntRef = doc(db, COLL_COMPANIES, companyId, "reservationIntents", intentId);
    await Promise.all([
      setDoc(intRef, { status: "ACTIVE", reviewedAt: now.toISOString(), updatedAt: now.toISOString() }, { merge: true }),
      setDoc(tenantIntRef, { status: "ACTIVE", reviewedAt: now.toISOString(), updatedAt: now.toISOString() }, { merge: true }),
    ]);
    intentsCache = intentsCache.map((i) =>
      i.intentId === intentId ? { ...i, status: "ACTIVE" as any } : i
    );
  }

  // 5. Update local cache immediately
  agreementsCache = [finalAgreement, ...agreementsCache.filter((a) => a.agreementId !== agreementId)];
  if (adsGlobalListenerCallback) {
    adsGlobalListenerCallback(synthesizeAdsList());
  }

  await recordAuditEvent({
    eventType: "PROPERTY_ACTIVATED",
    actorEmail: "admin@mw.city",
    actorName: operatorActor,
    actorRole: "SUPERADMIN",
    actionSummary: `${companyName} firmasının ${canonicalPropertyKey} mülk reklamı 1 YIL BOYUNCA AKTİF EDİLDİ (${new Date(termStartDate).toLocaleDateString()} - ${new Date(termEndDate).toLocaleDateString()}).`,
    timestamp: now.toISOString(),
  });
}

/**
 * ADMIN ACTION: Durdur / Pasife Al (Suspend / Pause commercial property placement)
 */
export async function suspendCommercialPropertyDirectly(
  propertyKeyOrAgreementId: string,
  operatorActor: string = "Capt. Arthur Vance"
): Promise<void> {
  const allAds = synthesizeAdsList();
  const matchedAd = allAds.find(
    (a) =>
      a.id === propertyKeyOrAgreementId ||
      a.intentId === propertyKeyOrAgreementId ||
      a.offerId === propertyKeyOrAgreementId ||
      a.agreementId === propertyKeyOrAgreementId ||
      a.canonicalPropertyKey === propertyKeyOrAgreementId
  );

  const canonicalPropertyKey = matchedAd?.canonicalPropertyKey || propertyKeyOrAgreementId;
  const safeKey = sanitizeDocKey(canonicalPropertyKey.replace(/^prop-/, "").replace(/__/g, "::"));
  
  if (safeKey) {
    const propRef = doc(db, COLL_PROPERTIES, safeKey);
    await setDoc(propRef, {
      availabilityStatus: "SUSPENDED",
      commercialStatus: "SUSPENDED",
      updatedAt: new Date().toISOString(),
    }, { merge: true });
  }

  if (matchedAd?.agreementId) {
    await setDoc(doc(db, COLL_AGREEMENTS, matchedAd.agreementId), {
      contractStatus: "SUSPENDED",
      updatedAt: new Date().toISOString(),
    }, { merge: true }).catch(() => {});
  }

  // Update local cache
  propertiesCache = propertiesCache.map((p) =>
    p.canonicalPropertyKey === canonicalPropertyKey ? { ...p, commercialStatus: "SUSPENDED" as any } : p
  );
  if (adsGlobalListenerCallback) {
    adsGlobalListenerCallback(synthesizeAdsList());
  }

  await recordAuditEvent({
    eventType: "PROPERTY_SUSPENDED",
    actorEmail: "admin@mw.city",
    actorName: operatorActor,
    actorRole: "SUPERADMIN",
    actionSummary: `${canonicalPropertyKey} reklamı geçici olarak pasife alındı / durduruldu.`,
    timestamp: new Date().toISOString(),
  });
}

/**
 * ADMIN ACTION: Serbest Bırak / Sil (Release / Delete property from tenant)
 */
export async function releaseCommercialPropertyDirectly(
  propertyKeyOrAgreementId: string,
  operatorActor: string = "Capt. Arthur Vance"
): Promise<void> {
  const allAds = synthesizeAdsList();
  const matchedAd = allAds.find(
    (a) =>
      a.id === propertyKeyOrAgreementId ||
      a.intentId === propertyKeyOrAgreementId ||
      a.offerId === propertyKeyOrAgreementId ||
      a.agreementId === propertyKeyOrAgreementId ||
      a.canonicalPropertyKey === propertyKeyOrAgreementId
  );

  const canonicalPropertyKey = matchedAd?.canonicalPropertyKey || propertyKeyOrAgreementId;
  const safeKey = sanitizeDocKey(canonicalPropertyKey.replace(/^prop-/, "").replace(/__/g, "::"));

  if (safeKey) {
    const propRef = doc(db, COLL_PROPERTIES, safeKey);
    await setDoc(propRef, {
      availabilityStatus: "AVAILABLE",
      commercialStatus: "AVAILABLE",
      tenantCompanyId: null,
      tenantCompanyName: null,
      termDetails: null,
      creative: null,
      updatedAt: new Date().toISOString(),
    }, { merge: true });
  }

  if (matchedAd?.agreementId) {
    await setDoc(doc(db, COLL_AGREEMENTS, matchedAd.agreementId), {
      contractStatus: "TERMINATED",
      updatedAt: new Date().toISOString(),
    }, { merge: true }).catch(() => {});
  }

  // Update local cache
  propertiesCache = propertiesCache.map((p) =>
    p.canonicalPropertyKey === canonicalPropertyKey
      ? { ...p, availabilityStatus: "AVAILABLE", commercialStatus: "AVAILABLE", tenantCompanyId: undefined }
      : p
  );
  agreementsCache = agreementsCache.filter((a) => a.agreementId !== matchedAd?.agreementId);
  intentsCache = intentsCache.filter((i) => i.canonicalPropertyKey !== canonicalPropertyKey);
  offersCache = offersCache.filter((o) => o.canonicalPropertyKey !== canonicalPropertyKey);

  if (adsGlobalListenerCallback) {
    adsGlobalListenerCallback(synthesizeAdsList());
  }

  await recordAuditEvent({
    eventType: "PROPERTY_RELEASED",
    actorEmail: "admin@mw.city",
    actorName: operatorActor,
    actorRole: "SUPERADMIN",
    actionSummary: `${canonicalPropertyKey} reklam sözleşmesi silindi ve mülk tekrar genel başvuruya açıldı.`,
    timestamp: new Date().toISOString(),
  });
}

// -------------------------------------------------------------
// 4. SUPPORT & INQUIRY MESSAGES (100% Live Firestore)
// -------------------------------------------------------------

export function subscribeSupportMessages(callback: (msgs: SupportMessageRecord[]) => void): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialSupportMessages();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(collection(db, COLL_SUPPORT));
    return onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const remote = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderName: data.senderName || data.name || "Enterprise Member",
            companyName: data.companyName || "Maritime Partner",
            companyId: data.companyId || "",
            email: data.email || data.senderEmail || "",
            subject: data.subject || data.title || "Platform Commercial Inquiry",
            body: data.body || data.message || "",
            priority: data.priority || "NORMAL",
            status: data.status || "OPEN",
            timestamp: data.timestamp || data.createdAt ? new Date(data.timestamp || data.createdAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "Bugün",
            replies: data.messages || data.replies || [],
          } as SupportMessageRecord;
        });

        supportCache = remote;
        setAdminStorageCache("support", remote);
        callback(remote);
      }
    }, (err) => {
      console.warn("[Firestore] Support subscription error:", err);
    });
  } catch (err) {
    return () => {};
  }
}

export async function replyToSupportMessage(
  messageId: string,
  replyText: string,
  sender: string = "Capt. Arthur Vance",
  role: string = "SUPERADMIN"
): Promise<void> {
  const replyObj = {
    id: `rep-${Date.now()}`,
    sender,
    role,
    body: replyText,
    timestamp: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
  };

  const docRef = doc(db, COLL_SUPPORT, sanitizeDocKey(messageId));
  const snap = await getDoc(docRef);
  const existingReplies = snap.exists() ? (snap.data().replies || snap.data().messages || []) : [];

  await updateDoc(docRef, {
    status: "IN_PROGRESS",
    replies: [...existingReplies, replyObj],
    updatedAt: new Date().toISOString(),
  }).catch(() => setDoc(docRef, { status: "IN_PROGRESS", replies: [replyObj] }, { merge: true }));
}

export async function updateSupportStatus(messageId: string, status: SupportMessageRecord["status"]): Promise<void> {
  const docRef = doc(db, COLL_SUPPORT, sanitizeDocKey(messageId));
  await updateDoc(docRef, { status, updatedAt: new Date().toISOString() }).catch(() => {});
}

// -------------------------------------------------------------
// 5. AUDIT LOGS & TELEMETRY (100% Live Firestore)
// -------------------------------------------------------------

export function subscribeAuditLogs(callback: (logs: AuditEvent[]) => void): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialAuditLogs();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(collection(db, COLL_AUDIT), limit(100));
    return onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const remote = snapshot.docs.map((d) => ({ ...d.data(), id: d.id } as AuditEvent));
        auditCache = remote;
        setAdminStorageCache("audit", remote);
        callback(remote);
      }
    }, (err) => {
      console.warn("[Firestore] Audit subscription error:", err);
    });
  } catch (err) {
    return () => {};
  }
}

export async function recordAuditEvent(event: Omit<AuditEvent, "id">): Promise<AuditEvent> {
  const id = `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const record: AuditEvent = {
    ...event,
    id,
  };

  const docRef = doc(db, COLL_AUDIT, id);
  await setDoc(docRef, record, { merge: true }).catch(() => {});
  return record;
}





/**
 * Real-time Dynamic ARR & Revenue Telemetry
 */
export function getTelemetryRevenue(): TelemetryRevenueData {
  // Calculate Stripe Subscribers & Total from live active companies
  const activeCompanies = companiesCache.filter((c) => c.operatingStatus === "AKTİF");
  const stripeMonthly = activeCompanies.reduce((sum, c) => sum + (c.packagePriceMonthly || 599), 0);
  
  // Calculate Live Ads Revenue from Active Agreements
  const activeAgreements = agreementsCache.filter((a) => a.contractStatus === "ACTIVE");
  const adsMonthly = activeAgreements.reduce((sum, a) => sum + Math.round(a.annualRate / 12), 0);
  
  // GCP Marketplace Enterprise Agreements
  const gcpAgreements = agreementsCache.filter((a) => a.contractStatus === "ACTIVE" && a.billingMethod === "GOOGLE_CLOUD_MARKETPLACE");
  const gcpMonthly = gcpAgreements.reduce((sum, a) => sum + Math.round(a.annualRate / 12), 0);

  const monthlyTotal = stripeMonthly + gcpMonthly + adsMonthly;
  if (monthlyTotal === 0 && INITIAL_REVENUE_TELEMETRY.arrTotal > 0) {
    return INITIAL_REVENUE_TELEMETRY;
  }
  const arrTotal = monthlyTotal * 12;

  const stripeShare = monthlyTotal > 0 ? Math.round((stripeMonthly / monthlyTotal) * 100) : 0;
  const gcpShare = monthlyTotal > 0 ? Math.round((gcpMonthly / monthlyTotal) * 100) : 0;
  const adsShare = monthlyTotal > 0 ? Math.max(0, 100 - stripeShare - gcpShare) : 0;

  return {
    arrTotal,
    monthlyTotal,
    stripe: {
      monthly: stripeMonthly,
      activeSubscribers: activeCompanies.length,
      sharePercentage: stripeShare,
      status: "CANLI BAĞLI",
    },
    gcpMarketplace: {
      monthly: gcpMonthly,
      enterpriseLicenses: gcpAgreements.length,
      sharePercentage: gcpShare,
      status: "GCP PRODUCTION",
    },
    cityAds: {
      monthly: adsMonthly,
      activeContracts: activeAgreements.length,
      sharePercentage: adsShare,
      status: "ESCROW DIRECT",
    },
  };
}

// -------------------------------------------------------------
// 6. ADMIN USERS & ROLES
// -------------------------------------------------------------

export function subscribeAdminUsers(callback: (users: AdminUser[]) => void): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialAdminUsers();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(collection(db, COLL_ADMIN_USERS));
    return onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const remote = snapshot.docs.map((d) => ({ ...d.data(), id: d.id } as AdminUser));
        adminUsersCache = remote;
        setAdminStorageCache("admin_users", remote);
        callback(remote);
      }
    }, (err) => {
      console.warn("[Firestore] AdminUsers subscription error:", err);
    });
  } catch {
    return () => {};
  }
}

export async function addAdminUser(user: Omit<AdminUser, "id" | "createdAt">): Promise<AdminUser> {
  const id = `user-${Date.now()}`;
  const record: AdminUser = {
    ...user,
    id,
    createdAt: new Date().toISOString(),
  };

  const docRef = doc(db, COLL_ADMIN_USERS, id);
  await setDoc(docRef, record, { merge: true });
  return record;
}





/**
 * Create a new manual advertisement reservation intent from Admin Panel
 */
export async function createManualAdvertisementIntent(
  adData: Omit<AdvertisementRecord, "id" | "createdAt" | "updatedAt">
): Promise<string> {
  const now = new Date().toISOString();
  const intentId = `intent-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const companySlug = adData.sponsorCompanyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const companyId = `comp-${companySlug || "platform"}`;

  const slotCode =
    adData.slotType === "DIGITAL_PROPERTY_FLAGSHIP"
      ? "LM-01"
      : adData.slotType === "DIGITAL_PROPERTY_DISTRICTS"
      ? "FS-01"
      : "PR-01";

  const rawKey =
    adData.canonicalPropertyKey ||
    `${adData.sectorCityId}::${adData.regionEdition}::${slotCode}`;

  const tier: CommercialPropertyTier =
    adData.slotType === "DIGITAL_PROPERTY_FLAGSHIP"
      ? "LANDMARK"
      : adData.slotType === "DIGITAL_PROPERTY_DISTRICTS"
      ? "FLAGSHIP"
      : "PRESENCE";

  const annualPrice = adData.annualPrice || (adData.monthlyPrice || 3750) * 12;

  const intentRecord: CommercialReservationIntent = {
    intentId,
    companyId,
    companyName: adData.sponsorCompanyName,
    cityId: adData.sectorCityId,
    regionCode: adData.regionEdition,
    slotId: slotCode,
    canonicalPropertyKey: rawKey,
    status: "PENDING_REVIEW",
    requestedAt: now,
    requestedBy: "admin-desk",
    notes: adData.campaignTitle,
    commercialTermsSnapshot: {
      tier,
      pricingModel: "ANNUAL",
      price: annualPrice,
      currency: "USD",
      billingPeriod: "YEAR",
      termLengthMonths: 12,
      autoRenew: true,
    },
  };

  const propertyRecord: CommercialDigitalProperty = {
    cityId: adData.sectorCityId,
    regionCode: adData.regionEdition,
    slotId: slotCode,
    canonicalPropertyKey: rawKey,
    propertyName: `${adData.sponsorCompanyName} · ${adData.slotTypeName}`,
    frontageDescription: adData.campaignTitle,
    tier,
    tierName: adData.slotTypeName,
    tenantCompanyId: companyId,
    tenantCompanyName: adData.sponsorCompanyName,
    availabilityStatus: "RESERVED",
    commercialStatus: "RESERVED",
    pricingModel: "ANNUAL",
    price: annualPrice,
    currency: "USD",
    billingPeriod: "YEAR",
    locationSpecification: `${adData.sectorCityName} (${adData.regionEdition})`,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, COLL_INTENTS, intentId), sanitizeUndefined(intentRecord), { merge: true });
    batch.set(doc(db, COLL_PROPERTIES, sanitizeDocKey(rawKey)), sanitizeUndefined(propertyRecord), { merge: true });
    await batch.commit();
  } catch (e) {
    console.warn("[Firebase Admin] Manual ad intent creation fallback:", e);
  }

  // Update local caches
  intentsCache = [intentRecord, ...intentsCache];
  propertiesCache = [propertyRecord, ...propertiesCache.filter((p) => p.canonicalPropertyKey !== rawKey)];

  if (adsGlobalListenerCallback) {
    adsGlobalListenerCallback(synthesizeAdsList());
  }

  await recordAuditEvent({
    eventType: "PROPERTY_OFFER_ISSUED",
    actorEmail: "admin@mw.city",
    actorName: "SuperAdmin Desk",
    actorRole: "SUPERADMIN",
    actionSummary: `Yeni reklam alanı tanımlandı: ${adData.sponsorCompanyName} (${rawKey}) — $${adData.monthlyPrice}/ay ($${annualPrice}/yıl).`,
    timestamp: now,
  });

  return intentId;
}

// -------------------------------------------------------------
// 7. EMAIL STUDIO USERS & CAMPAIGNS (Live Firestore)
// -------------------------------------------------------------

export function subscribeEmailStudioUsers(
  callback: (users: EmailStudioUser[]) => void
): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialEmailStudioUsers();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(collection(db, COLL_EMAIL_STUDIO_USERS), orderBy("createdAt", "desc"));
    return onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => ({
            ...d.data(),
            id: d.id,
          })) as EmailStudioUser[];
          emailUsersCache = list;
          setAdminStorageCache("email_users", list);
          callback(list);
        }
      },
      () => {
        // Fallback without orderBy
        const qSimple = collection(db, COLL_EMAIL_STUDIO_USERS);
        return onSnapshot(qSimple, (snapshot) => {
          if (!snapshot.empty) {
            const list = snapshot.docs.map((d) => ({
              ...d.data(),
              id: d.id,
            })) as EmailStudioUser[];
            emailUsersCache = list;
            setAdminStorageCache("email_users", list);
            callback(list);
          }
        });
      }
    );
  } catch {
    return () => {};
  }
}

export async function addEmailStudioUser(
  user: Omit<EmailStudioUser, "id" | "createdAt">
): Promise<EmailStudioUser> {
  const id = `user-${Date.now()}`;
  const record: EmailStudioUser = {
    ...user,
    id,
    email: user.email.trim().toLowerCase(),
    createdAt: new Date().toISOString(),
  };

  await setDoc(doc(db, COLL_EMAIL_STUDIO_USERS, id), record, { merge: true });
  return record;
}





export async function updateEmailStudioUser(
  id: string,
  updates: Partial<EmailStudioUser>
): Promise<void> {
  await updateDoc(doc(db, COLL_EMAIL_STUDIO_USERS, id), updates);
}

export async function deleteEmailStudioUser(id: string): Promise<void> {
  await deleteDoc(doc(db, COLL_EMAIL_STUDIO_USERS, id));
}

export function subscribeEmailStudioCampaigns(
  callback: (campaigns: EmailStudioCampaign[]) => void
): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialEmailStudioCampaigns();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(
      collection(db, COLL_EMAIL_STUDIO_CAMPAIGNS),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => ({
            ...d.data(),
            id: d.id,
          })) as EmailStudioCampaign[];
          emailCampaignsCache = list;
          setAdminStorageCache("email_campaigns", list);
          callback(list);
        }
      },
      () => {
        const qSimple = collection(db, COLL_EMAIL_STUDIO_CAMPAIGNS);
        return onSnapshot(qSimple, (snapshot) => {
          if (!snapshot.empty) {
            const list = snapshot.docs.map((d) => ({
              ...d.data(),
              id: d.id,
            })) as EmailStudioCampaign[];
            emailCampaignsCache = list;
            setAdminStorageCache("email_campaigns", list);
            callback(list);
          }
        });
      }
    );
  } catch {
    return () => {};
  }
}

export async function deleteEmailStudioCampaign(id: string): Promise<void> {
  await deleteDoc(doc(db, COLL_EMAIL_STUDIO_CAMPAIGNS, id));
}

// -------------------------------------------------------------
// 8. HELP CENTER REQUESTS & INQUIRIES (Live Firestore)
// -------------------------------------------------------------

export function subscribeHelpRequests(
  callback: (requests: HelpRequest[]) => void
): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialHelpRequests();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(
      collection(db, COLL_HELP_REQUESTS),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => ({
            ...d.data(),
            id: d.id,
          })) as HelpRequest[];
          helpRequestsCache = list;
          setAdminStorageCache("help_requests", list);
          callback(list);
        }
      },
      () => {
        const qSimple = collection(db, COLL_HELP_REQUESTS);
        return onSnapshot(qSimple, (snapshot) => {
          if (!snapshot.empty) {
            const list = snapshot.docs.map((d) => ({
              ...d.data(),
              id: d.id,
            })) as HelpRequest[];
            helpRequestsCache = list;
            setAdminStorageCache("help_requests", list);
            callback(list);
          }
        });
      }
    );
  } catch {
    return () => {};
  }
}

export async function updateHelpRequestStatus(
  id: string,
  status: HelpRequest["status"],
  adminNotes?: string
): Promise<void> {
  const docRef = doc(db, COLL_HELP_REQUESTS, id);
  const updates: Record<string, any> = {
    status,
    updatedAt: new Date().toISOString(),
  };
  if (adminNotes !== undefined) {
    updates.adminNotes = adminNotes;
  }
  await updateDoc(docRef, updates);
}

export async function deleteHelpRequest(id: string): Promise<void> {
  await deleteDoc(doc(db, COLL_HELP_REQUESTS, id));
}

export async function hashPassword(password: string): Promise<string> {
  if (!password) return "";
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return "h_" + Math.abs(hash).toString(16).padStart(16, "0");
}

export function subscribeReservedCompanies(
  callback: (companies: ReservedCompany[]) => void
): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialReservedCompanies();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(
      collection(db, COLL_RESERVED_COMPANIES),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => ({
            ...d.data(),
            id: d.id,
          })) as ReservedCompany[];
          reservedCompaniesCache = list;
          setAdminStorageCache("reserved_companies", list);
          callback(list);
        }
      },
      () => {
        // Fallback without orderBy in case index is building
        const qSimple = collection(db, COLL_RESERVED_COMPANIES);
        return onSnapshot(qSimple, (snapshot) => {
          if (!snapshot.empty) {
            const list = snapshot.docs.map((d) => ({
              ...d.data(),
              id: d.id,
            })) as ReservedCompany[];
            reservedCompaniesCache = list;
            setAdminStorageCache("reserved_companies", list);
            callback(list);
          }
        });
      }
    );
  } catch {
    return () => {};
  }
}

export async function createReservedCompany(data: {
  displayName: string;
  legalName?: string;
  slug: string;
  sectorCityId: string;
  sectorCityName?: string;
  setupEmail?: string;
  setupPassword?: string;
  reservationCode?: string;
  notes?: string;
  collectionId?: string;
  collectionIds?: string[];
}): Promise<ReservedCompany> {
  const cleanSlug = data.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
  const cleanDisplayName = data.displayName.trim();
  const cleanLegalName = (data.legalName || cleanDisplayName).trim();
  const cleanSetupEmail = (data.setupEmail || `setup.${cleanSlug}@marineworld.city`).trim().toLowerCase();
  const cleanPassword = data.setupPassword || "Marine#2026!";
  const passwordHash = await hashPassword(cleanPassword);
  const now = new Date().toISOString();

  let reservationCode = (data.reservationCode || "").trim().toUpperCase();
  const usedCodes = new Set(
    reservedCompaniesCache
      .map((c) => (c.reservationCode || "").trim().toUpperCase())
      .filter(Boolean)
  );
  if (!reservationCode || reservationCode.length !== 6 || usedCodes.has(reservationCode)) {
    // If numeric 6-digit code is already taken, bump sequentially within its block
    const parsedNum = /^\d{6}$/.test(reservationCode) ? parseInt(reservationCode, 10) : NaN;
    if (!isNaN(parsedNum) && parsedNum >= 100000 && parsedNum <= 999999) {
      let candidate = parsedNum + 1;
      while (candidate <= 999999 && usedCodes.has(String(candidate).padStart(6, "0"))) {
        candidate += 1;
      }
      reservationCode =
        candidate <= 999999
          ? String(candidate).padStart(6, "0")
          : generateUniqueReservationCode();
    } else {
      let nextCode = generateUniqueReservationCode();
      while (usedCodes.has(nextCode)) {
        nextCode = generateUniqueReservationCode();
      }
      reservationCode = nextCode;
    }
  }

  const businessTwinUrl = `https://marineworld.city/${cleanSlug}`;
  const claimUrl = `https://marineworld.city/${cleanSlug}/claim`;
  const workspaceUrl = `https://marineworld.city/login`;

  const targetCollectionIds = Array.from(
    new Set(
      [
        ...(data.collectionId ? [data.collectionId] : []),
        ...(Array.isArray(data.collectionIds) ? data.collectionIds : []),
      ].filter(Boolean)
    )
  );

  const record: ReservedCompany = {
    id: cleanSlug,
    companyId: cleanSlug,
    displayName: cleanDisplayName,
    legalName: cleanLegalName,
    slug: cleanSlug,
    sectorCityId: data.sectorCityId || "shipyard",
    sectorCityName: data.sectorCityName || "Shipyard & Superyacht City",
    setupEmail: cleanSetupEmail,
    setupPassword: cleanPassword,
    passwordHash,
    reservationCode,
    isReserved: true,
    reservationStatus: "RESERVED",
    businessTwinUrl,
    claimUrl,
    workspaceUrl,
    notes: data.notes || "",
    ...(targetCollectionIds.length > 0 ? { collectionIds: targetCollectionIds } : {}),
    createdAt: now,
    updatedAt: now,
  };

  // 1. Save in reserved_companies
  await setDoc(doc(db, COLL_RESERVED_COMPANIES, cleanSlug), sanitizeUndefined(record));

  // 2. Save in companies collection with isReserved: true so admin can log in immediately
  const companyDocPayload: Record<string, any> = {
    id: cleanSlug,
    businessId: `MW-${cleanSlug.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`,
    slug: cleanSlug,
    displayName: cleanDisplayName,
    legalName: cleanLegalName,
    name: cleanDisplayName,
    email: cleanSetupEmail,
    officialEmail: cleanSetupEmail,
    passwordHash,
    plainPasswordDraft: cleanPassword,
    isReserved: true,
    reservationCode,
    reservationStatus: "RESERVED",
    claimUrl,
    businessTwinUrl,
    status: "ACTIVE",
    lifecycleStatus: "ACTIVE",
    onboardingCompleted: true,
    onboardingStep: 7,
    primarySectorCityId: data.sectorCityId || "shipyard",
    sectorCityIds: [data.sectorCityId || "shipyard"],
    sectorId: "marine",
    platformId: "marineworld",
    presenceTier: "STANDARD",
    verificationStatus: "VERIFIED",
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, COLL_COMPANIES, cleanSlug), companyDocPayload, { merge: true });

  // 3. If created inside / assigned to one or more collections, register it immediately
  for (const colId of targetCollectionIds) {
    try {
      await addCompaniesToReservedCollection(colId, [cleanSlug]);
    } catch (err) {
      console.warn("[createReservedCompany] Could not attach company to collection:", colId, err);
    }
  }

  return record;
}





export async function fixDuplicateReservedCompanyCodes(
  updates: Array<{ id: string; reservationCode: string }>
): Promise<void> {
  if (!updates || updates.length === 0) return;
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  for (const item of updates) {
    const cleanCode = (item.reservationCode || "").trim().toUpperCase();
    if (!item.id || !cleanCode) continue;
    batch.set(
      doc(db, COLL_RESERVED_COMPANIES, item.id),
      { reservationCode: cleanCode, updatedAt: now },
      { merge: true }
    );
    batch.set(
      doc(db, COLL_COMPANIES, item.id),
      { reservationCode: cleanCode, updatedAt: now },
      { merge: true }
    );
  }
  await batch.commit();
}

export async function deleteReservedCompany(id: string): Promise<void> {
  await deleteDoc(doc(db, COLL_RESERVED_COMPANIES, id));
  await deleteDoc(doc(db, COLL_COMPANIES, id));

  // Clean up deleted company ID from any collections referencing it
  try {
    const snap = await getDocs(collection(db, COLL_RESERVED_COLLECTIONS));
    const now = new Date().toISOString();
    const updates: Promise<any>[] = [];
    snap.docs.forEach((d) => {
      const data = d.data();
      const ids: string[] = Array.isArray(data.companyIds) ? data.companyIds : [];
      if (ids.includes(id)) {
        updates.push(
          updateDoc(doc(db, COLL_RESERVED_COLLECTIONS, d.id), {
            companyIds: ids.filter((x) => x !== id),
            updatedAt: now,
          })
        );
      }
    });
    if (updates.length > 0) {
      await Promise.all(updates);
    }
  } catch (err) {
    console.warn("[deleteReservedCompany] Collection reference cleanup warning:", err);
  }
}

// -------------------------------------------------------------
// 9. RESERVED COMPANY COLLECTIONS (Live Firestore)
// -------------------------------------------------------------

export function subscribeReservedCollections(
  callback: (collections: ReservedCompanyCollection[]) => void
): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialReservedCollections();
  if (initial.length > 0) {
    callback(initial);
  }

  try {
    const q = query(
      collection(db, COLL_RESERVED_COLLECTIONS),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => {
            const raw = d.data();
            return {
              id: d.id,
              name: raw.name || d.id,
              description: raw.description || "",
              color: raw.color || "navy",
              companyIds: Array.isArray(raw.companyIds) ? raw.companyIds : [],
              createdAt: raw.createdAt || new Date().toISOString(),
              updatedAt: raw.updatedAt || new Date().toISOString(),
            } as ReservedCompanyCollection;
          });
          reservedCollectionsCache = list;
          setAdminStorageCache("reserved_collections", list);
          callback(list);
        }
      },
      () => {
        const qSimple = collection(db, COLL_RESERVED_COLLECTIONS);
        return onSnapshot(qSimple, (snapshot) => {
          if (!snapshot.empty) {
            const list = snapshot.docs.map((d) => {
              const raw = d.data();
              return {
                id: d.id,
                name: raw.name || d.id,
                description: raw.description || "",
                color: raw.color || "navy",
                companyIds: Array.isArray(raw.companyIds) ? raw.companyIds : [],
                createdAt: raw.createdAt || new Date().toISOString(),
                updatedAt: raw.updatedAt || new Date().toISOString(),
              } as ReservedCompanyCollection;
            });
            reservedCollectionsCache = list;
            setAdminStorageCache("reserved_collections", list);
            callback(list);
          }
        });
      }
    );
  } catch {
    return () => {};
  }
}

export async function createReservedCollection(data: {
  name: string;
  description?: string;
  color?: ReservedCollectionColor;
  companyIds?: string[];
  collectionCode?: string;
}): Promise<ReservedCompanyCollection> {
  const cleanName = data.name.trim();
  const slugPart = cleanName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  const id = `col-${slugPart || "grup"}-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const record: ReservedCompanyCollection = {
    id,
    name: cleanName,
    description: (data.description || "").trim(),
    color: data.color || "navy",
    companyIds: Array.from(new Set((data.companyIds || []).filter(Boolean))),
    collectionCode: (data.collectionCode || "").trim(),
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, COLL_RESERVED_COLLECTIONS, id), sanitizeUndefined(record));
  return record;
}





export async function updateReservedCollection(
  collectionId: string,
  updates: Partial<Pick<ReservedCompanyCollection, "name" | "description" | "color" | "companyIds" | "collectionCode">>
): Promise<void> {
  const docRef = doc(db, COLL_RESERVED_COLLECTIONS, collectionId);
  const payload = sanitizeUndefined({
    ...updates,
    updatedAt: new Date().toISOString(),
  });
  await setDoc(docRef, payload, { merge: true });
}

export async function deleteReservedCollection(collectionId: string): Promise<void> {
  await deleteDoc(doc(db, COLL_RESERVED_COLLECTIONS, collectionId));
}

export async function addCompaniesToReservedCollection(
  collectionId: string,
  companyIdsToAdd: string[]
): Promise<void> {
  const cleanAdditions = companyIdsToAdd.map((x) => x.trim()).filter(Boolean);
  if (cleanAdditions.length === 0) return;

  const docRef = doc(db, COLL_RESERVED_COLLECTIONS, collectionId);
  const snap = await getDoc(docRef);
  const existingIds: string[] = snap.exists() && Array.isArray(snap.data()?.companyIds)
    ? snap.data()!.companyIds
    : [];

  const merged = Array.from(new Set([...existingIds, ...cleanAdditions]));
  await setDoc(
    docRef,
    {
      companyIds: merged,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function removeCompanyFromReservedCollection(
  collectionId: string,
  companyIdToRemove: string
): Promise<void> {
  const docRef = doc(db, COLL_RESERVED_COLLECTIONS, collectionId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) return;

  const existingIds: string[] = Array.isArray(snap.data()?.companyIds)
    ? snap.data()!.companyIds
    : [];

  await updateDoc(docRef, {
    companyIds: existingIds.filter((x) => x !== companyIdToRemove),
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Fetch all Sector Cities from Firestore collection /sectorCities
 * Merged with canonical static SECTOR_CITIES (all 82 official cities)
 */
export async function fetchSectorCities(): Promise<SectorCityOption[]> {
  if (sectorCitiesCache && sectorCitiesCache.length > 0) {
    return sectorCitiesCache;
  }
  const stored = getAdminStorageCache<SectorCityOption[]>("sector_cities", []);
  if (stored.length > 0) {
    sectorCitiesCache = stored;
  }

  try {
    const colRef = collection(db, COLL_SECTOR_CITIES);
    const snap = await getDocs(colRef);
    const mergedMap = new Map<string, SectorCityOption>();

    // 1. Populate all canonical static sector cities
    for (const city of STATIC_SECTOR_CITIES) {
      mergedMap.set(city.id.toLowerCase(), { ...city });
    }

    // 2. Merge / override with live Firestore data if present
    if (!snap.empty) {
      snap.docs.forEach((d) => {
        const data = d.data();
        const cityId = (d.id || data.id || data.slug || "").toLowerCase();
        if (!cityId) return;

        const existing = mergedMap.get(cityId);
        const name = data.name || data.displayName || existing?.name || d.id;
        const slug = data.slug || existing?.slug || d.id;
        const domain = data.domain || existing?.domain || `${d.id.toUpperCase()}.CITY`;
        const code = data.code || existing?.code || "";
        const category = data.category || existing?.category || "Maritime Industry";

        mergedMap.set(cityId, {
          id: d.id,
          slug,
          domain,
          name,
          code,
          category,
        });
      });
    }

    const result = Array.from(mergedMap.values());
    sectorCitiesCache = result;
    setAdminStorageCache("sector_cities", result);
    return result;
  } catch (err) {
    console.warn("[fetchSectorCities] Firestore fetch error, using static cities:", err);
    return sectorCitiesCache || STATIC_SECTOR_CITIES;
  }
}

// -------------------------------------------------------------
// MarineWorld Exchange - Dedicated Authorization Codes & Users
// -------------------------------------------------------------
export const COLL_EXCHANGE_INVITE_CODES = "marineworld_exchange_invite_codes";
export const COLL_EXCHANGE_USERS = "marineworld_exchange_users";

export function subscribeExchangeInviteCodes(
  callback: (codes: ExchangeInviteCode[]) => void
): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialExchangeInviteCodes();
  if (initial.length > 0) {
    callback(initial);
  }

  const colRef = collection(db, COLL_EXCHANGE_INVITE_CODES);
  return onSnapshot(
    colRef,
    (snap) => {
      if (!snap.empty) {
        const list = snap.docs.map((d) => d.data() as ExchangeInviteCode);
        list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        exchangeCodesCache = list;
        setAdminStorageCache("exchange_codes", list);
        callback(list);
      }
    },
    (err) => {
      console.warn("[Firestore ExchangeCodes] Listener error:", err);
    }
  );
}

export async function createExchangeInviteCode(
  code: string,
  role: string,
  createdBy: string,
  note?: string
): Promise<boolean> {
  try {
    const cleanCode = (code || "").trim().toUpperCase();
    if (!cleanCode) return false;
    const docRef = doc(db, COLL_EXCHANGE_INVITE_CODES, cleanCode);
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      throw new Error(`Bu yetki kodu (${cleanCode}) zaten mevcut.`);
    }
    const payload: ExchangeInviteCode = {
      code: cleanCode,
      role: role || "operations",
      createdAt: new Date().toISOString(),
      createdBy: createdBy || "Admin",
      note: note || "",
      used: false,
      usedAt: null,
      usedBy: null,
    };
    await setDoc(docRef, payload);
    return true;
  } catch (err) {
    console.error("[Firestore ExchangeCodes] Create error:", err);
    throw err;
  }
}

export async function deleteExchangeInviteCode(code: string): Promise<boolean> {
  try {
    const cleanCode = (code || "").trim().toUpperCase();
    if (!cleanCode) return false;
    const docRef = doc(db, COLL_EXCHANGE_INVITE_CODES, cleanCode);
    await deleteDoc(docRef);
    return true;
  } catch (err) {
    console.error("[Firestore ExchangeCodes] Delete error:", err);
    return false;
  }
}

export function subscribeExchangeUsers(
  callback: (users: ExchangeUser[]) => void
): Unsubscribe {
  // 1. Instant 0ms synchronous emission from local cache/dataset
  const initial = getInitialExchangeUsers();
  if (initial.length > 0) {
    callback(initial);
  }

  const colRef = collection(db, COLL_EXCHANGE_USERS);
  return onSnapshot(
    colRef,
    (snap) => {
      if (!snap.empty) {
        const list = snap.docs.map((d) => d.data() as ExchangeUser);
        list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        exchangeUsersCache = list;
        setAdminStorageCache("exchange_users", list);
        callback(list);
      }
    },
    (err) => {
      console.warn("[Firestore ExchangeUsers] Listener error:", err);
    }
  );
}

export async function deleteExchangeUser(email: string): Promise<boolean> {
  try {
    const cleanEmail = (email || "").toLowerCase().trim();
    if (!cleanEmail) return false;
    const docRef = doc(db, COLL_EXCHANGE_USERS, cleanEmail);
    await deleteDoc(docRef);
    return true;
  } catch (err) {
    console.error("[Firestore ExchangeUsers] Delete error:", err);
    return false;
  }
}

export async function updateExchangeUser(
  email: string,
  role: string,
  status: 'active' | 'pending' | 'disabled'
): Promise<boolean> {
  try {
    const cleanEmail = (email || "").toLowerCase().trim();
    if (!cleanEmail) return false;
    const docRef = doc(db, COLL_EXCHANGE_USERS, cleanEmail);
    await updateDoc(docRef, {
      role,
      status,
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    console.error("[Firestore ExchangeUsers] Update error:", err);
    return false;
  }
}


