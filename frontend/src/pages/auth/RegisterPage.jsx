import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../components/common/Navbar';
import {
  Building2, Stethoscope, ArrowRight, CheckCircle2, Sparkles, User, Heart, Package
} from 'lucide-react';

const RegisterPage = () => {
  return (
    <div className="min-h-screen bg-canvas flex flex-col transition-colors duration-200">
      <Navbar />

      <div className="flex-1 flex items-center justify-center py-16 px-4 sm:px-6 lg:px-8">
        <div className="w-full max-w-7xl space-y-10">
          {/* Header */}
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold tracking-wide">
              <Sparkles className="w-3.5 h-3.5" /> Professional & Partner Registration
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-primary tracking-tight">
              Join the MediCycle Healthcare Network
            </h1>
            <p className="text-muted text-base max-w-xl mx-auto">
              Choose how you want to join the MediCycle community.
            </p>
          </div>

          {/* Registration options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Pharmacy Portal Card */}
            <div className="bg-surface border border-theme hover:border-emerald-500/50 rounded-2xl p-8 flex flex-col justify-between shadow-lg transition-all duration-200 group">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="h-14 w-14 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Building2 className="w-7 h-7" />
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    Retail & Hospital
                  </span>
                </div>

                <div>
                  <h2 className="text-2xl font-bold text-primary group-hover:text-emerald-400 transition-colors">
                    Pharmacy / Pharmacist
                  </h2>
                  <p className="text-muted text-sm mt-2 leading-relaxed">
                    Register your licensed pharmacy to inspect donated medicines, verify packaging and expiry dates, and manage surplus inventory safely.
                  </p>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-theme">
                  <div className="flex items-center gap-2.5 text-xs text-primary font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Drug License verification workflow</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-primary font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Pending donation QA & approval</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-primary font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Inventory stock & redispatch tracking</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-theme">
                <Link
                  to="/pharmacy-register"
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-all shadow-md shadow-emerald-600/20 group-hover:shadow-emerald-600/40"
                >
                  Register Pharmacy
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>

            <div className="bg-surface border border-theme hover:border-cyan-500/50 rounded-2xl p-8 flex flex-col justify-between shadow-lg transition-all duration-200 group">
              <div className="space-y-6">
                <div className="h-14 w-14 rounded-2xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <User className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-primary group-hover:text-cyan-400 transition-colors">Delivery Partner</h2>
                  <p className="text-muted text-sm mt-2 leading-relaxed">
                    Apply to collect and deliver approved medicine safely. Delivery access begins after administrator approval.
                  </p>
                </div>
                <div className="space-y-2.5 pt-2 border-t border-theme text-xs text-primary font-medium">
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-cyan-400" />Admin approval required</div>
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-cyan-400" />First-come-first-served jobs</div>
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-cyan-400" />Secure delivery status updates</div>
                </div>
              </div>
              <div className="mt-8 pt-6 border-t border-theme">
                <Link to="/delivery/register" className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-sm">
                  Register Delivery Partner <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Doctor Portal Card */}
            <div className="bg-surface border border-theme hover:border-indigo-500/50 rounded-2xl p-8 flex flex-col justify-between shadow-lg transition-all duration-200 group">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="h-14 w-14 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Stethoscope className="w-7 h-7" />
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                    Medical Specialist
                  </span>
                </div>

                <div>
                  <h2 className="text-2xl font-bold text-primary group-hover:text-indigo-400 transition-colors">
                    Doctor / Practitioner
                  </h2>
                  <p className="text-muted text-sm mt-2 leading-relaxed">
                    Join as a registered medical doctor to conduct patient consultations, review essential medicine requirements, and assist community health.
                  </p>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-theme">
                  <div className="flex items-center gap-2.5 text-xs text-primary font-medium">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>Medical Council registration verification</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-primary font-medium">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>Direct patient consultation requests</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-primary font-medium">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>WhatsApp telemedicine connect</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-theme">
                <Link
                  to="/doctor-register"
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-md shadow-indigo-600/20 group-hover:shadow-indigo-600/40"
                >
                  Register Doctor
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>

            {/* Donor Portal Card */}
            <div className="bg-surface border border-theme hover:border-emerald-500/50 rounded-2xl p-8 flex flex-col justify-between shadow-lg transition-all duration-200 group">
              <div className="space-y-6">
                <div className="h-14 w-14 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Heart className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-primary group-hover:text-emerald-400 transition-colors">Medicine Donor</h2>
                  <p className="text-muted text-sm mt-2 leading-relaxed">
                    Give safe, unused medicines a second chance by donating them to people who need them.
                  </p>
                </div>
                <div className="space-y-2.5 pt-2 border-t border-theme text-xs text-primary font-medium">
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" />List eligible medicines</div>
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" />Track pharmacy review</div>
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" />See your donation history</div>
                </div>
              </div>
              <div className="mt-8 pt-6 border-t border-theme">
                <Link to="/donor/register" className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-all">
                  Sign Up as Donor <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Recipient Portal Card */}
            <div className="bg-surface border border-theme hover:border-blue-500/50 rounded-2xl p-8 flex flex-col justify-between shadow-lg transition-all duration-200 group">
              <div className="space-y-6">
                <div className="h-14 w-14 rounded-2xl bg-blue-500/10 text-blue-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Package className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-primary group-hover:text-blue-400 transition-colors">Medicine Recipient</h2>
                  <p className="text-muted text-sm mt-2 leading-relaxed">
                    Find verified medicines, submit requests, and follow their progress through the distribution process.
                  </p>
                </div>
                <div className="space-y-2.5 pt-2 border-t border-theme text-xs text-primary font-medium">
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-blue-400" />Browse available medicines</div>
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-blue-400" />Request medicine securely</div>
                  <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-blue-400" />Track requests and delivery</div>
                </div>
              </div>
              <div className="mt-8 pt-6 border-t border-theme">
                <Link to="/recipient/register" className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-all">
                  Sign Up as Recipient <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* Footer Navigation */}
          <div className="text-center pt-2">
            <p className="text-sm text-muted">
              Already have an account? Sign in to your role’s portal:
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm font-semibold">
              <Link to="/donor/login" className="text-emerald-400 hover:underline">Donor</Link>
              <Link to="/recipient/login" className="text-blue-400 hover:underline">Recipient</Link>
              <Link to="/pharmacy/login" className="text-emerald-400 hover:underline">Pharmacy</Link>
              <Link to="/doctor/login" className="text-indigo-400 hover:underline">Doctor</Link>
              <Link to="/delivery/login" className="text-cyan-400 hover:underline">Delivery Partner</Link>
              <Link to="/admin/login" className="text-slate-400 hover:underline">Admin</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
