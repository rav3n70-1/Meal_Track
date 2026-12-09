// PWA & Offline Sync Context: Service Worker updates, install prompt, iOS guide, online status, and Firestore sync tracking
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isOfflinePersistenceEnabled } from '../firebase/config';
import {
  getOfflineSyncState,
  subscribeOfflineSync,
  syncPendingFirestoreWrites,
} from '../utils/offlineFirestore';

const PWAContext = createContext(null);

const DISMISS_STORAGE_KEY = 'mealtracker_pwa_install_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const detectStandalone = () => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.navigator.standalone === true
  );
};

const detectIOS = () => {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIOSDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isIOSDevice && !window.MSStream;
};

const isDismissedRecently = () => {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = parseInt(raw, 10);
    return !Number.isNaN(ts) && Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
};

export const usePWA = () => {
  const ctx = useContext(PWAContext);
  if (!ctx) {
    throw new Error('usePWA must be used within a PWAProvider');
  }
  return ctx;
};

export const PWAProvider = ({ children }) => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(detectStandalone);
  const [isIOS] = useState(detectIOS);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [bannerDismissed, setBannerDismissed] = useState(isDismissedRecently);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [syncState, setSyncState] = useState(getOfflineSyncState);
  const registrationRef = useRef(null);

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration;
      if (registration) {
        setInterval(() => {
          if (document.visibilityState === 'visible' && navigator.onLine) {
            registration.update().catch(() => {});
          }
        }, 60 * 60 * 1000);
      }
    },
    onRegisterError() {
      // Silently ignore registration errors
    },
  });

  // Subscribe to Firestore offline pending write & sync state
  useEffect(() => {
    return subscribeOfflineSync(setSyncState);
  }, []);

  // Check for SW updates when returning to the PWA
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        registrationRef.current?.update().catch(() => {});
        if (getOfflineSyncState().pendingCount > 0) {
          syncPendingFirestoreWrites({ silent: true });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Track online/offline network status & auto-flush pending Firestore writes on reconnect
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncPendingFirestoreWrites({ silent: false });
      registrationRef.current?.update().catch(() => {});
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Capture beforeinstallprompt and appinstalled events
  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIOSGuide(false);
    };

    const displayModeQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e) => {
      if (e.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    displayModeQuery.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      displayModeQuery.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const canInstall = !isInstalled && (!!deferredPrompt || isIOS);

  const promptInstall = useCallback(async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    }
    if (isIOS && !isInstalled) {
      setShowIOSGuide(true);
      return 'ios-guide';
    }
    return 'unavailable';
  }, [deferredPrompt, isIOS, isInstalled]);

  const dismissInstallBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updateApp = useCallback(() => {
    updateServiceWorker(true);
  }, [updateServiceWorker]);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, [setNeedRefresh]);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, [setOfflineReady]);

  const checkForUpdates = useCallback(async () => {
    if (!registrationRef.current || !navigator.onLine) return false;
    setIsCheckingUpdate(true);
    try {
      await registrationRef.current.update();
      return true;
    } catch {
      return false;
    } finally {
      setIsCheckingUpdate(false);
    }
  }, []);

  const syncNow = useCallback(async () => {
    return syncPendingFirestoreWrites({ silent: false });
  }, []);

  return (
    <PWAContext.Provider
      value={{
        isInstalled,
        isIOS,
        isOnline,
        isOfflinePersistenceEnabled,
        pendingSyncCount: syncState.pendingCount,
        isSyncing: syncState.isSyncing,
        lastSyncedAt: syncState.lastSyncedAt,
        syncNow,
        canInstall,
        hasNativeInstallPrompt: !!deferredPrompt,
        bannerDismissed,
        showIOSGuide,
        setShowIOSGuide,
        promptInstall,
        dismissInstallBanner,
        needRefresh,
        offlineReady,
        updateApp,
        dismissUpdate,
        dismissOfflineReady,
        checkForUpdates,
        isCheckingUpdate,
      }}
    >
      {children}
    </PWAContext.Provider>
  );
};
