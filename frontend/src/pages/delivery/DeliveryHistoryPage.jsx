import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { getAssignedDeliveries } from '../../services/deliveryService';

const DeliveryHistoryPage = () => {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    getAssignedDeliveries(0, 50).then((data) => setHistory((data.content || []).filter((item) => ['DELIVERED', 'CANCELLED'].includes(item.status)))).catch(() => setError('Could not load delivery history.'));
  }, []);
  if (error) return <p className="text-red-400">{error}</p>;
  if (!history) return <LoadingSpinner />;
  return <div className="space-y-5"><h1 className="text-2xl font-bold text-primary">Delivery history</h1>{history.length === 0 ? <EmptyState title="No delivery history" description="Completed deliveries will appear here." /> : <div className="space-y-3">{history.map((item) => <Link key={item.id} to={`/delivery/${item.id}`} className="block bg-surface border border-theme rounded-xl p-4"><p className="font-semibold text-primary">Delivery #{item.id}</p><p className="text-sm text-muted">{item.deliveryType.replaceAll('_', ' ')} · {item.status}</p></Link>)}</div>}</div>;
};

export default DeliveryHistoryPage;
