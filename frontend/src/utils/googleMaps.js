let mapsPromise;

export const loadGoogleMaps = () => {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (mapsPromise) return mapsPromise;

  const rawKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!key) {
    return Promise.reject(new Error('Google Maps is not configured. Set VITE_GOOGLE_MAPS_API_KEY.'));
  }

  mapsPromise = new Promise((resolve, reject) => {
    const previousAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      if (typeof previousAuthFailure === 'function') previousAuthFailure();
      mapsPromise = null;
      reject(new Error('Google Maps authentication failed. Check VITE_GOOGLE_MAPS_API_KEY, billing, and allowed HTTP referrers.'));
    };

    const existing = document.querySelector('script[data-medicycle-google-maps]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google.maps), { once: true });
      existing.addEventListener('error', () => {
        mapsPromise = null;
        reject(new Error('Google Maps failed to load'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=geometry`;
    script.async = true;
    script.defer = true;
    script.dataset.medicycleGoogleMaps = 'true';
    script.onload = () => {
      if (window.google?.maps) {
        resolve(window.google.maps);
      } else {
        mapsPromise = null;
        reject(new Error('Google Maps loaded without window.google.maps'));
      }
    };
    script.onerror = () => {
      mapsPromise = null;
      reject(new Error('Google Maps failed to load'));
    };
    document.head.appendChild(script);
  });

  return mapsPromise;
};

export const cleanAddressForGeocode = (address) => {
  if (!address) return '';
  return address
    .replace(/street address not shared,?/gi, '')
    .replace(/\s+,/g, ',')
    .replace(/^,\s*|,\s*$/g, '')
    .trim();
};

const geocodeViaNominatim = async (address) => {
  const cleaned = cleanAddressForGeocode(address);
  if (!cleaned) throw new Error('Address is empty.');
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(cleaned)}`
  );
  if (!res.ok) throw new Error(`Fallback geocoder failed (${res.status}).`);
  const items = await res.json();
  if (!Array.isArray(items) || !items[0]) {
    throw new Error(`Address could not be located (${cleaned}).`);
  }
  return {
    lat: parseFloat(items[0].lat),
    lng: parseFloat(items[0].lon),
    label: items[0].display_name || cleaned,
    fallback: true,
  };
};

export const geocodeAddress = async (address) => {
  const cleaned = cleanAddressForGeocode(address);
  if (!cleaned) throw new Error('Address is empty.');
  const maps = await loadGoogleMaps();
  return new Promise((resolve, reject) => {
    new maps.Geocoder().geocode({ address: cleaned }, async (results, status) => {
      if (status === 'OK' && results?.[0]) {
        const location = results[0].geometry.location;
        resolve({ lat: location.lat(), lng: location.lng(), label: results[0].formatted_address });
        return;
      }
      if (status === 'REQUEST_DENIED' || status === 'OVER_QUERY_LIMIT') {
        try {
          resolve(await geocodeViaNominatim(cleaned));
          return;
        } catch (fallbackErr) {
          reject(fallbackErr);
          return;
        }
      }
      reject(new Error(`Address could not be located (${status}).`));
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
