import Stripe from "stripe";
import { tidy } from "@/lib/contact";
import { checkOrder, place, totalsFor, type Placed, type Problems } from "@/lib/order";
import { form, Refused } from "@/lib/server/guard";
import { canMailShop } from "@/lib/server/mail";
import { tellCustomer, tellShop } from "@/lib/server/orders";
import { cardMode, startPayment } from "@/lib/server/payments";
import { reference } from "@/lib/server/reference";

/** What the checkout page should do next. */
export type Next =
  | { next: "fix"; problems: Problems }
  | { next: "pay"; url: string; number: string }
  | { next: "practice"; placed: Placed }
  | { next: "done"; placed: Placed }
  /** The order can't be taken here, so the customer texts it to Sam. */
  | { next: "text" };

export const POST = form({ name: "checkout", size: 40_000, each: 20, all: 400 }, async (body, origin): Promise<Next> => {
  const { order, problems } = checkOrder(body);
  if (Object.keys(problems).length) return { next: "fix", problems };
  if (body.total !== totalsFor(order.items, order.delivery, order.address?.state).total) {
    throw new Refused(409, "A price has changed since you opened this page. Reload it to see the new total.");
  }
  // Only robots fill in the field nobody can see. If a person's browser did it, texting still works.
  if (tidy(body.website, 10)) return { next: "text" };

  const number = reference("FJ");
  if (order.pay === "store") {
    if (!canMailShop()) return { next: "text" };
    const placed = place(order, number, "store");
    await tellShop(placed, origin);
    await tellCustomer(placed, origin);
    return { next: "done", placed };
  }

  const { mode } = cardMode();
  if (mode === "practice") return { next: "practice", placed: place(order, number, "practice") };
  if (!mode) return { next: "text" };
  try {
    return { next: "pay", number, url: await startPayment(order, number, origin) };
  } catch (error) {
    if (!(error instanceof Stripe.errors.StripeError)) throw error;
    console.error("Stripe wouldn’t open a payment page:", error.type, error.message);
    throw new Refused(502, "The payment page didn’t open, and nothing was charged. Try again, or text the order to Sam.");
  }
});
