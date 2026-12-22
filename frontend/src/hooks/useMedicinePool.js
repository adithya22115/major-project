import { useEffect, useState } from 'react';
import { getMedicines } from '../services/medicineService';
import { getAvailableDonations } from '../services/donationService';

function mergePool(catalog, lots) {
  // Keep each requestable batch for pickup and expiry details. Show one catalog
  // card for other medicines, without treating catalog entries as stock.
  const batches = [...(lots ?? [])].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const stocked = new Set(batches.map(batch => batch.medicineId));
  const other = (catalog ?? [])
    .filter(item => !stocked.has(item.id))
    .sort((a, b) => a.medicineName.localeCompare(b.medicineName))
    .map(item => ({
      medicineId: item.id,
      medicineName: item.medicineName,
      medicineCategory: item.category,
      medicineDosage: item.dosage,
      quantity: lots ? 0 : null,
    }));
  const entries = [...batches, ...other];
  const seen = new Set();
  const medicines = entries.filter(entry => {
    if (seen.has(entry.medicineId)) return false;
    seen.add(entry.medicineId);
    return true;
  });
  return { entries, medicines, inStock: lots ? stocked.size : null };
}

export function useMedicinePool() {
  const [attempt, setAttempt] = useState(0);
  const [pool, setPool] = useState({ loading: true });

  useEffect(() => {
    let active = true;
    setPool({ loading: true });
    Promise.allSettled([getMedicines(), getAvailableDonations()]).then(([catalog, stock]) => {
      if (!active) return;
      const items = Array.isArray(catalog.value) ? catalog.value : null;
      const batches = Array.isArray(stock.value) ? stock.value : null;
      const error = !items && !batches ? 'Could not load medicines.'
        : !items ? 'Could not load the full catalog. Showing available batches only.'
        : !batches ? 'Could not check stock. Open a medicine to check availability.' : '';
      setPool({ ...mergePool(items, batches), loading: false, error });
    });
    return () => { active = false; };
  }, [attempt]);

  return { ...pool, retry: () => setAttempt(value => value + 1) };
}

export function stockLabel(quantity) {
  if (quantity == null) return 'Stock unknown';
  return quantity > 0 ? 'In stock' : 'Out of stock';
}
