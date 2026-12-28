import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Stripe from "stripe";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Test webhook diagnostic only: never acknowledge an event as fulfilled.
  app.post("/api/stripe/webhook", express.raw({ type: "application/json", limit: "256kb" }), (req, res) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    const key = process.env.STRIPE_SECRET_KEY;
    const signature = req.get("stripe-signature");
    if (!secret || !key?.startsWith("sk_test_")) return res.sendStatus(503);
    if (!signature || !Buffer.isBuffer(req.body)) return res.sendStatus(400);
    let event: Stripe.Event;
    try {
      event = new Stripe(key).webhooks.constructEvent(req.body, signature, secret);
    } catch {
      return res.sendStatus(400);
    }
    if (event.livemode) return res.sendStatus(400);
    // Acknowledge unrelated events; keep order and billing events retryable.
    const orderEvents = new Set([
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "checkout.session.async_payment_failed",
      "invoice.paid",
      "invoice.payment_failed",
      "customer.subscription.created",
      "customer.subscription.updated",
      "customer.subscription.deleted",
      "charge.refunded",
      "charge.dispute.created"
    ]);
    if (!orderEvents.has(event.type)) return res.sendStatus(200);
    // Retry until durable, idempotent order persistence is configured.
    return res.status(503).json({ error: "Order persistence not configured" });
  });

  app.use(express.json());

  // Stripe Setup
  let stripe: Stripe | null = null;
  const getStripe = () => {
    if (!stripe) {
      const key = process.env.STRIPE_SECRET_KEY;
      if (!key?.startsWith('sk_test_')) {
        throw new Error('Only Stripe test keys are permitted');
      }
      stripe = new Stripe(key);
    }
    return stripe;
  };

  // Disable legacy payment and Connect endpoints until authenticated, server-priced flows exist.
  app.use(["/api/stripe/connect", "/api/create-checkout-session", "/api/create-payment-intent"], (_req, res) => {
    res.status(503).json({ error: "Endpoint disabled pending secure integration" });
  });

  // Connect Onboarding
  app.post("/api/stripe/connect/onboard", async (req, res) => {
    try {
      const { userId, email } = req.body;
      const stripeClient = getStripe();

      // Create a Connect account
      const account = await stripeClient.accounts.create({
        type: 'express',
        email: email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: {
          userId: userId
        }
      });

      // Create an account link for onboarding
      const accountLink = await stripeClient.accountLinks.create({
        account: account.id,
        refresh_url: `${req.headers.origin}/settings?stripe=refresh`,
        return_url: `${req.headers.origin}/settings?stripe=success&account_id=${account.id}`,
        type: 'account_onboarding',
      });

      res.json({ 
        accountId: account.id,
        url: accountLink.url 
      });
    } catch (error: any) {
      console.error('Stripe Connect Error:', error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/stripe/connect/status/:accountId", async (req, res) => {
    try {
      const { accountId } = req.params;
      const stripeClient = getStripe();
      const account = await stripeClient.accounts.retrieve(accountId);
      
      res.json({
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        detailsSubmitted: account.details_submitted
      });
    } catch (error: any) {
      console.error('Stripe Status Error:', error.message);
      res.status(500).json({ error: error.message });
    }
  });

  // Fixed-price advertising checkout; test mode only until production approval.
  app.post("/api/advertising-checkout", async (req, res) => {
    const packages = { basic: 2000, standard: 4900, premium: 9900 } as const;
    const plan = req.body?.plan;
    if (typeof plan !== 'string' || !Object.prototype.hasOwnProperty.call(packages, plan)) {
      return res.status(400).json({ error: 'Nieprawidłowy pakiet' });
    }
    const key = process.env.STRIPE_SECRET_KEY;
    const origin = process.env.APP_PUBLIC_URL;
    if (!key?.startsWith('sk_test_') || !origin) return res.status(503).json({ error: 'Płatności testowe wymagają konfiguracji Stripe i APP_PUBLIC_URL.' });
    try {
      const base = new URL(origin);
      if (base.protocol !== 'https:' && !(base.protocol === 'http:' && base.hostname === 'localhost')) throw new Error('Invalid origin');
      const session = await getStripe().checkout.sessions.create({
        mode: 'payment',
        line_items: [{ price_data: { currency: 'pln', unit_amount: packages[plan as keyof typeof packages], product_data: { name: 'Pakiet reklamowy Nowe Imperium – ' + plan } }, quantity: 1 }],
        metadata: { type: 'advertising', plan },
        success_url: new URL('/?advertising=returned', base).href,
        cancel_url: new URL('/?advertising=canceled', base).href,
      });
      return res.json({ url: session.url });
    } catch { return res.status(500).json({ error: 'Nie udało się rozpocząć płatności.' }); }
  });

  // API Routes
  app.post("/api/create-checkout-session", async (req, res) => {
    try {
      const { items, successUrl, cancelUrl } = req.body;
      const stripeClient = getStripe();

      const session = await stripeClient.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: items.map((item: any) => ({
          price_data: {
            currency: 'pln',
            product_data: {
              name: item.name,
              description: item.description,
            },
            unit_amount: Math.round(item.price * 100),
          },
          quantity: 1,
        })),
        mode: 'payment',
        success_url: successUrl || `${req.headers.origin}/?success=true`,
        cancel_url: cancelUrl || `${req.headers.origin}/?canceled=true`,
      });

      res.json({ id: session.id, url: session.url });
    } catch (error: any) {
      console.error('Stripe Checkout Error:', error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/create-payment-intent", async (req, res) => {
    try {
      const { amount, currency = 'pln', metadata } = req.body;
      
      const stripeClient = getStripe();
      const paymentIntent = await stripeClient.paymentIntents.create({
        amount: Math.round(amount * 100), // convert to cents/grosze
        currency,
        metadata: {
          ...metadata,
          source: 'noweimperium_2026'
        },
        automatic_payment_methods: {
          enabled: true,
        },
      });

      res.json({ clientSecret: paymentIntent.client_secret });
    } catch (error: any) {
      console.error('Stripe Error:', error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", environment: process.env.NODE_ENV });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 noweimperium Server v2026 running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
