import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyzeMedicineImage, createDonation } from '../../services/donationService';
import FileUpload from '../../components/common/FileUpload';
import { toast } from 'react-hot-toast';
import { Save, X } from 'lucide-react';

const DonateMedicine = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [imageDecision, setImageDecision] = useState(null);
  const [fieldConfidence, setFieldConfidence] = useState({});
  const [formData, setFormData] = useState({
    medicineName: '',
    manufacturer: '',
    category: 'TABLET',
    dosage: '',
    description: '',
    requiresPrescription: false,
    quantity: '',
    batchNumber: '',
    manufactureDate: '',
    expiryDate: '',
    condition: 'SEALED',
    remarks: ''
  });

  const [images, setImages] = useState([]);
  const scanVersion = useRef(0);
  const [printedText, setPrintedText] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [scanMessage, setScanMessage] = useState('');

  useEffect(() => {
    if (!images[0]) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(images[0]);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [images]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (imageDecision === 'REJECT') {
      toast.error('This medicine is expired and cannot be donated.');
      return;
    }
    // Validate expiry date is in future
    if (new Date(formData.expiryDate) <= new Date()) {
      toast.error('Expiry date must be in the future');
      return;
    }

    setLoading(true);

    try {
      const data = new FormData();
      Object.keys(formData).forEach(key => {
        data.append(key, formData[key]);
      });

      // Append images
      images.forEach(img => {
        data.append('images', img);
      });

      await createDonation(data);
      toast.success('Donation submitted successfully!');
      navigate('/donor/donations');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit donation');
    } finally {
      setLoading(false);
    }
  };

  const changeImages = files => {
    scanVersion.current++;
    setImages(files);
    setAnalyzing(false);
    setFieldConfidence({});
    setPrintedText('');
    setImageDecision(null);
    setScanMessage('');
  };

  const handleAnalyzeImage = async (useCloud = false) => {
    if (!images[0]) {
      toast.error('Upload a medicine photo first');
      return;
    }
    const version = ++scanVersion.current;
    setAnalyzing(true);
    setFieldConfidence({});
    setPrintedText('');
    setImageDecision(null);
    setScanMessage('');
    try {
      let extracted;
      if (useCloud) {
        const result = await analyzeMedicineImage(images[0], formData.medicineName, formData.dosage);
        if (version !== scanVersion.current) return;
        if (!result.analysisAvailable) {
          setScanMessage('Online analysis is unavailable. Try Scan Medicine on this device or enter the details manually.');
          return;
        }
        if (!result.packagingAvailable) {
          setScanMessage('No readable package detected. Try Scan Medicine on this device or enter the details manually.');
          return;
        }
        extracted = result;
        setImageDecision(result.decision);
        setFieldConfidence(result.fieldConfidence || {});
        setScanMessage([...(result.warnings || []), 'Check each suggestion against the label before submitting.'].join(' '));
      } else {
        const { readPrintedText, readLabel } = await import('../../services/labelOcr');
        const text = await readPrintedText(images[0]);
        if (version !== scanVersion.current) return;
        setPrintedText(text);
        extracted = readLabel(text);
        setScanMessage(text
          ? 'Review the printed text below. Only empty fields with a matching label were filled.'
          : 'No readable text found. Try a clearer photo or enter the details manually.');
      }
      setFormData(prev => ({
        ...prev,
        medicineName: prev.medicineName || extracted.medicineName || '',
        manufacturer: prev.manufacturer || extracted.manufacturer || '',
        dosage: prev.dosage || extracted.dosage || '',
        quantity: prev.quantity || String(extracted.quantity ?? ''),
        expiryDate: prev.expiryDate || extracted.expiryDate?.slice(0, 7) || '',
        manufactureDate: prev.manufactureDate || extracted.manufactureDate?.slice(0, 7) || '',
        batchNumber: prev.batchNumber || extracted.batchNumber || '',
        requiresPrescription: prev.requiresPrescription || extracted.requiresPrescription === true,
      }));
    } catch {
      if (version === scanVersion.current) setScanMessage('Unable to read the image. Try again or enter the details manually.');
    } finally {
      if (version === scanVersion.current) setAnalyzing(false);
    }
  };

  const inputClass = "w-full rounded-lg bg-surface2 border border-theme text-primary placeholder-subtle p-2.5 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 transition-colors";
  const labelClass = "block text-sm font-medium text-muted mb-1.5";

  const expiryWarning = (() => {
    if (!formData.expiryDate) return '';
    const [y, m] = formData.expiryDate.split('-').map(Number);
    if (!y || !m) return '';
    const expiryEnd = new Date(y, m, 0);
    const diffDays = Math.ceil((expiryEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return 'Selected expiry month has already passed and cannot be donated.';
    if (diffDays <= 30) return `Near-expiry notice: expires in ~${diffDays} days; pharmacies prioritize longer shelf-life.`;
    return '';
  })();

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-primary">Donate Medicine</h1>
        <p className="text-muted mt-1">Please provide accurate details about the medicine you are donating.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Medicine Information Section */}
        <div className="bg-surface rounded-xl shadow-sm border border-theme p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-primary mb-5 pb-3 border-b border-theme">Medicine Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="col-span-1 md:col-span-2">
              <label className={labelClass}>Medicine Name *</label>
              <input type="text" name="medicineName" required value={formData.medicineName} onChange={handleChange} className={inputClass} placeholder="e.g. Paracetamol 500mg" />
            </div>

            <div>
              <label className={labelClass}>Manufacturer</label>
              <input type="text" name="manufacturer" value={formData.manufacturer} onChange={handleChange} className={inputClass} placeholder="e.g. GSK" />
            </div>

            <div>
              <label className={labelClass}>Category *</label>
              <select name="category" value={formData.category} onChange={handleChange} className={inputClass}>
                <option value="TABLET">Tablet</option>
                <option value="CAPSULE">Capsule</option>
                <option value="SYRUP">Syrup</option>
                <option value="INJECTION">Injection</option>
                <option value="CREAM">Cream/Ointment</option>
                <option value="DROPS">Drops</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>Dosage</label>
              <input type="text" name="dosage" value={formData.dosage} onChange={handleChange} className={inputClass} placeholder="e.g. 500mg, 10ml" />
            </div>

            <div className="flex items-center mt-6">
              <input type="checkbox" id="requiresPrescription" name="requiresPrescription" checked={formData.requiresPrescription} onChange={handleChange} className="h-4 w-4 bg-surface2 border-theme rounded text-blue-600 focus:ring-blue-500" />
              <label htmlFor="requiresPrescription" className="ml-2 block text-sm text-primary">
                This medicine requires a doctor's prescription
              </label>
            </div>

            <div className="col-span-1 md:col-span-2">
              <label className={labelClass}>Description (Optional)</label>
              <textarea name="description" rows="2" value={formData.description} onChange={handleChange} className={inputClass} placeholder="Any specific details about the medicine..."></textarea>
            </div>
          </div>
        </div>

        {/* Donation Details Section */}
        <div className="bg-surface rounded-xl shadow-sm border border-theme p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-primary mb-5 pb-3 border-b border-theme">Donation Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelClass}>Quantity (Units/Strips) *</label>
              <input type="number" name="quantity" min="1" required value={formData.quantity} onChange={handleChange} className={inputClass} />
            </div>

            <div>
              <label className={labelClass}>Batch Number *</label>
              <input type="text" name="batchNumber" required value={formData.batchNumber} onChange={handleChange} className={inputClass} />
            </div>

            <div>
              <label className={labelClass}>Manufacture Date (Optional)</label>
              <input type="month" name="manufactureDate" value={formData.manufactureDate} onChange={handleChange} className={inputClass} />
            </div>

            <div>
              <label className={labelClass}>Expiry Date *</label>
              <input type="month" name="expiryDate" required value={formData.expiryDate} onChange={handleChange} className={`${inputClass} font-mono tabular-nums`} />
              {expiryWarning && (
                <p className={`text-xs mt-1.5 font-medium ${expiryWarning.includes('already passed') ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
                  {expiryWarning}
                </p>
              )}
            </div>

            <div className="col-span-1 md:col-span-2">
              <label className={labelClass}>Condition *</label>
              <div className="flex gap-4">
                {['SEALED', 'NEW', 'USED'].map((cond) => (
                  <label key={cond} className="inline-flex items-center cursor-pointer">
                    <input type="radio" name="condition" value={cond} checked={formData.condition === cond} onChange={handleChange} className="form-radio h-4 w-4 bg-surface2 border-theme text-blue-600 focus:ring-blue-500" />
                    <span className="ml-2 text-sm text-primary capitalize">{cond.toLowerCase()}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Upload Section */}
        <div className="bg-surface rounded-xl shadow-sm border border-theme p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-primary mb-5 pb-3 border-b border-theme">Upload Images</h2>
          <div className="mb-6">
            <label className={labelClass}>Medicine Photos (Optional, helps verification)</label>
            <p className="text-xs text-subtle mb-3">Upload clear photos showing the medicine name, batch number, and expiry date.</p>
            <FileUpload
              onFileSelect={changeImages}
              accept="image/*"
              multiple={true}
              maxSize={5}
              capture="environment"
            />
            {images[0] && previewUrl && (
              <div className="mt-4 flex items-center gap-4 rounded-lg border border-theme bg-surface2/40 p-3">
                <img
                  src={previewUrl}
                  alt="Selected medicine packaging"
                  className="h-20 w-20 rounded-lg object-cover border border-theme"
                />
                <div className="text-sm text-muted">
                  <p className="text-primary font-medium">Scan Medicine</p>
                  <p>Image selected. You can replace it or continue with manual entry at any time.</p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => handleAnalyzeImage()}
              disabled={analyzing || images.length === 0}
              className="mt-3 px-4 py-2 border border-emerald-600 text-emerald-700 dark:text-emerald-400 rounded-lg font-medium hover:bg-emerald-50 dark:hover:bg-emerald-500/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {analyzing ? 'Analyzing Medicine Image...' : 'Scan Medicine'}
            </button>
            <button type="button" disabled={analyzing || !images.length}
              onClick={() => handleAnalyzeImage(true)}
              className="mt-3 ml-2 px-3 py-2 font-medium text-sm rounded-lg border border-theme text-primary disabled:opacity-50">
              Scan with Gemini
            </button>
            <p className="mt-2 text-xs text-muted">Scan Medicine reads printed English on this device. Scan with Gemini sends the first photo for online analysis. Use a package photo without personal details.</p>
            {scanMessage && <p role="status" className="text-sm text-muted mt-3">{scanMessage}</p>}
            {printedText && <details className="mt-2 text-sm text-primary">
              <summary className="cursor-pointer">Detected text</summary>
              <p className="whitespace-pre-wrap break-words mt-2">{printedText}</p>
            </details>}
            {Object.keys(fieldConfidence).length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(fieldConfidence).filter(([, field]) => field?.value).map(([field, detail]) => {
                  const bandLabel = detail.confidenceBand === 'HIGH'
                    ? 'High'
                    : detail.confidenceBand === 'MEDIUM'
                      ? 'Review'
                      : 'Manual';
                  return (
                    <span key={field} className={`text-xs px-2.5 py-1 rounded-full border font-mono tabular-nums ${
                      detail.confidenceBand === 'HIGH'
                        ? 'text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10'
                        : detail.confidenceBand === 'MEDIUM'
                          ? 'text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10'
                          : 'text-red-700 dark:text-red-400 border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10'
                    }`}>
                      {field}: {bandLabel} ({Math.round((detail.confidence || 0) * 100)}%)
                    </span>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-subtle mt-2">AI suggestions are not a substitute for checking the package yourself. You can edit every field.</p>
            {imageDecision && imageDecision !== 'CONTINUE' && (
              <button
                type="button"
                onClick={() => setScanMessage('Continue with Manual Entry selected. Complete the form using the package label.')}
                className="mt-3 mr-2 px-3 py-1.5 rounded-lg border border-theme text-primary text-sm"
              >
                Continue with Manual Entry
              </button>
            )}
            {imageDecision && (
              <div className={`mt-3 rounded-lg border p-3 text-sm ${imageDecision === 'CONTINUE' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : imageDecision === 'REJECT' ? 'border-red-500/30 bg-red-500/10 text-red-400'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                }`}>
                {imageDecision === 'CONTINUE' && 'Check the suggested expiry against the package before pharmacy review.'}
                {imageDecision === 'REJECT' && 'The scanned expiry appears to have passed. Check the printed date.'}
                {imageDecision === 'MANUAL_VERIFICATION' && 'Packaging or expiry could not be read. Submit only for manual pharmacist verification.'}
              </div>
            )}
          </div>

          <div>
            <label className={labelClass}>Additional Remarks</label>
            <textarea name="remarks" rows="3" value={formData.remarks} onChange={handleChange} className={inputClass} placeholder="Any other notes for the pharmacy reviewing this donation..."></textarea>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-4 pt-4 pb-12">
          <button type="button" onClick={() => navigate('/donor/dashboard')} className="px-5 py-2.5 border border-theme rounded-lg text-primary font-medium hover:bg-surface2 transition-colors flex items-center gap-2">
            <X className="h-4 w-4" /> Cancel
          </button>
          <button type="submit" disabled={loading} className="px-5 py-2.5 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition-colors flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed">
            {loading ? <span className="animate-spin inline-block h-4 w-4 border-2 border-current border-t-transparent text-white rounded-full"></span> : <Save className="h-4 w-4" />}
            Submit Donation
          </button>
        </div>

      </form>
    </div>
  );
};

export default DonateMedicine;
