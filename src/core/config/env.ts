export type BackendProviderType = 'firebase' | 'local';

export const FIREBASE_ENV = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(FIREBASE_ENV.apiKey && FIREBASE_ENV.authDomain && FIREBASE_ENV.projectId);
}

export function getActiveBackendProvider(): BackendProviderType {
  const requested = (import.meta.env.VITE_BACKEND_PROVIDER || '').toLowerCase();
  if (requested === 'firebase' && isFirebaseConfigured()) {
    return 'firebase';
  }
  return 'local';
}

export const DEFAULT_CIM_URL =
  import.meta.env.VITE_CIM_URL?.trim() || 'https://censo-imobiliario-i-nline.vercel.app';

export const DEFAULT_GEOPORTAL_URL = import.meta.env.VITE_GEOPORTAL_URL?.trim() || '';

export const DEFAULT_FILE_SERVER_UNC =
  import.meta.env.VITE_FILE_SERVER_UNC?.trim() || '\\\\DESKTOP-D94HCC9\\Servidor-DECATER';
