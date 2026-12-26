import "server-only";
import Stripe from "stripe";
import { CATALOG_IS_SAMPLE } from "../catalog";
import { describeItem, eachOf, isTaxed, nameOf, oneLine, totalsFor, type Order, type Placed } from "../order";
import { selling, shop } from "../shop";
import { links, siteUrl } from "./links";
import { tellCustomer, tellShop } from "./orders";

/** Card payments go through Stripe's own page. Card numbers never touch this site. */

/** Real money, Stripe's test cards, or nothing at all: a rehearsal with no Stripe account. */
export type CardMode = "live" | "test" | "practice";

/** How cards can be taken right now, or why they can't be. */
export function cardMode(): { mode: CardMode | null; why?: string } {
  const key = links.stripe();
  if (!key) {
    if (process.env.NODE_ENV !== "production" || links.practice() === "on") return { mode: "practice" };
    return { mode: null, why: "STRIPE_SECRET_KEY is not set." };
  }
  if (/^(sk|rk)_test_/.test(key)) return { mode: "test" };
  if (!/^(sk|rk)_live_/.test(key)) return { mode: null, why: "STRIPE_SECRET_KEY should start with sk_test_ or sk_live_." };
  if (CATALOG_IS_SAMPLE) {
    return { mode: null, why: "The prices in lib/catalog.ts are still samples, so real cards are refused. Set CATALOG_IS_SAMPLE to false once they are real." };
  }
  return { mode: "live" };
}

let client: { key: string; stripe: Stripe } | null = null;
export function stripe(): Stripe {
  const key = links.stripe();
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set.");
  if (client?.key !== key) {
    client = { key, stripe: new Stripe(key, { httpClient: Stripe.createFetchHttpClient(), timeout: 20_000, maxNetworkRetries: 2 }) };
  }
  return client.stripe;
}

/** Stripe keeps a list of tax rates. This finds the shop's, or adds it the first time. */
let taxRate: { key: string; id: Promise<string> } | null = null;
function taxRateId(): Promise<string> {
  const percentage = Math.round(selling.taxRate * 1e6) / 1e4;
  const key = `${links.stripe()} ${percentage}`;
  if (taxRate?.key !== key) {
    const find = async () => {
      const { data } = await stripe().taxRates.list({ active: true, inclusive: false, limit: 100 });
      const found = data.find((rate) => rate.percentage === percentage && rate.state === shop.address.state);
      if (found) return found.id;
      const added = await stripe().taxRates.create({
        display_name: "Sales tax",
        percentage,
        inclusive: false,
        country: "US",
        state: shop.address.state,
      });
      return added.id;
    };
    taxRate = { key, id: find() };
    taxRate.id.catch(() => (taxRate = null));
  }
  return taxRate.id;
}

const SHIPPING = "Insured shipping";

/** Opens a payment page for an order and returns its address. */
export async function startPayment(order: Order, number: string, origin: string): Promise<string> {
  const { contact, address, delivery, items, note } = order;
  const tax = isTaxed(delivery, address?.state) && selling.taxRate > 0 ? [await taxRateId()] : undefined;
  const { shipping } = totalsFor(items, delivery, address?.state);
  // Kept with the payment, so Sam can read the whole order in his Stripe dashboard too.
  const metadata: Record<string, string> = {
    order: number,
    name: contact.name,
    phone: contact.phone,
    delivery,
    ...(address && { address: oneLine(address) }),
    ...(note && { note }),
  };
  items.forEach((item, i) => (metadata[`piece_${i + 1}`] = `${item.quantity} × ${nameOf(item)}: ${describeItem(item)}`.slice(0, 500)));

  const session = await stripe().checkout.sessions.create(
    {
      mode: "payment",
      client_reference_id: number,
      customer_email: contact.email,
      line_items: [
        ...items.map((item) => ({
          quantity: item.quantity,
          tax_rates: tax,
          price_data: {
            currency: "usd",
            unit_amount: eachOf(item),
            product_data: { name: nameOf(item), description: describeItem(item) },
          },
        })),
        // Kept as its own line: Michigan doesn't tax delivery that is charged separately.
        ...(shipping
          ? [{ quantity: 1, price_data: { currency: "usd", unit_amount: shipping, product_data: { name: SHIPPING } } }]
          : []),
      ],
      metadata,
      payment_intent_data: {
        description: `${shop.name} order ${number}`,
        receipt_email: contact.email,
        metadata,
        ...(address && {
          shipping: {
            name: contact.name,
            phone: contact.phone,
            address: {
              line1: address.line1,
              line2: address.line2 || undefined,
              city: address.city,
              state: address.state,
              postal_code: address.zip,
              country: "US",
            },
          },
        }),
      },
      success_url: `${origin}/order?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/checkout`,
    },
    { idempotencyKey: number },
  );
  if (!session.url) throw new Error(`Stripe opened ${session.id} without an address to go to.`);
  return session.url;
}

/** An order as Stripe has it on record. Null if there isn't one, or it was never paid. */
async function onRecord(id: string): Promise<{ placed: Placed; told: boolean; payment: string | null } | null> {
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe().checkout.sessions.retrieve(id, { expand: ["payment_intent"] });
  } catch (error) {
    if (error instanceof Stripe.errors.StripeInvalidRequestError) return null;
    throw error;
  }
  if (session.status !== "complete" || !session.metadata?.order) return null;
  const { data } = await stripe().checkout.sessions.listLineItems(id, { limit: 100, expand: ["data.price.product"] });
  const about = session.metadata;
  const pieces = data.filter((line) => line.description !== SHIPPING);
  const shipping = data.find((line) => line.description === SHIPPING)?.amount_subtotal ?? 0;
  const paid = session.payment_intent && typeof session.payment_intent === "object" ? session.payment_intent : null;
  const detailOf = (line: Stripe.LineItem) => {
    const product = line.price?.product;
    return (product && typeof product === "object" && !product.deleted && product.description) || "";
  };
  return {
    told: paid?.metadata.told === "yes",
    payment: paid?.id ?? null,
    placed: {
      number: about.order,
      payment: session.payment_status === "unpaid" ? "processing" : "paid",
      test: !session.livemode,
      contact: { name: about.name ?? "", phone: about.phone ?? "", email: session.customer_details?.email ?? session.customer_email ?? "" },
      delivery: about.delivery === "ship" ? "ship" : "pickup",
      address: about.address,
      note: about.note ?? "",
      lines: pieces.map((line) => ({
        name: line.description ?? "",
        detail: detailOf(line),
        quantity: line.quantity ?? 1,
        amount: line.amount_subtotal,
      })),
      totals: {
        subtotal: (session.amount_subtotal ?? 0) - shipping,
        shipping,
        tax: session.total_details?.amount_tax ?? 0,
        total: session.amount_total ?? 0,
      },
    },
  };
}

/**
 * Looks up a payment and, the first time it is found paid, tells Sam. Stripe's
 * message and the customer's own confirmation page both call this, so he hears
 * about an order even if one of them never happens, and only once if both do.
 */
export async function settle(id: string): Promise<Placed | null> {
  const record = await onRecord(id);
  if (!record) return null;
  const { placed, told, payment } = record;
  if (placed.payment === "paid" && !told) {
    const sent = await tellShop(placed, siteUrl());
    await tellCustomer(placed, siteUrl());
    if (sent && payment) await stripe().paymentIntents.update(payment, { metadata: { told: "yes" } });
  }
  return placed;
}

/** Bank transfers and the like can fail days later. Sam should know not to wait for the money. */
export async function failed(id: string) {
  const record = await onRecord(id);
  if (record) await tellShop(record.placed, siteUrl(), true);
}
