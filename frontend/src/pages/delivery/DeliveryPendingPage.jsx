import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../components/common/Navbar';

const DeliveryPendingPage = () => (
  <div className="min-h-screen bg-page flex flex-col">
    <Navbar />
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="max-w-lg text-center bg-surface border border-theme rounded-2xl p-8">
        <h1 className="text-2xl font-bold text-primary">Approval pending</h1>
        <p className="mt-3 text-muted">An administrator must approve your delivery-partner account before delivery jobs become available.</p>
        <Link to="/staff-login" className="inline-block mt-6 text-blue-400">Return to login</Link>
      </div>
    </main>
  </div>
);

export default DeliveryPendingPage;
