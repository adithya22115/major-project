import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import DeliveryMap from '../../components/common/DeliveryMap';
import { getAssignedDeliveries, updateDeliveryLocation, updateDeliveryStatus } from '../../services/deliveryService';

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

  if (loading) return <LoadingSpinner />;
  if (!delivery) return <div className="text-center text-muted">Delivery not found or no longer assigned to you.</div>;
  return (
    <div className="max-w-4xl space-y-5">
      <Link to="/delivery/dashboard" className="text-blue-400 text-sm">← Back to dashboard</Link>
      <div className="bg-surface border border-theme rounded-2xl p-6 space-y-4">
        <h1 className="text-2xl font-bold text-primary">Delivery #{delivery.id}</h1>
        <p className="text-muted">{delivery.deliveryType.replaceAll('_', ' ')}</p>
        <p className="text-primary"><strong>Medicine:</strong> {delivery.medicineName || 'Medicine'} · {delivery.quantity || '-'} units</p>
        <p className="text-primary"><strong>Pickup:</strong> {delivery.pickupAddress}, {delivery.pickupCity}</p>
        <p className="text-muted text-sm">{delivery.pickupContactName || 'Authorized pickup contact'} · {delivery.pickupContactPhone || 'Phone unavailable'}</p>
        <p className="text-primary"><strong>Destination:</strong> {delivery.destinationAddress}, {delivery.destinationCity}</p>
        <p className="text-muted text-sm">{delivery.destinationContactName || 'Authorized recipient'} · {delivery.destinationContactPhone || 'Phone unavailable'}</p>
        <p className="text-muted">Status: {delivery.status.replaceAll('_', ' ')}</p>
        {locationError && <p className="text-sm text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">{locationError}</p>}
        {routeInfo && <p className="text-sm text-blue-400">Current route: {routeInfo.distance || 'distance unavailable'} · ETA {routeInfo.duration || 'unavailable'}</p>}
        {delivery.status === 'ASSIGNED' && <button disabled={updating} onClick={() => advance('IN_TRANSIT')} className="px-4 py-2 rounded-lg bg-blue-600 text-white">Mark picked up</button>}
        {delivery.status === 'IN_TRANSIT' && <button disabled={updating} onClick={() => advance('DELIVERED')} className="px-4 py-2 rounded-lg bg-emerald-600 text-white">Mark delivered</button>}
      </div>
      <div className="bg-surface border border-theme rounded-2xl p-4">
        <h2 className="text-lg font-semibold text-primary mb-3">
          {delivery.status === 'ASSIGNED' ? 'Navigate to pickup' : 'Navigate to recipient'}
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
