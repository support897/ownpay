# Velour (TEST MODE)

Open `/login` with your admin key. Add a store under **Connect a store**, copy the keys, follow the steps on that page.
Start: `ADMIN_KEY=choose-a-long-secret BASE_URL=https://your-address node server.js`  or  `docker build -t velour . && docker run -p 3000:3000 -e ADMIN_KEY=... velour`

Run: `node server.js` (prints ADMIN_KEY). Needs only Node.
1. Make a store key: POST /v1/merchants?admin=ADMIN_KEY  {"name":"My Store"}  -> api key + webhook secret
2. WooCommerce: zip woocommerce-plugin/, install, enable Velour, paste gateway URL, key, secret.
3. Dashboard: /dashboard?key=ADMIN_KEY (list, refund).
Going live: put a real bank/acquirer in acquirer.js, use their hosted card fields (so you never store card numbers), host on HTTPS.
Shopify: offsite payments app, same /v1/sessions flow (next step).

## Subscriptions (added)
Create: POST /v1/sessions {amount,currency,order_id,mode:"subscription",interval:"day|week|month|year",webhook_url,return_url}
Buyer pays on the checkout page. First charge is immediate, card is saved as a token (last4 only), renewals charge automatically.
Failed renewal: retry (3 days apart), 3 failures -> canceled. Webhooks (signed, x-signature HMAC-SHA256): payment.paid, payment.failed, invoice.paid, invoice.failed, subscription.canceled.
List: GET /v1/subscriptions   Cancel: POST /v1/subscriptions/:id/cancel   (Bearer API key)
Test: `node test.js` (18 checks). Env: TICK_MS (billing check, default 60s), RETRY_MS.

## WooCommerce (tested in real WooCommerce 7.x + WordPress)
Install woocommerce-plugin/ as a plugin. Settings: Gateway URL (public), API URL (optional, server-to-server), API key, webhook secret.
Product > General > "Velour subscription" = Daily/Weekly/Monthly/Yearly makes it a subscription. Renewals create a new paid order automatically.

## Shopify (tested against a stand-in Shopify only)
shopify-app/app.js + extensions/velour/shopify.extension.toml. Run `node shopify-app/test.js` (13 checks).
NOT yet run on a real Shopify store: needs (1) Shopify Partners account + dev store, (2) Payments Platform approval for a public app, (3) OAuth install to save the shop token in tokens.json.

## Stripe as the bank pipe (tested against a stand-in Stripe, not a real key yet)
1. In Stripe (test mode first) copy the secret key `sk_test_...`.
2. Stripe > Developers > Webhooks > add endpoint `YOUR_ADDRESS/bank/webhook`, events: checkout.session.completed, checkout.session.expired, invoice.paid, invoice.payment_failed, customer.subscription.deleted, charge.refunded. Copy its `whsec_...`.
3. Start with `BANK=stripe STRIPE_KEY=sk_test_... STRIPE_WHSEC=whsec_... node server.js`.
Buyers then pay on Stripe's own page: cards, Apple Pay, Google Pay, Link show up by themselves, and card numbers never touch your server. Stripe runs renewals; your stores still get the same signed messages. Refund and cancel in your dashboard go to Stripe. Test: `node test-stripe.js`.
Apple Pay on your own domain needs domain checking in Stripe (Settings > Payment methods > Apple Pay).

## Accounts, teams and the live site (v2)
Anyone can create an account at /signup. Each account is its own workspace: its own stores, keys, payments and subscriptions. Nothing is shared between accounts (tested).
Roles: owner (everything), admin (stores, refunds, invites), viewer (look only). Invite people on the Team tab with a link that only works for their email.
Storage: Cloudflare D1 (set CF_TOKEN, CF_ACCOUNT, CF_D1_ID) or a local file. Deploy: Vercel (api/index.js + vercel.json; daily cron at /api/cron needs CRON_SECRET).
Tests: `node test.js` (43), `node test-stripe.js` (16), `node shopify-app/test.js` (13), `node live-smoke.js https://your-site` (12).

## v3: extras, no hard-coded test mode
- **Bank in 3 clicks**: Dashboard, Bank. Pick bank, paste secret key, Connect. Velour checks the key and creates the bank webhook itself (`/bank/webhook/<account id>`). Keys are saved AES-GCM encrypted per account (`ENC_KEY` env var).
- **Honest status**: no bank = "practice only"; test keys = "practice keys"; live keys = real payments.
- **Customers**: built automatically from payments, detail page, CSV export.
- **Tax**: 46 countries built in, exclusive or inclusive, per-store overrides (`US-CA=7.25`).
- **Fraud rules**: blocked countries, amount limits, attempt velocity, card-testing detection, throwaway emails. Rules, not machine learning.
- **Currencies**: every currency the runtime knows (162), correct decimals (JPY, KWD).
- **Payment links**: `/l/<id>`, one-time or repeating.
- Add a bank: copy `adapters/template.js`, fill from the bank's docs, register in `adapters/index.js`.
- Tests: `node test.js` (43), `node test-stripe.js` (22), `node test-extras.js` (41), `cd shopify-app && node test.js` (13).

## v4
- **Any bank**: Bank tab has three ways: Stripe (one click), any bank with a web API (a form, no code, `adapters/custom.js`), and bank transfer / PayID (`adapters/manual.js`, works with every bank, no approval).
- Public progress page at `/status`.
- Free: Velour adds no fees.
- Tests: `node test-banks.js` (25).
- Fixed: a payment tied to a bank can no longer be marked paid with a practice card.

## v5: Shopify through a custom app (no Shopify approval)
- Dashboard, Stores, Connect Shopify: paste shop address, Admin API token and API secret. Velour checks them and registers the `orders/create` webhook itself.
- Order flow: Shopify manual payment method -> order webhook (HMAC-checked with that store's own secret) -> Velour pay link (also written on the order) -> customer finds order at `/s/<storeId>` with order number + email -> pays through the account's bank -> Velour calls `orderMarkAsPaid`. Failed calls retry.
- Safety: no bank connected = no practice payment is ever created for a real order. One account's secret can't touch another's store.
- Test: `node test-shopify-bridge.js` (24).
- `shopify-app/` (native offsite payments app) is parked until Shopify invites us.

## v6: several gateways, NMI, cascade, order-value rules
- Up to 5 gateways per account (Bank tab). Order = priority. Pause or remove any. First gateway keeps `/bank/webhook/<acct>`; others use `/bank/webhook/<acct>/<id>`.
- Cascade: if a gateway errors when starting, the next one starts at once. If a gateway declines, the customer's next visit to the payment page moves to the next gateway (they type the card again).
- Rules by order value and currency pick the gateway list. No rule fits: the priority list is used.
- NMI connector (`adapters/nmi.js`): Three Step Redirect, card goes browser to NMI. Refunds. Subscriptions save the card in NMI's Customer Vault and Velour's scheduler renews it. Tested against a stand-in; the vault element is unverified against real NMI.
- Not built: TagadaPay (no self-serve API), cross-gateway network tokens (needs PCI or a token provider), traffic percentage split.
- Test: `node test-orchestrator.js`.
- Percentage split: give gateways a share (%) in the Bank tab; used when no value rule fits.

## v7: TagadaPay connector
- `adapters/tagada.js` uses TagadaPay's Commerce API (V2): browser tokenizes the card with TagadaPay's own SDK (bundled in `tagada-bundle.js`, served at `/tagada.js`), the server calls `/payment-instruments/create-from-token` then `/payments/process`. 3DS redirect handled, refunds via `/payments/refund`, renewals charge the saved card (`initiatedBy:merchant`).
- Owner pastes API key + store ID (app.tagada.io, Settings, Access Tokens). Tested against a stand-in; needs a real TagadaPay account to confirm. A store needs an active payment flow with processors before it can charge real money.
- Rebuild the bundle: see `scratch` notes: esbuild of `@tagadapay/core-js/core` Tokenizer exposing `window.TagadaTokenize(card, env)`.
- Test: `node test-tagada.js`.
