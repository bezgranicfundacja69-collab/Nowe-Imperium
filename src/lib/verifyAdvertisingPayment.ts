import Stripe from 'stripe';
const plans = new Map([
 ['plink_1UrYPoGuoKf3gjGNy5x5KwYF', {amount:2000, mode:'payment'}],
 ['plink_1UrYQWGuoKf3gjGNPr3KpOBn', {amount:4900, mode:'subscription'}],
 ['plink_1UrYQfGuoKf3gjGN3j6KlDpy', {amount:9900, mode:'subscription'}],
]);
// Server only. Pass original raw request body, never parsed JSON.
export function verifyAdvertisingPayment(stripe: Stripe, raw: Buffer, signature: string, secret: string) {
 if (!secret.startsWith('whsec_')) throw new Error('Missing webhook secret');
 const event = stripe.webhooks.constructEvent(raw, signature, secret);
 if (event.livemode) throw new Error('Live events are disabled');
 if (!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)) return null;
 const session = event.data.object as Stripe.Checkout.Session;
 const link = typeof session.payment_link === 'string' ? session.payment_link : session.payment_link?.id;
 const plan = link ? plans.get(link) : undefined;
 if (!plan || session.livemode || session.payment_status !== 'paid' || session.currency !== 'pln' || session.amount_total !== plan.amount || session.mode !== plan.mode) return null;
 // Persist atomically using session.id as unique key before acknowledging.
 // Do not grant entitlements until ownership and durable storage are implemented.
 return {eventId:event.id, sessionId:session.id, paymentLink:link, amount:plan.amount, currency:'pln', test:true};
}
