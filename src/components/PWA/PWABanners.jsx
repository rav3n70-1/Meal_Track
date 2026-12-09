// Non-intrusive PWA banners: offline & sync status pills, update prompt, install card, and iOS guide modal
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WifiOff, RefreshCw, Download, X, Share, PlusSquare, Smartphone, UploadCloud } from 'lucide-react';
import { usePWA } from '../../context/PWAContext';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

const PWABanners = () => {
  const {
    isOnline,
    pendingSyncCount,
    isSyncing,
    needRefresh,
    updateApp,
    dismissUpdate,
    canInstall,
    hasNativeInstallPrompt,
    bannerDismissed,
    promptInstall,
    dismissInstallBanner,
    showIOSGuide,
    setShowIOSGuide,
  } = usePWA();

  const showFloatingInstall = canInstall && !bannerDismissed && !needRefresh && hasNativeInstallPrompt;
  const showSyncingPill = isOnline && (isSyncing || pendingSyncCount > 0);

  return (
    <>
      {/* Offline or Reconnect-Syncing Banner (top-center pill below navbar) */}
      <AnimatePresence>
        {!isOnline ? (
          <motion.div
            key="offline-pill"
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            className="fixed top-[calc(4rem+env(safe-area-inset-top))] sm:top-[calc(4.5rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md pointer-events-auto"
          >
            <div className="flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-amber-600 text-white text-xs sm:text-sm font-medium shadow-lg">
              <WifiOff size={15} className="shrink-0" />
              <span className="truncate">
                {pendingSyncCount > 0
                  ? `Offline — ${pendingSyncCount} change${pendingSyncCount > 1 ? 's' : ''} saved locally`
                  : 'Offline mode — viewing cached data'}
              </span>
            </div>
          </motion.div>
        ) : showSyncingPill ? (
          <motion.div
            key="syncing-pill"
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            className="fixed top-[calc(4rem+env(safe-area-inset-top))] sm:top-[calc(4.5rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md pointer-events-auto"
          >
            <div className="flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-emerald-600 text-white text-xs sm:text-sm font-medium shadow-lg">
              <UploadCloud size={15} className="shrink-0 animate-pulse" />
              <span className="truncate">
                {pendingSyncCount > 0
                  ? `Syncing ${pendingSyncCount} offline change${pendingSyncCount > 1 ? 's' : ''}...`
                  : 'Syncing offline changes...'}
              </span>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Update Available Prompt */}
      <AnimatePresence>
        {needRefresh && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 left-3 right-3 sm:left-6 sm:right-auto sm:max-w-sm z-50"
          >
            <div className="bg-card border border-primary/40 rounded-xl shadow-2xl p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                    <RefreshCw size={18} />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-foreground">Update Available</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      A newer version of MealTracker is ready. Refresh to apply.
                    </p>
                  </div>
                </div>
                <button
                  onClick={dismissUpdate}
                  aria-label="Dismiss update"
                  className="p-1 text-muted-foreground hover:text-foreground rounded-md"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={dismissUpdate}>
                  Later
                </Button>
                <Button size="sm" onClick={updateApp} icon={<RefreshCw size={14} />}>
                  Refresh Now
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Install App Prompt (Android / Chrome / Edge) */}
      <AnimatePresence>
        {showFloatingInstall && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 left-3 right-3 sm:left-6 sm:right-auto sm:max-w-sm z-40"
          >
            <div className="bg-card border border-border rounded-xl shadow-xl p-3.5 flex items-center gap-3">
              <img
                src="/pwa-192x192.png"
                alt="MealTracker"
                className="w-10 h-10 rounded-xl shrink-0 border border-border"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm text-foreground truncate">Install MealTracker</p>
                <p className="text-xs text-muted-foreground truncate">
                  Quick access & offline support
                </p>
              </div>
              <Button
                size="sm"
                onClick={promptInstall}
                icon={<Download size={14} />}
                className="shrink-0"
              >
                Install
              </Button>
              <button
                onClick={dismissInstallBanner}
                aria-label="Dismiss install prompt"
                className="p-1 text-muted-foreground hover:text-foreground shrink-0"
              >
                <X size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* iOS Safari Install Guide Modal */}
      <Modal
        isOpen={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        title="Install MealTracker on iPhone / iPad"
        size="sm"
        footer={
          <Button onClick={() => setShowIOSGuide(false)}>Got it</Button>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/10 border border-primary/20">
            <img
              src="/apple-touch-icon.png"
              alt="MealTracker icon"
              className="w-12 h-12 rounded-xl shadow-sm shrink-0"
            />
            <div>
              <p className="font-semibold text-sm">Add to Home Screen</p>
              <p className="text-xs text-muted-foreground">
                Use MealTracker full-screen like a native app with offline access.
              </p>
            </div>
          </div>

          <ol className="space-y-3 text-sm">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                1
              </span>
              <span className="text-foreground">
                Tap the{' '}
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-accent font-medium">
                  <Share size={13} /> Share
                </span>{' '}
                button in Safari&apos;s bottom toolbar.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                2
              </span>
              <span className="text-foreground">
                Scroll down and tap{' '}
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-accent font-medium">
                  <PlusSquare size={13} /> Add to Home Screen
                </span>
                .
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                3
              </span>
              <span className="text-foreground">
                Tap <strong>Add</strong> in the top-right corner, then launch from your Home Screen.
              </span>
            </li>
          </ol>

          <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
            <Smartphone size={14} className="shrink-0" />
            <span>For best results on iOS, open this page in Safari.</span>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default PWABanners;
