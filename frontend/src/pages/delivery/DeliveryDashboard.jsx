import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import { getAvailableDeliveries, acceptDelivery, getAssignedDeliveries, updateDeliveryStatus } from '../../services/deliveryService';
import { useAuth } from '../../hooks/useAuth';
import { ArrowRight, MapPin, Phone, Navigation } from 'lucide-react';

const DeliveryDashboard = () => {
  const { testingModeEnabled } = useAuth();
  const navigate = useNavigate();
  const [available, setAvailable] = useState([]);
  const [assigned, setAssigned] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(null);
  const [advancing, setAdvancing] = useState(null);
  const knownJobIds = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const [jobs, mine] = await Promise.all([getAvailableDeliveries(), getAssignedDeliveries()]);
      const openJobs = jobs.content || [];

      // The dashboard polls, so a job created the moment a pharmacist approves
      // a donation or request shows up here and is announced immediately.
      if (knownJobIds.current) {
        const fresh = openJobs.filter((job) => !knownJobIds.current.has(job.id));
        if (fresh.length > 0) {
          const first = fresh[0];
          toast.success(
            `New delivery job: go to ${first.pickupContactName || first.pickupCity || 'the pickup point'} first.`,
            { duration: 7000 }
          );
        }
      }
      knownJobIds.current = new Set(openJobs.map((job) => job.id));

      setAvailable(openJobs);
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
      navigate(`/delivery/${id}`);
    } catch (err) {
      toast.error(err.response?.status === 409 ? 'Another partner accepted this delivery first.' : 'Could not accept delivery.');
      await refresh();
    } finally {
      setAccepting(null);
    }
  };

  const handleSimulateConcurrentClaim = async (id) => {
    setAccepting(id);
    try {
      const [first, second] = await Promise.allSettled([
        acceptDelivery(id),
        acceptDelivery(id),
      ]);
      const fulfilled = [first, second].filter((r) => r.status === 'fulfilled').length;
      const conflicts = [first, second].filter((r) => r.status === 'rejected' && r.reason?.response?.status === 409).length;
      toast.success(`Concurrent FCFS test complete: ${fulfilled} claim succeeded, ${conflicts} conflict(s) blocked.`);
      await refresh();
    } finally {
      setAccepting(null);
    }
  };

  const handleAdvance = async (id, status) => {
    setAdvancing(id);
    try {
      const delivery = await updateDeliveryStatus(id, status);
      if (status === 'IN_TRANSIT') {
        toast.success('Pickup confirmed.');
      } else {
        toast.success(delivery.deliveryType === 'DONOR_TO_PHARMACY'
          ? 'Arrival confirmed. Awaiting pharmacy receipt.'
          : 'Delivery to recipient confirmed.');
      }
      await refresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update the delivery status.');
    } finally {
      setAdvancing(null);
    }
  };

  const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
  const place = (address, city, state, pincode) =>
    [address, city, state, pincode].filter(Boolean).join(', ');
  const directionsUrl = (job) => {
    const origin = place(job.pickupAddress, job.pickupCity, job.pickupState, job.pickupPincode);
    const destination = place(job.destinationAddress, job.destinationCity, job.destinationState, job.destinationPincode);
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=driving`;
  };

  if (loading) return <LoadingSpinner />;
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-primary">Delivery dashboard</h1>
          <p className="text-muted">New jobs arrive automatically. Accept a job to view its details, open directions, and confirm pickup or arrival.</p>
        </div>
        <button onClick={refresh} className="px-3 py-2 rounded-lg border border-theme text-sm text-primary">Refresh</button>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">Available jobs</h2>
        {available.length === 0 ? <EmptyState title="No available deliveries" description="New jobs appear here the moment a pharmacist approves a donation or request." /> :
          available.map((job) => (
            <div key={job.id} className="bg-surface border border-theme rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <p className="font-semibold text-primary font-mono tabular-nums">Delivery #{job.id}</p>
                  <p className="text-xs text-subtle">{job.deliveryType.replaceAll('_', ' ')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {testingModeEnabled && (
                    <button
                      type="button"
                      disabled={accepting === job.id}
                      onClick={() => handleSimulateConcurrentClaim(job.id)}
                      className="px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-semibold disabled:opacity-50"
                    >
                      Simulate Concurrent Claim
                    </button>
                  )}
                  <button
                    disabled={accepting === job.id}
                    onClick={() => handleAccept(job.id)}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50 transition-colors"
                  >
                    {accepting === job.id ? 'Accepting...' : 'Accept'}
                  </button>
                </div>
              </div>

              {job.routeInstruction && (
                <p className="flex items-start gap-2 rounded-lg bg-blue-500/5 border border-blue-500/20 p-3 text-sm text-primary">
                  <MapPin className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                  <span>{job.routeInstruction}</span>
                </p>
              )}

              <div className="grid sm:grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border border-theme/60 bg-surface2/30 p-3 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-400">1 · Pickup first</p>
                  <p className="text-primary">{place(job.pickupAddress, job.pickupCity, job.pickupState, job.pickupPincode)}</p>
                  <p className="text-muted flex flex-wrap items-center gap-x-2">
                    <span>{job.pickupContactName || 'Contact not shared'}</span>
                    {job.pickupContactPhone && (
                      <a href={telHref(job.pickupContactPhone)} className="inline-flex items-center gap-1 text-blue-400 font-medium">
                        <Phone className="h-3.5 w-3.5" /> {job.pickupContactPhone}
                      </a>
                    )}
                  </p>
                </div>

                <div className="rounded-lg border border-theme/60 bg-surface2/30 p-3 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-indigo-400 flex items-center gap-1">
                    <ArrowRight className="h-3.5 w-3.5" /> 2 · Then deliver to
                  </p>
                  <p className="text-primary">{place(job.destinationAddress, job.destinationCity, job.destinationState, job.destinationPincode)}</p>
                  <p className="text-muted flex flex-wrap items-center gap-x-2">
                    <span>{job.destinationContactName || 'Contact not shared'}</span>
                    {job.destinationContactPhone && (
                      <a href={telHref(job.destinationContactPhone)} className="inline-flex items-center gap-1 text-blue-400 font-medium">
                        <Phone className="h-3.5 w-3.5" /> {job.destinationContactPhone}
                      </a>
                    )}
                  </p>
                </div>
              </div>
            </div>
          ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">My active deliveries</h2>
        {assigned.filter((job) => !['DELIVERED', 'CANCELLED'].includes(job.status)).map((job) => (
          <div key={job.id} className="bg-surface border border-theme rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link to={`/delivery/${job.id}`} className="min-w-0">
                <p className="font-semibold text-primary">Delivery #{job.id}</p>
                <p className="text-sm text-muted">{job.medicineName || job.deliveryType.replaceAll('_', ' ')} · {job.status.replaceAll('_', ' ')}</p>
                <p className="text-xs text-subtle mt-1">
                  {job.pickupCity || 'Pickup'} <ArrowRight className="inline h-3 w-3" /> {job.destinationCity || 'Destination'}
                  {job.destinationContactPhone ? ` · ${job.destinationContactPhone}` : ''}
                </p>
              </Link>
              <div className="flex flex-wrap gap-2">
                <a
                  href={directionsUrl(job)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/10"
                >
                  <Navigation className="h-3.5 w-3.5" /> Open directions
                </a>
            {job.status === 'ASSIGNED' && (
              <button
                onClick={() => handleAdvance(job.id, 'IN_TRANSIT')}
                disabled={advancing === job.id}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {advancing === job.id ? 'Updating...' : 'Confirm Pickup'}
              </button>
            )}
            {job.status === 'IN_TRANSIT' && (
              <button
                onClick={() => handleAdvance(job.id, 'DELIVERED')}
                disabled={advancing === job.id}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {advancing === job.id ? 'Updating...' : 'Confirm Arrival'}
              </button>
            )}
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};

export default DeliveryDashboard;
