import AuthProgress from '../../components/common/AuthProgress';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, Package, UserPlus, Loader2 } from 'lucide-react';
import Navbar from '../../components/common/Navbar';
import { useAuth } from '../../hooks/useAuth';

const RoleRegisterPage = ({ role }) => {
  const isDonor = role === 'DONOR';
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', address: '', city: '', state: '', pincode: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await register({ ...form, roleId: isDonor ? '1' : '2' });
      navigate(result.user.role === 'DONOR' ? '/donor/dashboard' : '/recipient/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to create your account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const fields = [
    ['name', 'Full name', 'text', true], ['email', 'Email address', 'email', true],
    ['phone', 'Phone number', 'tel', false], ['password', 'Password', 'password', true],
    ['address', 'Address', 'text', false], ['city', 'City', 'text', false],
    ['state', 'State', 'text', false], ['pincode', 'PIN code', 'text', false],
  ];

  return (
    <div className="min-h-screen bg-page flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl rounded-2xl border border-theme bg-surface shadow-xl overflow-hidden">
          <header className={`p-7 text-center text-white ${isDonor ? 'bg-gradient-to-r from-emerald-700 to-teal-700' : 'bg-gradient-to-r from-blue-700 to-indigo-700'}`}>
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white/20">
              {isDonor ? <Heart className="h-7 w-7" /> : <Package className="h-7 w-7" />}
            </div>
            <h1 className="text-2xl font-bold">Create your {isDonor ? 'Donor' : 'Recipient'} account</h1>
            <p className="mt-1 text-sm text-white/80">Join MediCycle with a personal account</p>
          </header>
          <form onSubmit={submit} className="p-6 sm:p-8">
            {error && <div role="alert" className="mb-5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>}
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(([name, label, type, required]) => (
                <label key={name} className={`block text-sm font-medium text-muted ${name === 'address' ? 'sm:col-span-2' : ''}`}>
                  {label}{required && <span className="text-red-400"> *</span>}
                  <input name={name} type={type} required={required} value={form[name]} onChange={update}
                    autoComplete={name === 'password' ? 'new-password' : name === 'email' ? 'email' : name === 'name' ? 'name' : 'off'}
                    className="mt-1.5 block w-full rounded-xl border border-theme bg-surface2 px-4 py-3 text-primary placeholder-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </label>
              ))}
            </div>
            <button type="submit" disabled={loading} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-500 disabled:opacity-60">
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserPlus className="h-5 w-5" />}
              {loading ? 'Creating account…' : 'Create account'}
            </button>
            <p className="mt-5 text-center text-sm text-muted">Already registered? <Link className="font-semibold text-emerald-500 hover:underline" to={isDonor ? '/donor/login' : '/recipient/login'}>Sign in</Link></p>
            {loading && <AuthProgress />}
          </form>
        </div>
      </main>
    </div>
  );
};

export default RoleRegisterPage;
