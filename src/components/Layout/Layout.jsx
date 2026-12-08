// Main layout wrapper component with persistent shell & mobile bottom navigation bar
import React, { createContext, useContext, useState, useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Receipt, DollarSign, Building2, Menu } from 'lucide-react';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

const LayoutShellContext = createContext(false);

const MobileBottomNav = ({ onMoreClick, isDrawerOpen }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const items = [
    { path: '/dashboard', label: 'Home', icon: Home },
    { path: '/expenses', label: 'Expenses', icon: Receipt },
    { path: '/debts', label: 'Debts', icon: DollarSign },
    { path: '/rent-bills', label: 'Bills', icon: Building2 },
  ];

  const isMoreActive =
    isDrawerOpen || !items.some((item) => location.pathname === item.path);

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 backdrop-blur-md supports-[backdrop-filter]:bg-card/85 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = !isDrawerOpen && location.pathname === item.path;
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors touch-manipulation ${
                isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <div
                className={`px-3 py-1 rounded-full transition-colors ${
                  isActive ? 'bg-primary/15' : ''
                }`}
              >
                <Icon size={20} strokeWidth={isActive ? 2.4 : 2} />
              </div>
              <span className="text-[11px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onMoreClick}
          className={`flex flex-col items-center justify-center gap-0.5 transition-colors touch-manipulation ${
            isMoreActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <div
            className={`px-3 py-1 rounded-full transition-colors ${
              isMoreActive ? 'bg-primary/15' : ''
            }`}
          >
            <Menu size={20} strokeWidth={isMoreActive ? 2.4 : 2} />
          </div>
          <span className="text-[11px] font-medium leading-none">More</span>
        </button>
      </div>
    </nav>
  );
};

export const AppLayoutShell = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Lock background scroll on mobile when navigation drawer is open
  useEffect(() => {
    if (sidebarOpen && window.innerWidth < 1024) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [sidebarOpen]);

  // Close drawer on Escape
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  return (
    <LayoutShellContext.Provider value={true}>
      <div className="min-h-[100dvh] bg-background flex flex-col">
        <Navbar
          isMenuOpen={sidebarOpen}
          onMenuToggle={(next) =>
            setSidebarOpen((prev) => (typeof next === 'boolean' ? next : !prev))
          }
        />

        <div className="flex flex-1 min-w-0">
          <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

          <main className="flex-1 min-w-0 lg:ml-64 min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)]">
            <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-10">
              <Outlet />
            </div>
          </main>
        </div>

        <MobileBottomNav
          isDrawerOpen={sidebarOpen}
          onMoreClick={() => setSidebarOpen((prev) => !prev)}
        />
      </div>
    </LayoutShellContext.Provider>
  );
};

const Layout = ({ children }) => {
  const insideShell = useContext(LayoutShellContext);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (insideShell) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="min-w-0"
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col">
      <Navbar
        isMenuOpen={sidebarOpen}
        onMenuToggle={(next) =>
          setSidebarOpen((prev) => (typeof next === 'boolean' ? next : !prev))
        }
      />

      <div className="flex flex-1 min-w-0">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="flex-1 min-w-0 lg:ml-64 min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)]">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="container mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-10"
          >
            {children}
          </motion.div>
        </main>
      </div>

      <MobileBottomNav
        isDrawerOpen={sidebarOpen}
        onMoreClick={() => setSidebarOpen((prev) => !prev)}
      />
    </div>
  );
};

export default Layout;
