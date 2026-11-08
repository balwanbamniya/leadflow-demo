# Payment Lifecycle & Invoice Settlement

LeadFlow manages invoice states and payment reconciliations through an atomic, serialized state machine that prevents double payments, stale orders, and overpayments.

---

## State Machine Diagram

```mermaid
stateDiagram-v2
    direction LR

    state "Invoice Status" as Inv {
        [*] --> Draft : Create invoice
        Draft --> Sent : Send invoice to customer
        Draft --> Cancelled : Cancel invoice
        Sent --> Paid : Balance fully settled
        Sent --> Overdue : Due date passed (Cron)
        Sent --> Cancelled : Cancel invoice
        Overdue --> Paid : Balance fully settled
        Overdue --> Cancelled : Cancel invoice
        Paid --> Sent : Payment refunded (before due date)
        Paid --> Overdue : Payment refunded (past due date)
    }

    state "Payment Status" as Pay {
        [*] --> Created : Order initiated
        Created --> Captured : Verified / Webhook settled
        Created --> Failed : Payment attempt failed
        Created --> Cancelled : Order stale / amount changed
        Failed --> Captured : Retry succeeded
        Captured --> Refunded : Owner records refund
    }
```

---

## Order Generation Lifecycle

When a customer opens their public invoice link (`/site/i/[token]`) and clicks **Pay Now**, the checkout client calls `POST /api/site/invoices/[token]/order`:

1. **Token Validation & Balance Check**:
   - Locates the invoice via its cryptographically random `publicToken`.
   - Invoices marked `paid` or `cancelled` reject order creation with HTTP 400.
   - Calculates the outstanding balance in paise:
     $$\text{balancePaise} = \text{round}((\text{invoice.total} - \sum \text{captured payments}) \times 100)$$
   - If $\text{balancePaise} \le 0$, the invoice is immediately marked `paid` and returns an error indicating no payment is required.

2. **Stale Order Invalidation**:
   - If an open `created` payment row exists in the database but its amount does not match the current `balancePaise` (e.g. after an offline partial payment was recorded), the old order is invalidated:
     - Cancels the stale order in Razorpay (if supported by the API).
     - Marks the existing payment row `cancelled`.
3. **Order Reuse or Creation**:
   - If an existing `created` payment row matches the current `balancePaise` exactly, it is reused.
   - Otherwise, an atomic order is created via Razorpay Orders API with receipt `inv_<shortId>` and inserted into the `payments` table with status `created`.

---

## Verification & Settlement

Settlement occurs through two independent, concurrent channels:
1. **Client Callback**: The Razorpay checkout modal completes in the customer's browser, submitting `razorpay_payment_id`, `razorpay_order_id`, and `razorpay_signature` to `verifyInvoicePayment`.
2. **Server Webhook**: Razorpay posts a `payment.captured` or `order.paid` event to `/api/razorpay/webhook`.

### Concurrency Serialization
Because client callbacks and webhook notifications frequently arrive within milliseconds of each other, LeadFlow serializes settlement writes directly in Postgres:
- **Atomic Conditional Capture (`settleRazorpayPayment`)**: Updates the payment row with `WHERE razorpay_order_id = $1 AND status IN ('created', 'failed', 'cancelled') RETURNING *`. Whichever channel (browser verify or webhook) lands first transitions the row to `captured`; the second matches 0 rows and returns `{ settled: false }` as a safe no-op.
- **Transactional Batch Locking (`markPaid`)**: Offline payment recording executes `db.batch([lockInvoice(invoice.id), insertOfflinePaymentIfCovered(...)])`. `drizzle-orm/neon-http` sends the batch in a single HTTP transaction (`BEGIN … COMMIT`), where `SELECT … FOR UPDATE` on the parent `invoices` row serializes concurrent offline writes before the conditional `INSERT INTO payments … SELECT` checks the remaining balance.
- **Overpayment Detection**:
  - If a customer completes a stale Razorpay checkout modal after an offline partial payment was recorded, `settleRazorpayPayment` records the captured payment, logs an `overpaid` activity entry, and notifies the team to refund the excess.
- **Invoice Paid Flipping**:
  - When the sum of all `captured` payments satisfies `invoice.total`, `markInvoicePaidIfSettled` atomically updates `invoices.status = 'paid'` and records `paidAt`.

---

## Offline Payments (`markPaid`)

Business owners can manually record offline payments (cash, cheque, bank transfer, card, UPI):
- **Access**: Restricted to `owner` via `requireOwner()` / `can.recordPayments`.
- **Validation**:
  - The payment amount is validated to ensure it does not exceed the remaining unpaid balance.
  - The insertion runs through `lockInvoice` + `insertOfflinePaymentIfCovered` in `lib/payment-settlement.ts` inside `db.batch([...])`, preventing race conditions between concurrent offline entries.
- **Auto-settlement**: Cancels any open Razorpay orders on the invoice (`cancelOpenOrders`) and, if the recorded payment clears the invoice balance, transitions the invoice status to `paid`.

---

## Refunds & Invoice Reopening

When an owner refunds a captured payment via `refundPayment` (or when a full refund webhook arrives via `recordRazorpayRefund`):
- **Status Change**: The specific payment row transitions from `captured` to `refunded`.
- **Balance Recalculation**: The database recalculates the remaining captured total:
  $$\text{remainingPaid} = \sum \text{captured payments (excluding refunded)}$$
- **Invoice Reopening**:
  - If `remainingPaid < invoice.total`, `reopenInvoiceIfUnderpaid` reopens the invoice:
  - If `dueDate < today`, status moves to `overdue`.
  - Otherwise, status transitions back to `sent`.
- **Audit Log**: An activity entry is recorded in `activity_logs` detailing the refund and the resulting invoice state transition.
