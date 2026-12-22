import React, { useState, useRef, useEffect, useId } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Pill, Menu, X, Heart, Package, ChevronDown, LogIn, Truck, UserPlus, ShieldCheck, Store, Stethoscope } from 'lucide-react';
import ThemeToggle from './ThemeToggle';

const accountMenus = [
  {
    label: 'Login Pages',
    icon: LogIn,
    links: [
      { label: 'Admin', to: '/admin/login', icon: ShieldCheck },
      { label: 'Pharmacist', to: '/pharmacy/login', icon: Store },
      { label: 'Doctor', to: '/doctor/login', icon: Stethoscope },
      { label: 'Delivery Agent', to: '/delivery/login', icon: Truck },
      { label: 'Donor', to: '/donor/login', icon: Heart },
      { label: 'Recipient', to: '/recipient/login', icon: Package },
    ],
  },
  {
    label: 'Registration Pages',
    icon: UserPlus,
    links: [
      { label: 'Donor', to: '/donor/register', icon: Heart },
      { label: 'Recipient', to: '/recipient/register', icon: Package },
      { label: 'Doctor', to: '/doctor/register', icon: Stethoscope },
      { label: 'Pharmacy', to: '/pharmacy/register', icon: Store },
      { label: 'Delivery Partner', to: '/delivery/register', icon: Truck },
    ],
  },
];

const AccountMenus = ({ mobile = false, onNavigate }) => {
  const [openMenu, setOpenMenu] = useState(null);
  const container = useRef(null);
  const id = useId();

  useEffect(() => {
    if (openMenu === null) return;
    const closeOutside = (event) => {
      if (!container.current?.contains(event.target)) setOpenMenu(null);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [openMenu]);

  return (
    <div ref={container} className={mobile ? 'space-y-1' : 'flex items-center gap-4 xl:gap-6'}>
      {accountMenus.map(({ label, icon: Icon, links }, index) => {
        const expanded = openMenu === index;
        const panelId = `${id}-${index}`;
        return (
          <div
            key={label}
            className="relative"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && expanded) {
                event.stopPropagation();
                setOpenMenu(null);
                event.currentTarget.querySelector('button').focus();
              }
            }}
          >
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setOpenMenu(expanded ? null : index)}
              className={`flex w-full items-center gap-1.5 py-2.5 font-medium whitespace-nowrap transition-colors hover:text-emerald-600 dark:hover:text-emerald-400 ${mobile ? 'text-base' : 'text-sm'} ${expanded ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted'}`}
            >
              {mobile && <Icon aria-hidden="true" className="mr-1 h-4 w-4" />}
              {label}
              <ChevronDown aria-hidden="true" className={`ml-auto h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
            <ul
              id={panelId}
              hidden={!expanded}
              aria-label={label}
              className={mobile
                ? 'ml-2 border-l border-theme pl-3'
                : 'absolute left-1/2 top-full z-50 mt-5 w-52 -translate-x-1/2 rounded-xl border border-theme bg-surface p-1.5 shadow-lg'}
            >
              {links.map(({ label: role, to, icon: RoleIcon }) => (
                <li key={to}>
                  <Link
                    to={to}
                    onClick={() => {
                      setOpenMenu(null);
                      onNavigate?.();
                    }}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-surface2 focus-visible:bg-surface2"
                  >
                    <RoleIcon aria-hidden="true" className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    {role}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
};

const Navbar = ({ showCommunityActions = false }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileButton = useRef(null);
  const desktopDisplay = showCommunityActions ? 'hidden lg:flex' : 'hidden md:flex';
  const mobileDisplay = showCommunityActions ? 'lg:hidden' : 'md:hidden';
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

  const isAuthPage = [
    '/login', '/staff-login', '/register', '/pharmacy-register', '/admin/login', '/pharmacy/login', '/doctor/login', '/donor/login', '/recipient/login', '/delivery/login', '/admin/forgot-password', '/pharmacy/forgot-password', '/doctor/forgot-password', '/donor/forgot-password', '/recipient/forgot-password', '/delivery/forgot-password',
    '/doctor-register', '/delivery/register', '/delivery-register', '/donor/register', '/recipient/register',
    '/delivery/pending', '/forgot-password', '/reset-password'
  ].some(path => location.pathname.startsWith(path));

  return (
    <nav className="sticky top-0 z-[55] w-full bg-surface border-b border-theme shadow-sm transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 xl:px-8">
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
          <div className={`${desktopDisplay} items-center gap-4 xl:gap-6 text-sm`}>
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
            {showCommunityActions && <AccountMenus />}
          </div>

          {/* Desktop actions */}
          <div className={`${desktopDisplay} items-center gap-2 xl:gap-3`}>
            <ThemeToggle compact={showCommunityActions} />
            {showCommunityActions && (
              <>
                <button
                  onClick={handleFindClick}
                  className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-emerald-600/30 font-medium px-3 xl:px-4 py-2 rounded-lg transition-colors text-sm whitespace-nowrap"
                >
                  <Package className="h-4 w-4" />
                  Find Medicines
                </button>
                <button
                  onClick={handleDonateClick}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-3 xl:px-5 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 text-sm whitespace-nowrap"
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
          <div className={`${mobileDisplay} flex items-center gap-2`}>
            <ThemeToggle />
            <button
              ref={mobileButton}
              type="button"
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={mobileOpen}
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
        <div
          className={`${mobileDisplay} max-h-[calc(100dvh-4rem)] overflow-y-auto bg-surface border-t border-theme px-4 py-4 flex flex-col gap-3`}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setMobileOpen(false);
              mobileButton.current?.focus();
            }
          }}
        >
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
              <button onClick={handleDonateClick} className="bg-emerald-600 text-white text-center rounded-lg py-2.5 font-medium hover:bg-emerald-700 flex items-center justify-center gap-2">
                <Heart className="h-4 w-4" /> Donate Medicine
              </button>
              <button onClick={handleFindClick} className="text-emerald-700 dark:text-emerald-400 border border-emerald-600/30 text-center rounded-lg py-2.5 font-medium hover:bg-surface2 flex items-center justify-center gap-2">
                <Package className="h-4 w-4" /> Find Medicines
              </button>
              <hr className="border-theme" />
              <AccountMenus mobile onNavigate={() => setMobileOpen(false)} />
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
