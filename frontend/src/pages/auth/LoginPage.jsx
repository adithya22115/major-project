import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Navbar from '../../components/common/Navbar';
import { LogIn, ShieldCheck, Building2, Stethoscope, Loader2, Eye, EyeOff, Truck } from 'lucide-react';

const LoginPage = ({ staffOnly = false, defaultTab = null }) => {
  const [searchParams] = useSearchParams();
  const queryTab = searchParams.get('tab') || defaultTab;
  const initialTab = queryTab && ['admin', 'pharmacy', 'doctor', 'delivery'].includes(queryTab.toLowerCase())
    ? queryTab.toLowerCase()
    : (staffOnly ? 'doctor' : 'admin');

  const [activeTab, setActiveTab] = useState(initialTab);
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, logout, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (queryTab && ['admin', 'pharmacy', 'doctor', 'delivery'].includes(queryTab.toLowerCase())) {
      setActiveTab(queryTab.toLowerCase());
    }
  }, [queryTab]);

  useEffect(() => {
    if (!user || user?.isGuest) return;

    let redirectPath = '/';
    switch (user.role) {
      case 'ADMIN': redirectPath = '/admin/dashboard'; break;
      case 'PHARMACY': redirectPath = user.verified ? '/pharmacy/dashboard' : '/pharmacy/verification'; break;
      case 'DOCTOR': redirectPath = user.verified ? '/doctor/dashboard' : '/doctor/verification'; break;
      case 'DELIVERY_PARTNER': redirectPath = user.verified ? '/delivery/dashboard' : '/delivery/pending'; break;
      case 'DONOR': redirectPath = '/donor/dashboard'; break;
      case 'RECIPIENT': redirectPath = '/recipient/dashboard'; break;
      default: redirectPath = '/';
    }
    navigate(redirectPath, { replace: true });
  }, [user, navigate]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const isAdmin = activeTab === 'admin';
  const isDoctor = activeTab === 'doctor';
  const isPharmacy = activeTab === 'pharmacy';
  const isDelivery = activeTab === 'delivery';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await login(formData.email, formData.password, rememberMe);
      const loggedUser = result?.user;
      const userRole = loggedUser?.role;
      const isVerified = loggedUser?.verified;

      if (staffOnly && !['DOCTOR', 'PHARMACY', 'ADMIN', 'DELIVERY_PARTNER'].includes(userRole)) {
        logout();
        throw new Error('Staff Login is only for doctors, pharmacists, delivery partners, and administrators.');
      }
      if (isAdmin && userRole !== 'ADMIN') {
        logout();
        throw new Error('This login tab is for administrator accounts only.');
      }
      if (isDoctor && userRole !== 'DOCTOR') {
        logout();
        throw new Error('This login tab is for doctor accounts only. Please use the appropriate tab.');
      }
      if (isPharmacy && userRole !== 'PHARMACY') {
        logout();
        throw new Error('This login tab is for pharmacy accounts only. Please use the appropriate tab.');
      }
      if (isDelivery && userRole !== 'DELIVERY_PARTNER' && userRole !== 'ADMIN') {
        logout();
        throw new Error('This login tab is for delivery partner accounts only. Please use the appropriate tab.');
      }

      // Explicit role-based navigation upon successful login
      let targetPath = '/';
      switch (userRole) {
        case 'ADMIN': targetPath = '/admin/dashboard'; break;
        case 'PHARMACY': targetPath = isVerified ? '/pharmacy/dashboard' : '/pharmacy/verification'; break;
        case 'DOCTOR': targetPath = isVerified ? '/doctor/dashboard' : '/doctor/verification'; break;
        case 'DELIVERY_PARTNER': targetPath = isVerified ? '/delivery/dashboard' : '/delivery/pending'; break;
        case 'DONOR': targetPath = '/donor/dashboard'; break;
        case 'RECIPIENT': targetPath = '/recipient/dashboard'; break;
        default: targetPath = '/';
      }
      navigate(targetPath, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-page flex flex-col font-sans">
      <Navbar />

      <div className="flex-1 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full">
          <div className="bg-surface rounded-2xl shadow-xl border border-theme overflow-hidden">
            {/* Card Header */}
            <div className={`px-6 py-8 text-center transition-colors duration-300 ${
              isAdmin
                ? 'bg-gradient-to-r from-slate-700 to-slate-800'
                : isDoctor
                ? 'bg-gradient-to-r from-indigo-700 to-purple-800'
                : isPharmacy
                ? 'bg-gradient-to-r from-emerald-700 to-teal-800'
                : 'bg-gradient-to-r from-cyan-700 to-blue-800'
            }`}>
              <div className="mx-auto bg-white/20 h-16 w-16 rounded-full flex items-center justify-center mb-4 backdrop-blur-sm border border-white/30">
                {isAdmin ? (
                  <ShieldCheck className="h-8 w-8 text-white" />
                ) : isDoctor ? (
                  <Stethoscope className="h-8 w-8 text-white" />
                ) : isPharmacy ? (
                  <Building2 className="h-8 w-8 text-white" />
                ) : (
                  <Truck className="h-8 w-8 text-white" />
                )}
              </div>
              <h2 className="text-3xl font-extrabold text-white tracking-tight">
                {isAdmin ? 'Admin Portal' : isDoctor ? 'Doctor Portal' : isPharmacy ? 'Pharmacist Portal' : 'Delivery Portal'}
              </h2>
              <p className="mt-2 text-white/70">
                {isAdmin
                  ? 'Sign in to manage MediCycle'
                  : isDoctor
                  ? 'Sign in to manage patient consultations'
                  : isPharmacy
                  ? 'Sign in to verify and manage donations'
                  : 'Sign in to accept and manage deliveries'}
              </p>
            </div>

            {/* Tab Switcher */}
            <div className="flex border-b border-theme overflow-x-auto">
              <button
                type="button"
                onClick={() => { setActiveTab('admin'); setError(''); setFormData({ email: '', password: '' }); }}
                className={`flex-1 min-w-[70px] py-3 text-xs sm:text-sm font-semibold text-center transition-colors ${
                  isAdmin
                    ? 'text-slate-300 border-b-2 border-slate-400 bg-surface2/40'
                    : 'text-muted hover:text-primary'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4 inline mr-1 -mt-0.5" />
                Admin
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('pharmacy'); setError(''); setFormData({ email: '', password: '' }); }}
                className={`flex-1 min-w-[80px] py-3 text-xs sm:text-sm font-semibold text-center transition-colors ${
                  isPharmacy
                    ? 'text-emerald-400 border-b-2 border-emerald-400 bg-surface2/40'
                    : 'text-muted hover:text-primary'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 inline mr-1 -mt-0.5" />
                Pharmacist
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('doctor'); setError(''); setFormData({ email: '', password: '' }); }}
                className={`flex-1 min-w-[70px] py-3 text-xs sm:text-sm font-semibold text-center transition-colors ${
                  isDoctor
                    ? 'text-indigo-400 border-b-2 border-indigo-400 bg-surface2/40'
                    : 'text-muted hover:text-primary'
                }`}
              >
                <Stethoscope className="h-3.5 w-3.5 sm:h-4 sm:w-4 inline mr-1 -mt-0.5" />
                Doctor
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab('delivery'); setError(''); setFormData({ email: '', password: '' }); }}
                className={`flex-1 min-w-[80px] py-3 text-xs sm:text-sm font-semibold text-center transition-colors ${
                  isDelivery
                    ? 'text-cyan-400 border-b-2 border-cyan-400 bg-surface2/40'
                    : 'text-muted hover:text-primary'
                }`}
              >
                <Truck className="h-3.5 w-3.5 sm:h-4 sm:w-4 inline mr-1 -mt-0.5" />
                Delivery
              </button>
            </div>

            {/* Card Body */}
            <div className="p-8">
              {error && (
                <div className="mb-6 bg-red-500/10 border border-red-500/40 p-4 rounded-xl">
                  <p className="text-sm text-red-400">{error}</p>
                </div>
              )}

              <form className="space-y-5" onSubmit={handleSubmit}>
                <div>
                  <label className="block text-sm font-medium text-muted mb-1.5">Email Address</label>
                  <input
                    name="email"
                    type="email"
                    required
                    className="block w-full px-4 py-3 bg-surface2 border border-theme rounded-xl text-primary placeholder-subtle text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                    placeholder={
                      isAdmin
                        ? "admin@medicycle.com"
                        : isDoctor
                        ? "doctor@medicycle.com"
                        : isPharmacy
                        ? "pharmacy@example.com"
                        : "delivery@example.com"
                    }
                    value={formData.email}
                    onChange={handleChange}
                  />
                </div>

                <div className="relative">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-medium text-muted">Password</label>
                    <Link to="/forgot-password" className="text-sm font-medium text-blue-500 hover:text-blue-400">
                      Forgot password?
                    </Link>
                  </div>
                  <input
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    className="block w-full px-4 py-3 bg-surface2 border border-theme rounded-xl text-primary placeholder-subtle text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors pr-10"
                    placeholder="Enter your password"
                    value={formData.password}
                    onChange={handleChange}
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-muted hover:text-primary hover:text-blue-400"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="flex items-center">
                  <input
                    id="remember-me"
                    name="remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 accent-blue-500 rounded border-theme bg-surface2"
                  />
                  <label htmlFor="remember-me" className="ml-2 block text-sm text-muted">
                    Remember me
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-bold text-white transition-all shadow-md ${
                    isAdmin
                      ? 'bg-slate-600 hover:bg-slate-500 shadow-slate-600/20 hover:shadow-slate-600/40'
                      : isDoctor
                      ? 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/20 hover:shadow-indigo-600/40'
                      : isPharmacy
                      ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20 hover:shadow-emerald-600/40'
                      : 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-600/20 hover:shadow-cyan-600/40'
                  } disabled:opacity-60`}
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <><LogIn className="h-5 w-5" /> Sign In</>
                  )}
                </button>

                {isDelivery && (
                  <div className="pt-2 text-center">
                    <p className="text-sm text-muted">
                      New to MediCycle?{' '}
                      <Link
                        to="/delivery/register"
                        className="font-semibold text-cyan-400 hover:text-cyan-300 underline underline-offset-2 transition-colors"
                      >
                        Register as a Delivery Agent here →
                      </Link>
                    </p>
                  </div>
                )}
              </form>
            </div>

            {/* Footer hint */}
            <div className="bg-surface2/50 px-8 py-5 border-t border-theme text-center space-y-3">
              {isDelivery ? (
                <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-center">
                  <p className="text-sm text-cyan-300 font-medium">
                    New delivery agent?{' '}
                    <Link
                      to="/delivery/register"
                      className="font-bold underline hover:text-cyan-200 ml-1"
                    >
                      Click here to Register
                    </Link>
                  </p>
                </div>
              ) : isDoctor ? (
                <p className="text-sm text-muted">
                  New Doctor?{' '}
                  <Link
                    to="/doctor-register"
                    className="font-semibold text-indigo-400 hover:text-indigo-300"
                  >
                    Register as a doctor
                  </Link>
                </p>
              ) : isPharmacy ? (
                <p className="text-sm text-muted">
                  New Pharmacist?{' '}
                  <Link
                    to="/pharmacy-register"
                    className="font-semibold text-emerald-400 hover:text-emerald-300"
                  >
                    Register your pharmacy
                  </Link>
                </p>
              ) : (
                <p className="text-sm text-muted">
                  Looking to join as a partner?{' '}
                  <Link to="/register" className="font-semibold text-blue-400 hover:text-blue-300">
                    View Registration Options
                  </Link>
                </p>
              )}

              {/* Quick links to registration & login across portals */}
              <div className="pt-2 border-t border-theme/60 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
                <Link to="/delivery/register" className="text-cyan-400 hover:underline">
                  Deliver with Us
                </Link>
                <span>•</span>
                <Link to="/register" className="text-blue-400 hover:underline">
                  All Registrations
                </Link>
                <span>•</span>
                <Link to="/" className="text-muted hover:text-primary hover:underline">
                  Homepage
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
