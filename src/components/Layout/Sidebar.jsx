// Sidebar navigation component with persistent scroll, PWA install action, and mobile drawer UX
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Home, 
  Receipt, 
  Users, 
  Settings, 
  TrendingUp,
  FileText,
  UserCircle,
  DollarSign,
  Wallet,
  Building2,
  ListTodo,
  CalendarDays,
  Package,
  Download
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useHousehold } from '../../context/HouseholdContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePWA } from '../../context/PWAContext';

const Sidebar = ({ isOpen, onClose }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { getUserRole } = useHousehold();
  const { t } = useLanguage();
  const { canInstall, promptInstall } = usePWA();
  const role = getUserRole();

  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const asideRef = useRef(null);

  useLayoutEffect(() => {
    const saved = sessionStorage.getItem('mealtracker_sidebar_scroll');
    if (saved && asideRef.current) {
      const top = parseInt(saved, 10);
      if (!Number.isNaN(top)) {
        asideRef.current.scrollTop = top;
      }
    }
  }, []);

  const handleSidebarScroll = (e) => {
    sessionStorage.setItem('mealtracker_sidebar_scroll', String(e.currentTarget.scrollTop));
  };

  useEffect(() => {
    const checkScreenSize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile && isOpen) {
        onClose?.();
      }
    };

    checkScreenSize();
    window.addEventListener('resize', checkScreenSize);
    return () => window.removeEventListener('resize', checkScreenSize);
  }, [isOpen, onClose]);

  const navigationGroups = [
    {
      label: 'Main',
      items: [
        { path: '/dashboard', label: t('dashboard'), icon: Home }
      ]
    },
    {
      label: 'Household Operations',
      items: [
        { path: '/shopping-list', label: 'Shopping List', icon: ListTodo },
        { path: '/meal-plan', label: 'Meal Plan', icon: CalendarDays },
        { path: '/pantry', label: 'Pantry / Inventory', icon: Package },
        { path: '/members', label: t('members'), icon: Users }
      ]
    },
    {
      label: 'Finances',
      items: [
        { path: '/expenses', label: t('expenses'), icon: Receipt },
        { path: '/debts', label: 'Debts', icon: DollarSign },
        { path: '/rent-bills', label: 'Rent & Bills', icon: Building2 },
        { path: '/personal-expenses', label: 'Personal Expenses', icon: Wallet }
      ]
    },
    {
      label: 'Other',
      items: [
        { path: '/activity', label: t('activity'), icon: FileText },
        ...(role === 'manager' ? [{ path: '/reports', label: t('reports'), icon: TrendingUp }] : []),
        { path: '/profile', label: 'My Profile', icon: UserCircle },
        { path: '/settings', label: t('settings'), icon: Settings }
      ]
    }
  ];

  const handleNavigation = (path) => {
    navigate(path);
    if (window.innerWidth < 1024) {
      onClose?.();
    }
  };

  const handleInstallClick = async () => {
    if (window.innerWidth < 1024) {
      onClose?.();
    }
    await promptInstall();
  };

  return (
    <>
      {/* Mobile Overlay */}
      <AnimatePresence>
        {isOpen && isMobile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        ref={asideRef}
        onScroll={handleSidebarScroll}
        initial={false}
        animate={{
          x: isMobile ? (isOpen ? 0 : -280) : 0,
        }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="fixed left-0 top-[calc(3.5rem+env(safe-area-inset-top))] sm:top-[calc(4rem+env(safe-area-inset-top))] bottom-0 w-64 max-w-[82vw] bg-card border-r border-border z-50 lg:z-30 overflow-y-auto overscroll-contain shadow-xl lg:shadow-none"
      >
        <nav className="p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-6 space-y-2">
          {/* Mobile User Profile Summary */}
          {currentUser && (
            <div className="lg:hidden mb-3 p-3 bg-accent/60 rounded-lg flex items-center gap-3">
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName}
                  className="w-9 h-9 rounded-full shrink-0 border border-border"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-semibold shrink-0">
                  {currentUser.displayName?.[0]?.toUpperCase() || 'U'}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{currentUser.displayName}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {role === 'manager' ? t('manager') : t('member')}
                </p>
              </div>
            </div>
          )}

          {role && (
            <div className="hidden lg:block mb-4 p-3 bg-primary/10 rounded-lg">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">
                Your Role
              </p>
              <p className="text-sm font-semibold text-primary capitalize">
                {role === 'manager' ? t('manager') : t('member')}
              </p>
            </div>
          )}

          {navigationGroups.map((group, groupIndex) => (
            <div key={group.label} className={groupIndex > 0 ? 'pt-2 border-t border-border mt-2' : ''}>
              <p className="px-4 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.path;

                  return (
                    <motion.button
                      key={item.path}
                      type="button"
                      onClick={() => handleNavigation(item.path)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all touch-manipulation ${
                        isActive
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'hover:bg-accent text-foreground'
                      }`}
                      whileHover={{ scale: 1.01, x: 2 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Icon size={19} className="shrink-0" />
                      <span className="font-medium text-sm truncate">{item.label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Install App Action (shown whenever installable on Android/Chrome/Edge or iOS Safari) */}
          {canInstall && (
            <div className="pt-3 mt-3 border-t border-border">
              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-medium text-sm transition-colors touch-manipulation"
              >
                <Download size={18} className="shrink-0" />
                <span>Install App</span>
              </button>
            </div>
          )}
        </nav>
      </motion.aside>
    </>
  );
};

export default Sidebar;
