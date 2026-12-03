import type { CompanyProfile } from "@/lib/types";
import type { StaffMemberInfo } from "@/components/company/StaffDigitalCardModal";
import { db } from "@/lib/firebase";
import { doc, getDoc, setDoc, onSnapshot } from "firebase/firestore";
import { getCompanyRecordSync, saveInMemoryCompany } from "@/lib/repositories/companyRepository";

export interface CompanyETradeNode {
  id: string;
  title: string;
  description: string;
  url: string;
  badge: string;
  iconType: "ShoppingCart" | "Package" | "ExternalLink" | "Globe" | "Store" | "Briefcase";
  buttonText: string;
}

export interface CompanySocialChannel {
  id: string;
  name: string;
  handle: string;
  url: string;
  colorType?: "linkedin" | "x" | "instagram" | "youtube" | "facebook" | "whatsapp" | "custom";
}

export interface CompanyGeneralContacts {
  officialEmail?: string;
  supportEmail?: string;
  phoneHq?: string;
  phoneOperations?: string;
  phoneStrategic?: string;
  officialWebsite?: string;
  bookingUrl?: string;
  procurementUrl?: string;
  shopUrl?: string;
  address?: string;
}

export interface CompanyContactsPackage {
  companyId: string;
  updatedAt: string;
  generalContacts: CompanyGeneralContacts;
  teamMembers: StaffMemberInfo[];
  eTradeNodes: CompanyETradeNode[];
  socialChannels: CompanySocialChannel[];
}

const UPDATE_EVENT = "mw-company-contacts-updated";

// In-memory runtime cache for reactive UI
const contactsCache = new Map<string, CompanyContactsPackage>();

/**
 * Filter out auto-generated RBAC/session placeholder entries (e.g. "Team Member", "usr-*")
 * and deduplicate representatives by id and identity signature.
 */
export function sanitizeContactTeamMembers(
  rawList: any,
  companyId: string = "company"
): StaffMemberInfo[] {
  if (!Array.isArray(rawList)) return [];
  const result: StaffMemberInfo[] = [];
  const seenIds = new Set<string>();
  const seenSignatures = new Set<string>();

  rawList.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const rawId = String(item.id || "").trim();
    const name = String(item.name || "").trim();
    const lowerName = name.toLowerCase();

    // Exclude auto-generated membership placeholders
    if (
      !name ||
      lowerName === "team member" ||
      lowerName === "untitled representative" ||
      lowerName === "name not provided" ||
      rawId.startsWith("usr-")
    ) {
      return;
    }

    const role = String(item.role || "Representative").trim();
    const email = String(item.email || "").trim();
    const phone = String(item.phone || "").trim();
    const signature = `${lowerName}|${role.toLowerCase()}|${email.toLowerCase()}|${phone.toLowerCase()}`;

    if (seenSignatures.has(signature)) return;
    seenSignatures.add(signature);

    let finalId = rawId || `${companyId}-staff-${idx}-${lowerName.replace(/[^a-z0-9]/g, "")}`;
    if (seenIds.has(finalId)) {
      finalId = `${finalId}-${idx}`;
    }
    seenIds.add(finalId);

    result.push({
      ...item,
      id: finalId,
      name,
      role,
      department: item.department || "Commercial & B2B Solutions",
      email,
      phone,
    });
  });

  return result;
}

export function getDefaultCompanyContacts(company: Partial<CompanyProfile> | { id: string; name?: string; slug?: string }): CompanyContactsPackage {
  const companyId = company.id || "company";
  return {
    companyId,
    updatedAt: new Date().toISOString(),
    generalContacts: {
      officialEmail: (company as any).officialEmail || (company as any).email || "",
      phoneHq: (company as any).officialPhone || (company as any).phone || "",
      officialWebsite: (company as any).websiteUrl || (company as any).website || "",
      address: (company as any).location || (company as any).headquartersCity || "",
    },
    teamMembers: [],
    eTradeNodes: [],
    socialChannels: [],
  };
}

/**
 * Fetch company contacts asynchronously from Firestore
 */
export async function fetchCompanyContactsAsync(
  companyOrId: string | Partial<CompanyProfile>
): Promise<CompanyContactsPackage> {
  const companyId = typeof companyOrId === "string" ? companyOrId : companyOrId.id || "company";
  const fallbackObj = typeof companyOrId === "string" ? { id: companyOrId } : companyOrId;
  const def = getDefaultCompanyContacts(fallbackObj);

  if (!companyId) return def;

  const candidateIds = Array.from(
    new Set([
      companyId,
      typeof companyOrId !== "string" ? companyOrId.slug : null,
      typeof companyOrId !== "string" ? (companyOrId as any).businessId : null,
    ].filter(Boolean) as string[])
  );

  try {
    for (const tid of candidateIds) {
      const docRef = doc(db, "companies", tid, "contacts", "package");
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const rawData = snap.data() as CompanyContactsPackage;
        const data: CompanyContactsPackage = {
          ...def,
          ...rawData,
          companyId: tid,
          teamMembers: sanitizeContactTeamMembers(rawData.teamMembers, tid),
          eTradeNodes: Array.isArray(rawData.eTradeNodes) ? rawData.eTradeNodes : [],
          socialChannels: Array.isArray(rawData.socialChannels) ? rawData.socialChannels : [],
        };
        candidateIds.forEach((id) => contactsCache.set(id, data));
        return data;
      }

      // Check root company doc
      const compDocRef = doc(db, "companies", tid);
      const compSnap = await getDoc(compDocRef);
      if (compSnap.exists()) {
        const compData = compSnap.data();
        if (compData.teamMembers || compData.socialChannels || compData.eTradeNodes || compData.contacts) {
          const assembled: CompanyContactsPackage = {
            companyId: tid,
            updatedAt: compData.updatedAt || new Date().toISOString(),
            generalContacts: compData.contacts || def.generalContacts,
            teamMembers: sanitizeContactTeamMembers(compData.teamMembers, tid),
            eTradeNodes: Array.isArray(compData.eTradeNodes) ? compData.eTradeNodes : def.eTradeNodes,
            socialChannels: Array.isArray(compData.socialChannels) ? compData.socialChannels : def.socialChannels,
          };
          candidateIds.forEach((id) => contactsCache.set(id, assembled));
          return assembled;
        }
      }
    }
  } catch (err) {
    console.warn(`[CompanyContactService] Firestore fetch error for ${companyId}:`, err);
  }

  const cached = contactsCache.get(companyId) || (typeof companyOrId !== "string" && companyOrId.slug ? contactsCache.get(companyOrId.slug) : undefined);
  if (cached) {
    return {
      ...cached,
      teamMembers: sanitizeContactTeamMembers(cached.teamMembers, companyId),
    };
  }
  return def;
}

/**
 * Fetch company contacts from runtime cache or default
 */
export function getCompanyContacts(companyOrId: string | Partial<CompanyProfile>): CompanyContactsPackage {
  const companyId = typeof companyOrId === "string" ? companyOrId : companyOrId.id || "company";
  const slug = typeof companyOrId !== "string" ? companyOrId.slug : undefined;
  
  if (contactsCache.has(companyId)) {
    const cached = contactsCache.get(companyId)!;
    return {
      ...cached,
      teamMembers: sanitizeContactTeamMembers(cached.teamMembers, companyId),
    };
  }
  if (slug && contactsCache.has(slug)) {
    const cached = contactsCache.get(slug)!;
    return {
      ...cached,
      teamMembers: sanitizeContactTeamMembers(cached.teamMembers, slug),
    };
  }

  const fallbackObj = typeof companyOrId === "string" ? { id: companyOrId } : companyOrId;
  const def = getDefaultCompanyContacts(fallbackObj);
  if (typeof companyOrId !== "string" && Array.isArray((companyOrId as any).teamMembers)) {
    def.teamMembers = sanitizeContactTeamMembers((companyOrId as any).teamMembers, companyId);
  }
  contactsCache.set(companyId, def);

  // Trigger async Firestore fetch in background to warm cache
  fetchCompanyContactsAsync(companyOrId).then((data) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(UPDATE_EVENT, {
          detail: { companyId, data },
        })
      );
    }
  }).catch(() => {});

  return def;
}

/**
 * Save contacts for a company directly to Firestore and notify active components
 */
export async function saveCompanyContacts(companyId: string, data: CompanyContactsPackage): Promise<boolean> {
  if (!companyId) return false;

  const sanitizedMembers = sanitizeContactTeamMembers(data.teamMembers, companyId);
  const payload: CompanyContactsPackage = {
    ...data,
    companyId,
    teamMembers: sanitizedMembers,
    eTradeNodes: Array.isArray(data.eTradeNodes) ? data.eTradeNodes : [],
    socialChannels: Array.isArray(data.socialChannels) ? data.socialChannels : [],
    updatedAt: new Date().toISOString(),
  };

  const memComp = getCompanyRecordSync(companyId);
  const targetIds = Array.from(
    new Set(
      [companyId, memComp?.id, memComp?.slug].filter(
        (id): id is string => Boolean(id) && !id.toUpperCase().startsWith("MW-")
      )
    )
  );
  if (targetIds.length === 0) targetIds.push(companyId);

  targetIds.forEach((tid) => contactsCache.set(tid, payload));
  if (memComp) {
    (memComp as any).teamMembers = sanitizedMembers;
    (memComp as any).eTradeNodes = payload.eTradeNodes;
    (memComp as any).socialChannels = payload.socialChannels;
    (memComp as any).contacts = payload.generalContacts;
    saveInMemoryCompany(memComp, false);
  }

  if (typeof window !== "undefined") {
    targetIds.forEach((tid) => {
      window.dispatchEvent(
        new CustomEvent(UPDATE_EVENT, {
          detail: { companyId: tid, data: payload },
        })
      );
    });
  }

  try {
    await Promise.all(
      targetIds.flatMap((tid) => {
        const docRef = doc(db, "companies", tid, "contacts", "package");
        const rootDocRef = doc(db, "companies", tid);
        return [
          setDoc(docRef, { ...payload, companyId: tid }),
          setDoc(
            rootDocRef,
            {
              contacts: payload.generalContacts,
              teamMembers: sanitizedMembers,
              eTradeNodes: payload.eTradeNodes,
              socialChannels: payload.socialChannels,
              updatedAt: payload.updatedAt,
            },
            { merge: true }
          ),
        ];
      })
    );

    return true;
  } catch (err) {
    console.error("[CompanyContactService] Failed to save company contacts to Firestore:", err);
    return false;
  }
}

/**
 * Subscribe to contacts updates for a specific company via Firestore realtime listener
 */
export function subscribeCompanyContacts(companyId: string, callback: (data: CompanyContactsPackage) => void): () => void {
  if (!companyId) return () => {};

  const handleCustomEvent = (e: Event) => {
    const customEvent = e as CustomEvent<{ companyId: string; data: CompanyContactsPackage }>;
    if (customEvent.detail && customEvent.detail.companyId === companyId) {
      callback({
        ...customEvent.detail.data,
        teamMembers: sanitizeContactTeamMembers(customEvent.detail.data.teamMembers, companyId),
      });
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener(UPDATE_EVENT, handleCustomEvent);
  }

  let unsubFirestore: (() => void) | null = null;
  try {
    const docRef = doc(db, "companies", companyId, "contacts", "package");
    unsubFirestore = onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        const rawData = snap.data() as CompanyContactsPackage;
        const data: CompanyContactsPackage = {
          ...rawData,
          teamMembers: sanitizeContactTeamMembers(rawData.teamMembers, companyId),
        };
        contactsCache.set(companyId, data);
        callback(data);
      }
    });
  } catch (e) {
    console.warn(`[CompanyContactService] Firestore onSnapshot failed for ${companyId}:`, e);
  }

  return () => {
    if (typeof window !== "undefined") {
      window.removeEventListener(UPDATE_EVENT, handleCustomEvent);
    }
    if (unsubFirestore) {
      unsubFirestore();
    }
  };
}
