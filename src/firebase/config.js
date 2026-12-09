// Firebase configuration and initialization with offline multi-tab persistence
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  waitForPendingWrites,
} from 'firebase/firestore';

// Firebase configuration (from environment variables)
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Authentication and set persistence
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence)
  .catch((error) => {
    console.error("Error setting auth persistence:", error);
  });

// Initialize Firestore with multi-tab persistent local cache for offline PWA support
let firestoreInstance;
let offlinePersistenceEnabled = false;
try {
  firestoreInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
  offlinePersistenceEnabled = true;
} catch (error) {
  // Fallback if Firestore was already initialized (HMR) or IndexedDB is unavailable
  firestoreInstance = getFirestore(app);
  // In HMR reload the already-initialized instance still has persistence if IndexedDB exists
  offlinePersistenceEnabled =
    typeof indexedDB !== 'undefined' &&
    String(error?.message || '').toLowerCase().includes('already been called');
}

export const db = firestoreInstance;
export const isOfflinePersistenceEnabled = offlinePersistenceEnabled;

export const waitForFirestoreSync = () => waitForPendingWrites(db);

// Configure Google Auth Provider
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export default app;
