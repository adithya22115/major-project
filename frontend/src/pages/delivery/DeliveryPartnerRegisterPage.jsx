import AuthProgress from '../../components/common/AuthProgress';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Truck, ArrowRight, ShieldCheck, CheckCircle2, Lock } from 'lucide-react';
import Navbar from '../../components/common/Navbar';
import { useAuth } from '../../hooks/useAuth';

const DeliveryPartnerRegisterPage = () => {
  const { registerDeliveryPartner } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      return setError('Passwords do not match.');
    }
    if (form.password.length < 8) {
      return setError('Password must be at least 8 characters long.');
    }
    setLoading(true);
    try {
      await registerDeliveryPartner(form);
      toast.success('Application submitted for admin approval.');
      navigate('/delivery/pending', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-page flex flex-col font-sans">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-4 py-12">
        <div className="w-full max-w-lg space-y-6">
          <form onSubmit={submit} className="bg-surface border border-theme rounded-2xl p-8 space-y-5 shadow-xl">
            {/* Header */}
            <div className="text-center space-y-2">
              <div className="mx-auto bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 h-14 w-14 rounded-2xl flex items-center justify-center mb-2">
                <Truck className="h-7 w-7" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-primary">Become a Delivery Partner</h1>
              <p className="text-sm text-muted">
                Join MediCycle to deliver essential medicine to patients and community distribution hubs.
              </p>
            </div>

            {/* Perks / Notice */}
            <div className="bg-surface2/60 border border-theme rounded-xl p-4 text-xs text-muted space-y-1.5">
              <div className="flex items-center gap-2 text-primary font-medium">
                <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0" />
                <span>Administrator verification required before job access</span>
              </div>
              <div className="flex items-center gap-2 text-primary font-medium">
                <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0" />
                <span>Flexible pickup and delivery windows</span>
              </div>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/40 rounded-xl p-3 text-sm text-red-400" role="alert">
                {error}
              </div>
            )}

            <div className="space-y-4">
              {[
                { name: 'name', label: 'Full Name', type: 'text', placeholder: 'e.g. John Doe' },
                { name: 'email', label: 'Email Address', type: 'email', placeholder: 'delivery@example.com' },
                { name: 'phone', label: 'Phone Number', type: 'tel', placeholder: '10-digit mobile number' },
                { name: 'password', label: 'Password', type: 'password', placeholder: 'Min. 8 characters' },
                { name: 'confirmPassword', label: 'Confirm Password', type: 'password', placeholder: 'Re-enter password' },
              ].map(({ name, label, type, placeholder }) => (
                <label key={name} className="block text-sm font-medium text-muted">
                  {label}
                  <input
                    required
                    type={type}
                    value={form[name]}
                    placeholder={placeholder}
                    onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                    className="mt-1 block w-full px-4 py-2.5 rounded-xl border border-theme bg-surface2 text-primary text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 transition-colors"
                  />
                </label>
              ))}
            </div>

            <p className="text-xs text-subtle flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              Must contain upper & lower case, number, and special symbol.
            </p>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 transition-colors shadow-lg shadow-cyan-600/25 disabled:opacity-50 flex items-center justify-center gap-2 text-sm"
            >
              {loading ? 'Submitting Application...' : (
                <>
                  Submit Application <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            {/* Link to Login */}
            <div className="pt-4 border-t border-theme text-center space-y-2">
              <p className="text-sm text-muted">
                Already registered as a delivery partner?{' '}
                <Link to="/delivery/login" className="font-semibold text-cyan-400 hover:text-cyan-300">
                  Sign in here
                </Link>
              </p>
              <div className="text-xs text-muted">
                Looking for another portal?{' '}
                <Link to="/register" className="text-blue-400 hover:underline">
                  View all registration options
                </Link>
              </div>
            </div>
            {loading && <AuthProgress />}
          </form>
        </div>
      </main>
    </div>
  );
};

export default DeliveryPartnerRegisterPage;
