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
 * Instância secundária isolada para permitir que um Administrador cadastre
 * novos servidores no Firebase Auth sem encerrar sua própria sessão ativa.
 */
export async function withSecondaryAuth<T>(callback: (auth: Auth) => Promise<T>): Promise<T> {
  const secondaryName = `smpu-admin-provision-${Date.now()}`;
  const secondaryApp = initializeApp(FIREBASE_ENV, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    return await callback(secondaryAuth);
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}
