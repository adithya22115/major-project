import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import DeliveryMap from '../../components/common/DeliveryMap';
import { getAssignedDeliveries, updateDeliveryLocation, updateDeliveryStatus } from '../../services/deliveryService';
import { ArrowRight, MapPin, Phone } from 'lucide-react';

const DeliveryDetailsPage = () => {
  const { id } = useParams();
  const [delivery, setDelivery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [currentLocation, setCurrentLocation] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const lastSentAt = useRef(0);

  const load = useCallback(async () => {
    try {
      const result = await getAssignedDeliveries(0, 50);
      setDelivery((result.content || []).find((item) => String(item.id) === id) || null);
    } catch { toast.error('Could not load delivery details.'); } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!delivery || !['ASSIGNED', 'IN_TRANSIT'].includes(delivery.status)) return undefined;
    if (!navigator.geolocation) {
      setLocationError('This browser does not support location tracking.');
      return undefined;
    }

    const handlePosition = async (position) => {
      const location = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      };
      setCurrentLocation(location);
      setLocationError('');
      if (Date.now() - lastSentAt.current < 7000) return;
      lastSentAt.current = Date.now();
      try {
        await updateDeliveryLocation(id, location);
      } catch (err) {
        setLocationError(err.response?.data?.message || 'Location update failed. Retrying...');
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      handlePosition,
      (error) => setLocationError(
        error.code === error.PERMISSION_DENIED
          ? 'Location permission is required for navigation and live tracking.'
          : 'GPS is unavailable. Check your device location settings.'
      ),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [delivery, id]);

  const advance = async (status) => {
    setUpdating(true);
    try { await updateDeliveryStatus(id, status); toast.success('Delivery status updated.'); await load(); }
    catch (err) { toast.error(err.response?.data?.message || 'Status update failed.'); }
    finally { setUpdating(false); }
  };

  const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
  const place = (address, city, state, pincode) =>
    [address, city, state, pincode].filter(Boolean).join(', ');

  if (loading) return <LoadingSpinner />;
  if (!delivery) return <div className="text-center text-muted">Delivery not found or no longer assigned to you.</div>;
  const toPharmacy = delivery.deliveryType === 'DONOR_TO_PHARMACY';
  return (
    <div className="max-w-4xl space-y-5">
      <Link to="/delivery/dashboard" className="text-blue-400 text-sm">← Back to dashboard</Link>
      <div className="bg-surface border border-theme rounded-2xl p-6 space-y-4">
        <h1 className="text-2xl font-bold text-primary">Delivery #{delivery.id}</h1>
        <p className="text-muted">{delivery.deliveryType.replaceAll('_', ' ')}</p>
        {(delivery.medicineName || delivery.quantity) && (
          <p className="text-sm text-primary">
            {delivery.medicineName}{delivery.batchNumber ? ` · Batch ${delivery.batchNumber}` : ''}{delivery.quantity ? ` · ${delivery.quantity} units` : ''}
          </p>
        )}

        {delivery.routeInstruction && (
          <p className="flex items-start gap-2 rounded-xl bg-blue-500/5 border border-blue-500/20 p-3 text-sm text-primary">
            <MapPin className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
            <span>{delivery.routeInstruction}</span>
          </p>
        )}

        <div className="rounded-xl border border-theme/60 bg-surface2/30 p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-400">1 · Pickup first</p>
          <p className="text-primary"><strong>Address:</strong> {place(delivery.pickupAddress, delivery.pickupCity, delivery.pickupState, delivery.pickupPincode)}</p>
          <p className="text-primary">
            <strong>Contact:</strong> {delivery.pickupContactName || 'Not shared'}
            {delivery.pickupContactPhone && (
              <a href={telHref(delivery.pickupContactPhone)} className="ml-2 inline-flex items-center gap-1 text-blue-400 font-medium">
                <Phone className="h-3.5 w-3.5" /> {delivery.pickupContactPhone}
              </a>
            )}
          </p>
        </div>

        <div className="rounded-xl border border-theme/60 bg-surface2/30 p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-400 flex items-center gap-1">
            <ArrowRight className="h-3.5 w-3.5" /> 2 · Then deliver to
          </p>
          <p className="text-primary"><strong>Address:</strong> {place(delivery.destinationAddress, delivery.destinationCity, delivery.destinationState, delivery.destinationPincode)}</p>
          <p className="text-primary">
            <strong>Contact:</strong> {delivery.destinationContactName || 'Not shared'}
            {delivery.destinationContactPhone && (
              <a href={telHref(delivery.destinationContactPhone)} className="ml-2 inline-flex items-center gap-1 text-blue-400 font-medium">
                <Phone className="h-3.5 w-3.5" /> {delivery.destinationContactPhone}
              </a>
            )}
          </p>
        </div>

        {delivery.deliveryNotes && <p className="text-sm text-muted">{delivery.deliveryNotes}</p>}
        <p className="text-muted">Status: {delivery.status.replaceAll('_', ' ')}</p>
        {locationError && <p className="text-sm text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">{locationError}</p>}
        {routeInfo && <p className="text-sm text-blue-400">Current route: {routeInfo.distance || 'distance unavailable'} · ETA {routeInfo.duration || 'unavailable'}</p>}
        {delivery.status === 'ASSIGNED' && (
          <button disabled={updating} onClick={() => advance('IN_TRANSIT')} className="px-4 py-2 rounded-lg bg-blue-600 text-white disabled:opacity-60">
            Confirm Pickup
          </button>
        )}
        {delivery.status === 'IN_TRANSIT' && (
          <button disabled={updating} onClick={() => advance('DELIVERED')} className="px-4 py-2 rounded-lg bg-emerald-600 text-white disabled:opacity-60">
            Confirm Arrival / Hand Over Medicine
          </button>
        )}
        {delivery.status === 'DELIVERED' && (
          <p className="text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3">
            {toPharmacy ? 'Handed over at the pharmacy.' : 'Delivered to the recipient.'}
          </p>
        )}
      </div>
      <div className="bg-surface border border-theme rounded-2xl p-4">
        <h2 className="text-lg font-semibold text-primary mb-3">
          {delivery.status === 'ASSIGNED' ? 'Navigate to pickup' : toPharmacy ? 'Route to pharmacy' : 'Route to recipient'}
        </h2>
        <DeliveryMap
          pickupAddress={`${delivery.pickupAddress}, ${delivery.pickupCity || ''}`}
          destinationAddress={`${delivery.destinationAddress}, ${delivery.destinationCity || ''}`}
          status={delivery.status}
          currentLocation={currentLocation}
          onRouteInfo={setRouteInfo}
        />
        <p className="text-xs text-muted mt-2">
          Live location updates are sent approximately every 7 seconds while this delivery is active.
        </p>
      </div>
    </div>
  );
};

export default DeliveryDetailsPage;
