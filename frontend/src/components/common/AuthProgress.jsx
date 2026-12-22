import { useEffect, useState } from 'react';

export default function AuthProgress() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);

  return slow ? (
    <p role="status" className="mt-3 text-center text-sm text-muted">
      Still waiting for MediCycle. The first request after a break can take longer. Please keep this page open.
    </p>
  ) : null;
}
