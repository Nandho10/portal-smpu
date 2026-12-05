import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { FIREBASE_ENV, isFirebaseConfigured } from './env';

let primaryApp: FirebaseApp | null = null;
let primaryAuth: Auth | null = null;
let primaryDb: Firestore | null = null;

export function getFirebaseServices(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase não está configurado nas variáveis de ambiente (.env).');
  }

  if (!primaryApp) {
    const existing = getApps().find((a) => a.name === '[DEFAULT]');
    primaryApp = existing || initializeApp(FIREBASE_ENV);
    primaryAuth = getAuth(primaryApp);
    primaryDb = getFirestore(primaryApp);
  }

  return {
    app: primaryApp,
    auth: primaryAuth!,
    db: primaryDb!,
  };
}

/**
 * Instância secundária isolada para permitir operações de Auth + Firestore
 * (ex.: provisionamento pelo Diretor ou autocadastro pendente) sem interferir
 * na sessão principal ou disparar race conditions em onAuthStateChanged.
 */
export async function withSecondaryFirebase<T>(
  callback: (services: { auth: Auth; db: Firestore }) => Promise<T>
): Promise<T> {
  const secondaryName = `smpu-secondary-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const secondaryApp = initializeApp(FIREBASE_ENV, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb = getFirestore(secondaryApp);
  try {
    return await callback({ auth: secondaryAuth, db: secondaryDb });
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export async function withSecondaryAuth<T>(callback: (auth: Auth) => Promise<T>): Promise<T> {
  return withSecondaryFirebase(({ auth }) => callback(auth));
}
