# Monako — Billing System Integration (ASAAS)

WARNING: This document is intended as a complete, enterprise-grade technical specification and operational runbook describing Monako's billing integration with Asaas, the Supabase schema and RLS, server actions and frontend routes, webhook handling, security, error cases, monitoring, testing and migration guidance.

Table of contents
- Introduction and goals
- High-level payment flow (end-to-end)
- Plans and internal model
- Frontend routes and responsibilities
- Backend endpoints (server actions) — API contract
- Folder structure and code organization
- Supabase schema — DDL for tables: subscriptions, payments, invoices, billing_events
- Row-Level Security (RLS) policies — full SQL for each table
- Asaas integration: API details, endpoints, examples (customer, subscription, payments: PIX, boleto, card)
- Webhooks: event list, payloads, processing logic, idempotency and error handling
- Environment variables and configuration
- Checkout mapping: how to connect existing static checkout HTML files
- Upgrade, downgrade and cancellation flows
- Trial and delinquency handling
- Security: webhook validation, signatures, rate-limiting, replay protection, RBAC
- Errors and recovery strategies
- Testing, monitoring and observability
- Migration guidance to other gateways
- Appendix: cURL examples, TypeScript types, server action templates

---

## Introduction and goals

Purpose
- Provide a reproducible, secure, maintainable and testable billing integration between Monako and Asaas.
- Detail how plans map to internal ids, permissions and feature flags.
- Define APIs (server actions) and database schemata for billing events and financial state.
- Provide operational runbook for webhook processing, retries, and failure modes.

Audience
- Backend engineers implementing or maintaining the integration.
- Frontend engineers wiring checkout experience and routes.
- DevOps/Platform engineers responsible for secrets, rate limits and monitoring.

Assumptions
- Monako uses Supabase as primary persistent store and Auth for users and organizations.
- We will use Asaas as external payment gateway (Brazil-focused) for PIX, boleto and card.
- There is a multi-tenant model: organizations (organization_id) own subscriptions and billing objects.

Definitions
- Organization: tenant representing a business using Monako.
- User: authenticated identity tied to an organization (via profiles table).
- Subscription: recurring billing agreement tied to an organization and an Asaas subscription identifier.
- Payment: a billing attempt or payment received (PIX/boleto/card) logged in the payments table.
- Invoice: human-readable record for a payment cycle (stored locally for referencing; authoritative fiscal data may be held by Asaas).

---

## High-level payment flow (end-to-end)

Sequence (simplified):
1. User views Pricing on Landing (`/pricing`) and clicks a plan action → navigates to `/checkout/:plan`
2. Checkout route serves the static HTML checkout page (existing) which collects customer data and payment method selection.
3. Checkout page posts to server endpoint `POST /api/billing/create-customer` or `POST /api/billing/create-payment` depending on flow.
4. Server validates payload and current user org, looks up or creates internal customer record in Supabase, then calls Asaas API to create customer/subscription/payment.
5. Asaas returns created resource identifiers; server persists state in `subscriptions`, `payments` and `invoices` tables.
6. Asaas emits webhooks for payment lifecycle events (PAYMENT_RECEIVED, PAYMENT_CONFIRMED, PAYMENT_OVERDUE, SUBSCRIPTION_CREATED, etc.) that hit `POST /api/billing/webhook`.
7. Server processes webhooks — validates signature, idempotently updates DB and triggers activation flows (e.g., call to activate plan features in Monako).
8. Activation: After successful payment confirmation or subscription payment cycle, the organization plan is updated in `profiles/org` record and feature gates are toggled.
9. Billing UI in Dashboard (`/billing`) shows subscription state, invoices, and provides actions for cancellation, upgrade, payment methods.

Detailed flow variants (PIX, boleto, card) are considered in later sections.

---

## Plans and internal model

Monako offers three paid plans plus trial/free metadata. Each plan has an internal id, slug, price and feature set.

Canonical plan table (in code):

const PLANS = [
  {
    id: 'plan_essential_v1',
    slug: 'essential',
    name: 'Essential',
    price_monthly_cents: 3900,
    price_yearly_cents: 37440, // 20% off
    limits: { employees: 1, locations: 1, bookings_per_month: 30 },
    features: ['basic-booking-page', '1-employee', '50MB-storage']
  },
  {
    id: 'plan_pro_v1',
    slug: 'pro',
    name: 'Pro',
    price_monthly_cents: 8500,
    price_yearly_cents: 81600,
    limits: { employees: 5, locations: 1, bookings_per_month: 300 },
    features: ['custom-booking-page', 'whatsapp-reminders', '2GB-storage']
  },
  {
    id: 'plan_premium_v1',
    slug: 'premium',
    name: 'Premium',
    price_monthly_cents: 19000,
    price_yearly_cents: 182400,
    limits: { employees: -1, locations: 3, bookings_per_month: -1 },
    features: ['white-label', 'ai-automations', 'priority-support']
  }
];

Notes
- `id` is stable internal identifier used in database foreign keys and for mapping to Asaas products or plans.
- `slug` maps to front-end routing (e.g., `/checkout/essential`).
- Prices are stored as integer cents (BRL centavos) to avoid floating-point errors.

Feature flags and permissions
- Each plan maps to a feature set enforced by the application using `org_plan` field on organization record (example: `orgs.plan = 'essential' | 'pro' | 'premium' | 'trial'`).
- Authorization rules check plan before enabling specific product features (RBAC: organization level roles). See `supabase/types.ts` in repository for mapping.

---

## Frontend routes

List of routes that billing integration touches:
- `/pricing` — Landing pricing anchor (public/monako.html) — links to checkout pages.
- `/checkout/essential` — serves `dist/client/Checkout-Essencial.html` (static) via the new React route.
- `/checkout/pro` — serves `dist/client/Checkout-Pro.html`.
- `/checkout/premium` — serves `dist/client/Checkout-Premium.html`.
- `/billing` — Billing overview in Dashboard (requires authentication + org context).
- `/billing/invoices` — List and download past invoices.
- `/billing/payment-method` — Manage payment methods (cards) and show active PIX/boleto instructions.
- `/billing/subscription` — Manage subscription, cancel, upgrade, change billing cycle.

Responsibilities
- Checkout routes: simply surface the exact static HTML checkouts provided by the marketing site into full-site routes so they share the same domain and cookies. Implementation: render the static file inside an `iframe` (preserves behavior of the original checkout HTML including scripts). Alternative: server-side proxy with HTML passthrough — more complex and not necessary unless cookies or cross-origin restrictions appear.
- Billing pages under `/billing*`: full React pages using server actions to call billing APIs. They are authenticated and must use the user's session to perform actions.

---

## Backend endpoints (server actions)

We design a set of server-side endpoints (server actions) that encapsulate interaction with Asaas and with Supabase.

API surface (recommended):
- POST `/api/billing/create-customer` — Create or link a customer in Asaas and persist `billing_customers` record.
- POST `/api/billing/create-subscription` — Create a subscription at Asaas for an organization.
- POST `/api/billing/create-payment` — Create a one-off payment or invoice (PIX, boleto or card) for a subscription or invoice.
- POST `/api/billing/cancel-subscription` — Cancel a subscription (immediate/at-period-end option).
- POST `/api/billing/change-plan` — Upgrade or downgrade a subscription; may create prorated invoice.
- POST `/api/billing/webhook` — Webhook receiver endpoint for Asaas events.
- GET `/api/billing/invoices` — List invoices for an organization (requires auth).
- POST `/api/billing/payment-method` — Add payment method (card token) for organization/customer.

Contract details (example):

POST /api/billing/create-customer
Request body:
{
  "organization_id": "uuid",
  "name": "Company Ltd",
  "email": "finance@company.com",
  "document": "00000000000",
  "phone": "+551199999999",
  "metadata": { ... }
}

Response 201:
{
  "ok": true,
  "customer": {
    "id": "internal_customer_id",
    "asaas_id": "asaas_customer_id",
    "organization_id": "uuid"
  }
}

Validations
- Must validate `organization_id` against authenticated user's org membership.
- Must validate required fields; phone and document must be normalized.

Authentication and RBAC
- All endpoints (except webhook) must require a valid session (Supabase JWT or server-session). Use `Authorization: Bearer <token>` or server actions bound to the SSR framework.
- Actions must ensure the authenticated user has permission to act for `organization_id` (owner or billing manager role).

Idempotency
- For operations that create payments/subscriptions, accept an `Idempotency-Key` header and persist mapping to avoid duplicate operations on retries.

---

## Folder structure (recommended)

This repository will keep billing code in a dedicated feature folder and server actions under `src/server/actions` (or `src/actions` depending on framework conventions).

Recommended structure:

- /features/billing
  - /components  — React components used by billing pages (`BillingOverview`, `InvoicesTable`, `PaymentMethodsForm`)
  - /hooks       — `useBilling`, `useInvoices`, `useSubscription`
  - /services    — client-side wrappers calling server actions
  - /types       — TypeScript interfaces for billing objects

- /server/actions/billing
  - createCustomer.ts
  - createSubscription.ts
  - createPayment.ts
  - cancelSubscription.ts
  - changePlan.ts
  - webhook.ts

- /lib/asaas
  - client.ts — Asaas API wrapper with retry, rate-limiting and logging
  - types.ts
  - helpers.ts

- /schemas/billing
  - subscriptions.sql
  - payments.sql
  - invoices.sql
  - billing_events.sql

- /validators/billing
  - createCustomer.ts (zod schema)
  - createSubscription.ts

Notes
- Keep server action code minimal: validate input, assert auth & RBAC, call service wrapper that handles Asaas, then persist state in DB.

---

## Supabase schema (DDL)

This section contains explicit SQL to create the required tables. All column types are chosen for clarity and production-readiness.

-- subscriptions: one row per Monako subscription
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  asaas_subscription_id text UNIQUE,
  plan_id text NOT NULL,
  plan_slug text NOT NULL,
  status text NOT NULL,
  price_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'BRL',
  billing_cycle text NOT NULL DEFAULT 'monthly', -- monthly|yearly
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean DEFAULT false,
  canceled_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_org ON public.subscriptions (organization_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan ON public.subscriptions (plan_slug);

-- payments: one row per payment attempt or successful payment
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  asaas_payment_id text UNIQUE,
  amount_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'BRL',
  method text NOT NULL, -- pix|boleto|card
  status text NOT NULL, -- pending|received|confirmed|overdue|failed
  due_date timestamptz,
  paid_at timestamptz,
  raw_payload jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_org ON public.payments (organization_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments (status);

-- invoices: representation of invoice documents
CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  asaas_invoice_id text UNIQUE,
  amount_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'BRL',
  status text NOT NULL,
  issued_at timestamptz,
  due_date timestamptz,
  pdf_url text,
  raw_payload jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoices_org ON public.invoices (organization_id);

-- billing_events: audit log of webhook events and internal transitions
CREATE TABLE IF NOT EXISTS public.billing_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid,
  resource_type text NOT NULL, -- payment|subscription|invoice
  resource_id text,
  event_type text NOT NULL,
  payload jsonb,
  processed boolean DEFAULT false,
  processed_at timestamptz,
  error text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_billing_events_resource ON public.billing_events (resource_type, resource_id);

Notes
- Use `gen_random_uuid()` from the `pgcrypto` extension or `uuid_generate_v4()` depending on Supabase setup.

---

## Row-Level Security (RLS) policies

Guiding principles
- Data is multi-tenant: rows are associated with an `organization_id` and must only be visible to members of that organization.
- Admins (platform-level) can access all rows via service role key (server-only flows).

We assume a `profiles` table exists with `user_id`, `organization_id`, and `role` columns. The policy expressions below reference a function `auth.uid()` and `auth.role()` following Supabase Postgres policies conventions.

Enable RLS for each table and provide SELECT/INSERT/UPDATE/DELETE.

-- subscriptions RLS
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- SELECT: allow org members and server role
CREATE POLICY "select_subscriptions_org" ON public.subscriptions FOR SELECT USING (
  (organization_id IS NOT NULL AND organization_id = current_setting('jwt.claims.organization_id')::uuid)
  OR (current_setting('jwt.is_server', true) = 'true')
);

-- INSERT: allow server role or authenticated user creating for their org
CREATE POLICY "insert_subscriptions_org" ON public.subscriptions FOR INSERT WITH CHECK (
  (organization_id IS NOT NULL AND organization_id = current_setting('jwt.claims.organization_id')::uuid)
  OR (current_setting('jwt.is_server', true) = 'true')
);

-- UPDATE: allow server role or org admins
CREATE POLICY "update_subscriptions_org" ON public.subscriptions FOR UPDATE USING (
  (organization_id = current_setting('jwt.claims.organization_id')::uuid AND current_setting('jwt.claims.role') IN ('owner','billing'))
  OR (current_setting('jwt.is_server', true) = 'true')
);

-- DELETE: disallow direct deletion except server role
CREATE POLICY "delete_subscriptions_admin" ON public.subscriptions FOR DELETE USING (
  current_setting('jwt.is_server', true) = 'true'
);

-- payments RLS
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "select_payments_org" ON public.payments FOR SELECT USING (
  (organization_id = current_setting('jwt.claims.organization_id')::uuid) OR (current_setting('jwt.is_server', true) = 'true')
);
CREATE POLICY "insert_payments_org" ON public.payments FOR INSERT WITH CHECK (
  (organization_id = current_setting('jwt.claims.organization_id')::uuid) OR (current_setting('jwt.is_server', true) = 'true')
);
CREATE POLICY "update_payments_admin" ON public.payments FOR UPDATE USING (
  (organization_id = current_setting('jwt.claims.organization_id')::uuid AND current_setting('jwt.claims.role') IN ('owner','billing')) OR (current_setting('jwt.is_server', true) = 'true')
);
CREATE POLICY "delete_payments_admin" ON public.payments FOR DELETE USING (current_setting('jwt.is_server', true) = 'true');

-- invoices RLS
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "select_invoices_org" ON public.invoices FOR SELECT USING (
  (organization_id = current_setting('jwt.claims.organization_id')::uuid) OR (current_setting('jwt.is_server', true) = 'true')
);
CREATE POLICY "insert_invoices_server" ON public.invoices FOR INSERT WITH CHECK (current_setting('jwt.is_server', true) = 'true');
CREATE POLICY "update_invoices_server" ON public.invoices FOR UPDATE USING (current_setting('jwt.is_server', true) = 'true');

-- billing_events RLS
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "billing_events_server_only" ON public.billing_events FOR ALL USING (current_setting('jwt.is_server', true) = 'true');

Notes on JWT claims
- The application must set `jwt.claims.organization_id` and `jwt.claims.role` for authenticated sessions. For server-side operations (non-user calls), set `jwt.is_server=true` via Supabase service role connection.

---

## Asaas integration details

Asaas is a Brazilian payment gateway offering PIX, boleto and card collection. The integration points include:
- Customer creation and management
- Subscription creation and management
- Payment creation (PIX/boleto/card payments and charges)
- Webhook delivery for payment lifecycle and subscription events

Security
- Use `ASAAS_API_KEY` (secret) for server-to-server calls. Keep in environment variables in production.
- For webhooks, validate signature using `ASAAS_WEBHOOK_TOKEN` or HMAC scheme provided by Asaas (verify headers and timestamps to prevent replay).

Client wrapper responsibilities (`lib/asaas/client.ts`):
- Provide typed functions:
  - createCustomer(payload)
  - createSubscription(payload)
  - createPayment(payload)
  - cancelSubscription(id, opts)
  - getPayment(id)
  - getSubscription(id)
  - listInvoices(customerId)
- Implement retry with exponential backoff for transient 5xx errors.
- Enforce rate-limiting: Asaas has API rate limits; add a local in-process leaky-bucket and fail fast when exhausted.
- Log every request and response to structured logs with correlation id (X-Request-Id) for debugging.

Example request: create customer
POST https://www.asaas.com/api/v3/customers
Headers: Authorization: Bearer <ASAAS_API_KEY>
Body:
{
  "name": "Company SA",
  "email": "finance@company.com",
  "cpfCnpj": "00000000000191",
  "phone": "551199999999",
  "externalReference": "org::<organization_id>",
  "additionalEmails": "billing@company.com"
}

Example response excerpt (success):
{
  "id": "asaas_customer_id",
  "name": "Company SA",
  "email": "finance@company.com",
  "status": "ACTIVE",
  ...
}

Subscription creation
- Asaas supports plans / subscriptions; create a subscription with customer id, billing cycle and items.
POST /api/v3/subscriptions
{
  "customer": "asaas_customer_id",
  "billingType": "ANNUAL|MONTHLY",
  "nextDueDate": "2026-06-30",
  "value": 85.00,
  "description": "Monako Pro — monthly",
  "externalReference": "org::<organization_id>::plan_pro_v1"
}

Payment creation (PIX / boleto)
- To create a PIX charge or boleto, call the charges/payments endpoint with `billingType`: PIX or BOLETO and include `dueDate` and `value`.

Card payments
- For card payments, follow Asaas card tokenization flows; collect card details securely on client via Asaas JS (if available) or via PCI-compliant provider, exchange token server-side and call `createPayment` with card info.

Cancel/Update
- Use subscription endpoints to cancel subscriptions. For upgrades/downgrades, create a new subscription or use change plan API if supported; otherwise orchestrate pro-rated invoices.

---

## Webhooks

Asaas emits webhooks for payment and subscription lifecycle. The receiver endpoint must be `POST /api/billing/webhook` and perform the following:
- Validate signature and timestamp.
- Parse event type and resource id.
- Persist raw event to `billing_events` for audit.
- Idempotently apply state changes to `payments`, `invoices` and `subscriptions`.
- If processing fails, return 5xx to trigger retry; otherwise return 200.

Important events
- PAYMENT_RECEIVED — initial notification that payment was created/received.
- PAYMENT_CONFIRMED — funds confirmed and cleared.
- PAYMENT_OVERDUE — payment missed due date.
- PAYMENT_DELETED — payment entry removed/voided.
- SUBSCRIPTION_CREATED — subscription created.
- SUBSCRIPTION_UPDATED — plan changes, billing cycle or status update.
- SUBSCRIPTION_DELETED — subscription canceled.

Processing for each event (template):
1. Extract `asaas_id` and event id.
2. Check `billing_events` table if event id processed — if yes, return 200.
3. Insert event into `billing_events` with processed=false.
4. Based on event type, update `payments` / `subscriptions` / `invoices` — ensure matches Asaas payload.
5. Mark `billing_events.processed=true` and processed_at=now(); commit.
6. Emit internal audit/logging and user notifications if needed.

Idempotency and duplicates
- Use the webhook `event.id` as dedup key. Always check before applying updates.

Partial failure handling
- If DB update fails, keep event in `billing_events` with error; set up a background job to retry processing failed events (exponential backoff) and alarm if retries exceed threshold.

Example webhook payload (simplified):
{
  "event": "PAYMENT_CONFIRMED",
  "payment": {
    "id": "asaas_payment_id",
    "status": "CONFIRMED",
    "customer": "asaas_customer_id",
    "value": 85.00,
    "dueDate": "2026-06-10",
    "paymentDate": "2026-06-10T12:34:00Z",
    ...
  }
}

---

## Environment variables

List of env vars required in each environment (dev/staging/prod):
- `ASAAS_API_KEY` — secret API key for Asaas (server only).
- `ASAAS_ENV` — environment flag (sandbox|production).
- `ASAAS_WEBHOOK_TOKEN` — secret used to validate webhook signatures.
- `SUPABASE_URL` — Supabase project URL.
- `SUPABASE_ANON_KEY` — public key (client only).
- `SUPABASE_SERVICE_ROLE_KEY` — service role key for server connections (never expose to client).
- `BILLING_WEBHOOK_SECRET` — internal secret for webhook verification (if different from Asaas token).
- `NODE_ENV` — environment.

Where to configure
- In development: use `.env.local` or the local environment system.
- In production: configure secrets in the host provider (e.g., Cloudflare Workers, Vercel, Fly.io, etc.). Use provider secret storage and do not commit to repo.

---

## Checkout files (existing)

The repository contains three static checkout HTML artifacts under `dist/client`:
- `dist/client/Checkout-Essencial.html`
- `dist/client/Checkout-Pro.html`
- `dist/client/Checkout-Premium.html`

Integration approach
- We expose dedicated routes `/checkout/essential`, `/checkout/pro`, `/checkout/premium` that render these static pages in an `iframe` so they execute unchanged (scripts and flows intact).
- The checkout HTML is expected to `POST` to Monako server endpoints; ensure the checkout pages use relative paths or point to the exact endpoints described here.

Route mapping
- `/checkout/essential` → `dist/client/Checkout-Essencial.html` (Essential)
- `/checkout/pro` → `dist/client/Checkout-Pro.html` (Pro)
- `/checkout/premium` → `dist/client/Checkout-Premium.html` (Premium)

Endpoint expected by checkout pages
- The static checkout pages should submit customer data to `/api/billing/create-payment` or `/api/billing/create-subscription`. If they are hard-coded to other endpoints, update them accordingly (prefer server-side mapping in the checkout page to call our endpoints).

Webhook expectations
- When payment is created by the checkout page, the gateway will call our webhook endpoint using the linked Asaas customer id and externalReference. The webhook should include the externalReference so we can map back to `organization_id`.

---

## Upgrade flow (Essential → Pro, Pro → Premium)

Goals
- Ensure minimal downtime and accurate billing/proration.

High-level
1. User triggers change-plan action in billing UI -> calls `POST /api/billing/change-plan` with `target_plan`, `effective`: immediate|period_end.
2. Server computes proration based on current period and target plan price.
3. If immediate: create a prorated invoice (one-off charge) via Asaas and update subscription to new plan.
4. If period_end: schedule change by setting `cancel_at_period_end` or using Asaas scheduling fields.
5. Persist changes in `subscriptions` table and create a record in `invoices` if charge created.

Edge cases
- Downgrades should be scheduled at period end unless explicit immediate downgrade accepted (refunds or credits needed).
- Ensure feature gating is updated only after billing confirmation or after new period starts depending on business rules.

---

## Cancellation flow

Modes
- Immediate cancel: end access immediately and issue pro-rated refund if policy allows.
- Cancel at period end: subscription remains active until current_period_end and then is not renewed.
- Reactivation: allow users to reactivate within grace period by calling `create-subscription` or `reactivate-subscription`.

API contract: `POST /api/billing/cancel-subscription` body:
{
  "subscription_id": "uuid",
  "organization_id": "uuid",
  "mode": "immediate|period_end",
  "reason": "optional text"
}

Server behavior
- Validate user permission.
- Call Asaas cancel endpoint with appropriate flags.
- Update `subscriptions` row fields: status, canceled_at, cancel_at_period_end.
- Optionally create a `billing_events` audit row.

---

## Trial handling and delinquency

Trial
- Trials are represented with `trial_ends_at` on the `subscriptions` table and `org_plan='trial'` for organization.
- On trial expiration, if no payment method present, create a payment attempt/invoice and notify the organization via email and in-app.

Delinquency
- Asaas will emit `PAYMENT_OVERDUE` or similar; on overdue:
  - Mark payments as overdue in `payments` table.
  - Send notification to billing contacts.
  - Retry strategy: Asaas may handle retries, but we also keep a retry state machine to try off-line operations.
  - Escalation: after N days, restrict features according to business rules.

---

## Security

Webhook validation
- Validate `ASAAS_WEBHOOK_TOKEN` by recalculating expected signature for payload and comparing in constant-time.
- Check `X-ASAAS-SIGNATURE` or similar header and `X-ASAAS-TIMESTAMP` to protect against replay; accept within a window (e.g., 5 minutes).

Rate limiting
- Protect webhook endpoint with IP allowlist (Asaas IP ranges) and rate limit general endpoints by API key.
- On inbound public endpoints, enforce a per-IP and per-organization rate limit (e.g., 10 req/min for heavy endpoints) using an in-memory token bucket or a shared Redis for distributed rate limits.

Replay protection
- Use event id and a `billing_events` lookup to prevent duplicate processing.

Fraud protections
- For card payments, enable Asaas fraud detection features and adjust risk-based rules.
- Monitor for unusual high-value changes and flag for manual review.

RBAC
- Billing endpoints require at minimum `owner` or `billing` role on the organization.
- Use Supabase claims to validate roles in server actions.

---

## Errors and edge cases

Common errors and handling:
- Payment refused: set `payments.status = 'failed'`, notify user with reason, provide retry and alternative payment flows.
- PIX expired: mark payment as expired, allow user to re-generate PIX charge with new due date.
- Boleto vencido (overdue): follow overdue flow and either reissue boleto or mark subscription delinquent.
- Card invalid: remove card method, prompt user to update payment method.
- Webhook duplicate: idempotent processing via event dedup.
- API timeouts: implement retries with exponential backoff and alert on persistent failures.

Operational actions
- On unknown errors, persist the full payload to `billing_events` with error details and schedule retries.
- Maintain an on-call runbook for payment processing failures.

---

## Monitoring, logging and observability

Log everything: request id, organization id, correlated asaas ids, outcome.

Metrics to export
- webhook processing time
- webhook failure rate
- payment success rate
- subscription creation rate
- delinquency rate
- total MRR and ARR (derived metrics)

Alerts
- webhook failure rate > 1% in 5m
- payment processing error spikes
- Asaas API 5xx rate > 0.5%

Tracing
- Add `X-Request-Id` propagated across services and into Asaas calls where possible.

---

## Migration to another gateway

Design for portability
- Keep gateway-specific logic confined in `lib/asaas` and abstract with an interface `PaymentGateway`.
- Persist gateway-agnostic identifiers and externalReference fields that can map across providers.
- Use events and a clear reconciliation process for migrating historical payments.

Migration steps (high level):
1. Implement new gateway adapter implementing `PaymentGateway` interface.
2. Run a dual-write period where new charges go to both gateways (if supported) or export/import historic invoices.
3. Reconfigure webhook endpoint to accept events from both gateways.
4. Run reconciliation jobs to assert balances and invoices.

---

## Appendix: cURL examples and server action templates

Create customer (cURL):
```bash
curl -X POST https://api.monako.example.com/api/billing/create-customer \
  -H "Authorization: Bearer <JWT>" \
  -H "Content-Type: application/json" \
  -d '{"organization_id":"<org>","name":"Company","email":"billing@company.com","document":"00000000000"}'
```

Server action template (TypeScript, Node/Edge runtime):
```ts
import { NextRequest } from 'next/server'
import { supabaseService } from '@/lib/supabase'
import AsaasClient from '@/lib/asaas/client'

export async function POST(req: NextRequest) {
  const body = await req.json();
  // validate JWT, role, organization
  // validate body with zod
  // call AsaasClient.createCustomer
  // persist to supabase
  return new Response(JSON.stringify({ok:true}), { status: 201 })
}
```

TypeScript types (example)
```ts
export interface SubscriptionRow {
  id: string;
  organization_id: string;
  asaas_subscription_id?: string;
  plan_id: string;
  plan_slug: string;
  status: 'active'|'trialing'|'past_due'|'canceled'|'incomplete';
}
```

---

Document maintenance
- Keep this file in `BILLING_SYSTEM.md` under repository root; maintain changes as the integration evolves.

End of document (initial draft).
