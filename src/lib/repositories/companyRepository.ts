import type { CompanyEntity, CompanyLifecycleStatus } from "@/lib/types";
import { db, cleanFirestorePayload } from "@/lib/firebase";
import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  deleteDoc,
  query,
  where,
  onSnapshot,
} from "firebase/firestore";

/**
 * Pure Firestore Company Repository
 * Data Access & Persistence Layer for /companies/{companyId}
 */

const COLLECTION_NAME = "companies";

// Internal runtime cache populated from Firestore (Zero hardcoded mock data)
const runtimeCompanyCache = new Map<string, CompanyEntity>();
let isListenerActive = false;
const companyCacheListeners = new Set<() => void>();

export function subscribeCompaniesCache(listener: () => void): () => void {
  companyCacheListeners.add(listener);
  return () => {
    companyCacheListeners.delete(listener);
  };
}

let isNotifyCompanyCacheScheduled = false;

function notifyCompanyCacheListeners() {
  if (isNotifyCompanyCacheScheduled) return;
  isNotifyCompanyCacheScheduled = true;
  const run = () => {
    isNotifyCompanyCacheScheduled = false;
    companyCacheListeners.forEach((l) => {
      try {
        l();
      } catch {}
    });
  };
  if (typeof queueMicrotask === "function") {
    queueMicrotask(run);
  } else {
    setTimeout(run, 0);
  }
}

function initCompanyRealtimeCache() {
  if (isListenerActive || typeof window === "undefined") return;
  try {
    const colRef = collection(db, COLLECTION_NAME);
    onSnapshot(
      colRef,
      (snapshot) => {
        let hasMeaningfulChange = false;
        snapshot.docChanges().forEach((change) => {
          const item = { id: change.doc.id, ...change.doc.data() } as CompanyEntity;
          if (change.type === "removed") {
            if (runtimeCompanyCache.has(change.doc.id)) {
              runtimeCompanyCache.delete(change.doc.id);
              hasMeaningfulChange = true;
            }
          } else {
            const existing = runtimeCompanyCache.get(change.doc.id);
            const isSameVersion =
              existing &&
              existing.updatedAt &&
              item.updatedAt &&
              existing.updatedAt === item.updatedAt;
            runtimeCompanyCache.set(change.doc.id, item);
            if (item.slug) runtimeCompanyCache.set(item.slug, item);
            if (item.businessId) runtimeCompanyCache.set(item.businessId, item);
            if (!isSameVersion) {
              hasMeaningfulChange = true;
            }
          }
        });
        if (hasMeaningfulChange) {
          notifyCompanyCacheListeners();
        }
      },
      (error) => {
        if (error.code === "permission-denied") {
          // Unauthenticated visitor: collection listener deferred until authenticated
          isListenerActive = false;
        } else {
          console.debug("[CompanyRepository] Realtime listener note:", error.message);
        }
      }
    );
    isListenerActive = true;
  } catch {
    // Offline or restricted environment fallback
  }
}

initCompanyRealtimeCache();

export function getInMemoryCompany(companyId: string): CompanyEntity | undefined {
  return getCompanyRecordSync(companyId);
}

export function saveInMemoryCompany(company: CompanyEntity, notify: boolean = true): CompanyEntity {
  if (!company) return company;
  const existing = runtimeCompanyCache.get(company.id) || (company.slug ? runtimeCompanyCache.get(company.slug) : undefined);

  // Never allow a compacted localStorage snapshot to overwrite a full Firestore-hydrated record in memory
  if ((company as any).__isCompactLocalCache && existing && !(existing as any).__isCompactLocalCache) {
    return existing;
  }

  runtimeCompanyCache.set(company.id, company);
  if (company.slug) runtimeCompanyCache.set(company.slug, company);
  if (company.businessId) runtimeCompanyCache.set(company.businessId, company);

  // Avoid redundant localStorage JSON.stringify if identical reference or unchanged updatedAt
  const shouldPersistLocal =
    !(company as any).__isCompactLocalCache &&
    (!existing ||
      (existing !== company &&
        (!existing.updatedAt || !company.updatedAt || existing.updatedAt !== company.updatedAt)));

  if (shouldPersistLocal) {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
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

        const compactOfferings = Array.isArray((company as any).offerings)
          ? (company as any).offerings.map((o: any) => {
              if (!o || typeof o !== "object") return o;
              const { okfDocument, groundingSources, ...rest } = o;
              return {
                ...rest,
                media: sanitizeMediaArr(o.media),
                mediaReferences: sanitizeMediaArr(o.mediaReferences),
                images: sanitizeMediaArr(o.images),
                gallery: sanitizeMediaArr(o.gallery),
              };
            })
          : undefined;
        const compactCompany = {
          ...company,
          __isCompactLocalCache: true,
          ...(compactOfferings ? { offerings: compactOfferings } : {}),
        };
        const dataStr = JSON.stringify(compactCompany);
        if (company.slug) window.localStorage.setItem(`mw_comp_${company.slug.toLowerCase()}`, dataStr);
        if (company.id && company.id.toLowerCase() !== company.slug?.toLowerCase()) {
          window.localStorage.setItem(`mw_comp_${company.id.toLowerCase()}`, dataStr);
        }
      }
    } catch {}
  }

  if (notify) {
    notifyCompanyCacheListeners();
  }
  return company;
}

export function getCompanyRecordSync(companyId: string): CompanyEntity | undefined {
  if (!companyId) return undefined;
  const direct = runtimeCompanyCache.get(companyId);
  if (direct) return direct;

  const clean = companyId.toLowerCase().trim();
  const directClean = runtimeCompanyCache.get(clean);
  if (directClean) return directClean;

  // Search case-insensitively in runtime cache
  for (const comp of runtimeCompanyCache.values()) {
    if (
      comp.id?.toLowerCase() === clean ||
      comp.slug?.toLowerCase() === clean ||
      (comp as any).businessId?.toLowerCase() === clean
    ) {
      return comp;
    }
  }

  // Fast localStorage lookup for newly created companies across navigations
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const candidateKeys = [clean];
      if (clean === "ra-powers" || clean === "mw-rapo-2037") {
        candidateKeys.push("ra-powers", "mw-rapo-2037");
      } else if (clean === "sirena-yachts" || clean === "mw-sire-4953") {
        candidateKeys.push("sirena-yachts", "mw-sire-4953");
      }

      for (const k of candidateKeys) {
        const stored = window.localStorage.getItem(`mw_comp_${k}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && (parsed.id || parsed.slug)) {
            runtimeCompanyCache.set(companyId, parsed);
            if (parsed.slug) runtimeCompanyCache.set(parsed.slug, parsed);
            if (parsed.id) runtimeCompanyCache.set(parsed.id, parsed);
            return parsed;
          }
        }
      }
    }
  } catch {}

  return undefined;
}

export function findAllCompaniesSync(): CompanyEntity[] {
  return Array.from(new Set(runtimeCompanyCache.values()));
}

export async function getCompanyRecord(companyId: string): Promise<CompanyEntity | null> {
  if (!companyId) return null;
  const cached = runtimeCompanyCache.get(companyId);
  if (cached && !(cached as any).__isCompactLocalCache) return cached;

  try {
    const docRef = doc(db, COLLECTION_NAME, companyId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const company = { id: snap.id, ...snap.data() } as CompanyEntity;
      saveInMemoryCompany(company);
      return company;
    }

    // Try slug lookup
    const qSlug = query(collection(db, COLLECTION_NAME), where("slug", "==", companyId));
    const slugSnap = await getDocs(qSlug);
    if (!slugSnap.empty) {
      const docData = slugSnap.docs[0];
      const company = { id: docData.id, ...docData.data() } as CompanyEntity;
      saveInMemoryCompany(company);
      return company;
    }

    // Try businessId lookup
    const qBus = query(collection(db, COLLECTION_NAME), where("businessId", "==", companyId));
    const busSnap = await getDocs(qBus);
    if (!busSnap.empty) {
      const docData = busSnap.docs[0];
      const company = { id: docData.id, ...docData.data() } as CompanyEntity;
      saveInMemoryCompany(company);
      return company;
    }

    // Try reserved_companies collection lookup (for demo/pre-configured companies)
    const resRef = doc(db, "reserved_companies", companyId);
    const resSnap = await getDoc(resRef);
    if (resSnap.exists()) {
      const company = { id: resSnap.id, ...resSnap.data() } as CompanyEntity;
      saveInMemoryCompany(company);
      return company;
    }

    const qResSlug = query(collection(db, "reserved_companies"), where("slug", "==", companyId));
    const resSlugSnap = await getDocs(qResSlug);
    if (!resSlugSnap.empty) {
      const docData = resSlugSnap.docs[0];
      const company = { id: docData.id, ...docData.data() } as CompanyEntity;
      saveInMemoryCompany(company);
      return company;
    }
  } catch (err) {
    console.warn(`[CompanyRepository] getCompanyRecord failed for ${companyId}:`, err);
  }

  return null;
}

export async function findAllCompanies(): Promise<CompanyEntity[]> {
  try {
    const colRef = collection(db, COLLECTION_NAME);
    const snap = await getDocs(colRef);
    const results: CompanyEntity[] = [];
    snap.forEach((d) => {
      const comp = { id: d.id, ...d.data() } as CompanyEntity;
      saveInMemoryCompany(comp);
      results.push(comp);
    });
    return results;
  } catch (err) {
    console.warn("[CompanyRepository] findAllCompanies failed:", err);
    return Array.from(new Set(runtimeCompanyCache.values()));
  }
}

export async function findCompanyByEmailOrName(
  email?: string,
  nameOrSlug?: string
): Promise<CompanyEntity | null> {
  const normEmail = email?.trim().toLowerCase();
  const normName = nameOrSlug?.trim().toLowerCase();

  // 1. In-memory check
  for (const comp of runtimeCompanyCache.values()) {
    const cEmail = (comp.email || comp.officialEmail || "").trim().toLowerCase();
    const cName = (comp.legalName || comp.displayName || "").trim().toLowerCase();
    const cSlug = (comp.slug || "").trim().toLowerCase();

    if (normEmail && cEmail === normEmail) return comp;
    if (normName && (cName === normName || cSlug === normName)) return comp;
  }

  // 2. Firestore check
  try {
    if (typeof window !== "undefined") {
      if (normEmail) {
        const qEmail = query(collection(db, COLLECTION_NAME), where("email", "==", normEmail));
        const snap = await getDocs(qEmail);
        if (!snap.empty) {
          const comp = { id: snap.docs[0].id, ...snap.docs[0].data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          return comp;
        }

        const qOfficial = query(collection(db, COLLECTION_NAME), where("officialEmail", "==", normEmail));
        const snapOff = await getDocs(qOfficial);
        if (!snapOff.empty) {
          const comp = { id: snapOff.docs[0].id, ...snapOff.docs[0].data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          return comp;
        }

        const qSetup = query(collection(db, COLLECTION_NAME), where("setupEmail", "==", normEmail));
        const snapSetup = await getDocs(qSetup);
        if (!snapSetup.empty) {
          const comp = { id: snapSetup.docs[0].id, ...snapSetup.docs[0].data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          return comp;
        }

        const qResSetup = query(collection(db, "reserved_companies"), where("setupEmail", "==", normEmail));
        const snapResSetup = await getDocs(qResSetup);
        if (!snapResSetup.empty) {
          const comp = { id: snapResSetup.docs[0].id, ...snapResSetup.docs[0].data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          return comp;
        }

        const qResEmail = query(collection(db, "reserved_companies"), where("email", "==", normEmail));
        const snapResEmail = await getDocs(qResEmail);
        if (!snapResEmail.empty) {
          const comp = { id: snapResEmail.docs[0].id, ...snapResEmail.docs[0].data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          return comp;
        }
      }

      if (normName) {
        const qSlug = query(collection(db, COLLECTION_NAME), where("slug", "==", normName));
        const snapSlug = await getDocs(qSlug);
        if (!snapSlug.empty) {
          const comp = { id: snapSlug.docs[0].id, ...snapSlug.docs[0].data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          return comp;
        }
      }
    }
  } catch (e) {
    console.warn("[CompanyRepository] findCompanyByEmailOrName lookup error:", e);
  }

  return null;
}

function compactOfferingItemForRootDoc(item: any): any {
  if (!item || typeof item !== "object") return item;
  const isCleanUrl = (u: any) =>
    typeof u === "string" && !u.startsWith("data:") && !u.startsWith("blob:") && u.length < 4096;

  const sanitizeMediaList = (arr: any) =>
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

  const { okfDocument: _okf, groundingSources, sourceAttributions: _srcAttr, ...rest } = item;
  const lightSources = Array.isArray(groundingSources)
    ? groundingSources.map((s: any) => {
        if (!s || typeof s !== "object") return s;
        const { base64Data: _b64, extractedText: _ext, rawText: _raw, content: _cnt, pages: _pgs, chunks: _chk, ...sRest } = s;
        return sRest;
      })
    : undefined;

  const cleanTb = rest.technicalBlueprint && typeof rest.technicalBlueprint === "object"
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
    media: sanitizeMediaList(rest.media),
    mediaReferences: sanitizeMediaList(rest.mediaReferences),
    images: sanitizeMediaList(rest.images),
    gallery: sanitizeMediaList(rest.gallery),
    ...(lightSources ? { groundingSources: lightSources } : {}),
    ...(cleanTb ? { technicalBlueprint: cleanTb } : {}),
  };
}

export async function saveCompanyRecord(company: CompanyEntity): Promise<CompanyEntity> {
  const existingInMem = runtimeCompanyCache.get(company.id) || (company.slug ? runtimeCompanyCache.get(company.slug) : undefined);
  const { __isCompactLocalCache: _ignoredCompactFlag, ...cleanCompany } = company as any;

  const payload: CompanyEntity = {
    ...cleanCompany,
    updatedAt: new Date().toISOString(),
    createdAt: company.createdAt || existingInMem?.createdAt || new Date().toISOString(),
  };

  saveInMemoryCompany(payload);

  // Build 1MB-safe Firestore root document payload (full OKF & grounding data live in subcollections)
  const firestoreRootPayload: Record<string, any> = {
    ...payload,
    ...(Array.isArray((payload as any).offerings)
      ? { offerings: (payload as any).offerings.map(compactOfferingItemForRootDoc) }
      : {}),
    ...(Array.isArray(payload.products)
      ? { products: payload.products.map(compactOfferingItemForRootDoc) }
      : {}),
    ...(Array.isArray(payload.services)
      ? { services: payload.services.map(compactOfferingItemForRootDoc) }
      : {}),
  };

  try {
    const docRef = doc(db, COLLECTION_NAME, payload.id);
    await setDoc(docRef, cleanFirestorePayload(firestoreRootPayload), { merge: true });

    const isStillReserved =
      ((payload as any).isReserved === true || (existingInMem as any)?.isReserved === true) &&
      (payload as any).reservationStatus !== "CLAIMED" &&
      !(payload as any).isCodeUsed;

    if (isStillReserved || (payload as any).reservationStatus) {
      const resDocRef = doc(db, "reserved_companies", payload.id);
      await setDoc(resDocRef, cleanFirestorePayload(firestoreRootPayload), { merge: true });
    }
  } catch (err) {
    console.warn(`[CompanyRepository] saveCompanyRecord failed for ${payload.id}:`, err);
  }

  return payload;
}

export async function queryCompaniesBySectorCity(sectorCityId: string): Promise<CompanyEntity[]> {
  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      where("sectorCityIds", "array-contains", sectorCityId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CompanyEntity));
  } catch (err) {
    console.warn(`[CompanyRepository] queryCompaniesBySectorCity failed for ${sectorCityId}:`, err);
    return Array.from(new Set(runtimeCompanyCache.values())).filter(
      (c) => c.sectorCityIds?.includes(sectorCityId) || c.primarySectorCityId === sectorCityId
    );
  }
}

export async function queryCompaniesByPresenceTier(tier: string): Promise<CompanyEntity[]> {
  try {
    const q = query(collection(db, COLLECTION_NAME), where("presenceTier", "==", tier));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CompanyEntity));
  } catch (err) {
    console.warn(`[CompanyRepository] queryCompaniesByPresenceTier failed for ${tier}:`, err);
    return Array.from(new Set(runtimeCompanyCache.values())).filter(
      (c) => c.presenceTier === tier
    );
  }
}

export async function updateCompanyLifecycleStatus(
  companyId: string,
  lifecycleStatus: CompanyLifecycleStatus,
  status: "ACTIVE" | "INACTIVE" | "PENDING" | "SUSPENDED" | "DEACTIVATED" | string,
  activatedAt?: string,
  deactivatedAt?: string
): Promise<CompanyEntity | null> {

  const now = new Date().toISOString();
  const updateData: Record<string, any> = {
    lifecycleStatus,
    status,
    updatedAt: now,
  };
  if (activatedAt !== undefined) updateData.activatedAt = activatedAt;
  else if (lifecycleStatus === "ACTIVE") updateData.activatedAt = now;

  if (deactivatedAt !== undefined) updateData.deactivatedAt = deactivatedAt;
  else if (lifecycleStatus === "DEACTIVATED") updateData.deactivatedAt = now;

  try {
    const docRef = doc(db, COLLECTION_NAME, companyId);
    await setDoc(docRef, updateData, { merge: true });
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const comp = { id: snap.id, ...snap.data() } as CompanyEntity;
      saveInMemoryCompany(comp);
      return comp;
    }
  } catch (err) {
    console.warn(`[CompanyRepository] updateCompanyLifecycleStatus failed for ${companyId}:`, err);
  }

  const existing = runtimeCompanyCache.get(companyId);
  if (existing) {
    Object.assign(existing, updateData);
    return existing;
  }
  return null;
}

export function updateCompanyBillingConfig(
  companyId: string,
  billingConfig: {
    cloudBillingAccountId?: string;
    cloudBillingOrganizationId?: string;
    cloudBillingContact?: string;
    googleMarketplaceEnabled?: boolean;
    stripeCustomerId?: string;
  }
): CompanyEntity | undefined {
  const existing = runtimeCompanyCache.get(companyId);
  if (existing) {
    Object.assign(existing, billingConfig, { updatedAt: new Date().toISOString() });
    saveCompanyRecord(existing);
  }
  return existing;
}

export async function deleteCompanyRecord(companyId: string): Promise<boolean> {
  runtimeCompanyCache.delete(companyId);
  try {
    const docRef = doc(db, COLLECTION_NAME, companyId);
    await deleteDoc(docRef);
    return true;
  } catch (err) {
    console.warn(`[CompanyRepository] deleteCompanyRecord failed for ${companyId}:`, err);
    return false;
  }
}

export function findCompaniesByOwnerOrEmailSync(
  ownerId?: string,
  email?: string
): CompanyEntity[] {
  const normEmail = email?.trim().toLowerCase();
  const normOwner = ownerId?.trim().toLowerCase();
  const results: CompanyEntity[] = [];
  const seenIds = new Set<string>();

  if (normOwner) {
    for (const comp of runtimeCompanyCache.values()) {
      const cId = (comp.id || "").toLowerCase();
      const cSlug = (comp.slug || "").toLowerCase();
      if (
        comp.ownerId === ownerId ||
        normOwner === `usr-${cId}` ||
        (cSlug && normOwner === `usr-${cSlug}`)
      ) {
        if (!seenIds.has(comp.id)) {
          seenIds.add(comp.id);
          results.push(comp);
        }
      }
    }
    if (results.length > 0) {
      return results;
    }
  }

  for (const comp of runtimeCompanyCache.values()) {
    const cEmail = (comp.email || comp.officialEmail || "").trim().toLowerCase();
    if ((ownerId && comp.ownerId === ownerId) || (normEmail && cEmail === normEmail)) {
      if (!seenIds.has(comp.id)) {
        seenIds.add(comp.id);
        results.push(comp);
      }
    }
  }
  return results;
}

export async function findCompaniesByOwnerOrEmail(
  ownerId?: string,
  email?: string
): Promise<CompanyEntity[]> {
  const normEmail = email?.trim().toLowerCase();
  const results: CompanyEntity[] = [];
  const seenIds = new Set<string>();

  // 1. Check in-memory runtime cache
  for (const comp of runtimeCompanyCache.values()) {
    const cEmail = (comp.email || comp.officialEmail || "").trim().toLowerCase();
    if ((ownerId && comp.ownerId === ownerId) || (normEmail && cEmail === normEmail)) {
      if (!seenIds.has(comp.id)) {
        seenIds.add(comp.id);
        results.push(comp);
      }
    }
  }

  // 2. Firestore queries
  try {
    if (typeof window !== "undefined") {
      if (ownerId) {
        const qOwner = query(collection(db, COLLECTION_NAME), where("ownerId", "==", ownerId));
        const snapOwner = await getDocs(qOwner);
        snapOwner.forEach((docSnap) => {
          const comp = { id: docSnap.id, ...docSnap.data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          if (!seenIds.has(comp.id)) {
            seenIds.add(comp.id);
            results.push(comp);
          }
        });
      }

      if (normEmail) {
        const qEmail = query(collection(db, COLLECTION_NAME), where("email", "==", normEmail));
        const snapEmail = await getDocs(qEmail);
        snapEmail.forEach((docSnap) => {
          const comp = { id: docSnap.id, ...docSnap.data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          if (!seenIds.has(comp.id)) {
            seenIds.add(comp.id);
            results.push(comp);
          }
        });

        const qOffEmail = query(collection(db, COLLECTION_NAME), where("officialEmail", "==", normEmail));
        const snapOff = await getDocs(qOffEmail);
        snapOff.forEach((docSnap) => {
          const comp = { id: docSnap.id, ...docSnap.data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          if (!seenIds.has(comp.id)) {
            seenIds.add(comp.id);
            results.push(comp);
          }
        });

        const qSetupEmail = query(collection(db, COLLECTION_NAME), where("setupEmail", "==", normEmail));
        const snapSetup = await getDocs(qSetupEmail);
        snapSetup.forEach((docSnap) => {
          const comp = { id: docSnap.id, ...docSnap.data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          if (!seenIds.has(comp.id)) {
            seenIds.add(comp.id);
            results.push(comp);
          }
        });

        const qResSetupEmail = query(collection(db, "reserved_companies"), where("setupEmail", "==", normEmail));
        const snapResSetup = await getDocs(qResSetupEmail);
        snapResSetup.forEach((docSnap) => {
          const comp = { id: docSnap.id, ...docSnap.data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          if (!seenIds.has(comp.id)) {
            seenIds.add(comp.id);
            results.push(comp);
          }
        });

        const qResEmail = query(collection(db, "reserved_companies"), where("email", "==", normEmail));
        const snapResEmail = await getDocs(qResEmail);
        snapResEmail.forEach((docSnap) => {
          const comp = { id: docSnap.id, ...docSnap.data() } as CompanyEntity;
          saveInMemoryCompany(comp);
          if (!seenIds.has(comp.id)) {
            seenIds.add(comp.id);
            results.push(comp);
          }
        });
      }
    }
  } catch (err) {
    console.warn("[CompanyRepository] findCompaniesByOwnerOrEmail query error:", err);
  }

  return results;
}

export function saveCompanyRecordSync(company: CompanyEntity): CompanyEntity {
  saveInMemoryCompany(company);
  saveCompanyRecord(company).catch((err) => {
    console.warn(`[CompanyRepository] Async Firestore save failed for ${company.id}:`, err);
  });
  return company;
}

export const findCompanyById = getCompanyRecord;
export const saveCompany = saveCompanyRecord;
export const updateCompanyLifecycle = updateCompanyLifecycleStatus;
export const getAllCompanyRecords = findAllCompaniesSync;
export function clearInMemoryCompanyStore(): void {
  runtimeCompanyCache.clear();
}

