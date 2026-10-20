# Gooby — acceptance and operating notes

Implementation is ready for integration testing; external deployment, SMTP, R2 and merchant sandbox credentials are not provisioned by this code. Do not enable live checkout based only on local tests.

## Automated checks

`pnpm test:backend` runs the original commerce tests, SQL/RLS tests against PGlite and Worker/payment contract tests with mocked provider responses. SQL tests verify:

- anonymous/customer isolation; browser roles denied privileged RPC execution;
- normal customers denied staff mutations;
- server-side price and delivery calculation, rollback on insufficient stock;
- duplicate cart rejection and one reservation per idempotency key;
- first-order coupon protection while another payment is pending;
- token, amount and currency matching;
- approved-payment requirement for fulfilment;
- cancellation/expiry releasing stock once;
- stale inventory edits rejected after reservations;
- late successful payment flagged for refund, not fulfilled;
- account deletion request is recorded, not falsely presented as completed deletion.

Payment tests verify IYZWSv2 HMAC primitives, response signatures, HPP V3 webhook validation, exact decimal conversion, approved redirect hosts and sensitive-field minimization. API tests verify missing sessions, cross-origin writes and unconfigured checkout fail closed.

PGlite serializes local connections. Concurrent requests are exercised, but this is not a true multi-connection PostgreSQL load test. Before launch, repeat competing-checkout tests on the dedicated Supabase project. No browser QA was available in the managed Sites environment; conduct desktop/mobile browser acceptance after deployment.

## Required real-service acceptance

1. Create two verified buyers and one owner. Confirm buyer B cannot retrieve buyer A's addresses, orders or support data; unprivileged `/admin` must show access denial. Direct browser RPC/write attempts must fail.
2. Use a one-item stock balance; submit competing checkouts from two browsers. Exactly one reservation may succeed. Double-click and retry after a network interruption with the same key: one order, one payment session.
3. Confirm sandbox success, declined card, cancelled checkout, abandoned checkout, callback retry, webhook retry and duplicate notifications. Payment signature, token, amount, currency and order ID mismatches must never produce `paid`.
4. Confirm `fraudStatus=0` stays in review. A review order must not progress to preparation. Check that scheduled reconciliation and the webhook are active.
5. Abandon an unpaid order until expiry. Stock must return once. A delayed valid success must become `refund_pending` without fulfilment.
6. Edit a product in another tab during checkout. Saving an old product revision must fail rather than restore outdated stock. Confirm current server price is displayed for renewed consent.
7. Confirm email verification, password reset, logout and account changes on two devices. Set up production SMTP before general signup. Ensure password-reset return URL exactly matches Auth configuration.
8. Upload a photo as catalog staff. Wrong formats, mismatched file signatures and files over 3 MB must fail. Buyers must be denied upload. Confirm media URLs cache correctly.
9. Review genuine product content, prices, delivery coverage, terms and privacy notices with the owner. Do not publish the sample catalogue as shop-approved inventory.
10. Export and restore a backup in an isolated test environment. Store backups outside the free production project. Confirm there are no payment secrets or identity/card details in logs or tables.

## Refunds and account deletion

This release does not send automated refund API calls. Cancelling an order marks a paid or reviewed payment `refund_pending`; an authorized merchant operator performs the actual refund in iyzico and reconciles its references. The UI does not claim the money was refunded. Automatic refund status synchronization is a future integration. Retain payment/transaction references for support.

Deletion requests create both a dedicated record and an admin support ticket. Closing the ticket does not delete the Auth account. An authorized operator must review open orders and retention requirements, then perform the agreed data deletion/anonymization. No legal retention period is hard-coded or assumed.

## Monitoring and bounds

- Each pending checkout reserves stock for 30 minutes. Up to three pending/review orders per customer.
- Scheduled reconciliation every five minutes, at most 20 records per run, rotating by last check. Unknown provider outcomes remain pending for reconciliation; they never become paid from an unverified browser return.
- The catalogue snapshot is bounded at 1,000 products; order history supports pages of 100. Support panel shows the most recent 100 tickets. Large catalogues or high support volume need further pagination/search work.
- Public catalogue cache: 30 seconds. Customer/admin API responses: no-store. Payment totals are always rechecked on the server.
- Read/write auth request volume, Worker CPU, database size, egress and storage should be monitored in their respective dashboards. A successful local build does not establish capacity for 1,000 simultaneous users.
- Realtime subscriptions, Supabase Edge Functions, SMS and marketing mail delivery are not used. Preference flags are stored but do not send messages.
- R2 images are referenced by URL; no binary product photos in PostgreSQL. Deleting a photo from a product does not automatically erase its R2 object. Periodically review unreferenced media before deleting it.
- Audit records retain action type and object ID, not complete payment payloads. No raw card data or buyer identity number is stored. Only provider payment/transaction references needed for reconciliation are persisted.

## Rollback and emergency stop

Set `SALES_ENABLED=false` to stop live checkout. Leave the Worker and provider callbacks running so already-initiated payments can be reconciled. `PAYMENT_MODE` and keys must continue to match existing pending payments; switching keys/environments before they settle prevents verification. Keep test and production in separate deployments/projects for regular ongoing testing.

Roll back Worker code using Cloudflare deployment versions if necessary. Do not reverse the database migration by dropping commerce tables after orders exist. Use forward corrective migrations and verified backups.

## Official protocol references

- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/reference/javascript/auth-getuser
- https://docs.iyzico.com/en/getting-started/preliminaries/authentication/hmacsha256-auth
- https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-initialize
- https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-retrieve
- https://docs.iyzico.com/en/advanced/response-signature-validation
- https://docs.iyzico.com/en/advanced/webhook
- https://docs.iyzico.com/en/advanced/refund-and-cancel
- https://developers.cloudflare.com/workers/static-assets/binding/
