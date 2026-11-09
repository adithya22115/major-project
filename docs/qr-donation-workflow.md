# Verified donation QR workflow

1. A donor submits the medicine and packaging photos.
2. The image analysis model follows a safety-first decision tree:
   - no visible packaging: manual pharmacist verification;
   - unreadable or missing expiry: manual pharmacist verification;
   - expired medicine: reject;
   - valid expiry: continue to pharmacist verification.
3. A pharmacist verifies the donation. Only an approved donation can receive a QR code.
4. The pharmacist presses **Create QR Code**. The QR is filled automatically from the donation submitted by the donor (donor, medicine, batch, expiry, quantity) — no extra photo or manual entry is required. The donor's packaging photo is attached when one was submitted, and the QR is available to download and print.
5. A recipient submits a medicine request. The pharmacist can approve the request for QR pickup, or go straight to the scan step.
6. At handoff, the pharmacist scans the donation QR from the **Medicine Requests** page. Scanning also approves a still-pending request. The server verifies:
   - the token belongs to an approved donation;
   - the donation medicine exactly matches the request medicine;
   - the expiry date has not passed;
   - the donation has enough remaining quantity;
   - the request is approved and has not already been dispensed.
7. Only after all checks pass is the request completed, inventory moved from reserved to distributed, and the donation quantity reduced. A failed check never dispenses medicine.

## Delivery and pharmacy receipt (Priority 5)

- Donation **acceptance** only records agreement to receive the medicine. It creates exactly one donor → pharmacy delivery job and does **not** touch inventory or the inventory QR code.
- The delivery agent explicitly claims the job (atomic first-accept-wins), confirms pickup (`IN_TRANSIT`), then confirms arrival / hand-over (`DELIVERED`). None of these steps change inventory.
- The pharmacist sees the delivery under **Incoming Deliveries**, inspects the medicine, and presses **Confirm Medicine Received**. Only this action adds the medicine to inventory, once, inside a transaction. A repeated confirmation returns the existing receipt and credits nothing.
- The **inventory QR code** is created during that receipt confirmation (token, medicine, batch, expiry, quantity — no donor contact details). The pharmacist can preview it and download it as a PNG (`MediCycle_QR_<medicine>_<batch>.png`) from the receipt result or the Received tab.
- If the medicine is damaged, expired or does not match, the pharmacist rejects the receipt with a reason; the donation is marked rejected and no inventory or QR is created.

## Delivery handoff

- Approving a donation (donor → pharmacy pickup) or a request on the pharmacy dashboard creates a delivery job automatically. The job carries the pickup and drop addresses, the contact name and phone number for the donor/recipient and the pharmacy, and a route instruction telling the partner which address to reach first.
- Verified delivery partners are notified immediately and the job appears on the delivery dashboard at the next refresh (every 10 seconds); the dashboard also raises an alert the moment a new job arrives.
- A QR handoff at the pharmacy counter is a direct pickup, so no delivery job is created for that request.
- Donors maintain their pickup address on the donor dashboard. That address is written into the donation QR payload and is used for the pickup job, so approval is blocked until the street address, city and pincode are present.
