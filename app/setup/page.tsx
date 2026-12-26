import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CATALOG_IS_SAMPLE } from "@/lib/catalog";
import { links, siteUrl } from "@/lib/server/links";
import { canMailCustomers, canMailShop } from "@/lib/server/mail";
import { cardMode } from "@/lib/server/payments";
import { selling } from "@/lib/shop";
import styles from "./setup.module.css";

export const metadata: Metadata = { title: "Setup", robots: { index: false } };

/** Development only: what is connected and what is still missing. Never shows a key itself. */
export default function SetupPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main id="main" className={`wrap ${styles.setup}`}>
      <h1>Setup</h1>
      <p>
        Put each value in <code>.env.local</code> next to the name shown, then restart the site. Only you see this page: it doesn’t exist on
        the live site.
      </p>
      <Suspense>
        <Checks />
      </Suspense>
    </main>
  );
}

async function Checks() {
  await connection();
  const card = cardMode();
  const list: { name: string; done: boolean; optional?: boolean; now: string; where?: [label: string, href: string]; keys?: string }[] = [
    {
      name: "Card payments",
      done: card.mode === "live" || card.mode === "test",
      now:
        card.mode === "live" ? "Taking real payments." : card.mode === "test" ? "Connected with a test key. No money moves." : (card.why ?? "Not connected. Checkout runs as a rehearsal."),
      where: ["Stripe API keys", "https://dashboard.stripe.com/test/apikeys"],
      keys: "STRIPE_SECRET_KEY",
    },
    {
      name: "Payment notices",
      done: Boolean(links.stripeWebhook()),
      now: links.stripeWebhook() ? "Connected." : "Not connected. Sam still hears about a payment if the customer reaches the confirmation page.",
      where: ["Stripe webhooks", "https://dashboard.stripe.com/test/webhooks"],
      keys: "STRIPE_WEBHOOK_SECRET",
    },
    {
      name: "Emails to Sam",
      done: canMailShop(),
      now: canMailShop() ? "Orders and custom designs are emailed." : "Not connected. Customers are offered a ready-made text message instead.",
      where: ["Resend API keys", "https://resend.com/api-keys"],
      keys: "RESEND_API_KEY, ORDERS_EMAIL",
    },
    {
      name: "Emails to customers",
      done: canMailCustomers(),
      now: canMailCustomers() ? "Customers get a copy of their order." : "Off. This one needs a domain you own.",
      where: ["Resend domains", "https://resend.com/domains"],
      keys: "MAIL_FROM",
    },
    { name: "Site address", done: Boolean(siteUrl()), now: siteUrl() ?? "Not set. Links use whatever address the visitor is on.", keys: "SITE_URL" },
    {
      name: "Language model",
      done: Boolean(links.claude()),
      optional: true,
      now: links.claude() ? "Claude reads customers’ descriptions." : "Not needed. The free built-in reader is answering.",
      where: ["Claude Console", "https://platform.claude.com"],
      keys: "ANTHROPIC_API_KEY",
    },
    { name: "Real pieces and prices", done: !CATALOG_IS_SAMPLE, now: CATALOG_IS_SAMPLE ? "Still samples, so live card payments are refused." : "Marked as real.", keys: "lib/catalog.ts" },
    {
      name: "Tax, shipping and returns",
      done: Boolean(selling.returns),
      now: `${+(selling.taxRate * 100).toFixed(3)}% tax, ${selling.shipping === null ? "pickup only" : `$${selling.shipping} shipping`}, ${selling.returns ? "return policy set" : "no return policy yet"}. Check these with Sam and his accountant.`,
      keys: "lib/shop.ts",
    },
  ];
  return (
    <ul>
      {list.map((item) => (
        <li key={item.name}>
          <strong data-state={item.done ? "set" : item.optional ? "optional" : "missing"}>{item.done ? "Set" : item.optional ? "Optional" : "To do"}</strong>
          <div>
            <h2>{item.name}</h2>
            <p>{item.now}</p>
            <p>
              <code>{item.keys}</code>
              {item.where && (
                <>
                  {" from "}
                  <a href={item.where[1]}>{item.where[0]}</a>
                </>
              )}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
