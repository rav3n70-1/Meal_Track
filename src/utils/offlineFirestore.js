// Offline-resilient Firestore write wrappers and live sync state tracker
// Prevents Firestore write promises from hanging UI spinners when offline or on flaky networks,
// while letting Firestore persist mutations immediately to IndexedDB and auto-sync upon reconnect.
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import toast from 'react-hot-toast';
import { waitForFirestoreSync } from '../firebase/config';

const LAST_SYNC_KEY = 'mealtracker_last_synced_at';
const STALL_TIMEOUT_MS = 3500;
const OFFLINE_TOAST_COOLDOWN_MS = 4000;

let inFlightQueuedCount = 0;
const listenerPendingMap = new Map(); // listenerKey -> number of docs with hasPendingWrites
let isSyncing = false;
let lastSyncedAt = (() => {
  try {
    return localStorage.getItem(LAST_SYNC_KEY) || null;
  } catch {
    return null;
  }
})();
let lastOfflineToastAt = 0;

const subscribers = new Set();

const computePendingCount = () => {
  let listenerPending = 0;
  listenerPendingMap.forEach((count) => {
    listenerPending += count;
  });
  return Math.max(inFlightQueuedCount, listenerPending);
};

export const getOfflineSyncState = () => ({
  pendingCount: computePendingCount(),
  inFlightCount: inFlightQueuedCount,
  isSyncing,
  lastSyncedAt,
});

const notifySubscribers = () => {
  const snapshot = getOfflineSyncState();
  subscribers.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
};

export const subscribeOfflineSync = (callback) => {
  subscribers.add(callback);
  callback(getOfflineSyncState());
  return () => {
    subscribers.delete(callback);
  };
};

const markSyncedNow = () => {
  lastSyncedAt = new Date().toISOString();
  try {
    localStorage.setItem(LAST_SYNC_KEY, lastSyncedAt);
  } catch {
    // Ignore storage errors
  }
};

const notifyOfflineQueuedToast = () => {
  const now = Date.now();
  if (now - lastOfflineToastAt > OFFLINE_TOAST_COOLDOWN_MS) {
    lastOfflineToastAt = now;
    toast('Saved offline — will sync automatically when back online', {
      icon: '📡',
      duration: 3500,
    });
  }
};

/**
 * Report snapshot metadata from any onSnapshot listener so pending IndexedDB writes
 * (including writes created before an app restart) are tracked accurately.
 */
export const reportSnapshotMetadata = (listenerKey, snapshot) => {
  if (!listenerKey || !snapshot) return;
  let pendingDocs = 0;
  if (snapshot.docs) {
    for (const d of snapshot.docs) {
      if (d.metadata?.hasPendingWrites) {
        pendingDocs += 1;
      }
    }
    if (pendingDocs === 0 && snapshot.metadata?.hasPendingWrites) {
      pendingDocs = 1;
    }
  } else if (snapshot.metadata?.hasPendingWrites) {
    pendingDocs = 1;
  }

  const prev = listenerPendingMap.get(listenerKey) || 0;
  if (prev !== pendingDocs) {
    if (pendingDocs === 0) {
      listenerPendingMap.delete(listenerKey);
    } else {
      listenerPendingMap.set(listenerKey, pendingDocs);
    }
    if (!snapshot.metadata?.fromCache && pendingDocs === 0) {
      markSyncedNow();
    }
    notifySubscribers();
  } else if (!snapshot.metadata?.fromCache && !lastSyncedAt) {
    markSyncedNow();
    notifySubscribers();
  }
};

export const clearSnapshotMetadata = (listenerKey) => {
  if (listenerPendingMap.delete(listenerKey)) {
    notifySubscribers();
  }
};

/**
 * Flush / await all pending Firestore writes when online.
 */
export const syncPendingFirestoreWrites = async ({ silent = false } = {}) => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  const hadPending = computePendingCount() > 0;
  isSyncing = true;
  notifySubscribers();

  try {
    await waitForFirestoreSync();
    markSyncedNow();
    if (hadPending && !silent) {
      toast.success('All offline changes synced!', { id: 'offline-sync-done' });
    }
    return true;
  } catch (error) {
    console.error('[OfflineSync] waitForPendingWrites failed:', error);
    return false;
  } finally {
    isSyncing = false;
    notifySubscribers();
  }
};

/**
 * Core wrapper: executes a Firestore write promise.
 * - Online & fast: awaits server ack normally.
 * - Offline (or stalled network): resolves immediately after local IndexedDB write is scheduled,
 *   tracks the background promise until Firestore syncs it on reconnect.
 */
const runOfflineSafeWrite = async (writePromise, returnValue = undefined, { quiet = false } = {}) => {
  let settled = false;
  let queuedCounted = false;

  const markQueued = () => {
    if (!queuedCounted) {
      queuedCounted = true;
      inFlightQueuedCount += 1;
      notifySubscribers();
    }
  };

  const cleanupQueued = (succeeded) => {
    if (queuedCounted) {
      queuedCounted = false;
      inFlightQueuedCount = Math.max(0, inFlightQueuedCount - 1);
      if (succeeded) {
        markSyncedNow();
      }
      notifySubscribers();
    } else if (succeeded) {
      markSyncedNow();
      notifySubscribers();
    }
  };

  // Attach completion handlers to the real Firestore write promise
  const trackedPromise = writePromise.then(
    (res) => {
      settled = true;
      cleanupQueued(true);
      return returnValue !== undefined ? returnValue : res;
    },
    (err) => {
      settled = true;
      cleanupQueued(false);
      throw err;
    }
  );

  // If definitely offline right now, don't block the UI waiting for server ack
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    markQueued();
    // Prevent unhandled rejection if Firestore later rejects on reconnect
    trackedPromise.catch((err) => {
      console.error('[OfflineSync] Queued write failed on reconnect:', err);
    });
    if (!quiet) {
      notifyOfflineQueuedToast();
    }
    return returnValue;
  }

  // Online: race against a stall timer in case of lie-fi / sudden connection drop
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (!settled) {
        markQueued();
        trackedPromise.catch((err) => {
          console.error('[OfflineSync] Stalled write failed later:', err);
        });
        if (!quiet && typeof navigator !== 'undefined' && !navigator.onLine) {
          notifyOfflineQueuedToast();
        }
        resolve(returnValue);
      }
    }, STALL_TIMEOUT_MS);

    trackedPromise.then(
      (res) => {
        clearTimeout(timer);
        resolve(res);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
};

/**
 * Offline-safe replacement for addDoc(collectionRef, data).
 * Pre-generates a DocumentReference locally via doc(collectionRef) so the ID is available immediately offline.
 */
export const offlineAddDoc = async (collectionRef, data, options = {}) => {
  const newDocRef = doc(collectionRef);
  await runOfflineSafeWrite(setDoc(newDocRef, data), newDocRef, options);
  return newDocRef;
};

/**
 * Offline-safe replacement for setDoc(docRef, data, setOptions).
 */
export const offlineSetDoc = async (docRef, data, setOptions = undefined, options = {}) => {
  const promise = setOptions ? setDoc(docRef, data, setOptions) : setDoc(docRef, data);
  return runOfflineSafeWrite(promise, docRef, options);
};

/**
 * Offline-safe replacement for updateDoc(docRef, data).
 */
export const offlineUpdateDoc = async (docRef, data, options = {}) => {
  return runOfflineSafeWrite(updateDoc(docRef, data), docRef, options);
};

/**
 * Offline-safe replacement for deleteDoc(docRef).
 */
export const offlineDeleteDoc = async (docRef, options = {}) => {
  return runOfflineSafeWrite(deleteDoc(docRef), undefined, options);
};

/**
 * Offline-safe replacement for batch.commit().
 */
export const offlineCommitBatch = async (batch, options = {}) => {
  return runOfflineSafeWrite(batch.commit(), undefined, options);
};

