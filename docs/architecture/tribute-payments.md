# Tribute, the second way to pay

Click takes cards from Uzbekistan. Tribute (tribute.tg) takes cards from other countries and stands beside Click on `/checkout`. Click is unchanged.

## How a payment becomes access
1. `/checkout` asks `GET /functions/v1/tspay/tribute/checkout?plan_id=…`. The Tribute box appears only when the plan has an active row in `tribute_products` and `TRIBUTE_API_KEY` is set.
2. The buyer pays on Tribute, signed in with their Schood e-mail or from the Telegram account connected to Schood. Tribute accepts no order number from us, so that is how a payment finds its owner.
3. Tribute calls `POST /functions/v1/tspay/tribute/webhook`. The signature (`trbt-signature`, HMAC-SHA256 of the body with the API key) is checked before anything is read.
4. `tribute_record` writes the payment and switches the plan on in one transaction. The same payment repeated changes nothing.
5. `/checkout` asks again every few seconds and moves the buyer on.

A payment nobody can be matched to stays in `tribute_purchases` with `state = 'waiting'`; `waiting_for` says why: `account` (settles by itself once the buyer connects that Telegram and opens the checkout), `product` (the product has no row yet) or `review` (a person must look).

The code lives in the retired `tspay` function because the project is at its limit of 100 Edge Functions.

## Adding a plan
1. In Telegram, send @tribute the product's description and choose "Create product". Set the price and allow cards.
2. When Tribute has approved it, add the row (amount in cents or kopecks):
   `insert into tribute_products (product_id, plan_id, amount, currency, web_link, is_active) values (…, true);`
3. Price in `tribute_products` is only what the page shows. Tribute charges its own price, so change both.

Sold here: exam and English products, Noeos and Kleon (`tribute_sellable` is the list). Tribute's highest price is €1,000, so Kleon Network for a year is not. Not sold here: centre and teaching plans (they need an owner's rights and more than an entitlement) and Schood AI (it gives access only for the sources in `GRANTING_SOURCES`).

## Prices
A Tribute price is the so'm price at the Central Bank's rate, divided by 0.9 and rounded up to the cent, so that after Tribute's 10% the so'm price is left. Set on 2026-12-23 at 12,900.90 so'm for one euro. When the rate moves by more than a few percent, set them again in Tribute and in `tribute_products`. A bank's own fees on payouts are not counted.

## Money
Amounts are in the smallest unit (299 = 2.99) and `payments.metadata.amount_unit` is `minor`. The admin dashboard counts these payments but leaves them out of the so'm revenue. Coupons, credit and referrals do not apply. A refund made in Tribute takes back only the days that payment gave.

## Switching it off
One plan: `update tribute_products set is_active = false where …`. All of it: remove the secret `TRIBUTE_API_KEY`; note that payments already under way are then refused with 503, and Tribute retries them for about a day.

## What people are told
Checkout and the pricing page name both ways to pay. @schoodonlinebot answers `/pay` with the same facts and links to the website; it sells nothing itself. Say only what can be checked: Tribute has Telegram's verified badge, and Schood never receives card details. No promises about safety on Tribute's behalf.

Tribute's guide says buyers pay a service fee on top of our price, smaller for larger amounts (wiki.tribute.tg, Fees). Checkout says so. The exact fee has not been seen yet.

## Other services on the same Tribute account
Tribute calls one address per account, and it is Schood's. Payments for another service (first: the Afterhours bot, @blicko_bot) wait in a mailbox:
1. The webhook checks the signature as always. If the product is listed in `tribute_mailbox_products`, the event is stored word for word in `tribute_mailbox_events` and Schood does nothing else with it. A product in `tribute_products` always stays with Schood.
2. The service asks `POST /functions/v1/tspay/tribute/outbox` with `Authorization: Bearer <its key>` and `{"done":[ids it has dealt with]}`. It gets up to 50 events, oldest first: `{"events":[{"id":1,"body":"<the exact text Tribute sent>"}]}`. An event comes again until its id is in `done`.
3. Only the SHA-256 of the key is stored. Collected events are erased after 30 days.

Adding a service: insert its name and fingerprint into `tribute_mailboxes`, then its product numbers into `tribute_mailbox_products`, both before anything is on sale. Switch off with `update tribute_mailboxes set is_active = false`; its events are still stored.

Release order: the migration first, then the function. The new function without the tables answers 500 to every payment, Schood's too.
