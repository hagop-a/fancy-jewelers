import type Stripe from "stripe";
import { links } from "@/lib/server/links";
import { failed, settle, stripe } from "@/lib/server/payments";

/**
 * Stripe calls this when a payment goes through, so Sam hears about it even if the
 * customer closes the page first. If it answers with an error, Stripe tries again.
 */
export async function POST(request: Request) {
  const secret = links.stripeWebhook();
  if (!secret || !links.stripe()) return Response.json({ error: "Payments aren’t set up." }, { status: 503 });

  let event: Stripe.Event;
  try {
    // The signature covers the message exactly as it was sent, so it has to be checked before it is parsed.
    event = await stripe().webhooks.constructEventAsync(await request.text(), request.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return Response.json({ error: "That didn’t come from Stripe." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await settle(event.data.object.id);
        break;
      case "checkout.session.async_payment_failed":
        await failed(event.data.object.id);
        break;
    }
  } catch (error) {
    console.error(`Couldn’t act on ${event.type} (${event.id}):`, error);
    return Response.json({ error: "Try again later." }, { status: 500 });
  }
  return Response.json({ received: true });
}
