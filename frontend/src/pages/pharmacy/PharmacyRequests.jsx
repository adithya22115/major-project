import React, { useState, useEffect } from 'react';
import { getRequests, updateRequestStatus, approveRequestForQr } from '../../services/requestService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import StatusBadge from '../../components/common/StatusBadge';
import { toast } from 'react-hot-toast';
import { ClipboardList, Check, X, QrCode, ScanLine } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { scanDonationQr } from '../../services/donationQrService';
import { getDonations } from '../../services/donationService';
import { useAuth } from '../../context/AuthContext';

const PharmacyRequests = () => {
  const { testingModeEnabled } = useAuth();
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [scanRequest, setScanRequest] = useState(null);
  const [scanError, setScanError] = useState('');
  const [scanLoading, setScanLoading] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [manualQrCode, setManualQrCode] = useState('');
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    fetchRequests();
  }, []);

  useEffect(() => () => {
    const scanner = window.__medicycleQrScanner;
    if (scanner) scanner.stop().catch(() => {}).finally(() => scanner.clear());
    window.__medicycleQrScanner = null;
  }, []);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const data = await getRequests();
      setRequests(data);
    } catch {
      toast.error('Failed to load requests');
    } finally {
      setLoading(false);
    }
  };

  const _handleAction = async (id, status, remarks) => {
    try {
      await updateRequestStatus(id, { status, remarks });
      toast.success(
        status === 'REJECTED'
          ? 'Request rejected & status email sent to recipient'
          : `Request ${status.toLowerCase()} successfully`
      );
      fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update request');
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectModal) return;
    try {
      setActionLoading(true);
      await updateRequestStatus(rejectModal.id, {
        status: 'REJECTED',
        remarks: rejectRemarks.trim() || 'Prescription verification could not be completed or stock unavailable.'
      });
      toast.success('Request rejected & official notification email sent to patient.');
      setRejectModal(null);
      setRejectRemarks('');
      fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reject request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveForQr = async (id) => {
    try {
      await approveRequestForQr(id);
      toast.success('Request approved. Scan the matching donation QR at pickup.');
      fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to approve request');
    }
  };

  const closeScanner = () => {
    const scanner = window.__medicycleQrScanner;
    if (scanner) scanner.stop().catch(() => {}).finally(() => scanner.clear());
    window.__medicycleQrScanner = null;
    setScanRequest(null);
    setScanError('');
    setManualQrCode('');
  };

  const submitQrToken = async (qrText, request) => {
    setScanLoading(true);
    setScanError('');
    try {
      const scanner = window.__medicycleQrScanner;
      if (scanner) {
        await scanner.stop().catch(() => {});
        window.__medicycleQrScanner = null;
      }
      const result = await scanDonationQr(qrText, request.id);
      setScanResult(result);
      toast.success('QR verified. Medicine dispensed successfully.');
      setScanRequest(null);
      setManualQrCode('');
      fetchRequests();
    } catch (err) {
      setScanError(err.response?.data?.message || 'QR does not match this request.');
    } finally {
      setScanLoading(false);
    }
  };

  const handleSimulatedScan = async (request) => {
    setScanLoading(true);
    setScanError('');
    try {
      const donations = await getDonations();
      const matching = (Array.isArray(donations) ? donations : []).find(
        (d) => d.status === 'APPROVED' && d.qrCodeToken && d.medicineId === request.medicineId
          && ((d.quantity || 0) - (d.distributedQuantity || 0)) >= (request.requestedQuantity || 1)
      );
      if (!matching) {
        setScanError('No approved donation with an active QR token matches this medicine and quantity.');
        setScanLoading(false);
        return;
      }
      await submitQrToken(matching.qrCodeToken, request);
    } catch (err) {
      setScanError(err.response?.data?.message || 'Simulated scan failed.');
      setScanLoading(false);
    }
  };

  const openScanner = (request) => {
    setScanRequest(request);
    setScanError('');
    setScanResult(null);
    setTimeout(() => {
      const container = document.getElementById('donation-qr-reader');
      if (container) container.innerHTML = '';
      const scanner = new Html5Qrcode('donation-qr-reader');
      window.__medicycleQrScanner = scanner;
      scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await scanner.stop();
          window.__medicycleQrScanner = null;
          setScanLoading(true);
          try {
            const result = await scanDonationQr(decodedText, request.id);
            setScanResult(result);
            toast.success('QR verified. Medicine dispensed successfully.');
            setScanRequest(null);
            fetchRequests();
          } catch (err) {
            setScanError(err.response?.data?.message || 'QR does not match this request.');
          } finally {
            setScanLoading(false);
          }
        },
        () => {}
      ).catch(() => setScanError('Camera permission was denied or no camera is available.'));
    }, 100);
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-primary">Medicine Requests</h1>
        <p className="text-muted mt-1">
          Review requests, then scan the donation QR printed on the medicine package with{' '}
          <span className="inline-flex items-center gap-1 font-medium text-primary"><ScanLine className="h-3.5 w-3.5" /> Scan QR</span>{' '}
          to approve and dispense it at handoff.
        </p>
      </div>

      {scanResult && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-emerald-400 flex items-center gap-2">
              <Check className="h-4 w-4" /> Request #{scanResult.requestId} dispensed after QR verification
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-1 text-xs mt-2 text-muted">
              <span>Medicine: <span className="text-primary font-medium">{scanResult.medicineName}</span></span>
              <span>Batch: <span className="text-primary font-medium font-mono">{scanResult.batchNumber || 'N/A'}</span></span>
              <span>Expiry: <span className="text-primary font-medium">{scanResult.expiryDate || 'N/A'}</span></span>
              <span>Quantity: <span className="text-primary font-medium">{scanResult.quantity}</span></span>
            </div>
          </div>
          <button onClick={() => setScanResult(null)} className="text-muted hover:text-primary text-xl leading-none">×</button>
        </div>
      )}

      <div className="bg-surface rounded-xl shadow-sm border border-theme overflow-hidden">
        {requests.length === 0 ? (
          <div className="p-12">
            <EmptyState 
              title="No requests found" 
              description="There are currently no medicine requests in the system."
              icon={ClipboardList}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-surface2/50 text-subtle font-medium border-b border-theme">
                <tr>
                  <th className="px-6 py-3">Medicine</th>
                  <th className="px-6 py-3">Requested By</th>
                  <th className="px-6 py-3">Quantity</th>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme">
                {requests.map((request) => (
                  <tr key={request.id} className="hover:bg-surface2/40 transition-colors">
                    <td className="px-6 py-4 font-medium text-primary">{request.medicineName}</td>
                    <td className="px-6 py-4 text-muted">{request.recipientName || `User ID: ${request.recipientId}`}</td>
                    <td className="px-6 py-4 font-semibold text-primary">{request.requestedQuantity}</td>
                    <td className="px-6 py-4 text-subtle">{new Date(request.createdAt).toLocaleDateString()}</td>
                    <td className="px-6 py-4">
                      <StatusBadge status={request.status} />
                    </td>
                    <td className="px-6 py-4">
                      {(request.status === 'PENDING' || request.status === 'APPROVED') && (
                        <div className="flex items-center gap-2">
                          {request.status === 'PENDING' && (
                            <>
                              <button 
                                onClick={() => handleApproveForQr(request.id)}
                                className="p-1.5 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 rounded transition-colors"
                                title="Approve for pickup"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button 
                                onClick={() => { setRejectModal(request); setRejectRemarks(''); }}
                                className="p-1.5 bg-red-500/15 text-red-400 hover:bg-red-500/25 border border-red-500/30 rounded transition-colors"
                                title="Reject Request"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => openScanner(request)}
                            className="px-3 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded text-xs font-medium transition-colors flex items-center gap-1.5"
                            title="Scan donation QR to approve and dispense"
                          >
                            <QrCode className="h-4 w-4" />
                            Scan QR
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {scanRequest && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl border border-theme shadow-2xl w-full max-w-md p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-primary">Scan Donation QR</h2>
                <p className="text-sm text-muted mt-1">{scanRequest.medicineName} · {scanRequest.requestedQuantity} units</p>
              </div>
              <button onClick={closeScanner} className="text-muted hover:text-primary text-xl">×</button>
            </div>
            <div id="donation-qr-reader" className="overflow-hidden rounded-xl" />
            <div className="mt-4 space-y-2 border-t border-theme pt-3">
              <label className="block text-xs font-medium text-muted">Manual QR Token / Payload</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualQrCode}
                  onChange={(e) => setManualQrCode(e.target.value)}
                  placeholder="Paste QR token or JSON payload..."
                  className="flex-1 rounded-lg bg-surface2 border border-theme px-3 py-2 text-xs font-mono text-primary focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  disabled={scanLoading || !manualQrCode.trim()}
                  onClick={() => submitQrToken(manualQrCode.trim(), scanRequest)}
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  Verify
                </button>
              </div>
              {testingModeEnabled && (
                <button
                  type="button"
                  disabled={scanLoading}
                  onClick={() => handleSimulatedScan(scanRequest)}
                  className="w-full py-2 rounded-lg border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors"
                >
                  Simulate Matching QR Scan (Testing Mode)
                </button>
              )}
            </div>
            {scanLoading && <p className="text-sm text-emerald-600 dark:text-emerald-400 mt-3">Validating donation and request...</p>}
            {scanError && (
              <div className="mt-3 space-y-2">
                <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">{scanError}</p>
                <button
                  type="button"
                  onClick={() => openScanner(scanRequest)}
                  className="w-full py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 transition-colors"
                >
                  Scan Again
                </button>
              </div>
            )}
            <p className="text-xs text-muted mt-4">The QR carries the donor's medicine details. The server checks medicine identity, expiry date, batch quantity, approval status, and remaining donation quantity before dispensing.</p>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl border border-theme shadow-2xl w-full max-w-md p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-primary">Reject Medicine Request</h2>
              <p className="text-sm text-muted mt-1">
                Provide a reason for rejecting the request for <span className="font-semibold text-primary">{rejectModal.medicineName}</span>. This reason will be officially emailed to the recipient.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                Rejection Reason / Remarks
              </label>
              <textarea
                value={rejectRemarks}
                onChange={(e) => setRejectRemarks(e.target.value)}
                placeholder="e.g. Prescription does not match dosage, stock unavailable, doctor signature unclear..."
                className="w-full px-3.5 py-2.5 bg-surface2 border border-theme rounded-xl text-primary text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 resize-none h-24"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setRejectModal(null); setRejectRemarks(''); }}
                className="px-4 py-2 text-sm text-muted hover:text-primary rounded-xl border border-theme transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectConfirm}
                disabled={actionLoading}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-500 rounded-xl transition-all shadow-md shadow-red-600/20 disabled:opacity-60"
              >
                {actionLoading ? 'Rejecting...' : 'Confirm & Email Patient'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PharmacyRequests;
