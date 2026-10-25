# PayTR and delivery policy

The retail checkout uses PayTR's iFrame API when `PAYMENT_PROVIDER=paytr`.
Wholesale orders retain their existing bank-transfer workflow. Neither flow offers installments.

## Server configuration

Set `PAYTR_MERCHANT_KEY` and `PAYTR_MERCHANT_SALT` as **Cloudflare Worker secrets**.
They are the integration credentials from PayTR's **Destek & Kurulum → Entegrasyon Bilgileri**, not the merchant-panel login password. Never add them to GitHub, frontend configuration or browser storage.

The merchant identifier is `PAYTR_MERCHANT_ID`; it is not a secret.
`PAYMENT_PROVIDER=paytr` is committed in Wrangler. `PAYMENT_MODE` and `SALES_ENABLED` are managed on the deployed Worker and preserved by `keep_vars: true`; absent values fail closed. A code deployment must not accidentally enable payments or reset an approved activation.

1. Set `PAYMENT_MODE=sandbox`; keep `SALES_ENABLED=false` during integration.
2. In PayTR's **Destek & Kurulum → Ayarlar → Bildirim URL Ayarları**, configure:
   `https://gooby-market.nncdecdgc.workers.dev/api/payments/paytr/callback`
3. Complete a PayTR test-card checkout and confirm the merchant panel and Gooby order agree. Test failed payment, repeated callback, and an abandoned checkout as well. Unit tests use mocked provider responses and do not replace this merchant test.
4. Complete PayTR's **Canlı Mod** steps. Check the merchant name and final public sales/privacy pages. Set `MERCHANT_NAME`, `TERMS_URL`, `PRIVACY_URL` and the correct `APP_ORIGIN` on the Worker.
5. After merchant approval and the successful integration test, set `PAYMENT_MODE=live` and `SALES_ENABLED=true`. No code change is required for the mode switch.

Until these steps are complete, real card payments remain disabled. This implementation alone is not proof of PayTR merchant activation.

## Payment flow

- The authenticated API reserves stock and calculates prices, coupon and delivery in PostgreSQL. An idempotency key prevents a retry from creating another order.
- PayTR receives `no_installment=1`, `max_installment=0`, a server-calculated integer kuruş amount, and an HMAC-SHA256 token. Clients cannot override these values. With `no_installment=1`, the API's `max_installment=0` means no separate installment cap, not permission to offer installments.
- `/odeme?order=<order UUID>` displays the PayTR form. Card information goes directly to PayTR. PayTR checkout does not ask for or forward a Turkish identity number.
- `/api/payments/paytr/callback` verifies the HMAC, order association, test/live environment and exact successful-payment amount. Only this signed callback can mark a PayTR order paid. The browser return page never settles a payment.
- Callback success returns exactly `OK`. Failed database persistence is not acknowledged, allowing PayTR to retry. Duplicate terminal notifications cannot restock or fulfil twice. A late successful charge after stock release becomes `refund_pending` for staff review.
- Pending sessions expire through the existing scheduled job. Unknown initialization/network failures remain pending for callback/expiry instead of being retried as a new charge.
- The existing iyzico callback remains available for historical iyzico orders. Reconciliation dispatches by the stored payment correlation, not by whichever provider is currently active.

## Delivery

`public.shop_settings.data.freeOver` is the single shared threshold, in integer kuruş.
The migration sets it to `75000` and increments the settings revision, preserving the existing fee, minimum order and service districts.

Retail uses **product subtotal minus coupon discount**. Wholesale uses its server-calculated tier-price subtotal. At **750.00 TL or more**, delivery is zero. A 749.99 TL net basket still pays the configured delivery fee. The announcement, cart progress, checkout and wholesale page read the same setting. Existing orders keep their historical totals.

## Official protocol references

- https://dev.paytr.com/iframe-api/iframe-api-1-adim
- https://dev.paytr.com/iframe-api/iframe-api-2-adim

## Validation

`pnpm check`, `pnpm test:backend`, `pnpm build:standalone`, and Wrangler dry-run.
Tests cover HMAC tampering, duplicate fields, wrong amount/provider/environment, initialization failure/timeout, callback persistence errors, disabled-sales reconciliation and retail/wholesale delivery boundaries.

`pnpm check:config` validates runtime variables provided through the local environment without printing their values. It selects the correct provider credentials and does not require iyzico keys for PayTR. It is not run during the asset build, because runtime secrets stay in Cloudflare.

The deployment workflow runs `pnpm verify:deployment https://gooby-market.nncdecdgc.workers.dev` after publishing. This uses only public GETs: database health, public configuration/catalog, retail/wholesale/payment/legal routes and the informational payment return. It creates no order, charge, callback or email. Optional `--free-over=75000` checks this release's threshold; `--require-payments` requires configured test/live payments; `--require-live` additionally checks live mode and merchant settings. These checks do not replace a real PayTR sandbox checkout.

Both the static-asset and Worker CSP permit the PayTR iframe and its return to the same origin. Other sites cannot embed the Gooby application.

## Remaining merchant steps / Оставшиеся действия / Kalan işlemler

**Русский.** Код и доставка опубликованы; реальные платежи выключены. После входа в PayTR:
1. Получить `merchant_key` и `merchant_salt` из интеграционных настроек и добавить их в Cloudflare как Secrets `PAYTR_MERCHANT_KEY` и `PAYTR_MERCHANT_SALT`.
2. Указать полный callback URL из раздела Server configuration. Для теста включить `PAYMENT_MODE=sandbox`, сохранив `SALES_ENABLED=false`.
3. Проверить успешную и отклонённую тестовую оплату, отсутствие рассрочки, поступление callback и совпадение суммы/статуса заказа. Не использовать настоящую карту в sandbox.
4. Сверить данные магазина и опубликованные документы с владельцем; заполнить `MERCHANT_NAME`, `TERMS_URL`, `PRIVACY_URL`. После подтверждения магазина в PayTR и теста включить live и продажи.

**Türkçe.** Kod ve 750 TL teslimat eşiği yayında; gerçek kart tahsilatı kapalı. PayTR girişinden sonra:
1. Entegrasyon bölümündeki `merchant_key` ve `merchant_salt` değerlerini Cloudflare'a `PAYTR_MERCHANT_KEY` ve `PAYTR_MERCHANT_SALT` Secret olarak ekleyin.
2. Yukarıdaki tam bildirim URL'sini kaydedin. Deneme için `PAYMENT_MODE=sandbox`, `SALES_ENABLED=false` kullanın.
3. Başarılı/başarısız test ödemesini, taksit bulunmadığını, bildirimin ulaştığını ve sipariş tutarı/durumunun eşleştiğini kontrol edin. Sandbox'ta gerçek kart kullanmayın.
4. Mağaza bilgilerini ve yayımlanan belgeleri mağaza sahibiyle doğrulayın; `MERCHANT_NAME`, `TERMS_URL`, `PRIVACY_URL` ayarlarını tamamlayın. PayTR mağaza onayı ve başarılı testten sonra canlı moda ve satışa geçin.

The current terms and privacy pages are `/kullanim-kosullari/` and `/kvkk-aydinlatma-metni/`. Their availability is checked automatically; that check does not certify their legal adequacy or merchant approval. Wholesale remains a bank-transfer flow.
