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
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { CompanyEntity, CompanyProfile } from "@/lib/types";

const COLLECTION_NAME = "companies";

const companyDetailsCache = new Map<string, { data: CompanyEntity; ts: number }>();
const inFlightDetailsMap = new Map<string, Promise<CompanyEntity | null>>();
const DETAILS_CACHE_TTL_MS = 30_000;

export function invalidateCompanyDetailsCache(idOrSlug?: string): void {
  if (!idOrSlug) {
    companyDetailsCache.clear();
    inFlightDetailsMap.clear();
    return;
  }
  const clean = idOrSlug.toLowerCase().trim();
  companyDetailsCache.delete(clean);
  inFlightDetailsMap.delete(clean);
}

/**
 * Get a company document by ID
 */
export async function getCompanyById(id: string): Promise<CompanyEntity | null> {
  if (!id) return null;
  const docRef = doc(db, COLLECTION_NAME, id);
  const snapshot = await getDoc(docRef);
  if (snapshot.exists()) {
    const data = snapshot.data();
    const name = data.name || data.displayName || data.brandName || data.legalName || snapshot.id;
    return { id: snapshot.id, ...data, name } as CompanyEntity;
  }
  return null;
}

/**
 * Get a company by slug
 */
export async function getCompanyBySlug(slug: string): Promise<CompanyEntity | null> {
  if (!slug) return null;
  const q = query(collection(db, COLLECTION_NAME), where("slug", "==", slug), limit(1));
  const snapshot = await getDocs(q);
  if (!snapshot.empty) {
    const docSnap = snapshot.docs[0];
    const data = docSnap.data();
    const name = data.name || data.displayName || data.brandName || data.legalName || slug;
    return { id: docSnap.id, ...data, name } as CompanyEntity;
  }
  return null;
}

/**
 * Get a company with its full details including subcollections:
 * products, services, offerings, contacts package, and members.
 */
export async function getCompanyWithFullDetails(
  idOrSlug: string,
  onFastResolved?: (fastCompany: CompanyEntity) => void
): Promise<CompanyEntity | null> {
  if (!idOrSlug) return null;
  const cacheKey = idOrSlug.toLowerCase().trim();

  const cached = companyDetailsCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < DETAILS_CACHE_TTL_MS) {
    if (onFastResolved) onFastResolved(cached.data);
    return cached.data;
  }

  const existingFlight = inFlightDetailsMap.get(cacheKey);
  if (existingFlight) {
    return existingFlight.then((res) => {
      if (res && onFastResolved) onFastResolved(res);
      return res;
    });
  }

  const loadPromise = (async (): Promise<CompanyEntity | null> => {
    // 1. Resolve company document by ID and slug in parallel for minimum latency
    const [byId, bySlug] = await Promise.all([
      getCompanyById(idOrSlug).catch(() => null),
      getCompanyBySlug(idOrSlug).catch(() => null),
    ]);
    const comp: CompanyEntity | null = byId || bySlug;
    if (!comp) return null;
    if (!comp.name) {
      comp.name = comp.displayName || (comp as any).brandName || comp.legalName || comp.id;
    }

    // Immediately notify caller with root document so UI & images render right away
    if (onFastResolved) {
      try {
        onFastResolved(comp);
      } catch {}
    }

    const compId = comp.id;

    // 2. Fetch subcollections in parallel and merge media-preservingly so neither root offerings nor subcollection items/images are ever missed
    try {
      const [productsSnap, servicesSnap, offeringsSnap, contactsDoc] = await Promise.all([
        getDocs(collection(db, COLLECTION_NAME, compId, "products")).catch(() => null),
        getDocs(collection(db, COLLECTION_NAME, compId, "services")).catch(() => null),
        getDocs(collection(db, COLLECTION_NAME, compId, "offerings")).catch(() => null),
        getDoc(doc(db, COLLECTION_NAME, compId, "contacts", "package")).catch(() => null),
      ]);

      const mergeMediaFields = (prev: any, next: any) => {
        if (!prev) return next;
        if (!next) return prev;
        const pickArr = (a: any, b: any) =>
          Array.isArray(b) && b.length >= (Array.isArray(a) ? a.length : 0) && b.length > 0
            ? b
            : Array.isArray(a) && a.length > 0
            ? a
            : b || a;
        const cover = next.coverImage || prev.coverImage;
        return {
          ...prev,
          ...next,
          coverImage: cover,
          primaryImage: next.primaryImage || prev.primaryImage || cover,
          imageUrl: next.imageUrl || prev.imageUrl || cover,
          media: pickArr(prev.media, next.media),
          mediaReferences: pickArr(prev.mediaReferences, next.mediaReferences),
          images: pickArr(prev.images, next.images),
          gallery: pickArr(prev.gallery, next.gallery),
          sortOrder: next.sortOrder ?? prev.sortOrder,
        };
      };

      const productsMap = new Map<string, any>();
      // 1. Prioritize root document embedded offerings which contain complete uploaded media assets
      if (Array.isArray((comp as any).offerings)) {
        (comp as any).offerings.forEach((o: any) => {
          if (o?.id) productsMap.set(o.id, o);
        });
      }
      // 2. Merge root document embedded products
      if (Array.isArray(comp.products)) {
        comp.products.forEach((p: any) => {
          if (p?.id) {
            productsMap.set(p.id, mergeMediaFields(productsMap.get(p.id), p));
          }
        });
      }
      // 3. Merge products subcollection documents
      if (productsSnap) {
        productsSnap.forEach((d) => {
          productsMap.set(d.id, mergeMediaFields(productsMap.get(d.id), { id: d.id, ...d.data() }));
        });
      }
      // 4. Merge offerings subcollection documents
      if (offeringsSnap) {
        offeringsSnap.forEach((d) => {
          productsMap.set(d.id, mergeMediaFields(productsMap.get(d.id), { id: d.id, ...d.data() }));
        });
      }

      const servicesMap = new Map<string, any>();
      if (Array.isArray(comp.services)) {
        comp.services.forEach((s: any) => s?.id && servicesMap.set(s.id, s));
      }
      if (servicesSnap) {
        servicesSnap.forEach((d) => servicesMap.set(d.id, { id: d.id, ...d.data() }));
      }

      const isRealContactMember = (m: any): boolean => {
        if (!m || typeof m !== "object") return false;
        const name = String(m.name || "").trim();
        const lower = name.toLowerCase();
        const id = String(m.id || "").trim();
        return Boolean(
          name &&
            lower !== "team member" &&
            lower !== "untitled representative" &&
            lower !== "name not provided" &&
            !id.startsWith("usr-")
        );
      };

      const teamMembersMap = new Map<string, any>();

      if (contactsDoc && contactsDoc.exists()) {
        const cData = contactsDoc.data();
        if (cData.generalContacts) {
          (comp as any).contacts = { ...((comp as any).contacts || {}), ...cData.generalContacts };
          if (cData.generalContacts.phoneHq && !comp.phone) comp.phone = cData.generalContacts.phoneHq;
          if (cData.generalContacts.officialEmail && !comp.officialEmail) comp.officialEmail = cData.generalContacts.officialEmail;
          if (cData.generalContacts.officialWebsite && !comp.website) comp.website = cData.generalContacts.officialWebsite;
          if (cData.generalContacts.address && !comp.address) comp.address = cData.generalContacts.address;
        }
        if (Array.isArray(cData.teamMembers)) {
          cData.teamMembers.forEach((tm: any) => {
            if (!isRealContactMember(tm)) return;
            const key = `${String(tm.name || "").toLowerCase().trim()}|${String(tm.email || "").toLowerCase().trim()}`;
            if (!teamMembersMap.has(key)) {
              teamMembersMap.set(key, tm);
            }
          });
        }
      } else if (Array.isArray((comp as any).teamMembers)) {
        (comp as any).teamMembers.forEach((m: any) => {
          if (!isRealContactMember(m)) return;
          const key = `${String(m.name || "").toLowerCase().trim()}|${String(m.email || "").toLowerCase().trim()}`;
          if (!teamMembersMap.has(key)) {
            teamMembersMap.set(key, m);
          }
        });
      }

      const finalOfferings = Array.from(productsMap.values());
      comp.products = finalOfferings;
      comp.services = Array.from(servicesMap.values());
      (comp as any).teamMembers = Array.from(teamMembersMap.values());
      comp.offerings = finalOfferings;
    } catch (err) {
      console.warn("[companyService] Error hydrating full details:", err);
    }

    const now = Date.now();
    companyDetailsCache.set(cacheKey, { data: comp, ts: now });
    if (comp.id) companyDetailsCache.set(comp.id.toLowerCase(), { data: comp, ts: now });
    if (comp.slug) companyDetailsCache.set(comp.slug.toLowerCase(), { data: comp, ts: now });

    return comp;
  })();

  inFlightDetailsMap.set(cacheKey, loadPromise);
  loadPromise.finally(() => {
    inFlightDetailsMap.delete(cacheKey);
  });

  return loadPromise;
}

/**
 * List all companies (or filter by sector / city)
 */
export async function listCompanies(options?: {
  sectorId?: string;
  sectorCityId?: string;
  presenceTier?: string;
  limitCount?: number;
}): Promise<CompanyEntity[]> {
  const collRef = collection(db, COLLECTION_NAME);
  const constraints: any[] = [];

  if (options?.sectorId) {
    constraints.push(where("sectorId", "==", options.sectorId));
  }
  if (options?.sectorCityId) {
    constraints.push(where("sectorCityIds", "array-contains", options.sectorCityId));
  }
  if (options?.presenceTier) {
    constraints.push(where("presenceTier", "==", options.presenceTier));
  }
  if (options?.limitCount) {
    constraints.push(limit(options.limitCount));
  }

  const queryRef = constraints.length > 0 ? query(collRef, ...constraints) : query(collRef);
  const snapshot = await getDocs(queryRef);
  return snapshot.docs.map((d) => {
    const data = d.data() as Record<string, any>;
    return { ...data, id: d.id } as CompanyEntity;
  });
}

/**
 * Create or overwrite a company document
 */
export async function createCompany(company: Partial<CompanyEntity> & { id: string }): Promise<CompanyEntity> {
  const docRef = doc(db, COLLECTION_NAME, company.id);
  const payload = {
    ...company,
    updatedAt: new Date().toISOString(),
    createdAt: company.createdAt || new Date().toISOString(),
  };
  await setDoc(docRef, payload, { merge: true });
  return payload as CompanyEntity;
}

/**
 * Update company fields partially
 */
export async function updateCompany(id: string, updates: Partial<CompanyEntity>): Promise<void> {
  const docRef = doc(db, COLLECTION_NAME, id);
  await updateDoc(docRef, {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Delete a company document
 */
export async function deleteCompany(id: string): Promise<void> {
  const docRef = doc(db, COLLECTION_NAME, id);
  await deleteDoc(docRef);
}

/**
 * Real-time listener for a company
 */
export function subscribeToCompany(id: string, callback: (company: CompanyEntity | null) => void): Unsubscribe {
  const docRef = doc(db, COLLECTION_NAME, id);
  return onSnapshot(docRef, (snapshot) => {
    if (snapshot.exists()) {
      callback({ id: snapshot.id, ...snapshot.data() } as CompanyEntity);
    } else {
      callback(null);
    }
  });
}

/**
 * Real-time listener for companies in a sector city
 */
export function subscribeToSectorCityCompanies(
  sectorCityId: string,
  callback: (companies: CompanyEntity[]) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION_NAME),
    where("sectorCityIds", "array-contains", sectorCityId)
  );
  return onSnapshot(q, (snapshot) => {
    const companies = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as CompanyEntity));
    callback(companies);
  });
}
