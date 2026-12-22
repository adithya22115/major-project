import { useEffect, useState } from 'react';
import api from '../../services/api';

// File elements cannot send the app's Authorization header. Resolve stored
// paths through the API client, and release the preview when it leaves the UI.
export default function UploadPreview({ as: Element = 'img', src, href, ...props }) {
  const source = src ?? href;
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    const load = async () => {
      try {
        let blob;
        if (source instanceof File) {
          blob = source;
        } else {
          if (!/^\/uploads\/[\w-]+\/[\w-]+\.(jpg|jpeg|png|gif|webp|pdf)$/i.test(source)) {
            throw new Error('Unsupported preview path');
          }
          const response = await api.get(source, {
            baseURL: import.meta.env.VITE_API_BASE_URL || '',
            responseType: 'blob',
            signal: controller.signal,
          });
          blob = response.data;
        }
        if (controller.signal.aborted) return;
        if (!/^(image\/(png|jpeg|jpg|webp|gif)|application\/pdf)$/i.test(blob.type)) {
          throw new Error('Unsupported preview type');
        }
        objectUrl = URL.createObjectURL(blob);
        setPreview({ source, url: objectUrl });
      } catch {
        if (!controller.signal.aborted) setPreview({ source, url: null });
      }
    };
    load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source]);

  if (preview?.source !== source || !preview) return <span className="text-xs text-muted">Loading…</span>;
  if (!preview.url) return <span className="text-xs text-muted">File unavailable</span>;
  if (Element === 'a') return <a {...props} href={preview.url} />;
  return <Element {...props} src={preview.url} />;
}
