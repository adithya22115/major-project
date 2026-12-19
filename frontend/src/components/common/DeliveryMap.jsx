import React, { useEffect, useRef, useState } from 'react';
import { calculateRoute, cleanAddressForGeocode, geocodeAddress, loadGoogleMaps } from '../../utils/googleMaps';

const DeliveryMap = ({
  pickupAddress,
  destinationAddress,
  status,
  currentLocation,
  showPartnerLocation = true,
  showFullRoute = false,
  mapHeightClass = 'h-72',
  onRouteInfo,
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const rendererRef = useRef(null);
  const markerRef = useRef(null);
  const endpointMarkersRef = useRef([]);
  const fallbackLineRef = useRef(null);
  const lastRouteKeyRef = useRef(null);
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
        rendererRef.current = new maps.DirectionsRenderer({ map: mapRef.current, suppressMarkers: false });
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
    if (!mapReady || !mapRef.current || !window.google?.maps) return undefined;

    const cleanPickup = cleanAddressForGeocode(pickupAddress);
    const cleanDest = cleanAddressForGeocode(destinationAddress);
    const targetAddress = showFullRoute
      ? cleanDest
      : (status === 'IN_TRANSIT' || status === 'DELIVERED' || !cleanPickup)
      ? cleanDest
      : cleanPickup;
    if (!targetAddress) return undefined;

    const originInput = currentLocation
      ? { lat: currentLocation.latitude, lng: currentLocation.longitude }
      : (cleanPickup && (showFullRoute || cleanPickup !== targetAddress) ? cleanPickup : null);

    const routeKey = `${status}|${originInput ? (typeof originInput === 'string' ? originInput : `${originInput.lat.toFixed(3)},${originInput.lng.toFixed(3)}`) : 'none'}|${targetAddress}`;
    if (lastRouteKeyRef.current === routeKey) return undefined;

    setError('');
    const maps = window.google.maps;
    const clearEndpointMarkers = () => {
      endpointMarkersRef.current.forEach((m) => m.setMap(null));
      endpointMarkersRef.current = [];
      if (fallbackLineRef.current) {
        fallbackLineRef.current.setMap(null);
        fallbackLineRef.current = null;
      }
    };

    const resolveEndpoint = (input) => (
      typeof input === 'string' ? geocodeAddress(input) : Promise.resolve(input)
    );

    if (originInput) {
      Promise.all([resolveEndpoint(originInput), geocodeAddress(targetAddress)])
        .then(async ([origin, destination]) => {
          try {
            const routeResult = await calculateRoute(origin, destination);
            if (cancelled) return;
            clearEndpointMarkers();
            rendererRef.current?.setDirections(routeResult.result);
            lastRouteKeyRef.current = routeKey;
            onRouteInfo?.({
              distance: routeResult.distance,
              duration: routeResult.duration,
              durationSeconds: routeResult.durationSeconds,
            });
          } catch (routeErr) {
            if (cancelled) return;
            // Fallback: draw Origin -> Destination pins + dashed line when Google Directions Billing is not enabled
            clearEndpointMarkers();
            const originPos = { lat: origin.lat, lng: origin.lng };
            const destPos = { lat: destination.lat, lng: destination.lng };
            endpointMarkersRef.current.push(
              new maps.Marker({ map: mapRef.current, position: originPos, label: 'A', title: cleanPickup || 'Origin' }),
              new maps.Marker({ map: mapRef.current, position: destPos, label: 'B', title: targetAddress })
            );
            fallbackLineRef.current = new maps.Polyline({
              map: mapRef.current,
              path: [originPos, destPos],
              geodesic: true,
              strokeColor: '#059669',
              strokeOpacity: 0.85,
              strokeWeight: 4,
            });
            const bounds = new maps.LatLngBounds();
            bounds.extend(originPos);
            bounds.extend(destPos);
            mapRef.current.fitBounds(bounds, 48);
            lastRouteKeyRef.current = routeKey;
            setError(`Showing map pins & straight-line path (Google Directions requires Billing enabled: ${routeErr.message}).`);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err.message);
        });
    } else {
      geocodeAddress(targetAddress)
        .then((point) => {
          if (cancelled) return;
          clearEndpointMarkers();
          const marker = new maps.Marker({
            map: mapRef.current,
            position: { lat: point.lat, lng: point.lng },
            title: targetAddress,
          });
          endpointMarkersRef.current.push(marker);
          mapRef.current.setCenter({ lat: point.lat, lng: point.lng });
          mapRef.current.setZoom(14);
          lastRouteKeyRef.current = routeKey;
        })
        .catch((err) => {
          if (!cancelled) setError(err.message);
        });
    }

    return () => { cancelled = true; };
  }, [currentLocation, destinationAddress, mapReady, onRouteInfo, pickupAddress, showFullRoute, status]);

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
      <div ref={containerRef} className={`${mapHeightClass} w-full rounded-xl overflow-hidden border border-theme bg-surface2`} />
      {loading && <p className="text-sm text-muted">Loading map...</p>}
      {error && <p className="text-sm text-amber-400">{error}</p>}
    </div>
  );
};

export default DeliveryMap;
