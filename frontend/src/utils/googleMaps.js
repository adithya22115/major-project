let mapsPromise;

export const loadGoogleMaps = () => {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (mapsPromise) return mapsPromise;

  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!key) {
    return Promise.reject(new Error('Google Maps is not configured. Set VITE_GOOGLE_MAPS_API_KEY.'));
  }

  mapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-medicycle-google-maps]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google.maps), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google Maps failed to load')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=geometry`;
    script.async = true;
    script.defer = true;
    script.dataset.medicycleGoogleMaps = 'true';
    script.onload = () => resolve(window.google.maps);
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.appendChild(script);
  });

  return mapsPromise;
};

export const geocodeAddress = async (address) => {
  const maps = await loadGoogleMaps();
  return new Promise((resolve, reject) => {
    new maps.Geocoder().geocode({ address }, (results, status) => {
      if (status !== 'OK' || !results?.[0]) {
        reject(new Error(`Address could not be located (${status}).`));
        return;
      }
      const location = results[0].geometry.location;
      resolve({ lat: location.lat(), lng: location.lng(), label: results[0].formatted_address });
    });
  });
};

export const calculateRoute = async (origin, destination) => {
  const maps = await loadGoogleMaps();
  return new Promise((resolve, reject) => {
    new maps.DirectionsService().route(
      {
        origin,
        destination,
        travelMode: maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status !== 'OK' || !result?.routes?.[0]) {
          reject(new Error(`Route could not be calculated (${status}).`));
          return;
        }
        const leg = result.routes[0].legs?.[0];
        resolve({
          result,
          distance: leg?.distance?.text,
          duration: leg?.duration?.text,
          durationSeconds: leg?.duration?.value,
        });
      }
    );
  });
};
