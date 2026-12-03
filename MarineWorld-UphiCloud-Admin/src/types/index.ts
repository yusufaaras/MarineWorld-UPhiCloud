export type AdminRole = "SUPERADMIN" | "OPERATOR" | "SUPPORT";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  title: string;
  role: AdminRole;
  avatar?: string;
  status: "ACTIVE" | "INACTIVE";
  lastLogin?: string;
  createdAt: string;
}

export type SetupPackageTier = "ENTERPRISE" | "GROWTH" | "STARTER" | "SOVEREIGN";

export type CompanyOperatingStatus = "AKTİF" | "ONAY_BEKLİYOR" | "PASİF" | "ASKIDA";
export type CompanyAccreditationStatus = "ONAYLI" | "STANDART" | "RESMİ_ÜYE" | "BEKLEMEDE";

export interface AdminCompanyRecord {
  id: string;
  name: string;
  legalName?: string;
  tagline?: string;
  slug: string;
  logo?: string;
  sectorCityId: string;
  sectorCityName: string;
  country: string;
  countryCode: string;
  city: string;
  enrollmentCode?: string;
  enrollmentOrganizationName?: string;
  discountRate?: number;
  packageTier: SetupPackageTier;
  packagePriceMonthly: number;
  packagePriceDisplay: string;
  operatingStatus: CompanyOperatingStatus;
  accreditationStatus: CompanyAccreditationStatus;
  isDiscounted: boolean;
  contactEmail?: string;
  contactPhone?: string;
  phone?: string;
  website?: string;
  industry?: string;
  description?: string;
  coverImage?: string;
  logoUrl?: string;
  verificationStatus?: string;
  createdAt: string;
  updatedAt: string;
}

export type OrganizationType = 
  | "LİMAN_BAŞKANLIĞI_OTORİTE"
  | "DENİZCİLİK_FEDERASYONU"
  | "DENİZ_TİCARET_ODASI"
  | "AKADEMİ_ARAŞTIRMA"
  | "ÖZEL_EKOSİSTEM_KONSORSİYUMU";

export type OrganizationAccreditation = 
  | "SOVEREIGN_PARTNER" 
  | "STATUTORY_AUTHORITY" 
  | "GLOBAL_ALLIANCE" 
  | "ACCREDITED_BODY";

export interface OfficialOrganizationRecord {
  id: string;
  slug?: string;
  name: string;
  codeId: string;
  legalName: string;
  category: "DEVLET_LIMAN" | "OZEL_EKOSISTEM" | "ODA_FEDERASYON" | "AKADEMI_ARASTIRMA";
  orgTypeDisplay: string;
  city: string;
  country: string;
  countryCode: string;
  region: string;
  enrollmentCode: string;
  discountRate: number;
  memberCompanyCount: number;
  accreditation: OrganizationAccreditation;
  status: "AKREDİTE" | "ONAY_BEKLİYOR" | "PASİF";
  officialWebsite?: string;
  contactEmail?: string;
  reservationCode?: string;
  isReserved?: boolean;
  reservationStatus?: "RESERVED" | "CLAIMED";
  setupPassword?: string;
  setupEmail?: string;
  claimedAt?: string;
  claimedByEmail?: string;
  principalAuthorityName?: string;
  officialContactEmail?: string;
  password?: string;
  tagline?: string;
  aboutDescription?: string;
  description?: string;
  heroTitle?: string;
  ecosystemSubtitle?: string;
  logoUrl?: string;
  logo?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// COMMERCIAL PROPERTIES, DEALS & ADS LIFECYCLE TYPES
// -------------------------------------------------------------
export type CommercialPropertyTier = "LANDMARK" | "FLAGSHIP" | "PRESENCE";
export type CommercialStatus = "AVAILABLE" | "HELD" | "RESERVED" | "OFFERED" | "AGREED" | "PAYMENT_PENDING" | "ACTIVE" | "EXPIRED" | "SUSPENDED";
export type ReservationIntentStatus = "PENDING_REVIEW" | "UNDER_COMMERCIAL_REVIEW" | "OFFER_CREATED" | "DECLINED" | "EXPIRED" | "CANCELLED";
export type CommercialOfferStatus = "DRAFT" | "ISSUED" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "CANCELLED";
export type CommercialContractStatus = "ACCEPTED" | "CONTRACT_PENDING" | "PAYMENT_PENDING" | "PAYMENT_CONFIRMED" | "ACTIVE" | "SUSPENDED" | "EXPIRED" | "CANCELLED";

export interface CommercialDigitalProperty {
  cityId: string;
  regionCode: string;
  slotId: string;
  canonicalPropertyKey: string;
  propertyName: string;
  frontageDescription: string;
  tier: CommercialPropertyTier;
  tierName: string;
  tenantCompanyId?: string | null;
  tenantCompanyName?: string | null;
  availabilityStatus: CommercialStatus;
  commercialStatus: CommercialStatus;
  pricingModel: string;
  price: number;
  currency: string;
  billingPeriod: string;
  termOptions?: Array<{
    termMonths: number;
    label: string;
    billingPeriod: string;
    price: number;
    currency: string;
    discountPct?: number;
  }>;
  termDetails?: {
    startDate?: string;
    endDate?: string;
    termLengthMonths?: number;
    autoRenew?: boolean;
  };
  features?: string[];
  locationSpecification?: string;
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
  commercialTermsSnapshot: {
    tier: CommercialPropertyTier;
    pricingModel: string;
    price: number;
    currency: string;
    billingPeriod: string;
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
  billingPeriod: string;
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
  billingStatus: string;
  billingMethod: "STRIPE" | "GOOGLE_CLOUD_MARKETPLACE";
  billingCustomerRef?: string;
  billingSubscriptionRef?: string;
  billingAgreementRef?: string;
  createdAt: string;
  createdBy: string;
  acceptedAt?: string;
  acceptedBy?: string;
  activatedAt?: string;
  activatedBy?: string;
  notes?: string;
}

export type PropertySlotType =
  | "DIGITAL_PROPERTY_FLAGSHIP"
  | "DIGITAL_PROPERTY_DISTRICTS"
  | "DIGITAL_PROPERTY_COMPANY_PRESENCE";

export interface AdvertisementRecord {
  id: string;
  intentId?: string;
  offerId?: string;
  agreementId?: string;
  canonicalPropertyKey?: string;
  sponsorCompanyName: string;
  sponsorCompanyId?: string;
  campaignTitle: string;
  sectorCityId: string;
  sectorCityName: string;
  country: string;
  countryCode: string;
  slotType: PropertySlotType | string;
  slotTypeName: string;
  regionEdition: string;
  monthlyPrice: number;
  monthlyPriceDisplay: string;
  annualPrice?: number;
  status: "YAYINDA" | "İNCELEMEDE" | "ONAYLANDI" | "REDDEDİLDİ" | "ÖDEME_BEKLİYOR" | "SÜRESİ_DOLDU";
  paymentDueAt?: string; // 3-Day Payment Deadline
  startDate?: string;
  endDate?: string;
  targetUrl?: string;
  bannerImageUrl?: string;
  tagline?: string;
  aboutDescription?: string;
  description?: string;
  heroTitle?: string;
  ecosystemSubtitle?: string;
  logoUrl?: string;
  logo?: string;
  createdAt: string;
  updatedAt: string;
  // Company Profile Details
  companyLegalName?: string;
  companyEmail?: string;
  companyPhone?: string;
  companyWebsite?: string;
  companyIndustry?: string;
  companyCity?: string;
  companyCountry?: string;
  companyLogoUrl?: string;
  companyCoverImage?: string;
  companyDescription?: string;
  companyVerificationStatus?: string;
  // Reservation Intent & Application Notes
  reservationNotes?: string;
  requestedBy?: string;
  // Creative Details
  creativeHeadline?: string;
  creativeSubheadline?: string;
  creativeDescription?: string;
  creativeMediaUrl?: string;
  creativeLogoUrl?: string;
  creativeCtaLabel?: string;
  creativeCtaHref?: string;
  frontageDescription?: string;
  // Payment & Settlement Details
  paymentStatus?: "UNPAID" | "PENDING" | "PAID" | "CONFIRMED";
  isPaid?: boolean;
  paidAmount?: number;
  paidAt?: string;
  billingMethod?: string;
  paymentReference?: string;
}

export interface SupportMessageRecord {
  id: string;
  senderName: string;
  companyName: string;
  companyId?: string;
  email: string;
  subject: string;
  body: string;
  priority: "HIGH" | "URGENT" | "NORMAL" | "LOW";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  timestamp: string;
  replies?: Array<{
    id: string;
    sender: string;
    role: string;
    body: string;
    timestamp: string;
  }>;
}

export interface AuditEvent {
  id: string;
  eventType: "AUTH_LOGIN" | "COMPANY_APPROVAL" | "AD_APPROVAL" | "TARIFF_CHANGE" | "ORG_ENROLLMENT" | "SECURITY_ALERT" | "PROPERTY_OFFER_ISSUED" | "PROPERTY_ACTIVATED" | "PROPERTY_SUSPENDED" | "PROPERTY_RELEASED";
  actorEmail: string;
  actorName: string;
  actorRole: string;
  actionSummary: string;
  details?: Record<string, any>;
  ipAddress?: string;
  timestamp: string;
}

export interface TelemetryRevenueData {
  arrTotal: number;
  monthlyTotal: number;
  stripe: {
    monthly: number;
    activeSubscribers: number;
    sharePercentage: number;
    status: "CANLI BAĞLI" | "OFFLINE";
  };
  gcpMarketplace: {
    monthly: number;
    enterpriseLicenses: number;
    sharePercentage: number;
    status: "GCP PRODUCTION" | "OFFLINE";
  };
  cityAds: {
    monthly: number;
    activeContracts: number;
    sharePercentage: number;
    status: "ESCROW DIRECT" | "OFFLINE";
  };
}

export interface EmailStudioUser {
  id: string;
  email: string;
  name: string;
  password?: string;
  role: "ADMIN" | "SPECIALIST" | "OPERATOR";
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
  lastLogin?: string;
  createdBy?: string;
}

export interface EmailStudioCampaign {
  id: string;
  companyName: string;
  companySlug: string;
  seriesName: string;
  recipientName?: string;
  companyUrl: string;
  ecosystemUrl: string;
  institutionalUrl: string;
  introUrl: string;
  createdByEmail: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
  copyCount?: number;
  clickCount?: number;
}

export interface HelpRequest {
  id: string;
  name: string;
  email: string;
  organization?: string;
  topic: string;
  pageOrScreen?: string;
  message: string;
  status: "NEW" | "IN_PROGRESS" | "RESOLVED" | "ARCHIVED";
  adminNotes?: string;
  createdAt: string;
  updatedAt?: string;
  sourceUrl?: string;
}

export interface ReservedCompany {
  id: string; // company slug
  companyId: string;
  displayName: string;
  legalName: string;
  slug: string;
  sectorCityId: string;
  sectorCityName?: string;
  setupEmail: string; // setup.azimut-yacht@marineworld.city
  setupPassword: string; // plain text for admin reference
  passwordHash?: string;
  reservationCode: string; // 6-digit unique alphanumeric code, e.g. "B7X9K2"
  isReserved: boolean;
  reservationStatus: "RESERVED" | "CLAIMED" | "EXPIRED";
  claimedByEmail?: string;
  claimedByUserId?: string;
  claimedAt?: string;
  businessTwinUrl: string;
  claimUrl: string;
  workspaceUrl: string;
  notes?: string;
  collectionIds?: string[];
  tagline?: string;
  aboutDescription?: string;
  description?: string;
  heroTitle?: string;
  ecosystemSubtitle?: string;
  logoUrl?: string;
  logo?: string;
  createdAt: string;
  updatedAt: string;
}

export type ReservedCollectionColor =
  | "navy"
  | "cyan"
  | "amber"
  | "emerald"
  | "purple"
  | "rose";

export interface ReservedCompanyCollection {
  id: string;
  name: string;
  description?: string;
  color?: ReservedCollectionColor;
  companyIds: string[];
  collectionCode?: string; // 6-digit base code e.g. "100000", "110000"
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeInviteCode {
  code: string;
  role: string;
  createdAt: string;
  createdBy: string;
  note?: string;
  used: boolean;
  usedAt?: string | null;
  usedBy?: string | null;
}

export interface ExchangeUser {
  id: string;
  email: string;
  name: string;
  role: string;
  status: 'active' | 'pending' | 'disabled';
  createdAt: string;
  updatedAt: string;
  codeUsed?: string;
}





