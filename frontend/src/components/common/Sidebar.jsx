import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, PlusCircle, History, User,
  Package, ClipboardList, Clock, BarChart3, Users,
  Pill, ShieldCheck, Settings, LogOut, FileCheck, Home, QrCode, Truck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const Sidebar = ({ mobileOpen = false, onNavigate }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
  };

  const handleBackToHome = () => {
    navigate('/');
  };

  const getNavItems = () => {
    if (!user) return [];
    switch (user.role) {
      case 'DONOR':
        return [
          { icon: LayoutDashboard, label: 'Dashboard',      path: '/donor/dashboard' },
          { icon: PlusCircle,      label: 'Donate Medicine', path: '/donor/donate' },
          { icon: History,         label: 'My Donations',    path: '/donor/donations' },
        ];
      case 'RECIPIENT':
        return [
          { icon: LayoutDashboard, label: 'Dashboard',    path: '/recipient/dashboard' },
          { icon: Package,         label: 'Medicine Pool', path: '/recipient/medicines' },
          { icon: ClipboardList,   label: 'My Requests',  path: '/recipient/requests' },
          { icon: Clock,           label: 'Track Delivery', path: '/recipient/deliveries' },
        ];
      case 'PHARMACY':
        return [
          { icon: FileCheck,       label: 'License Verification', path: '/pharmacy/verification' },
          ...(user.verified ? [
            { icon: LayoutDashboard, label: 'Dashboard',            path: '/pharmacy/dashboard' },
            { icon: QrCode,          label: 'Verify Donations & QR', path: '/pharmacy/pending' },
            { icon: Truck,           label: 'Incoming Deliveries',   path: '/pharmacy/incoming' },
            { icon: Package,         label: 'Inventory',            path: '/pharmacy/inventory' },
            { icon: ClipboardList,   label: 'Requests',             path: '/pharmacy/requests' },
            { icon: BarChart3,       label: 'Reports',              path: '/pharmacy/reports' },
          ] : []),
          { icon: User,            label: 'Profile',              path: '/profile' },
        ];
      case 'ADMIN':
        return [
          { icon: LayoutDashboard, label: 'Dashboard',    path: '/admin/dashboard' },
          { icon: Users,           label: 'Users',        path: '/admin/users' },
          { icon: Pill,            label: 'Medicines',    path: '/admin/medicines' },
          { icon: ShieldCheck,     label: 'Verifications', path: '/admin/verifications' },
          { icon: BarChart3,       label: 'Reports',      path: '/admin/reports' },
          { icon: Settings,        label: 'Settings',     path: '/admin/settings' },
        ];
      case 'DOCTOR':
        return [
          { icon: FileCheck,       label: 'Verification', path: '/doctor/verification' },
          ...(user.verified ? [
            { icon: LayoutDashboard, label: 'Dashboard', path: '/doctor/dashboard' },
          ] : []),
          { icon: User,            label: 'Profile',   path: '/profile' },
        ];
      case 'DELIVERY_PARTNER':
        return [
          { icon: LayoutDashboard, label: 'Dashboard', path: '/delivery/dashboard' },
          { icon: History, label: 'History', path: '/delivery/history' },
          { icon: User, label: 'Profile', path: '/profile' },
        ];
      default:
        return [];
    }
  };

  const navItems = getNavItems();
  const isGuest = user?.isGuest;

  return (
    <div className={`w-64 max-w-[85vw] bg-surface border-r border-theme h-screen flex-col fixed left-0 top-0 z-40 transition-transform duration-200 ${
      mobileOpen ? 'flex translate-x-0' : 'hidden md:flex md:translate-x-0'
    }`}>

      {/* Logo */}
      <div className="h-16 flex items-center px-6 border-b border-theme shrink-0">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600 p-2 rounded-lg shadow-md shadow-blue-600/30">
            <Pill className="h-5 w-5 text-white" />
          </div>
          <span className="text-xl font-bold text-primary">MediCycle</span>
        </div>
      </div>

      {/* Nav Items */}
      <div className="flex-1 overflow-y-auto py-5 flex flex-col gap-0.5 px-3">
        {navItems.map((item, index) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={index}
              to={item.path}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600/15 text-blue-400 dark:bg-blue-500/20 dark:text-blue-400'
                    : 'text-muted hover:bg-surface2 hover:text-primary'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              {item.label}
            </NavLink>
          );
        })}
      </div>

      {/* Account action */}
      <div className="p-3 border-t border-theme shrink-0 space-y-1">
        {isGuest && (
          <button
            onClick={handleBackToHome}
            className="flex items-center gap-3 w-full px-3 py-2 text-sm font-medium text-blue-400 hover:bg-blue-500/10 rounded-lg transition-colors"
          >
            <Home className="h-5 w-5 shrink-0" />
            Back to Home
          </button>
        )}
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2 text-sm font-medium text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          {isGuest ? 'Exit Guest Mode' : 'Logout'}
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
