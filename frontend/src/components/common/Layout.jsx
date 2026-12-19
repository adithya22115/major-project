import React, { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Sidebar from './Sidebar';
import ThemeToggle from './ThemeToggle';
import { useAuth } from '../../context/AuthContext';
import { Menu, Bell } from 'lucide-react';
import WorkAssistantWidget from './WorkAssistantWidget';

const Layout = () => {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const getPageTitle = () => {
    const path = location.pathname;
    if (path.includes('dashboard'))    return 'Dashboard';
    if (path.includes('donate'))       return 'Donate Medicine';
    if (path.includes('donations'))    return 'Donation History';
    if (path.includes('medicines'))    return 'Medicine Pool';
    if (path.includes('requests'))     return 'Requests';
    if (path.includes('deliveries'))  return 'Track Delivery';
    if (path.includes('pending'))      return 'Pending Donations';
    if (path.includes('inventory'))    return 'Inventory';
    if (path.includes('users'))        return 'User Management';
    if (path.includes('reports'))      return 'Reports';
    if (path.includes('settings'))     return 'Settings';
    if (path.includes('profile'))      return 'Profile';
    if (path.includes('notifications'))return 'Notifications';
    return 'MediCycle';
  };

  return (
    <div className="min-h-screen bg-page flex transition-colors duration-200">
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'var(--color-bg-surface)',
            color: 'var(--color-text-primary)',
            border: '1px solid var(--color-border)',
          },
        }}
      />

      {/* Desktop Sidebar */}
      <Sidebar mobileOpen={mobileMenuOpen} onNavigate={() => setMobileMenuOpen(false)} />

      {/* Main Content Wrapper */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen transition-all duration-300">

        {/* Top Header */}
        <header className="h-16 bg-surface border-b border-theme flex items-center justify-between px-4 sm:px-6 z-30 sticky top-0">
          <div className="flex items-center gap-4">
            <button
              className="md:hidden p-2 -ml-2 text-muted hover:bg-surface2 rounded-lg"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              <Menu className="h-6 w-6" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm">
              <span className="text-subtle capitalize">{user?.role?.toLowerCase()?.replaceAll('_', ' ') || 'Workspace'}</span>
              <span className="text-subtle">/</span>
              <h1 className="text-base font-semibold font-display text-primary">
                {getPageTitle()}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Theme Toggle */}
            <ThemeToggle />

            <Link
              to="/notifications"
              className="p-2 text-muted hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-surface2 rounded-full transition-colors relative"
            >
              <Bell className="h-5 w-5" />
              <span className="absolute top-1 right-1 h-2 w-2 bg-emerald-600 rounded-full" />
            </Link>

            {/* User Info */}
            <div className="flex items-center gap-3 pl-3 border-l border-theme">
              <div className="h-8 w-8 rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold text-sm">
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="hidden sm:block">
                <p className="text-sm font-medium text-primary">{user?.name || 'User'}</p>
                <p className="text-xs text-muted capitalize">
                  {user?.role?.toLowerCase()?.replaceAll('_', ' ')}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 p-4 pb-28 sm:p-6 sm:pb-28 lg:p-8 lg:pb-32 overflow-x-hidden bg-page">
          <div className="max-w-[1440px] mx-auto w-full">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/80 z-30 md:hidden backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      {user && <WorkAssistantWidget />}
    </div>
  );
};

export default Layout;
