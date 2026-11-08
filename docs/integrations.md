# External Integrations

LeadFlow integrates with multiple external providers for payments, messaging, email, media storage, and AI. All integrations are designed to fail gracefully if unconfigured or partially configured.

---

## 1. Razorpay (Online Payments)

Razorpay powers online invoice settlement for customers via standard checkout and webhooks.

### Endpoints
- **Public Invoice Checkout** (for `/site/i/[token]`, rate-limited per IP):
  - `POST /api/site/invoices/[token]/order`
  - `POST /api/site/invoices/[token]/verify`
- **Customer Portal Checkout** (authenticated):
  - `POST /api/razorpay/order`
  - `POST /api/razorpay/verify`
- **Webhook**: `POST /api/razorpay/webhook`

### Configuration
| Environment Variable | Description |
|---|---|
| `RAZORPAY_KEY_ID` | Razorpay API key ID (e.g. `rzp_test_...` or `rzp_live_...`) |
| `RAZORPAY_KEY_SECRET` | Razorpay API key secret |
| `RAZORPAY_WEBHOOK_SECRET` | Secret configured in the Razorpay Webhook Dashboard |

> [!NOTE]
> `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are paired; `lib/env.ts` enforces that both or neither must be set.

### Subscribed Events
In your Razorpay Dashboard (Settings > Webhooks), subscribe to:
- `payment.captured`
- `order.paid`

### Local Testing
1. Expose your local port 3000 using a tunnel:
   ```bash
   ngrok http 3000
   # Or using Cloudflare tunnel:
   cloudflared tunnel --url http://localhost:3000
   ```
2. In the Razorpay Dashboard, set the Webhook URL to:
   `https://<your-tunnel-subdomain>/api/razorpay/webhook`
3. Enter your `RAZORPAY_WEBHOOK_SECRET`.
4. Trigger test events from the Razorpay Webhooks dashboard.

### Idempotency & Failure Handling
- Webhook signatures are validated using HMAC-SHA256 over the raw request body with `x-razorpay-signature`.
- Processing is wrapped with `runOnce("razorpay", eventId, eventType, payload, handler)` in `lib/webhooks/idempotency.ts`.
- If an event has already been processed or is currently running, duplicate deliveries return HTTP 200 immediately.
- If handler execution throws an error, the error is recorded on the webhook event record, and the route returns an HTTP 500 so Razorpay retries the delivery.

---

## 2. Meta WhatsApp Cloud API (Omni-channel Messaging)

Meta WhatsApp Cloud API enables two-way messaging with leads and customers directly from the LeadFlow inbox.

### Endpoints
- **Webhook Verification & Receiver**: `GET /api/webhooks/whatsapp` & `POST /api/webhooks/whatsapp`

### Configuration
| Environment Variable | Description |
|---|---|
| `WHATSAPP_PHONE_NUMBER_ID` | Business Phone Number ID from Meta App Dashboard |
| `WHATSAPP_ACCESS_TOKEN` | System user permanent access token with `whatsapp_business_messaging` |
| `WHATSAPP_APP_SECRET` | Meta App Secret for validating HMAC signatures |
| `WHATSAPP_VERIFY_TOKEN` | Custom token chosen by you to verify webhook setup with Meta |
| `WHATSAPP_API_VERSION` | Graph API version (default: `v23.0`) |

### Subscribed Fields
Under Meta App Dashboard > WhatsApp > Configuration > Webhook:
- Subscribe to the `messages` field.

### Verification & Ingestion Flow
1. **Verification (`GET`)**: Meta tests endpoint ownership by sending `hub.mode=subscribe`, `hub.verify_token`, and `hub.challenge`. The route returns `hub.challenge` if the verify token matches `WHATSAPP_VERIFY_TOKEN`.
2. **Inbound Messages (`POST`)**:
   - Meta sends payload with header `x-hub-signature-256`.
   - The route verifies `sha256(rawBody, WHATSAPP_APP_SECRET)`.
   - Message text, sender phone, and metadata are processed through `lib/channels/whatsapp.ts` and `lib/inbox/ingest.ts`.
   - Customer matching links inbound messages to existing customers or creates new customer/lead records.
   - Failures during processing record the error to `webhook_events` for auditability and recovery.

---

## 3. Resend (Email Delivery & Inbound Ingestion)

Resend handles outbound transactional email (quotes, invoices, booking confirmations, appointment reminders, and receipts) and inbound email replies.

### Endpoints
- **Inbound Webhook**: `POST /api/webhooks/email`

### Configuration
| Environment Variable | Description |
|---|---|
| `RESEND_API_KEY` | Resend API key (`re_...`) |
| `EMAIL_FROM` | Sender address on your verified domain (e.g. `LeadFlow <notifications@yourdomain.com>`) |
| `EMAIL_REPLY_TO` | Reply-to address (e.g. `inbox@yourdomain.com`) |
| `INBOUND_EMAIL_DOMAIN` | Domain configured for Resend Inbound Webhooks |
| `RESEND_WEBHOOK_SECRET` | Svix signing secret from Resend Webhooks dashboard (`whsec_...`) |

### Inbound Threading
- When a customer replies to an invoice, quote, or reminder email, Resend posts to `/api/webhooks/email`.
- The webhook verifies Svix signature headers (`svix-id`, `svix-timestamp`, `svix-signature`).
- `lib/inbox/ingest.ts` parses `In-Reply-To` and `References` headers to thread the reply into the customer's conversation in the dashboard inbox.

---

## 4. Cloudinary (File & Document Uploads)

Cloudinary stores customer documents, quote attachments, and invoice PDFs.

### Endpoints
- **Staff/Owner Upload Signer**: `POST /api/upload` (Protected by `authorizeApi("owner", "staff")` or customer portal session for customer folders)
- **Public Quote Attachment Signer**: `POST /api/site/upload` (Rate-limited per IP for public quote requests)

### Configuration
| Environment Variable | Description |
|---|---|
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `NEXT_PUBLIC_CLOUDINARY_API_KEY` | Cloudinary API Key |
| `CLOUDINARY_API_SECRET` | Cloudinary API Secret |

### Upload Security
- Direct uploads are signed server-side via `signUpload()` in `lib/cloudinary.ts`.
- Inbound uploaded URLs are verified by `isTrustedUpload(url, publicId, requiredFolderPrefix)` and `isTrustedUploadUrl(url, requiredFolderPrefix)` in `lib/uploads.ts`. When `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` is configured, only asset URLs belonging strictly to that account cloud and folder prefix are accepted.

---

## 5. OpenAI / Vercel AI SDK (Enquiry Intelligence)

Powers lead summarization, suggested replies, and draft follow-ups.

### Endpoints
- `POST /api/ai/summarize`
- `POST /api/ai/suggest-reply`
- `POST /api/ai/draft-email`

### Configuration
| Environment Variable | Description |
|---|---|
| `OPENAI_API_KEY` | OpenAI API key |
| `OPENAI_MODEL` | Model to use (default: `gpt-4o-mini`) |

### Route Hardening
- **Authentication**: All AI routes call `authorizeApi("owner", "staff")`.
- **Rate Limiting**: Protected by sliding-window limiter `checkRateLimit("ai:<userId>", 10, 60000)` (max 10 requests per minute per user).
- **Size Bounds**: Payloads are clamped to bounded character limits (`MAX_PROMPT_CHARS = 2000`, `MAX_NOTES_CHARS = 1000`) to prevent prompt stuffing or unexpected token usage.
- **Prompt Sanitization**: System instructions sanitize inputs to discard delimiter injection attempts.

---

## 6. Cloudflare Turnstile (Bot Protection)

Protects public storefront forms (booking requests, quote requests, tracker lookups) against bot abuse.

### Configuration
| Environment Variable | Description |
|---|---|
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile public widget site key |
| `TURNSTILE_SECRET_KEY` | Turnstile secret key |

If `TURNSTILE_SECRET_KEY` is not provided, form submissions bypass the verification step seamlessly during development.
