import { useState } from 'react';
import { ScanText } from 'lucide-react';

function ReadImage({ file, onSearch }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  if (!file) return null;
  if (!file.type.startsWith('image/')) {
    return <p className="mt-2 text-sm text-muted">Text scanning supports photos. PDFs can be submitted for manual review.</p>;
  }
  if (file.size > 5 * 1024 * 1024) {
    return <p className="mt-2 text-sm text-muted">Choose a photo smaller than 5 MB to scan.</p>;
  }

  const scan = async () => {
    setBusy(true);
    setResult(null);
    try {
      const { readPrintedText, readLabel } = await import('../../services/labelOcr');
      const text = await readPrintedText(file);
      setResult(text
        ? { text, name: readLabel(text).medicineName }
        : { error: 'No printed text found. Try a clearer photo.' });
    } catch {
      setResult({ error: 'Scan unavailable. Try a different image or continue without scanning.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-2 text-sm" aria-live="polite">
      <button type="button" disabled={busy} onClick={scan}
        className="inline-flex items-center gap-2 rounded-lg border border-theme bg-surface2 px-3 py-2 font-medium text-primary disabled:opacity-60">
        <ScanText size={16} />{busy ? 'Reading image…' : 'Scan image'}
      </button>
      <p className="text-muted">Scans printed English on this device. Check the text against the original.</p>
      {result?.error && <p className="text-primary">{result.error}</p>}
      {result?.text && <>
        <p className="max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface2 p-3 text-primary">{result.text}</p>
        {onSearch && result.name && (
          <button type="button" onClick={() => onSearch(result.name)}
            className="break-words rounded-lg bg-blue-600 px-3 py-2 font-medium text-white">
            Search for {result.name}
          </button>
        )}
      </>}
    </div>
  );
}

export default function PrescriptionScan({ file, onSearch }) {
  const [selected, setSelected] = useState(null);
  if (!onSearch) {
    return <ReadImage key={file?.name + ':' + file?.lastModified + ':' + file?.size} file={file} />;
  }
  return (
    <details className="mt-3 text-sm text-primary">
      <summary className="cursor-pointer font-medium">Read a label or prescription</summary>
      <p className="my-2 text-muted">Select a photo to find the medicine name. The photo stays on this device. Confirm the detected name to search.</p>
      <input type="file" aria-label="Label or prescription photo" accept="image/*"
        className="max-w-full" onChange={event => setSelected(event.target.files?.[0])} />
      <ReadImage key={selected?.name + ':' + selected?.lastModified + ':' + selected?.size} file={selected} onSearch={onSearch} />
    </details>
  );
}
