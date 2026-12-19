import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Package, RefreshCw, ClipboardList, CheckCircle2, Clock3, Truck } from 'lucide-react';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { getInventory } from '../../services/inventoryService';
import { getRequests } from '../../services/requestService';

const PharmacyReports = () => {
  const [inventory, setInventory] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const [inventoryData, requestData] = await Promise.all([getInventory(), getRequests()]);
      setInventory(Array.isArray(inventoryData) ? inventoryData : []);
      setRequests(Array.isArray(requestData) ? requestData : []);
    } catch (error) {
      toast.error(error.response?.status === 403
        ? 'Your pharmacy account is not approved to view reports.'
        : 'Failed to load pharmacy report data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const totals = useMemo(() => ({
    medicines: inventory.length,
    available: inventory.reduce((sum, item) => sum + (item.availableQuantity || 0), 0),
    reserved: inventory.reduce((sum, item) => sum + (item.reservedQuantity || 0), 0),
    distributed: inventory.reduce((sum, item) => sum + (item.distributedQuantity || 0), 0),
    pending: requests.filter((request) => request.status === 'PENDING').length,
    approved: requests.filter((request) => request.status === 'APPROVED').length,
    completed: requests.filter((request) => request.status === 'COMPLETED').length,
    rejected: requests.filter((request) => request.status === 'REJECTED').length,
  }), [inventory, requests]);

  if (loading) return <LoadingSpinner />;

  const cards = [
    { label: 'Medicines in inventory', value: totals.medicines, icon: Package, color: 'text-blue-500' },
    { label: 'Available units', value: totals.available, icon: Package, color: 'text-emerald-500' },
    { label: 'Reserved units', value: totals.reserved, icon: Clock3, color: 'text-amber-500' },
    { label: 'Units distributed', value: totals.distributed, icon: Truck, color: 'text-indigo-500' },
    { label: 'Pending requests', value: totals.pending, icon: ClipboardList, color: 'text-orange-500' },
    { label: 'Approved requests', value: totals.approved, icon: CheckCircle2, color: 'text-cyan-500' },
  ];
  const inventoryRows = inventory.map((item) => ({
    ...item,
    availableQuantity: item.availableQuantity || 0,
    reservedQuantity: item.reservedQuantity || 0,
    distributedQuantity: item.distributedQuantity || 0,
    expiredQuantity: item.expiredQuantity || 0,
    total: (item.availableQuantity || 0) + (item.reservedQuantity || 0)
      + (item.distributedQuantity || 0) + (item.expiredQuantity || 0),
  }));
  const maxInventoryTotal = Math.max(1, ...inventoryRows.map((item) => item.total));
  const requestStatuses = [
    { label: 'Pending', value: totals.pending, color: 'bg-amber-500' },
    { label: 'Approved', value: totals.approved, color: 'bg-blue-500' },
    { label: 'Completed', value: totals.completed, color: 'bg-emerald-500' },
    { label: 'Rejected', value: totals.rejected, color: 'bg-rose-500' },
  ];
  const maxStatusCount = Math.max(1, ...requestStatuses.map((status) => status.value));
  const requestedMedicines = Object.values(requests.reduce((groups, request) => {
    const name = request.medicineName || 'Medicine';
    groups[name] ||= { name, quantity: 0, count: 0 };
    groups[name].quantity += request.requestedQuantity || 0;
    groups[name].count += 1;
    return groups;
  }, {})).sort((a, b) => b.quantity - a.quantity).slice(0, 8);
  const maxRequestedQuantity = Math.max(1, ...requestedMedicines.map((medicine) => medicine.quantity));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-primary">Pharmacy Reports</h1>
          <p className="mt-1 text-muted">Inventory and medicine request activity.</p>
        </div>
        <button
          type="button"
          onClick={loadReport}
          className="inline-flex items-center gap-2 rounded-lg border border-theme px-3 py-2 text-sm text-primary hover:bg-surface2"
        >
          <RefreshCw className="h-4 w-4" /> Refresh report
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-xl border border-theme bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted">{label}</p>
              <Icon className={`h-5 w-5 ${color}`} />
            </div>
            <p className="mt-3 text-3xl font-bold text-primary">{value.toLocaleString()}</p>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border border-theme bg-surface">
        <div className="border-b border-theme px-5 py-4">
          <h2 className="font-semibold text-primary">Inventory by medicine</h2>
          <p className="mt-1 text-sm text-muted">Stock distribution across available, reserved, distributed, and expired units.</p>
        </div>
        {inventory.length === 0 ? (
          <EmptyState title="No inventory data" description="Verified medicines will appear here when they are added to inventory." />
        ) : (
          <div className="space-y-5 p-5" role="list" aria-label="Inventory quantities by medicine">
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted" aria-label="Inventory chart legend">
              {[
                ['bg-emerald-500', 'Available'], ['bg-amber-500', 'Reserved'],
                ['bg-blue-500', 'Distributed'], ['bg-rose-500', 'Expired'],
              ].map(([color, label]) => (
                <span key={label} className="inline-flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-sm ${color}`} aria-hidden="true" />{label}
                </span>
              ))}
            </div>
            {inventoryRows.map((item) => {
              const segments = [
                { key: 'availableQuantity', label: 'Available', color: 'bg-emerald-500' },
                { key: 'reservedQuantity', label: 'Reserved', color: 'bg-amber-500' },
                { key: 'distributedQuantity', label: 'Distributed', color: 'bg-blue-500' },
                { key: 'expiredQuantity', label: 'Expired', color: 'bg-rose-500' },
              ];
              return (
                <div key={item.id} role="listitem" className="space-y-2">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-primary">{item.medicineName || 'Medicine'}</span>
                    <span className="shrink-0 text-muted">{item.total.toLocaleString()} total units</span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface2" role="img" aria-label={`${item.medicineName || 'Medicine'} inventory: ${segments.map(({ key, label }) => `${label} ${item[key]}`).join(', ')}`}>
                    {segments.map(({ key, label, color }) => item.total > 0 && item[key] > 0 && (
                      <span key={key} title={`${label}: ${item[key]}`} className={color} style={{ width: `${(item[key] / maxInventoryTotal) * 100}%` }} />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-4">
                    {segments.map(({ key, label }) => (
                      <span key={key}>{label}: <strong className="font-semibold text-primary">{item[key].toLocaleString()}</strong></span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="overflow-hidden rounded-xl border border-theme bg-surface">
          <div className="border-b border-theme px-5 py-4">
            <h2 className="font-semibold text-primary">Medicine requests by status</h2>
            <p className="mt-1 text-sm text-muted">Count of requests in each stage.</p>
          </div>
          {requests.length === 0 ? (
            <EmptyState title="No request data" description="Request status totals will appear here when recipients submit requests." />
          ) : (
            <div className="space-y-5 p-5" role="img" aria-label={requestStatuses.map((status) => `${status.label}: ${status.value}`).join(', ')}>
              {requestStatuses.map((status) => (
                <div key={status.label} className="space-y-2">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-primary">{status.label}</span>
                    <span className="font-semibold text-primary">{status.value}</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-surface2">
                    <div className={`h-full rounded-full ${status.color}`} style={{ width: `${(status.value / maxStatusCount) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border border-theme bg-surface">
          <div className="border-b border-theme px-5 py-4">
            <h2 className="font-semibold text-primary">Requested units by medicine</h2>
            <p className="mt-1 text-sm text-muted">Top medicines by total quantity requested.</p>
          </div>
          {requests.length === 0 ? (
            <EmptyState title="No request data" description="Requested medicine quantities will appear here when recipients submit requests." />
          ) : requestedMedicines.length === 0 ? (
            <EmptyState title="No requested quantities" description="There are no requested units to chart yet." />
          ) : (
            <div className="space-y-5 p-5" role="list" aria-label="Requested units by medicine">
              {requestedMedicines.map((medicine) => (
                <div key={medicine.name} role="listitem" className="space-y-2">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-primary">{medicine.name}</span>
                    <span className="shrink-0 text-muted">{medicine.quantity.toLocaleString()} units · {medicine.count} requests</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-surface2" role="img" aria-label={`${medicine.name}: ${medicine.quantity} units requested`}>
                    <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(medicine.quantity / maxRequestedQuantity) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default PharmacyReports;
