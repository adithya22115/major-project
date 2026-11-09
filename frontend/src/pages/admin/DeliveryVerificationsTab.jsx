import React, { useEffect, useState } from 'react';
import { Truck, CheckCircle, Clock, XCircle, ShieldCheck, AlertCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { getUsers, updateUserStatus } from '../../services/adminService';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const DeliveryVerificationsTab = () => {
  const [deliveryPartners, setDeliveryPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectRemarks, setRejectRemarks] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const allUsers = await getUsers();
      const pendingPartners = (allUsers || []).filter(
        u => !u.isVerified && u.role === 'DELIVERY_PARTNER'
      );
      setDeliveryPartners(pendingPartners);
    } catch {
      toast.error('Failed to load delivery partner verifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleApprove = async (partner) => {
    setActionLoading(partner.id);
    try {
      const approvalRemarks = 'Your delivery partner account has been approved. You now have full access to available delivery jobs.';
      await updateUserStatus(partner.id, { isVerified: true, remarks: approvalRemarks });
      setDeliveryPartners(prev => prev.filter(item => item.id !== partner.id));
      toast.success(`Delivery Partner ${partner.name} approved successfully`);
    } catch {
      toast.error('Failed to approve delivery partner');
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectModal) return;
    const finalRemarks = rejectRemarks.trim() || 'Application rejected by administrator.';
    setActionLoading(rejectModal.id);
    try {
      await updateUserStatus(rejectModal.id, { isVerified: false, remarks: finalRemarks });
      setDeliveryPartners(prev => prev.filter(item => item.id !== rejectModal.id));
      toast.success(`Delivery Partner ${rejectModal.name} rejected`);
      setRejectModal(null);
      setRejectRemarks('');
    } catch {
      toast.error('Failed to reject delivery partner');
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Informational Banner */}
      <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-2xl p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/20 text-cyan-400">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-cyan-400">
              Delivery Partner Onboarding Center
            </h4>
            <p className="text-xs text-muted mt-0.5">
              Approved partners immediately gain access to browse and accept live donor-to-pharmacy and pharmacy-to-recipient deliveries.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shrink-0">
          {deliveryPartners.length} Pending
        </span>
      </div>

      {/* Main Delivery Partners Section */}
      <section className="bg-surface border border-theme rounded-2xl overflow-hidden shadow-sm" aria-labelledby="delivery-verifications-heading">
        <div className="p-5 border-b border-theme flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 id="delivery-verifications-heading" className="text-xl font-bold text-primary flex items-center gap-2">
              <Truck className="w-5 h-5 text-cyan-400" /> Delivery Partner Verifications
            </h2>
            <p className="text-sm text-muted mt-1">
              Review and approve registered delivery partner accounts before they can access route assignments.
            </p>
          </div>
          <span className="bg-surface2 px-3 py-1 rounded-full text-xs font-semibold text-primary border border-theme self-start">
            {deliveryPartners.length} Pending
          </span>
        </div>

        {deliveryPartners.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
            <p className="text-primary font-semibold">No pending delivery partner verifications.</p>
            <p className="text-sm text-muted mt-1">
              All registered delivery partners are currently verified and active.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-theme">
            {deliveryPartners.map(partner => (
              <div key={partner.id} className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:bg-surface2/30 transition-colors">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-base flex-shrink-0 bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                    <Truck className="w-5 h-5" />
                  </div>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-primary text-base">{partner.name}</p>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-cyan-500/15 text-cyan-400 border-cyan-500/30">
                        DELIVERY_PARTNER
                      </span>
                    </div>
                    <p className="text-sm text-muted mt-0.5">
                      {partner.email} {partner.phone ? `• ${partner.phone}` : ''}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-muted mt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Registered on {partner.createdAt ? new Date(partner.createdAt).toLocaleDateString() : 'Recent'}
                      </span>
                      {partner.city && (
                        <span>• {partner.city}{partner.state ? `, ${partner.state}` : ''}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleApprove(partner)}
                    disabled={actionLoading === partner.id}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-all shadow-md shadow-emerald-600/20 disabled:opacity-60 cursor-pointer"
                  >
                    {actionLoading === partner.id ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <CheckCircle className="w-4 h-4" />
                    )}
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRejectModal(partner); setRejectRemarks(''); }}
                    disabled={actionLoading === partner.id}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-500/40 text-red-400 hover:bg-red-500/10 text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reject Modal */}
      {rejectModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-surface border border-theme rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/30">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-primary">Reject Delivery Partner</h3>
            </div>
            <p className="text-sm text-muted">
              Are you sure you want to reject the delivery application for <strong className="text-primary">{rejectModal.name}</strong> ({rejectModal.email})?
            </p>
            <div>
              <label className="block text-xs font-semibold text-muted mb-1.5 uppercase tracking-wider">
                Reason for rejection (optional)
              </label>
              <textarea
                value={rejectRemarks}
                onChange={e => setRejectRemarks(e.target.value)}
                placeholder="e.g. Incomplete application or unverified contact details..."
                rows={3}
                className="w-full px-3 py-2 bg-surface2 border border-theme rounded-xl text-primary text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setRejectModal(null); setRejectRemarks(''); }}
                disabled={actionLoading === rejectModal.id}
                className="px-4 py-2 rounded-xl border border-theme text-muted hover:text-primary text-sm font-medium hover:bg-surface2"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={actionLoading === rejectModal.id}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold shadow-md shadow-red-600/20"
              >
                {actionLoading === rejectModal.id ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeliveryVerificationsTab;
