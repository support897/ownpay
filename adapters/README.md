# Banks (adapters)
Your gateway owns the checkout, rules, subscriptions, dashboard and store connections. A bank adapter is the one small plug that moves card money.
- No `BANK` set: built-in test mode, no real money.
- `BANK=stripe`: adapters/stripe.js (written, tested against a stand-in).
- Any other bank: copy `template.js` to `adapters/<name>.js`, fill in 5 functions from that bank's docs, start with `BANK=<name>`, point the bank's webhook to `YOUR_ADDRESS/bank/webhook`.
Rules for an adapter: use the bank's hosted card page (no card numbers on your server), verify the webhook signature, return one simple event (see template.js). To prove it works, copy `test-stripe.js`, swap the stand-in bank, run it.
Not written yet, needs that bank's keys and docs: Adyen, Worldpay, Checkout.com, a local bank.
