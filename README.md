# Pine & Peak Cabin Booking

A responsive cabin booking website with a photo gallery, date and guest
selection, live price calculation, and Stripe-hosted card/ACH checkout.

## Run locally

1. Install dependencies:

```sh
npm install
```

2. Copy `.env.example` to `.env` and add Stripe test credentials.

3. Start the site:

```sh
npm start
```

Then visit `http://localhost:4242`.

## Stripe setup

The server creates Checkout Sessions and independently recalculates the booking
price and validates availability. Never trust amounts sent by the browser.

Enable both **Cards** and **ACH Direct Debit** in Stripe's payment method
settings. For local webhook testing:

```sh
stripe listen --forward-to localhost:4242/api/stripe/webhook
```

Copy the resulting `whsec_...` value into `STRIPE_WEBHOOK_SECRET`.

The webhook handles:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`

Replace `recordBookingState()` in `server.js` with durable database writes,
calendar blocking, and confirmation/failure notifications before launch.
