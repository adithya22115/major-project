import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { getAssignedDeliveries, updateDeliveryStatus } from '../../services/deliveryService';

const DeliveryDetailsPage = () => {
  const { id } = useParams();
  const [delivery, setDelivery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await getAssignedDeliveries(0, 50);
      setDelivery((result.content || []).find((item) => String(item.id) === id) || null);
    } catch { toast.error('Could not load delivery details.'); } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const advance = async (status) => {
    setUpdating(true);
    try { await updateDeliveryStatus(id, status); toast.success('Delivery status updated.'); await load(); }
    catch (err) { toast.error(err.response?.data?.message || 'Status update failed.'); }
    finally { setUpdating(false); }
  };

  if (loading) return <LoadingSpinner />;
  if (!delivery) return <div className="text-center text-muted">Delivery not found or no longer assigned to you.</div>;
  return (
    <div className="max-w-2xl space-y-5">
      <Link to="/delivery/dashboard" className="text-blue-400 text-sm">← Back to dashboard</Link>
      <div className="bg-surface border border-theme rounded-2xl p-6 space-y-4">
        <h1 className="text-2xl font-bold text-primary">Delivery #{delivery.id}</h1>
        <p className="text-muted">{delivery.deliveryType.replaceAll('_', ' ')}</p>
        <p className="text-primary"><strong>Pickup:</strong> {delivery.pickupAddress}, {delivery.pickupCity}</p>
        <p className="text-primary"><strong>Destination:</strong> {delivery.destinationAddress}, {delivery.destinationCity}</p>
        <p className="text-muted">Status: {delivery.status.replaceAll('_', ' ')}</p>
        {delivery.status === 'ASSIGNED' && <button disabled={updating} onClick={() => advance('IN_TRANSIT')} className="px-4 py-2 rounded-lg bg-blue-600 text-white">Mark picked up</button>}
        {delivery.status === 'IN_TRANSIT' && <button disabled={updating} onClick={() => advance('DELIVERED')} className="px-4 py-2 rounded-lg bg-emerald-600 text-white">Mark delivered</button>}
      </div>
    </div>
  );
};

export default DeliveryDetailsPage;
