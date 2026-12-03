import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getFirestore, initializeFirestore, type Firestore } from "firebase/firestore";

const getEnv = (key: string): string => {
  if (typeof import.meta !== "undefined" && (import.meta as any).env?.[key]) {
    return (import.meta as any).env[key];
  }
  if (typeof process !== "undefined" && process.env?.[key]) {
    return process.env[key] as string;
  }
  return "";
};

const firebaseConfig = {
  apiKey: getEnv("VITE_FIREBASE_API_KEY") || "AIzaSyDe5AY1BBAZYlNiisdzjqKs_aSSxBXhzAg",
  authDomain: getEnv("VITE_FIREBASE_AUTH_DOMAIN") || "uphi-marineworld.firebaseapp.com",
  projectId: getEnv("VITE_FIREBASE_PROJECT_ID") || "uphi-marineworld",
  storageBucket: getEnv("VITE_FIREBASE_STORAGE_BUCKET") || "uphi-marineworld.firebasestorage.app",
  messagingSenderId: getEnv("VITE_FIREBASE_MESSAGING_SENDER_ID") || "436648335800",
  appId: getEnv("VITE_FIREBASE_APP_ID") || "1:436648335800:web:553d9e3ad54fc0ef0d574d",
  measurementId: getEnv("VITE_FIREBASE_MEASUREMENT_ID") || "G-YBQMV4BQK8",
};

export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db: Firestore = (() => {
  try {
    return initializeFirestore(app, {
      ignoreUndefinedProperties: true,
    });
  } catch {
    return getFirestore(app);
  }
})();

export default app;

