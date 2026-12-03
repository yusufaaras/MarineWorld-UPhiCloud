/**
 * Fast Property Cache for 0ms Instant Synchronous Rendering
 * Eliminates all network/async loading flicker on Sector City pages.
 */

declare global {
  var __MW_FAST_PROPS__: Map<string, any> | undefined;
}

const MEMORY_CACHE: Map<string, any> =
  globalThis.__MW_FAST_PROPS__ || (globalThis.__MW_FAST_PROPS__ = new Map<string, any>());

const CACHE_KEY = "mw_fast_properties_cache_v2";
const CITY_PREFIX = "mw_city_ad_";

export function normalizeCitySlotKey(p: any): string {
  if (!p) return "";
  const raw = String(p.canonicalPropertyKey || p.propertyKey || p.id || "");
  let city = String(p.cityId || p.city || "").toLowerCase().trim();
  let slot = String(p.slotId || "").toLowerCase().trim();

  if (raw) {
    const delimiter = raw.includes("::") ? "::" : raw.includes("__") ? "__" : null;
    if (delimiter) {
      const parts = raw.split(delimiter);
      if (parts.length >= 3) {
        if (!city) city = parts[0].toLowerCase().trim();
        if (!slot) slot = parts[2].toLowerCase().trim();
      } else if (parts.length === 2) {
        if (!city) city = parts[0].toLowerCase().trim();
        if (!slot) slot = parts[1].toLowerCase().trim();
      }
    }
  }

  city = city.replace(/[-_.]/g, "").replace(/\.city$/i, "");
  slot = slot.replace(/[-_.]/g, "");

  if (city && slot) return `${city}::${slot}`;
  return raw.toLowerCase().trim();
}

/** Preload image into browser memory so rendering is 0ms instant */
export function preloadImage(url?: string): void {
  if (!url || typeof window === "undefined") return;
  try {
    const img = new Image();
    img.src = url;
  } catch {}
}

// Pre-hydrate from Storage on bundle load
export function initFastPropertyCache(): void {
  if (typeof window === "undefined") return;

  try {
    // 1. Hydrate from global fast properties cache
    const raw = sessionStorage.getItem(CACHE_KEY) || localStorage.getItem(CACHE_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        list.forEach((item: any) => {
          if (item) {
            const k = normalizeCitySlotKey(item);
            if (k) {
              MEMORY_CACHE.set(k, item);
              if (item.creative?.mediaUrl) preloadImage(item.creative.mediaUrl);
              if (item.creative?.logoUrl) preloadImage(item.creative.logoUrl);
            }
          }
        });
      }
    }

    // 2. Hydrate from any individual city keys in localStorage
    for (let i = 0; i < localStorage.length; i++) {
      const storageKey = localStorage.key(i);
      if (storageKey && storageKey.startsWith(CITY_PREFIX)) {
        try {
          const val = localStorage.getItem(storageKey);
          if (val) {
            const parsed = JSON.parse(val);
            if (parsed) {
              const k = normalizeCitySlotKey(parsed);
              if (k) {
                MEMORY_CACHE.set(k, { ...MEMORY_CACHE.get(k), ...parsed });
                if (parsed.creative?.mediaUrl) preloadImage(parsed.creative.mediaUrl);
                if (parsed.creative?.logoUrl) preloadImage(parsed.creative.logoUrl);
              }
            }
          }
        } catch {}
      }
    }
  } catch (e) {
    console.warn("[FastPropertyCache] Storage hydration fallback:", e);
  }
}

// Auto-run on load
initFastPropertyCache();

export function setFastProperty(prop: any): void {
  if (!prop) return;
  const k = normalizeCitySlotKey(prop);
  if (!k) return;

  const merged = { ...MEMORY_CACHE.get(k), ...prop };
  MEMORY_CACHE.set(k, merged);

  if (merged.creative?.mediaUrl) preloadImage(merged.creative.mediaUrl);
  if (merged.creative?.logoUrl) preloadImage(merged.creative.logoUrl);

  if (typeof window !== "undefined") {
    const cleanCity = String(merged.cityId || merged.city || "").toLowerCase().replace(/[-_.]/g, "").replace(/\.city$/i, "");
    
    // Write per-city dedicated key for instant targeted lookup
    if (cleanCity) {
      try {
        const cityPayload = JSON.stringify(merged);
        localStorage.setItem(`${CITY_PREFIX}${cleanCity}`, cityPayload);
        sessionStorage.setItem(`${CITY_PREFIX}${cleanCity}`, cityPayload);
      } catch {}
    }

    try {
      const allProps = Array.from(MEMORY_CACHE.values());
      const serialized = JSON.stringify(allProps);
      sessionStorage.setItem(CACHE_KEY, serialized);
      localStorage.setItem(CACHE_KEY, serialized);
    } catch (e) {
      try {
        const trimmed = Array.from(MEMORY_CACHE.values()).slice(-10);
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
      } catch {}
    }

    window.dispatchEvent(new Event("mw_live_properties_updated"));
  }
}

export function getFastAllProperties(): any[] {
  initFastPropertyCache();
  return Array.from(MEMORY_CACHE.values());
}

export function getFastPropertiesForCity(cityId: string): any[] {
  initFastPropertyCache();
  if (!cityId) return [];
  const cleanCity = cityId.toLowerCase().replace(/[-_.]/g, "").replace(/\.city$/i, "");

  // Check in-memory cache
  const inMemory = Array.from(MEMORY_CACHE.values()).filter((p: any) => {
    const propCity = (p.cityId || p.city || "").toLowerCase().replace(/[-_.]/g, "").replace(/\.city$/i, "");
    const propKey = (p.canonicalPropertyKey || p.propertyKey || p.id || "").toLowerCase().replace(/[-_.]/g, "").replace(/\.city$/i, "");
    return propCity === cleanCity || propKey.includes(cleanCity) || cleanCity.includes(propCity);
  });

  if (inMemory.length > 0) return inMemory;

  // Fallback to direct city storage item if present
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(`${CITY_PREFIX}${cleanCity}`) || sessionStorage.getItem(`${CITY_PREFIX}${cleanCity}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed) {
          const k = normalizeCitySlotKey(parsed);
          if (k) MEMORY_CACHE.set(k, parsed);
          return [parsed];
        }
      }
    } catch {}
  }

  return [];
}
