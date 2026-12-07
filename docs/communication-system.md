# Communication system

The admin workspace is under /admin/communication. It contains the two main areas:

- **Templates** — Email and WhatsApp template libraries.
- **Email Automation & Follow-ups** — Campaigns, automations, analytics, and sending settings.

Recipients are resolved from the existing lead, student, parent, teacher lead, and mentor records. Campaign launch materializes a recipient ledger, applies consent and suppression checks, renders variables, and queues provider messages. The queue only marks a message sent after Resend returns a provider message ID. Delivery, open, click, bounce, and complaint metrics come from verified Resend webhook events.

## Deployment configuration

Set these values in the server environment. Never expose provider credentials to the browser.

### Email

- **RESEND_API_KEY** — enables email sending.
- **EMAIL_FROM** — default verified sender, optionally RemedialOne &lt;mail@example.com&gt;.
- **RESEND_WEBHOOK_SECRET** — verifies Resend webhook signatures.
- **CRON_SECRET** — authenticates the communication scheduler.
- **UNSUBSCRIBE_SECRET** — signs unsubscribe links. Use a stable, random secret.
- **SUPPORT_EMAIL**, **SUPPORT_NUMBER** — default support variables.
- Optional: **EMAIL_SEND_RATE_PER_SECOND**, **PLATFORM_TIMEZONE**.

Configure Resend to deliver events to /api/webhooks/resend. Opens and clicks are only reported when tracking is enabled in Resend for the sending domain.

vercel.json schedules /api/cron/communication once per minute. Vercel Cron sends the configured CRON_SECRET bearer token. If deploying on another host, call this endpoint every minute with Authorization: Bearer &lt;CRON_SECRET&gt;.

### WhatsApp Cloud API

- **WHATSAPP_ACCESS_TOKEN**
- **WHATSAPP_BUSINESS_ACCOUNT_ID**
- **WHATSAPP_PHONE_NUMBER_ID**
- Optional **WHATSAPP_GRAPH_VERSION**

Templates must be approved by Meta before a WhatsApp send is accepted. Use the template actions to submit and sync approval status.

## Database rollout

Apply the 20261206120000_communication_system Prisma migration before exposing the workspace. Generate the Prisma client as part of the deployment build. Existing CRM records are reused; the communication tables contain only campaign snapshots, message logs, automation execution records, provider events, preferences, and suppressions.

Communication permissions are enforced by the API. Admin roles receive full permissions, counsellors can be granted lead-only campaign access, and teacher-facing roles receive no bulk campaign permissions by default.
