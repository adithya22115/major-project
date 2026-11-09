import React, { useEffect, useRef, useState } from 'react';
import { calculateRoute, geocodeAddress, loadGoogleMaps } from '../../utils/googleMaps';

const DeliveryMap = ({
  pickupAddress,
  destinationAddress,
  status,
  currentLocation,
  showPartnerLocation = true,
  onRouteInfo,
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const rendererRef = useRef(null);
  const markerRef = useRef(null);
  const lastRouteLocationRef = useRef(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadGoogleMaps()
      .then((maps) => {
        if (cancelled || !containerRef.current || mapRef.current) return;
        mapRef.current = new maps.Map(containerRef.current, {
          center: { lat: 20.5937, lng: 78.9629 },
          zoom: 5,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        rendererRef.current = new maps.DirectionsRenderer({ map: mapRef.current, suppressMarkers: true });
        setMapReady(true);
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!mapRef.current || !pickupAddress || !destinationAddress) return undefined;

    const routeFrom = currentLocation
      ? { lat: currentLocation.latitude, lng: currentLocation.longitude }
      : null;
    const routeTo = status === 'IN_TRANSIT' || status === 'DELIVERED' || !pickupAddress
      ? destinationAddress
      : pickupAddress;
    if (!routeFrom || !routeTo) return undefined;
    const previous = lastRouteLocationRef.current;
    if (previous && previous.status === status && currentLocation) {
      const latMeters = (currentLocation.latitude - previous.latitude) * 111000;
      const lngMeters = (currentLocation.longitude - previous.longitude)
        * 111000 * Math.cos((currentLocation.latitude * Math.PI) / 180);
      if (Math.hypot(latMeters, lngMeters) < 100) return undefined;
    }

    setError('');
    const originPromise = Promise.resolve(routeFrom);
    Promise.all([originPromise, geocodeAddress(routeTo)])
      .then(([origin, destination]) => calculateRoute(origin, destination))
      .then(({ result, distance, duration, durationSeconds }) => {
        if (cancelled) return;
        rendererRef.current?.setDirections(result);
        if (currentLocation) {
          lastRouteLocationRef.current = { ...currentLocation, status };
        }
        onRouteInfo?.({ distance, duration, durationSeconds });
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => { cancelled = true; };
  }, [currentLocation, destinationAddress, mapReady, onRouteInfo, pickupAddress, status]);

  useEffect(() => {
    if (!mapRef.current || !showPartnerLocation || !currentLocation || !window.google?.maps) return;
    const maps = window.google.maps;
    const position = { lat: currentLocation.latitude, lng: currentLocation.longitude };
    if (!markerRef.current) {
      markerRef.current = new maps.Marker({ map: mapRef.current, position, title: 'Delivery partner location' });
    } else {
      markerRef.current.setPosition(position);
    }
    mapRef.current.panTo(position);
  }, [currentLocation, mapReady, showPartnerLocation]);

  return (
    <div className="space-y-2">
      <div ref={containerRef} className="h-72 w-full rounded-xl overflow-hidden border border-theme bg-surface2" />
      {loading && <p className="text-sm text-muted">Loading map...</p>}
      {error && <p className="text-sm text-amber-400">{error}</p>}
    </div>
  );
};

export default DeliveryMap;
