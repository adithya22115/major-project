import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import DeliveryMap from '../../components/common/DeliveryMap';
import { getRecipientTracking } from '../../services/deliveryService';

const RecipientDeliveryTrackingPage = () => {
  const { id } = useParams();
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [routeInfo, setRouteInfo] = useState(null);

  const load = useCallback(async () => {
    try {
      setTracking(await getRecipientTracking(id));
    } catch (err) {
      if (err.response?.status === 404) toast.error('This delivery is no longer active.');
      else toast.error('Could not refresh delivery tracking.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  if (loading) return <LoadingSpinner />;
  if (!tracking) return <div className="text-center text-muted">Active delivery not found.</div>;

  const location = tracking.partnerLocation;
  return (
    <div className="max-w-4xl space-y-5">
      <Link to="/recipient/deliveries" className="text-blue-400 text-sm">← Back to deliveries</Link>
      <div className="bg-surface border border-theme rounded-2xl p-6 space-y-3">
        <h1 className="text-2xl font-bold text-primary">Track {tracking.medicineName || 'delivery'}</h1>
        <p className="text-primary">Quantity: {tracking.quantity} units</p>
        <p className="text-primary">Status: {tracking.status.replaceAll('_', ' ')}</p>
        <p className="text-sm text-muted">Destination: {tracking.destinationAddress}, {tracking.destinationCity || ''}</p>
        <p className={`text-sm ${location?.stale ? 'text-amber-400' : 'text-muted'}`}>
          {location?.capturedAt
            ? `Partner location updated ${new Date(location.capturedAt).toLocaleString()}${location.stale ? ' (stale)' : ''}`
            : 'Waiting for the partner to share a location.'}
        </p>
        {routeInfo && <p className="text-sm text-blue-400">Estimated arrival: {routeInfo.duration || 'unavailable'} · {routeInfo.distance || 'distance unavailable'}</p>}
      </div>
      <div className="bg-surface border border-theme rounded-2xl p-4">
        <DeliveryMap
          pickupAddress={tracking.destinationAddress}
          destinationAddress={`${tracking.destinationAddress}, ${tracking.destinationCity || ''}`}
          status="IN_TRANSIT"
          currentLocation={location && !location.stale ? location : null}
          onRouteInfo={setRouteInfo}
        />
      </div>
    </div>
  );
};

export default RecipientDeliveryTrackingPage;
