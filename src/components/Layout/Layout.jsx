// Main layout wrapper component with persistent shell support across routes
import React, { createContext, useContext, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { motion } from 'framer-motion';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

const LayoutShellContext = createContext(false);

export const AppLayoutShell = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <LayoutShellContext.Provider value={true}>
      <div className="min-h-screen bg-background">
        <Navbar onMenuToggle={setSidebarOpen} />

        <div className="flex">
          <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

          <main className="flex-1 lg:ml-64 min-h-[calc(100vh-4rem)]">
            <div className="container mx-auto px-4 py-6">
              <Outlet />
            </div>
          </main>
        </div>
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
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar onMenuToggle={setSidebarOpen} />

      <div className="flex">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="flex-1 lg:ml-64 min-h-[calc(100vh-4rem)]">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="container mx-auto px-4 py-6"
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
