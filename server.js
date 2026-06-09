const path = require("node:path");
const express = require("express");
const Stripe = require("stripe");
require("dotenv").config();

const app = express();
const port = Number(process.env.PORT) || 4242;
const appUrl = process.env.APP_URL || `http://localhost:${port}`;
const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null;

const RATE_CENTS = 42500;
const CLEANING_FEE_CENTS = 14500;
const TAX_RATE = 0.1025;
const MINIMUM_NIGHTS = 2;
const MAXIMUM_GUESTS = 6;

function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateValue(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().split("T")[0];
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function unavailableDates() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const blocked = new Set();
  [[5, 8], [27, 30], [43, 47]].forEach(([start, end]) => {
    for (let offset = start; offset <= end; offset += 1) {
      blocked.add(toDateValue(addDays(today, offset)));
    }
  });
  return blocked;
}

function validateBooking({ checkin, checkout, guests }) {
  const arrival = parseDate(checkin);
  const departure = parseDate(checkout);
  const guestCount = Number(guests);
  if (!arrival || !departure) throw new Error("Choose valid check-in and check-out dates.");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (arrival < today) throw new Error("Check-in must be today or later.");
  if (arrival > addDays(today, 365)) throw new Error("Bookings are available up to one year ahead.");

  const nights = Math.round((departure - arrival) / 86400000);
  if (nights < MINIMUM_NIGHTS) throw new Error("The cabin has a two-night minimum.");
  if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > MAXIMUM_GUESTS) {
    throw new Error("Choose between 1 and 6 guests.");
  }

  const blocked = unavailableDates();
  for (let offset = 0; offset < nights; offset += 1) {
    if (blocked.has(toDateValue(addDays(arrival, offset)))) {
      throw new Error("Those dates are no longer available.");
    }
  }

  const lodgingCents = nights * RATE_CENTS;
  const taxCents = Math.round((lodgingCents + CLEANING_FEE_CENTS) * TAX_RATE);
  return {
    nights,
    guests: guestCount,
    lodgingCents,
    cleaningCents: CLEANING_FEE_CENTS,
    taxCents,
    totalCents: lodgingCents + CLEANING_FEE_CENTS + taxCents,
  };
}

async function recordBookingState(type, session) {
  // Production integration point: persist the booking, update the availability
  // calendar, and send confirmation or payment-failure notifications here.
  console.log("Stripe booking event", {
    type,
    sessionId: session.id,
    paymentStatus: session.payment_status,
    checkin: session.metadata?.checkin,
    checkout: session.metadata?.checkout,
  });
}

app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (request, response) => {
    if (!stripe || !webhookSecret) {
      return response.status(503).send("Stripe webhook is not configured.");
    }

    let event;
    try {
      event = stripe.webhooks.constructEvent(
        request.body,
        request.headers["stripe-signature"],
        webhookSecret,
      );
    } catch (error) {
      return response.status(400).send(`Webhook signature failed: ${error.message}`);
    }

    const trackedEvents = new Set([
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "checkout.session.async_payment_failed",
      "checkout.session.expired",
    ]);
    if (trackedEvents.has(event.type)) {
      await recordBookingState(event.type, event.data.object);
    }
    return response.json({ received: true });
  },
);

app.use(express.json({ limit: "20kb" }));

app.post("/api/create-checkout-session", async (request, response) => {
  if (!stripe) {
    return response.status(503).json({
      error: "Stripe is not configured. Add STRIPE_SECRET_KEY to .env.",
    });
  }

  try {
    const { checkin, checkout, guests, email } = request.body;
    const booking = validateBooking({ checkin, checkout, guests });
    if (typeof email !== "string" || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter a valid email address.");
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card", "us_bank_account"],
      customer_email: email,
      customer_creation: "always",
      billing_address_collection: "auto",
      submit_type: "book",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `Pine & Peak cabin · ${booking.nights} nights`,
              description: `${checkin} to ${checkout} · ${booking.guests} guests`,
            },
            unit_amount: RATE_CENTS,
          },
          quantity: booking.nights,
        },
        {
          price_data: {
            currency: "usd",
            product_data: { name: "Cleaning fee" },
            unit_amount: booking.cleaningCents,
          },
          quantity: 1,
        },
        {
          price_data: {
            currency: "usd",
            product_data: { name: "Lodging taxes" },
            unit_amount: booking.taxCents,
          },
          quantity: 1,
        },
      ],
      metadata: {
        property: "pine-and-peak",
        checkin,
        checkout,
        guests: String(booking.guests),
        nights: String(booking.nights),
      },
      payment_intent_data: {
        metadata: {
          property: "pine-and-peak",
          checkin,
          checkout,
        },
      },
      success_url: `${appUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}#book`,
      cancel_url: `${appUrl}/?checkout=cancelled#book`,
    });

    return response.json({ url: session.url });
  } catch (error) {
    console.error("Unable to create Checkout Session", error);
    return response.status(400).json({ error: error.message });
  }
});

app.get("/api/checkout-session/:id", async (request, response) => {
  if (!stripe) return response.status(503).json({ error: "Stripe is not configured." });
  if (!request.params.id.startsWith("cs_")) {
    return response.status(400).json({ error: "Invalid Checkout Session." });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(request.params.id);
    if (session.metadata?.property !== "pine-and-peak") {
      return response.status(404).json({ error: "Checkout Session not found." });
    }
    return response.json({
      status: session.status,
      paymentStatus: session.payment_status,
      email: session.customer_details?.email || session.customer_email,
      checkin: session.metadata?.checkin,
      checkout: session.metadata?.checkout,
    });
  } catch (error) {
    return response.status(400).json({ error: "Unable to retrieve Checkout Session." });
  }
});

app.use("/assets", express.static(path.join(__dirname, "assets"), {
  fallthrough: false,
  immutable: true,
  maxAge: "7d",
}));
app.get(["/", "/index.html"], (request, response) => {
  response.sendFile(path.join(__dirname, "index.html"));
});
app.get("/styles.css", (request, response) => {
  response.sendFile(path.join(__dirname, "styles.css"));
});
app.get("/script.js", (request, response) => {
  response.sendFile(path.join(__dirname, "script.js"));
});
app.listen(port, () => {
  console.log(`Pine & Peak is running at ${appUrl}`);
  if (!stripe) console.log("Stripe is disabled until STRIPE_SECRET_KEY is configured.");
});
