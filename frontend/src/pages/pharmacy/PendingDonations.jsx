import UploadPreview from '../../components/common/UploadPreview';
import React, { useCallback, useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getDonations, getDonationById } from '../../services/donationService';
import { verifyDonation } from '../../services/verificationService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import StatusBadge from '../../components/common/StatusBadge';
import { toast } from 'react-hot-toast';
import {
  ShieldCheck, Check, X, AlertTriangle, Image as ImageIcon, ZoomIn,
  User, Calendar, Hash, FileText, Pill, Clock, QrCode,
  Download, ArrowLeft, ExternalLink, MapPin
} from 'lucide-react';
import { createDonationQr } from '../../services/donationQrService';
import { QRCodeSVG } from 'qrcode.react';

const PendingDonations = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [allDonations, setAllDonations] = useState([]);
  const [filterTab, setFilterTab] = useState('PENDING'); // 'PENDING' | 'APPROVED'
  const [selectedDonation, setSelectedDonation] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [qrData, setQrData] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);

  /* Photo already attached by the donor, if any (no pharmacist upload needed) */
  const donorPhotoUrl = selectedDonation?.packagingPhotoUrl || selectedDonation?.imageUrls?.[0] || '';

  /* QR content is built from the donor's submitted donation details */
  const buildQrPayload = (donation, qr) => {
    if (qr?.qrPayload) return qr.qrPayload;
    if (!donation?.qrCodeToken) return '';
    return JSON.stringify({
      token: donation.qrCodeToken,
      donationId: donation.id,
      donorId: donation.donorId,
      donorName: donation.donorName,
      donorPhone: donation.donorPhone,
      pickupAddress: donation.donorAddress,
      pickupCity: donation.city,
      pickupState: donation.state,
      pickupPincode: donation.pincode,
      medicineName: donation.medicineName,
      batchNumber: donation.batchNumber || null,
      expiryDate: donation.expiryDate,
      quantity: donation.quantity,
      remainingQuantity: (donation.quantity || 0) - (donation.distributedQuantity || 0),
      verificationStatus: donation.status,
    });
  };

  const qrValue = qrData?.qrPayload || buildQrPayload(selectedDonation, qrData);

  /* ─── QR file name helper ─── */
  const getQrFilename = (donation, generatedQr = qrData) => {
    if (generatedQr?.qrCodeFileName) return generatedQr.qrCodeFileName;
    const medicineName = (donation?.medicineName || 'medicine')
      .trim()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'medicine';
    const receivedDate = donation?.createdAt
      ? new Date(donation.createdAt).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    return `${medicineName}-${receivedDate}.svg`;
  };

  const downloadQr = (svg, donation) => {
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getQrFilename(donation);
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectDonation = useCallback((donation) => {
    setSelectedDonation(donation);
    if (donation?.qrCodeToken) {
      setQrData({ qrCodeToken: donation.qrCodeToken, qrCodeFileName: donation.qrCodeFileName });
    } else {
      setQrData(null);
    }
    setRemarks('');
  }, []);

  /* Auto-download QR when first created */
  useEffect(() => {
    if (!qrData || !selectedDonation) return;
    const frame = window.requestAnimationFrame(() => {
      const svg = document.querySelector('[data-donation-qr="true"]');
      if (svg) {
        downloadQr(svg, selectedDonation);
        toast.success(`QR saved as ${getQrFilename(selectedDonation)}`);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [qrData, selectedDonation]);

  const handleDownloadQr = () => {
    const svg = document.querySelector('[data-donation-qr="true"]');
    if (!svg || !selectedDonation) {
      toast.error('QR code is not ready to download');
      return;
    }
    downloadQr(svg, selectedDonation);
  };

  /* ─── Fetch donations ─── */
  const fetchPendingDonations = useCallback(async (focusId = id) => {
    try {
      setLoading(true);
      const data = await getDonations();
      const list = Array.isArray(data) ? data : [];
      setAllDonations(list);

      // Keep the approved batch and its QR selected when the queue refreshes.
      if (focusId) {
        const found = list.find(d => String(d.id) === String(focusId));
        if (found) {
          handleSelectDonation(found);
          if (found.status === 'APPROVED') {
            setFilterTab('APPROVED');
          }
        } else {
          // Attempt direct fetch
          try {
            const single = await getDonationById(focusId);
            if (single) {
              setAllDonations(prev => [single, ...prev.filter(d => d.id !== single.id)]);
              handleSelectDonation(single);
              if (single.status === 'APPROVED') setFilterTab('APPROVED');
            }
          } catch {
            toast.error('Specified donation could not be loaded');
          }
        }
      } else if (list.length > 0) {
        // Auto-select first pending donation if none selected
        const firstPending = list.find(d => d.status === 'PENDING' || d.status === 'UNDER_REVIEW');
        if (firstPending) {
          handleSelectDonation(firstPending);
        } else if (list[0]) {
          handleSelectDonation(list[0]);
        }
      }
    } catch {
      toast.error('Failed to load donations');
      setAllDonations([]);
    } finally {
      setLoading(false);
    }
  }, [handleSelectDonation, id]);

  useEffect(() => {
    fetchPendingDonations();
  }, [fetchPendingDonations]);

  /* Sync selection when :id param changes */
  useEffect(() => {
    if (id && allDonations.length > 0) {
      const found = allDonations.find(d => String(d.id) === String(id));
      if (found && (!selectedDonation || selectedDonation.id !== found.id)) {
        handleSelectDonation(found);
        if (found.status === 'APPROVED') setFilterTab('APPROVED');
      }
    }}, [id, allDonations, selectedDonation, handleSelectDonation]);
  /* ─── Filtered list based on active tab ─── */
  const filteredDonations = allDonations.filter(d => {
    if (filterTab === 'PENDING') return d.status === 'PENDING' || d.status === 'UNDER_REVIEW';
    if (filterTab === 'APPROVED') return d.status === 'APPROVED';
    return true;
  });

  const pendingCount = allDonations.filter(d => d.status === 'PENDING' || d.status === 'UNDER_REVIEW').length;
  const approvedCount = allDonations.filter(d => d.status === 'APPROVED').length;

  /* ─── Select a donation (initialize QR + packaging state) ─── */
  /* ─── Verify (Approve / Reject) ─── */
  const handleVerify = async (status) => {
    if (!selectedDonation) return;

    if (status === 'REJECTED' && !remarks.trim()) {
      toast.error('Remarks are required when rejecting a donation');
      return;
    }

    try {
      setActionLoading(true);
      await verifyDonation(selectedDonation.id, {
        result: status,
        remarks
      });

      toast.success(`Donation ${status.toLowerCase()} successfully!`);
      if (status === 'APPROVED') {
        setSelectedDonation(prev => ({ ...prev, status: 'APPROVED' }));
        setFilterTab('APPROVED');
      } else {
        setSelectedDonation(null);
      }
      setRemarks('');
      await fetchPendingDonations(status === 'APPROVED' ? selectedDonation.id : null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to verify donation');
    } finally {
      setActionLoading(false);
    }
  };

  /* ─── Create QR code from the donor's submitted details ─── */
  const handleCreateQr = async () => {
    if (!selectedDonation) return;
    const photoToUse = donorPhotoUrl;
    try {
      setActionLoading(true);
      const result = await createDonationQr(selectedDonation.id, {
        medicineName: selectedDonation.medicineName,
        batchNumber: selectedDonation.batchNumber,
        expiryDate: selectedDonation.expiryDate,
        quantity: selectedDonation.quantity,
        packagingPhotoUrl: photoToUse,
        donorId: selectedDonation.donorId,
        verificationStatus: 'APPROVED',
      });
      setQrData(result);
      setSelectedDonation(prev => ({
        ...prev,
        qrCodeToken: result.qrCodeToken,
        qrCodeFileName: result.qrCodeFileName,
        packagingPhotoUrl: photoToUse
      }));
      toast.success('Donation QR Code successfully generated!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create donation QR code');
    } finally {
      setActionLoading(false);
    }
  };

  /* ─── Approve and immediately generate QR code ─── */
  const handleApproveAndGenerateQr = async () => {
    if (!selectedDonation) return;
    const photoToUse = donorPhotoUrl;
    try {
      setActionLoading(true);
      // Step 1: Approve donation
      await verifyDonation(selectedDonation.id, {
        result: 'APPROVED',
        remarks: remarks.trim() || 'Verified packaging and approved for inventory with QR issuance.'
      });
      toast.success('Donation approved!');

      // Step 2: Create QR code
      const result = await createDonationQr(selectedDonation.id, {
        medicineName: selectedDonation.medicineName,
        batchNumber: selectedDonation.batchNumber,
        expiryDate: selectedDonation.expiryDate,
        quantity: selectedDonation.quantity,
        packagingPhotoUrl: photoToUse,
        donorId: selectedDonation.donorId,
        verificationStatus: 'APPROVED',
      });
      setQrData(result);
      setSelectedDonation(prev => ({
        ...prev,
        status: 'APPROVED',
        qrCodeToken: result.qrCodeToken,
        qrCodeFileName: result.qrCodeFileName,
        packagingPhotoUrl: photoToUse
      }));
      setFilterTab('APPROVED');
      setRemarks('');
      await fetchPendingDonations(selectedDonation.id);
      toast.success('Dispensing QR code created successfully!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed during approval or QR creation');
    } finally {
      setActionLoading(false);
    }
  };

  /* ─── Date formatting helper ─── */
  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: 'numeric', month: 'short', year: 'numeric'
      });
    } catch { return dateStr; }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/pharmacy/dashboard')}
              className="text-muted hover:text-primary transition-colors p-1 -ml-1 rounded-lg"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-2xl font-bold text-primary">Medicine Donation Review & QR</h1>
          </div>
          <p className="text-muted mt-1 text-sm">
            Inspect donor-submitted medicine details, review packaging documents, verify, and generate secure dispensing QR codes.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ═══════════ LEFT PANEL — Donation Queue ═══════════ */}
        <div className="lg:col-span-1 bg-surface rounded-xl shadow-sm border border-theme overflow-hidden h-[calc(100vh-200px)] flex flex-col">

          {/* Filter Tabs */}
          <div className="flex border-b border-theme bg-surface2/30">
            <button
              type="button"
              onClick={() => { setFilterTab('PENDING'); }}
              className={`flex-1 py-3 text-sm font-semibold text-center transition-colors ${
                filterTab === 'PENDING'
                  ? 'text-amber-400 border-b-2 border-amber-400 bg-amber-500/5'
                  : 'text-muted hover:text-primary'
              }`}
            >
              <Clock className="h-3.5 w-3.5 inline mr-1 -mt-0.5" />
              Pending ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => { setFilterTab('APPROVED'); }}
              className={`flex-1 py-3 text-sm font-semibold text-center transition-colors ${
                filterTab === 'APPROVED'
                  ? 'text-emerald-400 border-b-2 border-emerald-400 bg-emerald-500/5'
                  : 'text-muted hover:text-primary'
              }`}
            >
              <Check className="h-3.5 w-3.5 inline mr-1 -mt-0.5" />
              Approved ({approvedCount})
            </button>
          </div>

          {/* Donation List */}
          <div className="flex-1 overflow-y-auto">
            {filteredDonations.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="Queue is empty"
                  description={
                    filterTab === 'PENDING'
                      ? 'No pending donations to verify.'
                      : 'No approved donations yet.'
                  }
                  icon={ShieldCheck}
                />
              </div>
            ) : (
              <ul className="divide-y divide-theme">
                {filteredDonations.map(donation => (
                  <li key={donation.id}>
                    <button
                      onClick={() => handleSelectDonation(donation)}
                      className={`w-full text-left px-4 py-4 hover:bg-surface2/40 transition-colors ${
                        selectedDonation?.id === donation.id ? 'bg-surface2/60 border-l-4 border-blue-500' : 'border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-semibold text-primary line-clamp-1">{donation.medicineName}</span>
                        <StatusBadge status={donation.status} />
                      </div>
                      <div className="text-xs text-muted mt-1 space-y-0.5">
                        {donation.donorName && (
                          <div className="flex items-center gap-1">
                            <User className="w-3 h-3 text-blue-400" />
                            <span>{donation.donorName}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-subtle">
                          <span>Qty: {donation.quantity} units</span>
                          <span>Exp: {formatDate(donation.expiryDate)}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted mt-2 pt-1.5 border-t border-theme/40">
                        <span>Batch: {donation.batchNumber || 'N/A'}</span>
                        {donation.imageUrls && donation.imageUrls.length > 0 ? (
                          <span className="text-emerald-400 flex items-center gap-1 font-medium">
                            <ImageIcon className="w-3 h-3" />
                            {donation.imageUrls.length} file{donation.imageUrls.length > 1 ? 's' : ''}
                          </span>
                        ) : (
                          <span className="text-subtle">No docs</span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* ═══════════ RIGHT PANEL — Verification & Review Detail ═══════════ */}
        <div className="lg:col-span-2">
          {selectedDonation ? (
            <div className="bg-surface rounded-xl shadow-sm border border-theme overflow-hidden">
              <div className="px-6 py-4 border-b border-theme bg-surface2/30 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-primary flex items-center gap-2">
                    Review Medicine Donation #{selectedDonation.id}
                  </h2>
                  <p className="text-xs text-muted">Submitted on {formatDate(selectedDonation.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={selectedDonation.status} />
                  {selectedDonation.qrCodeToken && (
                    <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 flex items-center gap-1">
                      <QrCode className="w-3 h-3" /> QR Active
                    </span>
                  )}
                </div>
              </div>

              <div className="p-6 space-y-6 max-h-[calc(100vh-270px)] overflow-y-auto">

                {/* ── Donor Details Section ── */}
                <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-blue-400 flex items-center gap-2 mb-3">
                    <User className="w-4 h-4" />
                    Donor Information & Location
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p className="text-subtle text-xs mb-0.5">Donor Name</p>
                      <p className="font-semibold text-primary">{selectedDonation.donorName || 'Registered Donor'}</p>
                    </div>
                    <div>
                      <p className="text-subtle text-xs mb-0.5">Phone</p>
                      <p className="font-medium text-primary">{selectedDonation.donorPhone || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-subtle text-xs mb-0.5">City / State</p>
                      <p className="font-medium text-primary">
                        {selectedDonation.city ? `${selectedDonation.city}, ${selectedDonation.state || ''}` : 'N/A'}
                      </p>
                    </div>
                    <div>
                      <p className="text-subtle text-xs mb-0.5">Pincode</p>
                      <p className="font-medium text-primary">{selectedDonation.pincode || 'N/A'}</p>
                    </div>
                    <div className="col-span-2 sm:col-span-3">
                      <p className="text-subtle text-xs mb-0.5">Pickup Address (used in QR)</p>
                      <p className="font-medium text-primary">{selectedDonation.donorAddress || 'Not provided by the donor'}</p>
                    </div>
                    <div>
                      <p className="text-subtle text-xs mb-0.5">Coordinates</p>
                      <p className="font-medium text-primary text-xs flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-blue-400" />
                        {selectedDonation.latitude ? `${selectedDonation.latitude.toFixed(2)}, ${selectedDonation.longitude.toFixed(2)}` : 'N/A'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* ── Medicine Details Section ── */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-primary flex items-center gap-2">
                    <Pill className="w-4 h-4 text-emerald-400" />
                    Medicine Specifications
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-6 bg-surface2/20 p-4 rounded-xl border border-theme/50">
                    <div>
                      <p className="text-xs text-subtle mb-0.5">Medicine Name</p>
                      <p className="font-bold text-primary text-base">{selectedDonation.medicineName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-subtle mb-0.5">Dosage / Strength</p>
                      <p className="font-medium text-primary">{selectedDonation.medicineDosage || 'Standard'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-subtle mb-0.5">Category</p>
                      <p className="font-medium text-primary capitalize">{selectedDonation.medicineCategory?.toLowerCase() || 'Medicine'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-subtle mb-0.5">Quantity Donated</p>
                      <p className="font-semibold text-primary text-emerald-400">{selectedDonation.quantity} units</p>
                    </div>
                    <div>
                      <p className="text-xs text-subtle mb-0.5">Batch Number</p>
                      <p className="font-medium text-primary flex items-center gap-1 font-mono">
                        <Hash className="w-3 h-3 text-muted" />
                        {selectedDonation.batchNumber || 'N/A'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-subtle mb-0.5">Packaging Condition</p>
                      <p className="font-medium text-primary capitalize">{selectedDonation.condition?.toLowerCase() || 'Good'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-subtle mb-0.5">Manufacture Date</p>
                      <p className="font-medium text-primary">{formatDate(selectedDonation.manufactureDate)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-subtle mb-0.5">Expiry Date</p>
                      <p className={`font-semibold ${new Date(selectedDonation.expiryDate) < new Date() ? 'text-red-400' : 'text-primary'}`}>
                        <Calendar className="w-3 h-3 inline mr-1 -mt-0.5" />
                        {formatDate(selectedDonation.expiryDate)}
                        {new Date(selectedDonation.expiryDate) < new Date() && (
                          <span className="ml-1.5 text-[11px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded font-bold">
                            EXPIRED
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {selectedDonation.remarks && (
                    <div className="bg-surface2/40 rounded-xl p-3 border border-theme/40">
                      <p className="text-xs text-subtle mb-1 flex items-center gap-1">
                        <FileText className="w-3 h-3" /> Donor Remarks
                      </p>
                      <p className="text-sm text-primary">{selectedDonation.remarks}</p>
                    </div>
                  )}
                </div>

                {/* ── Documents & Photos Uploaded by Donor ── */}
                <div className="border-t border-theme pt-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-primary flex items-center gap-2">
                        <ImageIcon className="w-4 h-4 text-emerald-400" />
                        Attached Documents & Packaging Photos ({selectedDonation.imageUrls?.length || 0})
                      </h3>
                      <p className="text-xs text-muted mt-0.5">Click photo to zoom and inspect packaging authenticity</p>
                    </div>
                  </div>

                  {selectedDonation.imageUrls && selectedDonation.imageUrls.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                      {selectedDonation.imageUrls.map((imgUrl, i) => (
                        <div key={i} className="group relative rounded-xl overflow-hidden border border-theme bg-surface2/50 hover:border-emerald-500/50 transition-all flex flex-col">
                          <div
                            onClick={() => setPreviewPhoto(imgUrl)}
                            className="aspect-square relative cursor-pointer overflow-hidden"
                          >
                            <UploadPreview
                              src={imgUrl}
                              alt={`Medicine photo ${i + 1}`}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              onError={(e) => {
                                e.target.style.display = 'none';
                                e.target.parentNode.innerHTML = '<div class="text-[11px] text-muted p-2 text-center flex items-center justify-center h-full">File / Image Preview</div>';
                              }}
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <ZoomIn className="w-6 h-6" />
                            </div>
                            <div className="absolute bottom-1.5 left-1.5 bg-black/70 text-white text-[10px] px-1.5 py-0.5 rounded font-mono">
                              Doc #{i + 1}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-surface2/40 border border-theme/40 text-xs text-muted flex items-center gap-3">
                      <ImageIcon className="w-5 h-5 text-subtle flex-shrink-0" />
                      <span>No medicine packaging photos or documents were attached by the donor for this donation.</span>
                    </div>
                  )}
                </div>

                {/* ── Expiry Warning ── */}
                {new Date(selectedDonation.expiryDate) < new Date() && (
                  <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-xl flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-red-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-red-400">Critical Warning: Medicine is Expired</p>
                      <p className="text-xs text-red-300/90 mt-1">
                        This batch expired on {formatDate(selectedDonation.expiryDate)}. It must NOT be approved for redistribution. Reject this donation with appropriate disposal remarks.
                      </p>
                    </div>
                  </div>
                )}

                {/* ── Verification Action & QR Workflow (For Pending / Under Review) ── */}
                {(selectedDonation.status === 'PENDING' || selectedDonation.status === 'UNDER_REVIEW') && (
                  <div className="border-t border-theme pt-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-emerald-400" />
                        Verification & Dispensing QR Workflow
                      </h3>
                      <span className="text-xs bg-amber-500/15 text-amber-400 px-2.5 py-0.5 rounded-full border border-amber-500/30 font-medium">
                        Awaiting Verification
                      </span>
                    </div>

                    {/* Step 1: Donor-submitted data used for the QR */}
                    <div className="bg-surface2/30 rounded-xl border border-theme p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-primary">
                          Step 1: QR Details (auto-filled from the donor's submission)
                        </label>
                        <span className="text-xs text-emerald-400 flex items-center gap-1 font-medium">
                          <Check className="w-3.5 h-3.5" /> Ready from donor data
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                        <div>
                          <p className="text-subtle">Medicine</p>
                          <p className="font-semibold text-primary">{selectedDonation.medicineName}</p>
                        </div>
                        <div>
                          <p className="text-subtle">Batch</p>
                          <p className="font-medium text-primary font-mono">{selectedDonation.batchNumber || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-subtle">Expiry</p>
                          <p className="font-medium text-primary">{formatDate(selectedDonation.expiryDate)}</p>
                        </div>
                        <div>
                          <p className="text-subtle">Quantity</p>
                          <p className="font-medium text-primary">{selectedDonation.quantity} units</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 border-t border-theme/50 pt-3">
                        {donorPhotoUrl ? (
                          <UploadPreview
                            src={donorPhotoUrl}
                            alt="Packaging uploaded by donor"
                            className="w-14 h-14 object-cover rounded-lg border border-theme flex-shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 bg-surface2 rounded-lg border border-dashed border-theme flex items-center justify-center flex-shrink-0">
                            <ImageIcon className="w-6 h-6 text-subtle" />
                          </div>
                        )}
                        <p className="text-[11px] text-muted">
                          {donorPhotoUrl
                            ? 'The donor\'s packaging photo is linked to the QR code automatically.'
                            : 'The donor did not attach a packaging photo. The QR code is still generated from the submitted medicine details.'}
                        </p>
                      </div>
                    </div>

                    {/* Step 2: Inspection Remarks */}
                    <div>
                      <label className="block text-xs font-medium text-muted mb-1.5">
                        Step 2: Pharmacist Inspection Remarks (Required if rejecting)
                      </label>
                      <textarea
                        rows="2"
                        className="w-full rounded-lg bg-surface2 border border-theme shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 p-2.5 text-sm text-primary placeholder-subtle"
                        placeholder="Add notes on packaging integrity, seal condition, or verification findings..."
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                      ></textarea>
                    </div>

                    {/* Step 3: Verification & QR Action Buttons */}
                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row gap-3">
                        <button
                          type="button"
                          onClick={handleApproveAndGenerateQr}
                          disabled={actionLoading}
                          className="flex-[2] bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white py-3 px-4 rounded-xl font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg shadow-emerald-600/25"
                        >
                          <QrCode className="h-5 w-5" />
                          {actionLoading ? 'Processing...' : 'Approve & Generate Dispensing QR Code'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerify('REJECTED')}
                          disabled={actionLoading}
                          className="flex-1 bg-red-600 hover:bg-red-500 text-white py-3 px-4 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-70 shadow-md shadow-red-600/20"
                        >
                          <X className="h-4 w-4" /> Reject Donation
                        </button>
                      </div>

                      <div className="text-right">
                        <button
                          type="button"
                          onClick={() => handleVerify('APPROVED')}
                          disabled={actionLoading}
                          className="text-xs text-muted hover:text-primary transition-colors underline"
                        >
                          Approve without generating QR code now
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── QR Code Workflow (For Approved Donations) ── */}
                {selectedDonation.status === 'APPROVED' && (
                  <div className="border-t border-theme pt-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-indigo-400" />
                        Donation QR Code Workflow
                      </h3>
                      <span className="text-xs bg-indigo-500/10 text-indigo-400 px-2 py-0.5 rounded-full border border-indigo-500/20">
                        Dispensing Security
                      </span>
                    </div>

                    <p className="text-xs text-muted">
                      The QR code is filled from the donation details submitted by the donor (medicine, batch, expiry, quantity, donor). When fulfilling a recipient request, the pharmacist scans this QR to confirm the exact batch and dispense.
                    </p>

                    <div className="bg-surface2/30 rounded-xl border border-theme p-4 flex items-center gap-3">
                      {donorPhotoUrl ? (
                        <UploadPreview
                          src={donorPhotoUrl}
                          alt="Packaging uploaded by donor"
                          className="w-14 h-14 object-cover rounded-lg border border-theme flex-shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 bg-surface2 rounded-lg border border-dashed border-theme flex items-center justify-center flex-shrink-0">
                          <ImageIcon className="w-6 h-6 text-subtle" />
                        </div>
                      )}
                      <p className="text-[11px] text-muted">
                        {donorPhotoUrl
                          ? 'Packaging photo supplied by the donor is attached to the QR record.'
                          : 'No packaging photo was attached by the donor — the QR code is still generated from their submitted details.'}
                      </p>
                    </div>

                    {/* Generate / View QR */}
                    <button
                      onClick={handleCreateQr}
                      disabled={actionLoading}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-2.5 rounded-lg font-medium disabled:opacity-60 transition-colors shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2"
                    >
                      <QrCode className="w-4 h-4" />
                      {actionLoading
                        ? 'Creating QR Code...'
                        : (selectedDonation.qrCodeToken || qrData)
                          ? 'Regenerate QR Code'
                          : 'Generate Dispensing QR Code'}
                    </button>

                    {/* QR Code Presentation Box */}
                    {(qrData || selectedDonation.qrCodeToken) && (
                      <div className="flex flex-col items-center gap-4 bg-white rounded-xl p-6 border shadow-sm text-slate-800">
                        <QRCodeSVG
                          data-donation-qr="true"
                          value={qrValue || selectedDonation.qrCodeToken}
                          size={220}
                          includeMargin
                        />
                        <div className="text-center space-y-1">
                          <p className="font-bold text-slate-900 text-sm">
                            {selectedDonation.medicineName}
                          </p>
                          <p className="text-xs text-slate-500">
                            Batch: {selectedDonation.batchNumber || 'N/A'} • Expiry: {formatDate(selectedDonation.expiryDate)}
                          </p>
                          <p className="text-xs text-slate-500">
                            Pickup: {[selectedDonation.donorAddress, selectedDonation.city, selectedDonation.pincode].filter(Boolean).join(', ') || 'Donor address not provided'}
                          </p>
                          <p className="text-[11px] text-slate-400 font-mono mt-1 break-all max-w-sm">
                            Token: {qrData?.qrCodeToken || selectedDonation.qrCodeToken}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleDownloadQr}
                          className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors flex items-center gap-2 shadow"
                        >
                          <Download className="w-4 h-4" /> Download QR Code ({getQrFilename(selectedDonation)})
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-surface rounded-xl shadow-sm border border-theme h-full flex items-center justify-center p-12">
              <div className="text-center">
                <ShieldCheck className="h-12 w-12 text-subtle mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-primary mb-1">Select a donation</h3>
                <p className="text-muted text-sm max-w-sm">
                  Choose a donation from the queue on the left to review medicine details, inspect donor documents, and manage verification & QR dispensing.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ═══════════ Enlarged Photo Inspection Modal ═══════════ */}
      {previewPhoto && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setPreviewPhoto(null)}>
          <div className="bg-surface border border-theme rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl space-y-3" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b border-theme flex items-center justify-between">
              <div>
                <h3 className="font-bold text-primary text-base">
                  Medicine Packaging & Document Inspection
                </h3>
                <p className="text-xs text-muted">
                  {selectedDonation ? `${selectedDonation.medicineName} • Batch: ${selectedDonation.batchNumber} • Expiry: ${formatDate(selectedDonation.expiryDate)}` : 'Document preview'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface2 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-black/50 max-h-[70vh] overflow-hidden">
              <UploadPreview
                src={previewPhoto}
                alt="Enlarged packaging document"
                className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg shadow-lg"
              />
            </div>
            <div className="p-3 border-t border-theme flex items-center justify-between">
              <UploadPreview as="a"
                href={previewPhoto}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1"
              >
                Open Original in New Tab <ExternalLink className="w-3.5 h-3.5" />
              </UploadPreview>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PendingDonations;
