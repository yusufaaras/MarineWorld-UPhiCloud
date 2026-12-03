import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDe5AY1BBAZYlNiisdzjqKs_aSSxBXhzAg",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "uphi-marineworld.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "uphi-marineworld",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "uphi-marineworld.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "436648335800",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:436648335800:web:553d9e3ad54fc0ef0d574d",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-YBQMV4BQK8",
};

export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth: Auth = (() => {
  try {
    return getAuth(app);
  } catch (err) {
    console.warn("[Firebase Auth] Initialization fallback:", err);
    return getAuth(app);
  }
})();

export const db: Firestore = (() => {
  try {
    return initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    return getFirestore(app);
  }
})();

export const storage: FirebaseStorage = getStorage(app);

export default app;
