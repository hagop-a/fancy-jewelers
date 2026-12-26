import { findProduct, isMetal, METAL_LABEL, priceOf, type Made, type Metal } from "./catalog";
import { isEmail, isPhone, showPhone, tidy, tidyLines } from "./contact";
import { cleanName, describeName, type NameStyle } from "./jewel/names";
import { selling, shop } from "./shop";

/**
 * What an order is and what it comes to. The bag and the checkout page use this to
 * show it, and the server runs the same code again before anything is charged, so a
 * price changed in someone's browser makes no difference.
 */

export type BagItem = Made & {
  slug: string;
  metal: Metal;
  /** Ring size or length, if the piece has one. */
  choice?: string;
  lettering?: NameStyle;
  quantity: number;
};

/** The most of one thing in a bag, and the most different things. */
export const MOST = 20;
const MOST_LINES = 40;

const fields = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Checks a line against the catalog. Null if it is damaged or not sold any more. */
export function checkItem(raw: unknown): BagItem | null {
  const line = fields(raw);
  const product = typeof line.slug === "string" ? findProduct(line.slug) : undefined;
  if (!product || !isMetal(line.metal) || !Number.isInteger(line.quantity) || Number(line.quantity) < 1) return null;
  const item: BagItem = { slug: product.slug, metal: line.metal, quantity: Math.min(MOST, Number(line.quantity)) };
  if (product.choice) {
    item.choice = product.choice.values.find((value) => value === line.choice) ?? product.choice.initial;
  }
  if (product.diamondBand && line.band === "diamond") item.band = "diamond";
  if (product.personal) {
    const text = cleanName(typeof line.text === "string" ? line.text : "").trim();
    if (!text) return null;
    if (product.personal === "letter") item.text = Array.from(text)[0].toLocaleUpperCase();
    else {
      item.text = text;
      item.lettering = line.lettering === "block" ? "block" : "script";
      item.finish = line.finish === "polished" ? "polished" : "diamonds";
    }
  }
  return item;
}

export const checkItems = (raw: unknown): BagItem[] =>
  (Array.isArray(raw) ? raw : []).slice(0, MOST_LINES).map(checkItem).filter((item) => item !== null);

/** Everything about a line but its quantity, as one string. */
export const keyOf = ({ slug, metal, choice, band, text, lettering, finish }: BagItem) =>
  JSON.stringify([slug, metal, choice, band, text, lettering, finish]);
export const sameItem = (a: BagItem, b: BagItem) => keyOf(a) === keyOf(b);

export const nameOf = (item: BagItem) => findProduct(item.slug)?.name ?? "";

/** How a line was asked for, in words: "rose gold, diamonds on the band, ring size: 6.5". */
export function describeItem(item: BagItem): string {
  const product = findProduct(item.slug);
  if (!product) return "";
  const parts = [
    product.personal === "letter" && item.text && `letter ${item.text}`,
    product.personal === "name" && item.text && describeName(item.text, item.lettering, item.finish),
    METAL_LABEL[item.metal].toLowerCase(),
    product.diamondBand && (item.band === "diamond" ? "diamonds on the band" : "plain band"),
    product.choice && item.choice && `${product.choice.label.toLowerCase()}: ${item.choice.toLowerCase()}`,
  ];
  return parts.filter(Boolean).join(", ");
}

/** The page for a line, set up the way it was ordered. */
export function linkTo(item: BagItem): string {
  const query = new URLSearchParams();
  if (item.metal !== "yellow") query.set("metal", item.metal);
  if (item.band === "diamond") query.set("band", "diamond");
  if (item.text) query.set("name", item.text);
  if (item.lettering === "block") query.set("lettering", "block");
  if (item.finish === "polished") query.set("finish", "polished");
  if (item.choice) query.set("size", item.choice);
  const search = query.toString();
  return `/shop/${item.slug}${search ? `?${search}` : ""}`;
}

/** One of a line, in cents. */
export function eachOf(item: BagItem): number {
  const product = findProduct(item.slug);
  return product ? priceOf(product, item) * 100 : 0;
}

export type Delivery = "pickup" | "ship";
export type Totals = { subtotal: number; shipping: number; tax: number; total: number };

/** Pieces handed over in Michigan are taxed there, whether at the counter or by post. */
export const isTaxed = (delivery: Delivery, state?: string) => delivery === "pickup" || state === shop.address.state;

/** What an order comes to, in cents. Tax is worked out line by line, which is how Stripe does it. */
export function totalsFor(items: BagItem[], delivery: Delivery = "pickup", state?: string): Totals {
  const lines = items.map((item) => eachOf(item) * item.quantity);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const subtotal = sum(lines);
  const shipping = delivery === "ship" ? (selling.shipping ?? 0) * 100 : 0;
  const tax = isTaxed(delivery, state) ? sum(lines.map((line) => Math.round(line * selling.taxRate))) : 0;
  return { subtotal, shipping, tax, total: subtotal + shipping + tax };
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const cents = (amount: number) => dollars.format(amount / 100);

export type Contact = { name: string; email: string; phone: string };
export type Address = { line1: string; line2: string; city: string; state: string; zip: string };
export type Pay = "card" | "store";
export type Order = {
  items: BagItem[];
  contact: Contact;
  delivery: Delivery;
  address?: Address;
  pay: Pay;
  note: string;
};

/** What is wrong with a checkout form, by field. */
export type Problems = Partial<Record<keyof Contact | keyof Address | "items", string>>;

/** Checks a checkout form. The page runs this as people press the button, and the server runs it again. */
export function checkOrder(raw: unknown): { order: Order; problems: Problems } {
  const form = fields(raw);
  const who = fields(form.contact);
  const where = fields(form.address);
  const items = checkItems(form.items);
  const contact: Contact = { name: tidy(who.name, 80), email: tidy(who.email, 200), phone: showPhone(tidy(who.phone, 40)) };
  const delivery: Delivery = form.delivery === "ship" && selling.shipping !== null ? "ship" : "pickup";
  const problems: Problems = {};

  if (!items.length) problems.items = "Your bag is empty.";
  if (!contact.name) problems.name = "Enter your name.";
  if (!isEmail(contact.email)) problems.email = "Enter a full email address, like name@example.com.";
  if (!isPhone(contact.phone)) problems.phone = "Enter a phone number with its area code.";

  let address: Address | undefined;
  if (delivery === "ship") {
    address = {
      line1: tidy(where.line1, 120),
      line2: tidy(where.line2, 120),
      city: tidy(where.city, 80),
      state: tidy(where.state, 2).toUpperCase(),
      zip: tidy(where.zip, 10),
    };
    if (!address.line1) problems.line1 = "Enter a street address.";
    if (!address.city) problems.city = "Enter a city.";
    if (!STATES.some(([code]) => code === address!.state)) problems.state = "Choose a state.";
    if (!/^\d{5}(-\d{4})?$/.test(address.zip)) problems.zip = "Enter a 5-digit ZIP code.";
  }
  return {
    order: {
      items,
      contact,
      delivery,
      address,
      // Something that is being posted has to be paid for first.
      pay: form.pay === "store" && delivery === "pickup" ? "store" : "card",
      note: tidyLines(form.note, 450),
    },
    problems,
  };
}

export const oneLine = ({ line1, line2, city, state, zip }: Address) =>
  [line1, line2, city, `${state} ${zip}`].filter(Boolean).join(", ");

/** An order once it has been placed, as the confirmation page and the emails show it. */
export type Placed = {
  number: string;
  /** Paid by card, on its way through the bank, to be paid at the counter, or only pretend. */
  payment: "paid" | "processing" | "store" | "practice";
  /** Paid with one of Stripe's test cards, so no money moved. */
  test?: boolean;
  contact: Contact;
  delivery: Delivery;
  address?: string;
  note: string;
  lines: { name: string; detail: string; quantity: number; amount: number }[];
  totals: Totals;
};

export const place = (order: Order, number: string, payment: Placed["payment"]): Placed => ({
  number,
  payment,
  contact: order.contact,
  delivery: order.delivery,
  address: order.address && oneLine(order.address),
  note: order.note,
  lines: order.items.map((item) => ({
    name: nameOf(item),
    detail: describeItem(item),
    quantity: item.quantity,
    amount: eachOf(item) * item.quantity,
  })),
  totals: totalsFor(order.items, order.delivery, order.address?.state),
});

export const STATES: [code: string, name: string][] = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"], ["CO", "Colorado"],
  ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"],
  ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"],
  ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"],
  ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"],
  ["NE", "Nebraska"], ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"],
  ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"],
  ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"],
  ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
];
