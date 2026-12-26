import "server-only";
import { CATALOG_IS_SAMPLE } from "../catalog";
import { isEmail } from "../contact";
import { cents, type Placed } from "../order";
import { shop } from "../shop";
import { canMailCustomers, canMailShop, html, lines, mailCustomer, mailShop, rows, title, type Html } from "./mail";

const money = ({ payment, test }: Placed) =>
  ({
    paid: test ? "Paid with a test card, so no money moved" : "Paid by card",
    processing: "The bank is still working on it",
    store: "Will pay when they pick it up",
    practice: "Practice only, nothing was charged",
  })[payment];

const pieces = ({ lines: list, totals }: Placed): Html => html`
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:20px 0">
    ${list.map(
      (line) => html`<tr>
        <td valign="top" style="padding:12px 16px 12px 0;border-top:1px solid #d5d9da">
          <strong style="font-weight:600">${line.quantity > 1 ? `${line.quantity} × ` : ""}${line.name}</strong><br>
          <span style="color:#5a6064">${line.detail}</span>
        </td>
        <td valign="top" align="right" style="padding:12px 0;border-top:1px solid #d5d9da;white-space:nowrap">${cents(line.amount)}</td>
      </tr>`,
    )}
    ${(
      [
        ["Shipping", totals.shipping],
        ["Sales tax", totals.tax],
        ["Total", totals.total],
      ] as const
    )
      .filter(([label, amount]) => amount || label === "Total")
      .map(
        ([label, amount]) => html`<tr>
          <td style="padding:10px 16px 10px 0;border-top:1px solid #d5d9da">${label}</td>
          <td align="right" style="padding:10px 0;border-top:1px solid #d5d9da">${label === "Total" ? html`<strong>${cents(amount)}</strong>` : cents(amount)}</td>
        </tr>`,
      )}
  </table>`;

const inWords = ({ lines: list, totals }: Placed) => [
  ...list.map((line) => `${line.quantity} × ${line.name} (${line.detail}): ${cents(line.amount)}`),
  ...(totals.shipping ? [`Shipping: ${cents(totals.shipping)}`] : []),
  ...(totals.tax ? [`Sales tax: ${cents(totals.tax)}`] : []),
  `Total: ${cents(totals.total)}`,
];

/** Emails an order to Sam. False if email isn't set up. */
export async function tellShop(order: Placed, site: string | null, failed = false): Promise<boolean> {
  if (!canMailShop()) return false;
  const { number, contact, delivery, address, note } = order;
  const how = failed ? "The payment didn’t go through" : money(order);
  const to = delivery === "ship" ? `Ship to ${address}` : "Picking up in the store";
  const subject = failed
    ? `Payment failed: order ${number} from ${contact.name}`
    : `Order ${number} from ${contact.name}: ${cents(order.totals.total)}, ${order.payment === "paid" ? "paid" : "pay at pickup"}`;
  await mailShop({
    key: `${number}-${failed ? "failed" : order.payment}`,
    subject: `${order.test ? "TEST: " : ""}${subject}`,
    replyTo: isEmail(contact.email) ? contact.email : undefined,
    body: html`
      ${title(failed ? "A payment didn’t go through" : `${contact.name} placed an order`)}
      <p style="margin:0">${how}. ${to}.</p>
      ${pieces(order)}
      ${rows([
        ["Phone", html`<a href="tel:${contact.phone.replace(/[^\d+]/g, "")}">${contact.phone}</a>`],
        ["Email", html`<a href="mailto:${contact.email}">${contact.email}</a>`],
        ["Their note", note],
        ["Order", number],
      ])}
      ${CATALOG_IS_SAMPLE && html`<p style="margin:20px 0 0;color:#a3331f">The prices on the site are still samples. Agree on the real price before making anything.</p>`}
      ${site && html`<p style="margin:20px 0 0;color:#5a6064">Sent from ${site.replace(/^https?:\/\//, "")}</p>`}
    `,
    text: lines(
      failed ? "A payment didn’t go through." : `${contact.name} placed an order.`,
      `${how}. ${to}.`,
      "",
      ...inWords(order),
      "",
      `Phone: ${contact.phone}`,
      `Email: ${contact.email}`,
      note ? `Their note: ${note}` : null,
      `Order: ${number}`,
      CATALOG_IS_SAMPLE ? "The prices on the site are still samples. Agree on the real price before making anything." : null,
    ),
  });
  return true;
}

/** Emails the customer a copy, once the shop has its own domain to send from. Problems here never hold up an order. */
export async function tellCustomer(order: Placed, site: string | null) {
  if (!canMailCustomers() || !isEmail(order.contact.email)) return;
  const { number, contact, delivery, address } = order;
  const { street, city, state, zip } = shop.address;
  const next =
    delivery === "ship"
      ? `Sam will be in touch before it ships to ${address}.`
      : `Sam will call or text you at ${contact.phone} when it’s ready to pick up at ${street}, ${city}, ${state} ${zip}.${order.payment === "store" ? " You pay when you pick it up." : ""}`;
  try {
    await mailCustomer(contact.email, {
      key: `${number}-${order.payment}-copy`,
      subject: `Your order from ${shop.name}, ${number}`,
      body: html`
        ${title("Thank you. Sam has your order.")}
        <p style="margin:0">${next}</p>
        ${pieces(order)}
        <p style="margin:0">Questions? Call ${shop.call.label} or text ${shop.text.label}, and mention ${number}.</p>
        ${site && html`<p style="margin:20px 0 0"><a href="${site}" style="color:#16181a">${shop.name}</a></p>`}
      `,
      text: lines("Thank you. Sam has your order.", next, "", ...inWords(order), "", `Questions? Call ${shop.call.label} or text ${shop.text.label}, and mention ${number}.`),
    });
  } catch (error) {
    console.error(`Couldn’t email the customer their copy of ${number}:`, error);
  }
}
