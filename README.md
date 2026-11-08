# LeadFlow — Client & Booking Management for Service Businesses

LeadFlow puts the whole client workflow of a service business in one place: lead capture, CRM pipeline, online booking, quotes, invoices, online payments, a WhatsApp & email inbox, reminders, and a customer portal.

It's built for small agencies, consultants, cleaning and repair companies, photographers, fitness coaches, tutors, and similar businesses.

> This project ships with a **demo template** for a fictional business, **Northstar Client Services** (Pune, India). All people, companies, addresses, phone numbers, tax IDs and payments in the demo data are made up.

## Case study

**Problem.** Small service businesses lose leads because enquiries, bookings and customer information are scattered across email, WhatsApp and spreadsheets.

**Solution.** A centralised client-management application covering lead capture, scheduling, quotations, customer communication and payment.

**What I built.** Authentication, role permissions (owner / staff / customer), CRM pipeline, scheduling with availability rules, quotes & invoices, Razorpay payments, email & WhatsApp notifications, a unified inbox, dashboard analytics, a customer portal, a responsive UI, and deployment configuration.

## The demo business: Northstar Client Services

| | |
|---|---|
| **Type** | A small creative and business advisory studio |
| **Location** | Pune, India |
| **Team** | Founder, two consultants and one operations coordinator |
| **Customers** | Local businesses and independent professionals |
| **Brand promise** | "One clear place to manage every enquiry, meeting, proposal, and payment." |

**Services:** Discovery consultation (₹1,500) · Brand and website review (₹5,000) · Marketing strategy package (from ₹25,000) · Monthly advisory retainer (custom quote)

### Demo logins

All demo accounts use the password **`demo1234`**.

| Role | Email | Person |
|---|---|---|
| Owner | `owner@demo.com` | Aarav Mehta, Founder |
| Staff | `staff@demo.com` | Ishita Kulkarni, Consultant |
| Customer | `customer@demo.com` | Kavya Rao, Kavya Rao Photography |

### Demo walkthrough

1. **Enquiry.** A prospect submits an enquiry through the public site (`/`). Kavya Rao's enquiry is lead #1 under *Leads*.
2. **Assign & converse.** The team assigns the lead (to Ishita) and continues the conversation in the *Inbox*, which merges portal, WhatsApp and email threads.
3. **Book.** The prospect books a Discovery consultation. *Appointments* shows the calendar, and a pending booking request waits under *Requests*.
4. **Quote.** Northstar sends a quote for the Marketing strategy package (`NS-Q-001`).
5. **Invoice & pay.** The client accepts, receives invoice `NS-INV-001`, pays a ₹10,000 advance online, and can pay the balance by Razorpay from the portal or pay link.
6. **Portal.** Log in as `customer@demo.com` to see appointments, quotes, invoices and messages.

The owner dashboard includes six months of revenue, pipeline and lead-source history.

## Stack

Next.js 16 (App Router, Turbopack, React Compiler) · TypeScript · Tailwind CSS 4 + shadcn/ui (base-nova, Base UI) · Drizzle ORM + Neon Postgres · better-auth · Razorpay · Resend + React Email · Meta WhatsApp Cloud API · Cloudinary · Vercel AI SDK · Biome · Vitest

## Getting started (buyer setup)

Use Node.js `>=22.12.0` (LTS or newer) and pnpm `>=9.0.0`.

```bash
pnpm install
cp .env.example .env.local     # fill in the values below
pnpm db:migrate                # create the tables
DEMO_SEED=1 pnpm db:seed       # optional: load the Northstar demo data (throwaway/demo DB only)
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with a demo login.

### Starting without demo data

Skip `pnpm db:seed`. Sign up at `/signup` (new accounts start as `customer`) and promote your account to owner once:

```sql
UPDATE "user" SET role = 'owner', email_verified = true WHERE email = 'you@yourbusiness.com';
```

Then fill in your business profile, services and opening hours under **Settings**. To ship your own starter data, adapt `db/seed.ts`.

## Environment variables

See `.env.example` for the full list. At minimum you need:

| Variable | Used for |
|---|---|
| `DATABASE_URL` | Neon Postgres connection string |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | Auth session signing / public base URL |
| `DEMO_SEED` | Set to `1` only when running `pnpm db:seed` against a demo database |
| `RESEND_API_KEY` | Transactional email (quotes, invoices, reminders, receipts) |
| `EMAIL_FROM`, `EMAIL_REPLY_TO` | Sender on your verified Resend domain (otherwise mail only reaches the Resend account owner) |
| `INBOUND_EMAIL_DOMAIN`, `RESEND_WEBHOOK_SECRET` | Inbound email threading via Resend Inbound webhook (`/api/webhooks/email`) |
| `NEXT_PUBLIC_BUSINESS_TIMEZONE` | Timezone for appointments, calendar days and "today" (default `Asia/Kolkata`) |
| `NEXT_PUBLIC_DEFAULT_COUNTRY` | Default ISO country code for phone numbers entered without a country prefix (default `IN`) |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | File/image uploads |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online invoice payments & webhook verification (use **test** keys for a public demo) |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_API_VERSION` | WhatsApp Business Cloud API messaging & webhook (`/api/webhooks/whatsapp`) |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | AI enquiry summaries, reply suggestions & follow-up drafts (default model `gpt-4o-mini`) |
| `CRON_SECRET` | Authorizes the daily cron route (`/api/cron/daily`, appointment & invoice reminders) |
| `EMBED_ALLOWED_ORIGINS` | Space-separated origins allowed to iframe `/embed/*` widgets (empty allows any site) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Optional Cloudflare Turnstile bot check on public forms |

Every integration is optional at runtime: a missing key disables that feature with a clear message instead of crashing the app.

## Demo seed (`DEMO_SEED=1 pnpm db:seed`)

- Refuses to run unless `DEMO_SEED=1` is set, so it can't touch a real database by accident.
- Creates the demo logins, the Northstar business profile, services, opening hours and message templates.
- Adds leads across the pipeline, bookings, quotes, invoices, payments, inbox threads, tasks, notes, notifications and six months of history.
- Is idempotent: re-running it resets every demo row (all share the `f0000000-0000-4000-8000-…` id prefix), which is useful for a public demo that visitors can modify.

## Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start the dev server |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm typecheck` | Run Next.js typegen and TypeScript check (`next typegen && tsc --noEmit`) |
| `pnpm db:generate` / `pnpm db:migrate` | Drizzle Kit migration workflow |
| `pnpm db:seed` | Load the Northstar demo data (requires `DEMO_SEED=1`) |
| `pnpm test` / `pnpm test:coverage` | Vitest unit tests / coverage reporter with thresholds |
| `pnpm lint` / `pnpm format` | Biome check / format |

## Project structure

```
app/
├── (site)/site/      The business's public storefront (served at / via proxy.ts and /site/*): booking, quote requests, tracker, quote & invoice links
├── (embed)/embed/    Chrome-less booking/quote widgets for embedding on external websites (see public/embed.js)
├── (auth)/           Login / signup / password reset
├── (dashboard)/      Owner & staff workspace (CRM, inbox, bookings, quotes, invoices, payments, staff, settings, activity)
├── customer-portal/  Customer-facing portal
└── api/              Auth, Razorpay, WhatsApp & email webhooks, AI, uploads, cron routes
actions/              Server actions (mutations)
components/           Shared UI (data table, forms, inbox, shadcn primitives in components/ui)
db/                   Drizzle schema, migrations, Northstar demo seed (db/seed.ts)
lib/                  Data access layer, queries, booking availability, channels, email, audit log, utils
emails/               React Email templates
```

## Documentation

Detailed guides are in the [`docs/`](docs) directory:

- [System Architecture](docs/architecture.md): Request flow diagram (proxy → route groups → DAL → Drizzle), separation of concerns (`lib/` vs `actions/`), and cache tag invalidation.
- [Permissions & Scoping](docs/permissions.md): Defense-in-depth model, "every page guards itself" rule, capability matrix, and staff record scoping.
- [External Integrations](docs/integrations.md): Razorpay, Meta WhatsApp Cloud API, Resend, Cloudinary, OpenAI, and Turnstile setup, webhooks, and local testing.
- [Payment Lifecycle](docs/payments.md): Invoice and payment state machines, order creation, race condition prevention, settlement, and refunds.
- [Operations & Maintenance](docs/operations.md): Daily cron configuration, manual execution, database migrations, demo seed, secret rotation, and troubleshooting.
- [Contributing Guide](CONTRIBUTING.md): Conventional Commits, local development, required CI quality checks, and testing conventions.

## License

Commercial license. See [LICENSE](LICENSE).
