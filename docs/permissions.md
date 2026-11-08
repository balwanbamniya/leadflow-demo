# Permissions & Authorization

LeadFlow implements a multi-tier defense-in-depth security model to govern access across roles: `owner`, `staff`, and `customer`.

## Defense-in-Depth Architecture

```mermaid
flowchart TD
    Req["Incoming Request"] --> EdgeCheck["1. Edge Proxy (proxy.ts)<br/>Checks presence of Better Auth session cookie"]
    EdgeCheck --> LayoutGuard["2. Dashboard Layout ((dashboard)/layout.tsx)<br/>Redirects unauthenticated visitors to /login"]
    LayoutGuard --> PageGuard["3. Page Server Component<br/>Calls requireStaff() or requireOwner()<br/>(Critical: layouts do not re-run on client navigation!)"]
    PageGuard --> ScopedQuery["4. Database Query with Scoping<br/>Applies *Scope(actor) SQL conditions"]
    
    ReqAPI["API / Route Handler"] --> AuthAPI["authorizeApi('owner', 'staff')<br/>Returns 401 or 403 JSON"]
    ReqAction["Server Action"] --> ActionGuard["requireStaff() / requireOwner()<br/>Validates actor and permissions"]
```

### The "Every Page Guards Itself" Rule

> [!IMPORTANT]
> In the Next.js App Router, **layouts do not re-run during client-side navigation** (via `next/link` or `router.push`). Relying solely on `(dashboard)/layout.tsx` to protect child pages is unsafe.
> 
> Therefore, **every page server component in the dashboard must call `requireStaff()` or `requireOwner()` directly** before fetching data or rendering content.

## Data Access Layer (`lib/dal.ts`)

- `getSession()`: React `cache()`-wrapped helper retrieving the active Better Auth session.
- `verifySession()`: Ensures a session exists and checks that `user.deactivatedAt` is null; redirects to `/login` otherwise.
- `requireRole(...roles)`: Verifies session and asserts the actor matches one of the specified roles. Redirects to `/customer-portal` if a customer tries accessing dashboard pages, or `/dashboard` if an unauthorized user attempts access.
- `requireStaff()`: Shorthand for `requireRole("owner", "staff")`.
- `requireOwner()`: Shorthand for `requireRole("owner")`.
- `authorizeApi(...roles)`: Equivalent guard for Route Handlers (`app/api/*`). Rather than redirecting (which `fetch` callers cannot follow cleanly), it returns `{ error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }` or `403 Forbidden`.
- `parseId(raw)`: Validates that dynamic `[id]` route parameters are valid UUIDs via Zod, throwing a `404 Not Found` early rather than passing invalid strings to Postgres.

## Role Capabilities (`can.*`)

Owner-only capabilities are centralized in `lib/permissions.ts`. Staff members can manage day-to-day operations within their scope, but privileged actions are restricted to owners:

| Capability | Helper (`lib/permissions.ts`) | Owner | Staff | Customer |
|---|---|:---:|:---:|:---:|
| Assign leads to staff | `can.assignLeads` | ✅ | ❌ | ❌ |
| Delete leads | `can.deleteLeads` | ✅ | ❌ | ❌ |
| Archive / delete customers | `can.archiveCustomers` | ✅ | ❌ | ❌ |
| Manage invoices (create/send/cancel) | `can.manageInvoices` | ✅ | ❌ (Read-only) | ❌ |
| Record offline payments | `can.recordPayments` | ✅ | ❌ | ❌ |
| View revenue & metrics | `can.viewRevenue` | ✅ | ❌ | ❌ |
| View system activity logs | `can.viewActivityLog` | ✅ | ❌ | ❌ |
| Manage staff (invite, deactivate, delete) | `can.manageStaff` | ✅ | ❌ | ❌ |
| Manage business settings & hours | `can.manageSettings` | ✅ | ❌ | ❌ |

## Record Scoping (`lib/permissions.ts`)

Owners have unrestricted access across the entire organization (`undefined` SQL filter). Staff members are scoped to records they own or records that are currently unassigned:

| Scope Helper | Scoping Rule for Staff |
|---|---|
| `leadScope(actor)` | Leads where `assignedTo == actor.id` OR `assignedTo IS NULL` (unassigned leads are open to all staff). |
| `customerScope(actor)` | Customers where `managedBy == actor.id`, OR customers having an appointment with the staff member, OR customers having a lead assigned to the staff member. |
| `appointmentScope(actor)` | Appointments where `staffId == actor.id` OR `staffId IS NULL` (unassigned appointments). |
| `quoteScope(actor)` | Quotes belonging to customers within the staff member's `customerScope`. |
| `invoiceScope(actor)` | Invoices belonging to customers within the staff member's `customerScope` (read-only for staff). |
| `conversationScope(actor)` | Inbox threads where `assignedTo == actor.id` OR `assignedTo IS NULL` (unassigned conversations can be claimed by any staff). |
| `taskScope(actor)` | Tasks where `assignedTo == actor.id` OR `createdBy == actor.id`. |

### Scoped Lookup Helpers

`lib/permissions.ts` exports helper query functions that automatically merge ID checks with the actor's scope:
- `findScopedLead(actor, leadId)`
- `findScopedCustomer(actor, customerId)`
- `findScopedAppointment(actor, appointmentId)`
- `findScopedQuote(actor, quoteId)`
- `findScopedInvoice(actor, invoiceId)`
- `findScopedConversation(actor, conversationId)`
