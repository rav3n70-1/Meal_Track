// Navigation bar component (controlled sidebar state, mobile-compact, safe-area aware)
import React from 'react';
import { motion } from 'framer-motion';
import { Menu, X, Moon, Sun, LogOut, ListTodo, WifiOff, UploadCloud } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePWA } from '../../context/PWAContext';
import Button from '../ui/Button';
import HouseholdSwitcher from './HouseholdSwitcher';

const Navbar = ({ isMenuOpen = false, onMenuToggle }) => {
  const { currentUser, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const { isOnline, pendingSyncCount, isSyncing } = usePWA();
  const location = useLocation();

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      // Silently handle sign out errors
    }
  };

  const handleMenuClick = () => {
    onMenuToggle?.(!isMenuOpen);
  };

  return (
    <nav className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 pt-[env(safe-area-inset-top)]">
      <div className="container mx-auto px-3 sm:px-4">
        <div className="flex h-14 sm:h-16 items-center justify-between gap-2">
          {/* Left: Hamburger + Brand */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleMenuClick}
              aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMenuOpen}
              className="lg:hidden p-2 -ml-1 rounded-lg text-foreground hover:text-primary hover:bg-accent transition-colors touch-manipulation"
            >
              {isMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>

            <Link to="/dashboard" className="flex items-center gap-2 min-w-0">
              <motion.div
                className="flex items-center gap-2"
                whileHover={{ scale: 1.02 }}
                transition={{ type: 'spring', stiffness: 400 }}
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
                  <span className="text-lg sm:text-xl font-bold leading-none">৳</span>
                </div>
                <h1 className="text-base sm:text-lg font-bold truncate hidden sm:block">
                  Meal Tracker
                </h1>
              </motion.div>
            </Link>
          </div>

          {/* Right Side Actions */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            {/* Compact Sync / Offline Status Indicator */}
            {(!isOnline || pendingSyncCount > 0 || isSyncing) && (
              <Link
                to="/settings"
                title={
                  !isOnline
                    ? pendingSyncCount > 0
                      ? `Offline (${pendingSyncCount} pending sync)`
                      : 'Offline mode'
                    : `Syncing ${pendingSyncCount} change(s)...`
                }
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                  !isOnline
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {!isOnline ? (
                  <WifiOff size={14} className="shrink-0" />
                ) : (
                  <UploadCloud size={14} className="shrink-0 animate-pulse" />
                )}
                {pendingSyncCount > 0 && <span>{pendingSyncCount}</span>}
              </Link>
            )}

            {/* Shopping List Quick Link */}
            <Link
              to="/shopping-list"
              aria-label="Shopping List"
              title="Shopping List"
              className={`p-2 rounded-lg transition-colors touch-manipulation ${
                location.pathname === '/shopping-list'
                  ? 'bg-primary/10 text-primary'
                  : 'text-foreground hover:bg-accent'
              }`}
            >
              <ListTodo size={19} />
            </Link>

            {/* Theme Toggle - accessible on all screen sizes */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={theme === 'light' ? 'Dark Mode' : 'Light Mode'}
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-lg inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:bg-accent transition-colors touch-manipulation"
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
              <span className="hidden md:inline">{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>

            {/* User Menu & Household Switcher */}
            {currentUser && (
              <div className="flex items-center gap-1 sm:gap-2.5">
                <HouseholdSwitcher />

                <Link
                  to="/profile"
                  className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-accent hover:bg-accent/80 rounded-lg transition-colors"
                >
                  {currentUser.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt={currentUser.displayName}
                      className="w-6 h-6 rounded-full"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-semibold">
                      {currentUser.displayName?.[0]?.toUpperCase() || 'U'}
                    </div>
                  )}
                  <span className="text-sm font-medium max-w-[120px] truncate">
                    {currentUser.displayName}
                  </span>
                </Link>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSignOut}
                  icon={<LogOut size={18} />}
                  aria-label={t('logout')}
                  title={t('logout')}
                  className="px-2 sm:px-3 text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <span className="hidden lg:inline">{t('logout')}</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
