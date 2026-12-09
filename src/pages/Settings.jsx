// Settings page for household and user preferences
import React from 'react';
import {
  Settings as SettingsIcon,
  Home,
  Users,
  Info,
  Github,
  Globe,
  Linkedin,
  Facebook,
  Instagram,
  Smartphone,
  Download,
  RefreshCw,
  CheckCircle,
  Wifi,
  WifiOff,
  Moon,
  Sun,
  Database,
  UploadCloud,
} from 'lucide-react';
import Layout from '../components/Layout/Layout';
import Card, { CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { useAuth } from '../context/AuthContext';
import { useHousehold } from '../context/HouseholdContext';
import { useTheme } from '../context/ThemeContext';
import { usePWA } from '../context/PWAContext';
import Loading from '../components/ui/Loading';
import toast from 'react-hot-toast';

const Settings = () => {
  const { currentUser } = useAuth();
  const { household, members, getUserRole, recalculateDebts, deleteHousehold } = useHousehold();
  const { theme, toggleTheme } = useTheme();
  const {
    isInstalled,
    isOnline,
    isOfflinePersistenceEnabled,
    pendingSyncCount,
    isSyncing,
    lastSyncedAt,
    syncNow,
    canInstall,
    promptInstall,
    needRefresh,
    updateApp,
    checkForUpdates,
    isCheckingUpdate,
  } = usePWA();
  const role = getUserRole();

  if (!household) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loading text="Loading settings..." />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold mb-1 sm:mb-2">Settings</h1>
          <p className="text-muted-foreground">
            Manage your household and preferences
          </p>
        </div>

        {/* User Information */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users size={24} />
              User Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4 min-w-0">
              {currentUser?.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-border shrink-0"
                />
              ) : (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-2xl font-semibold shrink-0">
                  {currentUser?.displayName?.[0]?.toUpperCase() || 'U'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h3 className="text-lg sm:text-xl font-semibold truncate">{currentUser?.displayName}</h3>
                <p className="text-sm text-muted-foreground break-all">{currentUser?.email}</p>
                <p className="text-xs text-muted-foreground mt-1 capitalize">
                  Role: {role}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Household Information */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Home size={24} />
              Household Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground">Household Name</p>
              <p className="text-lg font-semibold">{household.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Invite Code</p>
              <p className="text-lg font-mono font-semibold text-primary">
                {household.inviteCode}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Members</p>
              <p className="text-lg font-semibold">{members.length} / 10</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Created</p>
              <p className="text-lg font-semibold">
                {new Date(household.createdAt).toLocaleDateString()}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Appearance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SettingsIcon size={24} />
              Appearance
            </CardTitle>
            <CardDescription>
              Your theme preference is currently set to {theme} mode
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Switch between light and dark theme anytime
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={toggleTheme}
              icon={theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            >
              Switch to {theme === 'light' ? 'Dark' : 'Light'} Mode
            </Button>
          </CardContent>
        </Card>

        {/* Mobile App & Offline (PWA) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Smartphone size={24} />
              Mobile App & Offline Sync
            </CardTitle>
            <CardDescription>
              Install MealTracker on your phone and keep working seamlessly even without internet
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isInstalled ? 'success' : 'outline'}>
                <CheckCircle size={12} />
                {isInstalled ? 'Installed App' : 'Browser Mode'}
              </Badge>
              <Badge variant={isOnline ? 'success' : 'warning'}>
                {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
                {isOnline ? 'Online' : 'Offline Mode'}
              </Badge>
              <Badge variant={isOfflinePersistenceEnabled ? 'success' : 'warning'}>
                <Database size={12} />
                {isOfflinePersistenceEnabled ? 'Offline Cache Active' : 'Cache Limited'}
              </Badge>
              {pendingSyncCount > 0 && (
                <Badge variant="warning">
                  <UploadCloud size={12} />
                  {pendingSyncCount} Pending Sync
                </Badge>
              )}
            </div>

            <div className="p-3 rounded-lg bg-accent/50 border border-border text-xs sm:text-sm space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Pending Offline Changes:</span>
                <span className="font-semibold">
                  {pendingSyncCount === 0
                    ? 'All synced'
                    : `${pendingSyncCount} waiting to sync`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Last Synced:</span>
                <span className="font-medium">
                  {lastSyncedAt
                    ? new Date(lastSyncedAt).toLocaleString()
                    : isOnline
                    ? 'Active'
                    : 'Using local cache'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground pt-1">
                Expenses, debts, bills, shopping list, meal plans, and pantry edits made offline are stored on your device and sync automatically when internet returns.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {canInstall && (
                <Button
                  size="sm"
                  onClick={promptInstall}
                  icon={<Download size={16} />}
                >
                  Install App
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={!isOnline || isSyncing}
                onClick={async () => {
                  const ok = await syncNow();
                  if (ok) {
                    toast.success('All data is synced with the cloud');
                  } else {
                    toast.error('Unable to sync while offline');
                  }
                }}
                icon={<UploadCloud size={16} className={isSyncing ? 'animate-pulse' : ''} />}
              >
                {isSyncing ? 'Syncing...' : 'Sync Now'}
              </Button>
              {needRefresh ? (
                <Button
                  size="sm"
                  onClick={updateApp}
                  icon={<RefreshCw size={16} />}
                >
                  Apply New Update
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isCheckingUpdate || !isOnline}
                  onClick={async () => {
                    const checked = await checkForUpdates();
                    if (checked) {
                      toast.success('Checked for app updates');
                    } else {
                      toast('You are on the latest version');
                    }
                  }}
                  icon={<RefreshCw size={16} className={isCheckingUpdate ? 'animate-spin' : ''} />}
                >
                  {isCheckingUpdate ? 'Checking...' : 'Check for Updates'}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Developer Info */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info size={24} />
              Developer Info
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-lg font-semibold">Hey, I'm Mehedi Hasan Rohan</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                I'm a CSE student at Daffodil International University. I built this project out of curiosity and
                a genuine need—managing a student household is tough! Use this app to make your day-to-day easier.
                It's currently focused on the essentials, so please don't try to break it. If you run into any issues
                or have suggestions, feel free to reach out.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="https://github.com/rav3n70-1"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-accent transition-colors"
                title="GitHub"
              >
                <Github size={18} />
                <span className="text-sm font-medium">GitHub</span>
              </a>
              <a
                href="https://ravensportfolio.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-accent transition-colors"
                title="Portfolio"
              >
                <Globe size={18} />
                <span className="text-sm font-medium">Portfolio</span>
              </a>
              <a
                href="https://www.linkedin.com/in/mehedi-hasan-rohan-62b5512aa/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-accent transition-colors"
                title="LinkedIn"
              >
                <Linkedin size={18} />
                <span className="text-sm font-medium">LinkedIn</span>
              </a>
              <a
                href="https://www.facebook.com/rav3n69"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-accent transition-colors"
                title="Facebook"
              >
                <Facebook size={18} />
                <span className="text-sm font-medium">Facebook</span>
              </a>
              <a
                href="https://www.instagram.com/ig_r4v39"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-accent transition-colors"
                title="Instagram"
              >
                <Instagram size={18} />
                <span className="text-sm font-medium">Instagram</span>
              </a>
            </div>
          </CardContent>
        </Card>

        {/* App Version */}
        <Card>
          <CardContent className="p-4 text-center text-sm text-muted-foreground">
            Meal Expense Tracker v1.0.0
          </CardContent>
        </Card>
        {/* Danger Zone */}
        <Card className="border-red-200 dark:border-red-900/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <SettingsIcon size={24} />
              Danger Zone
            </CardTitle>
            <CardDescription>
              Advanced actions for troubleshooting
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border border-red-100 dark:border-red-900/30 rounded-lg bg-red-50 dark:bg-red-900/10">
              <div>
                <h4 className="font-semibold text-red-700 dark:text-red-300">Recalculate Debts</h4>
                <p className="text-sm text-red-600/80 dark:text-red-400/80">
                  Manually trigger debt generation from expenses. Use this if debts are missing.
                </p>
              </div>
              <button
                onClick={async () => {
                  if (window.confirm('Are you sure? This will recalculate all debts based on current expenses.')) {
                    try {
                      await recalculateDebts();
                      alert('Debts recalculated successfully!');
                    } catch (error) {
                      console.error(error);
                      alert('Failed to recalculate debts.');
                    }
                  }
                }}
                className="px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-md text-sm font-medium transition-colors dark:bg-red-900/30 dark:hover:bg-red-900/50 dark:text-red-300 shrink-0 self-start sm:self-center"
              >
                Recalculate
              </button>
            </div>

            {role === 'manager' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border border-red-200 dark:border-red-900/50 rounded-lg bg-red-100/50 dark:bg-red-900/20 mt-4">
                <div>
                  <h4 className="font-semibold text-red-700 dark:text-red-300">Delete Household</h4>
                  <p className="text-sm text-red-600/80 dark:text-red-400/80">
                    Permanently delete this household and all its data. This action cannot be undone.
                  </p>
                </div>
                <button
                  onClick={async () => {
                    const confirmName = window.prompt(`Are you absolutely sure you want to delete ${household.name}?\n\nType the household name "${household.name}" to confirm:`);
                    if (confirmName === household.name) {
                      try {
                        await deleteHousehold();
                        // Deletion clears householdId from profile, which triggers redirect to Join/Create or auto-switch
                      } catch (error) {
                        console.error(error);
                        alert('Failed to delete household. ' + error.message);
                      }
                    } else if (confirmName !== null) {
                      alert('Household name did not match. Deletion cancelled.');
                    }
                  }}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-sm font-medium transition-colors shrink-0 self-start sm:self-center"
                >
                  Delete
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
};

export default Settings;

