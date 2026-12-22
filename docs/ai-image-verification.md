# Medicine image verification pipeline

MediCycle treats image analysis as an assistive pre-fill step, never as approval of a medicine.

## On-device text recognition

**Scan Medicine** reads printed English from the donor’s first package photo and suggests values for empty fields. The recipient can scan a photo in **Medicine Pool** and confirm a medicine name to search. For a request that requires a prescription, the recipient can also check the text on a photo before submitting the original file. PDFs remain available for manual review. Scanning runs in a browser worker and does not approve a donation or prescription.

## Optional online package scan

1. **Input:** an authenticated donor selects a JPG, PNG, or other image under the configured upload limit and may provide typed medicine name and dosage.
2. When the donor selects **Scan with Gemini**, the backend sends the image to the configured OpenAI-compatible vision chat-completions endpoint. The API key, model, endpoint, timeout, and byte limit are environment-configurable.
3. **Structured output:** the service requests JSON containing field-level `{value, confidence}` objects for medicine name, generic/brand name, dosage, form, quantity, expiry/manufacture dates, batch, manufacturer, and prescription hints. The response is parsed and validated; invalid dates, quantities, unsupported structures, and out-of-range confidence values are discarded.
4. **Validation:** typed name and dosage are compared case-insensitively after whitespace normalization. Mismatches are returned as warning flags. Values below the configurable low-confidence threshold are not auto-filled; medium/high confidence values remain visible with field confidence metadata.
5. **User control:** the UI shows `Analyzing Medicine Image...`, supports file selection and mobile camera capture, previews the selected image, fills only safe extracted fields, displays warnings, and keeps every field editable. Network errors, blurry images, missing labels, expired-looking labels, and missing API credentials fall back to manual entry.
6. **Submission:** the existing donation workflow remains the source of truth. Pharmacy verification is still required before a donation enters the medicine pool.

This design limits the blast radius of an unreliable provider: the image endpoint has explicit timeouts and graceful failure, and a donor can always continue without AI. AI never approves, rejects, or submits a donation; pharmacy verification remains the source of truth even when an extracted expiry appears expired.

Configuration:

- `MEDICINE_OCR_ENABLED` enables/disables provider calls.
- `MEDICINE_OCR_LOW_CONFIDENCE_THRESHOLD` controls the minimum confidence for automatic pre-fill (default `0.60`).
- `MEDICINE_OCR_CONFIDENCE_THRESHOLD` controls the high-confidence band (default `0.85`).
- Existing `MEDICINE_ANALYSIS_API_KEY`, `MEDICINE_ANALYSIS_API_URL`, `MEDICINE_ANALYSIS_MODEL`, `MEDICINE_ANALYSIS_TIMEOUT_SECONDS`, and `MEDICINE_IMAGE_MAX_BYTES` settings remain supported through the existing `medicine.analysis.*` properties.

## Additional smart features

- The admin query assistant accepts controlled natural-language phrases and safely filters the existing overview data without executing arbitrary SQL.
- Demand forecasting aggregates medicine-request quantities over a bounded historical window and projects next-month demand using a transparent moving-average baseline.
