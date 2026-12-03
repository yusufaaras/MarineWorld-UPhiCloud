import type { UserPlanRecord, UserInvoiceRecord } from "@/lib/types";
import { getPersistenceMode } from "./persistenceMode";
import { db } from "@/lib/firebase";
import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
} from "firebase/firestore";

/**
 * Stage 4 — User_Plans & User_Invoices Repository
 * Manages confirmed user plan purchases and immutable audit invoices in Firestore + LocalStorage.
 * - Firestore Collection: User_Plans/{companyId}
 * - Firestore Collection: User_Invoices/{invoiceId}
 */

const userPlansStore = new Map<string, UserPlanRecord>();
const userInvoicesStore = new Map<string, UserInvoiceRecord>();

// Helper for LocalStorage Persistence
const isBrowser = typeof window !== "undefined" && typeof window.localStorage !== "undefined";

function loadPlanFromLocalStorage(companyId: string): UserPlanRecord | null {
  if (!isBrowser || !companyId) return null;
  try {
    const raw = localStorage.getItem(`mw_user_plan_${companyId.toLowerCase()}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.companyId) {
        userPlansStore.set(companyId.toLowerCase(), parsed);
        return parsed;
      }
    }
  } catch {}
  return null;
}

function savePlanToLocalStorage(plan: UserPlanRecord) {
  if (!isBrowser || !plan.companyId) return;
  try {
    localStorage.setItem(`mw_user_plan_${plan.companyId.toLowerCase()}`, JSON.stringify(plan));
  } catch {}
}

function loadInvoicesFromLocalStorage(companyId: string): UserInvoiceRecord[] {
  if (!isBrowser || !companyId) return [];
  try {
    const raw = localStorage.getItem(`mw_user_invoices_${companyId.toLowerCase()}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((inv) => userInvoicesStore.set(inv.id, inv));
        return parsed;
      }
    }
  } catch {}
  return [];
}

function saveInvoicesToLocalStorage(companyId: string, invoices: UserInvoiceRecord[]) {
  if (!isBrowser || !companyId) return;
  try {
    localStorage.setItem(`mw_user_invoices_${companyId.toLowerCase()}`, JSON.stringify(invoices));
  } catch {}
}

function cleanFirestoreData(obj: any): any {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== "object") return obj;
  if (obj instanceof Date) return obj.toISOString();
  if (Array.isArray(obj)) {
    return obj
      .filter((item) => item !== undefined)
      .map((item) => cleanFirestoreData(item));
  }
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined && typeof val !== "function") {
      clean[key] = cleanFirestoreData(val);
    }
  }
  return clean;
}

async function withTimeout<T>(promise: Promise<T>, ms: number = 8000): Promise<T> {
  let timer: any;
  const timeoutPromise = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Firestore operation timeout")), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Saves or updates a confirmed UserPlan in the User_Plans table and localStorage.
 */
export async function saveUserPlan(plan: UserPlanRecord): Promise<UserPlanRecord> {
  if (!plan.companyId) {
    throw new Error("Cannot save UserPlan without companyId");
  }

  const key = plan.companyId.toLowerCase();
  userPlansStore.set(key, { ...plan });
  savePlanToLocalStorage(plan);

  if (getPersistenceMode() === "FIRESTORE") {
    // Non-blocking write to avoid delaying live activation UI
    withTimeout(
      setDoc(
        doc(db, "User_Plans", plan.companyId),
        cleanFirestoreData(plan),
        { merge: true }
      ),
      10000
    ).catch((err) => {
      console.warn("[UserPlanRepo] Firestore saveUserPlan fallback:", err);
    });
  }

  return plan;
}

/**
 * Retrieves the active UserPlan for a given company.
 */
export async function getUserPlan(companyId: string): Promise<UserPlanRecord | null> {
  if (!companyId) return null;
  const key = companyId.toLowerCase();

  // 1. Check in-memory store
  if (userPlansStore.has(key)) {
    return userPlansStore.get(key)!;
  }

  // 2. Check localStorage
  const localPlan = loadPlanFromLocalStorage(companyId);
  if (localPlan) {
    userPlansStore.set(key, localPlan);
  }

  // 3. Check Firestore
  if (getPersistenceMode() === "FIRESTORE") {
    try {
      const snap = await withTimeout(
        getDoc(doc(db, "User_Plans", companyId)),
        8000
      );
      if (snap && snap.exists()) {
        const data = snap.data() as UserPlanRecord;
        userPlansStore.set(key, data);
        savePlanToLocalStorage(data);
        return data;
      }
    } catch (err) {
      console.warn("[UserPlanRepo] Firestore getUserPlan fallback:", err);
    }
  }

  return userPlansStore.get(key) || localPlan || null;
}

/**
 * Synchronously retrieves UserPlan from in-memory cache or localStorage.
 */
export function getUserPlanSync(companyId: string): UserPlanRecord | null {
  if (!companyId) return null;
  const key = companyId.toLowerCase();
  if (userPlansStore.has(key)) {
    return userPlansStore.get(key)!;
  }
  return loadPlanFromLocalStorage(companyId);
}

/**
 * Saves an immutable invoice record to the User_Invoices collection and localStorage.
 */
export async function saveUserInvoice(invoice: UserInvoiceRecord): Promise<UserInvoiceRecord> {
  if (!invoice.id || !invoice.companyId) {
    throw new Error("Cannot save invoice without valid ID and companyId");
  }

  userInvoicesStore.set(invoice.id, { ...invoice });
  const currentLocal = loadInvoicesFromLocalStorage(invoice.companyId);
  const exists = currentLocal.some((x) => x.id === invoice.id);
  const updatedList = exists
    ? currentLocal.map((x) => (x.id === invoice.id ? invoice : x))
    : [invoice, ...currentLocal];
  saveInvoicesToLocalStorage(invoice.companyId, updatedList);

  if (getPersistenceMode() === "FIRESTORE") {
    // Non-blocking write
    withTimeout(
      setDoc(
        doc(db, "User_Invoices", invoice.id),
        cleanFirestoreData(invoice),
        { merge: true }
      ),
      10000
    ).catch((err) => {
      console.warn("[UserPlanRepo] Firestore saveUserInvoice fallback:", err);
    });
  }

  return invoice;
}

/**
 * Retrieves all invoices for a company and/or user email, sorted newest first.
 */
export async function getUserInvoices(companyId: string, userEmail?: string): Promise<UserInvoiceRecord[]> {
  if (!companyId && !userEmail) return [];

  const invoiceMap = new Map<string, UserInvoiceRecord>();

  // 1. Check local storage for companyId
  if (companyId) {
    const localInvoices = loadInvoicesFromLocalStorage(companyId);
    localInvoices.forEach((inv) => invoiceMap.set(inv.id, inv));
  }

  // 2. Scan all localStorage mw_user_invoices_* keys in browser
  if (isBrowser) {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("mw_user_invoices_")) {
          const raw = localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              parsed.forEach((inv: UserInvoiceRecord) => {
                if (
                  (companyId && inv.companyId?.toLowerCase() === companyId.toLowerCase()) ||
                  (userEmail && inv.userEmail?.toLowerCase() === userEmail.toLowerCase())
                ) {
                  invoiceMap.set(inv.id, inv);
                  userInvoicesStore.set(inv.id, inv);
                }
              });
            }
          }
        }
      }
    } catch {}
  }

  // 3. Query Firestore User_Invoices collection by companyId and/or userEmail
  if (getPersistenceMode() === "FIRESTORE") {
    try {
      const queries: Promise<any>[] = [];

      if (companyId) {
        queries.push(
          withTimeout(
            getDocs(query(collection(db, "User_Invoices"), where("companyId", "==", companyId))),
            8000
          )
        );
      }
      if (userEmail) {
        queries.push(
          withTimeout(
            getDocs(query(collection(db, "User_Invoices"), where("userEmail", "==", userEmail.toLowerCase()))),
            8000
          )
        );
      }

      const snapshots = await Promise.all(queries);
      snapshots.forEach((snap) => {
        if (snap && !snap.empty) {
          snap.forEach((docSnap: any) => {
            const item = docSnap.data() as UserInvoiceRecord;
            invoiceMap.set(item.id, item);
            userInvoicesStore.set(item.id, item);
          });
        }
      });
    } catch (err) {
      console.warn("[UserPlanRepo] Firestore getUserInvoices fallback:", err);
    }
  }

  // 4. Also check in-memory store
  Array.from(userInvoicesStore.values()).forEach((inv) => {
    if (
      (companyId && inv.companyId?.toLowerCase() === companyId.toLowerCase()) ||
      (userEmail && inv.userEmail?.toLowerCase() === userEmail.toLowerCase())
    ) {
      invoiceMap.set(inv.id, inv);
    }
  });

  // 5. If no invoices exist yet but an active paid UserPlanRecord exists, materialize the invoice
  if (invoiceMap.size === 0 && companyId) {
    const planRec = getUserPlanSync(companyId);
    if (planRec && planRec.isPaid && planRec.status === "ACTIVE" && planRec.planCode !== "FREE") {
      const synthesizedInvoice: UserInvoiceRecord = {
        id: `inv-${Date.now()}-${planRec.paymentReference || "confirmed"}`,
        invoiceNumber: `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        userId: planRec.userId || companyId,
        userEmail: planRec.userEmail || userEmail,
        companyId: planRec.companyId,
        companyName: planRec.companyName || companyId,
        businessId: planRec.businessId,
        planCode: planRec.planCode,
        planName: planRec.planName || planRec.planCode,
        billingCycle: planRec.billingCycle || "MONTHLY",
        amount: planRec.amount || 299,
        currency: planRec.currency || "USD",
        status: "PAID",
        paymentMethod: planRec.paymentMethod || "STRIPE",
        paymentReference: planRec.paymentReference || "CONFIRMED_STRIPE_PAYMENT",
        paidAt: planRec.purchasedAt || planRec.currentPeriodStart || new Date().toISOString(),
        currentPeriodStart: planRec.currentPeriodStart || new Date().toISOString(),
        currentPeriodEnd: planRec.currentPeriodEnd || new Date(Date.now() + 30 * 86400000).toISOString(),
        createdAt: planRec.purchasedAt || new Date().toISOString(),
      };
      await saveUserInvoice(synthesizedInvoice);
      invoiceMap.set(synthesizedInvoice.id, synthesizedInvoice);
    }
  }

  const result = Array.from(invoiceMap.values());
  result.sort((a, b) => new Date(b.paidAt || b.createdAt).getTime() - new Date(a.paidAt || a.createdAt).getTime());

  if (companyId && result.length > 0) {
    saveInvoicesToLocalStorage(companyId, result);
  }

  return result;
}

/**
 * Synchronous retrieval of invoices from memory or localStorage.
 */
export function getUserInvoicesSync(companyId: string, userEmail?: string): UserInvoiceRecord[] {
  if (!companyId && !userEmail) return [];

  const invoiceMap = new Map<string, UserInvoiceRecord>();

  if (companyId) {
    const localList = loadInvoicesFromLocalStorage(companyId);
    localList.forEach((inv) => invoiceMap.set(inv.id, inv));
  }

  if (isBrowser) {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("mw_user_invoices_")) {
          const raw = localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              parsed.forEach((inv: UserInvoiceRecord) => {
                if (
                  (companyId && inv.companyId?.toLowerCase() === companyId.toLowerCase()) ||
                  (userEmail && inv.userEmail?.toLowerCase() === userEmail.toLowerCase())
                ) {
                  invoiceMap.set(inv.id, inv);
                }
              });
            }
          }
        }
      }
    } catch {}
  }

  Array.from(userInvoicesStore.values()).forEach((inv) => {
    if (
      (companyId && inv.companyId?.toLowerCase() === companyId.toLowerCase()) ||
      (userEmail && inv.userEmail?.toLowerCase() === userEmail.toLowerCase())
    ) {
      invoiceMap.set(inv.id, inv);
    }
  });

  // If no invoices exist yet but an active paid UserPlanRecord exists, materialize the invoice synchronously
  if (invoiceMap.size === 0 && companyId) {
    const planRec = getUserPlanSync(companyId);
    if (planRec && planRec.isPaid && planRec.status === "ACTIVE" && planRec.planCode !== "FREE") {
      const synthesizedInvoice: UserInvoiceRecord = {
        id: `inv-${Date.now()}-${planRec.paymentReference || "confirmed"}`,
        invoiceNumber: `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        userId: planRec.userId || companyId,
        userEmail: planRec.userEmail || userEmail,
        companyId: planRec.companyId,
        companyName: planRec.companyName || companyId,
        businessId: planRec.businessId,
        planCode: planRec.planCode,
        planName: planRec.planName || planRec.planCode,
        billingCycle: planRec.billingCycle || "MONTHLY",
        amount: planRec.amount || 299,
        currency: planRec.currency || "USD",
        status: "PAID",
        paymentMethod: planRec.paymentMethod || "STRIPE",
        paymentReference: planRec.paymentReference || "CONFIRMED_STRIPE_PAYMENT",
        paidAt: planRec.purchasedAt || planRec.currentPeriodStart || new Date().toISOString(),
        currentPeriodStart: planRec.currentPeriodStart || new Date().toISOString(),
        currentPeriodEnd: planRec.currentPeriodEnd || new Date(Date.now() + 30 * 86400000).toISOString(),
        createdAt: planRec.purchasedAt || new Date().toISOString(),
      };
      userInvoicesStore.set(synthesizedInvoice.id, synthesizedInvoice);
      invoiceMap.set(synthesizedInvoice.id, synthesizedInvoice);
      saveInvoicesToLocalStorage(companyId, [synthesizedInvoice]);
    }
  }

  const result = Array.from(invoiceMap.values());
  result.sort((a, b) => new Date(b.paidAt || b.createdAt).getTime() - new Date(a.paidAt || a.createdAt).getTime());
  return result;
}

/**
 * Resolves the authoritative active product/service offering quota for a company
 * across User_Plans, company.planDetails, and company.requestedPlanCode.
 */
export function resolveCompanyOfferingPlanQuota(
  company: any,
  userPlanOverride?: UserPlanRecord | null
): {
  planCode: "FREE" | "STARTER" | "GROWTH" | "ENTERPRISE" | "PLAN_12" | "PLAN_24" | "PLAN_36" | "PLAN_48" | "PLAN_60";
  planName: string;
  maxActiveOfferings: number;
  maxPassiveOfferings: number;
  isDemoOrReserved: boolean;
  shouldEnforceLimit: boolean;
} {
  const isClaimed =
    company?.reservationStatus === "CLAIMED" ||
    company?.isCodeUsed === true ||
    Boolean(company?.claimedAt);

  const isDemoOrReserved =
    !isClaimed &&
    Boolean(
      company?.isReserved === true ||
        company?.reservationStatus === "RESERVED" ||
        company?.isDemo === true ||
        company?.setupEmail ||
        company?.accountType === "RESERVED" ||
        company?.accountType === "DEMO"
    );

  const companyId = company?.id || company?.slug || "";
  const userPlan = userPlanOverride !== undefined ? userPlanOverride : getUserPlanSync(companyId);

  type AnyPlanCode = "FREE" | "STARTER" | "GROWTH" | "ENTERPRISE" | "PLAN_12" | "PLAN_24" | "PLAN_36" | "PLAN_48" | "PLAN_60";
  let planCode: AnyPlanCode = "FREE";

  if (userPlan && userPlan.status === "ACTIVE" && userPlan.isPaid && userPlan.planCode !== "FREE") {
    planCode = (userPlan.planCode as AnyPlanCode) || "FREE";
  } else if (userPlan && userPlan.planCode === "FREE") {
    planCode = "FREE";
  } else if (
    company?.planDetails?.planCode &&
    (company.planDetails.isPaid || isClaimed) &&
    company.planDetails.planCode !== "FREE"
  ) {
    planCode = company.planDetails.planCode;
  } else if (isClaimed && company?.requestedPlanCode && company.requestedPlanCode !== "FREE") {
    planCode = company.requestedPlanCode;
  }

  const planMetaMap: Record<AnyPlanCode, { name: string; limit: number; passiveLimit: number }> = {
    FREE: { name: "Free Initial Activation", limit: 0, passiveLimit: 0 },
    STARTER: { name: "AI-Native Starter", limit: 6, passiveLimit: 30 },
    GROWTH: { name: "AI-Native Growth", limit: 24, passiveLimit: 120 },
    ENTERPRISE: { name: "Enterprise Custom", limit: 500, passiveLimit: 2500 },
    PLAN_12: { name: "Starter 12", limit: 12, passiveLimit: 60 },
    PLAN_24: { name: "Growth 24", limit: 24, passiveLimit: 120 },
    PLAN_36: { name: "Scale 36", limit: 36, passiveLimit: 180 },
    PLAN_48: { name: "Pro 48", limit: 48, passiveLimit: 240 },
    PLAN_60: { name: "Enterprise 60", limit: 60, passiveLimit: 300 },
  };

  const resolved = planMetaMap[planCode] || planMetaMap.FREE;

  const shouldEnforceLimit =
    !isDemoOrReserved &&
    Boolean(
      isClaimed ||
        userPlan ||
        company?.planDetails ||
        company?.requestedPlanCode
    );

  return {
    planCode,
    planName: resolved.name,
    maxActiveOfferings: resolved.limit,
    maxPassiveOfferings: resolved.passiveLimit,
    isDemoOrReserved,
    shouldEnforceLimit,
  };
}
