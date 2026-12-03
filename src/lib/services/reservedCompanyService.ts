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
  limit,
  onSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { hashPassword } from "@/lib/crypto";
import type { CompanyEntity } from "@/lib/types";

export interface ReservedCompanyRecord {
  id: string; // company slug
  companyId: string;
  displayName: string;
  legalName: string;
  slug: string;
  sectorCityId: string;
  sectorCityName?: string;
  setupEmail: string; // e.g. setup.azimut-yacht@marineworld.city
  setupPassword: string; // plain text for admin reference
  passwordHash: string;
  reservationCode: string; // 6-digit uppercase alphanumeric, e.g. "A7X9K2"
  isReserved: boolean;
  reservationStatus: "RESERVED" | "CLAIMED" | "EXPIRED";
  claimedByEmail?: string;
  claimedByUserId?: string;
  claimedAt?: string;
  businessTwinUrl: string;
  claimUrl: string;
  workspaceUrl: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

const COLL_RESERVED = "reserved_companies";
const COLL_COMPANIES = "companies";

/**
 * Generate a 6-character uppercase alphanumeric reservation code.
 * Excludes easily confusable characters (0, O, 1, I).
 */
export function generateReservationCode(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Helper to enrich a reserved company record with the full document from `companies/{id}`
 * and its pre-configured active offerings count so logos, Business ID, country, website,
 * and catalog stats are preserved and displayed during claim onboarding.
 */
async function enrichReservedCompanyRecord(
  baseData: Record<string, any>,
  fallbackDocId?: string
): Promise<Record<string, any>> {
  const candidateIds = Array.from(
    new Set(
      [
        baseData.companyId,
        baseData.id,
        baseData.slug,
        fallbackDocId,
      ]
        .filter((v) => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim())
    )
  );

  let fullCompData: Record<string, any> | null = null;
  let resolvedCompDocId = candidateIds[0] || "";

  for (const cid of candidateIds) {
    try {
      const compSnap = await getDoc(doc(db, COLL_COMPANIES, cid));
      if (compSnap.exists()) {
        fullCompData = { id: compSnap.id, ...compSnap.data() };
        resolvedCompDocId = compSnap.id;
        break;
      }
    } catch {
      // ignore and try next candidate
    }
  }

  // Authoritative merge: `companies/{id}` (`fullCompData`) holds all latest Studio-configured
  // media, descriptions, HQ/facilities, contacts, and offerings — NEVER let stale `reserved_companies`
  // (`baseData`) overwrite any content field from `fullCompData`.
  const merged: Record<string, any> = {
    ...baseData,
    ...(fullCompData || {}),
    id: resolvedCompDocId || baseData.id || baseData.slug,
    companyId: resolvedCompDocId || baseData.companyId || baseData.id || baseData.slug,
    reservationCode: fullCompData?.reservationCode ?? baseData.reservationCode,
    isReserved: fullCompData?.isReserved ?? baseData.isReserved,
    reservationStatus: fullCompData?.reservationStatus ?? baseData.reservationStatus,
    isCodeUsed: fullCompData?.isCodeUsed ?? (baseData as any).isCodeUsed,
    displayName:
      fullCompData?.displayName ||
      fullCompData?.name ||
      baseData.displayName ||
      fullCompData?.legalName ||
      baseData.legalName ||
      resolvedCompDocId,
    legalName:
      fullCompData?.legalName ||
      baseData.legalName ||
      fullCompData?.displayName ||
      baseData.displayName ||
      resolvedCompDocId,
    slug: fullCompData?.slug || baseData.slug || resolvedCompDocId,
    logo: fullCompData?.logo || fullCompData?.logoUrl || baseData.logo || baseData.logoUrl || "",
    logoUrl: fullCompData?.logoUrl || fullCompData?.logo || baseData.logoUrl || baseData.logo || "",
    coverImage:
      fullCompData?.coverImage ||
      fullCompData?.heroImageUrl ||
      fullCompData?.bannerUrl ||
      baseData.coverImage ||
      baseData.bannerUrl ||
      "",
    businessId: fullCompData?.businessId || baseData.businessId || "",
    primarySectorCityId:
      fullCompData?.primarySectorCityId ||
      fullCompData?.sectorCityIds?.[0] ||
      baseData.primarySectorCityId ||
      baseData.sectorCityId ||
      "shipyard",
    sectorCityId:
      fullCompData?.primarySectorCityId ||
      fullCompData?.sectorCityIds?.[0] ||
      baseData.sectorCityId ||
      "shipyard",
    country: fullCompData?.country || baseData.country || "",
    city: fullCompData?.city || fullCompData?.headquartersCity || baseData.city || "",
    website: fullCompData?.website || fullCompData?.websiteUrl || baseData.website || "",
    description:
      fullCompData?.description ??
      baseData.description ??
      fullCompData?.shortDescription ??
      "",
    shortDescription:
      fullCompData?.shortDescription ??
      baseData.shortDescription ??
      fullCompData?.description ??
      "",
  };

  // Count pre-configured offerings across subcollections / root arrays
  let preloadedOfferingsCount = 0;
  const seenOffIds = new Set<string>();
  const targetDocId = merged.companyId || merged.id;
  if (targetDocId) {
    try {
      const [offSnap, prodSnap, servSnap] = await Promise.all([
        getDocs(collection(db, COLL_COMPANIES, targetDocId, "offerings")).catch(() => null),
        getDocs(collection(db, COLL_COMPANIES, targetDocId, "products")).catch(() => null),
        getDocs(collection(db, COLL_COMPANIES, targetDocId, "services")).catch(() => null),
      ]);
      for (const snap of [offSnap, prodSnap, servSnap]) {
        if (!snap) continue;
        snap.docs.forEach((d) => {
          const item = d.data();
          const st = String(item?.status || "PUBLISHED").toUpperCase();
          if (st !== "ARCHIVED") {
            seenOffIds.add(d.id);
          }
        });
      }
    } catch {
      // fallback to arrays
    }
  }

  if (seenOffIds.size > 0) {
    preloadedOfferingsCount = seenOffIds.size;
  } else {
    const arrCount =
      (Array.isArray(fullCompData?.offerings) ? fullCompData!.offerings.length : 0) ||
      (Array.isArray(fullCompData?.products) ? fullCompData!.products.length : 0) +
        (Array.isArray(fullCompData?.services) ? fullCompData!.services.length : 0);
    preloadedOfferingsCount = arrCount;
  }

  merged.preloadedOfferingsCount = preloadedOfferingsCount;
  return merged;
}

/**
 * Validate a reservation code.
 * Returns the reserved company record (enriched with full company profile & logo) if valid, not yet claimed, and active.
 */
export async function validateReservationCode(
  code: string,
  expectedSlug?: string
): Promise<{
  valid: boolean;
  company?: (ReservedCompanyRecord | CompanyEntity) & Record<string, any>;
  error?: string;
}> {
  const cleanCode = (code || "").trim().toUpperCase();
  if (!cleanCode || cleanCode.length !== 6) {
    return { valid: false, error: "Reservation code must be a 6-character code." };
  }

  try {
    // 1. Check in reserved_companies collection
    const qReserved = query(
      collection(db, COLL_RESERVED),
      where("reservationCode", "==", cleanCode),
      limit(1)
    );
    const snapReserved = await getDocs(qReserved);

    if (!snapReserved.empty) {
      const docSnap = snapReserved.docs[0];
      const data = { id: docSnap.id, ...docSnap.data() } as ReservedCompanyRecord;
      if (data.reservationStatus === "CLAIMED" || (data as any).isCodeUsed === true) {
        return { valid: false, error: "This reservation code has already been claimed and used." };
      }
      if (expectedSlug && data.slug && data.slug !== expectedSlug) {
        return {
          valid: false,
          error: `This code belongs to "${data.displayName}" (${data.slug}), not "${expectedSlug}".`,
        };
      }
      const enriched = await enrichReservedCompanyRecord(data as any, docSnap.id);
      if (enriched.reservationStatus === "CLAIMED" || enriched.isCodeUsed === true) {
        return { valid: false, error: "This reservation code has already been claimed and used." };
      }
      return { valid: true, company: enriched as any };
    }

    // 2. Fallback check in companies collection
    const qComp = query(
      collection(db, COLL_COMPANIES),
      where("reservationCode", "==", cleanCode),
      limit(1)
    );
    const snapComp = await getDocs(qComp);

    if (!snapComp.empty) {
      const docSnap = snapComp.docs[0];
      const compData = { id: docSnap.id, ...docSnap.data() } as CompanyEntity & {
        isReserved?: boolean;
        reservationStatus?: string;
        isCodeUsed?: boolean;
      };
      if (
        compData.reservationStatus === "CLAIMED" ||
        compData.isCodeUsed === true ||
        compData.isReserved === false
      ) {
        return { valid: false, error: "This reservation code has already been claimed and used." };
      }
      if (expectedSlug && compData.slug && compData.slug !== expectedSlug) {
        return {
          valid: false,
          error: `This code belongs to "${compData.displayName}" (${compData.slug}), not "${expectedSlug}".`,
        };
      }
      const enriched = await enrichReservedCompanyRecord(compData as any, docSnap.id);
      return { valid: true, company: enriched as any };
    }

    return { valid: false, error: "Invalid reservation code. Please check the code and try again." };
  } catch (err: any) {
    console.error("[validateReservationCode] Error:", err);
    return { valid: false, error: "Error verifying reservation code: " + (err?.message || "Unknown error") };
  }
}

/**
 * Claim a reserved company during customer onboarding.
 * Transfers the company to the new user, updates credentials & plan, marks code as used,
 * preserves all pre-configured identity/logos/catalog assets, and transitions the company from Demo/Reserved to Live.
 */
export async function claimReservedCompany(
  reservationCode: string,
  newOwner: {
    userId: string;
    email: string;
    passwordHash?: string;
    plainPassword?: string;
    planCode?: "FREE" | "STARTER" | "GROWTH" | "ENTERPRISE";
    billingCycle?: "MONTHLY" | "ANNUAL";
  }
): Promise<{ success: boolean; companyId?: string; company?: CompanyEntity; error?: string }> {
  const cleanCode = (reservationCode || "").trim().toUpperCase();
  const validation = await validateReservationCode(cleanCode);

  if (!validation.valid || !validation.company) {
    return { success: false, error: validation.error || "Invalid code." };
  }

  const comp = validation.company;
  const companySlug = (comp as any).slug || comp.id;
  const companyDocId = (comp as any).companyId || comp.id || companySlug;
  const reservedDocId = comp.id || companySlug || companyDocId;
  const now = new Date().toISOString();
  const cleanEmail = newOwner.email.toLowerCase().trim();

  let finalPasswordHash = newOwner.passwordHash;
  if (!finalPasswordHash && newOwner.plainPassword) {
    finalPasswordHash = await hashPassword(newOwner.plainPassword);
  }

  try {
    const compDocRef = doc(db, COLL_COMPANIES, companyDocId);
    const existingCompSnap = await getDoc(compDocRef).catch(() => null);
    const hasExistingCompDoc = Boolean(existingCompSnap?.exists());
    const existingCompData = hasExistingCompDoc ? existingCompSnap!.data() : {};

    const resolvedBusinessId =
      existingCompData?.businessId ||
      (comp as any).businessId ||
      `MW-${String(companySlug || companyDocId)
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 4)
        .toUpperCase()
        .padEnd(4, "X")}-${Math.floor(1000 + Math.random() * 9000)}`;

    const resolvedPlanCode = newOwner.planCode || existingCompData?.requestedPlanCode || "FREE";
    const resolvedBillingCycle = newOwner.billingCycle || existingCompData?.billingCycle || "MONTHLY";

    // Strictly surgical update: ONLY replace credentials (email + passwordHash), ownership,
    // claim/live transition status, and chosen plan. Every single content field (displayName,
    // legalName, descriptions, logo/coverImage/heroImageUrl, HQ/facilities, contacts, offerings,
    // products, services, capabilities, sector cities, ecosystem affiliations) remains 100% untouched.
    const updatePayload: Record<string, any> = {
      id: companyDocId,
      slug: existingCompData?.slug || companySlug,
      businessId: resolvedBusinessId,
      email: cleanEmail,
      officialEmail: cleanEmail,
      setupEmail: null,
      setupPassword: null,
      ownerId: newOwner.userId,
      isReserved: false, // Transitioned from demo/reserved -> live!
      isDemo: false,
      accountType: existingCompData?.accountType === "ECOSYSTEM" ? "ECOSYSTEM" : "COMPANY",
      organizationType: existingCompData?.organizationType || (comp as any).organizationType || "COMPANY",
      demoExtraOfferingsLimit: 0,
      reservationStatus: "CLAIMED",
      claimedAt: now,
      claimedByEmail: cleanEmail,
      claimedByUserId: newOwner.userId,
      reservationCode: null, // Burn code so it can never be reused
      isCodeUsed: true,
      plainPasswordDraft: "", // Remove admin demo plain password
      lifecycleStatus: "ACTIVE",
      status: "ACTIVE",
      operatingStatus: "ACTIVE",
      verificationStatus: "VERIFIED",
      onboardingCompleted: true,
      onboardingStep: 7,
      requestedPlanCode: resolvedPlanCode,
      billingCycle: resolvedBillingCycle,
      planDetails: {
        ...(existingCompData?.planDetails || {}),
        planCode: resolvedPlanCode,
        billingCycle: resolvedBillingCycle,
        isPaid: resolvedPlanCode !== "FREE",
        activatedAt: now,
      },
      updatedAt: now,
    };

    if (!hasExistingCompDoc) {
      // Only if companies/{id} did not exist at all, seed initial fields from reserved record
      const { preloadedOfferingsCount: _ignoredCount, ...seedComp } = comp as Record<string, any>;
      Object.assign(updatePayload, {
        ...seedComp,
        ...updatePayload,
      });
    }

    if (finalPasswordHash) {
      updatePayload.passwordHash = finalPasswordHash;
    }

    // Update companies collection with merge: true — zero overwrite of existing demo assets/data
    await setDoc(compDocRef, updatePayload, { merge: true });

    // Read back the complete authoritative company document after surgical update
    const freshSnap = await getDoc(compDocRef).catch(() => null);
    const authoritativeCompany = (
      freshSnap?.exists()
        ? { id: freshSnap.id, ...freshSnap.data() }
        : { ...existingCompData, ...updatePayload }
    ) as CompanyEntity;

    // Update reserved_companies collection for admin tracking
    const reservedUpdate = {
      email: cleanEmail,
      officialEmail: cleanEmail,
      setupEmail: null,
      setupPassword: null,
      plainPasswordDraft: "",
      ...(finalPasswordHash ? { passwordHash: finalPasswordHash } : {}),
      ownerId: newOwner.userId,
      isReserved: false,
      isDemo: false,
      reservationStatus: "CLAIMED",
      claimedAt: now,
      claimedByEmail: cleanEmail,
      claimedByUserId: newOwner.userId,
      reservationCode: null,
      isCodeUsed: true,
      requestedPlanCode: resolvedPlanCode,
      billingCycle: resolvedBillingCycle,
      updatedAt: now,
    };

    await setDoc(doc(db, COLL_RESERVED, reservedDocId), reservedUpdate, { merge: true });
    if (companyDocId !== reservedDocId) {
      await setDoc(doc(db, COLL_RESERVED, companyDocId), reservedUpdate, { merge: true }).catch(() => {});
    }

    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(`mw_demo_extra_limit_${companyDocId}`);
        window.localStorage.removeItem(`mw_comp_${companyDocId.toLowerCase()}`);
        if (companySlug && companySlug !== companyDocId) {
          window.localStorage.removeItem(`mw_demo_extra_limit_${companySlug}`);
          window.localStorage.removeItem(`mw_comp_${String(companySlug).toLowerCase()}`);
        }
        // Ensure any offerings cached in localStorage are synced to Firestore instead of wiped
        import("@/lib/services/offeringEntityService")
          .then(({ fetchCompanyOfferingsAsync }) => fetchCompanyOfferingsAsync(companyDocId))
          .catch(() => {});
      } catch {
        // ignore
      }
    }

    return { success: true, companyId: companyDocId, company: authoritativeCompany };
  } catch (err: any) {
    console.error("[claimReservedCompany] Error claiming company:", err);
    return { success: false, error: err?.message || "Failed to transfer reserved company." };
  }
}

/**
 * Get a reserved company by slug
 */
export async function getReservedCompanyBySlug(slug: string): Promise<ReservedCompanyRecord | null> {
  if (!slug) return null;
  const cleanSlug = slug.trim().toLowerCase();

  try {
    // Check reserved_companies
    const docRef = doc(db, COLL_RESERVED, cleanSlug);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as ReservedCompanyRecord;
    }

    // Fallback: check companies collection
    const compDocRef = doc(db, COLL_COMPANIES, cleanSlug);
    const compSnap = await getDoc(compDocRef);
    if (compSnap.exists()) {
      const data = compSnap.data() as any;
      if (data.isReserved || data.reservationCode) {
        return {
          id: compSnap.id,
          companyId: compSnap.id,
          displayName: data.displayName || data.legalName || cleanSlug,
          legalName: data.legalName || data.displayName || cleanSlug,
          slug: data.slug || cleanSlug,
          sectorCityId: data.primarySectorCityId || data.sectorCityIds?.[0] || "shipyard",
          setupEmail: data.email || data.officialEmail || "",
          setupPassword: data.plainPasswordDraft || "",
          passwordHash: data.passwordHash || "",
          reservationCode: data.reservationCode || "",
          isReserved: Boolean(data.isReserved),
          reservationStatus: data.reservationStatus || (data.isReserved ? "RESERVED" : "CLAIMED"),
          businessTwinUrl: `https://marineworld.city/${cleanSlug}`,
          claimUrl: `https://marineworld.city/${cleanSlug}/claim`,
          workspaceUrl: "https://marineworld.city/login",
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.warn("[getReservedCompanyBySlug] lookup error:", err);
  }

  return null;
}

/**
 * Subscribe to all reserved companies (used in Admin / Studio)
 */
export function subscribeReservedCompanies(
  callback: (companies: ReservedCompanyRecord[]) => void
): Unsubscribe {
  const collRef = collection(db, COLL_RESERVED);
  return onSnapshot(
    collRef,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      })) as ReservedCompanyRecord[];
      callback(list);
    },
    (err) => {
      console.warn("[subscribeReservedCompanies] Firestore listener error:", err);
    }
  );
}
