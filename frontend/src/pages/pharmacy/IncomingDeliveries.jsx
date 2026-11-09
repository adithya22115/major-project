import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import StatusBadge from '../../components/common/StatusBadge';
import {
  getIncomingDeliveries,
  getReceivedDeliveries,
  confirmDeliveryReceipt,
  rejectDeliveryReceipt,
  getDeliveryReceiptQr,
} from '../../services/deliveryService';
import { Truck, Check, Download, QrCode, X, PackageCheck, AlertTriangle, ShieldAlert } from 'lucide-react';

const formatDate = (value) => {
  if (!value) return 'N/A';
  try {
    return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return value;
  }
};

const safeFileName = (name, fallback = 'MediCycle_QR.png') => {
  if (!name) return fallback;
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_');
};

/** Renders the authorized QR data and downloads the actual canvas as a real PNG. */
const QrDownloadCard = ({ qr }) => {
  const wrapperRef = useRef(null);

  const handleDownload = () => {
    const canvas = wrapperRef.current?.querySelector('canvas');
    if (!canvas) {
      toast.error('QR code is not ready yet. Please try again.');
      return;
    }
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = safeFileName(qr.fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success('QR code PNG download started');
  };

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div ref={wrapperRef} className="bg-white p-3 rounded-xl border shadow-sm">
        <QRCodeCanvas value={qr.qrPayload} size={320} marginSize={4} />
      </div>
      <div className="space-y-2 text-center sm:text-left">
        <p className="text-sm font-semibold text-primary">{qr.medicineName}</p>
        <p className="text-xs text-muted">Batch: {qr.batchNumber || 'N/A'} · Qty received: {qr.receivedQuantity ?? qr.quantity ?? 'N/A'}</p>
        <p className="text-[11px] text-subtle font-mono break-all max-w-xs">{qr.inventoryQrToken || qr.qrPayload?.slice(0, 80)}</p>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
        >
          <Download className="h-4 w-4" /> Download QR Code (PNG)
        </button>
      </div>
    </div>
  );
};

const IncomingDeliveries = () => {
  const { user, refreshUser } = useAuth();
  const canViewIncoming = user?.role === 'ADMIN'
    || (user?.role === 'PHARMACY' && user?.verified === true);

  const [tab, setTab] = useState('incoming');
  const [incoming, setIncoming] = useState([]);
  const [received, setReceived] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quantities, setQuantities] = useState({});
  const [actionId, setActionId] = useState(null);
  const [receiptResult, setReceiptResult] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [receivedQr, setReceivedQr] = useState({});
  const [qrLoadingId, setQrLoadingId] = useState(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const load = useCallback(async () => {
    if (!canViewIncoming) {
      setLoading(false);
      return;
    }
    try {
      const [incomingData, receivedData] = await Promise.all([
        getIncomingDeliveries(),
        getReceivedDeliveries(),
      ]);
      setAccessDenied(false);
      setIncoming(Array.isArray(incomingData) ? incomingData : []);
      setReceived(Array.isArray(receivedData) ? receivedData : []);
      setQuantities((prev) => {
        const next = { ...prev };
        (incomingData || []).forEach((delivery) => {
          if (next[delivery.id] === undefined) {
            next[delivery.id] = delivery.quantity || 1;
          }
        });
        return next;
      });
    } catch (err) {
      if (err.response?.status === 403) {
        // The active session is not a verified pharmacy (for example after switching
        // accounts in another tab, which shares the same browser storage).
        setAccessDenied(true);
        if (refreshUser) {
          refreshUser().catch(() => {});
        }
      } else {
        toast.error('Failed to load incoming deliveries');
      }
    } finally {
      setLoading(false);
    }
  }, [canViewIncoming, refreshUser]);

  useEffect(() => {
    load();
    if (!canViewIncoming || accessDenied) return undefined;
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load, canViewIncoming, accessDenied]);

  const handleConfirm = async (delivery) => {
    const quantity = Number(quantities[delivery.id]);
    if (!Number.isInteger(quantity) || quantity < 1) {
      toast.error('Enter a valid received quantity');
      return;
    }
    if (quantity > delivery.quantity) {
      toast.error('Received quantity cannot exceed the donated quantity');
      return;
    }
    setActionId(delivery.id);
    try {
      const result = await confirmDeliveryReceipt(delivery.id, { receivedQuantity: quantity });
      setReceiptResult(result);
      toast.success('Medicine received. Inventory updated and QR code generated.');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not confirm medicine receipt');
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    if (!rejectRemarks.trim()) {
      toast.error('Provide a reason for rejecting the medicine');
      return;
    }
    setActionId(rejectTarget.id);
    try {
      await rejectDeliveryReceipt(rejectTarget.id, { remarks: rejectRemarks.trim() });
      toast.success('Receipt rejected. The medicine was not added to inventory.');
      setRejectTarget(null);
      setRejectRemarks('');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not reject the receipt');
    } finally {
      setActionId(null);
    }
  };

  const handleLoadQr = async (delivery) => {
    if (receivedQr[delivery.id]) return;
    setQrLoadingId(delivery.id);
    try {
      const qr = await getDeliveryReceiptQr(delivery.id);
      setReceivedQr((prev) => ({ ...prev, [delivery.id]: qr }));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load the inventory QR code');
    } finally {
      setQrLoadingId(null);
    }
  };

  if (loading) return <LoadingSpinner />;

  if (!canViewIncoming || accessDenied) {
    const roleLabel = user?.role ? user.role.replaceAll('_', ' ').toLowerCase() : 'guest';
    const pendingPharmacy = user?.role === 'PHARMACY' && user?.verified !== true;
    return (
      <div className="max-w-xl mx-auto bg-surface border border-theme rounded-2xl p-8 text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
          <ShieldAlert className="h-7 w-7 text-amber-400" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-primary">Incoming deliveries require a verified pharmacy</h1>
          <p className="text-sm text-muted">
            The incoming-delivery queue is limited to admin accounts and pharmacies whose license has been approved.
            Your current session is signed in as <span className="font-semibold text-primary">{user?.name || 'an unknown user'} ({roleLabel})</span>
            {pendingPharmacy ? ' — verification is still pending.' : '.'}
          </p>
        </div>
        {pendingPharmacy && (
          <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
            Complete the license verification and wait for admin approval.
          </p>
        )}
        <p className="text-xs text-muted">
          If you switched between accounts in another browser tab, sign in again here. Logging in as a second role in another tab
          replaces the shared token for this tab as well — use a separate incognito window or browser profile when testing multiple roles.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link to="/profile" className="px-4 py-2 rounded-lg border border-theme text-sm font-medium text-primary hover:bg-surface2">
            View profile
          </Link>
          {user?.role === 'PHARMACY' && (
            <Link to="/pharmacy/verification" className="px-4 py-2 rounded-lg border border-theme text-sm font-medium text-primary hover:bg-surface2">
              License verification
            </Link>
          )}
          <button
            type="button"
            onClick={() => { setAccessDenied(false); load(); }}
            className="px-4 py-2 rounded-lg border border-theme text-sm font-medium text-primary hover:bg-surface2"
          >
            Retry
          </button>
          <Link to="/staff-login" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-500">
            Sign in again
          </Link>
        </div>
      </div>
    );
  }

  const awaitingReceipt = incoming.filter((delivery) => delivery.status === 'DELIVERED');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
            <Truck className="h-6 w-6 text-blue-400" /> Incoming Deliveries
          </h1>
          <p className="text-muted mt-1 text-sm">
            Inspect delivered medicine, confirm physical receipt to add it to inventory, then preview and download the inventory QR code.
          </p>
        </div>
        <button onClick={load} className="px-3 py-2 rounded-lg border border-theme text-sm text-primary hover:bg-surface2">
          Refresh
        </button>
      </div>

      {receiptResult && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-bold text-emerald-400 flex items-center gap-2">
                <PackageCheck className="h-5 w-5" /> Medicine received into inventory
              </p>
              <p className="text-xs text-muted mt-1">
                Delivery #{receiptResult.deliveryId} · {receiptResult.medicineName} · batch {receiptResult.batchNumber || 'N/A'} · {receiptResult.receivedQuantity} units. Available stock is now {receiptResult.availableQuantity}.
              </p>
            </div>
            <button onClick={() => setReceiptResult(null)} className="text-muted hover:text-primary text-xl">×</button>
          </div>
          <QrDownloadCard qr={{
            qrPayload: receiptResult.qrPayload,
            fileName: receiptResult.inventoryQrFileName,
            medicineName: receiptResult.medicineName,
            batchNumber: receiptResult.batchNumber,
            inventoryQrToken: receiptResult.inventoryQrToken,
            receivedQuantity: receiptResult.receivedQuantity,
          }} />
        </div>
      )}

      <div className="flex gap-2 border-b border-theme">
        {[
          { key: 'incoming', label: `Awaiting receipt (${awaitingReceipt.length})` },
          { key: 'received', label: `Received (${received.length})` },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={`px-4 py-2.5 text-sm font-semibold -mb-px border-b-2 transition-colors ${
              tab === item.key ? 'border-blue-500 text-blue-400' : 'border-transparent text-muted hover:text-primary'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'incoming' ? (
        <div className="space-y-4">
          {incoming.length === 0 ? (
            <div className="bg-surface border border-theme rounded-xl p-10">
              <EmptyState title="No incoming deliveries" description="Deliveries the agent is carrying to your pharmacy will appear here." icon={Truck} />
            </div>
          ) : incoming.map((delivery) => (
            <div key={delivery.id} className="bg-surface border border-theme rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <p className="font-semibold text-primary">
                    {delivery.medicineName || 'Medicine'} <span className="text-subtle font-normal">· Delivery #{delivery.id}</span>
                  </p>
                  <p className="text-xs text-muted mt-1">
                    Batch: {delivery.batchNumber || 'N/A'} · Expiry: {formatDate(delivery.expiryDate)} · Donated qty: {delivery.quantity ?? 'N/A'}
                  </p>
                </div>
                <StatusBadge status={delivery.status} />
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-surface2/40 border border-theme/50 p-3">
                  <p className="text-subtle">Donation</p>
                  <p className="text-primary font-medium">#{delivery.donationId} · from {delivery.pickupContactName || 'donor'}</p>
                  <p className="text-muted">{delivery.pickupAddress}{delivery.pickupCity ? `, ${delivery.pickupCity}` : ''}{delivery.pickupPincode ? ` - ${delivery.pickupPincode}` : ''}</p>
                </div>
                <div className="rounded-lg bg-surface2/40 border border-theme/50 p-3">
                  <p className="text-subtle">Delivery agent</p>
                  <p className="text-primary font-medium">{delivery.status === 'DELIVERED' ? 'Handed over at pharmacy' : delivery.status === 'IN_TRANSIT' ? 'In transit to pharmacy' : 'Assigned, awaiting pickup'}</p>
                  <p className="text-muted">{delivery.deliveryNotes}</p>
                </div>
              </div>

              {delivery.status === 'DELIVERED' ? (
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 pt-2 border-t border-theme">
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">Verified received quantity</label>
                    <input
                      type="number"
                      min="1"
                      max={delivery.quantity || undefined}
                      value={quantities[delivery.id] ?? ''}
                      onChange={(e) => setQuantities((prev) => ({ ...prev, [delivery.id]: e.target.value }))}
                      className="w-32 px-3 py-2 bg-surface2 border border-theme rounded-lg text-primary text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleConfirm(delivery)}
                    disabled={actionId === delivery.id}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    {actionId === delivery.id ? 'Receiving...' : 'Confirm Medicine Received'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRejectTarget(delivery); setRejectRemarks(''); }}
                    disabled={actionId === delivery.id}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-red-400 text-sm font-medium hover:bg-red-500/25 transition-colors disabled:opacity-60"
                  >
                    <X className="h-4 w-4" /> Report problem
                  </button>
                </div>
              ) : (
                <p className="text-xs text-amber-400 flex items-center gap-1.5 pt-2 border-t border-theme">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Receipt confirmation unlocks after the delivery agent hands over the medicine.
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {received.length === 0 ? (
            <div className="bg-surface border border-theme rounded-xl p-10">
              <EmptyState title="No received deliveries yet" description="Confirm receipt of an incoming delivery to register its inventory QR code." icon={QrCode} />
            </div>
          ) : received.map((delivery) => (
            <div key={delivery.id} className="bg-surface border border-theme rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <p className="font-semibold text-primary">
                    {delivery.medicineName || 'Medicine'} <span className="text-subtle font-normal">· Delivery #{delivery.id}</span>
                  </p>
                  <p className="text-xs text-muted mt-1">
                    Batch: {delivery.batchNumber || 'N/A'} · Received: {delivery.receivedQuantity ?? 'N/A'} units · {formatDate(delivery.receiptConfirmedAt)}
                  </p>
                </div>
                <StatusBadge status={delivery.receiptRejected ? 'REJECTED' : 'RECEIVED'} />
              </div>

              {delivery.receiptRejected ? (
                <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                  Receipt rejected — not added to inventory.{delivery.receiptRemarks ? ` Reason: ${delivery.receiptRemarks}` : ''}
                </p>
              ) : receivedQr[delivery.id] ? (
                <QrDownloadCard qr={{
                  ...receivedQr[delivery.id],
                  medicineName: receivedQr[delivery.id].medicineName || delivery.medicineName,
                  batchNumber: receivedQr[delivery.id].batchNumber || delivery.batchNumber,
                  receivedQuantity: delivery.receivedQuantity,
                }} />
              ) : (
                <button
                  type="button"
                  onClick={() => handleLoadQr(delivery)}
                  disabled={qrLoadingId === delivery.id}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors disabled:opacity-60"
                >
                  <QrCode className="h-4 w-4" />
                  {qrLoadingId === delivery.id ? 'Loading QR...' : 'Preview & Download QR'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl border border-theme shadow-2xl w-full max-w-md p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-primary">Reject medicine at receipt</h2>
              <p className="text-sm text-muted mt-1">
                {rejectTarget.medicineName} · batch {rejectTarget.batchNumber || 'N/A'} will NOT be added to inventory.
              </p>
            </div>
            <textarea
              value={rejectRemarks}
              onChange={(e) => setRejectRemarks(e.target.value)}
              placeholder="Reason: damaged packaging, expired medicine, quantity mismatch..."
              className="w-full px-3.5 py-2.5 bg-surface2 border border-theme rounded-xl text-primary text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none h-24"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => { setRejectTarget(null); setRejectRemarks(''); }}
                className="px-4 py-2 text-sm text-muted hover:text-primary rounded-xl border border-theme"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReject}
                disabled={actionId === rejectTarget.id}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-500 rounded-xl disabled:opacity-60"
              >
                {actionId === rejectTarget.id ? 'Rejecting...' : 'Reject receipt'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IncomingDeliveries;
