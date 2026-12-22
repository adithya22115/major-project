import { createWorker, OEM } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import english from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';

// All model assets are served by this app. Only the selected file goes into the worker.
export async function readPrintedText(file) {
  const langPath = new URL('.', new URL(english, window.location.href)).href;
  // Tesseract reports some worker failures through errorHandler instead of rejecting initialization.
  let timer;
  const startup = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('OCR startup timed out')), 45000);
    createWorker('eng', OEM.LSTM_ONLY, {
      workerPath, corePath, langPath, workerBlobURL: false, errorHandler: reject,
    }).then(resolve, reject);
  });
  const worker = await startup.finally(() => clearTimeout(timer));
  try {
    const { data: result } = await worker.recognize(file);
    return result.text.trim();
  } finally {
    await worker.terminate();
  }
}

const month = value => {
  const parts = value?.match(/\b(20\d\d)[./-](0?[1-9]|1[0-2])\b/);
  const reversed = value?.match(/\b(0?[1-9]|1[0-2])[./-](20\d\d)\b/);
  if (parts) return parts[1] + '-' + parts[2].padStart(2, '0');
  if (reversed) return reversed[2] + '-' + reversed[1].padStart(2, '0');
  return '';
};

// Suggest explicitly printed values. Never infer a prescription requirement or a dose.
export function readLabel(text) {
  const line = pattern => text.match(pattern)?.[1]?.trim() || '';
  return {
    medicineName: line(/^(?:medicine(?: name)?|product|brand)[ \t]*[:=-][ \t]*([^\n]+)/im),
    manufacturer: line(/^(?:manufacturer|manufactured by)[ \t]*[:=-][ \t]*([^\n]+)/im),
    dosage: line(/\b(\d+(?:\.\d+)?[ \t]*(?:mg|mcg|ml|g))\b/i),
    batchNumber: line(/\b(?:batch|lot)(?:[ \t]+(?:no\.?|number))?[ \t]*[:#=-]?[ \t]*([a-z0-9][a-z0-9/-]*)\b/i),
    quantity: line(/\b(?:quantity|qty|pack of)[ \t]*[:=-]?[ \t]*([1-9]\d{0,4})\b(?![.,/]\d)/i),
    expiryDate: month(line(/\bexp(?:iry|iration)?(?: date)?\.?[ \t]*[:=-]?[ \t]*([\d./-]+)/i)),
    manufactureDate: month(line(/\b(?:mfg|manufacture)(?: date)?\.?[ \t]*[:=-]?[ \t]*([\d./-]+)/i)),
  };
}
