# MediCycle VPS deployment

This repository includes a Docker Compose deployment with PostgreSQL, the Spring Boot API, and an Nginx-served React frontend. The frontend container proxies `/api` and `/uploads` to the backend, so the browser uses one origin in production.

## 1. Prepare the VPS

Use a Linux VPS with at least 2 GB RAM, a domain name, and Docker Engine with the Compose plugin. Point the domain's DNS `A` record to the VPS public IP. Allow inbound TCP ports 22, 80, and 443, and keep PostgreSQL port 5432 private.

Install Docker using Docker's official instructions, then verify:

```bash
docker --version
docker compose version
```

## 2. Copy the application

Clone the repository on the VPS:

```bash
git clone <your-repository-url> medicycle
cd medicycle
cp .env.production.example .env
```

Edit `.env` and replace every placeholder. Generate strong secrets instead of inventing them:

```bash
openssl rand -base64 64
```

Set `APP_BASE_URL` and `APP_CORS_ALLOWED_ORIGINS` to the real HTTPS origin. Do not use `*` for CORS in production. Set up [Gmail for password resets](#gmail-for-password-resets) to enable verification, password reset and appointment emails.

Set `VITE_GOOGLE_MAPS_API_KEY` to a browser-restricted Google Maps key. Enable Maps JavaScript API, Directions API, and Geocoding API, and restrict the key to the production HTTPS origin. This key is delivered to the browser by design; do not use a server-side unrestricted Maps credential in frontend configuration.

### Gemini and scanning

Set `GEMINI_API_KEY` in the backend service environment and redeploy. On Render, use **medicycle-api → Environment**. Keep this value out of the frontend and source control. If needed, set `GEMINI_MODEL` to an available model that accepts text and images. It defaults to `gemini-3.1-flash-lite`. A dedicated key selects Google's chat completions endpoint for the work assistant, health assistant and online package scan. Without that key, the existing `LLM_*` and `MEDICINE_ANALYSIS_*` options still apply.

Local scanning uses OCR assets in the frontend build. Keep the `ocr` directory alongside `assets`. Setting `MEDICINE_OCR_ENABLED=false` disables online image requests. Prescription text recognition stays in the browser. Submitting a prescription still uploads the original document.

### Checking Neon accounts

Use [the read-only account summary](neon-account-summary.sql) on the same Neon branch and database as the deployed backend. Donors and recipients share `users` and join to `roles` using `role_id`. The donation and request tables reference these users directly. A registered account may have no activity yet.

### Gmail for password resets

MediCycle sends email through the Gmail API. On Render, set the following variables in the backend service's [Environment settings](https://render.com/docs/configure-environment-variables). For Docker Compose, use the private `.env` file. Keep these values out of browser bundles, source control, chat and logs.

1. [Enable the Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) in the Google Cloud project. [Configure consent](https://developers.google.com/workspace/guides/configure-oauth-consent) for the sender with the single [Gmail send scope](https://developers.google.com/workspace/gmail/api/auth/scopes) `https://www.googleapis.com/auth/gmail.send`. For external testing, add the sending account as a test user.
2. [Create a web OAuth client](https://developers.google.com/workspace/guides/create-credentials). When using [Google OAuth Playground](https://developers.google.com/oauthplayground/), register `https://developers.google.com/oauthplayground` as the redirect URI. Select **Use your own OAuth credentials** and offline access, then authorize the sender and exchange the code. Use the refresh token for backend access.
3. Configure `GMAIL_FROM_EMAIL` with the authorized sender address and set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN` from that same client. Set `APP_BASE_URL` to the public frontend origin so the link opens the reset form.
4. Deploy, request a reset for your own test account and verify that the email arrives. The API returns HTTP 503 when the sender settings are incomplete. HTTP 202 acknowledges a request and does not guarantee delivery. A new request replaces the previous link for the same account. Links expire after one hour.

Google [expires refresh tokens after seven days](https://developers.google.com/identity/protocols/oauth2#expiration) for external apps in Testing using the Gmail send scope. Complete publication and applicable verification, then reauthorize the sender before relying on delivery in production.

## 3. Start the stack

Build and start all services:

```bash
docker compose --env-file .env up -d --build
docker compose ps
docker compose logs -f backend
```

Open `http://your-domain.example:8080` for the initial HTTP check. The initial admin account is seeded from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Change that password immediately after the first login.

## 4. Enable HTTPS

The included Nginx container serves HTTP and is ready to sit behind a TLS reverse proxy. The example maps it to host port 8080 so ports 80 and 443 remain available for Caddy. Install Caddy on the host and proxy the domain to port 8080:

```text
your-domain.example {
    reverse_proxy 127.0.0.1:8080
}
```

Alternatively, terminate TLS with a host-level Nginx or a cloud load balancer. After HTTPS is active, update `.env`:

```dotenv
APP_BASE_URL=https://your-domain.example
APP_CORS_ALLOWED_ORIGINS=https://your-domain.example
```

Then restart:

```bash
docker compose up -d
```

## 5. Backups and updates

The database and uploaded files are persistent Docker volumes. Back them up before upgrades:

```bash
mkdir -p backups
docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > "backups/medicycle-$(date +%F).sql"
docker run --rm -v medicycle_uploads_data:/data -v "$PWD/backups:/backup" alpine tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

Update safely:

```bash
git pull
docker compose up -d --build
docker compose logs --tail=200 backend
```

Do not run `docker compose down -v` during normal maintenance; that removes the database and upload volumes.

## 6. Production checklist

- Use HTTPS before accepting real accounts or uploaded documents.
- Keep `.env`, database credentials, JWT secrets, Gmail OAuth credentials, and LLM keys outside Git.
- Restrict the VPS firewall to SSH, HTTP, and HTTPS.
- Use a unique database password and a long random JWT secret.
- Configure the Gmail API sender and verify delivery to a test inbox.
- Confirm uploads and database backups can be restored.
- Monitor `docker compose logs` and disk usage.
- Replace `spring.jpa.hibernate.ddl-auto=update` with a migration process before frequent production schema changes.
- The delivery tracking upgrade adds the `delivery_locations` table and contact snapshot columns on `deliveries`; back up the database before deployment and verify the schema update before accepting live deliveries.
- Rotate the seeded admin password and any exposed development credentials.
