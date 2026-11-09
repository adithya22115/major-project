import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import StatusBadge from '../../components/common/StatusBadge';
import { getRecipientTrackings } from '../../services/deliveryService';

const RecipientDeliveriesPage = () => {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getRecipientTrackings()
      .then(setDeliveries)
      .catch(() => toast.error('Could not load active deliveries.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-primary">Track deliveries</h1>
        <p className="text-muted mt-1">Only your active deliveries are shown.</p>
      </div>
      {deliveries.length === 0 ? (
        <div className="bg-surface rounded-xl border border-theme p-12">
          <EmptyState title="No active deliveries" description="Tracking becomes available after a request is approved and assigned." />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {deliveries.map((delivery) => (
            <Link key={delivery.deliveryId} to={`/recipient/deliveries/${delivery.deliveryId}`} className="bg-surface border border-theme rounded-xl p-5 hover:border-blue-500/50 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-primary">{delivery.medicineName || 'Medicine'} · {delivery.quantity} units</p>
                  <p className="text-sm text-muted mt-1">{delivery.destinationCity || 'Destination'}</p>
                </div>
                <StatusBadge status={delivery.status} />
              </div>
              <p className="text-xs text-muted mt-4">
                {delivery.partnerLocation?.stale ? 'Last location is stale' : delivery.lastUpdatedAt ? `Updated ${new Date(delivery.lastUpdatedAt).toLocaleTimeString()}` : 'Waiting for partner location'}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default RecipientDeliveriesPage;
