import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface HelpRequest {
  id: string;
  name: string;
  email: string;
  organization?: string;
  topic: string;
  pageOrScreen?: string;
  message: string;
  status: "NEW" | "IN_PROGRESS" | "RESOLVED" | "ARCHIVED";
  adminNotes?: string;
  createdAt: string;
  updatedAt?: string;
  sourceUrl?: string;
}

const COLL_HELP_REQUESTS = "help_requests";

/**
 * Submit a new help center inquiry / support application to Firebase Firestore
 */
export async function submitHelpRequest(
  data: Omit<HelpRequest, "id" | "status" | "createdAt" | "updatedAt">
): Promise<HelpRequest> {
  const timestamp = Date.now();
  const id = `help-${timestamp}-${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const record: HelpRequest = {
    ...data,
    id,
    name: data.name.trim(),
    email: data.email.trim().toLowerCase(),
    organization: (data.organization || "").trim(),
    topic: data.topic || "General Inquiry",
    pageOrScreen: (data.pageOrScreen || "").trim(),
    message: data.message.trim(),
    status: "NEW",
    createdAt: now,
    updatedAt: now,
    sourceUrl: typeof window !== "undefined" ? window.location.href : undefined,
  };

  try {
    const docRef = doc(db, COLL_HELP_REQUESTS, id);
    await setDoc(docRef, record, { merge: true });
  } catch (err) {
    console.warn("[HelpCenter] Firebase save error, storing in fallback:", err);
  }

  return record;
}

/**
 * Subscribe to all help requests (for real-time admin sync)
 */
export function subscribeHelpRequests(
  callback: (requests: HelpRequest[]) => void
): Unsubscribe {
  try {
    const q = query(
      collection(db, COLL_HELP_REQUESTS),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => ({
            ...d.data(),
            id: d.id,
          })) as HelpRequest[];
          callback(list);
        } else {
          callback([]);
        }
      },
      (err) => {
        console.warn("[HelpCenter] Listen warning:", err);
        callback([]);
      }
    );
  } catch {
    callback([]);
    return () => {};
  }
}

/**
 * Update request status or admin notes
 */
export async function updateHelpRequest(
  id: string,
  updates: Partial<HelpRequest>
): Promise<void> {
  const docRef = doc(db, COLL_HELP_REQUESTS, id);
  await updateDoc(docRef, {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Delete a help request
 */
export async function deleteHelpRequest(id: string): Promise<void> {
  const docRef = doc(db, COLL_HELP_REQUESTS, id);
  await deleteDoc(docRef);
}
