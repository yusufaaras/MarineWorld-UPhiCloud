import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  onSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { SectorConfig, SectorCity, IndustryDomain } from "@/lib/types";
import { marineSector } from "@/lib/sectors/marine";
import { getMarineDomains, getCityBySlug } from "@/lib/registry";

function mergeCanonicalCitiesWithLive(liveDocs: SectorCity[]): SectorCity[] {
  const canonical = marineSector.explorer?.cities || [];
  const mergedMap = new Map<string, SectorCity>();
  for (const c of canonical) {
    const key = (c.slug || c.id).toLowerCase();
    mergedMap.set(key, c);
  }
  for (const live of liveDocs) {
    const key = (live.slug || live.id || "").toLowerCase();
    if (!key) continue;
    const base = mergedMap.get(key);
    mergedMap.set(key, base ? { ...base, ...live } : live);
  }
  return Array.from(mergedMap.values());
}

function mergeCanonicalDomainsWithLive(liveDocs: IndustryDomain[]): IndustryDomain[] {
  const canonical = getMarineDomains() as unknown as IndustryDomain[];
  const mergedMap = new Map<string, IndustryDomain>();
  for (const d of canonical) {
    mergedMap.set((d.slug || d.id).toLowerCase(), d);
  }
  for (const live of liveDocs) {
    const key = ((live as any).slug || live.id || "").toLowerCase();
    if (!key) continue;
    const base = mergedMap.get(key);
    mergedMap.set(key, base ? { ...base, ...live } : live);
  }
  return Array.from(mergedMap.values());
}

/**
 * -------------------------------------------------------------
 * 1. SECTORS & PLATFORMS
 * Storage path: /platforms/{platformId}, /sectors/{sectorId}
 * -------------------------------------------------------------
 */

export async function getSectorConfig(sectorId: string = "marine"): Promise<SectorConfig | null> {
  try {
    const docRef = doc(db, "sectors", sectorId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as SectorConfig;
      return {
        ...marineSector,
        ...data,
        explorer: {
          ...marineSector.explorer,
          ...(data.explorer || {}),
          cities: mergeCanonicalCitiesWithLive(data.explorer?.cities || []),
        },
      };
    }
  } catch (err) {
    console.warn("[sectorService] Fallback to canonical marineSector:", err);
  }
  return marineSector;
}

export async function saveSectorConfig(sector: SectorConfig): Promise<SectorConfig> {
  const docId = sector.sectorId || (sector as any).id || "marine";
  const docRef = doc(db, "sectors", docId);
  await setDoc(docRef, { ...sector }, { merge: true });
  return sector;
}

export function subscribeToSectorConfig(
  sectorId: string,
  callback: (sector: SectorConfig | null) => void
): Unsubscribe {
  const docRef = doc(db, "sectors", sectorId);
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as SectorConfig;
        callback({
          ...marineSector,
          ...data,
          explorer: {
            ...marineSector.explorer,
            ...(data.explorer || {}),
            cities: mergeCanonicalCitiesWithLive(data.explorer?.cities || []),
          },
        });
      } else {
        callback(marineSector);
      }
    },
    () => {
      callback(marineSector);
    }
  );
}

/**
 * -------------------------------------------------------------
 * 2. INDUSTRY DOMAINS
 * Storage path: /industryDomains/{domainId}
 * -------------------------------------------------------------
 */

export async function listIndustryDomains(): Promise<IndustryDomain[]> {
  try {
    const colRef = collection(db, "industryDomains");
    const snap = await getDocs(colRef);
    const live = snap.docs.map((d) => ({ id: d.id, ...d.data() } as IndustryDomain));
    return mergeCanonicalDomainsWithLive(live);
  } catch {
    return mergeCanonicalDomainsWithLive([]);
  }
}

export async function getIndustryDomainById(domainId: string): Promise<IndustryDomain | null> {
  try {
    const docRef = doc(db, "industryDomains", domainId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as IndustryDomain;
    }
  } catch {}
  const fallback = mergeCanonicalDomainsWithLive([]).find(
    (d) => d.id === domainId || (d as any).slug === domainId
  );
  return fallback || null;
}

export function subscribeToIndustryDomains(
  callback: (domains: IndustryDomain[]) => void
): Unsubscribe {
  const colRef = collection(db, "industryDomains");
  return onSnapshot(
    colRef,
    (snap) => {
      const live = snap.docs.map((d) => ({ id: d.id, ...d.data() } as IndustryDomain));
      callback(mergeCanonicalDomainsWithLive(live));
    },
    () => {
      callback(mergeCanonicalDomainsWithLive([]));
    }
  );
}

/**
 * -------------------------------------------------------------
 * 3. SECTOR CITIES
 * Storage path: /sectorCities/{cityId}
 * -------------------------------------------------------------
 */

export async function listSectorCities(): Promise<SectorCity[]> {
  try {
    const colRef = collection(db, "sectorCities");
    const snap = await getDocs(colRef);
    const live = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SectorCity));
    return mergeCanonicalCitiesWithLive(live);
  } catch {
    return mergeCanonicalCitiesWithLive([]);
  }
}

export async function getSectorCityById(cityId: string): Promise<SectorCity | null> {
  const canonicalFallback = getCityBySlug(marineSector, cityId);
  try {
    const docRef = doc(db, "sectorCities", cityId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const live = { id: snap.id, ...snap.data() } as SectorCity;
      return canonicalFallback ? { ...canonicalFallback, ...live } : live;
    }
    // Try slug query
    const q = query(collection(db, "sectorCities"), where("slug", "==", cityId));
    const qSnap = await getDocs(q);
    if (!qSnap.empty) {
      const live = { id: qSnap.docs[0].id, ...qSnap.docs[0].data() } as SectorCity;
      return canonicalFallback ? { ...canonicalFallback, ...live } : live;
    }
  } catch {}
  return canonicalFallback || null;
}

export async function saveSectorCity(city: SectorCity): Promise<SectorCity> {
  const docRef = doc(db, "sectorCities", city.id);
  await setDoc(docRef, { ...city }, { merge: true });
  return city;
}

export function subscribeToSectorCities(
  callback: (cities: SectorCity[]) => void
): Unsubscribe {
  const colRef = collection(db, "sectorCities");
  return onSnapshot(
    colRef,
    (snap) => {
      const live = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SectorCity));
      callback(mergeCanonicalCitiesWithLive(live));
    },
    () => {
      callback(mergeCanonicalCitiesWithLive([]));
    }
  );
}
