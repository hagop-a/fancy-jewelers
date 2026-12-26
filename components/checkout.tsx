"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Next } from "@/app/api/checkout/route";
import { FILES_ONLY } from "@/lib/base";
import { emptyBag, orderMessage, useBag } from "@/lib/bag";
import { CATALOG_IS_SAMPLE, findProduct, money, picture } from "@/lib/catalog";
import {
  cents, checkOrder, describeItem, eachOf, isTaxed, keyOf, linkTo, nameOf, oneLine, STATES, totalsFor, type BagItem, type Delivery,
  type Pay, type Problems,
} from "@/lib/order";
import { setPlaced, waitFor } from "@/lib/placed";
import { selling, shop } from "@/lib/shop";
import { EmptyBag, useBagReady } from "./bag";
import styles from "./checkout.module.css";
import { Field, Trap } from "./field";
import { Totals } from "./order-lines";
import { TextSam } from "./text-sam";

type Card = "live" | "test" | "practice" | null;

const KEY = "fancy-checkout";
const BLANK = {
  name: "", email: "", phone: "", line1: "", line2: "", city: "", state: shop.address.state as string, zip: "", note: "",
  delivery: "pickup" as Delivery,
  pay: "card" as Pay,
};

/** What was typed before, if they went off to pay and came back. */
function remembered(): typeof BLANK {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
    return { ...BLANK, ...(saved && typeof saved === "object" ? saved : {}) };
  } catch {
    return BLANK;
  }
}

export function Checkout({ card }: { card: Card }) {
  const items = useBag();
  const ready = useBagReady();
  if (!ready) return <div className={`wrap ${styles.checkout}`} aria-busy="true" />;
  if (!items.length) return <EmptyBag />;
  return <CheckoutForm items={items} card={card} />;
}

function CheckoutForm({ items, card }: { items: BagItem[]; card: Card }) {
  const id = useId();
  const router = useRouter();
  const box = useRef<HTMLFormElement>(null);
  const trap = useRef("");
  const [form, setForm] = useState(remembered);
  const [problems, setProblems] = useState<Problems>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState("");
  const [byText, setByText] = useState(false);

  // Posted pieces are paid for first, so without card payments there is only pickup.
  const ships = selling.shipping !== null && card !== null;
  const delivery: Delivery = ships ? form.delivery : "pickup";
  const pay: Pay = card === null ? "store" : delivery === "ship" ? "card" : form.pay;
  const state = delivery === "ship" ? form.state : undefined;
  const totals = totalsFor(items, delivery, state);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(form));
    } catch {
      // Private browsing: they would only have to type it again if they left.
    }
  }, [form]);

  // Coming back from the payment page can bring this page back exactly as it was left.
  useEffect(() => {
    const back = (event: PageTransitionEvent) => event.persisted && setSending(false);
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);

  const change = (next: Partial<typeof BLANK>) => {
    setForm((now) => ({ ...now, ...next }));
    setProblems((now) => Object.fromEntries(Object.entries(now).filter(([key]) => !(key in next))));
    setFailure("");
    setByText(false);
  };
  const field = (key: "name" | "email" | "phone" | "line1" | "line2" | "city" | "zip" | "note") => ({
    value: form[key],
    error: key === "note" ? undefined : problems[key],
    onChange: (e: { target: { value: string } }) => change({ [key]: e.target.value }),
  });

  const show = (wrong: Problems) => {
    setProblems(wrong);
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus());
  };

  const request = {
    items,
    contact: { name: form.name, email: form.email, phone: form.phone },
    delivery,
    address: delivery === "ship" ? { line1: form.line1, line2: form.line2, city: form.city, state: form.state, zip: form.zip } : undefined,
    pay,
    note: form.note,
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const { problems: wrong } = checkOrder(request);
    if (Object.keys(wrong).length) return show(wrong);
    if (FILES_ONLY) return setByText(true);
    setSending(true);
    setFailure("");
    setByText(false);
    const stop = (reason?: string) => {
      setSending(false);
      if (reason) setFailure(reason);
    };
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...request, total: totals.total, website: trap.current }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) {
        const { error } = (await response.json().catch(() => ({}))) as { error?: string };
        return stop(error ?? "Something went wrong on our side. Nothing was charged.");
      }
      const answer = (await response.json()) as Next;
      switch (answer.next) {
        case "fix":
          stop();
          return show(answer.problems);
        case "pay":
          waitFor(answer.number);
          return window.location.assign(answer.url);
        case "practice":
          setPlaced(answer.placed);
          router.push("/checkout/practice");
          return stop();
        case "done":
          setPlaced(answer.placed);
          router.push("/order");
          emptyBag();
          return stop();
        case "text":
          setByText(true);
          return stop();
      }
    } catch {
      stop("That didn’t go through, and nothing was charged. Check your connection and try again.");
    }
  };

  const { order } = checkOrder(request);
  const message = [
    orderMessage(items, order.address ? `Please ship it to ${oneLine(order.address)}.` : undefined),
    order.contact.name && `This is ${order.contact.name}.`,
    order.note,
  ]
    .filter(Boolean)
    .join("\n");
  const label = sending ? "One moment…" : pay === "store" ? "Place the order" : card === "practice" ? "Go to the practice payment" : "Continue to payment";

  return (
    <div className={`wrap ${styles.checkout}`}>
      <h1>Check out</h1>
      {card === "practice" && (
        <p className={styles.notice}>
          <strong>This is a rehearsal.</strong> No payment account is connected yet, so nothing can be charged. Everything else works the way it will for customers.
        </p>
      )}
      {card === "test" && (
        <p className={styles.notice}>
          <strong>Test mode.</strong> Stripe is connected with a test key. Pay with card 4242 4242 4242 4242, any future date and any code. No money moves.
        </p>
      )}
      <div className={styles.layout}>
        <form ref={box} onSubmit={send} noValidate className={styles.form}>
          <section aria-labelledby={`${id}-who`}>
            <h2 id={`${id}-who`}>How can Sam reach you?</h2>
            <Field label="Name" autoComplete="name" maxLength={80} {...field("name")} />
            <div className={styles.pair}>
              <Field label="Email" type="email" inputMode="email" autoComplete="email" maxLength={200} {...field("email")} />
              <Field label="Phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} {...field("phone")} />
            </div>
          </section>

          <Options
            title="How do you want to get it?"
            value={delivery}
            onChange={(next) => change({ delivery: next })}
            options={[
              { value: "pickup", label: "Pick it up at the store", detail: `${shop.address.street}, ${shop.address.city}. Try it on and check the size with Sam.`, cost: "Free" },
              ...(ships ? [{ value: "ship" as const, label: "Have it shipped, insured", detail: "Anywhere in the US.", cost: money(selling.shipping!) }] : []),
            ]}
          >
            {delivery === "ship" && (
              <div className={styles.address}>
                <Field label="Street address" autoComplete="address-line1" maxLength={120} {...field("line1")} />
                <Field label="Apartment, suite or unit" optional autoComplete="address-line2" maxLength={120} {...field("line2")} />
                <div className={styles.trio}>
                  <Field label="City" autoComplete="address-level2" maxLength={80} {...field("city")} />
                  <div className={styles.state}>
                    <label htmlFor={`${id}-state`}>State</label>
                    <select
                      id={`${id}-state`}
                      autoComplete="address-level1"
                      value={form.state}
                      onChange={(e) => change({ state: e.target.value })}
                      aria-invalid={problems.state ? true : undefined}
                    >
                      {STATES.map(([code, name]) => (
                        <option key={code} value={code}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Field label="ZIP code" inputMode="numeric" autoComplete="postal-code" maxLength={10} {...field("zip")} />
                </div>
              </div>
            )}
          </Options>

          <Options
            title="How do you want to pay?"
            value={pay}
            onChange={(next) => change({ pay: next })}
            options={[
              ...(card !== null
                ? [{ value: "card" as const, label: "By card, now", detail: "You enter your card on Stripe’s secure page. The shop never sees the number.", cost: "" }]
                : []),
              ...(delivery === "pickup"
                ? [{ value: "store" as const, label: "At the store", detail: "Order now and pay Sam when you pick it up.", cost: "" }]
                : []),
            ]}
          />

          <Field label="Anything Sam should know" optional multiline maxLength={450} {...field("note")} />
          <Trap onChange={(value) => (trap.current = value)} />

          <div className={styles.finish}>
            <p className={styles.due}>
              <span>{pay === "store" ? "To pay at the store" : "Total"}</span>
              <span>{cents(totals.total)}</span>
            </p>
            <button type="submit" className="button" disabled={sending}>
              {label}
            </button>
            <div role="alert">{failure && <p className={styles.failure}>{failure}</p>}</div>
            {(byText || failure) && (
              <div className={styles.text}>
                <p>{byText ? "Orders can’t be sent from the site just yet. Yours is ready to go as a text instead, and Sam will take it from there." : "You can also send the same order as a text."}</p>
                <TextSam message={message} className="button quiet">
                  Text this order to Sam
                </TextSam>
              </div>
            )}
            {selling.returns && <p className={styles.fine}>{selling.returns}</p>}
            <p className={styles.fine}>Your details are only used to fill this order.</p>
          </div>
        </form>

        <aside className={styles.summary} aria-label="Your order">
          <ul>
            {items.map((item) => {
              const product = findProduct(item.slug);
              return (
                <li key={keyOf(item)}>
                  <span className={styles.picture}>
                    {product && <Image src={picture(product, item.metal, "front", item.band)} alt="" fill sizes="72px" />}
                  </span>
                  <span className={styles.what}>
                    <Link href={linkTo(item)}>
                      {item.quantity > 1 && `${item.quantity} × `}
                      {nameOf(item)}
                    </Link>
                    <span>{describeItem(item)}</span>
                  </span>
                  <span>{cents(eachOf(item) * item.quantity)}</span>
                </li>
              );
            })}
          </ul>
          <Totals
            totals={totals}
            shipping={delivery === "ship"}
            tax={isTaxed(delivery, state) ? "Michigan sales tax" : null}
          />
          <p className={styles.fine}>
            {CATALOG_IS_SAMPLE && "These are sample prices. "}
            <Link href="/bag">Change your bag</Link>
          </p>
        </aside>
      </div>
    </div>
  );
}

/** A question with a few answers, each on its own line. */
function Options<T extends string>({
  title,
  value,
  onChange,
  options,
  children,
}: {
  title: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; detail: string; cost: string }[];
  children?: ReactNode;
}) {
  const name = useId();
  return (
    <fieldset className={styles.options}>
      <legend>
        <h2>{title}</h2>
      </legend>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span className={styles.mark} aria-hidden="true" />
          <span className={styles.answer}>
            <strong>{option.label}</strong>
            <span>{option.detail}</span>
          </span>
          {option.cost && <span>{option.cost}</span>}
        </label>
      ))}
      {children}
    </fieldset>
  );
}
