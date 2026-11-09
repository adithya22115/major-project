import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, RefreshCw, LogOut, ShieldAlert, ArrowLeft } from 'lucide-react';
import { toast } from 'react-hot-toast';
import Navbar from '../../components/common/Navbar';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const DeliveryPendingPage = () => {
  const { user, logout, setUser } = useAuth();
  const [checking, setChecking] = useState(false);
  const navigate = useNavigate();

  const handleCheckStatus = async () => {
    setChecking(true);
    try {
      const response = await api.get('/users/profile/me');
      const latestUser = response.data;
      if (latestUser && latestUser.isVerified) {
        const updated = {
          ...user,
          verified: true,
          isVerified: true,
        };
        localStorage.setItem('user', JSON.stringify(updated));
        if (setUser) setUser(updated);
        toast.success('Your account has been verified! Welcome to MediCycle Delivery.');
        navigate('/delivery/dashboard', { replace: true });
      } else {
        toast('Your application is still under review by our admin team.', {
          icon: '⏳',
        });
      }
    } catch {
      toast.error('Could not verify status. Please try again shortly.');
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      localStorage.clear();
      window.location.href = '/login?tab=delivery';
    }
  };

  return (
    <div className="min-h-screen bg-page flex flex-col font-sans">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center bg-surface border border-theme rounded-3xl p-8 sm:p-10 shadow-2xl space-y-6">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Clock className="w-8 h-8 animate-pulse" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-primary">Approval Pending</h1>
            <p className="text-sm text-muted leading-relaxed">
              Your delivery partner registration has been received. An administrator must verify your account before you can accept and manage live delivery jobs.
            </p>
          </div>

          <div className="bg-surface2/60 border border-theme rounded-2xl p-4 text-xs text-muted text-left space-y-2">
            <div className="flex items-start gap-2 text-primary font-medium">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>Standard verification review typically takes 12–24 hours.</span>
            </div>
            <p className="pl-6 text-subtle">
              Once approved, you will immediately have access to real-time medicine pickup requests in your area.
            </p>
          </div>

          {/* Action buttons */}
          <div className="space-y-3 pt-2">
            <button
              onClick={handleCheckStatus}
              disabled={checking}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-all shadow-md shadow-blue-600/30 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking Status...' : 'Check Approval Status'}
            </button>

            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-theme hover:bg-surface2 text-muted hover:text-red-400 font-medium text-sm transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign Out / Switch Account
            </button>
          </div>

          <div className="pt-2 border-t border-theme">
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-primary transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" /> Return to Homepage
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default DeliveryPendingPage;
