"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { emptyBag } from "@/lib/bag";
import { cents, type Placed } from "@/lib/order";
import { setPlaced, usePlaced, wasWaitingFor } from "@/lib/placed";
import { directionsHref, shop } from "@/lib/shop";
import { useBagReady } from "./bag";
import { Facets } from "./facets";
import styles from "./order-done.module.css";
import { OrderLines } from "./order-lines";

const whatNext = ({ payment, test, delivery, address, contact }: Placed) => {
  if (payment === "practice") return "This was a rehearsal. Nothing was charged, and Sam wasn’t told about it.";
  const first = {
    paid: test ? "This was paid with a test card, so no money moved." : "Your payment went through.",
    processing: "Your bank is still working on the payment. Sam will hear as soon as it goes through.",
    store: "You’ll pay when you pick it up.",
  }[payment];
  return delivery === "ship"
    ? `${first} Sam will be in touch before it ships to ${address}.`
    : `${first} Sam will call or text you at ${contact.phone} when it’s ready.`;
};

/** The confirmation, once an order is placed. */
export function OrderDone({ placed }: { placed: Placed }) {
  const { number, payment } = placed;
  // Back from paying: the bag has been bought, so it can be emptied. Opening this page again later leaves it alone.
  useEffect(() => {
    if (payment !== "practice" && wasWaitingFor(number)) emptyBag();
  }, [number, payment]);

  return (
    <div className={`wrap ${styles.done}`}>
      <div className={styles.lead}>
        <Facets cut="round" size={120} className={styles.stone} />
        <h1>Thank you{placed.contact.name ? `, ${placed.contact.name.split(" ")[0]}` : ""}.</h1>
        <p>{whatNext(placed)}</p>
        <p className={styles.soft}>
          Your order number is <strong>{number}</strong>. Questions? Call {shop.call.label} or text {shop.text.label}.
        </p>
        <div className={styles.actions}>
          {placed.delivery === "pickup" && (
            <a href={directionsHref} className="button">
              Get directions
            </a>
          )}
          <Link href="/shop" className="button quiet">
            Keep looking
          </Link>
        </div>
      </div>
      <OrderLines placed={placed} />
    </div>
  );
}

/** The confirmation for an order this tab placed itself. */
export function OrderFromHere() {
  const placed = usePlaced();
  const ready = useBagReady();
  if (!ready) return <div style={{ minHeight: "100svh" }} aria-busy="true" />;
  return placed ? <OrderDone placed={placed} /> : <NotFinished />;
}

export function NotFinished({ unsure = false }: { unsure?: boolean }) {
  return (
    <div className={`wrap ${styles.done}`}>
      <div className={styles.lead}>
        <h1>{unsure ? "We can’t look that up right now." : "There’s no finished order here."}</h1>
        <p>
          {unsure
            ? `Please don’t pay again. Reload this page in a minute, or call ${shop.call.label} and Sam will check it for you.`
            : `If you were about to pay, your bag is still as you left it. If you did pay, call ${shop.call.label} and Sam will find it.`}
        </p>
        <div className={styles.actions}>
          <Link href="/bag" className="button">
            Go to your bag
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Where Stripe's page would be. Only shown while there is no account connected. */
export function PracticePayment() {
  const placed = usePlaced();
  const ready = useBagReady();
  const router = useRouter();
  if (!ready) return <div style={{ minHeight: "100svh" }} aria-busy="true" />;
  if (!placed || placed.payment !== "practice") return <NotFinished />;
  return (
    <div className={`wrap ${styles.done}`}>
      <div className={styles.lead}>
        <h1>Practice payment</h1>
        <p>
          Once a Stripe account is connected, customers go to Stripe’s secure page here and enter their card. For now you can only pretend.
          Nothing will be charged.
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            className="button"
            onClick={() => {
              setPlaced({ ...placed });
              emptyBag();
              router.push("/order");
            }}
          >
            Pretend to pay {cents(placed.totals.total)}
          </button>
          <Link href="/checkout" className="button quiet">
            Go back
          </Link>
        </div>
      </div>
      <OrderLines placed={placed} />
    </div>
  );
}
