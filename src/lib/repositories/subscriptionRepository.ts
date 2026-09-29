import type { Subscription, SubscriptionIntent, SubscriptionPaymentRecord } from "@/lib/types";
import { getPersistenceMode } from "./persistenceMode";
import { getFirebaseApp } from "@/lib/auth/firebaseAuth";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
} from "firebase/firestore";

/**
 * Phase 3.1 — Subscription & Subscription Intent Repository
 * Persistence Layer for:
 * - /companies/{companyId}/subscriptions/{subscriptionId}
 * - /companies/{companyId}/subscriptionIntents/{intentId}
 */

const subscriptionStore = new Map<string, Subscription>();
const subscriptionIntentStore = new Map<string, SubscriptionIntent>();

function buildSubKey(companyId: string, subId: string): string {
  return `${companyId.toLowerCase()}:${subId}`;
}

function buildIntentKey(companyId: string, intentId: string): string {
  return `${companyId.toLowerCase()}:${intentId}`;
}

// Canonical development fixture for Argento Marine
const defaultSubscription: Subscription = {
  id: "sub-argento-marine-01",
  companyId: "argento-marine",
  businessId: "MW-BUS-ARGENTO-MARITIME",
  planId: "plan-growth-01",
  planCode: "GROWTH",
  status: "ACTIVE",
  currentPeriodStart: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
  currentPeriodEnd: new Date(Date.now() + 335 * 24 * 60 * 60 * 1000).toISOString(),
  cancelAtPeriodEnd: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

subscriptionStore.set(
  buildSubKey(defaultSubscription.companyId, defaultSubscription.id),
  defaultSubscription
);

export function getInMemorySubscription(
  companyId: string,
  subId: string
): Subscription | undefined {
  return subscriptionStore.get(buildSubKey(companyId, subId));
}

export function saveInMemorySubscription(sub: Subscription): Subscription {
  subscriptionStore.set(buildSubKey(sub.companyId, sub.id), { ...sub });
  return sub;
}

export function clearSubscriptionStore(): void {
  subscriptionStore.clear();
  subscriptionIntentStore.clear();
}

export function resetDefaultSubscriptionStore(): void {
  subscriptionStore.clear();
  subscriptionIntentStore.clear();
  subscriptionStore.set(
    buildSubKey(defaultSubscription.companyId, defaultSubscription.id),
    { ...defaultSubscription }
  );
}

export async function findSubscriptionById(
  companyId: string,
  subscriptionId: string
): Promise<Subscription | null> {
  if (!companyId || !subscriptionId) return null;
  const key = buildSubKey(companyId, subscriptionId);

  if (getPersistenceMode() === "FIRESTORE") {
    try {
      const db = getFirestore(getFirebaseApp());
      const snap = await getDoc(
        doc(db, "companies", companyId, "subscriptions", subscriptionId)
      );
      if (snap.exists()) {
        return snap.data() as Subscription;
      }
      return subscriptionStore.get(key) || null;
    } catch (err) {
      return subscriptionStore.get(key) || null;
    }
  }

  return subscriptionStore.get(key) || null;
}

export function findActiveSubscriptionByCompanyIdSync(
  companyId: string
): Subscription | undefined {
  if (!companyId) return undefined;
  const normId = companyId.toLowerCase();
  for (const [k, sub] of subscriptionStore.entries()) {
    if (k.startsWith(`${normId}:`) && sub.status === "ACTIVE") {
      return sub;
    }
  }
  if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(`mw_active_sub_${normId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.status === "ACTIVE") {
          const key = buildSubKey(parsed.companyId, parsed.id);
          subscriptionStore.set(key, parsed);
          return parsed;
        }
      }
    } catch {}
  }
  return undefined;
}

export async function findActiveSubscriptionByCompanyId(
  companyId: string
): Promise<Subscription | null> {
  if (!companyId) return null;

  const localSync = findActiveSubscriptionByCompanyIdSync(companyId);
  if (localSync) return localSync;

  if (getPersistenceMode() === "FIRESTORE") {
    try {
      const db = getFirestore(getFirebaseApp());
      const subCol = collection(db, "companies", companyId, "subscriptions");
      const snap = await withTimeout(getDocs(subCol), 8000);
      let activeSub: Subscription | null = null;
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Subscription;
        if (data.status === "ACTIVE") {
          activeSub = data;
        }
      });
      if (activeSub) {
        const key = buildSubKey((activeSub as Subscription).companyId, (activeSub as Subscription).id);
        subscriptionStore.set(key, activeSub);
        if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
          try {
            localStorage.setItem(`mw_active_sub_${companyId.toLowerCase()}`, JSON.stringify(activeSub));
          } catch {}
        }
        return activeSub;
      }
    } catch (err) {
      // Fallback to in-memory
    }
  }

  const normId = companyId.toLowerCase();
  for (const [k, sub] of subscriptionStore.entries()) {
    if (k.startsWith(`${normId}:`) && sub.status === "ACTIVE") {
      return sub;
    }
  }
  return null;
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

export async function saveSubscription(
  subscription: Subscription
): Promise<Subscription> {
  const key = buildSubKey(subscription.companyId, subscription.id);
  subscriptionStore.set(key, { ...subscription });

  if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    try {
      localStorage.setItem(`mw_active_sub_${subscription.companyId.toLowerCase()}`, JSON.stringify(subscription));
    } catch {}
  }

  if (getPersistenceMode() === "FIRESTORE") {
    try {
      const db = getFirestore(getFirebaseApp());
      await withTimeout(
        setDoc(
          doc(db, "companies", subscription.companyId, "subscriptions", subscription.id),
          cleanFirestoreData(subscription),
          { merge: true }
        ),
        8000
      );
    } catch (err) {
      console.warn("[SubscriptionRepo] Firestore saveSubscription fallback:", err);
    }
  }

  return subscription;
}

export async function findSubscriptionIntentById(
  companyId: string,
  intentId: string
): Promise<SubscriptionIntent | null> {
  if (!companyId || !intentId) return null;
  const key = buildIntentKey(companyId, intentId);

  if (getPersistenceMode() === "FIRESTORE") {
    try {
      const db = getFirestore(getFirebaseApp());
      const snap = await withTimeout(
        getDoc(
          doc(db, "companies", companyId, "subscriptionIntents", intentId)
        ),
        800
      );
      if (snap && snap.exists()) {
        return snap.data() as SubscriptionIntent;
      }
      return subscriptionIntentStore.get(key) || null;
    } catch (err) {
      return subscriptionIntentStore.get(key) || null;
    }
  }

  return subscriptionIntentStore.get(key) || null;
}

/**
 * Immutable payment ledger entry — one durable record per confirmed charge, kept independent
 * of the mutable Subscription document so a payment can always be audited even after the
 * subscription it funded has since been renewed, upgraded, or downgraded.
 * Storage path: /companies/{companyId}/subscriptionPayments/{paymentReference}
 */
export async function saveSubscriptionPaymentRecord(
  record: SubscriptionPaymentRecord
): Promise<SubscriptionPaymentRecord> {
  if (getPersistenceMode() === "FIRESTORE") {
    try {
      const db = getFirestore(getFirebaseApp());
      await withTimeout(
        setDoc(
          doc(db, "companies", record.companyId, "subscriptionPayments", record.paymentReference),
          cleanFirestoreData(record),
          { merge: true }
        ),
        800
      );
    } catch (err) {
      console.error(
        "[SubscriptionRepo] CRITICAL: failed to persist subscription payment record to Firestore:",
        record.paymentReference,
        err
      );
      // One retry — a confirmed payment must not silently go unrecorded.
      try {
        const db = getFirestore(getFirebaseApp());
        await withTimeout(
          setDoc(
            doc(db, "companies", record.companyId, "subscriptionPayments", record.paymentReference),
            cleanFirestoreData(record),
            { merge: true }
          ),
          800
        );
      } catch (retryErr) {
        console.error(
          "[SubscriptionRepo] CRITICAL: retry failed to persist subscription payment record:",
          record.paymentReference,
          retryErr
        );
      }
    }
  }

  return record;
}

export async function saveSubscriptionIntent(
  intent: SubscriptionIntent
): Promise<SubscriptionIntent> {
  const key = buildIntentKey(intent.companyId, intent.id);
  subscriptionIntentStore.set(key, { ...intent });

  if (getPersistenceMode() === "FIRESTORE") {
    try {
      const db = getFirestore(getFirebaseApp());
      await withTimeout(
        setDoc(
          doc(db, "companies", intent.companyId, "subscriptionIntents", intent.id),
          cleanFirestoreData(intent),
          { merge: true }
        ),
        800
      );
    } catch (err) {
      console.warn("[SubscriptionRepo] Firestore saveSubscriptionIntent fallback:", err);
    }
  }

  return intent;
}
