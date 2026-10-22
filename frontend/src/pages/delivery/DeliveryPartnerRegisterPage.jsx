import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import Navbar from '../../components/common/Navbar';
import { useAuth } from '../../context/AuthContext';

const DeliveryPartnerRegisterPage = () => {
  const { registerDeliveryPartner } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    setLoading(true);
    try {
      await registerDeliveryPartner(form);
      toast.success('Application submitted for admin approval.');
      navigate('/delivery/pending', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-page flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-4">
        <form onSubmit={submit} className="w-full max-w-md bg-surface border border-theme rounded-2xl p-6 space-y-4">
          <h1 className="text-2xl font-bold text-primary">Become a delivery partner</h1>
          <p className="text-sm text-muted">Create an account and wait for administrator approval.</p>
          {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
          {[
            ['name', 'Full name', 'text'],
            ['email', 'Email address', 'email'],
            ['phone', 'Phone number', 'tel'],
            ['password', 'Password', 'password'],
            ['confirmPassword', 'Confirm password', 'password'],
          ].map(([name, label, type]) => (
            <label key={name} className="block text-sm text-muted">
              {label}
              <input required type={type} value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-theme bg-surface2 text-primary" />
            </label>
          ))}
          <button disabled={loading} className="w-full rounded-lg bg-blue-600 text-white py-2.5 disabled:opacity-50">
            {loading ? 'Submitting...' : 'Submit application'}
          </button>
        </form>
      </main>
    </div>
  );
};

export default DeliveryPartnerRegisterPage;
