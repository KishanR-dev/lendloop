# LendLoop

> **Borrow what you need. Lend what you don't.**

**Live App:** https://lendloop-indol.vercel.app  
**Demo Video (41s):** 

https://github.com/user-attachments/assets/0207617e-b7f1-45eb-9457-9a92aa236e0a




LendLoop is a community tool-lending library built with **Next.js (App Router)**, **TypeScript**, **Clerk**, **Convex**, and **n8n**. It demonstrates strict server-side RBAC, privacy-first data minimization, HMAC-signed webhook automations, and idempotent scheduled reminders.

---

## Features

- **Privacy-First Public Catalog (`/`)**: Unauthenticated visitors see **only** available tool names and categories—no owner names, emails, or descriptions are queried or exposed.
- **Authenticated Experience**:
  - **All Tools**: Browse with category filtering, availability status, tool condition, and owner `Trusted Lender` badges.
  - **My Listings**: Create, edit, and delete your own tool listings.
  - **My Requests**: Track borrow requests with date ranges, status badges, and recent automation activity (e.g., `"Reminder sent 2 days ago"`).
  - **Incoming Requests**: Approve or decline pending requests on your tools, and mark approved loans as returned.
- **Server-Side Role-Based Access Control (RBAC)**:
  - `user`: Can manage only their own listings and act only on requests involving their own tools or borrowing.
  - `admin`: Can remove any listing, view all platform loans, and grant/revoke the `Trusted Lender` badge.
  - All checks are enforced inside Convex functions (`convex/lib/rbac.ts`), not just in the UI.
- **n8n Automations (`n8n/workflows/*.json`)**:
  - **Workflow 1 (`request-notification.json`)**: Triggered via HMAC-SHA256 signed webhook from Convex whenever a borrow request is created, approved, declined, or returned.
  - **Workflow 2 (`overdue-reminders.json`)**: Daily scheduled workflow that fetches overdue loans from Convex (`/api/overdue-loans`), sends borrower reminders, and writes back idempotent acknowledgments (`/api/overdue-reminder-ack`).
  - **Error Workflow (`error-handler.json`)**: Captures workflow failures and emits sanitized alerts without leaking secrets.

---

## Architecture

```text
┌─────────────────────────┐        Clerk JWT        ┌──────────────────────────────┐
│  Next.js App Router     │ ◄─────────────────────► │  Clerk Auth                  │
│  (Public & Auth Views)  │                         └──────────────────────────────┘
└───────────┬─────────────┘
            │ Convex React Client (Queries / Mutations)
            ▼
┌─────────────────────────┐   HMAC-SHA256 Webhook   ┌──────────────────────────────┐
│  Convex Backend         │ ──────────────────────► │  n8n (Docker)                │
│  - Schema & RBAC        │                         │  - Request Notification      │
│  - HTTP Endpoints       │ ◄────────────────────── │  - Daily Overdue Reminders   │
│  - Idempotency Logs     │   Signed GET / POST     │  - Error Handler             │
└─────────────────────────┘                         └──────────────────────────────┘
```

---

## Environment Variables

Copy `.env.example` to `.env.local` (for Next.js) and `.env` (for Docker Compose):

| Variable | Where Used | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js | Clerk frontend publishable key |
| `CLERK_SECRET_KEY` | Next.js | Clerk server SDK key |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Clerk JWT issuer domain for `convex/auth.config.ts` |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js | Convex deployment URL |
| `CONVEX_HTTP_SITE_URL` | n8n | Convex HTTP actions base URL (`https://<deployment>.convex.site`) |
| `N8N_WEBHOOK_SECRET` | Convex + n8n | Shared secret for HMAC-SHA256 signing & verification |
| `N8N_WEBHOOK_URL` | Convex | Webhook endpoint for Workflow 1 (`.../webhook/lendloop-request-notification`) |
| `N8N_ENCRYPTION_KEY` | n8n | Encryption key for n8n credentials |
| `NOTIFICATION_WEBHOOK_URL` | n8n (optional) | Slack/Discord webhook URL; if omitted, n8n logs structured mock notifications |

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Clerk & Convex

1. Create a Clerk application and enable a **Convex** JWT template (or configure the default `convex` application ID) and copy the Issuer URL.
2. Initialize Convex locally:
   ```bash
   npx convex dev
   ```
3. Set Convex environment variables in the Convex Dashboard (or via CLI):
   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://your-clerk-domain.clerk.accounts.dev"
   npx convex env set N8N_WEBHOOK_SECRET "your-strong-random-hmac-secret"
   npx convex env set N8N_WEBHOOK_URL "http://localhost:5678/webhook/lendloop-request-notification"
   ```
   > **Note:** If Convex is running in the cloud and n8n is running locally on `localhost:5678`, expose n8n using a tunnel (`cloudflared tunnel --url http://localhost:5678` or `ngrok http 5678`) and set `N8N_WEBHOOK_URL` to the public tunnel URL.

### 3. Start Local n8n via Docker

```bash
docker compose up -d
```

1. Open n8n at `http://localhost:5678` and complete initial owner setup.
2. Import the 3 workflow files from `n8n/workflows/`:
   - `error-handler.json`
   - `request-notification.json`
   - `overdue-reminders.json`
3. Activate all three workflows. All secrets are read from container environment variables (`$env.*`)—zero secrets are stored in the exported JSONs.

### 4. Run Next.js & Tests

```bash
# Development server
npm run dev

# Unit & integration tests
npm test

# Typecheck, lint, and production build
npm run typecheck
npm run lint
npm run build
```

---

## Security & Data-Minimization Decisions

1. **Strict Public Data Minimization**: `api.tools.listPublicTools` projects each record to `{ _id, name, category }`. Owner IDs, emails, descriptions, and conditions are never sent over the wire to unauthenticated clients.
2. **Backend-Enforced RBAC**: Every mutation and authenticated query validates `ctx.auth.getUserIdentity()` and checks ownership or `admin` role in `convex/lib/rbac.ts`.
3. **HMAC-SHA256 Webhook Integrity & Replay Protection**:
   - Outbound webhooks from Convex and inbound/outbound calls from n8n sign `${timestampMs}.${body}` with HMAC-SHA256 (`X-LendLoop-Signature: sha256=<hex>`).
   - Receivers verify signatures using constant-time comparison and reject timestamps outside a 5-minute replay window.
4. **Minimized Automation Payloads**: n8n receives only the minimal fields needed to render a notification (tool name, dates, status, recipient name/email)—never full user records or unrelated listings.
5. **Idempotent Write-Backs & Retries**: Overdue reminder acknowledgments use an `idempotencyKey` (`overdue:<loanId>:<YYYY-MM-DD>`) indexed in `automationLogs`, preventing duplicate reminder counts on retries.

---

## Production Readiness

Before deploying LendLoop to production, the following hardening steps should be taken:

- **n8n Persistence & HA**: Replace n8n's default SQLite database with managed PostgreSQL (`DB_TYPE=postgresdb`), run behind a TLS-terminating reverse proxy, and enable n8n queue mode with Redis for worker scaling.
- **Real Notification Delivery**: Wire `NOTIFICATION_WEBHOOK_URL` or dedicated n8n email/SMS nodes (e.g., Resend, Postmark, or SendGrid) with domain-authenticated SPF/DKIM/DMARC records.
- **Clerk Webhook User Sync**: Add a Svix-verified Clerk webhook endpoint in Convex to handle `user.updated` and `user.deleted` events asynchronously (including anonymizing or archiving loans on account deletion).
- **Rate Limiting & Abuse Controls**: Add rate limiting on borrow requests and tool creation mutations, plus abuse reporting for community listings.
- **Observability & Key Rotation**: Forward n8n error workflow alerts and Convex logs to a centralized SIEM/monitoring stack (e.g., Datadog/Sentry), and support dual-secret rotation for `N8N_WEBHOOK_SECRET`.
