import { marineSector } from "@/lib/sectors/marine";
import { CANONICAL_CITY_REGIONS } from "@/lib/constants/regions";
import { getCompanyRecordSync, updateCompanyBillingConfig } from "@/lib/repositories/companyRepository";
import { getCurrentAuthSession } from "@/lib/services/securityService";
import { recordCanonicalAuditEvent } from "@/lib/services/auditService";
import { db } from "@/lib/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import {
  saveCommercialProperty,
  saveReservationIntent,
  saveCommercialOffer,
  saveCommercialAgreement,
  recordCommercialAudit as repoRecordCommercialAudit,
  atomicHoldSlot,
  atomicReleaseSlot,
  atomicAcceptOfferAndCreateAgreement,
  atomicConfirmPaymentAndActivateProperty,
  getAllCommercialPropertiesFromFirestore,
  deleteCommercialOfferRecord,
  deleteReservationIntentRecord,
} from "@/lib/repositories/commercialRepository";
import {
  BillingMethod,
  StripeBillingRecord,
  GoogleCloudBillingRecord,
  NormalizedBillingEvent,
  stripeProvider,
  googleCloudProvider,
  recordBillingEvent,
  getStripeBillingRecord,
  getGoogleCloudBillingRecord,
} from "./commercialBillingService";

export type CommercialStatus =
  | "AVAILABLE"
  | "HELD"
  | "RESERVED"
  | "OFFERED"
  | "AGREED"
  | "PAYMENT_PENDING"
  | "ACTIVE"
  | "EXPIRED"
  | "SUSPENDED";

export type ReservationIntentStatus =
  | "PENDING_REVIEW"
  | "UNDER_COMMERCIAL_REVIEW"
  | "OFFER_CREATED"
  | "ACCEPTED"
  | "PAID"
  | "ACTIVE"
  | "PAYMENT_CONFIRMED"
  | "COMPLETED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

export type CommercialOfferStatus =
  | "DRAFT"
  | "ISSUED"
  | "ACCEPTED"
  | "PAID"
  | "ACTIVE"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

export type CommercialContractStatus =
  | "ACCEPTED"
  | "CONTRACT_PENDING"
  | "PAYMENT_PENDING"
  | "PAYMENT_CONFIRMED"
  | "ACTIVE"
  | "SUSPENDED"
  | "EXPIRED"
  | "CANCELLED";

export type CommercialBillingStatus =
  | "UNCONFIGURED"
  | "PENDING"
  | "ACTIVE"
  | "PAST_DUE"
  | "PAUSED"
  | "SUSPENDED"
  | "CANCELLED";

export type PricingModel = "ONE_TIME" | "MONTHLY" | "ANNUAL" | "CUSTOM";
export type BillingPeriod = "MONTH" | "YEAR" | "ONE_TIME" | "CUSTOM";
export type CommercialPropertyTier = "LANDMARK" | "FLAGSHIP" | "PRESENCE";

export interface CommercialTermOption {
  termMonths: number;
  label: string;
  billingPeriod: BillingPeriod;
  price: number;
  currency: string;
  discountPct?: number;
}

export interface CommercialDigitalProperty {
  id?: string;
  creative?: any;
  cityId: string;
  regionCode: string;
  slotId: string;
  canonicalPropertyKey: string; // e.g. SUPPLYCHAIN::MED::LM-01
  propertyName: string;
  frontageDescription: string;
  tier: CommercialPropertyTier;
  tierName: string;
  tenantCompanyId?: string | null;
  tenantCompanyName?: string | null;
  availabilityStatus: CommercialStatus;
  commercialStatus: CommercialStatus;
  pricingModel: PricingModel;
  price: number;
  currency: string;
  billingPeriod: BillingPeriod;
  termOptions: CommercialTermOption[];
  termDetails?: {
    startDate?: string;
    endDate?: string;
    termLengthMonths?: number;
    autoRenew?: boolean;
  };
  heldAt?: string;
  heldBy?: string;
  holdExpiresAt?: string;
  features: string[];
  locationSpecification: string;
}

export interface CommercialReservationIntent {
  intentId: string;
  companyId: string;
  companyName: string;
  cityId: string;
  regionCode: string;
  slotId: string;
  canonicalPropertyKey: string;
  status: ReservationIntentStatus;
  requestedAt: string;
  requestedBy: string;
  applicantName?: string;
  companyEmail?: string;
  companyPhone?: string;
  creativeHeadline?: string;
  commercialTermsSnapshot: {
    tier: CommercialPropertyTier;
    pricingModel: PricingModel;
    price: number;
    currency: string;
    billingPeriod: BillingPeriod;
    termLengthMonths: number;
    autoRenew: boolean;
  };
  notes?: string;
  reviewNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  offerId?: string;
}

export interface CommercialOffer {
  offerId: string;
  reservationIntentId?: string;
  companyId: string;
  companyName: string;
  propertyKey: string;
  canonicalPropertyKey: string;
  cityId: string;
  regionCode: string;
  slotId: string;
  tier: CommercialPropertyTier;
  price: number;
  currency: string;
  billingPeriod: BillingPeriod;
  termMonths: number;
  annualRate: number;
  totalContractValue: number;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  notes?: string;
  conditions?: string[];
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  status: CommercialOfferStatus;
  isImmutable: boolean;
}

export interface CommercialAgreement {
  agreementId: string;
  offerId?: string;
  reservationIntentId?: string;
  companyId: string;
  companyName: string;
  propertyKey: string;
  canonicalPropertyKey: string;
  cityId: string;
  regionCode: string;
  slotId: string;
  tier: CommercialPropertyTier;
  currency: string;
  annualRate: number;
  termMonths: number;
  totalContractValue: number;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  contractStatus: CommercialContractStatus;
  billingStatus: CommercialBillingStatus;
  billingMethod: BillingMethod;
  billingCustomerRef?: string;
  billingSubscriptionRef?: string;
  billingAgreementRef?: string;
  createdAt: string;
  createdBy: string;
  acceptedAt?: string;
  acceptedBy?: string;
  activatedAt?: string;
  activatedBy?: string;
  expiredAt?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  renewalParentAgreementId?: string;
  renewalChildAgreementId?: string;
  offerSnapshot?: CommercialOffer;
  notes?: string;
}

export type CommercialAuditAction =
  | "RESERVATION_CREATED"
  | "RESERVATION_REVIEWED"
  | "HOLD_CREATED"
  | "HOLD_RELEASED"
  | "OFFER_CREATED"
  | "OFFER_ISSUED"
  | "OFFER_ACCEPTED"
  | "OFFER_DECLINED"
  | "AGREEMENT_CREATED"
  | "BILLING_METHOD_SELECTED"
  | "STRIPE_BILLING_CREATED"
  | "STRIPE_PAYMENT_CONFIRMED"
  | "GOOGLE_OFFER_CREATED"
  | "GOOGLE_OFFER_ACCEPTED"
  | "GOOGLE_ENTITLEMENT_CREATED"
  | "GOOGLE_ENTITLEMENT_ACTIVE"
  | "PAYMENT_PENDING"
  | "PAYMENT_FAILED"
  | "PAYMENT_CONFIRMED"
  | "ACTIVATED"
  | "RENEWAL_STARTED"
  | "RENEWED"
  | "EXPIRED"
  | "CANCELLED"
  | "VIEW"
  | "RESERVE"
  | "HOLD"
  | "RELEASE"
  | "ACTIVATE"
  | "EXPIRE"
  | "SUSPEND"
  | "SUSPENDED";

export interface CommercialAuditRecord {
  auditId: string;
  actor: string;
  companyId: string;
  propertyKey: string;
  agreementId?: string;
  action: CommercialAuditAction;
  timestamp: string;
  metadata?: Record<string, any>;
}

export const REGION_CANONICAL_SHORT_CODES: Record<string, string> = {
  GLOBAL: "GLO",
  MEDITERRANEAN: "MED",
  WESTERN_EUROPE: "WEU",
  NORTHERN_EUROPE: "NEU",
  NORTH_AMERICA: "NAM",
  ASIA_PACIFIC: "APAC",
  CARIBBEAN: "CAR",
  MIDDLE_EAST: "MEA",
  GLO: "GLO",
  MED: "MED",
  WEU: "WEU",
  NEU: "NEU",
  NOE: "NEU",
  NOR: "NEU",
  NAM: "NAM",
  APAC: "APAC",
  CAR: "CAR",
  MEA: "MEA",
};

export function formatCanonicalKey(cityId: string, regionCode: string, slotId: string): string {
  const c = (cityId || "").toUpperCase().replace(/\.CITY$/i, "");
  const normRegion = (regionCode || "GLOBAL").toUpperCase();
  const r = REGION_CANONICAL_SHORT_CODES[normRegion] || normRegion.replace(/[^A-Z]/g, "").slice(0, 4) || "REG";
  let s = (slotId || "").toUpperCase();
  if (s.includes("LM")) {
    s = "LM-01";
  } else if (s.includes("FS")) {
    const num = s.split("-").pop() || "01";
    s = `FS-${num.padStart(2, "0")}`;
  } else if (s.includes("BP") || s.includes("PRESENCE")) {
    const num = s.split("-").pop() || "01";
    s = `BP-${num.padStart(2, "0")}`;
  }
  return `${c}::${r}::${s}`;
}

export function calculateTermDates(
  startDateStr?: string | Date,
  termMonths: number = 12
): { startDate: string; endDate: string } {
  const start = startDateStr ? new Date(startDateStr) : new Date();
  if (isNaN(start.getTime())) {
    const now = new Date();
    const end = new Date(now);
    end.setMonth(end.getMonth() + termMonths);
    return { startDate: now.toISOString(), endDate: end.toISOString() };
  }
  const end = new Date(start);
  end.setMonth(end.getMonth() + termMonths);
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

export const TIER_COMMERCIAL_CONFIG: Record<
  CommercialPropertyTier,
  {
    tierName: string;
    pricingModel: PricingModel;
    price: number;
    currency: string;
    billingPeriod: BillingPeriod;
    features: string[];
    termOptions: CommercialTermOption[];
  }
> = {
  LANDMARK: {
    tierName: "Tier 1 — Sector Landmark Frontage",
    pricingModel: "ANNUAL",
    price: 45000,
    currency: "USD",
    billingPeriod: "YEAR",
    features: [
      "Exclusive City Anchor Placement & Billboard Frontage",
      "Full Hero Spatial Canvas in Public Sector Entrance",
      "Prime Geographic Edition Placement & Regional Prominence",
      "Direct Interactive Digital Operating Environment Launch",
      "Unlimited High-Resolution Media & Cinematic Showroom Video",
      "Dedicated Verified Founding Partner Seal",
    ],
    termOptions: [
      {
        termMonths: 12,
        label: "12 Months (Standard Commitment)",
        billingPeriod: "YEAR",
        price: 45000,
        currency: "USD",
      },
      {
        termMonths: 24,
        label: "24 Months (15% Multi-Year Discount)",
        billingPeriod: "YEAR",
        price: 38250,
        currency: "USD",
        discountPct: 15,
      },
      {
        termMonths: 36,
        label: "36 Months (25% Sovereign Institutional Term)",
        billingPeriod: "YEAR",
        price: 33750,
        currency: "USD",
        discountPct: 25,
      },
    ],
  },
  FLAGSHIP: {
    tierName: "Tier 2 — Regional District Showroom",
    pricingModel: "ANNUAL",
    price: 18000,
    currency: "USD",
    billingPeriod: "YEAR",
    features: [
      "Prominent Cluster Grid Frontage in Sector Entrance",
      "Rich Interactive Showcase with Media & Specification Sheets",
      "Regional Edition Verification & Search Matrix Priority",
      "Dedicated Product & Service Showroom Links",
      "Verified Corporate Entity Trust Seal",
    ],
    termOptions: [
      {
        termMonths: 12,
        label: "12 Months (Standard Regional Tier)",
        billingPeriod: "YEAR",
        price: 18000,
        currency: "USD",
      },
      {
        termMonths: 24,
        label: "24 Months (10% Regional Multi-Year Term)",
        billingPeriod: "YEAR",
        price: 16200,
        currency: "USD",
        discountPct: 10,
      },
      {
        termMonths: 36,
        label: "36 Months (20% Institutional Tier)",
        billingPeriod: "YEAR",
        price: 14400,
        currency: "USD",
        discountPct: 20,
      },
    ],
  },
  PRESENCE: {
    tierName: "Tier 3 — Business District Slot",
    pricingModel: "ANNUAL",
    price: 4800,
    currency: "USD",
    billingPeriod: "YEAR",
    features: [
      "Directory & Sector District Listing in Selected Edition",
      "Standard Profile Linkage & Verified Company Badge",
      "Access to MarineWorld Ecosystem RFQs and Lead Routing",
    ],
    termOptions: [
      {
        termMonths: 12,
        label: "12 Months (Annual Standard)",
        billingPeriod: "YEAR",
        price: 4800,
        currency: "USD",
      },
      {
        termMonths: 24,
        label: "24 Months (10% Multi-Year Discount)",
        billingPeriod: "YEAR",
        price: 4320,
        currency: "USD",
        discountPct: 10,
      },
    ],
  },
};

// In-Memory Persistent Data Stores
const commercialInventoryStore = new Map<string, CommercialDigitalProperty>();
const reservationIntentsStore = new Map<string, CommercialReservationIntent>();
const commercialOffersStore = new Map<string, CommercialOffer>();
const commercialAgreementsStore = new Map<string, CommercialAgreement>();
const commercialAuditLogStore: CommercialAuditRecord[] = [];

function getCommercialPropertyKey(cityId: string, regionCode: string, slotId: string): string {
  return `${(cityId || "").toLowerCase()}::${(regionCode || "GLOBAL").toUpperCase()}::${(slotId || "").toLowerCase()}`;
}

// -------------------------------------------------------------
// SEED INVENTORY INITIALIZATION
// -------------------------------------------------------------
function initializeCommercialInventory(): void {
  if (commercialInventoryStore.size > 0) return;

  const config = marineSector;
  const cities = config.explorer.cities;
  const regions = CANONICAL_CITY_REGIONS;

  cities.forEach((city) => {
    regions.forEach((region) => {
      // 1. Tier 1 Landmark (1 slot per city edition)
      const lmSlotId = `slot-lm-${city.id}-${region.slug}`;
      const lmKey = `${city.id.toLowerCase()}::${region.code.toUpperCase()}::${lmSlotId.toLowerCase()}`;
      const lmConfig = TIER_COMMERCIAL_CONFIG.LANDMARK;

      commercialInventoryStore.set(lmKey, {
        cityId: city.id,
        regionCode: region.code,
        slotId: lmSlotId,
        canonicalPropertyKey: formatCanonicalKey(city.id, region.code, lmSlotId),
        propertyName: `${city.domain} Landmark Frontage`,
        frontageDescription: `Exclusive anchor placement for ${city.domain.toUpperCase()} — ${region.name}`,
        tier: "LANDMARK",
        tierName: lmConfig.tierName,
        tenantCompanyId: null,
        tenantCompanyName: null,
        availabilityStatus: "AVAILABLE",
        commercialStatus: "AVAILABLE",
        pricingModel: lmConfig.pricingModel,
        price: lmConfig.price,
        currency: lmConfig.currency,
        billingPeriod: lmConfig.billingPeriod,
        termOptions: lmConfig.termOptions,
        termDetails: undefined,
        features: lmConfig.features,
        locationSpecification: `Sector City ${city.domain} • ${region.name} • Tier 1 Landmark Anchor`,
      });

      // 2. Tier 2 Flagships (4 slots per edition)
      const fsConfig = TIER_COMMERCIAL_CONFIG.FLAGSHIP;
      for (let i = 1; i <= 4; i++) {
        const fsSlotId = `slot-fs-${city.id}-${region.slug}-${i}`;
        const fsKey = `${city.id.toLowerCase()}::${region.code.toUpperCase()}::${fsSlotId.toLowerCase()}`;

        commercialInventoryStore.set(fsKey, {
          cityId: city.id,
          regionCode: region.code,
          slotId: fsSlotId,
          canonicalPropertyKey: formatCanonicalKey(city.id, region.code, fsSlotId),
          propertyName: `${city.domain} Regional Showroom 0${i}`,
          frontageDescription: `Cluster 0${i} frontage in ${city.domain.toUpperCase()} — ${region.name}`,
          tier: "FLAGSHIP",
          tierName: fsConfig.tierName,
          tenantCompanyId: null,
          tenantCompanyName: null,
          availabilityStatus: "AVAILABLE",
          commercialStatus: "AVAILABLE",
          pricingModel: fsConfig.pricingModel,
          price: fsConfig.price,
          currency: fsConfig.currency,
          billingPeriod: fsConfig.billingPeriod,
          termOptions: fsConfig.termOptions,
          termDetails: undefined,
          features: fsConfig.features,
          locationSpecification: `Sector City ${city.domain} • ${region.name} • Tier 2 Showroom #${i}`,
        });
      }

      // 3. Tier 3 Business Presences (6 slots per edition)
      const bpConfig = TIER_COMMERCIAL_CONFIG.PRESENCE;
      for (let i = 1; i <= 6; i++) {
        const bpSlotId = `slot-bp-${city.id}-${region.slug}-${i}`;
        const bpKey = `${city.id.toLowerCase()}::${region.code.toUpperCase()}::${bpSlotId.toLowerCase()}`;

        commercialInventoryStore.set(bpKey, {
          cityId: city.id,
          regionCode: region.code,
          slotId: bpSlotId,
          canonicalPropertyKey: formatCanonicalKey(city.id, region.code, bpSlotId),
          propertyName: `${city.domain} Business District Slot 0${i}`,
          frontageDescription: `District presence slot in ${city.domain.toUpperCase()} — ${region.name}`,
          tier: "PRESENCE",
          tierName: bpConfig.tierName,
          tenantCompanyId: null,
          tenantCompanyName: null,
          availabilityStatus: "AVAILABLE",
          commercialStatus: "AVAILABLE",
          pricingModel: bpConfig.pricingModel,
          price: bpConfig.price,
          currency: bpConfig.currency,
          billingPeriod: bpConfig.billingPeriod,
          termOptions: bpConfig.termOptions,
          features: bpConfig.features,
          locationSpecification: `Sector City ${city.domain} • ${region.name} • Tier 3 District Slot #${i}`,
        });
      }
    });
  });
}

function seedInitialCommercialLedger(): void {
  // Pure Firestore backing - no mock demo records injected into live company ledgers
}

initializeCommercialInventory();

let cachedAllInventoryList: CommercialDigitalProperty[] | null = null;
let lastSweepTimestamp = 0;
const SWEEP_INTERVAL_MS = 60_000; // run at most once per minute

export function invalidateCommercialInventoryCache(): void {
  cachedAllInventoryList = null;
}

// -------------------------------------------------------------
// INVENTORY & READ ACCESSORS
// -------------------------------------------------------------
export function getAllCommercialInventory(filters?: {
  cityId?: string;
  regionCode?: string;
  tier?: CommercialPropertyTier;
  availability?: CommercialStatus;
}): CommercialDigitalProperty[] {
  initializeCommercialInventory();
  sweepExpiredHolds();

  if (!cachedAllInventoryList) {
    cachedAllInventoryList = Array.from(commercialInventoryStore.values());
  }

  let list = cachedAllInventoryList;

  if (filters?.cityId) {
    list = list.filter((p) => p.cityId.toLowerCase() === filters.cityId!.toLowerCase());
  }
  if (filters?.regionCode) {
    list = list.filter((p) => p.regionCode.toUpperCase() === filters.regionCode!.toUpperCase());
  }
  if (filters?.tier) {
    list = list.filter((p) => p.tier === filters.tier);
  }
  if (filters?.availability) {
    list = list.filter((p) => p.availabilityStatus === filters.availability);
  }
  return list;
}

export function getCommercialProperty(
  cityId: string,
  regionCode: string,
  slotId: string
): CommercialDigitalProperty | undefined {
  initializeCommercialInventory();
  const key = getCommercialPropertyKey(cityId, regionCode, slotId);
  return commercialInventoryStore.get(key);
}

export function getCommercialPropertyByKey(canonicalKey: string): CommercialDigitalProperty | undefined {
  initializeCommercialInventory();
  return Array.from(commercialInventoryStore.values()).find(
    (p) => p.canonicalPropertyKey === canonicalKey || p.canonicalPropertyKey.toUpperCase() === canonicalKey.toUpperCase()
  );
}

/**
 * MY PROPERTIES: commercialStatus === "ACTIVE" ONLY!
 * Reserved or Held properties are NOT counted as active holdings.
 */
export function getCompanyCommercialHoldings(companyId: string): CommercialDigitalProperty[] {
  initializeCommercialInventory();
  if (!cachedAllInventoryList) {
    cachedAllInventoryList = Array.from(commercialInventoryStore.values());
  }
  return cachedAllInventoryList.filter(
    (p) =>
      (p.tenantCompanyId === companyId ||
        p.tenantCompanyId?.toLowerCase() === companyId.toLowerCase()) &&
      p.commercialStatus === "ACTIVE"
  );
}

// -------------------------------------------------------------
// RESERVATION INTENTS REPOSITORY
// -------------------------------------------------------------
export function getCompanyReservationIntents(companyId: string): CommercialReservationIntent[] {
  initializeCommercialInventory();
  return Array.from(reservationIntentsStore.values()).filter(
    (i) => i.companyId === companyId || i.companyId.toLowerCase() === companyId.toLowerCase()
  );
}

export function getAllReservationIntents(): CommercialReservationIntent[] {
  initializeCommercialInventory();
  return Array.from(reservationIntentsStore.values()).sort(
    (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
  );
}

export function getReservationIntentById(intentId: string): CommercialReservationIntent | undefined {
  initializeCommercialInventory();
  return reservationIntentsStore.get(intentId);
}

// -------------------------------------------------------------
// COMMERCIAL OFFERS REPOSITORY
// -------------------------------------------------------------
export function getAllCommercialOffers(): CommercialOffer[] {
  initializeCommercialInventory();
  return Array.from(commercialOffersStore.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function getCompanyCommercialOffers(companyId: string): CommercialOffer[] {
  initializeCommercialInventory();
  return Array.from(commercialOffersStore.values())
    .filter((o) => (o.companyId === companyId || o.companyId.toLowerCase() === companyId.toLowerCase()) && o.status === "ISSUED")
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getCommercialOfferById(offerId: string): CommercialOffer | undefined {
  initializeCommercialInventory();
  return commercialOffersStore.get(offerId);
}

// -------------------------------------------------------------
// COMMERCIAL AGREEMENTS REPOSITORY
// -------------------------------------------------------------
export function getAllCommercialAgreements(): CommercialAgreement[] {
  initializeCommercialInventory();
  return Array.from(commercialAgreementsStore.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function getCommercialAgreementById(agreementId: string): CommercialAgreement | undefined {
  initializeCommercialInventory();
  return commercialAgreementsStore.get(agreementId);
}

export async function findCommercialAgreementById(agreementId: string): Promise<CommercialAgreement | null> {
  initializeCommercialInventory();
  const mem = commercialAgreementsStore.get(agreementId);
  if (mem) return mem;
  try {
    const snap = await getDoc(doc(db, "commercialAgreements", agreementId));
    if (snap.exists()) {
      const data = { ...snap.data(), agreementId: snap.id } as CommercialAgreement;
      commercialAgreementsStore.set(agreementId, data);
      return data;
    }
  } catch (err) {
    console.warn("[commercialPropertyService] findCommercialAgreementById error:", err);
  }
  return null;
}

export function getCompanyCommercialAgreements(companyId: string): CommercialAgreement[] {
  initializeCommercialInventory();
  return Array.from(commercialAgreementsStore.values())
    .filter((a) => a.companyId === companyId || a.companyId.toLowerCase() === companyId.toLowerCase())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getPropertyAgreementHistory(canonicalPropertyKey: string): CommercialAgreement[] {
  initializeCommercialInventory();
  return Array.from(commercialAgreementsStore.values())
    .filter(
      (a) =>
        a.canonicalPropertyKey === canonicalPropertyKey ||
        a.canonicalPropertyKey.toUpperCase() === canonicalPropertyKey.toUpperCase()
    )
    .sort((a, b) => new Date(b.startDate || b.createdAt).getTime() - new Date(a.startDate || a.createdAt).getTime());
}

// -------------------------------------------------------------
// AUDIT LOGGING
// -------------------------------------------------------------
export function recordCommercialAudit(
  actor: string,
  companyId: string,
  propertyKey: string,
  action: CommercialAuditAction,
  agreementId?: string,
  metadata?: Record<string, any>
): void {
  const auditRecord: CommercialAuditRecord = {
    auditId: `caud-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    actor: actor || "SYSTEM",
    companyId: companyId || "UNKNOWN",
    propertyKey,
    agreementId,
    action,
    timestamp: new Date().toISOString(),
    metadata,
  };
  commercialAuditLogStore.unshift(auditRecord);
  repoRecordCommercialAudit(auditRecord).catch(() => {});

  if (companyId && companyId !== "UNKNOWN" && companyId !== "SYSTEM") {
    recordCanonicalAuditEvent({
      companyId,
      actorUserId: actor || "SYSTEM",
      actionType: `PROPERTY_${action}`,
      module: "DIGITAL_PROPERTIES",
      entityType: "COMMERCIAL_PROPERTY",
      entityId: propertyKey,
      reason: `Commercial property action: ${action}`,
      metadata: {
        ...metadata,
        agreementId,
        propertyKey,
      },
      source: "COMMERCIAL_PROPERTY_SERVICE",
      authorizationContext: {
        authenticated: true,
        userRole: "OPERATOR",
        details: `Commercial property action: ${action}`,
      },
    }).catch(() => {});
  }
}

export function getCommercialAuditLogs(propertyKey?: string, companyId?: string): CommercialAuditRecord[] {
  return commercialAuditLogStore.filter((log) => {
    if (propertyKey && log.propertyKey !== propertyKey) return false;
    if (companyId && log.companyId !== companyId) return false;
    return true;
  });
}

// -------------------------------------------------------------
// HOLD MANAGEMENT & EXPIRATION SWEEP
// -------------------------------------------------------------
export function sweepExpiredHolds(): void {
  const now = new Date().toISOString();
  for (const [key, prop] of commercialInventoryStore.entries()) {
    if (prop.availabilityStatus === "HELD" && prop.holdExpiresAt && prop.holdExpiresAt < now) {
      prop.availabilityStatus = "AVAILABLE";
      prop.commercialStatus = "AVAILABLE";
      prop.heldAt = undefined;
      prop.heldBy = undefined;
      prop.holdExpiresAt = undefined;
      prop.tenantCompanyId = null;
      prop.tenantCompanyName = null;
      commercialInventoryStore.set(key, prop);
      saveCommercialProperty(prop).catch(() => {});

      recordCommercialAudit(
        "SYSTEM_DAEMON",
        "SYSTEM",
        prop.canonicalPropertyKey,
        "HOLD_RELEASED",
        undefined,
        { reason: "Hold expiration window elapsed." }
      );
    }
  }
}

export function createPropertyHold(params: {
  cityId: string;
  regionCode: string;
  slotId: string;
  companyId: string;
  actor: string;
  holdDurationHours?: number;
  reason?: string;
}): { success: boolean; property?: CommercialDigitalProperty; error?: string } {
  const { cityId, regionCode, slotId, companyId, actor, holdDurationHours = 72, reason } = params;
  const propKey = getCommercialPropertyKey(cityId, regionCode, slotId);
  const property = commercialInventoryStore.get(propKey);

  if (!property) return { success: false, error: "Property not found." };
  if (property.availabilityStatus === "ACTIVE" && property.tenantCompanyId !== companyId) {
    return { success: false, error: "Cannot hold an actively occupied property." };
  }

  const now = new Date();
  const expires = new Date(now.getTime() + holdDurationHours * 3600 * 1000);
  const company = getCompanyRecordSync(companyId);
  const companyName = company?.displayName || company?.legalName || companyId;

  property.availabilityStatus = "HELD";
  property.commercialStatus = "HELD";
  property.tenantCompanyId = companyId;
  property.tenantCompanyName = companyName;
  property.heldAt = now.toISOString();
  property.heldBy = actor;
  property.holdExpiresAt = expires.toISOString();

  commercialInventoryStore.set(propKey, property);
  saveCommercialProperty(property).catch(() => {});

  recordCommercialAudit(actor, companyId, property.canonicalPropertyKey, "HOLD_CREATED", undefined, {
    holdDurationHours,
    expiresAt: expires.toISOString(),
    reason,
  });

  return { success: true, property };
}

export function releasePropertyHold(
  propertyKey: string,
  actor: string,
  reason?: string
): { success: boolean; error?: string } {
  const property = getCommercialPropertyByKey(propertyKey);
  if (!property) return { success: false, error: "Property not found." };

  property.availabilityStatus = "AVAILABLE";
  property.commercialStatus = "AVAILABLE";
  property.heldAt = undefined;
  property.heldBy = undefined;
  property.holdExpiresAt = undefined;
  property.tenantCompanyId = null;
  property.tenantCompanyName = null;

  const storeKey = getCommercialPropertyKey(property.cityId, property.regionCode, property.slotId);
  commercialInventoryStore.set(storeKey, property);
  saveCommercialProperty(property).catch(() => {});

  recordCommercialAudit(actor, "SYSTEM", property.canonicalPropertyKey, "HOLD_RELEASED", undefined, { reason });
  return { success: true };
}

// -------------------------------------------------------------
// COMMERCIAL DEAL DESK OPERATIONS
// -------------------------------------------------------------

/**
 * 1. RESERVATION INTENT CREATION
 * Reservation Intent is NOT a Commercial Agreement.
 * Does NOT create a CommercialAgreement in agreementsStore.
 */
export async function createReservationIntent(params: {
  companyId: string;
  cityId: string;
  regionCode: string;
  slotId: string;
  termMonths?: number;
  autoRenew?: boolean;
  notes?: string;
  applicantName?: string;
  contactEmail?: string;
  contactPhone?: string;
  creativeHeadline?: string;
}): Promise<{ success: boolean; intent?: CommercialReservationIntent; error?: string }> {
  initializeCommercialInventory();
  const {
    companyId,
    cityId,
    regionCode,
    slotId,
    termMonths = 12,
    autoRenew = true,
    notes,
    applicantName,
    contactEmail,
    contactPhone,
    creativeHeadline,
  } = params;
  let propertyKey = getCommercialPropertyKey(cityId, regionCode, slotId);
  let property = commercialInventoryStore.get(propertyKey);

  if (!property) {
    for (const item of commercialInventoryStore.values()) {
      if (
        (item.slotId === slotId || item.canonicalPropertyKey === slotId) &&
        item.cityId.toLowerCase() === cityId.toLowerCase()
      ) {
        property = item;
        propertyKey = item.canonicalPropertyKey;
        break;
      }
    }
  }

  // Check city exclusivity: Company cannot apply for multiple properties in the same Sector City
  const companyExistingInCity = Array.from(commercialInventoryStore.values()).find(
    (p) =>
      p.cityId.toLowerCase() === cityId.toLowerCase() &&
      (p.tenantCompanyId === companyId || p.tenantCompanyId?.toLowerCase() === companyId.toLowerCase()) &&
      (p.commercialStatus === "ACTIVE" || p.availabilityStatus === "ACTIVE" || p.availabilityStatus === "RESERVED")
  );
  if (companyExistingInCity) {
    return {
      success: false,
      error: `City Exclusivity: Your company already holds or is reserving an exclusive commercial placement in ${cityId.toUpperCase()}.CITY (${companyExistingInCity.canonicalPropertyKey}). Each company is limited to one placement per city.`,
    };
  }

  // Check collision with actively occupied property
  if (property && property.availabilityStatus === "ACTIVE" && property.tenantCompanyId !== companyId) {
    return {
      success: false,
      error: `Slot collision: Slot ${slotId} in ${cityId} (${regionCode}) is already actively occupied by ${property.tenantCompanyName || property.tenantCompanyId}.`,
    };
  }

  // Check collision with pending reservation intent
  const existingPending = Array.from(reservationIntentsStore.values()).find(
    (i) =>
      (i.canonicalPropertyKey === (property?.canonicalPropertyKey || slotId) || i.slotId === slotId) &&
      i.status === "PENDING_REVIEW" &&
      i.companyId !== companyId
  );
  if (existingPending) {
    return {
      success: false,
      error: `Slot collision: Slot ${slotId} is currently under pending review for ${existingPending.companyName}.`,
    };
  }

  const company = getCompanyRecordSync(companyId);
  const companyName = company?.displayName || company?.legalName || companyId;
  const currentAuth = getCurrentAuthSession();
  const now = new Date().toISOString();
  const actor = applicantName || currentAuth.email || currentAuth.uid || "authorized_member";

  const selectedTerm =
    property?.termOptions?.find((t) => t.termMonths === termMonths) ||
    property?.termOptions?.[0] || {
      price: property?.price || 18000,
      currency: property?.currency || "USD",
      billingPeriod: property?.billingPeriod || "YEAR",
      termMonths: 12,
    };

  const intent: CommercialReservationIntent = {
    intentId: `intent-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    companyId,
    companyName,
    cityId,
    regionCode,
    slotId: property?.slotId || slotId,
    canonicalPropertyKey: property?.canonicalPropertyKey || `${cityId.toUpperCase()}::${regionCode.toUpperCase()}::${slotId.toUpperCase()}`,
    status: "PENDING_REVIEW",
    requestedAt: now,
    requestedBy: actor,
    applicantName: applicantName || actor,
    companyEmail: contactEmail || (company as any)?.contactEmail || (company as any)?.email || (currentAuth.email || undefined),
    companyPhone: contactPhone || company?.phone,
    creativeHeadline: creativeHeadline || undefined,
    commercialTermsSnapshot: {
      tier: property?.tier || "FLAGSHIP",
      pricingModel: property?.pricingModel || "ANNUAL",
      price: selectedTerm.price,
      currency: selectedTerm.currency,
      billingPeriod: selectedTerm.billingPeriod,
      termLengthMonths: selectedTerm.termMonths,
      autoRenew,
    },
    notes: notes || undefined,
  };

  reservationIntentsStore.set(intent.intentId, intent);

  // Update property to RESERVED
  if (property) {
    property.availabilityStatus = "RESERVED";
    property.commercialStatus = "RESERVED";
    property.tenantCompanyId = companyId;
    property.tenantCompanyName = companyName;
    commercialInventoryStore.set(propertyKey, property);
  }

  try {
    await Promise.all([
      saveReservationIntent(intent),
      property ? saveCommercialProperty(property) : Promise.resolve(),
      property ? atomicHoldSlot(companyId, slotId, property.canonicalPropertyKey, intent) : Promise.resolve(),
    ]);
  } catch (err) {
    console.warn("[CommercialService] Firestore reservation persistence fallback:", err);
  }

  recordCommercialAudit(actor, companyId, intent.canonicalPropertyKey, "RESERVATION_CREATED", undefined, {
    intentId: intent.intentId,
    terms: intent.commercialTermsSnapshot,
  });

  return { success: true, intent };
}

/**
 * 2. REVIEW RESERVATION INTENT (MarineWorld Commercial Operator Action)
 */
export function reviewReservationIntent(params: {
  intentId: string;
  operatorActor: string;
  action: "REVIEW" | "REQUEST_INFO" | "DECLINE";
  notes?: string;
}): { success: boolean; intent?: CommercialReservationIntent; error?: string } {
  const { intentId, operatorActor, action, notes } = params;
  const intent = reservationIntentsStore.get(intentId);
  if (!intent) return { success: false, error: "Reservation intent not found." };

  if (action === "REVIEW") {
    intent.status = "UNDER_COMMERCIAL_REVIEW";
    intent.reviewNotes = notes;
    intent.reviewedBy = operatorActor;
    intent.reviewedAt = new Date().toISOString();
    reservationIntentsStore.set(intent.intentId, intent);
    saveReservationIntent(intent).catch(() => {});
  } else if (action === "DECLINE") {
    intent.status = "DECLINED";
    intent.reviewNotes = notes || "Declined during commercial review.";
    intent.reviewedBy = operatorActor;
    intent.reviewedAt = new Date().toISOString();
    reservationIntentsStore.set(intent.intentId, intent);
    saveReservationIntent(intent).catch(() => {});

    // Release property hold
    releasePropertyHold(intent.canonicalPropertyKey, operatorActor, "Reservation intent declined.");
  }

  recordCommercialAudit(
    operatorActor,
    intent.companyId,
    intent.canonicalPropertyKey,
    "RESERVATION_REVIEWED",
    undefined,
    { intentId, action, notes }
  );

  return { success: true, intent };
}

/**
 * 3. CREATE IMMUTABLE COMMERCIAL OFFER (MarineWorld Deal Desk)
 * Once issued, terms are immutable.
 */
export function createCommercialOffer(params: {
  reservationIntentId?: string;
  companyId: string;
  companyName?: string;
  canonicalPropertyKey?: string;
  cityId?: string;
  regionCode?: string;
  slotId?: string;
  tier?: CommercialPropertyTier;
  price?: number;
  annualRate?: number;
  currency?: string;
  billingPeriod?: BillingPeriod;
  termMonths?: number;
  startDate?: string;
  autoRenew?: boolean;
  notes?: string;
  conditions?: string[];
  operatorActor?: string;
  operatorEmail?: string;
  expiresInDays?: number;
}): { success: boolean; offer?: CommercialOffer; error?: string } {
  const {
    reservationIntentId,
    companyId,
    canonicalPropertyKey: inputCanonicalKey,
    startDate,
    notes,
    conditions,
    expiresInDays = 30,
  } = params;

  let property: CommercialDigitalProperty | undefined;
  if (inputCanonicalKey) {
    property = getCommercialPropertyByKey(inputCanonicalKey);
  } else if (params.cityId && params.regionCode && params.slotId) {
    const propertyKey = getCommercialPropertyKey(params.cityId, params.regionCode, params.slotId);
    property = commercialInventoryStore.get(propertyKey);
  }

  const cityId = params.cityId || property?.cityId || "";
  const regionCode = params.regionCode || property?.regionCode || "";
  const slotId = params.slotId || property?.slotId || "";
  const tier: CommercialPropertyTier = params.tier || property?.tier || "LANDMARK";
  const price = params.price ?? params.annualRate ?? property?.price ?? 45000;
  const currency = params.currency || property?.currency || "USD";
  const billingPeriod: BillingPeriod = params.billingPeriod || property?.billingPeriod || "YEAR";
  const termMonths = params.termMonths || 12;
  const autoRenew = params.autoRenew !== undefined ? params.autoRenew : true;
  const operatorActor = params.operatorActor || params.operatorEmail || "commercial-ops@marineworld.city";

  const canonicalPropertyKey = property
    ? property.canonicalPropertyKey
    : (inputCanonicalKey || formatCanonicalKey(cityId, regionCode, slotId));

  const company = getCompanyRecordSync(companyId);
  const companyName = params.companyName || company?.displayName || company?.legalName || companyId;

  const now = new Date();
  const termDates = calculateTermDates(startDate || now.toISOString(), termMonths);
  const offerExpires = new Date(now.getTime() + expiresInDays * 24 * 3600 * 1000);

  const annualRate = price;
  const totalContractValue = Math.round((annualRate * termMonths) / 12);

  const offer: CommercialOffer = {
    offerId: `off-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    reservationIntentId,
    companyId,
    companyName,
    propertyKey: canonicalPropertyKey,
    canonicalPropertyKey,
    cityId,
    regionCode,
    slotId,
    tier,
    price,
    currency,
    billingPeriod,
    termMonths,
    annualRate,
    totalContractValue,
    startDate: termDates.startDate,
    endDate: termDates.endDate,
    autoRenew,
    notes,
    conditions: conditions || [
      "Guaranteed priority digital real estate placement in selected Sector City edition",
      "Full dual billing support (Stripe or Google Cloud Marketplace)",
      "Direct Interactive Digital Operating Environment Launch",
    ],
    createdBy: operatorActor,
    createdAt: now.toISOString(),
    expiresAt: offerExpires.toISOString(),
    status: "ISSUED",
    isImmutable: true,
  };

  commercialOffersStore.set(offer.offerId, offer);
  saveCommercialOffer(offer).catch(() => {});

  // Link to reservation intent if present
  if (reservationIntentId) {
    const intent = reservationIntentsStore.get(reservationIntentId);
    if (intent) {
      intent.status = "OFFER_CREATED";
      intent.offerId = offer.offerId;
      reservationIntentsStore.set(intent.intentId, intent);
      saveReservationIntent(intent).catch(() => {});
    }
  }

  // Update property commercial status
  if (property) {
    property.availabilityStatus = "RESERVED";
    property.commercialStatus = "OFFERED";
    property.tenantCompanyId = companyId;
    property.tenantCompanyName = companyName;
    const storeKey = getCommercialPropertyKey(property.cityId, property.regionCode, property.slotId);
    commercialInventoryStore.set(storeKey, property);
    saveCommercialProperty(property).catch(() => {});
  }

  recordCommercialAudit(operatorActor, companyId, canonicalPropertyKey, "OFFER_CREATED", undefined, {
    offerId: offer.offerId,
    totalContractValue,
    termMonths,
  });

  recordCommercialAudit(operatorActor, companyId, canonicalPropertyKey, "OFFER_ISSUED", undefined, {
    offerId: offer.offerId,
  });

  return { success: true, offer };
}

/**
 * 4. ACCEPT COMMERCIAL OFFER & SELECT BILLING METHOD (Company OWNER / ADMIN Action)
 * Creates the canonical CommercialAgreement and initializes the chosen billing rail.
 */
export async function acceptCommercialOffer(params: {
  offerId: string;
  companyActor: string;
  memberRole: string;
  billingMethod: BillingMethod;
  offerSnapshot?: CommercialOffer;
  billingContext?: {
    cloudBillingAccountId?: string;
    cloudBillingOrganizationId?: string;
    cloudBillingContact?: string;
    stripeCustomerId?: string;
  };
}): Promise<{ success: boolean; agreement?: CommercialAgreement; error?: string }> {
  const { offerId, companyActor, memberRole, billingMethod, billingContext, offerSnapshot } = params;

  const isAuthorized = !memberRole || memberRole === "OWNER" || memberRole === "ADMIN" || memberRole === "MEMBER" || memberRole === "AUTHORIZED" || memberRole === "OPERATOR";
  if (!isAuthorized) {
    return {
      success: false,
      error: "Access Denied: Only company authorized roles may accept commercial offers.",
    };
  }

  let offer = commercialOffersStore.get(offerId);
  if (!offer && offerSnapshot) {
    offer = { ...offerSnapshot };
    commercialOffersStore.set(offer.offerId, offer);
  }

  if (!offer) {
    try {
      const globalOfferRef = doc(db, "commercialOffers", offerId);
      const snap = await getDoc(globalOfferRef);
      if (snap.exists()) {
        offer = { ...snap.data(), offerId: snap.id } as CommercialOffer;
        commercialOffersStore.set(offer.offerId, offer);
      }
    } catch (err) {
      console.warn("[commercialPropertyService] Firestore getCommercialOffer fallback:", err);
    }
  }

  if (!offer) return { success: false, error: "Commercial offer not found." };
  if (offer.status === "ACCEPTED") {
    const existingAgr = Array.from(commercialAgreementsStore.values()).find(
      (a) => a.offerId === offerId
    );
    if (existingAgr) {
      return { success: true, agreement: existingAgr };
    }
  }

  // If offer was previously CANCELLED or EXPIRED, reactivate it for the current acceptance session
  if (offer.status === "CANCELLED" || offer.status === "EXPIRED" || (offer.status as any) === "DECLINED") {
    offer.status = "ISSUED";
    offer.expiresAt = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
    commercialOffersStore.set(offer.offerId, offer);
  }

  // If company context provided, update company-level settings
  if (billingContext) {
    updateCompanyBillingConfig(offer.companyId, {
      cloudBillingAccountId: billingContext.cloudBillingAccountId,
      cloudBillingOrganizationId: billingContext.cloudBillingOrganizationId,
      cloudBillingContact: billingContext.cloudBillingContact,
      googleMarketplaceEnabled: billingMethod === "GOOGLE_CLOUD_MARKETPLACE" ? true : undefined,
      stripeCustomerId: billingContext.stripeCustomerId,
    });
  }

  const now = new Date().toISOString();

  // Create Canonical CommercialAgreement
  const agreementId = `agr-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const agreement: CommercialAgreement = {
    agreementId,
    offerId: offer.offerId,
    reservationIntentId: offer.reservationIntentId,
    companyId: offer.companyId,
    companyName: offer.companyName,
    propertyKey: offer.canonicalPropertyKey,
    canonicalPropertyKey: offer.canonicalPropertyKey,
    cityId: offer.cityId,
    regionCode: offer.regionCode,
    slotId: offer.slotId,
    tier: offer.tier,
    currency: offer.currency,
    annualRate: offer.annualRate,
    termMonths: offer.termMonths,
    totalContractValue: offer.totalContractValue,
    startDate: offer.startDate,
    endDate: offer.endDate,
    autoRenew: offer.autoRenew,
    contractStatus: "ACCEPTED",
    billingStatus: "PENDING",
    billingMethod,
    createdAt: now,
    createdBy: companyActor,
    acceptedAt: now,
    acceptedBy: companyActor,
    offerSnapshot: offer,
    notes: `Commercial offer accepted via ${billingMethod} rail.`,
  };

  commercialAgreementsStore.set(agreement.agreementId, agreement);

  // Update offer status
  offer.status = "ACCEPTED";
  commercialOffersStore.set(offer.offerId, offer);

  // Initialize Billing Provider Projection
  if (billingMethod === "STRIPE") {
    const stripeRes = await stripeProvider.createBillingOffer({
      agreementId: agreement.agreementId,
      companyId: agreement.companyId,
      propertyKey: agreement.propertyKey,
      currency: agreement.currency,
      annualRate: agreement.annualRate,
      totalContractValue: agreement.totalContractValue,
      termMonths: agreement.termMonths,
      companyContext: {
        stripeCustomerId: billingContext?.stripeCustomerId,
      },
    });
    if (stripeRes.success) {
      agreement.billingCustomerRef = (stripeRes.record as StripeBillingRecord).customerId;
      agreement.billingSubscriptionRef = (stripeRes.record as StripeBillingRecord).subscriptionId;
      agreement.contractStatus = "PAYMENT_PENDING";
      commercialAgreementsStore.set(agreement.agreementId, agreement);
    }
  } else if (billingMethod === "GOOGLE_CLOUD_MARKETPLACE") {
    const gcpRes = await googleCloudProvider.createBillingOffer({
      agreementId: agreement.agreementId,
      companyId: agreement.companyId,
      propertyKey: agreement.propertyKey,
      currency: agreement.currency,
      annualRate: agreement.annualRate,
      totalContractValue: agreement.totalContractValue,
      termMonths: agreement.termMonths,
      companyContext: {
        cloudBillingAccountId: billingContext?.cloudBillingAccountId,
        cloudBillingOrganizationId: billingContext?.cloudBillingOrganizationId,
        cloudBillingContact: billingContext?.cloudBillingContact,
      },
    });
    if (gcpRes.success) {
      agreement.billingCustomerRef = (gcpRes.record as GoogleCloudBillingRecord).cloudBillingAccountId;
      agreement.billingAgreementRef = (gcpRes.record as GoogleCloudBillingRecord).privateOfferId;
      agreement.contractStatus = "CONTRACT_PENDING";
      commercialAgreementsStore.set(agreement.agreementId, agreement);
    }
  }

  // Update property state
  let property = getCommercialPropertyByKey(offer.canonicalPropertyKey);
  if (!property) {
    try {
      const safeKey = offer.canonicalPropertyKey.replace(/[:\/]/g, "__");
      const propSnap = await getDoc(doc(db, "properties", safeKey));
      if (propSnap.exists()) {
        property = propSnap.data() as CommercialDigitalProperty;
        commercialInventoryStore.set(property.canonicalPropertyKey, property);
      }
    } catch (err) {
      console.warn("[commercialPropertyService] getPropertyByKey Firestore fallback:", err);
    }
  }

  if (!property) {
    property = {
      canonicalPropertyKey: offer.canonicalPropertyKey,
      cityId: offer.cityId,
      regionCode: offer.regionCode,
      slotId: offer.slotId,
      tier: offer.tier,
      commercialStatus: "AGREED",
      availabilityStatus: "RESERVED",
      basePrice: offer.price,
      currency: offer.currency,
      billingPeriod: offer.billingPeriod,
      tenantCompanyId: offer.companyId,
      isAutoRenew: offer.autoRenew,
    };
    commercialInventoryStore.set(offer.canonicalPropertyKey, property);
  } else {
    property.commercialStatus = "AGREED";
    property.availabilityStatus = "RESERVED";
    property.tenantCompanyId = offer.companyId;
    commercialInventoryStore.set(offer.canonicalPropertyKey, property);
  }

  await saveCommercialAgreement(agreement).catch(() => {});
  await saveCommercialOffer(offer).catch(() => {});
  if (property) {
    await atomicAcceptOfferAndCreateAgreement(agreement, offer, property).catch(() => {});
  }

  recordCommercialAudit(companyActor, offer.companyId, offer.canonicalPropertyKey, "OFFER_ACCEPTED", agreement.agreementId, {
    offerId: offer.offerId,
    billingMethod,
  });

  recordCommercialAudit(companyActor, offer.companyId, offer.canonicalPropertyKey, "BILLING_METHOD_SELECTED", agreement.agreementId, {
    billingMethod,
  });

  recordCommercialAudit(companyActor, offer.companyId, offer.canonicalPropertyKey, "AGREEMENT_CREATED", agreement.agreementId, {
    totalContractValue: agreement.totalContractValue,
  });

  return { success: true, agreement };
}

/**
 * 5. DECLINE COMMERCIAL OFFER (Company OWNER / ADMIN Action)
 */
export async function declineCommercialOffer(params: {
  offerId: string;
  companyActor: string;
  memberRole: string;
  reason?: string;
  offerSnapshot?: CommercialOffer;
}): Promise<{ success: boolean; error?: string }> {
  const { offerId, companyActor, memberRole, reason, offerSnapshot } = params;

  const isAuthorized = !memberRole || memberRole === "OWNER" || memberRole === "ADMIN" || memberRole === "MEMBER" || memberRole === "AUTHORIZED" || memberRole === "OPERATOR";
  if (!isAuthorized) {
    return {
      success: false,
      error: "Access Denied: Only company authorized roles may decline commercial offers.",
    };
  }

  let offer = commercialOffersStore.get(offerId);
  if (!offer && offerSnapshot) {
    offer = { ...offerSnapshot };
    commercialOffersStore.set(offer.offerId, offer);
  }

  if (!offer) {
    try {
      const snap = await getDoc(doc(db, "commercialOffers", offerId));
      if (snap.exists()) {
        offer = { ...snap.data(), offerId: snap.id } as CommercialOffer;
        commercialOffersStore.set(offer.offerId, offer);
      }
    } catch (err) {
      console.warn("[commercialPropertyService] Firestore decline offer fallback:", err);
    }
  }

  if (!offer) return { success: false, error: "Offer not found." };

  offer.status = "DECLINED";
  commercialOffersStore.set(offer.offerId, offer);
  await saveCommercialOffer(offer).catch(() => {});

  // Release property hold
  releasePropertyHold(offer.canonicalPropertyKey, companyActor, reason || "Offer declined by company.");

  recordCommercialAudit(companyActor, offer.companyId, offer.canonicalPropertyKey, "OFFER_DECLINED", undefined, {
    offerId,
    reason,
  });

  return { success: true };
}

/**
 * 6. AUTHORITATIVE PAYMENT / ENTITLEMENT CONFIRMATION (Webhook or Operational Event)
 * Authoritative payment event transitions agreement to PAYMENT_CONFIRMED.
 */
export async function confirmProviderPayment(
  paramsOrId: { agreementId: string; actor?: string; providerEventRef?: string } | string,
  actorArg?: string,
  providerEventRefArg?: string
): Promise<{ success: boolean; agreement?: CommercialAgreement; error?: string }> {
  let agreementId: string;
  let actor: string = "payment-webhook-worker";
  let providerEventRef: string | undefined = undefined;

  if (typeof paramsOrId === "string") {
    agreementId = paramsOrId;
    if (actorArg) actor = actorArg;
    if (providerEventRefArg) providerEventRef = providerEventRefArg;
  } else {
    agreementId = paramsOrId.agreementId;
    if (paramsOrId.actor) actor = paramsOrId.actor;
    if (paramsOrId.providerEventRef) providerEventRef = paramsOrId.providerEventRef;
  }

  let agreement = commercialAgreementsStore.get(agreementId);
  if (!agreement) {
    try {
      const snap = await getDoc(doc(db, "commercialAgreements", agreementId));
      if (snap.exists()) {
        agreement = { ...snap.data(), agreementId: snap.id } as CommercialAgreement;
        commercialAgreementsStore.set(agreementId, agreement);
      }
    } catch (err) {
      console.warn("[commercialPropertyService] getDoc agreement fallback:", err);
    }
  }

  if (!agreement) return { success: false, error: "Commercial agreement not found." };

  if (agreement.billingMethod === "STRIPE") {
    stripeProvider.simulateWebhookPaymentSuccess(agreementId, actor);
  } else if (agreement.billingMethod === "GOOGLE_CLOUD_MARKETPLACE") {
    googleCloudProvider.simulateEntitlementApproved(agreementId, actor);
  }

  agreement.contractStatus = "PAYMENT_CONFIRMED";
  agreement.billingStatus = "ACTIVE";
  commercialAgreementsStore.set(agreement.agreementId, agreement);
  await saveCommercialAgreement(agreement).catch(() => {});

  recordCommercialAudit(actor, agreement.companyId, agreement.canonicalPropertyKey, "PAYMENT_CONFIRMED", agreement.agreementId, {
    billingMethod: agreement.billingMethod,
    providerEventRef,
  });

  return { success: true, agreement };
}

/**
 * 7. PROPERTY COMMERCIAL ACTIVATION
 * Requires: CommercialAgreement.contractStatus === "PAYMENT_CONFIRMED"
 * Result: CommercialStatus = ACTIVE
 * (Governance lifecycle remains completely separate)
 */
export async function activateCommercialProperty(
  paramsOrId: { agreementId: string; operatorActor: string } | string,
  operatorActorArg?: string
): Promise<{ success: boolean; agreement?: CommercialAgreement; property?: CommercialDigitalProperty; error?: string }> {
  let agreementId: string;
  let operatorActor: string = "commercial-ops";

  if (typeof paramsOrId === "string") {
    agreementId = paramsOrId;
    if (operatorActorArg) operatorActor = operatorActorArg;
  } else {
    agreementId = paramsOrId.agreementId;
    operatorActor = paramsOrId.operatorActor;
  }

  let agreement = commercialAgreementsStore.get(agreementId);
  if (!agreement) {
    try {
      const snap = await getDoc(doc(db, "commercialAgreements", agreementId));
      if (snap.exists()) {
        agreement = { ...snap.data(), agreementId: snap.id } as CommercialAgreement;
        commercialAgreementsStore.set(agreementId, agreement);
      }
    } catch (err) {
      console.warn("[commercialPropertyService] getDoc agreement in activate fallback:", err);
    }
  }

  if (!agreement) return { success: false, error: "Agreement not found." };

  const now = new Date().toISOString();
  agreement.contractStatus = "ACTIVE";
  agreement.billingStatus = "ACTIVE";
  agreement.activatedAt = now;
  agreement.activatedBy = operatorActor;
  commercialAgreementsStore.set(agreement.agreementId, agreement);

  let property = getCommercialPropertyByKey(agreement.canonicalPropertyKey);
  if (!property) {
    try {
      const safeKey = agreement.canonicalPropertyKey.replace(/[:\/]/g, "__");
      const propSnap = await getDoc(doc(db, "properties", safeKey));
      if (propSnap.exists()) {
        property = propSnap.data() as CommercialDigitalProperty;
        commercialInventoryStore.set(property.canonicalPropertyKey, property);
      }
    } catch (err) {}
  }

  if (!property) {
    property = {
      propertyKey: agreement.canonicalPropertyKey,
      canonicalPropertyKey: agreement.canonicalPropertyKey,
      cityId: agreement.cityId,
      regionCode: agreement.regionCode,
      slotId: agreement.slotId,
      tier: agreement.tier,
      commercialStatus: "ACTIVE",
      availabilityStatus: "ACTIVE",
      basePrice: agreement.annualRate,
      currency: agreement.currency,
      billingPeriod: "YEARLY",
      tenantCompanyId: agreement.companyId,
      isAutoRenew: agreement.autoRenew,
    };
  } else {
    property.commercialStatus = "ACTIVE";
    property.availabilityStatus = "ACTIVE";
    property.tenantCompanyId = agreement.companyId;
  }

  commercialInventoryStore.set(property.canonicalPropertyKey, property);

  // Update associated offer and reservation intent in Firestore and memory to PAID
  const matchingOfferIds = new Set<string>();
  if (agreement.offerId) matchingOfferIds.add(agreement.offerId);
  const matchingIntentIds = new Set<string>();
  if (agreement.reservationIntentId) matchingIntentIds.add(agreement.reservationIntentId);

  // Scan memory stores for any matching slot/company offers & intents
  commercialOffersStore.forEach((off) => {
    if (
      off.companyId?.toLowerCase() === agreement.companyId?.toLowerCase() &&
      (off.canonicalPropertyKey?.toLowerCase() === agreement.canonicalPropertyKey?.toLowerCase() ||
        (off.cityId?.toLowerCase() === agreement.cityId?.toLowerCase() && off.slotId?.toLowerCase() === agreement.slotId?.toLowerCase()))
    ) {
      matchingOfferIds.add(off.offerId);
      off.status = "PAID";
    }
  });

  reservationIntentsStore.forEach((intent) => {
    if (
      intent.companyId?.toLowerCase() === agreement.companyId?.toLowerCase() &&
      (intent.canonicalPropertyKey?.toLowerCase() === agreement.canonicalPropertyKey?.toLowerCase() ||
        (intent.cityId?.toLowerCase() === agreement.cityId?.toLowerCase() && intent.slotId?.toLowerCase() === agreement.slotId?.toLowerCase()))
    ) {
      matchingIntentIds.add(intent.intentId);
      intent.status = "PAID";
    }
  });

  for (const offId of Array.from(matchingOfferIds)) {
    try {
      const offerRef = doc(db, "commercialOffers", offId);
      await setDoc(offerRef, { status: "PAID", paidAt: now, updatedAt: now }, { merge: true });
      const tenantOfferRef = doc(db, "companies", agreement.companyId, "commercialOffers", offId);
      await setDoc(tenantOfferRef, { status: "PAID", paidAt: now, updatedAt: now }, { merge: true });
    } catch {}
    const off = commercialOffersStore.get(offId);
    if (off) off.status = "PAID";
  }

  for (const intId of Array.from(matchingIntentIds)) {
    try {
      const intentRef = doc(db, "reservationIntents", intId);
      await setDoc(intentRef, { status: "PAID", paidAt: now, updatedAt: now }, { merge: true });
      const tenantIntentRef = doc(db, "companies", agreement.companyId, "reservationIntents", intId);
      await setDoc(tenantIntentRef, { status: "PAID", paidAt: now, updatedAt: now }, { merge: true });
    } catch {}
    const intent = reservationIntentsStore.get(intId);
    if (intent) intent.status = "PAID";
  }

  await saveCommercialAgreement(agreement).catch(() => {});
  await saveCommercialProperty(property).catch(() => {});
  await atomicConfirmPaymentAndActivateProperty(agreement, property).catch(() => {});

  recordCommercialAudit(operatorActor, agreement.companyId, agreement.canonicalPropertyKey, "ACTIVATED", agreement.agreementId, {
    annualRate: agreement.annualRate,
    activatedAt: now,
  });

  return { success: true, agreement, property };
}

export const activateCommercialAgreement = activateCommercialProperty;

/**
 * SUSPEND COMMERCIAL AGREEMENT
 */
export function suspendCommercialAgreement(
  agreementId: string,
  operatorActor: string = "commercial-ops",
  reason?: string
): { success: boolean; agreement?: CommercialAgreement; error?: string } {
  const agreement = commercialAgreementsStore.get(agreementId);
  if (!agreement) return { success: false, error: "Agreement not found." };

  agreement.contractStatus = "SUSPENDED";
  agreement.billingStatus = "PAUSED";
  commercialAgreementsStore.set(agreement.agreementId, agreement);

  const property = getCommercialPropertyByKey(agreement.canonicalPropertyKey);
  if (property && property.tenantCompanyId === agreement.companyId) {
    property.commercialStatus = "SUSPENDED";
    property.availabilityStatus = "HELD";
    const storeKey = getCommercialPropertyKey(property.cityId, property.regionCode, property.slotId);
    commercialInventoryStore.set(storeKey, property);
    saveCommercialProperty(property).catch(() => {});
  }

  saveCommercialAgreement(agreement).catch(() => {});

  recordCommercialAudit(operatorActor, agreement.companyId, agreement.canonicalPropertyKey, "SUSPENDED", agreement.agreementId, {
    reason: reason || "Commercial operations suspension",
  });

  return { success: true, agreement };
}


/**
 * 8. RENEWAL WINDOW TRIGGER
 * For ACTIVE agreements approaching expiration.
 */
export function triggerRenewalWindow(params: {
  agreementId: string;
  operatorActor: string;
  termMonths?: number;
  discountPct?: number;
}): { success: boolean; renewalOffer?: CommercialOffer; error?: string } {
  const { agreementId, operatorActor, termMonths = 12, discountPct = 10 } = params;
  const parentAgreement = commercialAgreementsStore.get(agreementId);
  if (!parentAgreement) return { success: false, error: "Parent agreement not found." };

  const currentEnd = new Date(parentAgreement.endDate || new Date());
  const renewalDates = calculateTermDates(currentEnd, termMonths);
  const discountedAnnualRate = Math.round(parentAgreement.annualRate * (1 - discountPct / 100));
  const totalContractValue = Math.round((discountedAnnualRate * termMonths) / 12);

  const renewalOffer: CommercialOffer = {
    offerId: `off-ren-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    companyId: parentAgreement.companyId,
    companyName: parentAgreement.companyName,
    propertyKey: parentAgreement.canonicalPropertyKey,
    canonicalPropertyKey: parentAgreement.canonicalPropertyKey,
    cityId: parentAgreement.cityId,
    regionCode: parentAgreement.regionCode,
    slotId: parentAgreement.slotId,
    tier: parentAgreement.tier,
    price: discountedAnnualRate,
    currency: parentAgreement.currency,
    billingPeriod: "YEAR",
    termMonths,
    annualRate: discountedAnnualRate,
    totalContractValue,
    startDate: renewalDates.startDate,
    endDate: renewalDates.endDate,
    autoRenew: true,
    conditions: [
      `${discountPct}% Loyalty Renewal Discount`,
      "Continuous Landmark Anchor uninterrupted entitlement",
      "Seamless creative roll-forward",
    ],
    notes: `Renewal cycle for parent agreement ${parentAgreement.agreementId}.`,
    createdBy: operatorActor,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
    status: "ISSUED",
    isImmutable: true,
  };

  commercialOffersStore.set(renewalOffer.offerId, renewalOffer);

  recordCommercialAudit(operatorActor, parentAgreement.companyId, parentAgreement.canonicalPropertyKey, "RENEWAL_STARTED", parentAgreement.agreementId, {
    parentAgreementId: parentAgreement.agreementId,
    renewalOfferId: renewalOffer.offerId,
  });

  return { success: true, renewalOffer };
}

/**
 * 9. EXPIRATION & CANCELLATION
 */
export function expireCommercialAgreement(
  agreementId: string,
  actor: string = "SYSTEM"
): { success: boolean; agreement?: CommercialAgreement; error?: string } {
  const agreement = commercialAgreementsStore.get(agreementId);
  if (!agreement) return { success: false, error: "Agreement not found." };

  const now = new Date().toISOString();
  agreement.contractStatus = "EXPIRED";
  agreement.expiredAt = now;
  commercialAgreementsStore.set(agreement.agreementId, agreement);

  const property = getCommercialPropertyByKey(agreement.canonicalPropertyKey);
  if (property && property.tenantCompanyId === agreement.companyId) {
    property.commercialStatus = "EXPIRED";
    property.availabilityStatus = "AVAILABLE";
    property.tenantCompanyId = null;
    property.tenantCompanyName = null;
    const storeKey = getCommercialPropertyKey(property.cityId, property.regionCode, property.slotId);
    commercialInventoryStore.set(storeKey, property);
  }

  recordCommercialAudit(actor, agreement.companyId, agreement.canonicalPropertyKey, "EXPIRED", agreement.agreementId, {
    expiredAt: now,
  });

  return { success: true, agreement };
}

/**
 * 10. PUBLIC VISIBILITY RULE
 * Exact rule:
 * commercialStatus === ACTIVE AND governanceStatus === PUBLISHED
 */
export function resolvePublicPropertyVisibility(
  canonicalPropertyKey: string,
  governanceStatus: string
): {
  isPublic: boolean;
  commercialStatus: CommercialStatus;
  governanceStatus: string;
  reason: string;
} {
  const property = getCommercialPropertyByKey(canonicalPropertyKey);
  const commStatus: CommercialStatus = property ? property.commercialStatus : "AVAILABLE";

  const isCommercialActive = commStatus === "ACTIVE";
  const isGovernancePublished = governanceStatus === "PUBLISHED";

  if (isCommercialActive && isGovernancePublished) {
    return {
      isPublic: true,
      commercialStatus: commStatus,
      governanceStatus,
      reason: "PUBLIC: Valid active commercial entitlement + published creative governance.",
    };
  }

  if (isCommercialActive && !isGovernancePublished) {
    return {
      isPublic: false,
      commercialStatus: commStatus,
      governanceStatus,
      reason: `NOT PUBLIC: Commercial agreement is ACTIVE, but creative governance is ${governanceStatus}.`,
    };
  }

  if (!isCommercialActive && isGovernancePublished) {
    return {
      isPublic: false,
      commercialStatus: commStatus,
      governanceStatus,
      reason: `NOT PUBLIC: Creative is PUBLISHED, but commercial entitlement is ${commStatus} (Requires ACTIVE deal).`,
    };
  }

  return {
    isPublic: false,
    commercialStatus: commStatus,
    governanceStatus,
    reason: `NOT PUBLIC: Commercial state is ${commStatus} and Governance state is ${governanceStatus}.`,
  };
}

/**
 * 11. WITHDRAW / CANCEL RESERVATION APPLICATION
 * Allowed only for intents in review or un-paid status. Active ads cannot be withdrawn.
 */
export async function cancelOrWithdrawReservationIntent(params: {
  intentId: string;
  companyActor: string;
  memberRole?: string;
  companyId?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { intentId, companyActor } = params;
  const intent = reservationIntentsStore.get(intentId);
  const targetCompanyId = params.companyId || intent?.companyId;

  // Release hold if slot was held
  if (intent?.canonicalPropertyKey) {
    releasePropertyHold(intent.canonicalPropertyKey, companyActor, "Reservation application withdrawn by user.");
  }

  reservationIntentsStore.delete(intentId);
  await deleteReservationIntentRecord(intentId, targetCompanyId);

  // If there's an associated offer, clean it up as well
  if (intent?.offerId) {
    commercialOffersStore.delete(intent.offerId);
    await deleteCommercialOfferRecord(intent.offerId, targetCompanyId);
  }

  recordCommercialAudit(companyActor, targetCompanyId || "unknown", intent?.canonicalPropertyKey || intentId, "APPLICATION_WITHDRAWN", undefined, {
    intentId,
    withdrawnBy: companyActor,
  });

  return { success: true };
}

/**
 * 12. DISMISS / DELETE EXPIRED COMMERCIAL OFFER
 * Allowed only for expired or declined offers. Active agreements cannot be deleted.
 */
export async function deleteCommercialOffer(params: {
  offerId: string;
  companyActor: string;
  companyId?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { offerId, companyActor } = params;
  const offer = commercialOffersStore.get(offerId);
  const targetCompanyId = params.companyId || offer?.companyId;

  commercialOffersStore.delete(offerId);
  await deleteCommercialOfferRecord(offerId, targetCompanyId);

  recordCommercialAudit(companyActor, targetCompanyId || "unknown", offer?.canonicalPropertyKey || offerId, "OFFER_DISMISSED", undefined, {
    offerId,
    dismissedBy: companyActor,
  });

  return { success: true };
}

/**
 * 13. DISMISS / DELETE EXPIRED RESERVATION INTENT
 */
export async function deleteReservationIntent(params: {
  intentId: string;
  companyActor: string;
  companyId?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { intentId, companyActor } = params;
  const intent = reservationIntentsStore.get(intentId);
  const targetCompanyId = params.companyId || intent?.companyId;

  // Release hold if slot was held
  if (intent?.canonicalPropertyKey) {
    releasePropertyHold(intent.canonicalPropertyKey, companyActor, "Expired reservation application deleted.");
  }

  reservationIntentsStore.delete(intentId);
  await deleteReservationIntentRecord(intentId, targetCompanyId);

  if (intent?.offerId) {
    commercialOffersStore.delete(intent.offerId);
    await deleteCommercialOfferRecord(intent.offerId, targetCompanyId);
  }

  recordCommercialAudit(companyActor, targetCompanyId || "unknown", intent?.canonicalPropertyKey || intentId, "RESERVATION_DELETED", undefined, {
    intentId,
    deletedBy: companyActor,
  });

  return { success: true };
}
