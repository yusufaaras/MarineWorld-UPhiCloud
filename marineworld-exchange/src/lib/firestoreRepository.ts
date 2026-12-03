import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  deleteDoc,
  collection,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import type {
  AppState,
  StockAccount,
  Firm,
  FranchiseArea,
  Ecosystem,
} from "../types";
import { uid, now, norm, ensureUniqueIds } from "./domain";

// Dedicated isolated Firebase storage for Exchange / Franchise Operators
const COLLECTION_NAME = "marineworld_exchange_operator_data";
const DOC_NAME = "current";
const HISTORY_COLLECTION = "marineworld_exchange_operator_history";
export const REPORTS_COLLECTION = "marineworld_exchange_reports";
export const USERS_COLLECTION = "marineworld_exchange_users";
export const INVITE_CODES_COLLECTION = "marineworld_exchange_invite_codes";
export const DEFAULT_EXCHANGE_CODE = "";

export interface StoredExchangeState {
  revision: number;
  data: AppState;
  updatedAt: string;
  savedBy?: string;
  source?: string;
}

export interface ExchangeUploadedReport {
  id: string;
  fileName: string;
  uploadedAt: string;
  uploadedBy: string;
  totalRows: number;
  accountsCount: number;
  firmsCount: number;
  areasCount: number;
  notes?: string;
  accountEmails: string[];
  data: Partial<AppState>;
}

/**
 * Fetch the latest MarineWorld Exchange operator state from dedicated Cloud Firestore collection
 */
export async function fetchExchangeStateFromFirestore(): Promise<{
  revision: number;
  data: AppState;
} | null> {
  try {
    const docRef = doc(db, COLLECTION_NAME, DOC_NAME);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return null;
    }
    const d = snap.data() as StoredExchangeState;
    if (d && d.data) {
      return {
        revision: d.revision || 1,
        data: d.data,
      };
    }
    return null;
  } catch (err) {
    console.warn("[Firestore Exchange] Failed to fetch state from Firestore:", err);
    return null;
  }
}

/**
 * Save MarineWorld Exchange state to Cloud Firestore operator collection.
 */
export async function saveExchangeStateToFirestore(
  data: AppState,
  revisionOrSavedBy: number | string = 1,
  savedByOrNote = "Admin / Field Operator",
  note = "Güncellendi"
): Promise<boolean> {
  try {
    const revision =
      typeof revisionOrSavedBy === "number"
        ? revisionOrSavedBy
        : (data as any).revision || 1;
    const savedBy =
      typeof revisionOrSavedBy === "string"
        ? revisionOrSavedBy
        : savedByOrNote;

    const docRef = doc(db, COLLECTION_NAME, DOC_NAME);
    const payload: StoredExchangeState = {
      revision,
      data,
      updatedAt: new Date().toISOString(),
      savedBy,
      source: "marineworld-exchange-operator",
    };

    const cleanPayload = JSON.parse(JSON.stringify(payload));
    await setDoc(docRef, cleanPayload, { merge: true });

    try {
      const histRef = collection(db, HISTORY_COLLECTION);
      await addDoc(histRef, {
        revision,
        savedBy,
        note,
        accountsCount: data.accounts?.length || 0,
        firmsCount: data.firms?.length || 0,
        areasCount: data.areas?.length || 0,
        createdAt: serverTimestamp(),
      });
    } catch {}

    return true;
  } catch (err) {
    console.error("[Firestore Exchange] Failed to save state to Firestore:", err);
    return false;
  }
}

/**
 * Save an uploaded CSV/Excel report document directly into Firebase
 */
export async function saveUploadedReportToFirestore(
  report: ExchangeUploadedReport
): Promise<boolean> {
  try {
    const cleanReport = JSON.parse(JSON.stringify(report));
    const docRef = doc(db, REPORTS_COLLECTION, report.id);
    await setDoc(docRef, {
      ...cleanReport,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.error("[Firestore Reports] Failed to save report:", err);
    return false;
  }
}

/**
 * Fetch all CSV/Excel reports uploaded to Firebase
 */
export async function fetchUploadedReportsFromFirestore(): Promise<ExchangeUploadedReport[]> {
  try {
    const colRef = collection(db, REPORTS_COLLECTION);
    const q = query(colRef, orderBy("uploadedAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExchangeUploadedReport);
  } catch (err) {
    try {
      const colRef = collection(db, REPORTS_COLLECTION);
      const snap = await getDocs(colRef);
      const items = snap.docs.map((d) => d.data() as ExchangeUploadedReport);
      items.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
      return items;
    } catch {
      return [];
    }
  }
}

/**
 * Delete an uploaded report document from Firebase
 */
export async function deleteUploadedReportFromFirestore(reportId: string): Promise<boolean> {
  try {
    const docRef = doc(db, REPORTS_COLLECTION, reportId);
    await deleteDoc(docRef);
    return true;
  } catch (err) {
    console.error("[Firestore Reports] Failed to delete report:", err);
    return false;
  }
}

/**
 * Real-time listener for Firestore Exchange operator state updates
 */
export function subscribeExchangeStateFromFirestore(
  onUpdate: (state: { revision: number; data: AppState }) => void
): Unsubscribe {
  const docRef = doc(db, COLLECTION_NAME, DOC_NAME);
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const d = snap.data() as StoredExchangeState;
        if (d && d.data) {
          onUpdate({
            revision: d.revision || 1,
            data: d.data,
          });
        }
      }
    },
    (err) => {
      console.warn("[Firestore Exchange] Listener error:", err);
    }
  );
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

/**
 * Save an Exchange operator/admin user to dedicated Cloud Firestore collection
 */
export async function saveExchangeUserToFirestore(user: ExchangeUser): Promise<boolean> {
  try {
    const cleanEmail = (user.email || '').toLowerCase().trim();
    if (!cleanEmail) return false;
    const docRef = doc(db, USERS_COLLECTION, cleanEmail);
    await setDoc(
      docRef,
      {
        ...user,
        email: cleanEmail,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error("[Firestore Users] Failed to save user to Firestore:", err);
    return false;
  }
}

/**
 * Get a single user document from Firestore by email
 */
export async function getExchangeUserFromFirestore(email: string): Promise<ExchangeUser | null> {
  try {
    const cleanEmail = (email || '').toLowerCase().trim();
    if (!cleanEmail) return null;
    const docRef = doc(db, USERS_COLLECTION, cleanEmail);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data() as ExchangeUser;
    }
    return null;
  } catch (err) {
    console.warn("[Firestore Users] Failed to fetch user:", err);
    return null;
  }
}

/**
 * Real-time listener for registered Exchange users
 */
export function subscribeExchangeUsersFromFirestore(
  callback: (users: ExchangeUser[]) => void
): Unsubscribe {
  try {
    const colRef = collection(db, USERS_COLLECTION);
    return onSnapshot(
      colRef,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ExchangeUser);
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        callback(list);
      },
      (err) => {
        console.warn("[Firestore Users] Listener error:", err);
        callback([]);
      }
    );
  } catch {
    callback([]);
    return () => {};
  }
}

/**
 * Fetch all registered users from dedicated Cloud Firestore collection
 */
export async function fetchExchangeUsersFromFirestore(): Promise<ExchangeUser[]> {
  try {
    const colRef = collection(db, USERS_COLLECTION);
    const snap = await getDocs(colRef);
    return snap.docs.map((d) => d.data() as ExchangeUser);
  } catch (err) {
    console.warn("[Firestore Users] Failed to fetch users from Firestore:", err);
    return [];
  }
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

/**
 * Save / Create a single-use authorization code in dedicated Cloud Firestore collection
 */
export async function saveExchangeInviteCodeToFirestore(
  invite: ExchangeInviteCode
): Promise<boolean> {
  try {
    const cleanCode = (invite.code || '').trim().toUpperCase();
    if (!cleanCode) return false;
    const docRef = doc(db, INVITE_CODES_COLLECTION, cleanCode);
    await setDoc(
      docRef,
      {
        ...invite,
        code: cleanCode,
        used: Boolean(invite.used),
        createdAt: invite.createdAt || new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error("[Firestore InviteCodes] Failed to save code:", err);
    return false;
  }
}

/**
 * Fetch all single-use authorization codes from Cloud Firestore
 */
export async function fetchExchangeInviteCodesFromFirestore(): Promise<ExchangeInviteCode[]> {
  try {
    const colRef = collection(db, INVITE_CODES_COLLECTION);
    const snap = await getDocs(colRef);
    const list = snap.docs.map((d) => d.data() as ExchangeInviteCode);
    list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return list;
  } catch (err) {
    console.warn("[Firestore InviteCodes] Failed to fetch invite codes:", err);
    return [];
  }
}

/**
 * Mark a single-use code as used in Cloud Firestore so it can never be used again
 */
export async function markExchangeInviteCodeUsedInFirestore(
  code: string,
  usedByEmail: string
): Promise<boolean> {
  try {
    const cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode) return false;
    const docRef = doc(db, INVITE_CODES_COLLECTION, cleanCode);
    await setDoc(
      docRef,
      {
        used: true,
        usedAt: new Date().toISOString(),
        usedBy: (usedByEmail || '').toLowerCase().trim(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error("[Firestore InviteCodes] Failed to mark code used:", err);
    return false;
  }
}

/**
 * Delete a user document from dedicated Cloud Firestore collection
 */
export async function deleteExchangeUserFromFirestore(email: string): Promise<boolean> {
  try {
    const cleanEmail = (email || '').toLowerCase().trim();
    if (!cleanEmail) return false;
    const docRef = doc(db, USERS_COLLECTION, cleanEmail);
    await deleteDoc(docRef);
    return true;
  } catch (err) {
    console.error("[Firestore Users] Failed to delete user:", err);
    return false;
  }
}

/**
 * Delete / revoke a single-use code from Cloud Firestore
 */
export async function deleteExchangeInviteCodeFromFirestore(
  code: string
): Promise<boolean> {
  try {
    const cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode) return false;
    const docRef = doc(db, INVITE_CODES_COLLECTION, cleanCode);
    await deleteDoc(docRef);
    return true;
  } catch (err) {
    console.error("[Firestore InviteCodes] Failed to delete code:", err);
    return false;
  }
}

/**
 * Strictly verify a single-use invite code in Cloud Firestore.
 * Must exist in marineworld_exchange_invite_codes and must NOT be used!
 */
export async function verifyExchangeInviteCodeInFirestore(
  code: string
): Promise<{ valid: boolean; role?: string; reason?: string }> {
  try {
    const cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode) {
      return { valid: false, reason: 'Kayıt kodu boş bırakılamaz.' };
    }
    const docRef = doc(db, INVITE_CODES_COLLECTION, cleanCode);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return {
        valid: false,
        reason: 'Bu yetki kayıt kodu sistemde bulunamadı. Yalnızca admin panelinde oluşturulan geçerli kodlarla kayıt olunabilir.',
      };
    }
    const data = snap.data() as ExchangeInviteCode;
    if (data.used) {
      return {
        valid: false,
        reason: `Bu tek kullanımlık yetki kodu (${cleanCode}) daha önce ${data.usedBy || 'başka bir kullanıcı'} tarafından kullanılmıştır. Tekrar kullanılamaz.`,
      };
    }
    return {
      valid: true,
      role: data.role || 'operations',
    };
  } catch (err) {
    console.warn('[Firestore InviteCodes] Verification error:', err);
    return {
      valid: false,
      reason: 'Yetki kodu doğrulanamadı. Lütfen geçerli bir kod girin.',
    };
  }
}




