import UploadPreview from '../../components/common/UploadPreview';
import React, { useEffect, useState } from 'react';
import {
  CheckCircle, Clock, ShieldCheck, XCircle, Building2, Stethoscope,
  User, ArrowRight, Heart, Truck, Image as ImageIcon, ZoomIn, X, Package
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { getUsers, updateUserStatus } from '../../services/adminService';
import { getDonations } from '../../services/donationService';
import { getPendingPharmacyVerifications } from '../../services/pharmacyVerificationService';
import { getPendingDoctorVerifications } from '../../services/doctorVerificationService';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const UserVerificationsTab = ({ onSwitchWorkflow }) => {
  const [regularUsers, setRegularUsers] = useState([]);
  const [donations, setDonations] = useState([]);
  const [pendingPharmaciesCount, setPendingPharmaciesCount] = useState(0);
  const [pendingDoctorsCount, setPendingDoctorsCount] = useState(0);
  const [pendingDeliveryCount, setPendingDeliveryCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [previewImage, setPreviewImage] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [allUsers, allDonations, pendingPharmacies, pendingDoctors] = await Promise.all([
        getUsers(),
        getDonations().catch(() => []),
        getPendingPharmacyVerifications().catch(() => []),
        getPendingDoctorVerifications().catch(() => []),
      ]);

      const usersList = allUsers || [];
      setDonations(allDonations || []);

      // Filter out professional and specialized accounts: pharmacies, doctors, and delivery partners have dedicated sections
      const pendingRegular = usersList.filter(
        u => !u.verified && u.role !== 'PHARMACY' && u.role !== 'DOCTOR' && u.role !== 'DELIVERY_PARTNER'
      );
      setRegularUsers(pendingRegular);

      // Count unverified delivery partners
      const unverifiedDelivery = usersList.filter(u => !u.verified && u.role === 'DELIVERY_PARTNER');
      setPendingDeliveryCount(unverifiedDelivery.length);

      // Count unverified pharmacies (both from verification table and user list)
      const unverifiedPharmacies = usersList.filter(u => !u.verified && u.role === 'PHARMACY');
      const pharmacyIds = new Set((pendingPharmacies || []).map(p => p.userId));
      unverifiedPharmacies.forEach(u => pharmacyIds.add(u.id));
      setPendingPharmaciesCount(Math.max((pendingPharmacies || []).length, pharmacyIds.size));

      // Count unverified doctors (both from verification table and user list)
      const unverifiedDoctors = usersList.filter(u => !u.verified && u.role === 'DOCTOR');
      const doctorIds = new Set((pendingDoctors || []).map(d => d.userId));
      unverifiedDoctors.forEach(u => doctorIds.add(u.id));
      setPendingDoctorsCount(Math.max((pendingDoctors || []).length, doctorIds.size));
    } catch {
      toast.error('Failed to load user verifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const changeStatus = async (user, isVerified) => {
    setActionLoading(user.id);
    try {
      const approvalRemarks = isVerified
        ? 'Your account has been verified and approved by an administrator. You now have full access to MediCycle.'
        : 'Application rejected by administrator.';
      await updateUserStatus(user.id, { isVerified, remarks: approvalRemarks });
      setRegularUsers(previous => previous.filter(item => item.id !== user.id));
      toast.success(isVerified ? `User ${user.name} approved successfully` : `User ${user.name} rejected`);
    } catch {
      toast.error('Failed to update user verification');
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
      setRegularUsers(previous => previous.filter(item => item.id !== rejectModal.id));
      toast.success(`User ${rejectModal.name} rejected successfully`);
      setRejectModal(null);
      setRejectRemarks('');
    } catch {
      toast.error('Failed to reject user verification');
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Informational banners directing professional verifications to their dedicated sections */}
      {(pendingPharmaciesCount > 0 || pendingDoctorsCount > 0 || pendingDeliveryCount > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pendingPharmaciesCount > 0 && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-emerald-400">
                    {pendingPharmaciesCount} Pharmacy Verification{pendingPharmaciesCount > 1 ? 's' : ''} Pending
                  </h4>
                  <p className="text-xs text-muted mt-0.5">
                    Drug licenses and store documents are reviewed in the Pharmacy section.
                  </p>
                </div>
              </div>
              {onSwitchWorkflow && (
                <button
                  type="button"
                  onClick={() => onSwitchWorkflow('PHARMACY')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shadow-sm"
                >
                  Pharmacies <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {pendingDoctorsCount > 0 && (
            <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-indigo-400">
                    {pendingDoctorsCount} Doctor Verification{pendingDoctorsCount > 1 ? 's' : ''} Pending
                  </h4>
                  <p className="text-xs text-muted mt-0.5">
                    Medical council registrations are reviewed in Doctor Verifications.
                  </p>
                </div>
              </div>
              {onSwitchWorkflow && (
                <button
                  type="button"
                  onClick={() => onSwitchWorkflow('DOCTOR')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shadow-sm"
                >
                  Doctors <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {pendingDeliveryCount > 0 && (
            <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-cyan-500/20 text-cyan-400">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-cyan-400">
                    {pendingDeliveryCount} Delivery Partner{pendingDeliveryCount > 1 ? 's' : ''} Pending
                  </h4>
                  <p className="text-xs text-muted mt-0.5">
                    Delivery partners are now reviewed in the dedicated Delivery Partners tab.
                  </p>
                </div>
              </div>
              {onSwitchWorkflow && (
                <button
                  type="button"
                  onClick={() => onSwitchWorkflow('DELIVERY')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shadow-sm"
                >
                  Delivery <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main General Users Section */}
      <section className="bg-surface border border-theme rounded-2xl overflow-hidden shadow-sm" aria-labelledby="user-verifications-heading">
        <div className="p-5 border-b border-theme flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 id="user-verifications-heading" className="text-xl font-bold text-primary flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-400" /> General User Verifications
            </h2>
            <p className="text-sm text-muted mt-1">
              Review and approve registered donors and recipients before they access platform services.
            </p>
          </div>
          <span className="bg-surface2 px-3 py-1 rounded-full text-xs font-semibold text-primary border border-theme self-start">
            {regularUsers.length} Pending
          </span>
        </div>

        {regularUsers.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
            <p className="text-primary font-semibold">No pending general user verifications.</p>
            <p className="text-sm text-muted mt-1">
              All donors and recipients are currently verified and active.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-theme">
            {regularUsers.map(user => {
              const isDonor = user.role === 'DONOR';
              const isRecipient = user.role === 'RECIPIENT';

              // Find any donations associated with this donor
              const userDonations = isDonor
                ? (donations || []).filter(d => d.donorId === user.id || d.donorName === user.name)
                : [];
              const userPhotos = userDonations.flatMap(d => (d.imageUrls || []).map(url => ({
                url,
                medicineName: d.medicineName,
                batchNumber: d.batchNumber,
                condition: d.condition,
                expiryDate: d.expiryDate,
                createdAt: d.createdAt,
              })));

              return (
                <div key={user.id} className="p-5 space-y-4 hover:bg-surface2/30 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-base flex-shrink-0 ${
                        isDonor
                          ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                          : isRecipient
                          ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                          : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                      }`}>
                        {isDonor ? <Heart className="w-5 h-5" /> : <User className="w-5 h-5" />}
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-primary text-base">{user.name}</p>
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${
                            isDonor
                              ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                              : isRecipient
                              ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                              : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                          }`}>
                            {user.role}
                          </span>
                        </div>
                        <p className="text-sm text-muted mt-0.5">
                          {user.email} {user.phone ? `• ${user.phone}` : ''}
                        </p>
                        <div className="flex items-center gap-3 text-xs text-muted mt-1">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Registered on {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Recent'}
                          </span>
                          {user.city && (
                            <span>• {user.city}{user.state ? `, ${user.state}` : ''}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => changeStatus(user, true)}
                        disabled={actionLoading === user.id}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-all shadow-md shadow-emerald-600/20 disabled:opacity-60 cursor-pointer"
                      >
                        {actionLoading === user.id ? (
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <CheckCircle className="w-4 h-4" />
                        )}
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectModal(user);
                          setRejectRemarks('');
                        }}
                        disabled={actionLoading === user.id}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-500/30 text-red-400 text-sm font-semibold hover:bg-red-500/10 transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject
                      </button>
                    </div>
                  </div>

                  {/* Donor-only: Photos uploaded by the donor */}
                  {isDonor && (
                    <div className="mt-3 p-4 rounded-xl bg-surface2/60 border border-theme/60 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <ImageIcon className="w-4 h-4 text-rose-400" />
                          <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                            Photos Uploaded by Donor ({userPhotos.length})
                          </h4>
                        </div>
                        {userDonations.length > 0 && (
                          <span className="text-xs text-muted">
                            {userDonations.length} medicine donation{userDonations.length > 1 ? 's' : ''} submitted
                          </span>
                        )}
                      </div>

                      {userPhotos.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                          {userPhotos.map((photo, pIdx) => (
                            <button
                              key={pIdx}
                              type="button"
                              onClick={() => setPreviewImage(photo)}
                              className="group relative rounded-lg overflow-hidden border border-theme bg-surface hover:border-rose-500/50 transition-all text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-rose-500"
                            >
                              <div className="aspect-square w-full bg-slate-900/50 flex items-center justify-center overflow-hidden">
                                <UploadPreview
                                  src={photo.url}
                                  alt={photo.medicineName || 'Medicine photo'}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                  onError={(e) => {
                                    e.target.style.display = 'none';
                                    e.target.parentNode.innerHTML = '<span class="text-[10px] text-muted p-2 text-center">Preview unavailable</span>';
                                  }}
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                  <ZoomIn className="w-5 h-5" />
                                </div>
                              </div>
                              <div className="p-1.5 bg-surface text-[11px] truncate">
                                <p className="font-semibold text-primary truncate">{photo.medicineName || 'Medicine'}</p>
                                <p className="text-muted text-[10px] truncate">Batch: {photo.batchNumber || 'N/A'}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-surface/50 border border-theme/40 text-xs text-muted flex items-center gap-2">
                          <Package className="w-4 h-4 text-subtle" />
                          <span>No medicine donation photos uploaded yet by this donor.</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Full Image Preview Modal */}
      {previewImage && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setPreviewImage(null)}>
          <div className="bg-surface border border-theme rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl space-y-3" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b border-theme flex items-center justify-between">
              <div>
                <h3 className="font-bold text-primary text-base">
                  {previewImage.medicineName || 'Medicine Photo Uploaded by Donor'}
                </h3>
                <p className="text-xs text-muted">
                  Batch: {previewImage.batchNumber || 'N/A'} {previewImage.condition ? `• Condition: ${previewImage.condition}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface2 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-black/40 max-h-[70vh] overflow-hidden">
              <UploadPreview
                src={previewImage.url}
                alt={previewImage.medicineName || 'Enlarged medicine'}
                className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg"
              />
            </div>
            <div className="p-3 border-t border-theme flex justify-end">
              <UploadPreview as="a"
                href={previewImage.url}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-blue-400 hover:text-blue-300 font-semibold"
              >
                Open Original in New Tab →
              </UploadPreview>
            </div>
          </div>
        </div>
      )}

      {/* Reject Confirmation Modal */}
      {rejectModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-surface border border-theme rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-semibold text-primary">
              Reject {rejectModal.role} Application
            </h3>
            <p className="text-sm text-muted">
              Are you sure you want to reject the application of{' '}
              <span className="font-semibold text-primary">{rejectModal.name}</span>? An official notification will be sent to their email ({rejectModal.email}).
            </p>
            <textarea
              value={rejectRemarks}
              onChange={(e) => setRejectRemarks(e.target.value)}
              className="w-full px-4 py-3 bg-surface2 border border-theme rounded-xl text-primary text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 resize-none outline-none"
              rows={3}
              placeholder="Reason for rejection (e.g. Incomplete profile details or unverified contact)..."
            />
            <div className="flex gap-3 justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setRejectModal(null);
                  setRejectRemarks('');
                }}
                className="px-4 py-2 text-sm text-muted hover:text-primary border border-theme rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={actionLoading === rejectModal.id}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-xl transition-all shadow-md shadow-red-600/20 disabled:opacity-60 cursor-pointer"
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

export default UserVerificationsTab;
