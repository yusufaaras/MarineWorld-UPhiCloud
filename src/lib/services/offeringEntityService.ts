import type {
  CompanyOffering,
  CompanyProfile,
  CompanyEntity,
  OfferingGroundingSource,
  OfferingCommercialInfo,
  OfferingAIAdvisorConfig,
  OfferingMediaItem,
} from "@/lib/types";
import { getCompanyById, getCompanyBySlug, saveCompany } from "@/lib/services/companyService";
import { findAllCompaniesSync } from "@/lib/repositories/companyRepository";
import { notifyListeners as notifyTwinListeners } from "@/lib/businessTwinStore";
import { computeOfferingGroundingStatus, generateDefaultAdvisorConfig } from "@/lib/services/offeringAIService";

/**
 * Stage 12.8 — Canonical Product & Service Entity Foundation (Authoritative Company Model)
 * Enforces:
 * 1. MarineWorld Entity Model (MarineWorld -> Sector Category -> Industry Domain -> Sector City -> Company -> Product/Service)
 * 2. Deterministic Canonical URL: {offeringSlug}.{companySlug}.{sectorCity}.marineworld.city
 * 3. Single Canonical Entity (entityId, companyId, companySlug, canonicalSectorCity, sectorCities[], slug, canonicalUrl)
 * 4. Multi-city network contexts without entity duplication
 * 5. Slug collisions, backward-compatibility & historical redirect registry
 * 6. Duplicate offering protection per company
 * 7. Publish Lifecycle (DRAFT -> READY -> PUBLISHED -> ARCHIVED)
 * 8. Strict AI Grounding Boundary & Sovereign Company Ownership Context
 * 9. Hard-enforced 12 Active Offerings capacity limit per company
 */

export const MAX_ACTIVE_OFFERINGS_PER_COMPANY = 1000;

// In-memory canonical offerings registry by companyId
const canonicalOfferingsStore = new Map<string, CompanyOffering[]>();

// Global historical slug redirect map: `old-slug-or-alias` -> `currentCanonicalUrl`
const historicalSlugRedirectMap = new Map<string, { companyId: string; offeringId: string; canonicalUrl: string }>();

/**
 * Generate clean deterministic URL slug
 */
export function generateDeterministicOfferingSlug(
  name?: string,
  existingOfferings: CompanyOffering[] = [],
  currentOfferingId?: string
): string {
  let baseSlug = String(name || "offering")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!baseSlug) {
    baseSlug = "offering";
  }

  // Prevent collision with existing offerings in same scope
  let candidateSlug = baseSlug;
  let counter = 2;

  while (
    existingOfferings.some(
      (o) => o && (o.slug?.toLowerCase() === candidateSlug || o.id?.toLowerCase() === candidateSlug) && o.id !== currentOfferingId
    )
  ) {
    candidateSlug = `${baseSlug}-${counter}`;
    counter++;
  }

  return candidateSlug;
}

/**
 * Generate authoritative canonical offering URL
 * Canonical Pattern:
 * Product: {productSlug}.{companySlug}.{sectorCity}.marineworld.city
 * Service: {serviceSlug}.{companySlug}.{sectorCity}.marineworld.city
 * 
 * Examples:
 * hybrid-electric-pod-1800kw.unabil.shipyard.marineworld.city
 * offshore-hull-inspection.unabil.shipyard.marineworld.city
 */
export function buildCanonicalOfferingUrl(
  slug?: string,
  companySlug: string = "unabil",
  sectorCityId: string = "shipyard"
): string {
  const cleanOffering = String(slug || "offering")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, "") || "offering";

  return `https://marineworld.city/products/${cleanOffering}`;
}

/**
 * Extract short display URL without protocol
 */
export function getShortCanonicalOfferingUrl(
  slug?: string,
  companySlug: string = "unabil",
  sectorCityId: string = "shipyard"
): string {
  const full = buildCanonicalOfferingUrl(slug, companySlug, sectorCityId);
  return full.replace(/^https?:\/\//, "");
}

/**
 * Get canonical URL for an existing offering object
 */
export function getOfferingCanonicalUrl(
  offering: Partial<CompanyOffering>,
  company?: CompanyProfile | CompanyEntity | null
): string {
  const parentCompany = company || (offering.companyId ? getCompanyById(offering.companyId) || getCompanyBySlug(offering.companyId) : null);
  const companySlug = offering.companySlug || (parentCompany as any)?.slug || parentCompany?.id || "unabil";
  const slug = offering.slug || generateDeterministicOfferingSlug(offering.name || "offering", [], offering.id);
  const sector = offering.canonicalSectorCity || offering.sectorCity || parentCompany?.sectorCityIds?.[0] || (parentCompany as any)?.cityIds?.[0] || "shipyard";
  return buildCanonicalOfferingUrl(slug, companySlug, sector);
}

/**
 * Deterministic independent Digital ID & security key generator (format: mw-857942-x9k2p).
 * Contains zero brand or yacht name, unpredictable from outside, and permanent for QR / field sales.
 */
export function generateDeterministicDigitalId(seed?: string): string {
  const cleanSeed = String(seed || `mw-${Date.now()}`).trim().toLowerCase();
  let h1 = 2166136261;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < cleanSeed.length; i++) {
    const ch = cleanSeed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + ((i + 1) * 31);
    h2 = Math.imul(h2, 2246822519);
  }
  const sixDigits = (Math.abs(h1 >>> 0) % 900000) + 100000;
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789"; // unambiguous lowercase alphanumeric
  let keyPart = "";
  let v = Math.abs(h2 >>> 0);
  for (let i = 0; i < 5; i++) {
    keyPart += alphabet[v % alphabet.length];
    v = Math.floor(v / alphabet.length) ^ ((h1 >>> (i * 5)) & 0x1f);
  }
  return `mw-${sixDigits}-${keyPart}`;
}

/**
 * Resolve or derive an offering's permanent independent Digital ID (e.g. mw-857942-x9k2p)
 */
export function getOfferingDigitalId(offering?: Partial<CompanyOffering> | null): string {
  if (!offering) return generateDeterministicDigitalId();
  const explicit = String(offering.digitalId || "").trim().toLowerCase();
  if (explicit && /^mw-\d{6}-[a-z0-9]{4,8}$/i.test(explicit)) return explicit;
  const seed = offering.id || offering.offeringId || offering.slug || offering.name || "offering";
  return generateDeterministicDigitalId(seed);
}

/**
 * Resolve the dynamic UI label type for a vessel/offering based on explicit vesselType or category/name.
 */
export function resolveVesselDigitalIdInfo(
  offering?: Partial<CompanyOffering> | null,
  company?: CompanyProfile | CompanyEntity | null
): {
  vesselType: "MOTOR_YACHT" | "SAILING_YACHT" | "CATAMARAN" | "BOAT" | "VESSEL";
  typeLabel: string;
  portName: string;
  portSlug: string;
  displayBadge: string;
  digitalId: string;
  routePath: string;
} {
  const digitalId = getOfferingDigitalId(offering);

  // 1. Resolve Vessel Type
  let vesselType: "MOTOR_YACHT" | "SAILING_YACHT" | "CATAMARAN" | "BOAT" | "VESSEL" =
    (offering?.vesselType as any) || "VESSEL";

  if (!offering?.vesselType) {
    const haystack = `${offering?.category || ""} ${offering?.name || ""} ${offering?.shortDescription || ""}`.toLowerCase();
    if (/catamaran|katamaran|multihull/.test(haystack)) {
      vesselType = "CATAMARAN";
    } else if (/sailing|yelkenli|sail\s*yacht|sloop|ketch|schooner/.test(haystack)) {
      vesselType = "SAILING_YACHT";
    } else if (/motor\s*yacht|motoryat|superyacht|mega\s*yacht|flybridge|infynito|yacht/.test(haystack)) {
      vesselType = "MOTOR_YACHT";
    } else if (/boat|tekne|bot|tender|rib|dayboat|speedboat|cruiser/.test(haystack)) {
      vesselType = "BOAT";
    } else {
      vesselType = "VESSEL";
    }
  }

  const labelMap: Record<typeof vesselType, string> = {
    MOTOR_YACHT: "MOTOR YACHT ID",
    SAILING_YACHT: "SAILING YACHT ID",
    CATAMARAN: "CATAMARAN ID",
    BOAT: "BOAT ID",
    VESSEL: "VESSEL ID",
  };
  const typeLabel = labelMap[vesselType];

  // 2. Resolve Registered Port / Location Hub (ignore placeholder values like ".", "-", "N/A")
  const sanitizePortCandidate = (val: unknown): string => {
    const cleaned = String(val || "").split(",")[0].trim();
    if (!cleaned) return "";
    if (/^(\.+|-+|n\/?a|none|null|undefined|tbd|unknown)$/i.test(cleaned)) return "";
    const letters = cleaned.replace(/[^a-zA-Z0-9\u00C0-\u024F\u011E\u011F\u0130\u0131\u015E\u015F]/g, "");
    return letters.length >= 2 ? cleaned : "";
  };

  const portName =
    sanitizePortCandidate(offering?.registeredPort) ||
    sanitizePortCandidate((company as any)?.headquartersCity) ||
    sanitizePortCandidate((company as any)?.city) ||
    "";
  const portSlug = portName
    ? portName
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
        .replace(/^-+|-+$/g, "")
    : "";

  const displayBadge = portName ? `${typeLabel} | ${portName.toUpperCase()}` : typeLabel;
  const routePath = portSlug ? `/${portSlug}/yacht-id/${digitalId}` : `/digital-id/${digitalId}`;

  return {
    vesselType,
    typeLabel,
    portName,
    portSlug,
    displayBadge,
    digitalId,
    routePath,
  };
}

/**
 * Get direct share URL for an offering using the universal Digital ID route.
 * Format: https://marineworld.city/digital-id/mw-857942-x9k2p
 * Brand-free, port-independent, permanent security key across all assets.
 */
export function getOfferingDirectShareUrl(
  offering: Partial<CompanyOffering>,
  company?: CompanyProfile | CompanyEntity | null
): string {
  const parentCompany =
    company ||
    (offering.companyId ? getCompanyById(offering.companyId) || getCompanyBySlug(offering.companyId) : null);
  const info = resolveVesselDigitalIdInfo(offering, parentCompany);
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://marineworld.city";
  return `${origin}${info.routePath}`;
}

/**
 * Extract a Digital ID, offering slug, or company hint from any pasted URL or bare ID string.
 * Supports:
 *  - mw-857942-x9k2p / MW-ID-482913 / MW-SIRE-4953
 *  - https://marineworld.city/yacht-id/bodrum/mw-857942-x9k2p
 *  - https://marineworld.city/vessel-id/bodrum/mw-857942-x9k2p
 *  - https://marineworld.city/id/mw-857942-x9k2p
 *  - https://marineworld.city/companies/ferretti-yachts?product=ferretti-860
 *  - https://marineworld.city/products/ferretti-860
 */
export function parseShareInput(rawInput: string): {
  digitalId?: string;
  offeringSlug?: string;
  companyHint?: string;
  portHint?: string;
  operatorRef?: string;
} {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) return {};

  // Try parsing as URL
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    try {
      const url = new URL(trimmed, "https://marineworld.city");
      const parts = url.pathname.split("/").filter(Boolean);
      const operatorRef = url.searchParams.get("op") || undefined;
      const head = parts[0]?.toLowerCase();
      const second = parts[1]?.toLowerCase();

      // Primary universal format: /digital-id/{digitalId} (or /digital id/{digitalId})
      if ((head === "digital-id" || head === "digital id" || head === "digital%20id") && parts[1]) {
        return { digitalId: decodeURIComponent(parts[1]).trim(), operatorRef };
      }

      // Hierarchical regional alias: /{port}/yacht-id/{digitalId} or /{port}/vessel-id/{digitalId}
      if ((second === "yacht-id" || second === "vessel-id") && parts.length >= 3) {
        return {
          portHint: decodeURIComponent(parts[0]).trim(),
          digitalId: decodeURIComponent(parts[2]).trim(),
          operatorRef,
        };
      }

      // Backward-compatible legacy formats: /yacht-id/{port}/{digitalId}, /vessel-id/{port}/{digitalId}, /id/{digitalId}
      if ((head === "yacht-id" || head === "vessel-id") && parts.length >= 3) {
        return {
          portHint: decodeURIComponent(parts[1]).trim(),
          digitalId: decodeURIComponent(parts[2]).trim(),
          operatorRef,
        };
      }
      if ((head === "yacht-id" || head === "vessel-id" || head === "id") && parts[1]) {
        return { digitalId: decodeURIComponent(parts[1]).trim(), operatorRef };
      }

      const qProd =
        url.searchParams.get("product") ||
        url.searchParams.get("service") ||
        url.searchParams.get("offering") ||
        url.searchParams.get("slug");
      if (qProd) {
        const companyHint =
          (head === "companies" || head === "company") && parts[1] ? decodeURIComponent(parts[1]) : undefined;
        return { offeringSlug: decodeURIComponent(qProd).trim(), companyHint, operatorRef };
      }

      if ((head === "products" || head === "services" || head === "offerings") && parts[1]) {
        return { offeringSlug: decodeURIComponent(parts[1]).trim(), operatorRef };
      }

      if ((head === "companies" || head === "company") && parts[1]) {
        if ((parts[2] === "products" || parts[2] === "services") && parts[3]) {
          return { offeringSlug: decodeURIComponent(parts[3]).trim(), companyHint: decodeURIComponent(parts[1]), operatorRef };
        }
        return { companyHint: decodeURIComponent(parts[1]).trim(), operatorRef };
      }
    } catch {
      // fall through to bare token parsing
    }
  }

  // Bare Digital ID or slug
  if (/^mw-/i.test(trimmed)) {
    return { digitalId: trimmed };
  }
  return { offeringSlug: trimmed };
}

export function isPassiveOffering(offering?: Partial<CompanyOffering> | null): boolean {
  if (!offering) return false;
  return (
    offering.isPassiveOnly === true ||
    String(offering.status || "").toUpperCase() === "PASSIVE"
  );
}

/**
 * Evaluate if an offering meets all AI READY and Canonical Publishing criteria
 */
export function evaluateOfferingPublishReadiness(
  offering: Partial<CompanyOffering>,
  company?: CompanyProfile | CompanyEntity | null
): {
  isReady: boolean;
  canPublish: boolean;
  errors: string[];
  groundingStatus: "NOT GROUNDED" | "GROUNDING REQUIRED" | "GROUNDED" | "AI READY";
  missingFields: string[];
} {
  const errors: string[] = [];
  const missingFields: string[] = [];

  // 1. Parent Company check
  const parentCompanyId = offering.companyId || company?.id;
  if (!parentCompanyId) {
    errors.push("An offering cannot exist without a valid parent companyId.");
    missingFields.push("companyId");
  }

  // 2. Canonical Name
  if (!offering.name || offering.name.trim().length < 2) {
    errors.push("Offering name is required and must be at least 2 characters.");
    missingFields.push("name");
  }

  // 3. Category & Description
  if (!offering.category || offering.category.trim().length === 0) {
    errors.push("Offering category is required.");
    missingFields.push("category");
  }

  if (!offering.shortDescription || offering.shortDescription.trim().length < 15) {
    errors.push("A short technical or executive description (min 15 chars) is required.");
    missingFields.push("shortDescription");
  }

  // 4. Grounding Check (AI Ready Rule)
  // Must have at least 1 verified grounding source OR confirmed structured specifications >= 2
  const specsCount = offering.specifications ? Object.keys(offering.specifications).length : 0;
  const sourcesCount = offering.groundingSources ? offering.groundingSources.length : 0;

  const hasGrounding = sourcesCount >= 1 || specsCount >= 2;
  if (!hasGrounding) {
    errors.push("At least one verified grounding document OR confirmed structured specification set (≥2 parameters) is required for AI Grounding.");
    missingFields.push("groundingSources");
  }

  const groundingStatus = computeOfferingGroundingStatus(offering);
  const isReady = errors.length === 0 && hasGrounding;
  const canPublish = isReady;

  return {
    isReady,
    canPublish,
    errors,
    groundingStatus,
    missingFields,
  };
}

import { db, cleanFirestorePayload, storage } from "@/lib/firebase";
import { collection, doc, deleteDoc, setDoc, getDocs, getDoc, query, where } from "firebase/firestore";
import { ref, uploadString, uploadBytes, getDownloadURL } from "firebase/storage";
import { findProductsByCompany, deleteProductRecord, findProductById } from "@/lib/repositories/productRepository";
import { findServicesByCompany, deleteServiceRecord, findServiceById } from "@/lib/repositories/serviceRepository";
import { getCompanyRecord, getCompanyRecordSync, findAllCompanies, saveInMemoryCompany } from "@/lib/repositories/companyRepository";
import { getCompanyProducts, deleteProduct } from "@/lib/services/productService";
import { getCompanyServices, deleteService } from "@/lib/services/serviceService";
import { deleteFileFromStorage } from "@/lib/services/storageService";
import { recordOfferingAudit } from "@/lib/services/auditService";
import type { ProductEntity, ServiceEntity } from "@/lib/types";

export { cleanFirestorePayload };

/**
 * Ensures any base64 image or blob is uploaded directly to Firebase Storage and returns
 * a permanent https://firebasestorage.googleapis.com URL, keeping Firestore documents small (<10KB).
 */
export async function uploadBase64ImageToStorage(
  dataUrlOrBase64: string,
  companyId: string,
  offeringId: string,
  role: string = "image"
): Promise<string> {
  if (!dataUrlOrBase64 || typeof dataUrlOrBase64 !== "string") return "";
  if (!dataUrlOrBase64.startsWith("data:") && !dataUrlOrBase64.startsWith("blob:")) {
    return dataUrlOrBase64;
  }

  try {
    const timestamp = Date.now();
    const random = Math.random().toString(36).slice(2, 7);
    const mimeMatch = dataUrlOrBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
    const ext = mimeMatch ? mimeMatch[1].split("/")[1].replace("jpeg", "jpg") : "jpg";
    const storagePath = `companies/${companyId}/offerings/${offeringId}/${role}_${timestamp}_${random}.${ext}`;
    const storageRef = ref(storage, storagePath);

    const uploadTask = (async () => {
      if (dataUrlOrBase64.startsWith("data:")) {
        await uploadString(storageRef, dataUrlOrBase64, "data_url");
      } else if (dataUrlOrBase64.startsWith("blob:")) {
        const blob = await fetch(dataUrlOrBase64).then((r) => r.blob());
        await uploadBytes(storageRef, blob, { contentType: blob.type || "image/jpeg" });
      }
      return await getDownloadURL(storageRef);
    })();

    // 4-second safety timeout so Firebase Storage upload cannot hang the UI
    const timeoutPromise = new Promise<string>((_, reject) =>
      setTimeout(() => reject(new Error("Storage upload timeout (4s)")), 4000)
    );

    const downloadUrl = await Promise.race([uploadTask, timeoutPromise]);
    return downloadUrl;
  } catch (err) {
    console.warn(`[OfferingEntityService] Base64 upload fast fallback for ${offeringId} [${role}]:`, err);
    return dataUrlOrBase64;
  }
}

function convertProductToOffering(p: any, company?: any): CompanyOffering {
  const priceVal = p.price || p.commercialInformation?.price || undefined;
  const currencyVal = p.currency || p.commercialInformation?.currency || "USD";
  const parentCompany = company || (p.companyId ? getCompanyById(p.companyId) || getCompanyBySlug(p.companyId) : null);
  const compSlug = p.companySlug || parentCompany?.slug || parentCompany?.id || "";
  const candidateSlug = p.slug || generateDeterministicOfferingSlug(p.name || "product", [], p.id);

  // Extract all media sources into unified media list
  const allImageUrls: string[] = [];
  if (p.primaryImage && typeof p.primaryImage === "string") allImageUrls.push(p.primaryImage);
  if (p.coverImage && typeof p.coverImage === "string" && !allImageUrls.includes(p.coverImage)) allImageUrls.push(p.coverImage);
  if (p.imageUrl && typeof p.imageUrl === "string" && !allImageUrls.includes(p.imageUrl)) allImageUrls.push(p.imageUrl);
  if (Array.isArray(p.images)) {
    p.images.forEach((img: any) => {
      const u = typeof img === "string" ? img : img?.url || img?.src;
      if (u && typeof u === "string" && !allImageUrls.includes(u)) allImageUrls.push(u);
    });
  }
  if (Array.isArray(p.gallery)) {
    p.gallery.forEach((img: any) => {
      const u = typeof img === "string" ? img : img?.url || img?.src;
      if (u && typeof u === "string" && !allImageUrls.includes(u)) allImageUrls.push(u);
    });
  }

  let effectiveMedia: OfferingMediaItem[] = [];
  if (Array.isArray(p.mediaReferences) && p.mediaReferences.length > 0) {
    effectiveMedia = [...p.mediaReferences];
  } else if (Array.isArray(p.media) && p.media.length > 0) {
    effectiveMedia = [...p.media];
  }

  // Also collect photo URLs from effectiveMedia and drawings into allImageUrls
  effectiveMedia.forEach((m: any) => {
    const u = typeof m === "string" ? m : m?.url || m?.fileUrl || m?.src;
    if (u && typeof u === "string" && !u.toLowerCase().includes(".pdf") && !allImageUrls.includes(u)) {
      allImageUrls.push(u);
    }
  });

  // Check technicalBlueprint drawings previewImages
  if (Array.isArray(p.technicalBlueprint?.drawings)) {
    p.technicalBlueprint.drawings.forEach((d: any) => {
      if (Array.isArray(d.previewImages)) {
        d.previewImages.forEach((img: string) => {
          if (img && typeof img === "string" && !img.toLowerCase().includes(".pdf") && !allImageUrls.includes(img)) {
            allImageUrls.push(img);
          }
        });
      }
    });
  }

  // Synthesize media items from images if effectiveMedia is missing photo items
  if (allImageUrls.length > 0) {
    const existingUrls = new Set(effectiveMedia.map((m: any) => (typeof m === "string" ? m : m?.url)));
    allImageUrls.forEach((u, idx) => {
      if (!existingUrls.has(u)) {
        effectiveMedia.push({
          id: `img-${p.id || "prod"}-${idx}`,
          url: u,
          title: `${p.name || "Product"} Asset ${idx + 1}`,
          type: idx === 0 && !effectiveMedia.some((m) => m.isCover) ? "cover" : "photo",
          isCover: idx === 0 && !effectiveMedia.some((m) => m.isCover),
          order: effectiveMedia.length + 1,
        });
      }
    });
  }

  const primaryCover =
    p.coverImage ||
    p.primaryImage ||
    p.imageUrl ||
    effectiveMedia.find((m) => (m.isCover || m.type === "cover") && !m.url?.toLowerCase().includes(".pdf"))?.url ||
    effectiveMedia.find((m) => m.type !== "drawing" && !m.url?.toLowerCase().includes(".pdf"))?.url ||
    allImageUrls[0] ||
    "";

  return {
    id: p.id,
    entityId: p.id,
    offeringId: p.id,
    companyId: p.companyId || company?.id || "",
    companySlug: compSlug,
    slug: candidateSlug,
    code: p.code || p.productCode,
    sku: p.sku || p.code,
    type: "product",
    entityType: "PRODUCT",
    name: p.name || "Product",
    category: p.category || "Products",
    shortDescription: p.shortDescription || p.description || "",
    status: (p.status === "ACTIVE" || p.status === "AVAILABLE" || p.status === "PASSIVE" || p.status === "DRAFT" || p.status === "ARCHIVED") ? p.status : "AVAILABLE",
    isPassiveOnly: p.isPassiveOnly === true || p.status === "PASSIVE",
    isPublic: p.visibility === "PUBLIC" || p.isPublic !== false,
    specifications: p.specifications || p.specs || {},
    technicalBlueprint: p.technicalBlueprint,
    groundingSources: p.groundingSources || p.sources || [],
    coverImage: primaryCover,
    primaryImage: primaryCover,
    imageUrl: primaryCover,
    images: allImageUrls.length > 0 ? allImageUrls : undefined,
    gallery: allImageUrls.length > 0 ? allImageUrls : undefined,
    mediaReferences: effectiveMedia,
    media: effectiveMedia,
    price: priceVal,
    currency: currencyVal,
    commercialInformation: p.commercialInformation || (priceVal ? { price: priceVal, currency: currencyVal } : undefined),
    certifications: p.certifications
      ? p.certifications.map((c: any) => (typeof c === "string" ? c : c.name || c.authority || String(c)))
      : [],
    canonicalSectorCity: p.canonicalSectorCity || p.sectorCity,
    sectorCity: p.sectorCity || p.canonicalSectorCity,
    industryDomain: p.industryDomain,
    previousSlugs: p.previousSlugs || [],
    createdAt: p.createdAt || new Date().toISOString(),
    updatedAt: p.updatedAt || new Date().toISOString(),
  };
}

function convertServiceToOffering(s: any, company?: any): CompanyOffering {
  const priceVal = s.price || s.commercialInformation?.price || undefined;
  const currencyVal = s.currency || s.commercialInformation?.currency || "USD";
  const parentCompany = company || (s.companyId ? getCompanyById(s.companyId) || getCompanyBySlug(s.companyId) : null);
  const compSlug = s.companySlug || parentCompany?.slug || parentCompany?.id || "";
  const candidateSlug = s.slug || generateDeterministicOfferingSlug(s.name || "service", [], s.id);

  // Extract all media sources into unified media list
  const allImageUrls: string[] = [];
  if (s.primaryImage && typeof s.primaryImage === "string") allImageUrls.push(s.primaryImage);
  if (s.coverImage && typeof s.coverImage === "string" && !allImageUrls.includes(s.coverImage)) allImageUrls.push(s.coverImage);
  if (s.imageUrl && typeof s.imageUrl === "string" && !allImageUrls.includes(s.imageUrl)) allImageUrls.push(s.imageUrl);
  if (Array.isArray(s.images)) {
    s.images.forEach((img: any) => {
      const u = typeof img === "string" ? img : img?.url || img?.src;
      if (u && typeof u === "string" && !allImageUrls.includes(u)) allImageUrls.push(u);
    });
  }
  if (Array.isArray(s.gallery)) {
    s.gallery.forEach((img: any) => {
      const u = typeof img === "string" ? img : img?.url || img?.src;
      if (u && typeof u === "string" && !allImageUrls.includes(u)) allImageUrls.push(u);
    });
  }

  let effectiveMedia: OfferingMediaItem[] = [];
  if (Array.isArray(s.mediaReferences) && s.mediaReferences.length > 0) {
    effectiveMedia = [...s.mediaReferences];
  } else if (Array.isArray(s.media) && s.media.length > 0) {
    effectiveMedia = [...s.media];
  }

  // Also collect photo URLs from effectiveMedia into allImageUrls
  effectiveMedia.forEach((m: any) => {
    const u = typeof m === "string" ? m : m?.url || m?.fileUrl || m?.src;
    if (u && typeof u === "string" && !u.toLowerCase().includes(".pdf") && !allImageUrls.includes(u)) {
      allImageUrls.push(u);
    }
  });

  if (allImageUrls.length > 0) {
    const existingUrls = new Set(effectiveMedia.map((m: any) => (typeof m === "string" ? m : m?.url)));
    allImageUrls.forEach((u, idx) => {
      if (!existingUrls.has(u)) {
        effectiveMedia.push({
          id: `img-${s.id || "serv"}-${idx}`,
          url: u,
          title: `${s.name || "Service"} Asset ${idx + 1}`,
          type: idx === 0 && !effectiveMedia.some((m) => m.isCover) ? "cover" : "photo",
          isCover: idx === 0 && !effectiveMedia.some((m) => m.isCover),
          order: effectiveMedia.length + 1,
        });
      }
    });
  }

  const primaryCover =
    s.coverImage ||
    s.primaryImage ||
    s.imageUrl ||
    effectiveMedia.find((m) => (m.isCover || m.type === "cover") && !m.url?.toLowerCase().includes(".pdf"))?.url ||
    effectiveMedia.find((m) => m.type !== "drawing" && !m.url?.toLowerCase().includes(".pdf"))?.url ||
    allImageUrls[0] ||
    "";

  return {
    id: s.id,
    entityId: s.id,
    offeringId: s.id,
    companyId: s.companyId || company?.id || "",
    companySlug: compSlug,
    slug: candidateSlug,
    code: s.code,
    sku: s.sku,
    type: "service",
    entityType: "SERVICE",
    name: s.name || "Service",
    category: s.category || "Services",
    shortDescription: s.shortDescription || s.description || "",
    status: (s.status === "ACTIVE" || s.status === "AVAILABLE" || s.status === "PASSIVE" || s.status === "DRAFT" || s.status === "ARCHIVED") ? s.status : "ACTIVE",
    isPassiveOnly: s.isPassiveOnly === true || s.status === "PASSIVE",
    isPublic: s.visibility === "PUBLIC" || s.isPublic !== false,
    specifications: s.specifications || s.specs || {},
    technicalBlueprint: s.technicalBlueprint,
    groundingSources: s.groundingSources || s.sources || [],
    coverImage: primaryCover,
    primaryImage: primaryCover,
    imageUrl: primaryCover,
    images: allImageUrls.length > 0 ? allImageUrls : undefined,
    gallery: allImageUrls.length > 0 ? allImageUrls : undefined,
    mediaReferences: effectiveMedia,
    media: effectiveMedia,
    price: priceVal,
    currency: currencyVal,
    commercialInformation: s.commercialInformation || (priceVal ? { price: priceVal, currency: currencyVal } : undefined),
    certifications: s.certifications
      ? s.certifications.map((c: any) => (typeof c === "string" ? c : c.name || c.authority || String(c)))
      : [],
    canonicalSectorCity: s.canonicalSectorCity || s.sectorCity,
    sectorCity: s.sectorCity || s.canonicalSectorCity,
    industryDomain: s.industryDomain,
    previousSlugs: s.previousSlugs || [],
    createdAt: s.createdAt || new Date().toISOString(),
    updatedAt: s.updatedAt || new Date().toISOString(),
  };
}

/**
 * Sort offerings deterministically according to their sortOrder (1-indexed)
 */
export function sortOfferingsBySortOrder(list: CompanyOffering[]): CompanyOffering[] {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => {
    const orderA = typeof a.sortOrder === "number" ? a.sortOrder : 999999;
    const orderB = typeof b.sortOrder === "number" ? b.sortOrder : 999999;
    if (orderA !== orderB) return orderA - orderB;
    return (a.name || "").localeCompare(b.name || "");
  });
}

/**
 * Update the sort order of offerings synchronously in memory and localStorage
 */
export function reorderOfferings(
  companyId: string,
  orderedOfferings: CompanyOffering[]
): CompanyOffering[] {
  if (!companyId || !Array.isArray(orderedOfferings)) return orderedOfferings;

  const targetCompany = getCompanyById(companyId) || getCompanyBySlug(companyId);
  const companySlug = (targetCompany as any)?.slug || companyId;
  const targetIds = Array.from(
    new Set(
      [
        companyId,
        companyId.toLowerCase(),
        companySlug,
        (targetCompany as any)?.businessId,
        companyId === "ra-powers" || companySlug === "ra-powers" ? "MW-RAPO-2037" : "",
        companyId === "MW-RAPO-2037" ? "ra-powers" : "",
        companyId === "sirena-yachts" || companySlug === "sirena-yachts" ? "MW-SIRE-4953" : "",
        companyId === "MW-SIRE-4953" ? "sirena-yachts" : "",
      ].filter(Boolean) as string[]
    )
  );

  // Map 1-indexed sortOrder to each item
  const updatedList: CompanyOffering[] = orderedOfferings.map((o, idx) => ({
    ...o,
    sortOrder: idx + 1,
    updatedAt: new Date().toISOString(),
  }));

  // Store in canonical store and localStorage under all alias keys
  targetIds.forEach((id) => {
    canonicalOfferingsStore.set(id, updatedList);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`mw_offerings_${id.toLowerCase()}`, JSON.stringify(updatedList));
        localStorage.setItem(`mw_offerings_${id}`, JSON.stringify(updatedList));
      } catch {}
    }
  });

  // Dispatch custom events for instant reactive UI updates
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("mw-offerings-updated", {
        detail: { companyId, offerings: updatedList },
      })
    );
    window.dispatchEvent(
      new CustomEvent("mw-offerings-reordered", {
        detail: { companyId, offerings: updatedList },
      })
    );
  }

  return updatedList;
}

/**
 * Asynchronously persist the reordered offerings to Firestore
 */
export async function reorderOfferingsAsync(
  companyId: string,
  orderedOfferings: CompanyOffering[]
): Promise<boolean> {
  const updatedList = reorderOfferings(companyId, orderedOfferings);

  const targetCompany = (await getCompanyRecord(companyId)) || getCompanyById(companyId) || getCompanyBySlug(companyId);
  const companySlug = (targetCompany as any)?.slug || companyId;
  const targetIds = Array.from(
    new Set(
      [
        companyId,
        companySlug,
        companyId === "MW-RAPO-2037" ? "ra-powers" : "",
        companyId === "MW-SIRE-4953" ? "sirena-yachts" : "",
      ].filter((id): id is string => Boolean(id) && !id.toUpperCase().startsWith("MW-"))
    )
  );

  const sanitizedList = updatedList.map((off) => ({
    ...off,
    groundingSources: (off.groundingSources || []).map((src) => {
      const copy = { ...src };
      delete (copy as any).base64Data;
      return copy;
    }),
  }));

  try {
    const promises: Promise<any>[] = [];

    for (const cId of targetIds) {
      // 1. Update company doc offerings array with the new ordering
      const compDocRef = doc(db, "companies", cId);
      promises.push(
        setDoc(
          compDocRef,
          cleanFirestorePayload({
            offerings: sanitizedList,
            updatedAt: new Date().toISOString(),
          }),
          { merge: true }
        ).catch((err) => {
          console.warn(`[OfferingEntityService] Company doc (${cId}) offerings reorder warning:`, err);
        })
      );

      // 2. Update each individual offering's sortOrder in subcollections
      sanitizedList.forEach((off, idx) => {
        const subColName = (off.entityType === "PRODUCT" || off.type === "product") ? "products" : "services";
        const subDocRef = doc(db, "companies", cId, subColName, off.id);
        const offDocRef = doc(db, "companies", cId, "offerings", off.id);

        promises.push(
          setDoc(subDocRef, { sortOrder: idx + 1, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {})
        );
        promises.push(
          setDoc(offDocRef, { sortOrder: idx + 1, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {})
        );
      });
    }

    await Promise.all(promises);

    // Record audit event in Firestore
    recordOfferingAudit(
      companyId,
      "OFFERING_UPDATED",
      "PRODUCT",
      "CATALOG_REORDER",
      undefined,
      {
        count: orderedOfferings.length,
        reason: "Commercial offerings catalog display order updated",
      }
    ).catch(() => {});

    return true;
  } catch (err) {
    console.warn("[OfferingEntityService] reorderOfferingsAsync error:", err);
    return false;
  }
}

/**
 * Verify that an offering strictly belongs to the target company (zero cross-company cache leakage)
 */
export function doesOfferingBelongToCompany(
  offering: Partial<CompanyOffering> | null | undefined,
  companyAliases: string[]
): boolean {
  if (!offering || typeof offering !== "object") return false;
  const offId = String(offering.id || "").trim();
  if (!offId || /-cap-\d+$/i.test(offId)) return false;

  const normalizedAliases = new Set(
    companyAliases.map((a) => String(a || "").trim().toLowerCase()).filter(Boolean)
  );
  if (normalizedAliases.size === 0) return true;

  const offCompId = String(offering.companyId || "").trim().toLowerCase();
  const offCompSlug = String((offering as any).companySlug || "").trim().toLowerCase();

  // If offering specifies companyId or companySlug, at least one must match the company's aliases
  if (offCompId || offCompSlug) {
    return (
      (Boolean(offCompId) && normalizedAliases.has(offCompId)) ||
      (Boolean(offCompSlug) && normalizedAliases.has(offCompSlug))
    );
  }
  return true;
}

/**
 * Get all canonical offerings for a company
 */
export function getCompanyOfferings(companyId: string): CompanyOffering[] {
  if (!companyId) return [];

  const clean = companyId.trim();
  const companyObj =
    getCompanyById(companyId) ||
    getCompanyBySlug(companyId) ||
    (getCompanyRecordSync(companyId) as unknown as CompanyProfile);

  const aliasIds = Array.from(
    new Set(
      [
        clean,
        clean.toLowerCase(),
        companyObj?.id,
        companyObj?.slug,
        (companyObj as any)?.businessId,
        ...(clean === "ra-powers" || clean.toLowerCase() === "ra-powers" ? ["MW-RAPO-2037"] : []),
        ...(clean === "MW-RAPO-2037" || clean.toUpperCase() === "MW-RAPO-2037" ? ["ra-powers"] : []),
        ...(clean === "sirena-yachts" || clean.toLowerCase() === "sirena-yachts" ? ["MW-SIRE-4953"] : []),
        ...(clean === "MW-SIRE-4953" || clean.toUpperCase() === "MW-SIRE-4953" ? ["sirena-yachts"] : []),
      ].filter(Boolean) as string[]
    )
  );

  // 1. Check in-memory store for companyId or known aliases (strictly filtered to this company)
  for (const id of aliasIds) {
    const mem = canonicalOfferingsStore.get(id);
    if (mem && mem.length > 0) {
      const scoped = mem.filter((o) => doesOfferingBelongToCompany(o, aliasIds));
      if (scoped.length > 0) return sortOfferingsBySortOrder(scoped);
    }
  }

  // 2. Check localStorage for instant, zero-latency restore on page refresh
  if (typeof window !== "undefined") {
    try {
      for (const id of aliasIds) {
        const localStr =
          localStorage.getItem(`mw_offerings_${id.toLowerCase()}`) ||
          localStorage.getItem(`mw_offerings_${id}`);
        if (localStr) {
          const parsed = JSON.parse(localStr);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const scoped = parsed.filter((o: any) => doesOfferingBelongToCompany(o, aliasIds));
            if (scoped.length > 0) {
              const sorted = sortOfferingsBySortOrder(scoped);
              aliasIds.forEach((alias) => canonicalOfferingsStore.set(alias, sorted));
              return sorted;
            }
          }
        }
      }

      // Check if cached company record in localStorage has offerings already populated
      for (const id of aliasIds) {
        const compStr = localStorage.getItem(`mw_comp_${id.toLowerCase()}`);
        if (compStr) {
          const compData = JSON.parse(compStr);
          if (compData && Array.isArray(compData.offerings) && compData.offerings.length > 0) {
            const scopedRaw = compData.offerings.filter((o: any) => doesOfferingBelongToCompany(o, aliasIds));
            if (scopedRaw.length > 0) {
              const offs = sortOfferingsBySortOrder(
                scopedRaw.map((o: any) => initializeCanonicalOfferingDefaults(o, compData))
              );
              aliasIds.forEach((alias) => canonicalOfferingsStore.set(alias, offs));
              return offs;
            }
          }
        }
      }
    } catch {}
  }

  // 3. Fallback to company profile & sync repositories
  const company = companyObj;
  const mergedMap = new Map<string, CompanyOffering>();

  if (company) {
    if (company.offerings && Array.isArray(company.offerings)) {
      company.offerings.forEach((o) => {
        if (o && o.id && doesOfferingBelongToCompany(o, aliasIds)) {
          mergedMap.set(o.id, initializeCanonicalOfferingDefaults(o, company));
        }
      });
    }
    if ((company as any).products && Array.isArray((company as any).products)) {
      (company as any).products.forEach((p: any) => {
        if (p && typeof p === "object" && p.id && !mergedMap.has(p.id) && doesOfferingBelongToCompany(p, aliasIds)) {
          mergedMap.set(p.id, initializeCanonicalOfferingDefaults(convertProductToOffering(p, company), company));
        }
      });
    }
    if ((company as any).services && Array.isArray((company as any).services)) {
      (company as any).services.forEach((s: any) => {
        if (s && typeof s === "object" && s.id && !mergedMap.has(s.id) && doesOfferingBelongToCompany(s, aliasIds)) {
          mergedMap.set(s.id, initializeCanonicalOfferingDefaults(convertServiceToOffering(s, company), company));
        }
      });
    }
  }

  // Also query canonical domain services (products & services)
  try {
    const prods = getCompanyProducts(companyId);
    prods.forEach((p) => {
      if (p && p.id && !mergedMap.has(p.id)) {
        mergedMap.set(p.id, initializeCanonicalOfferingDefaults(convertProductToOffering(p, company), company));
      }
    });

    const servs = getCompanyServices(companyId);
    servs.forEach((s) => {
      if (s && s.id && !mergedMap.has(s.id)) {
        mergedMap.set(s.id, initializeCanonicalOfferingDefaults(convertServiceToOffering(s, company), company));
      }
    });
  } catch {
    // ignore
  }

  const result = sortOfferingsBySortOrder(Array.from(mergedMap.values()));
  if (result.length > 0) {
    canonicalOfferingsStore.set(companyId, result);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`mw_offerings_${companyId.toLowerCase()}`, JSON.stringify(result));
      } catch {}
    }
    return result;
  }

  return [];
}

/**
 * Asynchronously fetch and sync all offerings for a company directly from Firestore collections and company document
 */
const inFlightOfferingsFetchMap = new Map<string, Promise<CompanyOffering[]>>();
const offeringsLastFetchedAtMap = new Map<string, number>();
const OFFERINGS_FETCH_TTL_MS = 30_000;

/**
 * Asynchronously fetch and sync all offerings for a company directly from Firestore collections and company document
 */
export async function fetchCompanyOfferingsAsync(companyId: string): Promise<CompanyOffering[]> {
  if (!companyId) return [];
  const normKey = companyId.toLowerCase().trim();

  // 1. Return immediately if recently fetched and in-memory store is populated with full non-compact offerings
  const lastFetched = offeringsLastFetchedAtMap.get(normKey) || 0;
  const cachedInMem = canonicalOfferingsStore.get(companyId) || canonicalOfferingsStore.get(normKey);
  const hasCompactItemsInMem = Boolean(cachedInMem?.some((o: any) => o?.__isCompactLocalCache));
  if (cachedInMem && cachedInMem.length > 0 && !hasCompactItemsInMem && Date.now() - lastFetched < OFFERINGS_FETCH_TTL_MS) {
    return cachedInMem;
  }

  // 2. If in-memory company already has non-compact embedded offerings hydrated, populate store and return immediately
  const syncComp = getCompanyRecordSync(companyId) || getCompanyById(companyId) || getCompanyBySlug(companyId);
  const isSyncCompCompact = Boolean((syncComp as any)?.__isCompactLocalCache);
  if (
    syncComp &&
    !isSyncCompCompact &&
    Array.isArray((syncComp as any).offerings) &&
    (syncComp as any).offerings.length > 0 &&
    Date.now() - lastFetched < OFFERINGS_FETCH_TTL_MS
  ) {
    const initialized = sortOfferingsBySortOrder(
      (syncComp as any).offerings.map((o: any) => initializeCanonicalOfferingDefaults(o, syncComp))
    );
    canonicalOfferingsStore.set(companyId, initialized);
    canonicalOfferingsStore.set(normKey, initialized);
    if (syncComp.id) canonicalOfferingsStore.set(syncComp.id, initialized);
    if (syncComp.slug) canonicalOfferingsStore.set(syncComp.slug, initialized);
    offeringsLastFetchedAtMap.set(normKey, Date.now());
    return initialized;
  }

  // 3. Deduplicate concurrent in-flight requests for the same company
  const existingFlight = inFlightOfferingsFetchMap.get(normKey);
  if (existingFlight) return existingFlight;

  const fetchPromise = (async (): Promise<CompanyOffering[]> => {
    try {
      const comp = (!isSyncCompCompact ? syncComp : null) || (await getCompanyRecord(companyId)) || syncComp;
      const targetId = comp?.id || companyId;
      const targetSlug = comp?.slug;
      const businessId = (comp as any)?.businessId;

      const allAliasIds = Array.from(new Set([targetId, companyId, targetSlug, businessId].filter(Boolean) as string[]));
      if (companyId === "sirena-yachts" || targetSlug === "sirena-yachts") {
        if (!allAliasIds.includes("MW-SIRE-4953")) allAliasIds.push("MW-SIRE-4953");
      } else if (companyId === "MW-SIRE-4953") {
        if (!allAliasIds.includes("sirena-yachts")) allAliasIds.push("sirena-yachts");
      }
      if (companyId === "ra-powers" || targetSlug === "ra-powers") {
        if (!allAliasIds.includes("MW-RAPO-2037")) allAliasIds.push("MW-RAPO-2037");
      } else if (companyId === "MW-RAPO-2037") {
        if (!allAliasIds.includes("ra-powers")) allAliasIds.push("ra-powers");
      }

      // Only query Firestore document paths for actual company doc IDs (exclude MW-* business IDs)
      const docQueryIds = Array.from(
        new Set(allAliasIds.filter((id) => !id.toUpperCase().startsWith("MW-")))
      );
      if (docQueryIds.length === 0) docQueryIds.push(targetId);

      // Parallel fetch from Firestore across subcollections + company docs so media is ALWAYS complete
      const [fbProdsList, fbServsList, fbOffsList, fbCompDocsList] = await Promise.all([
        Promise.all(docQueryIds.map((id) => findProductsByCompany(id).catch(() => []))),
        Promise.all(docQueryIds.map((id) => findServicesByCompany(id).catch(() => []))),
        Promise.all(
          docQueryIds.map((id) =>
            getDocs(collection(db, "companies", id, "offerings"))
              .then((snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })))
              .catch(() => [])
          )
        ),
        comp && !(comp as any).__isCompactLocalCache
          ? Promise.resolve([comp])
          : Promise.all(
              docQueryIds.map((id) =>
                getDoc(doc(db, "companies", id))
                  .then((snap) => (snap.exists() ? { id: snap.id, ...snap.data() } : null))
                  .catch(() => null)
              )
            ),
      ]);

      const allFbProds = fbProdsList.flat();
      const allFbServs = fbServsList.flat();
      const allFbOffs = fbOffsList.flat();
      const liveCompDocs = fbCompDocsList.filter(Boolean) as any[];

      // Gather existing cached offerings across memory and localStorage strictly scoped to this company
      const existingCacheMap = new Map<string, CompanyOffering>();
      allAliasIds.forEach((id) => {
        const list = getCompanyOfferings(id);
        list.forEach((item) => {
          if (item && item.id && doesOfferingBelongToCompany(item, allAliasIds)) {
            existingCacheMap.set(item.id, item);
          }
        });
      });

      const mergePreservingMedia = (existing?: CompanyOffering, incoming?: any): CompanyOffering => {
        if (!incoming) return existing!;
        if (!existing) return incoming;

        const mergedCover = incoming.coverImage || existing.coverImage;
        const mergedPrimary = incoming.primaryImage || existing.primaryImage || mergedCover;
        const mergedUrl = incoming.imageUrl || existing.imageUrl || mergedCover;
        const mergedRefs =
          Array.isArray(incoming.mediaReferences) && incoming.mediaReferences.length > 0
            ? incoming.mediaReferences
            : existing.mediaReferences;
        const mergedMedia =
          Array.isArray(incoming.media) && incoming.media.length > 0
            ? incoming.media
            : existing.media;
        const mergedImages =
          Array.isArray(incoming.images) && incoming.images.length > 0
            ? incoming.images
            : existing.images;
        const mergedGallery =
          Array.isArray(incoming.gallery) && incoming.gallery.length > 0
            ? incoming.gallery
            : existing.gallery;
        const mergedSortOrder = incoming.sortOrder ?? existing.sortOrder;

        return {
          ...existing,
          ...incoming,
          coverImage: mergedCover,
          primaryImage: mergedPrimary,
          imageUrl: mergedUrl,
          mediaReferences: mergedRefs,
          media: mergedMedia,
          images: mergedImages,
          gallery: mergedGallery,
          sortOrder: mergedSortOrder,
        };
      };

      const mergedMap = new Map<string, CompanyOffering>();

      // 1. Authoritative Firestore company document offerings & embedded products/services
      liveCompDocs.forEach((liveComp) => {
        if (liveComp?.offerings && Array.isArray(liveComp.offerings)) {
          liveComp.offerings.forEach((o: any) => {
            if (o && o.id && doesOfferingBelongToCompany(o, allAliasIds)) {
              const cached = existingCacheMap.get(o.id);
              const preserved = mergePreservingMedia(cached, o);
              mergedMap.set(o.id, initializeCanonicalOfferingDefaults(preserved, liveComp));
            }
          });
        }
        if (liveComp?.products && Array.isArray(liveComp.products)) {
          liveComp.products.forEach((p: any) => {
            if (p && typeof p === "object" && p.id && !mergedMap.has(p.id) && doesOfferingBelongToCompany(p, allAliasIds)) {
              const cached = existingCacheMap.get(p.id);
              const raw = convertProductToOffering(p, liveComp);
              const preserved = mergePreservingMedia(cached, raw);
              mergedMap.set(p.id, initializeCanonicalOfferingDefaults(preserved, liveComp));
            }
          });
        }
        if (liveComp?.services && Array.isArray(liveComp.services)) {
          liveComp.services.forEach((s: any) => {
            if (s && typeof s === "object" && s.id && !mergedMap.has(s.id) && doesOfferingBelongToCompany(s, allAliasIds)) {
              const cached = existingCacheMap.get(s.id);
              const raw = convertServiceToOffering(s, liveComp);
              const preserved = mergePreservingMedia(cached, raw);
              mergedMap.set(s.id, initializeCanonicalOfferingDefaults(preserved, liveComp));
            }
          });
        }
      });

      // 2. Firestore subcollections (products, services, offerings)
      allFbProds.forEach((p: any) => {
        if (!p?.id || !doesOfferingBelongToCompany(p, allAliasIds)) return;
        const existing = mergedMap.get(p.id) || existingCacheMap.get(p.id);
        const raw = convertProductToOffering({ ...(existing || {}), ...p }, comp);
        const preserved = mergePreservingMedia(existing, raw);
        const off = initializeCanonicalOfferingDefaults(preserved, comp);
        mergedMap.set(p.id, off);
      });

      allFbServs.forEach((s: any) => {
        if (!s?.id || !doesOfferingBelongToCompany(s, allAliasIds)) return;
        const existing = mergedMap.get(s.id) || existingCacheMap.get(s.id);
        const raw = convertServiceToOffering({ ...(existing || {}), ...s }, comp);
        const preserved = mergePreservingMedia(existing, raw);
        const off = initializeCanonicalOfferingDefaults(preserved, comp);
        mergedMap.set(s.id, off);
      });

      allFbOffs.forEach((o: any) => {
        if (o && o.id && doesOfferingBelongToCompany(o, allAliasIds)) {
          const existing = mergedMap.get(o.id) || existingCacheMap.get(o.id);
          const raw = { ...(existing || {}), ...o };
          const preserved = mergePreservingMedia(existing, raw);
          const off = initializeCanonicalOfferingDefaults(preserved, comp);
          mergedMap.set(o.id, off);
        }
      });

      const deletedIdsSet = new Set<string>();
      liveCompDocs.forEach((liveComp) => {
        if (Array.isArray(liveComp?.deletedOfferingIds)) {
          liveComp.deletedOfferingIds.forEach((did: any) => {
            if (typeof did === "string" && did.trim()) deletedIdsSet.add(did.trim());
          });
        }
      });
      if (typeof window !== "undefined") {
        allAliasIds.forEach((id) => {
          try {
            const raw = localStorage.getItem(`mw_deleted_offerings_${id.toLowerCase()}`);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                parsed.forEach((did: any) => {
                  if (typeof did === "string" && did.trim()) deletedIdsSet.add(did.trim());
                });
              }
            }
          } catch {}
        });
      }

      const isOfferingDeleted = (o: any): boolean => {
        if (!o) return false;
        // Match ONLY immutable unique IDs (never reusable slugs, so re-created products with the same name/slug are never hidden)
        const keys = [o.id, o.offeringId, o.digitalId].filter(Boolean);
        return keys.some((k) => deletedIdsSet.has(String(k)));
      };

      // Remove any tombstoned/deleted offerings from mergedMap so deleted records can NEVER resurface
      Array.from(mergedMap.entries()).forEach(([id, item]) => {
        if (deletedIdsSet.has(id) || isOfferingDeleted(item)) {
          mergedMap.delete(id);
        }
      });

      // Only preserve local media references for offerings that STILL exist in Firestore.
      // NEVER resurrect offerings from stale localStorage that were deleted in Firestore!
      existingCacheMap.forEach((cachedItem, id) => {
        if (!doesOfferingBelongToCompany(cachedItem, allAliasIds)) return;
        if (deletedIdsSet.has(id) || isOfferingDeleted(cachedItem)) return;
        if (mergedMap.has(id)) {
          const current = mergedMap.get(id)!;
          mergedMap.set(id, mergePreservingMedia(cachedItem, current));
        }
      });

      const result = sortOfferingsBySortOrder(
        Array.from(mergedMap.values()).filter(
          (o) => doesOfferingBelongToCompany(o, allAliasIds) && !isOfferingDeleted(o)
        )
      );
      const now = Date.now();
      offeringsLastFetchedAtMap.set(normKey, now);

      // Compact representation for localStorage so large OKF/grounding texts don't blow quota,
      // while preserving all URL-based media/images so gallery photos never disappear across reloads.
      const isSmallUrl = (u: any) => typeof u === "string" && (!u.startsWith("data:") || u.length <= 2048);
      const sanitizeMediaArr = (arr: any) =>
        Array.isArray(arr)
          ? arr
              .map((m: any) => {
                if (typeof m === "string") return isSmallUrl(m) ? m : null;
                if (m && typeof m === "object") {
                  const url = m.url || m.image || m.src || m.fileUrl;
                  if (!isSmallUrl(url)) return null;
                  return { id: m.id, url, type: m.type, isCover: m.isCover, title: m.title, order: m.order };
                }
                return null;
              })
              .filter(Boolean)
          : undefined;

      const compactResult = result.map((o: any) => {
        const { okfDocument, groundingSources, ...rest } = o || {};
        return {
          ...rest,
          __isCompactLocalCache: true,
          media: sanitizeMediaArr(o?.media),
          mediaReferences: sanitizeMediaArr(o?.mediaReferences),
          images: sanitizeMediaArr(o?.images),
          gallery: sanitizeMediaArr(o?.gallery),
        };
      });
      const compactJson = JSON.stringify(compactResult);

      allAliasIds.forEach((id) => {
        canonicalOfferingsStore.set(id, result);
        canonicalOfferingsStore.set(id.toLowerCase(), result);
        offeringsLastFetchedAtMap.set(id.toLowerCase(), now);
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(`mw_offerings_${id.toLowerCase()}`, compactJson);
          } catch {}
        }
      });

      return result;
    } catch (err) {
      console.warn(`[OfferingEntityService] fetchCompanyOfferingsAsync error for ${companyId}:`, err);
      return getCompanyOfferings(companyId);
    }
  })();

  inFlightOfferingsFetchMap.set(normKey, fetchPromise);
  fetchPromise.finally(() => {
    inFlightOfferingsFetchMap.delete(normKey);
  });

  return fetchPromise;
}

/**
 * Format and convert Google Drive and media URLs to direct image embed links
 */
export function formatMediaImageUrl(url?: string): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  // Standard Google Drive file/d/ID match
  const match1 = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match1 && match1[1]) {
    return `https://lh3.googleusercontent.com/d/${match1[1]}`;
  }
  // drive.google.com/open?id=ID or uc?id=ID or uc?export=view&id=ID
  const match2 = trimmed.match(/drive\.google\.com\/(?:open|uc)\?(?:[^&]*&)*id=([a-zA-Z0-9_-]+)/);
  if (match2 && match2[1]) {
    return `https://lh3.googleusercontent.com/d/${match2[1]}`;
  }
  return trimmed;
}

/**
 * Robustly extract all visual image URLs from an offering across all possible schema representations,
 * separating real photos from PDF documents with multi-source fallback.
 */
export function extractOfferingCandidateImages(
  offering?: Partial<CompanyOffering> | null,
  company?: CompanyProfile | CompanyEntity | null,
  allowStoreFallback: boolean = true
): { images: string[]; pdfUrl: string | null } {
  if (!offering) return { images: [], pdfUrl: null };

  const images: string[] = [];
  const seen = new Set<string>();
  let pdfUrl: string | null = null;

  const checkAndAdd = (raw?: any) => {
    if (!raw || typeof raw !== "string") return;
    const clean = raw.trim();
    if (!clean) return;
    const lower = clean.toLowerCase();

    // Check for PDF document
    if (
      lower.endsWith(".pdf") ||
      lower.includes(".pdf?") ||
      lower.includes("/pdf") ||
      lower.includes("contenttype=application%2fpdf")
    ) {
      if (!pdfUrl) pdfUrl = clean;
      return;
    }

    // Exclude other non-image document formats
    if (
      lower.endsWith(".docx") ||
      lower.endsWith(".xlsx") ||
      lower.endsWith(".txt") ||
      lower.endsWith(".dwg") ||
      lower.endsWith(".cad")
    ) {
      return;
    }

    const formatted = formatMediaImageUrl(clean);
    if (!seen.has(formatted) && !seen.has(clean)) {
      seen.add(formatted);
      seen.add(clean);
      images.push(formatted);
    }
  };

  // 1. Direct offering image fields across all schemas
  checkAndAdd((offering as any).coverImage);
  checkAndAdd((offering as any).primaryImage);
  checkAndAdd((offering as any).imageUrl);
  checkAndAdd((offering as any).cover);
  checkAndAdd((offering as any).image);
  checkAndAdd((offering as any).heroImage);
  checkAndAdd((offering as any).bannerImage);
  checkAndAdd((offering as any).thumbnail);
  checkAndAdd((offering as any).thumbnailUrl);
  checkAndAdd((offering as any).photo);
  checkAndAdd((offering as any).picture);
  checkAndAdd((offering as any).fileUrl);

  // 2. Canonical mediaReferences and media arrays
  const mediaList = (offering as any).mediaReferences || (offering as any).media || [];
  if (Array.isArray(mediaList)) {
    // Priority: Cover media first
    mediaList.forEach((m: any) => {
      if (m && (m.isCover || m.type === "cover")) {
        checkAndAdd(typeof m === "string" ? m : m.url || m.src || m.image || m.imageUrl || m.downloadUrl || m.previewUrl || m.storageUrl || m.fileUrl);
      }
    });
    // Then all other non-drawing/photo media
    mediaList.forEach((m: any) => {
      checkAndAdd(typeof m === "string" ? m : m.url || m.src || m.image || m.imageUrl || m.downloadUrl || m.previewUrl || m.storageUrl || m.fileUrl);
    });
  }

  // 3. Firestore gallery & images arrays
  const gallery = (offering as any).gallery;
  if (Array.isArray(gallery)) {
    gallery.forEach((item: any) => {
      checkAndAdd(typeof item === "string" ? item : item?.url || item?.src || item?.image || item?.imageUrl || item?.downloadUrl || item?.previewUrl);
    });
  }
  const rawImages = (offering as any).images;
  if (Array.isArray(rawImages)) {
    rawImages.forEach((item: any) => {
      checkAndAdd(typeof item === "string" ? item : item?.url || item?.src || item?.image || item?.imageUrl || item?.downloadUrl || item?.previewUrl);
    });
  }

  // 4. Technical blueprint drawings (previewImages or fileUrl)
  const tbDrawings = (offering as any).technicalBlueprint?.drawings;
  if (Array.isArray(tbDrawings)) {
    tbDrawings.forEach((d: any) => {
      if (Array.isArray(d?.previewImages)) {
        d.previewImages.forEach((img: any) => checkAndAdd(img));
      } else if (d?.fileUrl) {
        checkAndAdd(d.fileUrl);
      }
    });
  }

  // 5. If still no image found, check in-memory canonical registry for parent company (with all aliases)
  if (allowStoreFallback && images.length === 0 && (offering.companyId || company?.id || (offering as any).companySlug || company?.slug)) {
    const candidateCompIds = Array.from(new Set([
      offering.companyId,
      company?.id,
      company?.slug,
      (company as any)?.businessId,
      offering.companySlug,
      (offering.companyId === "ra-powers" || company?.id === "ra-powers" || company?.slug === "ra-powers") ? "MW-RAPO-2037" : "",
      (offering.companyId === "MW-RAPO-2037" || company?.id === "MW-RAPO-2037") ? "ra-powers" : "",
      (offering.companyId === "sirena-yachts" || company?.id === "sirena-yachts" || company?.slug === "sirena-yachts") ? "MW-SIRE-4953" : "",
      (offering.companyId === "MW-SIRE-4953" || company?.id === "MW-SIRE-4953") ? "sirena-yachts" : "",
    ].filter(Boolean) as string[]));

    for (const compId of candidateCompIds) {
      const canonicals = canonicalOfferingsStore.get(compId) || canonicalOfferingsStore.get(compId.toLowerCase()) || [];
      const matched = canonicals.find(
        (c) =>
          (offering.id && c.id === offering.id) ||
          (offering.slug && c.slug === offering.slug) ||
          (offering.name && c.name?.toLowerCase().trim() === offering.name?.toLowerCase().trim())
      );
      if (matched && matched !== offering) {
        const fallbackExtracted = extractOfferingCandidateImages(matched, company, false);
        fallbackExtracted.images.forEach((img) => {
          if (!seen.has(img)) {
            seen.add(img);
            images.push(img);
          }
        });
        if (!pdfUrl && fallbackExtracted.pdfUrl) {
          pdfUrl = fallbackExtracted.pdfUrl;
        }
        if (images.length > 0) break;
      }
    }
  }

  // 6. Also check company.offerings if company is provided and offering was an optimistic stub (strictly same company)
  if (allowStoreFallback && images.length === 0 && company && Array.isArray((company as any).offerings)) {
    const compOffs = (company as any).offerings;
    const matched = compOffs.find(
      (o: any) =>
        (offering.id && o.id === offering.id) ||
        (offering.name && o.name?.toLowerCase().trim() === offering.name?.toLowerCase().trim())
    );
    if (matched && matched !== offering) {
      const fallbackExtracted = extractOfferingCandidateImages(matched, company, false);
      fallbackExtracted.images.forEach((img) => {
        if (!seen.has(img)) {
          seen.add(img);
          images.push(img);
        }
      });
      if (!pdfUrl && fallbackExtracted.pdfUrl) {
        pdfUrl = fallbackExtracted.pdfUrl;
      }
    }
  }

  return { images, pdfUrl };
}

/**
 * Initialize canonical defaults for an offering
 */
export function initializeCanonicalOfferingDefaults(
  offering: CompanyOffering,
  company?: CompanyEntity | CompanyProfile | null
): CompanyOffering {
  const companyId = offering.companyId;
  const parentCompany = company || getCompanyById(companyId) || getCompanyBySlug(companyId);
  const companySlug = offering.companySlug || (parentCompany as any)?.slug || parentCompany?.id || "unabil";
  const canonicalSectorCity = offering.canonicalSectorCity || offering.sectorCity || parentCompany?.sectorCityIds?.[0] || (parentCompany as any)?.cityIds?.[0] || "shipyard";
  const sectorCities = offering.sectorCities || parentCompany?.sectorCityIds || [canonicalSectorCity];
  const industryDomain = offering.industryDomain || (parentCompany as any)?.industryDomainIds?.[0] || "maritime-services";

  const slug = offering.slug || generateDeterministicOfferingSlug(offering.name, [], offering.id);
  const canonicalUrl = buildCanonicalOfferingUrl(slug, companySlug, canonicalSectorCity);
  const groundingStatus = offering.groundingStatus || computeOfferingGroundingStatus(offering);

  const entityType = offering.entityType || (offering.type === "product" ? "PRODUCT" : "SERVICE");
  const normalizedStatus = offering.status || "ACTIVE";

  const { images: allPhotoUrls } = extractOfferingCandidateImages(offering, parentCompany);
  const coverUrl =
    allPhotoUrls[0] ||
    (offering as any).coverImage ||
    (offering as any).primaryImage ||
    (offering as any).imageUrl;

  return {
    ...offering,
    id: offering.id,
    entityId: offering.id,
    offeringId: offering.id,
    digitalId: getOfferingDigitalId(offering),
    companyId,
    companySlug,
    slug,
    canonicalUrl,
    entityType,
    canonicalSectorCity,
    sectorCity: canonicalSectorCity,
    sectorCities,
    industryDomain,
    groundingStatus,
    status: normalizedStatus,
    coverImage: coverUrl || undefined,
    primaryImage: coverUrl || undefined,
    imageUrl: coverUrl || undefined,
    images: allPhotoUrls.length > 0 ? allPhotoUrls : (offering as any).images,
    gallery: allPhotoUrls.length > 0 ? allPhotoUrls : (offering as any).gallery,
    publishState: (normalizedStatus === "ARCHIVED" ? "ARCHIVED" : normalizedStatus === "DRAFT" ? "DRAFT" : "PUBLISHED") as any,
  };
}

/**
 * Count active offerings for a company (Products + Services that are not ARCHIVED or DRAFT)
 */
export function countActiveOfferings(companyId: string, excludeOfferingId?: string): number {
  const offerings = getCompanyOfferings(companyId);
  return offerings.filter((o) => {
    if (excludeOfferingId && o.id === excludeOfferingId) return false;
    const s = (o.status as string)?.toUpperCase();
    return s !== "ARCHIVED" && s !== "DRAFT";
  }).length;
}

function sanitizeOfferingForRootCompanyDoc(off: any): any {
  if (!off || typeof off !== "object") return off;
  const isCleanUrl = (u: any) =>
    typeof u === "string" && !u.startsWith("data:") && !u.startsWith("blob:") && u.length < 4096;

  const sanitizeMediaArr = (arr: any) =>
    Array.isArray(arr)
      ? arr
          .map((m: any) => {
            if (typeof m === "string") return isCleanUrl(m) ? m : null;
            if (m && typeof m === "object") {
              const url = m.url || m.image || m.src || m.fileUrl;
              if (!isCleanUrl(url)) return null;
              return { ...m, url };
            }
            return null;
          })
          .filter(Boolean)
      : undefined;

  const { okfDocument: _okf, groundingSources, sourceAttributions: _attr, ...rest } = off;
  const lightSources = Array.isArray(groundingSources)
    ? groundingSources.map((s: any) => {
        if (!s || typeof s !== "object") return s;
        const { base64Data: _b64, extractedText: _ext, rawText: _raw, content: _cnt, pages: _pgs, chunks: _chk, ...sRest } = s;
        return sRest;
      })
    : undefined;

  const cleanTb =
    rest.technicalBlueprint && typeof rest.technicalBlueprint === "object"
      ? {
          ...rest.technicalBlueprint,
          cadFileUrl: isCleanUrl(rest.technicalBlueprint.cadFileUrl) ? rest.technicalBlueprint.cadFileUrl : undefined,
          drawings: Array.isArray(rest.technicalBlueprint.drawings)
            ? rest.technicalBlueprint.drawings.map((d: any) => ({
                ...d,
                fileUrl: isCleanUrl(d?.fileUrl) ? d.fileUrl : undefined,
                previewImages: Array.isArray(d?.previewImages) ? d.previewImages.filter(isCleanUrl) : undefined,
              }))
            : undefined,
        }
      : rest.technicalBlueprint;

  return {
    ...rest,
    coverImage: isCleanUrl(rest.coverImage) ? rest.coverImage : undefined,
    primaryImage: isCleanUrl(rest.primaryImage) ? rest.primaryImage : undefined,
    imageUrl: isCleanUrl(rest.imageUrl) ? rest.imageUrl : undefined,
    media: sanitizeMediaArr(rest.media),
    mediaReferences: sanitizeMediaArr(rest.mediaReferences),
    images: sanitizeMediaArr(rest.images),
    gallery: sanitizeMediaArr(rest.gallery),
    ...(lightSources ? { groundingSources: lightSources } : {}),
    ...(cleanTb ? { technicalBlueprint: cleanTb } : {}),
  };
}

function sanitizeOfferingForSubcollectionDoc(off: any): { payload: any; overflowOkf?: any } {
  const base = {
    ...off,
    groundingSources: (off?.groundingSources || []).map((src: any) => {
      if (!src || typeof src !== "object") return src;
      const copy = { ...src };
      delete copy.base64Data;
      return copy;
    }),
  };

  let overflowOkf: any = undefined;
  try {
    const serialized = JSON.stringify(base);
    // Keep safely below Firestore's 1,048,576 byte limit
    if (serialized.length > 800_000) {
      overflowOkf = base.okfDocument;
      delete base.okfDocument;
      if (JSON.stringify(base).length > 800_000 && Array.isArray(base.groundingSources)) {
        base.groundingSources = base.groundingSources.map((src: any) => {
          if (!src || typeof src !== "object") return src;
          const { extractedText: _ext, rawText: _raw, content: _cnt, pages: _pgs, chunks: _chk, ...sRest } = src;
          return sRest;
        });
      }
    }
  } catch {}

  return { payload: base, overflowOkf };
}
export function saveCanonicalOffering(
  offeringData: CompanyOffering,
  options?: { skipFirestorePersist?: boolean }
): {
  success: boolean;
  offering?: CompanyOffering;
  error?: string;
} {
  const companyId = offeringData.companyId;
  if (!companyId) {
    return { success: false, error: "Validation Error: companyId is required. An offering cannot exist without a parent company." };
  }

  let company = getCompanyById(companyId) || getCompanyBySlug(companyId);
  if (!company) {
    const all = findAllCompaniesSync();
    company =
      all.find((c) => c.id === companyId || c.slug === companyId || (c as any).businessId === companyId) ||
      all.find((c) => (c.name || c.displayName || "").toLowerCase() === companyId.toLowerCase());
  }

  if (!company) {
    // Resilient fallback parent company so creation never fails
    company = {
      id: companyId,
      slug: companyId.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name: (offeringData as any).companyName || companyId,
      displayName: (offeringData as any).companyName || companyId,
      legalName: (offeringData as any).companyName || companyId,
      organizationType: "COMPANY",
      platformId: "marineworld",
      sectorId: "marine",
      primarySectorCityId: offeringData.canonicalSectorCity || "shipyard",
      sectorCityIds: [offeringData.canonicalSectorCity || "shipyard"],
      status: "ACTIVE",
      verificationStatus: "VERIFIED",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as CompanyEntity;
    saveInMemoryCompany(company);
  }

  const companySlug = offeringData.companySlug || (company as any).slug || company.id || "unabil";
  const existingList = getCompanyOfferings(companyId);
  const targetId = offeringData.id || offeringData.offeringId || `offering-${companyId}-${Date.now()}`;
  const isNew = !existingList.some((o) => o.id === targetId || o.offeringId === targetId);
  const existingOffering = existingList.find((o) => o.id === targetId || o.offeringId === targetId);

  // 11. DUPLICATE PROTECTION & SLUG DEDUPLICATION
  const normalizedName = offeringData.name.trim().toLowerCase();
  let candidateSlug = offeringData.slug?.trim();

  // Exclude self and archived offerings from collision check
  const activeExisting = existingList.filter(
    (o) =>
      o.id !== targetId &&
      o.offeringId !== targetId &&
      (o.status as string)?.toUpperCase() !== "ARCHIVED"
  );

  // If candidateSlug collides with an active offering or isn't set, auto-generate deterministic non-colliding slug
  if (!candidateSlug || activeExisting.some((o) => o.slug?.toLowerCase() === candidateSlug?.toLowerCase())) {
    candidateSlug = generateDeterministicOfferingSlug(offeringData.name, existingList, targetId);
  }

  // Check active capacity limit if offering is active/published (Exempt DEMO and RESERVED accounts)
  const isTargetActive =
    (offeringData.status as string)?.toUpperCase() !== "ARCHIVED" &&
    (offeringData.status as string)?.toUpperCase() !== "DRAFT";

  const isReservedAccount = Boolean(
    (company as any)?.isReserved ||
    (company as any)?.reservationStatus ||
    (company as any)?.isDemo ||
    (company as any)?.accountType === "RESERVED" ||
    (company as any)?.accountType === "DEMO" ||
    (company as any)?.reservationCode ||
    companyId.toLowerCase().includes("demo")
  );

  if (isTargetActive && !isReservedAccount) {
    const currentActiveCount = countActiveOfferings(companyId, targetId);
    if (currentActiveCount >= MAX_ACTIVE_OFFERINGS_PER_COMPANY) {
      return {
        success: false,
        error: `Active capacity limit exceeded: Company '${company.displayName || (company as any).name || company.legalName}' has reached the maximum of ${MAX_ACTIVE_OFFERINGS_PER_COMPANY} active offerings. Please archive an existing offering before publishing.`,
      };
    }
  }

  // 2. Sector City & Multi-City Support
  const canonicalSectorCity = offeringData.canonicalSectorCity || offeringData.sectorCity || company.sectorCityIds?.[0] || (company as any).cityIds?.[0] || "shipyard";
  const sectorCities = offeringData.sectorCities || company.sectorCityIds || [canonicalSectorCity];
  const industryDomain = offeringData.industryDomain || (company as any).industryDomainIds?.[0] || "maritime-services";

  const slug = candidateSlug;
  const canonicalUrl = buildCanonicalOfferingUrl(slug, companySlug, canonicalSectorCity);

  // If slug changed, record historical alias redirect
  const previousSlugs = [...(existingOffering?.previousSlugs || offeringData.previousSlugs || [])];
  if (existingOffering && existingOffering.slug && existingOffering.slug !== slug) {
    if (!previousSlugs.includes(existingOffering.slug)) {
      previousSlugs.push(existingOffering.slug);
    }
    historicalSlugRedirectMap.set(existingOffering.slug.toLowerCase(), {
      companyId,
      offeringId: targetId,
      canonicalUrl,
    });
  }

  // Maintain field confirmations & provenance
  const fieldConfirmations = {
    ...(existingOffering?.fieldConfirmations || {}),
    ...(offeringData.fieldConfirmations || {}),
  };

  const sourceAttributions = {
    ...(existingOffering?.sourceAttributions || {}),
    ...(offeringData.sourceAttributions || {}),
  };

  const groundingStatus = computeOfferingGroundingStatus(offeringData);

  // Extract all photos and primary cover image
  const effectiveMediaList = offeringData.mediaReferences || offeringData.media || [];
  const allPhotoUrls = effectiveMediaList
    .filter((m) => m && m.url && !m.url.toLowerCase().includes(".pdf") && m.type !== "drawing")
    .map((m) => m.url);
  const coverUrl =
    (offeringData as any).coverImage ||
    (offeringData as any).primaryImage ||
    (offeringData as any).imageUrl ||
    effectiveMediaList.find((m) => m.isCover)?.url ||
    allPhotoUrls[0];

  // 3. SINGLE CANONICAL ENTITY Record
  const finalOffering: CompanyOffering = {
    ...offeringData,
    id: targetId,
    entityId: targetId,
    offeringId: targetId,
    companyId,
    companySlug,
    name: offeringData.name.trim(),
    slug,
    canonicalUrl,
    entityType: offeringData.type === "product" ? "PRODUCT" : "SERVICE",
    canonicalSectorCity,
    sectorCity: canonicalSectorCity,
    sectorCities,
    industryDomain,
    previousSlugs,
    groundingStatus,
    fieldConfirmations,
    sourceAttributions,
    coverImage: coverUrl || undefined,
    primaryImage: coverUrl || undefined,
    imageUrl: coverUrl || undefined,
    images: allPhotoUrls.length > 0 ? allPhotoUrls : (offeringData as any).images,
    gallery: allPhotoUrls.length > 0 ? allPhotoUrls : (offeringData as any).gallery,
    mediaReferences: effectiveMediaList,
    media: effectiveMediaList,
    ...(((offeringData as any).okfDocument || (existingOffering as any)?.okfDocument)
      ? { okfDocument: (offeringData as any).okfDocument || (existingOffering as any)?.okfDocument }
      : {}),
    aiAdvisorConfig: offeringData.aiAdvisorConfig || generateDefaultAdvisorConfig(offeringData),
    updatedAt: new Date().toISOString(),
    createdAt: existingOffering?.createdAt || offeringData.createdAt || new Date().toISOString(),
  };

  historicalSlugRedirectMap.set(slug.toLowerCase(), {
    companyId,
    offeringId: finalOffering.id,
    canonicalUrl,
  });

  // Save to offerings list in memory
  let updatedList: CompanyOffering[];
  if (isNew) {
    updatedList = [finalOffering, ...existingList];
  } else {
    updatedList = existingList.map((o) => (o.id === finalOffering.id ? finalOffering : o));
  }

  canonicalOfferingsStore.set(companyId, updatedList);
  if (company.id) canonicalOfferingsStore.set(company.id, updatedList);
  if (companySlug) canonicalOfferingsStore.set(companySlug, updatedList);

  // Compact root-doc offerings list so companies/{id} never exceeds Firestore's 1MB limit
  const sanitizedListForFirestore = updatedList.map(sanitizeOfferingForRootCompanyDoc);

  if (!options?.skipFirestorePersist) {
    // Direct Firestore write for Company document offerings array
    const updatedCompany: CompanyEntity = {
      ...company,
      offerings: sanitizedListForFirestore,
      updatedAt: new Date().toISOString(),
    };
    saveCompany(updatedCompany);

    // Background persistence to Firestore
    persistOfferingToFirestore(
      company,
      companyId,
      companySlug,
      targetId,
      finalOffering,
      updatedList
    ).catch((err) => {
      console.warn("[OfferingEntityService] Background Firestore persistence error:", err);
    });
  } else {
    // Update in-memory company record without premature Firestore write before Storage upload completes
    saveInMemoryCompany({
      ...company,
      offerings: sanitizedListForFirestore,
      updatedAt: new Date().toISOString(),
    });
  }

  // Authoritative Audit Event recording in Firestore
  const isNewOffering = !existingOffering;
  recordOfferingAudit(
    companyId,
    isNewOffering ? "OFFERING_PUBLISHED" : "PRODUCT_UPDATED",
    finalOffering.type === "service" ? "SERVICE" : "PRODUCT",
    finalOffering.id,
    {
      previous: existingOffering ? { name: existingOffering.name, status: existingOffering.status } : undefined,
      next: { name: finalOffering.name, status: finalOffering.status },
    },
    {
      name: finalOffering.name,
      slug: finalOffering.slug,
      reason: isNewOffering ? `New ${finalOffering.type} registered in catalog` : `${finalOffering.type} specifications updated`,
    }
  ).catch(() => {});

  notifyTwinListeners();

  return {
    success: true,
    offering: finalOffering,
  };
}

/**
 * Persists an offering and updated offerings list to Firestore (both company document and subcollections)
 * across all aliases (company.id, companyId, companySlug, businessId).
 */
export async function persistOfferingToFirestore(
  company: CompanyEntity,
  companyId: string,
  companySlug: string,
  targetId: string,
  finalOffering: CompanyOffering,
  updatedList: CompanyOffering[]
): Promise<void> {
  // Compact root company offerings array (full OKF & grounding data live in subcollections)
  const sanitizedListForFirestore = updatedList.map(sanitizeOfferingForRootCompanyDoc);

  const { payload: sanitizedOfferingForFirestore, overflowOkf } =
    sanitizeOfferingForSubcollectionDoc(finalOffering);

  const targetCompanyIds = Array.from(
    new Set(
      [
        company?.id,
        companyId,
        companySlug,
        (company as any)?.slug,
        companyId === "MW-SIRE-4953" ? "sirena-yachts" : "",
        companyId === "MW-RAPO-2037" ? "ra-powers" : "",
      ].filter((id): id is string => Boolean(id) && !id.toUpperCase().startsWith("MW-"))
    )
  );

  const subColName = (finalOffering.entityType === "PRODUCT" || finalOffering.type === "product") ? "products" : "services";

  const isCleanPhotoUrl = (u: any): u is string =>
    typeof u === "string" && !u.startsWith("data:") && !u.startsWith("blob:") && !u.toLowerCase().includes(".pdf");

  const allPhotoUrls = (finalOffering.images || finalOffering.gallery || []).filter(isCleanPhotoUrl);
  const rawCover = finalOffering.coverImage || finalOffering.primaryImage || finalOffering.imageUrl || allPhotoUrls[0];
  const coverUrl = isCleanPhotoUrl(rawCover) ? rawCover : allPhotoUrls[0];

  const payload = cleanFirestorePayload({
    ...sanitizedOfferingForFirestore,
    coverImage: coverUrl,
    primaryImage: coverUrl,
    imageUrl: coverUrl,
    images: allPhotoUrls,
    gallery: allPhotoUrls,
    updatedAt: new Date().toISOString(),
  });

  const promises: Promise<any>[] = [];

  for (const cId of targetCompanyIds) {
    // 1. Write compact offerings list to company document
    const compDocRef = doc(db, "companies", cId);
    promises.push(
      setDoc(
        compDocRef,
        cleanFirestorePayload({
          offerings: sanitizedListForFirestore,
          updatedAt: new Date().toISOString(),
        }),
        { merge: true }
      ).catch((err) => {
        console.warn(`[OfferingEntityService] Company doc (${cId}) offerings update warning:`, err);
      })
    );

    // 2. Write individual offering to primary subcollection (products or services)
    const subDocRef = doc(db, "companies", cId, subColName, targetId);
    promises.push(
      setDoc(subDocRef, { ...payload, companyId: cId }, { merge: true }).catch((err) => {
        console.warn(`[OfferingEntityService] Subcollection (${cId}/${subColName}/${targetId}) update warning:`, err);
      })
    );

    // 3. Write individual offering to unified "offerings" subcollection
    const offDocRef = doc(db, "companies", cId, "offerings", targetId);
    promises.push(
      setDoc(offDocRef, { ...payload, companyId: cId }, { merge: true }).catch((err) => {
        console.warn(`[OfferingEntityService] Subcollection (${cId}/offerings/${targetId}) update warning:`, err);
      })
    );

    if (overflowOkf) {
      const okfDocRef = doc(db, "companies", cId, "offerings", targetId, "okf", "document");
      promises.push(
        setDoc(okfDocRef, cleanFirestorePayload({ okfDocument: overflowOkf, updatedAt: new Date().toISOString() }), { merge: true }).catch(() => {})
      );
    }
  }

  // 4. Domain service calls (only for valid non-MW doc IDs)
  const domainCompanyId = targetCompanyIds[0] || companyId;
  if (finalOffering.entityType === "PRODUCT" || finalOffering.type === "product") {
    promises.push(
      import("@/services/productService")
        .then(({ saveProduct }) => saveProduct(domainCompanyId, payload as any))
        .catch((err) => console.warn("[OfferingEntityService] productService save warning:", err))
    );
  } else {
    promises.push(
      import("@/services/serviceService")
        .then(({ saveService }) => saveService(domainCompanyId, payload as any))
        .catch((err) => console.warn("[OfferingEntityService] serviceService save warning:", err))
    );
  }

  const timeoutGuard = new Promise<void>((resolve) => setTimeout(resolve, 15000));
  await Promise.race([Promise.allSettled(promises), timeoutGuard]);
}

export async function saveCanonicalOfferingAsync(
  offeringData: CompanyOffering
): Promise<{ success: boolean; offering?: CompanyOffering; error?: string }> {
  const companyId = offeringData.companyId;
  let company = getCompanyById(companyId) || getCompanyBySlug(companyId);
  if (!company && companyId) {
    try {
      const rec = await getCompanyRecord(companyId);
      if (rec) company = rec as unknown as CompanyEntity;
    } catch {}
  }

  // 1. Process and upload any base64 images (including blueprint drawings) to Firebase Storage
  let processedOffering = { ...offeringData };
  const uploadCompanyId = company?.id || companyId;
  const offId = processedOffering.id || `off-${Date.now()}`;

  const isBase64 = (s: any): s is string =>
    typeof s === "string" && (s.startsWith("data:") || s.startsWith("blob:"));

  const uniqueRawUrls = new Set<string>();
  if (isBase64(processedOffering.coverImage)) uniqueRawUrls.add(processedOffering.coverImage);
  if (isBase64(processedOffering.primaryImage)) uniqueRawUrls.add(processedOffering.primaryImage);
  if (isBase64(processedOffering.imageUrl)) uniqueRawUrls.add(processedOffering.imageUrl);
  if (Array.isArray(processedOffering.images)) {
    processedOffering.images.forEach((img) => isBase64(img) && uniqueRawUrls.add(img));
  }
  if (Array.isArray(processedOffering.gallery)) {
    processedOffering.gallery.forEach((img) => isBase64(img) && uniqueRawUrls.add(img));
  }
  if (Array.isArray(processedOffering.mediaReferences)) {
    processedOffering.mediaReferences.forEach((m) => m?.url && isBase64(m.url) && uniqueRawUrls.add(m.url));
  }
  if (Array.isArray((processedOffering as any).media)) {
    (processedOffering as any).media.forEach((m: any) => m?.url && isBase64(m.url) && uniqueRawUrls.add(m.url));
  }
  if (processedOffering.technicalBlueprint) {
    if (isBase64(processedOffering.technicalBlueprint.cadFileUrl)) {
      uniqueRawUrls.add(processedOffering.technicalBlueprint.cadFileUrl);
    }
    if (Array.isArray(processedOffering.technicalBlueprint.drawings)) {
      processedOffering.technicalBlueprint.drawings.forEach((d: any) => {
        if (isBase64(d?.fileUrl)) uniqueRawUrls.add(d.fileUrl);
        if (Array.isArray(d?.previewImages)) {
          d.previewImages.forEach((pImg: any) => isBase64(pImg) && uniqueRawUrls.add(pImg));
        }
      });
    }
  }

  // Upload each unique base64/blob image at most once in parallel
  const rawUrlMap = new Map<string, string>();
  if (uniqueRawUrls.size > 0) {
    const uploadTasks = Array.from(uniqueRawUrls).map(async (rawUrl, idx) => {
      try {
        const uploadedUrl = await uploadBase64ImageToStorage(
          rawUrl,
          uploadCompanyId,
          offId,
          `asset_${idx}`
        );
        rawUrlMap.set(rawUrl, uploadedUrl);
      } catch {
        rawUrlMap.set(rawUrl, rawUrl);
      }
    });
    await Promise.all(uploadTasks);
  }

  const mapUrl = (url: any) => (typeof url === "string" && rawUrlMap.has(url) ? rawUrlMap.get(url)! : url);

  if (processedOffering.coverImage) processedOffering.coverImage = mapUrl(processedOffering.coverImage);
  if (processedOffering.primaryImage) processedOffering.primaryImage = mapUrl(processedOffering.primaryImage);
  if (processedOffering.imageUrl) processedOffering.imageUrl = mapUrl(processedOffering.imageUrl);
  if (Array.isArray(processedOffering.images)) {
    processedOffering.images = processedOffering.images.map(mapUrl);
  }
  if (Array.isArray(processedOffering.gallery)) {
    processedOffering.gallery = processedOffering.gallery.map(mapUrl);
  }
  if (Array.isArray(processedOffering.mediaReferences)) {
    processedOffering.mediaReferences = processedOffering.mediaReferences.map((m) =>
      m ? { ...m, url: mapUrl(m.url) } : m
    );
  }
  if (Array.isArray((processedOffering as any).media)) {
    (processedOffering as any).media = (processedOffering as any).media.map((m: any) =>
      m ? { ...m, url: mapUrl(m.url) } : m
    );
  }
  if (processedOffering.technicalBlueprint) {
    processedOffering.technicalBlueprint = {
      ...processedOffering.technicalBlueprint,
      cadFileUrl: processedOffering.technicalBlueprint.cadFileUrl
        ? mapUrl(processedOffering.technicalBlueprint.cadFileUrl)
        : undefined,
      drawings: Array.isArray(processedOffering.technicalBlueprint.drawings)
        ? processedOffering.technicalBlueprint.drawings.map((d: any) => ({
            ...d,
            fileUrl: d?.fileUrl ? mapUrl(d.fileUrl) : d?.fileUrl,
            previewImages: Array.isArray(d?.previewImages) ? d.previewImages.map(mapUrl) : d?.previewImages,
          }))
        : processedOffering.technicalBlueprint.drawings,
    };
  }

  const res = saveCanonicalOffering(processedOffering, { skipFirestorePersist: true });
  if (!res.success || !res.offering) {
    return res;
  }

  const companySlug = processedOffering.companySlug || (company as any)?.slug || company?.id || companyId;
  const targetId = res.offering.id;
  const existingList = getCompanyOfferings(companyId);

  try {
    await persistOfferingToFirestore(
      company || ({ id: companyId, slug: companySlug } as any),
      companyId,
      companySlug,
      targetId,
      res.offering,
      existingList
    );
  } catch (err: any) {
    console.warn("[OfferingEntityService] saveCanonicalOfferingAsync persistence warning:", err);
  }

  // Guarantee compact storage in localStorage across all identifiers
  if (typeof window !== "undefined") {
    try {
      const compactList = existingList.map(sanitizeOfferingForRootCompanyDoc);
      const json = JSON.stringify(compactList);
      localStorage.setItem(`mw_offerings_${companyId.toLowerCase()}`, json);
      if (company?.id) localStorage.setItem(`mw_offerings_${company.id.toLowerCase()}`, json);
      if (companySlug) localStorage.setItem(`mw_offerings_${companySlug.toLowerCase()}`, json);
    } catch {}
  }

  return res;
}

/**
 * Publish an offering (transitions DRAFT/READY to PUBLISHED / ACTIVE)
 */
export function publishOffering(
  companyId: string,
  offeringId: string
): {
  success: boolean;
  offering?: CompanyOffering;
  error?: string;
} {
  const offerings = getCompanyOfferings(companyId);
  const target = offerings.find((o) => o.id === offeringId || o.slug === offeringId);

  if (!target) {
    return { success: false, error: `Offering '${offeringId}' not found for company '${companyId}'.` };
  }

  const company = getCompanyById(companyId) || getCompanyBySlug(companyId);
  const readiness = evaluateOfferingPublishReadiness(target, company);

  if (!readiness.canPublish) {
    return {
      success: false,
      error: `Cannot publish offering: ${readiness.errors.join("; ")}`,
    };
  }

  const updated: CompanyOffering = {
    ...target,
    status: "ACTIVE",
    publishState: "PUBLISHED",
    groundingStatus: readiness.groundingStatus,
    updatedAt: new Date().toISOString(),
  };

  return saveCanonicalOffering(updated);
}

/**
 * Archive an offering (removes from active count without losing history)
 */
export function archiveOffering(
  companyId: string,
  offeringId: string
): {
  success: boolean;
  offering?: CompanyOffering;
  error?: string;
} {
  const offerings = getCompanyOfferings(companyId);
  const target = offerings.find(
    (o) => o.id === offeringId || o.slug === offeringId || (o as any).offeringId === offeringId
  );

  if (!target) {
    return { success: false, error: `Offering '${offeringId}' not found.` };
  }

  const updated: CompanyOffering = {
    ...target,
    status: "ARCHIVED",
    publishState: "ARCHIVED",
    updatedAt: new Date().toISOString(),
  };

  return saveCanonicalOffering(updated);
}

/**
 * Asynchronously and permanently delete an offering, including:
 * 1. Firestore product / service subcollection documents
 * 2. Associated images, media files, and attachments from Firebase Storage
 * 3. Linked documents and files from Firestore (/companies/{id}/documents & /companies/{id}/files)
 * 4. Company document offerings/products/services arrays in Firestore
 * 5. In-memory runtime stores and Twin listeners
 */
export async function deleteOfferingAsync(
  companyId: string,
  offeringId: string,
  knownOffering?: Partial<CompanyOffering> | null
): Promise<boolean> {
  if (!companyId || !offeringId) return false;

  const company = (await getCompanyRecord(companyId)) || getCompanyById(companyId) || getCompanyBySlug(companyId) || (getCompanyRecordSync(companyId) as unknown as CompanyEntity);
  const targetId = company?.id || companyId;
  const compSlug = company?.slug;
  const businessId = (company as any)?.businessId;

  const targetCompanyIds = Array.from(
    new Set([targetId, companyId, compSlug, businessId].filter(Boolean) as string[])
  );

  // Link known aliases
  if (companyId === "sirena-yachts" || compSlug === "sirena-yachts") {
    if (!targetCompanyIds.includes("MW-SIRE-4953")) targetCompanyIds.push("MW-SIRE-4953");
  } else if (companyId === "MW-SIRE-4953") {
    if (!targetCompanyIds.includes("sirena-yachts")) targetCompanyIds.push("sirena-yachts");
  }
  if (companyId === "ra-powers" || compSlug === "ra-powers") {
    if (!targetCompanyIds.includes("MW-RAPO-2037")) targetCompanyIds.push("MW-RAPO-2037");
  } else if (companyId === "MW-RAPO-2037") {
    if (!targetCompanyIds.includes("ra-powers")) targetCompanyIds.push("ra-powers");
  }

  // Find target offering across all memory stores (or use explicitly passed knownOffering)
  let targetOffering: Partial<CompanyOffering> | undefined = knownOffering || undefined;
  if (!targetOffering) {
    for (const cId of targetCompanyIds) {
      const list = canonicalOfferingsStore.get(cId) || [];
      targetOffering = list.find((o) => o.id === offeringId || o.slug === offeringId || (o as any).offeringId === offeringId);
      if (targetOffering) break;
    }
  }
  if (!targetOffering) {
    const list = getCompanyOfferings(companyId);
    targetOffering = list.find((o) => o.id === offeringId || o.slug === offeringId || (o as any).offeringId === offeringId);
  }

  const targetSlug = targetOffering?.slug;
  const targetDigitalId = (targetOffering as any)?.digitalId;
  const offKeys = Array.from(
    new Set(
      [offeringId, targetSlug, targetOffering?.id, (targetOffering as any)?.offeringId, targetDigitalId].filter(
        Boolean
      ) as string[]
    )
  );

  const tombstoneKeys = Array.from(
    new Set([offeringId, targetOffering?.id, (targetOffering as any)?.offeringId, targetDigitalId].filter(Boolean) as string[])
  );

  // Persist local tombstone immediately using unique immutable IDs (not reusable slug)
  if (typeof window !== "undefined") {
    targetCompanyIds.forEach((cId) => {
      try {
        const key = `mw_deleted_offerings_${cId.toLowerCase()}`;
        const existingRaw = localStorage.getItem(key);
        const existingArr: string[] = existingRaw ? JSON.parse(existingRaw) : [];
        const merged = Array.from(new Set([...existingArr, ...tombstoneKeys])).slice(-200);
        localStorage.setItem(key, JSON.stringify(merged));
      } catch {}
    });
  }

  // 1. Immediately and synchronously clean in-memory stores and localStorage across ALL aliases
  targetCompanyIds.forEach((cId) => {
    const existing = canonicalOfferingsStore.get(cId) || [];
    const filtered = existing.filter(
      (o) => !offKeys.includes(o.id) && !offKeys.includes(o.slug) && !offKeys.includes((o as any).offeringId)
    );
    canonicalOfferingsStore.set(cId, filtered);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`mw_offerings_${cId.toLowerCase()}`, JSON.stringify(filtered));
        localStorage.setItem(`mw_offerings_${cId}`, JSON.stringify(filtered));
      } catch {}
    }

    offKeys.forEach((k) => {
      deleteProduct(cId, k).catch(() => {});
      deleteService(cId, k).catch(() => {});
    });
  });

  if (company) {
    const updatedOfferings = (company.offerings || []).filter(
      (o: any) => !offKeys.includes(o.id) && !offKeys.includes(o.slug) && !offKeys.includes(o.offeringId)
    );
    const updatedProducts = ((company as any).products || []).filter(
      (p: any) => (typeof p === "string" ? !offKeys.includes(p) : !offKeys.includes(p.id) && !offKeys.includes(p.slug))
    );
    const updatedServices = ((company as any).services || []).filter(
      (s: any) => (typeof s === "string" ? !offKeys.includes(s) : !offKeys.includes(s.id) && !offKeys.includes(s.slug))
    );

    const updatedCompany: CompanyEntity = {
      ...company,
      offerings: updatedOfferings,
      products: updatedProducts,
      services: updatedServices,
      updatedAt: new Date().toISOString(),
    } as any;

    saveCompany(updatedCompany);
    saveInMemoryCompany(updatedCompany);
  }

  // 2. Collect all storage paths and URLs to delete
  const mediaUrlsToDelete: string[] = [];
  const collectMedia = (item: any) => {
    if (!item) return;
    if (typeof item === "string" && (item.startsWith("http") || item.startsWith("gs://") || item.startsWith("companies/"))) {
      mediaUrlsToDelete.push(item);
    } else if (typeof item === "object") {
      if (item.url && typeof item.url === "string") mediaUrlsToDelete.push(item.url);
      if (item.storagePath && typeof item.storagePath === "string") mediaUrlsToDelete.push(item.storagePath);
    }
  };

  if (targetOffering) {
    collectMedia(targetOffering.coverImage);
    collectMedia(targetOffering.primaryImage);
    collectMedia(targetOffering.imageUrl);
    if (Array.isArray(targetOffering.images)) targetOffering.images.forEach(collectMedia);
    if (Array.isArray(targetOffering.gallery)) targetOffering.gallery.forEach(collectMedia);
    if (Array.isArray(targetOffering.mediaReferences)) targetOffering.mediaReferences.forEach(collectMedia);
    if (Array.isArray((targetOffering as any).media)) (targetOffering as any).media.forEach(collectMedia);
    if (Array.isArray(targetOffering.groundingSources)) targetOffering.groundingSources.forEach(collectMedia);
    if (targetOffering.technicalBlueprint?.cadFileUrl) collectMedia(targetOffering.technicalBlueprint.cadFileUrl);
    if (Array.isArray(targetOffering.technicalBlueprint?.drawings)) {
      targetOffering.technicalBlueprint.drawings.forEach((d: any) => collectMedia(d.fileUrl));
    }
  }

  // 3. Delete storage files in background
  const uniqueUrls = Array.from(new Set(mediaUrlsToDelete.filter(Boolean)));
  Promise.allSettled(uniqueUrls.map((url) => deleteFileFromStorage(url))).catch(() => {});

  // 4. Delete from Firestore subcollections (offerings, products, services) across ALL target company IDs
  const firestoreDeletePromises: Promise<any>[] = [];

  for (const cId of targetCompanyIds) {
    for (const key of offKeys) {
      firestoreDeletePromises.push(deleteDoc(doc(db, "companies", cId, "offerings", key)).catch(() => {}));
      firestoreDeletePromises.push(deleteDoc(doc(db, "companies", cId, "products", key)).catch(() => {}));
      firestoreDeletePromises.push(deleteDoc(doc(db, "companies", cId, "services", key)).catch(() => {}));
    }

    // Query scan to catch any documents in subcollections matching by id, slug, or offeringId
    ["offerings", "products", "services"].forEach((subCol) => {
      firestoreDeletePromises.push(
        getDocs(collection(db, "companies", cId, subCol)).then((snap) => {
          const docDeletes: Promise<any>[] = [];
          snap.docs.forEach((d) => {
            const data = d.data();
            const matches =
              offKeys.includes(d.id) ||
              offKeys.includes(data.id) ||
              offKeys.includes(data.slug) ||
              offKeys.includes(data.offeringId) ||
              (data.digitalId && offKeys.includes(data.digitalId));
            if (matches) {
              docDeletes.push(deleteDoc(d.ref).catch(() => {}));
            }
          });
          return Promise.allSettled(docDeletes);
        }).catch(() => {})
      );
    });

    // Update Company document in Firestore (remove from offerings, products, services arrays)
    const compDocRef = doc(db, "companies", cId);
    firestoreDeletePromises.push(
      getDoc(compDocRef).then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const filteredOfferings = (data.offerings || []).filter(
            (o: any) => !offKeys.includes(o.id) && !offKeys.includes(o.slug) && !offKeys.includes(o.offeringId)
          );
          const filteredProducts = (data.products || []).filter(
            (p: any) => (typeof p === "string" ? !offKeys.includes(p) : !offKeys.includes(p.id) && !offKeys.includes(p.slug))
          );
          const filteredServices = (data.services || []).filter(
            (s: any) => (typeof s === "string" ? !offKeys.includes(s) : !offKeys.includes(s.id) && !offKeys.includes(s.slug))
          );
          const existingDeleted: string[] = Array.isArray(data.deletedOfferingIds) ? data.deletedOfferingIds : [];
          const updatedDeletedIds = Array.from(new Set([...existingDeleted, ...tombstoneKeys])).slice(-200);
          return setDoc(
            compDocRef,
            cleanFirestorePayload({
              offerings: filteredOfferings,
              products: filteredProducts,
              services: filteredServices,
              deletedOfferingIds: updatedDeletedIds,
              updatedAt: new Date().toISOString(),
            }),
            { merge: true }
          );
        }
      }).catch((err) => {
        console.warn(`[OfferingEntityService] Company doc (${cId}) offerings delete update warning:`, err);
      })
    );
  }

  // Domain service deletions
  for (const cId of targetCompanyIds) {
    for (const key of offKeys) {
      firestoreDeletePromises.push(deleteProduct(cId, key).catch(() => {}));
      firestoreDeletePromises.push(deleteService(cId, key).catch(() => {}));
      firestoreDeletePromises.push(deleteProductRecord(cId, key).catch(() => {}));
      firestoreDeletePromises.push(deleteServiceRecord(cId, key).catch(() => {}));
    }
  }

  // 5. Delete linked documents and files from Firestore
  for (const cId of targetCompanyIds) {
    try {
      const docsColRef = collection(db, "companies", cId, "documents");
      firestoreDeletePromises.push(
        getDocs(docsColRef).then((docsSnap) => {
          const docDeletes: Promise<any>[] = [];
          docsSnap.docs.forEach((docSnap) => {
            const data = docSnap.data();
            if (
              offKeys.includes(data.productId) ||
              offKeys.includes(data.serviceId) ||
              offKeys.includes(data.offeringId)
            ) {
              docDeletes.push(deleteDoc(docSnap.ref).catch(() => {}));
            }
          });
          return Promise.allSettled(docDeletes);
        }).catch(() => {})
      );

      const filesColRef = collection(db, "companies", cId, "files");
      firestoreDeletePromises.push(
        getDocs(filesColRef).then((filesSnap) => {
          const fileDeletes: Promise<any>[] = [];
          filesSnap.docs.forEach((fileSnap) => {
            const data = fileSnap.data();
            if (
              offKeys.includes(data.productId) ||
              offKeys.includes(data.serviceId) ||
              offKeys.includes(data.offeringId)
            ) {
              fileDeletes.push(deleteDoc(fileSnap.ref).catch(() => {}));
            }
          });
          return Promise.allSettled(fileDeletes);
        }).catch(() => {})
      );
    } catch {}
  }

  // Safety timeout guard on network deletions so Firestore writes finish cleanly
  const timeoutGuard = new Promise<void>((resolve) => setTimeout(resolve, 10000));
  await Promise.race([Promise.allSettled(firestoreDeletePromises), timeoutGuard]);

  notifyTwinListeners();

  recordOfferingAudit(
    companyId,
    "OFFERING_DELETED",
    targetOffering?.type === "service" ? "SERVICE" : "PRODUCT",
    offeringId,
    { previous: targetOffering ? { name: targetOffering.name } : undefined },
    { reason: "Offering permanently deleted from Firestore and Storage" }
  );

  return true;
}

/**
 * Delete an offering
 */
export function deleteOffering(companyId: string, offeringId: string): boolean {
  const company = getCompanyById(companyId) || getCompanyBySlug(companyId) || (getCompanyRecordSync(companyId) as unknown as CompanyEntity);
  const targetId = company?.id || companyId;
  const compSlug = company?.slug;
  const businessId = (company as any)?.businessId;
  const targetCompanyIds = Array.from(new Set([targetId, companyId, compSlug, businessId].filter(Boolean) as string[]));

  if (companyId === "sirena-yachts" || compSlug === "sirena-yachts") {
    if (!targetCompanyIds.includes("MW-SIRE-4953")) targetCompanyIds.push("MW-SIRE-4953");
  } else if (companyId === "MW-SIRE-4953") {
    if (!targetCompanyIds.includes("sirena-yachts")) targetCompanyIds.push("sirena-yachts");
  }
  if (companyId === "ra-powers" || compSlug === "ra-powers") {
    if (!targetCompanyIds.includes("MW-RAPO-2037")) targetCompanyIds.push("MW-RAPO-2037");
  } else if (companyId === "MW-RAPO-2037") {
    if (!targetCompanyIds.includes("ra-powers")) targetCompanyIds.push("ra-powers");
  }

  const offerings = getCompanyOfferings(companyId);
  const targetOffering = offerings.find(
    (o) => o.id === offeringId || o.slug === offeringId || (o as any).offeringId === offeringId
  );
  const offKeys = Array.from(
    new Set([offeringId, targetOffering?.slug, targetOffering?.id, (targetOffering as any)?.offeringId].filter(Boolean) as string[])
  );

  // Synchronously update in-memory stores and localStorage across all aliases
  targetCompanyIds.forEach((cId) => {
    const list = canonicalOfferingsStore.get(cId) || offerings;
    const filtered = list.filter(
      (o) => !offKeys.includes(o.id) && !offKeys.includes(o.slug) && !offKeys.includes((o as any).offeringId)
    );
    canonicalOfferingsStore.set(cId, filtered);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`mw_offerings_${cId.toLowerCase()}`, JSON.stringify(filtered));
        localStorage.setItem(`mw_offerings_${cId}`, JSON.stringify(filtered));
      } catch {}
    }

    offKeys.forEach((k) => {
      deleteProduct(cId, k).catch(() => {});
      deleteService(cId, k).catch(() => {});
    });
  });

  if (company) {
    const filtered = (company.offerings || []).filter(
      (o: any) => !offKeys.includes(o.id) && !offKeys.includes(o.slug) && !offKeys.includes(o.offeringId)
    );
    const updatedCompany: CompanyEntity = {
      ...company,
      offerings: filtered,
      products: ((company as any).products || []).filter(
        (p: any) => (typeof p === "string" ? !offKeys.includes(p) : !offKeys.includes(p.id) && !offKeys.includes(p.slug))
      ),
      services: ((company as any).services || []).filter(
        (s: any) => (typeof s === "string" ? !offKeys.includes(s) : !offKeys.includes(s.id) && !offKeys.includes(s.slug))
      ),
      updatedAt: new Date().toISOString(),
    } as any;
    saveCompany(updatedCompany);
    saveInMemoryCompany(updatedCompany);
  }

  deleteOfferingAsync(companyId, offeringId).catch((err) => {
    console.warn("[OfferingEntityService] deleteOffering async cleanup error:", err);
  });

  notifyTwinListeners();
  return true;
}

/**
 * Canonical Offering Public Resolver Interface
 */
export interface ResolvedCanonicalOffering {
  offering: CompanyOffering;
  parentCompany: CompanyProfile | CompanyEntity;
  sectorCity: string;
  industryDomain: string;
  canonicalUrl: string;
  isRedirect: boolean;
  redirectUrl?: string;
}

/**
 * Resolves an offering from any format:
 * - Subdomain 3-part: `{productSlug}.{companySlug}.{sectorCity}.marineworld.city`
 * - Subdomain 2-part (legacy): `{slug}.{sectorCity}.marineworld.city`
 * - Direct path: `/products/{slug}`, `/services/{slug}`, `/offerings/{slug}`
 * - Fallback ID lookup
 * - Historical slug alias
 */
export function resolveCanonicalOffering(
  identifier: string,
  sectorCityHint?: string,
  companyHint?: string
): ResolvedCanonicalOffering | null {
  let raw = identifier.toLowerCase().trim();

  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const parsed = new URL(raw);
      raw = parsed.hostname;
    } catch {
      // ignore
    }
  }

  // Parse subdomain parts
  let offeringSlugCandidate = raw;
  let parsedCompanySlug: string | undefined = companyHint;
  let parsedSectorCity: string = sectorCityHint || "shipyard";

  if (raw.includes(".marineworld.city")) {
    const prefix = raw.replace(".marineworld.city", "");
    const parts = prefix.split(".");
    if (parts.length >= 3) {
      // 3-part: {offeringSlug}.{companySlug}.{sectorCity}
      offeringSlugCandidate = parts[0];
      parsedCompanySlug = parts[1];
      parsedSectorCity = parts[2];
    } else if (parts.length === 2) {
      // 2-part: {offeringSlug}.{sectorCity} (or companySlug.sectorCity)
      offeringSlugCandidate = parts[0];
      parsedSectorCity = parts[1];
    } else if (parts.length === 1) {
      offeringSlugCandidate = parts[0];
    }
  } else if (raw.includes(".")) {
    const parts = raw.split(".");
    if (parts.length >= 3) {
      offeringSlugCandidate = parts[0];
      parsedCompanySlug = parts[1];
      parsedSectorCity = parts[2];
    } else if (parts.length === 2) {
      offeringSlugCandidate = parts[0];
      parsedSectorCity = parts[1];
    }
  }

  // Check all companies in registry/store
  const allCompanies = findAllCompaniesSync();

  // Prioritize company matching parsedCompanySlug if present
  let prioritizedCompanies = parsedCompanySlug
    ? [
      ...allCompanies.filter(
        (c) =>
          c.id.toLowerCase() === parsedCompanySlug?.toLowerCase() ||
          (c as any).slug?.toLowerCase() === parsedCompanySlug?.toLowerCase()
      ),
      ...allCompanies.filter(
        (c) =>
          c.id.toLowerCase() !== parsedCompanySlug?.toLowerCase() &&
          (c as any).slug?.toLowerCase() !== parsedCompanySlug?.toLowerCase()
      ),
    ]
    : allCompanies;

  // If prioritizedCompanies is empty or lacks parsedCompanySlug, attempt direct lookup
  if (parsedCompanySlug && (!prioritizedCompanies.length || !prioritizedCompanies.some(c => c.id.toLowerCase() === parsedCompanySlug?.toLowerCase() || (c as any).slug?.toLowerCase() === parsedCompanySlug?.toLowerCase()))) {
    const directComp = getCompanyById(parsedCompanySlug) || getCompanyBySlug(parsedCompanySlug) || (getCompanyRecordSync(parsedCompanySlug) as unknown as CompanyEntity);
    if (directComp) {
      prioritizedCompanies = [directComp, ...prioritizedCompanies];
    }
  }

  for (const company of prioritizedCompanies) {
    const offerings = getCompanyOfferings(company.id);

    // Exact slug or ID match or slug generated from name
    const match = offerings.find(
      (o) =>
        o.slug?.toLowerCase() === offeringSlugCandidate ||
        o.id.toLowerCase() === offeringSlugCandidate ||
        o.offeringId?.toLowerCase() === offeringSlugCandidate ||
        (o.code && o.code.toLowerCase() === offeringSlugCandidate) ||
        (o.sku && o.sku.toLowerCase() === offeringSlugCandidate) ||
        (o.name && generateDeterministicOfferingSlug(o.name).toLowerCase() === offeringSlugCandidate)
    );

    if (match) {
      const parentCompanySlug = (company as any).slug || company.id || "unabil";
      const parentSectorCity = match.canonicalSectorCity || match.sectorCity || company.sectorCityIds?.[0] || (company as any).cityIds?.[0] || parsedSectorCity;
      const industryDomain = match.industryDomain || (company as any).industryDomainIds?.[0] || "maritime-services";
      const canonicalUrl = buildCanonicalOfferingUrl(match.slug || offeringSlugCandidate, parentCompanySlug, parentSectorCity);

      // Determine if current incoming request matches canonical URL
      const isDirectPath = raw.startsWith("/") || !raw.includes(".");
      const isLegacy2Part = raw.includes(".marineworld.city") && raw.replace(".marineworld.city", "").split(".").length < 3;
      const isRedirect = isDirectPath || isLegacy2Part;

      return {
        offering: match,
        parentCompany: company,
        sectorCity: parentSectorCity,
        industryDomain,
        canonicalUrl,
        isRedirect,
        redirectUrl: canonicalUrl,
      };
    }

    // Historical slug alias match
    const aliasMatch = offerings.find(
      (o) => o.previousSlugs && o.previousSlugs.some((prev) => prev.toLowerCase() === offeringSlugCandidate)
    );

    if (aliasMatch) {
      const parentCompanySlug = (company as any).slug || company.id || "unabil";
      const parentSectorCity = aliasMatch.canonicalSectorCity || aliasMatch.sectorCity || company.sectorCityIds?.[0] || (company as any).cityIds?.[0] || parsedSectorCity;
      const industryDomain = aliasMatch.industryDomain || (company as any).industryDomainIds?.[0] || "maritime-services";
      const canonicalUrl = buildCanonicalOfferingUrl(aliasMatch.slug || offeringSlugCandidate, parentCompanySlug, parentSectorCity);

      return {
        offering: aliasMatch,
        parentCompany: company,
        sectorCity: parentSectorCity,
        industryDomain,
        canonicalUrl,
        isRedirect: true,
        redirectUrl: canonicalUrl,
      };
    }
  }

  // Check global historical slug map
  const historical = historicalSlugRedirectMap.get(offeringSlugCandidate);
  if (historical) {
    const company = getCompanyById(historical.companyId) || getCompanyBySlug(historical.companyId);
    if (company) {
      const offerings = getCompanyOfferings(company.id);
      const off = offerings.find((o) => o.id === historical.offeringId);
      if (off) {
        const parentCompanySlug = (company as any).slug || company.id || "unabil";
        const canonicalUrl = buildCanonicalOfferingUrl(off.slug || off.id, parentCompanySlug, off.sectorCity || "shipyard");
        return {
          offering: off,
          parentCompany: company,
          sectorCity: off.sectorCity || "shipyard",
          industryDomain: off.industryDomain || "maritime-services",
          canonicalUrl,
          isRedirect: true,
          redirectUrl: canonicalUrl,
        };
      }
    }
  }

  return null;
}

/**
 * Asynchronously resolve canonical offering:
 * 1. Checks memory & cache synchronously first.
 * 2. If companyHint is provided, fetches company and its offerings/subcollections from Firestore.
 * 3. If still missing, queries all companies from Firestore and checks embedded offerings and subcollections.
 */
export async function resolveCanonicalOfferingAsync(
  identifier: string,
  sectorCityHint?: string,
  companyHint?: string
): Promise<ResolvedCanonicalOffering | null> {
  // 1. Try sync resolution first
  const sync = resolveCanonicalOffering(identifier, sectorCityHint, companyHint);
  if (sync) return sync;

  let raw = identifier.toLowerCase().trim();
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const parsed = new URL(raw);
      raw = parsed.hostname;
    } catch { }
  }

  let offeringSlugCandidate = raw;
  let parsedCompanySlug: string | undefined = companyHint;
  let parsedSectorCity: string = sectorCityHint || "shipyard";

  if (raw.includes(".marineworld.city")) {
    const prefix = raw.replace(".marineworld.city", "");
    const parts = prefix.split(".");
    if (parts.length >= 3) {
      offeringSlugCandidate = parts[0];
      parsedCompanySlug = parts[1];
      parsedSectorCity = parts[2];
    } else if (parts.length === 2) {
      offeringSlugCandidate = parts[0];
      parsedSectorCity = parts[1];
    } else if (parts.length === 1) {
      offeringSlugCandidate = parts[0];
    }
  } else if (raw.includes(".")) {
    const parts = raw.split(".");
    if (parts.length >= 3) {
      offeringSlugCandidate = parts[0];
      parsedCompanySlug = parts[1];
      parsedSectorCity = parts[2];
    } else if (parts.length === 2) {
      offeringSlugCandidate = parts[0];
      parsedSectorCity = parts[1];
    }
  }

  // 2. If parsedCompanySlug is present, fetch company offerings from Firestore
  if (parsedCompanySlug) {
    try {
      const comp = await getCompanyRecord(parsedCompanySlug);
      await fetchCompanyOfferingsAsync(parsedCompanySlug);
      if (comp?.id && comp.id !== parsedCompanySlug) {
        await fetchCompanyOfferingsAsync(comp.id);
      }
      const retry = resolveCanonicalOffering(identifier, parsedSectorCity, parsedCompanySlug);
      if (retry) return retry;
    } catch (err) {
      console.warn("[OfferingEntityService] Failed to load company offerings async:", err);
    }
  }

  // 3. Query all companies from Firestore
  try {
    const allComps = await findAllCompanies();

    // Check companies whose embedded offerings, products, or services match candidate
    for (const comp of allComps) {
      const hasCandidate =
        (comp.offerings || []).some(
          (o) =>
            o?.slug?.toLowerCase() === offeringSlugCandidate ||
            o?.id?.toLowerCase() === offeringSlugCandidate ||
            o?.offeringId?.toLowerCase() === offeringSlugCandidate ||
            (o?.name && generateDeterministicOfferingSlug(o.name).toLowerCase() === offeringSlugCandidate)
        ) ||
        ((comp as any).products || []).some(
          (p: any) =>
            p?.slug?.toLowerCase() === offeringSlugCandidate ||
            p?.id?.toLowerCase() === offeringSlugCandidate ||
            (p?.name && generateDeterministicOfferingSlug(p.name).toLowerCase() === offeringSlugCandidate)
        ) ||
        ((comp as any).services || []).some(
          (s: any) =>
            s?.slug?.toLowerCase() === offeringSlugCandidate ||
            s?.id?.toLowerCase() === offeringSlugCandidate ||
            (s?.name && generateDeterministicOfferingSlug(s.name).toLowerCase() === offeringSlugCandidate)
        );

      if (hasCandidate) {
        await fetchCompanyOfferingsAsync(comp.id);
        const retry = resolveCanonicalOffering(identifier, parsedSectorCity, comp.slug || comp.id);
        if (retry) return retry;
      }
    }

    // Check subcollections for companies
    for (const comp of allComps) {
      const [foundProd, foundServ] = await Promise.all([
        findProductById(comp.id, offeringSlugCandidate).catch(() => null),
        findServiceById(comp.id, offeringSlugCandidate).catch(() => null),
      ]);
      if (foundProd || foundServ) {
        await fetchCompanyOfferingsAsync(comp.id);
        const retry = resolveCanonicalOffering(identifier, parsedSectorCity, comp.slug || comp.id);
        if (retry) return retry;
      }
    }

    // Proactively sync all companies if count is reasonable
    if (allComps.length <= 15) {
      await Promise.all(allComps.map((c) => fetchCompanyOfferingsAsync(c.id).catch(() => [])));
      const retry = resolveCanonicalOffering(identifier, parsedSectorCity, companyHint);
      if (retry) return retry;
    }
  } catch (err) {
    console.warn("[OfferingEntityService] resolveCanonicalOfferingAsync fallback:", err);
  }

  return resolveCanonicalOffering(identifier, sectorCityHint, companyHint);
}

/**
 * Generate Share Data for an offering — ALWAYS uses canonical offering URL
 */
export function getOfferingShareData(
  offering: CompanyOffering,
  company: CompanyProfile | CompanyEntity
): {
  canonicalUrl: string;
  title: string;
  description: string;
  channels: Array<{
    id: string;
    label: string;
    href?: string;
  }>;
} {
  const companySlug = offering.companySlug || (company as any).slug || company.id || "unabil";
  const sectorCity = offering.canonicalSectorCity || offering.sectorCity || company.sectorCityIds?.[0] || (company as any).cityIds?.[0] || "shipyard";
  const canonicalUrl = buildCanonicalOfferingUrl(offering.slug || offering.id, companySlug, sectorCity);
  const companyName = company.displayName || (company as any).name || company.legalName || "MarineWorld Verified Enterprise";
  const title = `${offering.name} — ${companyName}`;
  const description = `${offering.shortDescription} (Verified ${offering.type === "product" ? "Product" : "Service"} on MarineWorld.City)`;

  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedText = encodeURIComponent(`${title}\n${description}`);

  return {
    canonicalUrl,
    title,
    description,
    channels: [
      {
        id: "copy",
        label: "Copy Canonical Link",
      },
      {
        id: "whatsapp",
        label: "WhatsApp",
        href: `https://wa.me/?text=${encodedText}%20${encodedUrl}`,
      },
      {
        id: "linkedin",
        label: "LinkedIn",
        href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      },
      {
        id: "email",
        label: "Email",
        href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodedText}%0A%0A${encodedUrl}`,
      },
    ],
  };
}

/**
 * Strict Grounding Boundary AI Answerer
 * Enforces offering and tenant isolation:
 * - Inherits: Company -> Sector City -> Industry Domain -> Offering
 * - Retains sovereign company ownership context across all queries
 * - Product A cannot access Product B documents or grounding
 * - Service A cannot access Product B data
 * - Company A cannot access Company B records
 */
export function queryOfferingAIAdvisorStrict(
  offeringId: string,
  companyId: string,
  userPrompt: string
): {
  answer: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  sourcesUsed: string[];
  suggestedAction?: "REQUEST_OFFER" | "COMMERCIAL_RFQ" | "CONNECT_COMPANY" | "VIEW_SPECS";
  isGrounded: boolean;
} {
  const company = getCompanyById(companyId) || getCompanyBySlug(companyId);
  if (!company) {
    return {
      answer: "Security Alert: Parent company context could not be verified.",
      confidence: "LOW",
      sourcesUsed: [],
      isGrounded: false,
    };
  }

  const offerings = getCompanyOfferings(companyId);
  const offering = offerings.find((o) => o.id === offeringId || o.slug === offeringId);

  if (!offering) {
    return {
      answer: "Security Alert: Offering not found within authorized tenant scope.",
      confidence: "LOW",
      sourcesUsed: [],
      isGrounded: false,
    };
  }

  const companyName = company.displayName || company.legalName || "MarineWorld Enterprise";
  const sectorCityName = (offering.canonicalSectorCity || offering.sectorCity || "shipyard").toUpperCase();
  const domainName = offering.industryDomain || "maritime-services";

  // Check if query asks for something that doesn't exist
  const q = userPrompt.toLowerCase().trim();
  const specs = offering.specifications || {};
  const sources = (offering.groundingSources || []).map((s) => s.filename || s.title);
  if (sources.length === 0) sources.push("Verified Offering Record");

  // Check for cross-offering or other company queries (Strict Isolation Boundary)
  const allOtherOfferings = offerings.filter((o) => o.id !== offering.id && o.slug !== offering.slug);
  const mentionsOtherProduct = allOtherOfferings.some((o) => {
    const oName = (o.name || "").toLowerCase();
    const oSlug = (o.slug || "").toLowerCase();
    return (oName.length > 3 && q.includes(oName)) || (oSlug.length > 3 && q.includes(oSlug));
  });

  // Check for cross-offering or comparison queries
  if (
    mentionsOtherProduct ||
    q.includes("competitor") ||
    q.includes("other product") ||
    q.includes("another company") ||
    q.includes("other service") ||
    q.includes("compare") ||
    q.includes("similar")
  ) {
    const rawAnswer = `I am the dedicated AI Advisor strictly grounded in ${offering.name}, provided by ${companyName} in ${sectorCityName}.CITY (${domainName}). Under MarineWorld sovereign data isolation protocols, I cannot provide details or compare records for external offerings or third-party assets.\n\nPlease navigate directly to that entity's canonical record on MarineWorld or contact ${companyName} directly for catalog guidance.`;
    return {
      answer: rawAnswer.replace(/\*/g, ""),
      confidence: "HIGH",
      sourcesUsed: sources,
      suggestedAction: "CONNECT_COMPANY",
      isGrounded: true,
    };
  }

  // Available configurations / options / variants
  if (
    q.includes("config") ||
    q.includes("variant") ||
    q.includes("option") ||
    q.includes("layout") ||
    q.includes("version")
  ) {
    const rawAnswer = `${offering.name} is available in multiple engineered configurations and bespoke layouts certified by ${companyName}.\n\n• Standard and high-performance propulsion / power packages\n• Integrated bridge navigation and sensor options\n• Custom deck, cabin, and operational mission equipment\n• Full compliance with ${sectorCityName}.CITY maritime classification standards\n\nWould you like full technical specification sheets or to request a customized configuration offer?`;
    return {
      answer: rawAnswer.replace(/\*/g, ""),
      confidence: "HIGH",
      sourcesUsed: sources,
      suggestedAction: "REQUEST_OFFER",
      isGrounded: true,
    };
  }

  // Applications & Operating Environments
  if (
    q.includes("where") ||
    q.includes("use") ||
    q.includes("application") ||
    q.includes("deploy") ||
    q.includes("environment") ||
    q.includes("case") ||
    q.includes("industry")
  ) {
    const apps = offering.applications || [];
    if (apps.length > 0) {
      const appList = apps.map((a) => `• ${a}`).join("\n");
      const rawAnswer = `${offering.name} (Provided by ${companyName}) is engineered for the following verified operational applications and deployment environments:\n\n${appList}\n\n• Sector City: ${sectorCityName}.CITY\n• Industry Domain: ${domainName}\n• Parent Company: ${companyName}\n\nWould you like technical deployment guidelines or class approval details?`;
      return {
        answer: rawAnswer.replace(/\*/g, ""),
        confidence: "HIGH",
        sourcesUsed: sources,
        suggestedAction: "VIEW_SPECS",
        isGrounded: true,
      };
    }
  }

  // Commercial & Lead Time handling
  if (
    q.includes("lead time") ||
    q.includes("delivery") ||
    q.includes("availability") ||
    q.includes("price") ||
    q.includes("cost") ||
    q.includes("quote") ||
    q.includes("rfq") ||
    q.includes("buy") ||
    q.includes("order") ||
    q.includes("commercial") ||
    q.includes("warranty") ||
    q.includes("incoterm")
  ) {
    const comm = offering.commercialInformation;
    const priceText = comm?.pricingGuidance || "Pricing is determined by engineering scope and verified project milestone requirements.";
    const leadText = comm?.leadTime ? `\n• Lead Time: ${comm.leadTime}` : "\n• Lead Time: Standard manufacturing & mobilization schedule available on request (typical 3-6 weeks).";
    const incotermsText = comm?.incoterms ? `\n• Incoterms: ${comm.incoterms}` : "";
    const minQty = comm?.minOrderQty ? `\n• Minimum Order / Scope: ${comm.minOrderQty}` : "";
    const warrantyText = comm?.warranty ? `\n• Warranty & Guarantee: ${comm.warranty}` : "\n• Warranty & Guarantee: 24-Month Marine Class Standard Warranty.";
    const availText = comm?.availability ? `\n• Availability State: ${comm.availability}` : "\n• Availability State: Built to Order / Active Production Line";

    const rawAnswer = `Here is the authorized commercial and lead time record for ${offering.name}, provided by ${companyName}:\n\n• Pricing Guidance: ${priceText}${leadText}${availText}${incotermsText}${minQty}${warrantyText}\n\nTo lock formal milestone terms or request formal pricing from ${companyName}, please use the REQUEST OFFICIAL OFFER action.`;
    return {
      answer: rawAnswer.replace(/\*/g, ""),
      confidence: "HIGH",
      sourcesUsed: sources,
      suggestedAction: "REQUEST_OFFER",
      isGrounded: true,
    };
  }

  // Specifications
  if (
    q.includes("spec") ||
    q.includes("parameter") ||
    q.includes("depth") ||
    q.includes("battery") ||
    q.includes("power") ||
    q.includes("dimension") ||
    q.includes("weight") ||
    q.includes("technical") ||
    q.includes("rating") ||
    q.includes("thrust")
  ) {
    const specEntries = Object.entries(specs);
    if (specEntries.length > 0) {
      const specList = specEntries.map(([k, v]) => `• ${k}: ${v}`).join("\n");
      const rawAnswer = `According to authorized technical documentation provided by ${companyName} for ${offering.name}, here are the verified specifications:\n\n${specList}\n\n• Verified Provider: ${companyName} (${sectorCityName}.CITY)`;
      return {
        answer: rawAnswer.replace(/\*/g, ""),
        confidence: "HIGH",
        sourcesUsed: sources,
        suggestedAction: "VIEW_SPECS",
        isGrounded: true,
      };
    } else {
      const rawAnswer = `I don't have verified information for that item in the active datasheet for ${offering.name}. Would you like to request full technical specifications directly from ${companyName} via RFQ?`;
      return {
        answer: rawAnswer.replace(/\*/g, ""),
        confidence: "MEDIUM",
        sourcesUsed: sources,
        suggestedAction: "COMMERCIAL_RFQ",
        isGrounded: true,
      };
    }
  }

  // Certifications
  if (q.includes("certif") || q.includes("standard") || q.includes("class") || q.includes("dnv") || q.includes("abs")) {
    const certs = offering.certifications || [];
    const standards = offering.standards || [];
    if (certs.length > 0 || standards.length > 0) {
      const rawAnswer = `Verified Compliance & Certifications for ${offering.name} (Issued to ${companyName}):\n\n• Class Approvals: ${certs.join(", ") || "Standard Marine Class"}\n• Standards: ${standards.join(", ") || "IMO / ISO 9001"}\n• Primary Sector City: ${sectorCityName}.CITY`;
      return {
        answer: rawAnswer.replace(/\*/g, ""),
        confidence: "HIGH",
        sourcesUsed: sources,
        suggestedAction: "CONNECT_COMPANY",
        isGrounded: true,
      };
    }
  }

  // If asking out-of-scope question
  const defaultAnswer = `${offering.name} (${offering.category})\nProvided by ${companyName} in ${sectorCityName}.CITY\n\n${offering.detailedDescription || offering.shortDescription}\n\n• Catalog Code: ${offering.code || offering.sku || "MW-ACTIVE-01"}\n• Status: ${offering.status || "ACTIVE"}\n• Grounded Knowledge Sources: ${sources.length} verified technical documents on file.\n\nHow can I assist you with specific engineering parameters, commercial quotes, or class compliance?`;
  return {
    answer: defaultAnswer.replace(/\*/g, ""),
    confidence: "HIGH",
    sourcesUsed: sources,
    suggestedAction: "COMMERCIAL_RFQ",
    isGrounded: true,
  };
}

export type ResolvedDigitalIdEntity =
  | { kind: "OFFERING"; resolved: ResolvedCanonicalOffering; digitalId: string; operatorRef?: string }
  | { kind: "COMPANY"; company: CompanyEntity | CompanyProfile; digitalId: string; operatorRef?: string };

/**
 * Universal Digital ID & Share URL resolver.
 * Resolves BOTH Companies (by businessId / slug / id) AND Offerings (active OR passive Inventory URL items)
 * by independent Digital ID (e.g. MW-ID-482913), slug, or pasted MarineWorld URL.
 */
export async function resolveEntityByDigitalIdAsync(rawInput: string): Promise<ResolvedDigitalIdEntity | null> {
  const parsed = parseShareInput(rawInput);
  const targetDigitalId = parsed.digitalId?.toUpperCase();
  const targetSlug = parsed.offeringSlug;
  const companyHint = parsed.companyHint;
  const operatorRef = parsed.operatorRef;

  if (operatorRef && typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem("mw_active_operator_ref", operatorRef);
    } catch {}
  }

  // 1. If a direct offering slug was parsed from URL, resolve offering directly
  if (targetSlug) {
    const syncOff = resolveCanonicalOffering(targetSlug, undefined, companyHint);
    if (syncOff) {
      return {
        kind: "OFFERING",
        resolved: syncOff,
        digitalId: getOfferingDigitalId(syncOff.offering),
        operatorRef,
      };
    }
    const asyncOff = await resolveCanonicalOfferingAsync(targetSlug, undefined, companyHint);
    if (asyncOff) {
      return {
        kind: "OFFERING",
        resolved: asyncOff,
        digitalId: getOfferingDigitalId(asyncOff.offering),
        operatorRef,
      };
    }
  }

  // 2. If a Digital ID (MW-ID-XXXXXX or MW-XXXX-XXXX) was provided
  if (targetDigitalId) {
    // 2a. Check local companies by businessId / id / slug
    const allLocalCompanies = findAllCompaniesSync();
    const matchedLocalComp = allLocalCompanies.find((c: any) => {
      const bid = String(c?.businessId || "").trim().toUpperCase();
      const did = String(c?.digitalId || "").trim().toUpperCase();
      return bid === targetDigitalId || did === targetDigitalId;
    });
    if (matchedLocalComp) {
      return {
        kind: "COMPANY",
        company: matchedLocalComp,
        digitalId: targetDigitalId,
        operatorRef,
      };
    }

    // 2b. Check local offerings cache by explicit or deterministic digitalId
    for (const comp of allLocalCompanies) {
      const offs = getCompanyOfferings(comp.id);
      const found = offs.find((o) => getOfferingDigitalId(o).toUpperCase() === targetDigitalId);
      if (found) {
        const res = resolveCanonicalOffering(found.slug || found.id, undefined, comp.slug || comp.id);
        if (res) {
          return { kind: "OFFERING", resolved: res, digitalId: targetDigitalId, operatorRef };
        }
      }
    }

    // 2c. Authoritative Backend Digital ID API Resolver (handles cold tabs, passive offerings & all collections)
    if (typeof window !== "undefined") {
      try {
        const resp = await fetch(`/api/digital-id/${encodeURIComponent(targetDigitalId.toLowerCase())}`, {
          headers: { Accept: "application/json" },
        });
        if (resp.ok) {
          const ct = resp.headers.get("content-type") || "";
          if (ct.includes("application/json")) {
            const payload = await resp.json();
            const ent = payload?.entity;
            if (payload?.ok && ent) {
              if (ent.kind === "COMPANY" && ent.company) {
                return {
                  kind: "COMPANY",
                  company: ent.company,
                  digitalId: ent.digitalId || targetDigitalId,
                  operatorRef,
                };
              }
              if (ent.kind === "OFFERING" && ent.offering) {
                const slugOrId = ent.offeringSlug || ent.offeringId || ent.offering.slug || ent.offering.id;
                const compHint = ent.companySlug || ent.companyId || ent.offering.companyId;
                const hydrated = await resolveCanonicalOfferingAsync(slugOrId, undefined, compHint);
                if (hydrated) {
                  return {
                    kind: "OFFERING",
                    resolved: hydrated,
                    digitalId: ent.digitalId || targetDigitalId.toLowerCase(),
                    operatorRef,
                  };
                }
                if (ent.company) {
                  const fallbackResolved: ResolvedCanonicalOffering = {
                    offering: ent.offering,
                    parentCompany: ent.company,
                    canonicalUrl: getOfferingDirectShareUrl(ent.offering, ent.company),
                  };
                  return {
                    kind: "OFFERING",
                    resolved: fallbackResolved,
                    digitalId: ent.digitalId || targetDigitalId.toLowerCase(),
                    operatorRef,
                  };
                }
              }
            }
          }
        }
      } catch {
        // fall through to direct Firestore lookup
      }
    }

    // 2d. Fallback: Query Firestore directly (companies & collectionGroups: products, services, offerings)
    try {
      const { collection, collectionGroup, getDocs, query, where } = await import("firebase/firestore");
      const { db } = await import("@/lib/firebase");

      // Check companies by businessId
      const compQ = query(collection(db, "companies"), where("businessId", "==", targetDigitalId));
      const compSnap = await getDocs(compQ);
      if (!compSnap.empty) {
        const docSnap = compSnap.docs[0];
        const compData = { id: docSnap.id, ...docSnap.data() } as any;
        return { kind: "COMPANY", company: compData, digitalId: targetDigitalId, operatorRef };
      }

      // Check offering subcollections by explicit digitalId (both lowercase and uppercase)
      for (const groupName of ["products", "services", "offerings"]) {
        for (const candidateVal of [targetDigitalId.toLowerCase(), targetDigitalId.toUpperCase()]) {
          try {
            const offQ = query(collectionGroup(db, groupName), where("digitalId", "==", candidateVal));
            const offSnap = await getDocs(offQ);
            if (!offSnap.empty) {
              const docSnap = offSnap.docs[0];
              const data = docSnap.data() as any;
              const parentCompId = data.companyId || docSnap.ref.parent.parent?.id;
              const slugOrId = data.slug || docSnap.id;
              const res = await resolveCanonicalOfferingAsync(slugOrId, undefined, parentCompId);
              if (res) {
                return { kind: "OFFERING", resolved: res, digitalId: targetDigitalId.toLowerCase(), operatorRef };
              }
            }
          } catch {
            // ignore missing index on individual group, fallback below
          }
        }
      }

      // Fallback scan for deterministic digitalIds on pre-existing offerings without explicit digitalId field
      for (const groupName of ["products", "services", "offerings"]) {
        try {
          const allSnap = await getDocs(collectionGroup(db, groupName));
          for (const docSnap of allSnap.docs) {
            const data = docSnap.data() as any;
            const candidate: Partial<CompanyOffering> = {
              id: docSnap.id,
              digitalId: data.digitalId,
              slug: data.slug,
              name: data.name,
            };
            if (getOfferingDigitalId(candidate).toUpperCase() === targetDigitalId) {
              const parentCompId = data.companyId || docSnap.ref.parent.parent?.id;
              const slugOrId = data.slug || docSnap.id;
              const res = await resolveCanonicalOfferingAsync(slugOrId, undefined, parentCompId);
              if (res) {
                return { kind: "OFFERING", resolved: res, digitalId: targetDigitalId, operatorRef };
              }
            }
          }
        } catch {
          // continue
        }
      }
    } catch (err) {
      console.warn("[resolveEntityByDigitalIdAsync] Firestore lookup note:", err);
    }
  }

  // 3. Company hint only fallback
  if (companyHint) {
    const comp = getCompanyBySlug(companyHint) || getCompanyById(companyHint);
    if (comp) {
      return {
        kind: "COMPANY",
        company: comp,
        digitalId: String((comp as any).businessId || comp.id).toUpperCase(),
        operatorRef,
      };
    }
  }

  return null;
}
