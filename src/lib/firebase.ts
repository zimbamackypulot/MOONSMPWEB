import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

/**
 * Firebase client (no secret keys needed — these values are public identifiers; access is enforced by firestore.rules).
 * Set VITE_FIREBASE_* in Vercel (or .env.local). Without them the app falls back to the built-in Node backend.
 */
const env = import.meta.env;
const cfg = { apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID };
export const firebaseOn = Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
/** The account with this email becomes Admin when it registers (must match firestore.rules). */
export const ADMIN_EMAIL = String(env.VITE_ADMIN_EMAIL || 'luckyboyph18@gmail.com').trim().toLowerCase();
const app = firebaseOn ? initializeApp(cfg) : null;
export const fbAuth = app ? getAuth(app) : null;
export const fbDb = app ? getFirestore(app) : null;
