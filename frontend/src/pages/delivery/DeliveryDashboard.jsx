import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import { getAvailableDeliveries, acceptDelivery, getAssignedDeliveries } from '../../services/deliveryService';

const DeliveryDashboard = () => {
  const [available, setAvailable] = useState([]);
  const [assigned, setAssigned] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [jobs, mine] = await Promise.all([getAvailableDeliveries(), getAssignedDeliveries()]);
      setAvailable(jobs.content || []);
      setAssigned(mine.content || []);
    } catch (err) {
      toast.error(err.response?.status === 403 ? 'Your account is not approved for delivery access.' : 'Could not refresh deliveries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, [refresh]);

  const handleAccept = async (id) => {
    setAccepting(id);
    try {
      await acceptDelivery(id);
      toast.success('Delivery accepted.');
      await refresh();
    } catch (err) {
      toast.error(err.response?.status === 409 ? 'Another partner accepted this delivery first.' : 'Could not accept delivery.');
      await refresh();
    } finally {
      setAccepting(null);
    }
  };

  if (loading) return <LoadingSpinner />;
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div><h1 className="text-2xl font-bold text-primary">Delivery dashboard</h1><p className="text-muted">Refreshes every 10 seconds. Accept jobs explicitly.</p></div>
        <button onClick={refresh} className="px-3 py-2 rounded-lg border border-theme text-sm text-primary">Refresh</button>
      </div>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">Available jobs</h2>
        {available.length === 0 ? <EmptyState title="No available deliveries" description="New jobs will appear here when created." /> :
          available.map((job) => (
            <div key={job.id} className="bg-surface border border-theme rounded-xl p-4 flex flex-wrap justify-between gap-4">
              <div><p className="font-semibold text-primary">Delivery #{job.id}</p><p className="text-sm text-muted">{job.deliveryType.replaceAll('_', ' ')} · {job.pickupCity || 'Pickup'} → {job.destinationCity || 'Destination'}</p></div>
              <button disabled={accepting === job.id} onClick={() => handleAccept(job.id)} className="px-4 py-2 rounded-lg bg-blue-600 text-white disabled:opacity-50">{accepting === job.id ? 'Accepting...' : 'Accept'}</button>
            </div>
          ))}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">My active deliveries</h2>
        {assigned.filter((job) => !['DELIVERED', 'CANCELLED'].includes(job.status)).map((job) => (
          <Link key={job.id} to={`/delivery/${job.id}`} className="block bg-surface border border-theme rounded-xl p-4">
            <p className="font-semibold text-primary">Delivery #{job.id}</p><p className="text-sm text-muted">{job.status.replaceAll('_', ' ')}</p>
          </Link>
        ))}
      </section>
    </div>
  );
};

export default DeliveryDashboard;
