import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from "firebase/firestore";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getStorage, connectStorageEmulator } from "firebase/storage";
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";

// Configuración por ambiente: .env.development (dev) / .env.production (prod). Ver .env.example.
const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "mock-api-key",
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "mock-auth-domain",
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "mock-project-id",
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "mock-storage-bucket",
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "mock-sender-id",
    appId: import.meta.env.VITE_FIREBASE_APP_ID || "mock-app-id"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
// Cache local persistente (IndexedDB) compartido entre pestañas: la app funciona sin señal y las
// escrituras se encolan. Reemplaza a enableIndexedDbPersistence (obsoleta), que fallaba con 2 pestañas abiertas.
// Si el navegador no soporta IndexedDB, el SDK sigue andando solo con memoria (y lo avisa en consola).
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const auth = getAuth(app);
const storage = getStorage(app);
const functions = getFunctions(app, 'us-central1');

// Emuladores locales (npm run emulators + VITE_USE_EMULATORS=true): nunca tocan datos reales.
if (import.meta.env.VITE_USE_EMULATORS === 'true') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', Number(import.meta.env.VITE_EMULATOR_FIRESTORE_PORT || 8080));
    connectStorageEmulator(storage, '127.0.0.1', Number(import.meta.env.VITE_EMULATOR_STORAGE_PORT || 9199));
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

export { app, db, auth, storage, functions };
