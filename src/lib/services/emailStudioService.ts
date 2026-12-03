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
  increment,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface EmailStudioUser {
  id: string;
  email: string;
  name: string;
  password?: string;
  role: "ADMIN" | "SPECIALIST" | "OPERATOR";
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
  lastLogin?: string;
  createdBy?: string;
}

export interface EmailStudioCampaign {
  id: string;
  companyName: string;
  companySlug: string;
  seriesName: string;
  recipientName?: string;
  recipientEmails?: string[];
  subject?: string;
  companyUrl: string;
  ecosystemUrl: string;
  institutionalUrl: string;
  introUrl: string;
  createdByEmail: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
  copyCount?: number;
  clickCount?: number;
  sendCount?: number;
  lastSentAt?: string;
  lastSentRecipients?: string[];
  customTexts?: Record<string, string>;
}

const COLL_USERS = "email_studio_users";
const COLL_CAMPAIGNS = "email_studio_campaigns";
const SESSION_STORAGE_KEY = "marineworld_email_studio_session";

// Default seed users if collection is empty
const DEFAULT_SEED_USERS: EmailStudioUser[] = [
  {
    id: "user-admin",
    email: "admin@marineworld.city",
    name: "MarineWorld Admin",
    password: "marineworld2026",
    role: "ADMIN",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
  },
  {
    id: "user-team",
    email: "team@marineworld.city",
    name: "Growth & Outreach Team",
    password: "marine2026",
    role: "SPECIALIST",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
  },
  {
    id: "user-argento",
    email: "argento@marineworld.city",
    name: "Argento Marine Officer",
    password: "argento2026",
    role: "ADMIN",
    status: "ACTIVE",
    createdAt: new Date().toISOString(),
  },
];

/**
 * Ensure default team users exist in Firestore
 */
export async function ensureDefaultEmailStudioUsers(): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, COLL_USERS), limit(1)));
    if (snap.empty) {
      for (const u of DEFAULT_SEED_USERS) {
        await setDoc(doc(db, COLL_USERS, u.id), u, { merge: true });
      }
    }
  } catch (err) {
    console.warn("[EmailStudio] Ensure seed users warning:", err);
  }
}

/**
 * Authenticate against Firestore email_studio_users
 */
export async function authenticateEmailStudioUser(
  emailInput: string,
  passwordInput: string
): Promise<{ success: boolean; user?: EmailStudioUser; error?: string }> {
  const cleanEmail = emailInput.trim().toLowerCase();
  const cleanPassword = passwordInput.trim();

  if (!cleanEmail || !cleanPassword) {
    return { success: false, error: "Lütfen e-posta ve parola giriniz." };
  }

  try {
    await ensureDefaultEmailStudioUsers();

    // Query user by email
    const q = query(
      collection(db, COLL_USERS),
      where("email", "==", cleanEmail)
    );
    const snap = await getDocs(q);

    if (snap.empty) {
      // Fallback check against default seed users if network/firestore delay
      const fallback = DEFAULT_SEED_USERS.find(
        (u) => u.email.toLowerCase() === cleanEmail && u.password === cleanPassword
      );
      if (fallback) {
        saveEmailStudioSession(fallback);
        return { success: true, user: fallback };
      }
      return { success: false, error: "Yetkili kullanıcı bulunamadı." };
    }

    const userData = snap.docs[0].data() as EmailStudioUser;
    const userDocId = snap.docs[0].id;

    if (userData.status === "INACTIVE") {
      return { success: false, error: "Bu kullanıcının erişim yetkisi askıya alınmıştır." };
    }

    if (userData.password && userData.password !== cleanPassword) {
      return { success: false, error: "Hatalı parola girdiniz." };
    }

    // Update last login
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, COLL_USERS, userDocId), {
        lastLogin: now,
      });
    } catch {
      // ignore
    }

    const fullUser: EmailStudioUser = {
      ...userData,
      id: userDocId,
      lastLogin: now,
    };

    saveEmailStudioSession(fullUser);
    return { success: true, user: fullUser };
  } catch (err: any) {
    console.error("[EmailStudio] Auth error:", err);
    // Offline / fallback check
    const fallback = DEFAULT_SEED_USERS.find(
      (u) => u.email.toLowerCase() === cleanEmail && u.password === cleanPassword
    );
    if (fallback) {
      saveEmailStudioSession(fallback);
      return { success: true, user: fallback };
    }
    return { success: false, error: "Giriş yapılırken bir hata oluştu: " + (err.message || "") };
  }
}

/**
 * Local session storage
 */
export function getStoredEmailStudioSession(): EmailStudioUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveEmailStudioSession(user: EmailStudioUser): void {
  if (typeof window === "undefined") return;
  try {
    const sanitized = { ...user };
    delete sanitized.password;
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore
  }
}

export function clearEmailStudioSession(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Listen to all email studio users
 */
export function subscribeEmailStudioUsers(
  callback: (users: EmailStudioUser[]) => void
): Unsubscribe {
  try {
    const q = query(collection(db, COLL_USERS), orderBy("createdAt", "desc"));
    return onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => ({
            ...d.data(),
            id: d.id,
          })) as EmailStudioUser[];
          callback(list);
        } else {
          callback(DEFAULT_SEED_USERS);
        }
      },
      (err) => {
        console.warn("[EmailStudio] Users listen warning:", err);
        callback(DEFAULT_SEED_USERS);
      }
    );
  } catch {
    callback(DEFAULT_SEED_USERS);
    return () => {};
  }
}

/**
 * Add an authorized user
 */
export async function addEmailStudioUser(
  user: Omit<EmailStudioUser, "id" | "createdAt">
): Promise<EmailStudioUser> {
  const id = `user-${Date.now()}`;
  const record: EmailStudioUser = {
    ...user,
    id,
    email: user.email.trim().toLowerCase(),
    createdAt: new Date().toISOString(),
  };

  await setDoc(doc(db, COLL_USERS, id), record, { merge: true });
  return record;
}

/**
 * Update an authorized user
 */
export async function updateEmailStudioUser(
  id: string,
  updates: Partial<EmailStudioUser>
): Promise<void> {
  await updateDoc(doc(db, COLL_USERS, id), updates);
}

/**
 * Delete an authorized user
 */
export async function deleteEmailStudioUser(id: string): Promise<void> {
  await deleteDoc(doc(db, COLL_USERS, id));
}

/**
 * Save or update campaign in Firestore
 */
export async function saveEmailStudioCampaign(
  campaign: Omit<EmailStudioCampaign, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<EmailStudioCampaign> {
  const id =
    campaign.id ||
    `intro-${campaign.companySlug}-${campaign.seriesName}`.replace(/[^a-z0-9-_]/gi, "-");
  const now = new Date().toISOString();

  const record: EmailStudioCampaign = {
    ...campaign,
    id,
    createdAt: now,
    updatedAt: now,
    copyCount: 0,
    clickCount: 0,
  };

  await setDoc(doc(db, COLL_CAMPAIGNS, id), record, { merge: true });
  return record;
}

/**
 * Fetch campaign by companySlug and seriesName
 */
export async function getCampaignBySlug(
  companySlug: string,
  seriesName: string
): Promise<EmailStudioCampaign | null> {
  const cleanComp = companySlug.trim().toLowerCase();
  const cleanSeries = (seriesName || "business-url").trim().toLowerCase();
  const primaryId = `intro-${cleanComp}-${cleanSeries}`;

  try {
    const docRef = doc(db, COLL_CAMPAIGNS, primaryId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { ...snap.data(), id: snap.id } as EmailStudioCampaign;
    }

    // Query fallback by companySlug and seriesName
    const q = query(
      collection(db, COLL_CAMPAIGNS),
      where("companySlug", "==", cleanComp)
    );
    const querySnap = await getDocs(q);
    if (!querySnap.empty) {
      const match = querySnap.docs.find(
        (d) => (d.data().seriesName || "").toLowerCase() === cleanSeries
      );
      if (match) {
        return { ...match.data(), id: match.id } as EmailStudioCampaign;
      }
      return { ...querySnap.docs[0].data(), id: querySnap.docs[0].id } as EmailStudioCampaign;
    }
  } catch (err) {
    console.warn("[EmailStudio] Get campaign warning:", err);
  }

  return null;
}

/**
 * Listen to all email studio campaigns
 */
export function subscribeEmailStudioCampaigns(
  callback: (campaigns: EmailStudioCampaign[]) => void
): Unsubscribe {
  try {
    const q = query(collection(db, COLL_CAMPAIGNS), orderBy("updatedAt", "desc"), limit(100));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          ...d.data(),
          id: d.id,
        })) as EmailStudioCampaign[];
        callback(list);
      },
      () => {
        callback([]);
      }
    );
  } catch {
    callback([]);
    return () => {};
  }
}

/**
 * Record campaign copy event
 */
export async function recordCampaignCopy(campaignId: string): Promise<void> {
  try {
    const docRef = doc(db, COLL_CAMPAIGNS, campaignId);
    await updateDoc(docRef, {
      copyCount: increment(1),
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // ignore
  }
}

/**
 * Record campaign click event
 */
export async function recordCampaignClick(campaignId: string): Promise<void> {
  try {
    const docRef = doc(db, COLL_CAMPAIGNS, campaignId);
    await updateDoc(docRef, {
      clickCount: increment(1),
    });
  } catch {
    // ignore
  }
}

/**
 * Record campaign send event
 */
export async function recordCampaignSend(
  campaignId: string,
  recipients: string[],
  subject?: string
): Promise<void> {
  try {
    const docRef = doc(db, COLL_CAMPAIGNS, campaignId);
    await updateDoc(docRef, {
      sendCount: increment(1),
      lastSentAt: new Date().toISOString(),
      lastSentRecipients: recipients,
      subject: subject || undefined,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("[EmailStudio] recordCampaignSend warning:", err);
  }
}

/**
 * Sends transactional studio email via MarineWorld backend SMTP transporter (contact@marineworld.city)
 */
export async function sendStudioDirectEmail(payload: {
  recipients: string[] | string;
  subject: string;
  html: string;
  fromName?: string;
}): Promise<{
  success: boolean;
  error?: string;
  messageId?: string;
  accepted?: string[];
  rejected?: string[];
}> {
  try {
    const res = await fetch("/api/email/studio-send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { success: false, error: err?.message || "Sunucu bağlantı hatası oluştu." };
  }
}

