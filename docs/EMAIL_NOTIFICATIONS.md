# Gooby: transactional email delivery (preparation)

Current state: code ready, dispatch **disabled** by default. This is not an indication that emails have been delivered.

## SMTP2GO without owning a domain

1. In SMTP2GO, open Sending → Verified Senders → Single sender emails.
2. Register a sender address you control. Confirm the link sent to its mailbox. A restrictive DMARC policy may prevent verification without domain DNS access.
3. Create a new API Key under Sending → API Keys with only /email/send permission. Do **not** put the key in GitHub, docs, HTML, or a browser.
4. On Cloudflare → Workers & Pages → gooby-market → Settings → Variables and Secrets configure:
   - `MAIL_FROM`: the verified address
   - `SMTP2GO_API_KEY`: Cloudflare Secret (SMTP2GO /email/send key)
   - `EMAIL_NOTIFICATIONS_ENABLED`: `true` **only after verification, email acceptance testing, and approval**
5. Deploy via GitHub Actions so the latest mail Worker and migrations run in the same environment. Confirm new Supabase migration exists before enabling.
6. Monitor SMTP2GO Reports → Activity. HTTP 200 / API accepted means accepted by SMTP2GO, not proof of mailbox delivery.

## Presentation-only emails and real marketing campaigns (21 October 2026)

The Gooby SMTP2GO sender is `gooby@albaspace.com.tr`. The address has been verified at the domain level, and the user has received one SMTP2GO test message successfully.

**Demo:** owner-only **/admin → E-posta kampanyaları → Sunum için demo mesajlar**.
Choose one of:
- `order_received`: fixed sample order with **payment pending**.
- `payment_confirmed`: fixed sample order with an apparently paid receipt but explicitly marked **[DEMO]** and **no money was collected**.
- `campaign`: example seasonal promotion, without any actual promo code or sale.

The server sends these messages only to the currently authenticated **owner's confirmed email**, never an arbitrary recipient. No products, prices, inventory, real orders, provider checkout or paid status are modified. They are rate-limited to three test requests per minute in the server-side `gooby_email_test_authorize` RPC.

**Marketing campaigns:** only the separate explicit email permission checkbox in the signed-in customer account records an opt-in. No one is imported from `auth.users` automatically. Subscribed recipients must additionally be verified in the official Turkish **İYS** system before they can receive marketing. The owner can record the official verification reference on `/admin → E-posta kampanyaları` after checking İYS manually. This is **not an automatic İYS integration**. Do not use it without a real current permission and actual evidence.

The campaign editor accepts a subject and message, displays the verified eligible audience count and requires confirmation before launch. An owner-only server RPC caps campaigns to 500 eligible recipients and limits launch attempts. Delivery is queued (10 messages per cron cycle, approx every 5 minutes), and a recipient's current IYS approval and unsubscribe status is checked before every send. Every campaign email includes an unsubscribe link: a GET confirmation screen followed by a POST to revoke future marketing; transactional emails are unaffected.

The production Wrangler config now sets `MARKETING_EMAIL_ENABLED=true`, but delivery is still **eligible-recipient only**, and the new audience has 0 explicitly subscribed and 0 verified recipients. Do not mistake this for permission to email every registered Gooby user. `EMAIL_NOTIFICATIONS_ENABLED=false`, `PAYMENT_MODE=disabled` and `SALES_ENABLED=false` remain in place.

For compliance and future scale: the business must obtain required İYS registration, synchronize consent and opt-outs according to current Turkish rules, monitor SMTP2GO bounces and complaints, and review KVKK notices. The manual reference gate is intended as a temporary limited-volume check, not a substitute for an official İYS integration or legal review. Use suppression and unsubscribe controls; never upload scraped/unsolicited lists.

Official guidance:
- https://ticaret.gov.tr/ic-ticaret/ticari-elektronik-iletiler/ileti-yonetim-sistemi-iys
- https://iys.org.tr/iys/sss

## Test before enabling automatic notifications

The admin owner can send one fixed Turkish test message to their own verified Supabase email from **/admin → Bağlantılar → SMTP2GO · Test e-postası**. No recipient address or message body can be selected in this action. SMTP2GO credentials must be configured but `EMAIL_NOTIFICATIONS_ENABLED` should remain `false`. The API checks the authenticated owner role and enforces a database rate limit of three requests per minute.

After manual GitHub Actions **Deploy Gooby to Cloudflare** from `main`, sign in as the owner and click **Test e-postası gönder** once. The resulting status means SMTP2GO accepted the message, not that it reached Inbox; verify SMTP2GO Reports → Activity and spam folder separately.

Do not copy SMTP2GO API keys into public GitHub, issues, screenshots, or chat. On this deployment `keep_vars: true` preserves the existing Cloudflare secrets and sender address; no extra Wrangler values should be hardcoded.

Mail events are queued transactionally by PostgreSQL:
- `order_received`: new order was created; **never says it was paid**.
- `payment_confirmed`: only after a verified payment is stored as `paid`.
- `order_shipped`: customer-facing status becomes `Yola çıktı`.
- `order_delivered`: status becomes `Teslim edildi`.

The outbox is in `private.email_outbox` with RLS, unique event keys, server-only RPCs and up to 5 attempts. A periodic Cloudflare Worker task processes up to 10 messages per run when enabled. Duplicate webhooks do not add a second queue entry for the same event. If a provider accepts a message and a network/ack failure occurs, delivery may be repeated; provider-level webhook reconciliation is a future improvement. Limit sending to transactional communications until sender verification, suppression handling, and bounce monitoring are confirmed.

### Marketing messages / SMS

**Not enabled.** Customer preference `email` alone is insufficient evidence for compliant mass marketing. Before launching campaigns, implement consent time/source, withdrawal, unsubscribe/suppression, applicable Turkish İYS checks, audience review, and sending limits. Marketing content must never be inserted into order or payment status emails. SMS integration is independent and remains unconfigured.

### Operational defaults

`PAYMENT_MODE=disabled` and `SALES_ENABLED=false` remain unchanged. No actual checkout/payment events occur while sales are disabled. Set `EMAIL_NOTIFICATIONS_ENABLED=false` to immediately stop *new email dispatches* (existing queued events remain in database, to be reviewed before enabling again). Do not accidentally send accumulated messages after a long pause.
