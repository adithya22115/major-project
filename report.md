# MediCycle Project Report

## 1. Project overview

MediCycle is a full-stack medicine donation and redistribution platform. It connects medicine donors, recipients, pharmacies, doctors, administrators, and delivery partners through controlled workflows.

The platform supports:

- Medicine donation submission and verification.
- Pharmacy and doctor verification.
- Recipient medicine requests and prescription handling.
- Inventory reservation and distribution tracking.
- Delivery-partner registration and administrative approval.
- First-come-first-served delivery assignment.
- Automatic delivery-job creation after approved pharmacy workflows.
- JWT authentication, role-based access control, notifications, reporting, and audit logging.

The project is an educational prototype. Production use requires appropriate healthcare, pharmaceutical, privacy, security, and regulatory review.

## 2. Technology stack

### Frontend

- React 19
- React DOM
- React Router
- Vite
- Tailwind CSS
- Axios
- Lucide React icons
- React Hot Toast notifications
- `qrcode.react` for QR-code rendering
- `html5-qrcode` for QR scanning
- Oxlint for linting

### Backend

- Java 21 target runtime
- Spring Boot 3.5
- Spring MVC REST APIs
- Spring Data JPA
- Hibernate ORM
- Spring Security
- JWT using JJWT
- Jakarta Bean Validation
- Spring Mail
- SpringDoc OpenAPI
- WebFlux for HTTP client integrations
- Bucket4j for rate limiting
- Lombok
- Passay for password validation
- TOTP support for two-factor authentication

### Database and persistence

- PostgreSQL for production deployment
- H2 for the current automated test profile and local fallback testing
- Hibernate entity mappings
- Existing schema strategy: `spring.jpa.hibernate.ddl-auto=update`
- No Flyway or Liquibase migration framework is currently configured
- Docker volume persistence for PostgreSQL and uploaded files

### Testing and operations

- JUnit 5
- Mockito
- Spring Boot Test
- Spring Security Test
- Maven Wrapper
- Docker Compose
- Nginx frontend container
- PostgreSQL Docker image

## 3. High-level architecture

```text
Browser
  |
  | React + Vite frontend
  | Axios requests through /api
  v
Nginx / Vite development server
  |
  v
Spring Boot REST API
  |
  +-- Spring Security + JWT
  +-- Controllers
  +-- Services
  +-- Repositories
  +-- Notifications
  +-- Audit logging
  |
  v
PostgreSQL

Uploaded documents and medicine images
  |
  v
Configured upload directory / Docker volume
```

The shared `User` entity represents the platform's people and accounts. Roles are stored through the `Role` entity and `RoleType` enum.

Current roles:

- `DONOR`
- `RECIPIENT`
- `PHARMACY`
- `ADMIN`
- `DOCTOR`
- `DELIVERY_PARTNER`

## 4. Account and authentication workflow

### 4.1 Registration

1. A user opens the appropriate registration page.
2. The frontend validates required fields and password confirmation.
3. The backend validates the request using Jakarta validation and the existing password policy.
4. The email is checked against the database unique constraint.
5. The password is hashed with the configured Spring Security password encoder.
6. The account is assigned its server-controlled role.
7. A verification token is created for email verification.
8. Access and refresh JWTs are generated.
9. The account and token records are persisted.
10. The frontend stores the authenticated session according to the existing application strategy and redirects based on role and approval state.

The client cannot register as `ADMIN`. Delivery partners use the dedicated endpoint:

```text
POST /api/auth/register/delivery-partner
```

Delivery partners are created with `DELIVERY_PARTNER` and `verified=false`. They can log in, but they cannot access delivery operations until an administrator approves them.

### 4.2 Login

The main login endpoint is:

```text
POST /api/auth/login
```

The backend:

1. Normalizes the email.
2. Applies login rate limiting.
3. Checks account lock status.
4. Authenticates the password.
5. Applies two-factor authentication when enabled.
6. Creates access and refresh tokens.
7. Returns role and verification information.

The frontend redirects accounts as follows:

| Account state | Destination |
|---|---|
| Admin | `/admin/dashboard` |
| Verified pharmacy | `/pharmacy/dashboard` |
| Pending pharmacy | `/pharmacy/verification` |
| Verified doctor | `/doctor/dashboard` |
| Pending doctor | `/doctor/verification` |
| Approved delivery partner | `/delivery/dashboard` |
| Pending delivery partner | `/delivery/pending` |
| Donor | `/donor/dashboard` |
| Recipient | `/recipient/dashboard` |

### 4.3 Logout and session expiry

Logout revokes the current session through the backend where possible, removes the client session state, and returns the user to the landing page. Expired access tokens use the refresh-token flow; failed refresh attempts clear authentication and redirect to login.

## 5. Administrative approval workflows

Only authenticated administrators can approve or reject operational accounts.

### Pharmacy approval

1. A pharmacy submits its registration and verification information.
2. License and supporting documents are stored through the existing upload workflow.
3. An administrator reviews the verification request.
4. Approval changes the pharmacy verification record to `APPROVED`.
5. The linked pharmacy user is marked verified.
6. Pharmacy-only backend operations become available.

### Doctor approval

The doctor workflow follows the same general pattern using doctor verification records and administrator review.

### Delivery-partner approval

1. A delivery partner registers with basic account information.
2. The account is created with `verified=false`.
3. The partner may log in and sees the pending-approval page.
4. An administrator reviews the account through the existing user-verification workflow.
5. Approval changes the account's verified state to `true`.
6. The partner can list and accept delivery jobs.
7. Rejected or suspended partners receive backend authorization failures and cannot operate delivery endpoints.

Frontend guards are only for user experience. Backend authorization remains the security boundary.

## 6. Donor medicine workflow

### 6.1 Donation submission

1. A donor logs in.
2. The donor selects an existing medicine or provides medicine details.
3. The donor enters quantity, expiry, batch, condition, location, and remarks.
4. Supporting medicine images may be uploaded.
5. The backend creates a `MedicineDonation` with status `PENDING`.
6. The donor receives a submission notification.
7. Pharmacies and administrators receive a review notification.

Important donation data includes:

- Donor
- Medicine
- Quantity
- Expiry date
- Batch and manufacture information
- City, state, pincode, and coordinates
- Current donation status
- Distributed quantity

### 6.2 Pharmacy verification

1. A verified pharmacy reviews a pending donation.
2. The pharmacy submits an approval or rejection decision.
3. The backend creates a verification record.
4. On approval:
   - The donation becomes `APPROVED`.
   - Inventory available quantity increases.
   - The donor is notified.
   - A donor-to-pharmacy delivery job is created automatically.
5. On rejection:
   - The donation becomes `REJECTED`.
   - No delivery job is created.
   - The donor receives the rejection reason.

Donation approval endpoint:

```text
PUT /api/verification/{id}
```

The approval and automatic delivery creation occur in the same transaction.

## 7. Recipient medicine-request workflow

### 7.1 Request submission

1. A recipient selects an available medicine.
2. The recipient enters the requested quantity.
3. If the medicine requires a prescription, the recipient uploads prescription information.
4. The backend reserves the requested quantity from inventory.
5. A `MedicineRequest` is created with status `PENDING`.
6. The recipient receives a request-submitted notification.
7. Pharmacies and administrators receive a review notification.

### 7.2 Request approval

The pharmacy approval endpoint is:

```text
PUT /api/medicine-requests/{id}/approve-for-qr
```

The approval workflow:

1. Confirms the request is still `PENDING`.
2. Uses the authenticated pharmacy as the approver.
3. Changes the request to `APPROVED`.
4. Stores the approving pharmacy in `approvedBy`.
5. Notifies the recipient.
6. Creates exactly one `PHARMACY_TO_RECIPIENT` delivery job.

The request approval and delivery creation occur in the same transaction.

### 7.3 Fulfillment and dispensing

The existing QR workflow verifies the approved request and medicine information. Once dispensing succeeds:

- The request becomes `COMPLETED`.
- Reserved inventory becomes distributed inventory.
- The recipient receives a completion notification.
- The donation quantity is updated where applicable.

Rejected requests release their reserved quantity and do not create delivery jobs.

## 8. Automatic delivery-job creation

The shared `DeliveryCreationService` creates jobs after the correct approval stage.

### 8.1 Donor to pharmacy

Created after:

```text
MedicineDonation.status = APPROVED
```

The job contains:

- `deliveryType = DONOR_TO_PHARMACY`
- Source donation reference
- Donor pickup address snapshot
- Approved pharmacy destination address snapshot
- Pickup and destination city/state/pincode
- Delivery notes
- Initial status `AVAILABLE`

### 8.2 Pharmacy to recipient

Created after:

```text
MedicineRequest.status = APPROVED
```

The job contains:

- `deliveryType = PHARMACY_TO_RECIPIENT`
- Source medicine-request reference
- Approved pharmacy pickup address snapshot
- Recipient destination address snapshot
- Pickup and destination city/state/pincode
- Delivery notes
- Initial status `AVAILABLE`

### 8.3 Duplicate prevention

The creation service first checks whether a delivery already exists for the source donation or request. The database also enforces the active-source uniqueness key:

```text
D:<donation-id>
R:<medicine-request-id>
```

The key is present for active delivery statuses and cleared for historical terminal statuses. This prevents duplicate active jobs while allowing historical records.

## 9. Delivery-partner workflow

### 9.1 Available jobs

Verified delivery partners use:

```text
GET /api/deliveries/available?page=0&size=20
```

The endpoint:

- Requires authentication.
- Requires an approved `DELIVERY_PARTNER` or verified pharmacy account.
- Returns only `AVAILABLE` and unassigned jobs.
- Uses deterministic ordering by creation time and ID.
- Limits page size to 50.
- Returns coarse pickup/destination location information before acceptance.
- Does not expose full private addresses to every available partner.

### 9.2 Accepting a job

A partner explicitly accepts a job with:

```text
POST /api/deliveries/{id}/accept
```

The backend performs a conditional atomic update:

- Current status must be `AVAILABLE`.
- Assigned partner must be null.
- The authenticated principal determines the winner.

Exactly one concurrent request can update the row successfully. Other requests receive a conflict response. Retrying the same request by the winning partner is idempotent.

### 9.3 Assigned delivery details

Assigned deliveries are retrieved with:

```text
GET /api/deliveries/assigned?page=0&size=20
```

Only the authenticated partner's assigned jobs are returned. Full addresses are included only in this authorized response.

### 9.4 Delivery status progression

The valid status progression is:

```text
AVAILABLE -> ASSIGNED -> IN_TRANSIT -> DELIVERED
```

The assigned partner updates status through:

```text
PUT /api/deliveries/{id}/status
```

Example request:

```json
{
  "status": "IN_TRANSIT"
}
```

Only the assigned partner may update normal progress. The backend sets pickup and delivery timestamps and rejects invalid transitions, ownership changes, skipped stages, and updates to another partner's job.

### 9.5 Delivery history

The partner history page uses the server-scoped assigned-delivery endpoint and displays completed or cancelled deliveries. The browser does not supply a partner ID to select another user's history.

## 10. Notifications

The project uses durable database notifications through the existing `Notification` entity and `NotificationService`.

Notifications are used for:

- Donation submission and approval.
- Request submission, approval, rejection, and completion.
- Pharmacy and doctor verification.
- New delivery availability.

Delivery-availability notifications are sent to verified pharmacy and delivery-partner accounts. Duplicate identical delivery notifications are suppressed within a short time window.

The frontend delivery dashboard also refreshes availability periodically. Notifications are signals only; the backend revalidates availability during acceptance.

## 11. Security and privacy

The application enforces:

- JWT authentication.
- Role-based backend authorization.
- Verified-account checks for operational delivery access.
- Authenticated-principal identity for acceptance and status changes.
- Server-scoped assigned-delivery queries.
- No client-controlled partner ID for ownership.
- Password hashing through the existing encoder.
- Validation of registration and status-update requests.
- Rate limiting for login and selected protected operations.
- No secrets or API keys in committed source files.

Available jobs intentionally expose coarse location data before assignment. Exact pickup and destination addresses are returned only after the partner is authorized to view the assigned delivery.

## 12. Local development commands

### Frontend

From PowerShell:

```powershell
Set-Location frontend
npm ci
npm run lint
npm run build
npm run dev -- --host=127.0.0.1
```

Frontend URL:

```text
http://localhost:5173
```

### Backend tests

From PowerShell:

```powershell
Set-Location backend
.\mvnw.cmd test
```

The current tests require the usual non-secret test properties such as a test JWT secret, password-policy values, rate-limit values, and an H2 test datasource when they are not supplied by a local configuration file.

### Backend build

```powershell
Set-Location backend
.\mvnw.cmd package -DskipTests
```

### Backend local startup

```powershell
Set-Location backend
.\mvnw.cmd spring-boot:run
```

Backend URL:

```text
http://localhost:8080
```

Do not commit `application.properties`, `.env`, database passwords, JWT secrets, SMTP credentials, or LLM API keys.

## 13. Local manual test checklist

1. Start PostgreSQL and confirm port `5432` is available.
2. Configure the backend with local PostgreSQL properties.
3. Start the backend on port `8080`.
4. Start the frontend on port `5173`.
5. Register a delivery partner at `/delivery/register`.
6. Approve the partner using the administrator verification workflow.
7. Register or log in as a donor and submit a donation with complete address data.
8. Approve the donation as a verified pharmacy.
9. Confirm one donor-to-pharmacy delivery appears for eligible partners.
10. Accept the job from one partner session and confirm another partner receives a conflict.
11. Open the assigned delivery and move it through `IN_TRANSIT` to `DELIVERED`.
12. Register as a recipient and submit a request for an in-stock medicine.
13. Approve the request through the pharmacy's approve-for-QR workflow.
14. Confirm one pharmacy-to-recipient delivery appears.
15. Accept and complete the second delivery.
16. Confirm history and private details are scoped to the assigned partner.
17. Repeat approval requests and verify no duplicate active deliveries are created.
18. Test rejected, expired, missing-address, unauthorized, and invalid-status cases.

## 14. Automated verification status

The current local verification run established:

- Backend regression tests pass: 160 tests, zero failures and zero errors.
- Backend package build passes.
- Frontend lint passes with existing warnings.
- Frontend production build passes with an existing bundle-size warning.
- Frontend root and delivery routes return HTTP 200 locally.
- Anonymous delivery API access returns HTTP 401.
- A newly registered delivery partner receives `verified=false`.
- A pending partner receives HTTP 403 from delivery availability APIs.
- PostgreSQL port `5432` is listening locally.

The following still require a configured PostgreSQL test database or integration-test infrastructure:

- Full donor-to-pharmacy workflow with real PostgreSQL records.
- Full pharmacy-to-recipient workflow with real PostgreSQL records.
- PostgreSQL-specific concurrent acceptance verification.
- PostgreSQL schema inspection against an existing production-like database.

## 15. Known limitations and next steps

- The repository currently uses Hibernate `ddl-auto=update`; a versioned migration system has not been introduced.
- PostgreSQL concurrency should be validated in staging or with Testcontainers before production use.
- The frontend has no dedicated automated component-test script; lint and production build are currently the available checks.
- Delivery cancellation policy for already assigned or in-transit jobs requires a future explicit business decision.
- Live maps, GPS tracking, route optimization, external courier integrations, and payment processing are not implemented.
- Production deployment should use HTTPS, strong externalized secrets, PostgreSQL backups, and a reviewed database migration process.

