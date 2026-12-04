import { getApps, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

/**
 * Instância Firebase dedicada e nomeada ('cim-censo-imobiliario') para o
 * submódulo CIM, garantindo zero colisão com a instância principal do Portal SMPU.
 */
const cimFirebaseConfig = {
  apiKey: import.meta.env.VITE_CIM_FIREBASE_API_KEY?.trim() || 'AIzaSyDg86WJMILzHgjNwHpA6kk2XoEyoSGzHDc',
  authDomain: import.meta.env.VITE_CIM_FIREBASE_AUTH_DOMAIN?.trim() || 'censoimobiliario.firebaseapp.com',
  projectId: import.meta.env.VITE_CIM_FIREBASE_PROJECT_ID?.trim() || 'censoimobiliario',
  storageBucket:
    import.meta.env.VITE_CIM_FIREBASE_STORAGE_BUCKET?.trim() || 'censoimobiliario.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_CIM_FIREBASE_MESSAGING_SENDER_ID?.trim() || '488506431819',
  appId:
    import.meta.env.VITE_CIM_FIREBASE_APP_ID?.trim() || '1:488506431819:web:5f88c88692bc5f196770ce',
};

const CIM_APP_NAME = 'cim-censo-imobiliario';

const cimApp =
  getApps().find((app) => app.name === CIM_APP_NAME) ||
  initializeApp(cimFirebaseConfig, CIM_APP_NAME);

export const cimDb = getFirestore(cimApp);
