import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { ThemeProvider } from './context/ThemeContext';
import { Toaster } from 'react-hot-toast';

// Layout
import Layout from './components/common/Layout';

import LoadingSpinner from './components/common/LoadingSpinner';

// Keep route-specific screens out of the initial bundle.
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const RoleRegisterPage = lazy(() => import('./pages/auth/RoleRegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const DonorDashboard = lazy(() => import('./pages/donor/DonorDashboard'));
const DonateMedicine = lazy(() => import('./pages/donor/DonateMedicine'));
const DonationHistory = lazy(() => import('./pages/donor/DonationHistory'));
const RecipientDashboard = lazy(() => import('./pages/recipient/RecipientDashboard'));
const MedicinePool = lazy(() => import('./pages/recipient/MedicinePool'));
const MedicineDetails = lazy(() => import('./pages/recipient/MedicineDetails'));
const MyRequests = lazy(() => import('./pages/recipient/MyRequests'));
const RecipientDeliveriesPage = lazy(() => import('./pages/recipient/RecipientDeliveriesPage'));
const RecipientDeliveryTrackingPage = lazy(() => import('./pages/recipient/RecipientDeliveryTrackingPage'));
const PharmacyDashboard = lazy(() => import('./pages/pharmacy/PharmacyDashboard'));
const PendingDonations = lazy(() => import('./pages/pharmacy/PendingDonations'));
const IncomingDeliveries = lazy(() => import('./pages/pharmacy/IncomingDeliveries'));
const InventoryManagement = lazy(() => import('./pages/pharmacy/InventoryManagement'));
const PharmacyRequests = lazy(() => import('./pages/pharmacy/PharmacyRequests'));
const PharmacyReports = lazy(() => import('./pages/pharmacy/PharmacyReports'));
const PharmacyVerification = lazy(() => import('./pages/pharmacy/PharmacyVerification'));
const PharmacyRegisterPage = lazy(() => import('./pages/pharmacy/PharmacyRegisterPage'));
const DoctorDashboard = lazy(() => import('./pages/doctor/DoctorDashboard'));
const DoctorVerification = lazy(() => import('./pages/doctor/DoctorVerification'));
const DoctorRegisterPage = lazy(() => import('./pages/doctor/DoctorRegisterPage'));
const DeliveryPartnerRegisterPage = lazy(() => import('./pages/delivery/DeliveryPartnerRegisterPage'));
const DeliveryPendingPage = lazy(() => import('./pages/delivery/DeliveryPendingPage'));
const DeliveryDashboard = lazy(() => import('./pages/delivery/DeliveryDashboard'));
const DeliveryDetailsPage = lazy(() => import('./pages/delivery/DeliveryDetailsPage'));
const DeliveryHistoryPage = lazy(() => import('./pages/delivery/DeliveryHistoryPage'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const UserManagement = lazy(() => import('./pages/admin/UserManagement'));
const AdminMedicines = lazy(() => import('./pages/admin/AdminMedicines'));
const AdminVerifications = lazy(() => import('./pages/admin/AdminVerifications'));
const Reports = lazy(() => import('./pages/admin/Reports'));
const Settings = lazy(() => import('./pages/admin/Settings'));
const Profile = lazy(() => import('./pages/Profile'));
const Notifications = lazy(() => import('./pages/Notifications'));

function SignInRedirect() {
  const { pathname } = useLocation();
  const role = pathname.split('/')[1]?.toLowerCase();
  const rolePaths = ['donor', 'recipient', 'doctor', 'pharmacy', 'admin', 'delivery'];
  return <Navigate to={rolePaths.includes(role) ? `/${role}/login` : '/login'} replace />;
}

function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto" />
          <p className="mt-4 text-gray-500 dark:text-gray-400 font-medium">
            Loading MediCycle...
          </p>
        </div>
      </div>
    );
  }

  const getDashboardPath = (role, verified) => {
    switch (role) {
      case 'DONOR': return '/donor/dashboard';
      case 'RECIPIENT': return '/recipient/dashboard';
      case 'PHARMACY': return verified ? '/pharmacy/dashboard' : '/pharmacy/verification';
      case 'ADMIN': return '/admin/dashboard';
      case 'DOCTOR': return verified ? '/doctor/dashboard' : '/doctor/verification';
      case 'DELIVERY_PARTNER': return verified ? '/delivery/dashboard' : '/delivery/pending';
      default: return '/';
    }
  };

  const isAuthenticated = Boolean(user);
  const isPharmacy = isAuthenticated && user.role === 'PHARMACY';
  const isDoctor = isAuthenticated && user.role === 'DOCTOR';
  const isDeliveryPartner = isAuthenticated && user.role === 'DELIVERY_PARTNER';

  const pharmacyVerified = isPharmacy && user.verified === true;
  const doctorVerified = isDoctor && user.verified === true;
  const deliveryVerified = isDeliveryPartner && user.verified === true;

  const requireRole = (allowed, element) => {
    if (!isAuthenticated) return null;
    if (!allowed.includes(user.role)) return <Navigate to={getDashboardPath(user.role, user.verified)} replace />;
    return element;
  };

  const requireVerifiedPharmacy = (element) => {
    if (!isAuthenticated) return null;
    if (user.role === 'ADMIN') return element;
    if (!isPharmacy) return <Navigate to={getDashboardPath(user.role, user.verified)} replace />;
    if (!pharmacyVerified) return <Navigate to="/pharmacy/verification" replace />;
    return element;
  };

  const requireApprovedAccount = (element) => {
    if (!isAuthenticated) return null;
    if (isPharmacy && !pharmacyVerified) return <Navigate to="/pharmacy/verification" replace />;
    if (isDoctor && !doctorVerified) return <Navigate to="/doctor/verification" replace />;
    if (isDeliveryPartner && !deliveryVerified) return <Navigate to="/delivery/pending" replace />;
    return element;
  };

  return (
    <ThemeProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{
          style: {
            background: 'var(--color-bg-surface)',
            color: 'var(--color-text-primary)',
            border: '1px solid var(--color-border)',
          },
        }} />

          <Suspense fallback={<LoadingSpinner />}>
          <Routes>
          {/* ─── Public ─── */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/landing" element={<LandingPage />} />

          <Route path="/login" element={<LoginPage defaultTab="donor" />} />
          <Route path="/admin/login" element={<LoginPage defaultTab="admin" roleOnly />} />
          <Route path="/pharmacy/login" element={<LoginPage defaultTab="pharmacy" roleOnly />} />
          <Route path="/doctor/login" element={<LoginPage defaultTab="doctor" roleOnly />} />
          <Route path="/donor/login" element={<LoginPage defaultTab="donor" roleOnly />} />
          <Route path="/recipient/login" element={<LoginPage defaultTab="recipient" roleOnly />} />
          <Route
            path="/staff-login"
            element={
              isAuthenticated && ['ADMIN', 'DOCTOR', 'PHARMACY'].includes(user?.role)
                ? <Navigate to={getDashboardPath(user.role, user.verified)} replace />
                : <Navigate to="/admin/login" replace />
            }
          />

          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/admin/forgot-password" element={<ForgotPasswordPage role="admin" />} />
          <Route path="/pharmacy/forgot-password" element={<ForgotPasswordPage role="pharmacy" />} />
          <Route path="/doctor/forgot-password" element={<ForgotPasswordPage role="doctor" />} />
          <Route path="/delivery/forgot-password" element={<ForgotPasswordPage role="delivery" />} />
          <Route path="/donor/forgot-password" element={<ForgotPasswordPage role="donor" />} />
          <Route path="/recipient/forgot-password" element={<ForgotPasswordPage role="recipient" />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route
            path="/register"
            element={<RegisterPage />}
          />
          <Route path="/donor/register" element={<RoleRegisterPage role="DONOR" />} />
          <Route path="/recipient/register" element={<RoleRegisterPage role="RECIPIENT" />} />

          {/* ─── Staff Registration ─── */}
          <Route
            path="/doctor-register"
            element={<DoctorRegisterPage />}
          />
          <Route
            path="/doctor/register"
            element={<DoctorRegisterPage />}
          />
          <Route
            path="/pharmacy-register"
            element={<PharmacyRegisterPage />}
          />
          <Route
            path="/pharmacy/register"
            element={<PharmacyRegisterPage />}
          />

          {/* ─── Delivery Partner Registration & Login ─── */}
          <Route
            path="/delivery/register"
            element={<DeliveryPartnerRegisterPage />}
          />
          <Route
            path="/delivery-register"
            element={<DeliveryPartnerRegisterPage />}
          />
          <Route
            path="/delivery/login"
            element={<LoginPage defaultTab="delivery" roleOnly />}
          />
          {/* Pending approval — accessible before Layout (unverified partner lands here) */}
          <Route
            path="/delivery/pending"
            element={
              !isDeliveryPartner ? <Navigate to="/delivery/login" replace />
                : deliveryVerified ? <Navigate to="/delivery/dashboard" replace />
                : <DeliveryPendingPage />
            }
          />

          {/* ─── Authenticated / Layout pages ─── */}
          <Route element={isAuthenticated ? <Layout /> : <SignInRedirect />}>

            {/* Donor */}
            <Route path="/donor/dashboard"  element={requireRole(['DONOR'], <DonorDashboard />)} />
            <Route path="/donor/donate"     element={requireRole(['DONOR'], <DonateMedicine />)} />
            <Route path="/donor/donations"  element={requireRole(['DONOR'], <DonationHistory />)} />

            {/* Recipient */}
            <Route path="/recipient/dashboard"       element={requireRole(['RECIPIENT'], <RecipientDashboard />)} />
            <Route path="/recipient/medicines"       element={requireRole(['RECIPIENT'], <MedicinePool />)} />
            <Route path="/recipient/medicines/:id"   element={requireRole(['RECIPIENT'], <MedicineDetails />)} />
            <Route path="/recipient/requests"        element={requireRole(['RECIPIENT'], <MyRequests />)} />
            <Route path="/recipient/deliveries"      element={requireRole(['RECIPIENT'], <RecipientDeliveriesPage />)} />
            <Route path="/recipient/deliveries/:id"  element={requireRole(['RECIPIENT'], <RecipientDeliveryTrackingPage />)} />

            {/* Pharmacy */}
            <Route
              path="/pharmacy/verification"
              element={
                !isPharmacy ? <Navigate to="/pharmacy/login" replace />
                  : pharmacyVerified ? <Navigate to="/pharmacy/dashboard" replace />
                  : <PharmacyVerification />
              }
            />
            <Route path="/pharmacy/dashboard"  element={requireVerifiedPharmacy(<PharmacyDashboard />)} />
            <Route path="/pharmacy/pending"      element={requireVerifiedPharmacy(<PendingDonations />)} />
            <Route path="/pharmacy/pending/:id"  element={requireVerifiedPharmacy(<PendingDonations />)} />
            <Route path="/pharmacy/incoming"    element={requireVerifiedPharmacy(<IncomingDeliveries />)} />
            <Route path="/pharmacy/inventory"  element={requireVerifiedPharmacy(<InventoryManagement />)} />
            <Route path="/pharmacy/requests"   element={requireVerifiedPharmacy(<PharmacyRequests />)} />
            <Route path="/pharmacy/reports"    element={requireVerifiedPharmacy(<PharmacyReports />)} />

            {/* Doctor */}
            <Route
              path="/doctor/verification"
              element={
                !isDoctor ? <Navigate to="/doctor/login" replace />
                  : doctorVerified ? <Navigate to="/doctor/dashboard" replace />
                  : <DoctorVerification />
              }
            />
            <Route
              path="/doctor/dashboard"
              element={
                !isDoctor ? <Navigate to="/doctor/login" replace />
                  : doctorVerified ? <DoctorDashboard />
                  : <Navigate to="/doctor/verification" replace />
              }
            />

            {/* Delivery Partner (AVAILABLE → ASSIGNED → IN_TRANSIT → DELIVERED) */}
            <Route
              path="/delivery/dashboard"
              element={
                !isDeliveryPartner ? <Navigate to="/delivery/login" replace />
                  : deliveryVerified ? <DeliveryDashboard />
                  : <Navigate to="/delivery/pending" replace />
              }
            />
            <Route
              path="/delivery/history"
              element={
                !isDeliveryPartner ? <Navigate to="/delivery/login" replace />
                  : deliveryVerified ? <DeliveryHistoryPage />
                  : <Navigate to="/delivery/pending" replace />
              }
            />
            <Route
              path="/delivery/:id"
              element={
                !isDeliveryPartner ? <Navigate to="/delivery/login" replace />
                  : deliveryVerified ? <DeliveryDetailsPage />
                  : <Navigate to="/delivery/pending" replace />
              }
            />

            {/* Admin */}
            <Route path="/admin/dashboard"      element={requireRole(['ADMIN'], <AdminDashboard />)} />
            <Route path="/admin/users"          element={requireRole(['ADMIN'], <UserManagement />)} />
            <Route path="/admin/medicines"      element={requireRole(['ADMIN'], <AdminMedicines />)} />
            <Route path="/admin/verifications"  element={requireRole(['ADMIN'], <AdminVerifications />)} />
            <Route path="/admin/reports"        element={requireRole(['ADMIN'], <Reports />)} />
            <Route path="/admin/settings"       element={requireRole(['ADMIN'], <Settings />)} />

            {/* Shared */}
            <Route path="/profile"       element={requireApprovedAccount(<Profile />)} />
            <Route path="/notifications" element={requireApprovedAccount(<Notifications />)} />

          </Route>

          <Route path="*" element={<NotFoundPage />} />
          </Routes>
          </Suspense>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
