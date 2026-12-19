import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Pill, Menu, X, Heart, Package, ChevronDown, LogIn, Truck, UserPlus } from 'lucide-react';
import ThemeToggle from './ThemeToggle';

const Navbar = ({ showCommunityActions = false }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  const handleNavClick = (e, targetHash) => {
    e.preventDefault();
    setMobileOpen(false);

    if (location.pathname === '/') {
      if (!targetHash) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const id = targetHash.replace('#', '');
        const elem = document.getElementById(id);
        if (elem) {
          elem.scrollIntoView({ behavior: 'smooth' });
        }
      }
    } else {
      navigate('/' + (targetHash || ''));
    }
  };

  const handleDonateClick = () => {
    navigate('/donor/login');
    setMobileOpen(false);
  };

  const handleFindClick = () => {
    navigate('/recipient/login');
    setMobileOpen(false);
  };

  // Close "More" dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const isAuthPage = [
    '/login', '/staff-login', '/register', '/pharmacy-register', '/admin/login', '/pharmacy/login', '/doctor/login', '/donor/login', '/recipient/login', '/delivery/login', '/admin/forgot-password', '/pharmacy/forgot-password', '/doctor/forgot-password', '/donor/forgot-password', '/recipient/forgot-password', '/delivery/forgot-password',
    '/doctor-register', '/delivery/register', '/delivery-register', '/donor/register', '/recipient/register',
    '/delivery/pending', '/forgot-password', '/reset-password'
  ].some(path => location.pathname.startsWith(path));

  return (
    <nav className="sticky top-0 z-50 w-full bg-surface border-b border-theme shadow-sm transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">

          {/* Logo */}
          <div className="flex-shrink-0 flex items-center">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="bg-emerald-600 p-2 rounded-lg">
                <Pill className="h-6 w-6 text-white" />
              </div>
              <span className="text-xl font-bold font-display text-primary">MediCycle</span>
            </Link>
          </div>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center space-x-8">
            <Link
              to="/"
              className="text-muted hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors whitespace-nowrap"
            >
              Home
            </Link>
            {!isAuthPage && (
              <>
                <a
                  href="/#about"
                  onClick={(e) => handleNavClick(e, '#about')}
                  className="text-muted hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors whitespace-nowrap"
                >
                  About
                </a>
                <a
                  href="/#how-it-works"
                  onClick={(e) => handleNavClick(e, '#how-it-works')}
                  className="text-muted hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors whitespace-nowrap"
                >
                  How It Works
                </a>
              </>
            )}
          </div>

          {/* Desktop Right Buttons: Theme Toggle, More dropdown, Find Medicines, Donate */}
          <div className="hidden md:flex items-center space-x-3">
            <ThemeToggle />
            {showCommunityActions && (
              <>
                {/* "More" dropdown for staff login and delivery agent login */}
                <div className="relative" ref={moreRef}>
                  <button
                    onClick={() => setMoreOpen(!moreOpen)}
                    className="flex items-center gap-1 text-muted hover:text-emerald-600 dark:hover:text-emerald-400 font-medium px-3 py-2 rounded-lg hover:bg-surface2 transition-colors text-sm whitespace-nowrap"
                  >
                    More <ChevronDown className={`h-3.5 w-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {moreOpen && (
                    <div className="absolute right-0 mt-2 w-64 bg-surface border border-theme rounded-xl shadow-lg py-1.5 z-50">
                      <Link
                        to="/admin/login"
                        onClick={() => setMoreOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium"
                      >
                        <LogIn className="h-4 w-4 text-muted" />
                        Admin Login
                      </Link>
                      <Link to="/pharmacy/login" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <LogIn className="h-4 w-4 text-emerald-500" /> Pharmacist Login
                      </Link>
                      <Link to="/doctor/login" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <LogIn className="h-4 w-4 text-indigo-500" /> Doctor Login
                      </Link>
                      <Link
                        to="/delivery/login"
                        onClick={() => setMoreOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-black dark:text-white hover:bg-surface2 transition-colors font-medium"
                      >
                        <Truck className="h-4 w-4" />
                        Delivery Agent Login
                      </Link>
                      <Link to="/donor/login" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <Heart className="h-4 w-4 text-emerald-500" /> Donor Login
                      </Link>
                      <Link to="/recipient/login" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <Package className="h-4 w-4 text-blue-500" /> Recipient Login
                      </Link>
                      <div className="my-1 border-t border-theme" />
                      <Link to="/donor/register" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <UserPlus className="h-4 w-4 text-emerald-500" /> Create Donor Account
                      </Link>
                      <Link to="/recipient/register" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <UserPlus className="h-4 w-4 text-blue-500" /> Create Recipient Account
                      </Link>
                      <Link to="/doctor/register" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <UserPlus className="h-4 w-4 text-indigo-500" /> Register as Doctor
                      </Link>
                      <Link to="/pharmacy/register" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <UserPlus className="h-4 w-4 text-emerald-500" /> Register Pharmacy
                      </Link>
                      <Link to="/delivery/register" onClick={() => setMoreOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-primary hover:bg-surface2 transition-colors font-medium">
                        <UserPlus className="h-4 w-4 text-cyan-500" /> Register Delivery Partner
                      </Link>
                    </div>
                  )}
                </div>
                <div className="w-px h-6 bg-theme" />
                <button
                  onClick={handleFindClick}
                  className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-emerald-600/30 font-medium px-4 py-2 rounded-lg transition-colors text-sm whitespace-nowrap"
                >
                  <Package className="h-4 w-4" />
                  Find Medicines
                </button>
                <button
                  onClick={handleDonateClick}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-5 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 text-sm whitespace-nowrap"
                >
                  <Heart className="h-4 w-4" />
                  Donate
                </button>
              </>
            )}
            {!showCommunityActions && (
              <div className="flex items-center gap-2">
                <Link to="/delivery/login" className="text-sm font-medium text-emerald-700 dark:text-emerald-400 px-3 py-2 rounded-lg hover:bg-surface2 transition-colors flex items-center gap-1.5 whitespace-nowrap">
                  <Truck className="h-4 w-4" />
                  Delivery
                </Link>
                <Link to="/admin/login" className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-5 py-2.5 rounded-lg transition-colors whitespace-nowrap">
                  Admin Login
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Controls */}
          <div className="md:hidden flex items-center gap-2">
            <ThemeToggle />
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 rounded-lg text-muted hover:bg-surface2"
            >
              {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileOpen && (
        <div className="md:hidden bg-surface border-t border-theme px-4 py-4 flex flex-col gap-3">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="text-primary font-medium py-2"
          >
            Home
          </Link>
          {!isAuthPage && (
            <>
              <a
                href="/#about"
                onClick={(e) => handleNavClick(e, '#about')}
                className="text-primary font-medium py-2"
              >
                About
              </a>
              <a
                href="/#how-it-works"
                onClick={(e) => handleNavClick(e, '#how-it-works')}
                className="text-primary font-medium py-2"
              >
                How It Works
              </a>
            </>
          )}
          <hr className="border-theme" />
          {showCommunityActions ? (
            <>
              <button onClick={handleDonateClick} className="bg-blue-600 text-white text-center rounded-lg py-2.5 font-medium hover:bg-blue-500 flex items-center justify-center gap-2">
                <Heart className="h-4 w-4" /> Donate Medicine
              </button>
              <button onClick={handleFindClick} className="text-blue-500 border border-blue-500/40 text-center rounded-lg py-2.5 font-medium hover:bg-surface2 flex items-center justify-center gap-2">
                <Package className="h-4 w-4" /> Find Medicines
              </button>
              <hr className="border-theme" />
              <Link to="/admin/login" onClick={() => setMobileOpen(false)} className="text-muted font-medium py-2 flex items-center gap-2">
                <LogIn className="h-4 w-4" /> Admin Login
              </Link>
              <Link to="/pharmacy/login" onClick={() => setMobileOpen(false)} className="text-emerald-500 font-medium py-2 flex items-center gap-2"><LogIn className="h-4 w-4" /> Pharmacist Login</Link>
              <Link to="/doctor/login" onClick={() => setMobileOpen(false)} className="text-indigo-500 font-medium py-2 flex items-center gap-2"><LogIn className="h-4 w-4" /> Doctor Login</Link>
              <Link to="/delivery/login" onClick={() => setMobileOpen(false)} className="text-cyan-400 font-medium py-2 flex items-center gap-2">
                <Truck className="h-4 w-4" /> Delivery Agent Login
              </Link>
              <Link to="/donor/login" onClick={() => setMobileOpen(false)} className="text-emerald-500 font-medium py-2 flex items-center gap-2"><Heart className="h-4 w-4" /> Donor Login</Link>
              <Link to="/recipient/login" onClick={() => setMobileOpen(false)} className="text-blue-500 font-medium py-2 flex items-center gap-2"><Package className="h-4 w-4" /> Recipient Login</Link>
              <Link to="/donor/register" onClick={() => setMobileOpen(false)} className="text-muted font-medium py-2 flex items-center gap-2"><UserPlus className="h-4 w-4" /> Donor Sign Up</Link>
              <Link to="/recipient/register" onClick={() => setMobileOpen(false)} className="text-muted font-medium py-2 flex items-center gap-2"><UserPlus className="h-4 w-4" /> Recipient Sign Up</Link>
              <Link to="/doctor/register" onClick={() => setMobileOpen(false)} className="text-muted font-medium py-2 flex items-center gap-2"><UserPlus className="h-4 w-4" /> Doctor Sign Up</Link>
              <Link to="/pharmacy/register" onClick={() => setMobileOpen(false)} className="text-muted font-medium py-2 flex items-center gap-2"><UserPlus className="h-4 w-4" /> Pharmacy Sign Up</Link>
              <Link to="/delivery/register" onClick={() => setMobileOpen(false)} className="text-muted font-medium py-2 flex items-center gap-2"><UserPlus className="h-4 w-4" /> Delivery Partner Sign Up</Link>
            </>
          ) : (
            <div className="flex flex-col gap-2">
              <Link to="/admin/login" onClick={() => setMobileOpen(false)} className="bg-blue-600 text-white text-center rounded-lg py-2.5 font-medium hover:bg-blue-500 flex items-center justify-center gap-2">
                <LogIn className="h-4 w-4" /> Admin Login
              </Link>
              <Link to="/delivery/login" onClick={() => setMobileOpen(false)} className="text-cyan-400 border border-cyan-500/40 text-center rounded-lg py-2.5 font-medium hover:bg-surface2 flex items-center justify-center gap-2">
                <Truck className="h-4 w-4" /> Delivery Agent Login
              </Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
