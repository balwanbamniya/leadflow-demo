# System Architecture

LeadFlow is a client and booking management platform built with Next.js 16 (App Router), Neon Postgres with Drizzle ORM, Better Auth, and third-party integrations (Razorpay, WhatsApp Cloud API, Resend, Cloudinary, OpenAI).

## High-Level Request Flow

```mermaid
flowchart TD
    Client["Client / Browser"] --> EdgeProxy["proxy.ts (Next.js Edge Proxy)"]
    
    subgraph EdgeRouting["Routing & Edge Handling"]
        EdgeProxy -->|Rewrite '/'| SiteRoot["(site)/site (Storefront)"]
        EdgeProxy -->|CSP frame-ancestors| EmbedRoutes["(embed)/embed (Widgets)"]
        EdgeProxy -->|Session Cookie Guard| ProtectedRoutes["Protected App Routes"]
        EdgeProxy -->|Direct Pass-through| PublicAPIs["API / Webhook Endpoints"]
    end

    subgraph AppLayers["Application Layers"]
        ProtectedRoutes --> DashboardLayout["(dashboard)/layout.tsx (Shell)"]
        DashboardLayout --> PageServerComponent["Page Server Components<br/>(requireStaff / requireOwner)"]
        PageServerComponent --> ServerActions["actions/* (Server Actions)"]
        PublicAPIs --> RouteHandlers["app/api/* (Route Handlers)"]
        RouteHandlers --> DALAuthorize["authorizeApi / Signature Verify"]
    end

    subgraph CoreBusiness["Core Logic & Data Layer"]
        PageServerComponent --> PermissionsModule["lib/permissions.ts<br/>(can.* & *Scope filters)"]
        ServerActions --> CoreLib["lib/* (Domain, Calculations, Settlement)"]
        DALAuthorize --> CoreLib
        PermissionsModule --> DrizzleQueries["lib/queries/* & db/index.ts"]
        CoreLib --> DrizzleQueries
        DrizzleQueries --> NeonPostgres[("Neon Postgres DB")]
    end

    subgraph CacheRevalidation["Cache Invalidation"]
        ServerActions -.->|updateTag / revalidatePath| NextCache["Next.js Cache Tags"]
    end
```

## Directory Structure & Responsibilities

- **`proxy.ts`**: Next.js 16 edge proxy. Rewrites `/` to `/site`, sets CSP headers (`frame-ancestors`) on `/embed/*`, and enforces initial session cookie presence for protected dashboard routes.
- **`app/`**:
  - `(site)/site/`: Public customer storefront for browsing services, booking appointments, requesting quotes, tracking enquiries, and viewing public quotes (`/site/q/[token]`) and invoices (`/site/i/[token]`).
  - `(embed)/embed/`: Lightweight, chromeless widgets designed to be embedded in external iframes via `public/embed.js`.
  - `(auth)/`: Authentication pages (login, signup, password reset) powered by Better Auth.
  - `(dashboard)/`: Authenticated owner and staff workspace (CRM leads, omni-channel inbox, tasks, appointments, quotes, invoices, payments, staff management, settings, activity logs).
  - `customer-portal/`: Customer self-service portal for appointments, invoices, and message history.
  - `api/`: API endpoints, including webhooks (`/api/razorpay/webhook`, `/api/webhooks/whatsapp`, `/api/webhooks/email`), AI utilities (`/api/ai/*`), Cloudinary uploads (`/api/upload` and `/api/site/upload`), and the daily cron runner (`/api/cron/daily`).
- **`actions/`**: Next.js Server Actions handling mutations. Each action validates inputs via Zod, enforces caller roles with `requireStaff()` or `requireOwner()`, applies scoping from `lib/permissions.ts`, calls core logic, and invalidates cache tags via `updateTag`.
- **`lib/`**: Domain and infrastructure logic:
  - `dal.ts`: Data Access Layer session verification and role requirement helpers.
  - `permissions.ts`: Role capabilities (`can.*`) and SQL scope expressions (`*Scope`).
  - `env.ts`: Typed environment variable validation with Zod.
  - `rate-limit.ts`: Sliding-window in-database rate limiter and table pruning.
  - `payment-settlement.ts` & `razorpay-checkout.ts`: Payment verification, order management, and concurrency serialization.
  - `inbox/`: Email and WhatsApp message ingestion and threading.
  - `booking/`: Availability calculation, calendar slot math, and business hours.
  - `channels/`: Integrations with Meta WhatsApp, Resend, and Razorpay.
- **`db/`**: Neon Postgres database connection, Drizzle ORM schema definitions (`db/schema/*`), migrations (`drizzle/`), and the Northstar demo seed script (`db/seed.ts`, guarded by `DEMO_SEED=1`).

## Separation of Concerns

1. **`actions/` vs `lib/`**:
   - `actions/` are mutation handlers tied directly to Next.js server actions. They parse request payloads with Zod, authenticate the session using DAL helpers (`requireStaff()` or `requireOwner()`), execute database operations, and call `updateTag` or `revalidatePath`.
   - `lib/` contains reusable, pure or side-effect-contained business logic that is agnostic of the HTTP or UI layer. Calculation engines (e.g., appointment slots, tax, phone normalization), payment settlement machines, channel API wrappers, and audit log entries live here.
2. **Server Components vs Client Components**:
   - Data loading occurs on the server in Server Components via direct Drizzle queries.
   - Interactive components (dialogs, data table filtering, dropdown menus, forms) are marked with `"use client"` and invoke Server Actions.

## Caching & Invalidation Strategy

LeadFlow uses Next.js 16 cache tags and the `updateTag` API from `"next/cache"` to achieve fine-grained invalidation without clearing unrelated route data:

- **Entity Tag Patterns**:
  - `tags.list`: Invalidates the entire collection list (e.g., `leads`, `customers`, `invoices`, `appointments`, `quotes`).
  - `tags.detail(id)`: Invalidates a specific record's cached views.
  - Scoped entity tags: `customer-${customerId}`, `lead-${leadId}`.
  - Feature tags: `inbox`, `tasks`, `appointments`.
- **Layout Invalidation**: When core business settings, business profile details, or staff lists change, `revalidatePath("/", "layout")` or `revalidatePath("/staff")` is invoked to refresh dashboard shells and shared metadata.
