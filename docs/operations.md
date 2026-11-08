# Operations & Maintenance Guide

This guide covers routine operational tasks, automated background jobs, database migrations, secret rotation, and troubleshooting for LeadFlow in production.

---

## 1. Daily Cron Job (`/api/cron/daily`)

LeadFlow runs a daily maintenance and notification job configured in `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/daily",
      "schedule": "30 2 * * *"
    }
  ]
}
```
- **Schedule**: `30 2 * * *` UTC (08:00 IST every day).
- **Execution Limit**: Configured with `export const maxDuration = 300;` (5 minutes).
- **Authentication**: Requests must supply the secret configured in `CRON_SECRET` via the `Authorization` header (`Bearer <CRON_SECRET>`), matching Vercel Cron's default header.

### Cron Stages

The cron runner executes pre-stages (`overdue`, `expiredQuotes`) first so reminder wording reflects today's status, then runs main notification and maintenance stages. Each group uses `Promise.allSettled` so a failure in one stage (e.g. an email provider outage) does not cancel the remaining stages:

| Stage | Action | Details |
|---|---|---|
| `overdue` | Mark Overdue Invoices | Transitions `sent` invoices with `dueDate < today` to `overdue`. |
| `expiredQuotes` | Expire Past-Due Quotes | Transitions `sent` quotes with `validUntil < today` to `expired`. |
| `reminders` | Tomorrow's Appointment Reminders | Sends reminder emails for `scheduled`/`confirmed` appointments tomorrow (respecting `customer.emailNotifications`). |
| `invoiceReminders` | Invoice Payment Reminders | Queries payable invoices with remaining balance $> 0$ in SQL and sends scheduled reminder emails (`reminderDueToday`). |
| `digests` | Daily Staff Digests | Compiles daily agenda and open task/request stats for each active team member. Idempotent per day via `user.digestSentOn`. |
| `webhooksRetried` | Retry Failed Webhooks | Replays failed inbound webhook events eligible for retry (`retryFailedWebhooks`). |
| `prune` | System Table Housekeeping | Prunes expired windows (>24h) from `rate_limits` and scrubs processed payloads (>30 days) in `webhook_events`. |

### Triggering the Cron Manually

You can trigger the cron job on demand using `curl`:

```bash
curl -X GET https://your-domain.com/api/cron/daily \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

### Response Codes
- `200 OK`: All stages succeeded.
- `207 Multi-Status`: One or more stages failed. The response body contains `{ ok: false, stages: { ... } }` detailing each stage's status and error messages.
- `401 Unauthorized`: Missing or incorrect `CRON_SECRET`.

---

## 2. Database Migrations & Seeding

LeadFlow uses Drizzle ORM backed by Neon Postgres.

### Migration Commands
```bash
# 1. Generate a new migration after modifying db/schema/*
pnpm db:generate

# 2. Apply pending migrations to the database
pnpm db:migrate
```

### Migration Rules
- **Never edit an applied migration file**: Once a migration file in `drizzle/*.sql` has been executed on production, modifying it breaks migration hash tracking. Always create a new migration using `pnpm db:generate`.
- **Zero-Downtime Migrations**:
  - Add new columns as nullable or with a default value.
  - Avoid renaming columns in a single step; add the new column, dual-write if necessary, backfill, and drop the old column in a later release.

### Demo Seed (Northstar Client Services)
```bash
DEMO_SEED=1 pnpm db:seed
```
> Run this **only against a throwaway / demo database**. The script refuses to run unless `DEMO_SEED=1` is set.

Running the demo seed:
1. Creates the demo logins (password `demo1234`): `owner@demo.com` (Aarav Mehta, owner), `staff@demo.com` (Ishita Kulkarni, staff), two more staff, and `customer@demo.com` (Kavya Rao, customer portal).
2. Sets the fictional business profile (Northstar Client Services, Pune), services, opening hours and built-in WhatsApp/Inbox message templates.
3. Adds leads across the pipeline, bookings (including a pending request), quotes, invoices, payments, inbox threads, tasks, notes, notifications and six months of history for the dashboard.
4. Is idempotent: every demo row uses the `f0000000-0000-4000-8000-…` id prefix, so re-running resets dates relative to today and undoes changes made by demo visitors.

For a real (non-demo) install, skip the seed: run `pnpm db:migrate`, then sign up and promote the first account to `owner`, or adapt `db/seed.ts` to your own business.

---

## 3. Secret Rotation Procedure

### Rotating `BETTER_AUTH_SECRET`
1. Generate a new random 32+ character string:
   ```bash
   openssl rand -hex 32
   ```
2. Update `BETTER_AUTH_SECRET` in your hosting environment variables (e.g., Vercel / Railway).
3. Trigger a redeploy.
4. *Impact*: Active sessions will be invalidated, requiring users to log in again.

### Rotating `CRON_SECRET`
1. Generate a new secret:
   ```bash
   openssl rand -hex 24
   ```
2. Update `CRON_SECRET` in production environment variables.
3. If invoking the cron job from external schedulers, update their request headers accordingly.

### Rotating Razorpay or WhatsApp Webhook Secrets
1. Generate a new webhook secret in the provider's dashboard (Razorpay or Meta).
2. Update `RAZORPAY_WEBHOOK_SECRET` or `WHATSAPP_APP_SECRET` in production env vars.
3. Deploy the application, then finalize the rotation in the provider's dashboard.

---

## 4. Troubleshooting & Webhook Recovery

### Investigating Webhook Failures
All webhook deliveries from Razorpay, WhatsApp, and Resend are recorded in the `webhook_events` table:

```sql
-- Find failed webhook events
SELECT id, provider, event_type, error, attempts, received_at
FROM webhook_events
WHERE error IS NOT NULL
ORDER BY received_at DESC
LIMIT 20;
```

### Inspecting Rate Limits
If users encounter 429 rate limit errors (e.g. on public quote forms or AI endpoints):
```sql
SELECT key, count, window_start
FROM rate_limits
ORDER BY window_start DESC
LIMIT 20;
```
Expired rate limit windows are automatically pruned daily by the cron job, or can be pruned manually by calling `pruneExpiredRateLimits()`.
