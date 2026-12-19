import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, PlusCircle, History, User,
  Package, ClipboardList, Clock, BarChart3, Users,
  Pill, ShieldCheck, Settings, LogOut, FileCheck, QrCode, Truck, FlaskConical
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';

const TESTING_ROLES = [
  { value: 'DONOR', label: 'Donor' },
  { value: 'RECIPIENT', label: 'Recipient' },
  { value: 'PHARMACY', label: 'Pharmacy' },
  { value: 'DOCTOR', label: 'Doctor' },
  { value: 'DELIVERY_PARTNER', label: 'Delivery Partner' },
  { value: 'ADMIN', label: 'Admin' },
];

const getTestingDestination = (role, verified) => {
  switch (role) {
    case 'DONOR': return '/donor/dashboard';
    case 'RECIPIENT': return '/recipient/dashboard';
    case 'PHARMACY': return verified ? '/pharmacy/dashboard' : '/pharmacy/verification';
    case 'DOCTOR': return verified ? '/doctor/dashboard' : '/doctor/verification';
    case 'DELIVERY_PARTNER': return verified ? '/delivery/dashboard' : '/delivery/pending';
    case 'ADMIN': return '/admin/dashboard';
    default: return '/';
  }
};

const Sidebar = ({ mobileOpen = false, onNavigate }) => {
  const { user, logout, testingModeEnabled, switchTestingRole } = useAuth();
  const navigate = useNavigate();
  const [switchingRole, setSwitchingRole] = useState(false);
  const [testVerified, setTestVerified] = useState(true);

  const handleRoleSwitch = async (targetRole, verifiedFlag = testVerified) => {
    setSwitchingRole(true);
    try {
      const updated = await switchTestingRole(targetRole, verifiedFlag);
      toast.success(`Switched to ${updated.role.replaceAll('_', ' ')}${updated.verified ? '' : ' (Pending)'}`);
      onNavigate?.();
      navigate(getTestingDestination(updated.role, updated.verified), { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Role switching is unavailable');
    } finally {
      setSwitchingRole(false);
    }
  };

  const handleLogout = () => {
    logout();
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
        return user.verified ? [
            { icon: LayoutDashboard, label: 'Dashboard',            path: '/pharmacy/dashboard' },
            { icon: QrCode,          label: 'Verify Donations & QR', path: '/pharmacy/pending' },
            { icon: Truck,           label: 'Incoming Deliveries',   path: '/pharmacy/incoming' },
            { icon: Package,         label: 'Inventory',            path: '/pharmacy/inventory' },
            { icon: ClipboardList,   label: 'Requests',             path: '/pharmacy/requests' },
            { icon: BarChart3,       label: 'Reports',              path: '/pharmacy/reports' },
          ] : [
            { icon: FileCheck, label: 'License Verification', path: '/pharmacy/verification' },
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
        return user.verified ? [
          { icon: LayoutDashboard, label: 'Dashboard', path: '/doctor/dashboard' },
          { icon: User, label: 'Profile', path: '/profile' },
        ] : [
          { icon: FileCheck, label: 'Verification', path: '/doctor/verification' },
        ];
      case 'DELIVERY_PARTNER':
        return user.verified ? [
          { icon: LayoutDashboard, label: 'Dashboard', path: '/delivery/dashboard' },
          { icon: History, label: 'History', path: '/delivery/history' },
          { icon: User, label: 'Profile', path: '/profile' },
        ] : [
          { icon: Clock, label: 'Approval Pending', path: '/delivery/pending' },
        ];
      default:
        return [];
    }
  };

  const navItems = getNavItems();
  return (
    <div className={`w-64 max-w-[85vw] bg-surface border-r border-theme h-screen flex-col fixed left-0 top-0 z-40 transition-transform duration-200 ${
      mobileOpen ? 'flex translate-x-0' : 'hidden md:flex md:translate-x-0'
    }`}>

      {/* Logo */}
      <div className="h-16 flex items-center px-6 border-b border-theme shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="bg-emerald-600 p-2 rounded-lg">
            <Pill className="h-5 w-5 text-white" />
          </div>
          <span className="text-xl font-bold font-display text-primary">MediCycle</span>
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
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors transition-clinical ${
                  isActive
                    ? 'bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400'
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

      {/* Testing Mode Role Switcher */}
      {testingModeEnabled && user && (
        <div className="mx-3 mb-3 p-3 rounded-xl bg-surface2 border border-theme space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <FlaskConical className="h-3.5 w-3.5" /> Testing Mode
            </span>
            {['PHARMACY', 'DOCTOR', 'DELIVERY_PARTNER'].includes(user.role) && (
              <button
                type="button"
                disabled={switchingRole}
                onClick={() => {
                  const next = !testVerified;
                  setTestVerified(next);
                  handleRoleSwitch(user.role, next);
                }}
                className="text-[11px] font-medium px-2 py-0.5 rounded border border-theme bg-surface text-primary hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
              >
                {user.verified ? 'Verified' : 'Pending'}
              </button>
            )}
          </div>
          <select
            aria-label="Switch testing role"
            disabled={switchingRole}
            value={user.role}
            onChange={(e) => handleRoleSwitch(e.target.value, testVerified)}
            className="w-full rounded-lg bg-surface border border-theme text-xs font-medium text-primary px-2.5 py-1.5 focus:outline-none focus:border-emerald-600"
          >
            {TESTING_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Account action */}
      <div className="p-3 border-t border-theme shrink-0 space-y-1">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2 text-sm font-medium text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          Logout
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
