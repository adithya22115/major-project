import React, { useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import {
  Heart, ShieldCheck, Package, Users, ArrowRight,
  Building2, TrendingUp, CheckCircle, Truck
} from 'lucide-react';
import HealthAssistantWidget from '../components/common/HealthAssistantWidget';

const LandingPage = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const elem = document.getElementById(id);
      if (elem) {
        setTimeout(() => {
          elem.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [location.hash, location.pathname]);

  return (
    <div className="min-h-screen flex flex-col font-sans bg-page">
      <Navbar showCommunityActions />

      {/* Hero Section */}
      <section className="relative pt-20 pb-32 lg:pt-32 lg:pb-40 overflow-hidden bg-gradient-to-b from-emerald-50/70 dark:from-emerald-950/30 to-transparent">
        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="text-center lg:text-left">
              <h1 className="text-5xl md:text-6xl font-extrabold text-primary tracking-tight mb-6 leading-tight">
                Reduce Medicine Waste.<br />
                <span className="text-emerald-600 dark:text-emerald-400">Help Someone in Need.</span>
              </h1>
              <p className="mt-4 text-xl text-muted mb-10 leading-relaxed">
                MediCycle connects medicine donors with verified pharmacies and patients in need.
                Every donation is verified for safety before redistribution.
              </p>
              <div className="flex flex-col sm:flex-row justify-center lg:justify-start gap-4">
                <button
                  onClick={() => navigate('/donor/login')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-8 py-4 rounded-xl text-lg transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  Donate Medicine <ArrowRight className="h-5 w-5" />
                </button>
                <button
                  onClick={() => navigate('/recipient/login')}
                  className="bg-surface hover:bg-surface2 text-emerald-700 dark:text-emerald-400 border border-emerald-600/40 hover:border-emerald-600 font-semibold px-8 py-4 rounded-xl text-lg transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  Find Medicines <ArrowRight className="h-5 w-5" />
                </button>
              </div>

              {/* Delivery Partner Quick Access */}
              <div className="mt-8 pt-6 border-t border-theme flex flex-wrap items-center justify-center lg:justify-start gap-3 text-sm">
                <span className="text-muted font-medium">Deliver with us:</span>
                <a
                  href="/delivery/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 font-semibold transition-all"
                >
                  <Truck className="w-4 h-4" /> Become a Delivery Partner
                </a>
                <Link
                  to="/delivery/login"
                  className="text-muted hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors"
                >
                  Delivery Login →
                </Link>
              </div>
            </div>
            <div className="relative mt-12 lg:mt-0 lg:ml-10 group">
              <img 
                src="/assets/images/hero_pharmacist.png" 
                alt="Professional Pharmacist" 
                className="relative rounded-2xl border border-theme object-cover w-full h-[500px] transition-transform duration-300"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Stats Banner */}
      <section className="py-10 mx-4 sm:mx-6 lg:mx-auto max-w-7xl -mt-16 relative z-20 rounded-2xl overflow-hidden bg-emerald-700 border border-emerald-600">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 px-8 py-4 relative z-10">
          {[
            { value: '1,000+', label: 'Medicines Donated' },
            { value: '500+',   label: 'Patients Helped' },
            { value: '50+',    label: 'Partner Pharmacies' },
            { value: '98%',    label: 'Verification Rate' },
          ].map(({ value, label }) => (
            <div key={label} className="text-center">
              <p className="text-4xl font-bold font-mono tabular-nums text-white mb-1">{value}</p>
              <p className="text-emerald-100 font-medium text-sm">{label}</p>
            </div>
          ))}
        </div>
      </section>



      {/* How It Works */}
      <section id="how-it-works" className="py-24 bg-page">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-base text-blue-500 font-semibold tracking-wide uppercase">Process</h2>
            <p className="mt-2 text-3xl leading-8 font-extrabold tracking-tight text-primary sm:text-4xl">
              How MediCycle Works
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                icon: Heart,
                bg: 'bg-blue-500/10',
                iconColor: 'text-blue-400',
                step: '1. Donate Medicine',
                desc: 'List your unused, unexpired medicines on the platform with details and photos.',
              },
              {
                icon: ShieldCheck,
                bg: 'bg-emerald-500/10',
                iconColor: 'text-emerald-400',
                step: '2. Pharmacy Verification',
                desc: 'Partner pharmacies review and verify the donated medicines for safety and quality.',
              },
              {
                icon: Truck,
                bg: 'bg-cyan-500/10',
                iconColor: 'text-cyan-400',
                step: '3. Delivery Network',
                desc: 'Verified delivery partners pick up and safely transport medicines to distribution hubs.',
              },
              {
                icon: Package,
                bg: 'bg-amber-500/10',
                iconColor: 'text-amber-400',
                step: '4. Safe Redistribution',
                desc: 'Patients in need can browse the verified pool and receive essential medicines.',
              },
            ].map(({ icon: Icon, bg, iconColor, step, desc }) => (
              <div key={step} className="text-center bg-surface/60 border border-theme rounded-2xl p-6">
                <div className={`mx-auto flex h-20 w-20 items-center justify-center rounded-2xl ${bg} border border-theme mb-5`}>
                  <Icon className={`h-8 w-8 ${iconColor}`} />
                </div>
                <h3 className="text-lg font-bold text-primary mb-2">{step}</h3>
                <p className="text-sm text-muted leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Safety & Medicines Showcase */}
      <section className="py-24 bg-surface2/30 dark:bg-surface2/20 border-y border-theme">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="order-2 lg:order-1">
              <h2 className="text-3xl md:text-4xl font-extrabold text-primary mb-6">
                Safety is Our <span className="text-emerald-500">Top Priority</span>
              </h2>
              <p className="text-lg text-muted mb-8 leading-relaxed">
                We understand that handling medications requires the highest level of care. 
                Our platform enforces strict protocols to ensure every single pill distributed is safe and authentic.
              </p>
              
              <ul className="space-y-6">
                {[
                  'Certified Pharmacist Review for every donation',
                  'Strict Expiration Date Tracking & Enforcement',
                  'Sealed Packaging Verification requirements',
                  'Secure & Anonymous Patient Matching'
                ].map((text, i) => (
                  <li key={i} className="flex items-start gap-4">
                    <div className="mt-1 flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500/10 flex items-center justify-center border border-emerald-500/30">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                    </div>
                    <span className="text-primary font-medium">{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="order-1 lg:order-2 relative group">
              <div className="absolute -inset-2 bg-gradient-to-r from-emerald-500 to-blue-500 rounded-2xl blur opacity-30 group-hover:opacity-50 transition duration-500"></div>
              <img 
                src="/assets/images/medicine_pills.png" 
                alt="Organized Medicines" 
                className="relative rounded-2xl shadow-xl border border-theme object-cover w-full h-[450px] transform group-hover:scale-[1.02] transition-transform duration-500"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="about" className="py-24 bg-surface2/30 dark:bg-surface2/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-base text-emerald-500 font-semibold tracking-wide uppercase">Why Us</h2>
            <p className="mt-2 text-3xl leading-8 font-extrabold tracking-tight text-primary sm:text-4xl">
              Why Choose MediCycle
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                icon: TrendingUp,
                iconColor: 'text-blue-400',
                title: 'Reduce Medicine Waste',
                desc: 'Millions of dollars worth of usable medicines are discarded annually. Help us break this cycle.',
              },
              {
                icon: ShieldCheck,
                iconColor: 'text-emerald-400',
                title: 'Safe & Verified',
                desc: 'Every donation undergoes a strict verification process by registered pharmacists to ensure safety.',
              },
              {
                icon: Users,
                iconColor: 'text-amber-400',
                title: 'Community Impact',
                desc: 'Directly impact the lives of those who struggle to afford basic healthcare and prescription medications.',
              },
            ].map(({ icon: Icon, iconColor, title, desc }) => (
              <div
                key={title}
                className="bg-surface p-8 rounded-2xl shadow-sm border border-theme hover:shadow-md hover:border-blue-500/30 transition-all"
              >
                <Icon className={`h-8 w-8 ${iconColor} mb-4`} />
                <h3 className="text-lg font-bold text-primary mb-2">{title}</h3>
                <p className="text-muted">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Partners */}
      <section className="py-16 bg-page border-y border-theme">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-sm font-semibold text-subtle tracking-widest mb-8">
            Trusted by Partner Pharmacies & NGOs
          </p>
          <div className="flex flex-wrap justify-center gap-8 md:gap-16 opacity-70">
            {['Apollo Pharmacy', 'MedPlus', 'Jan Aushadhi', 'Red Cross India'].map((name) => (
              <div key={name} className="flex items-center gap-2">
                <Building2 className="h-6 w-6 text-muted" />
                <span className="text-xl font-bold text-primary">{name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 bg-gradient-to-br from-blue-700 to-indigo-800 dark:from-blue-900 dark:to-indigo-950">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-extrabold text-white sm:text-4xl mb-6">
            Ready to Make a Difference?
          </h2>
          <p className="text-xl text-blue-200 mb-10">
            Join thousands of users who are already reducing waste and saving lives.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <button
              onClick={() => navigate('/donor/login')}
              className="bg-white text-blue-700 font-bold px-8 py-4 rounded-xl text-lg hover:bg-blue-50 transition-colors shadow-lg"
            >
              Start Donating
            </button>
            <a
              href="/delivery/register"
              className="inline-flex items-center justify-center gap-2 bg-blue-800/80 hover:bg-blue-800 border border-white/20 text-white font-bold px-8 py-4 rounded-xl text-lg transition-colors shadow-lg"
            >
              <Truck className="w-5 h-5" /> Join as Delivery Partner
            </a>
          </div>
        </div>
      </section>

      <Footer />

      {/* AI Health Assistant Floating Widget */}
      <HealthAssistantWidget />
    </div>
  );
};

export default LandingPage;
