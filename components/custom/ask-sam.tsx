"use client";

import { useRef, useState } from "react";
import { Field, Trap } from "@/components/field";
import { TextSam } from "@/components/text-sam";
import { FILES_ONLY, asset } from "@/lib/base";
import { isEmail, isPhone } from "@/lib/contact";
import { designQuery, type Design } from "@/lib/custom/design";
import { shop } from "@/lib/shop";
import styles from "./ask-sam.module.css";

type Answer = { sent: true; reference: string } | { sent: false };
type State = { at: "closed" | "open" | "sending" | "failed" } | { at: "sent"; reference: string } | { at: "by-text" };

const linkTo = (design: Design) => `${window.location.origin}${asset("/custom")}?${designQuery(design)}`;

/** Sends a finished design to the shop: by email if that is set up, otherwise as a text from the customer's own phone. */
export function AskSam({
  heading: Heading,
  design,
  description,
  noted = [],
  budget,
  picture,
  snapshot,
}: {
  heading: "h2" | "h3";
  design: Design;
  description: string;
  noted?: string[];
  budget?: number;
  picture?: string;
  snapshot: () => string | null;
}) {
  const [state, setState] = useState<State>({ at: "closed" });
  const [form, setForm] = useState<{ name: string; contact: string; budget?: string; note: string }>({ name: "", contact: "", note: "" });
  const [errors, setErrors] = useState<{ name?: string; contact?: string }>({});
  const [copied, setCopied] = useState<string | null>(null);
  const trap = useRef("");
  const box = useRef<HTMLFormElement>(null);

  // Filled in from what they said, until they type something else.
  const spend = form.budget ?? (budget ? `$${budget.toLocaleString("en-US")}` : "");
  const extras = [...noted.filter((n) => !n.startsWith("budget")), form.note.trim()].filter(Boolean);
  const message = () =>
    [
      `Hi Sam, I made this on your website: ${description}.`,
      extras.length ? `Also: ${extras.join("; ")}.` : "",
      spend ? `My budget is ${spend}.` : "",
      "How much would it be?",
      linkTo(design),
    ]
      .filter(Boolean)
      .join("\n");

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("failed");
    }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const wrong = {
      name: form.name.trim() ? undefined : "Tell Sam who to ask for.",
      contact: isEmail(form.contact) || isPhone(form.contact) ? undefined : "Enter a full email address, or a phone number with its area code.",
    };
    setErrors(wrong);
    if (wrong.name || wrong.contact) {
      requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus());
      return;
    }
    if (FILES_ONLY) return setState({ at: "by-text" });
    setState({ at: "sending" });
    try {
      const response = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, budget: spend, noted, design, picture, snapshot: snapshot(), website: trap.current }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) return setState({ at: "failed" });
      const answer = (await response.json()) as Answer;
      setState(answer.sent ? { at: "sent", reference: answer.reference } : { at: "by-text" });
    } catch {
      setState({ at: "failed" });
    }
  };

  const field = (key: keyof typeof form) => ({
    value: form[key] ?? "",
    onChange: (e: { target: { value: string } }) => {
      setForm({ ...form, [key]: e.target.value });
      if (key in errors) setErrors({ ...errors, [key]: undefined });
    },
  });

  if (state.at === "sent") {
    return (
      <div className={styles.ask} role="status">
        <Heading>Sam has your design.</Heading>
        <p>
          He’ll look it over and get back to you at {form.contact.trim()}. If you call or text about it, mention {state.reference}.
        </p>
        <button type="button" className={styles.again} onClick={() => setState({ at: "closed" })}>
          Send another
        </button>
      </div>
    );
  }

  if (state.at === "by-text" || state.at === "failed") {
    return (
      <div className={styles.ask} role="status">
        <Heading>{state.at === "failed" ? "That didn’t go through." : "Text it to Sam."}</Heading>
        <p>
          {state.at === "failed"
            ? "Your design is safe. Try again, or text it to Sam instead."
            : `Your message is ready, with a link that opens this exact piece. It goes to ${shop.text.label}.`}
        </p>
        <div className={styles.actions}>
          <TextSam message={message()} className="button">
            Open the text
          </TextSam>
          <button type="button" className="button quiet" onClick={() => copy(message(), "message")}>
            {copied === "message" ? "Copied" : "Copy the message"}
          </button>
          {state.at === "failed" && (
            <button type="button" className={styles.again} onClick={() => setState({ at: "open" })}>
              Try again
            </button>
          )}
        </div>
        {copied === "failed" && <p className={styles.fine}>Your browser blocked copying. You can call {shop.call.label} instead.</p>}
      </div>
    );
  }

  return (
    <div className={styles.ask}>
      <Heading>Like it? Ask Sam for a price.</Heading>
      <p>The preview is a starting point. Sam will work out the details with you before he makes anything.</p>
      {state.at === "closed" ? (
        <div className={styles.actions}>
          <button type="button" className="button" onClick={() => setState({ at: "open" })}>
            Ask for a price
          </button>
          <button type="button" className="button quiet" onClick={() => copy(linkTo(design), "link")}>
            {copied === "link" ? "Link copied" : "Copy a link to it"}
          </button>
        </div>
      ) : (
        <form ref={box} className={styles.form} onSubmit={send} noValidate>
          <Field label="Your name" autoComplete="name" maxLength={80} error={errors.name} {...field("name")} autoFocus />
          <Field label="Phone or email" autoComplete="email" maxLength={120} error={errors.contact} {...field("contact")} />
          <Field label="Budget" optional maxLength={40} {...field("budget")} value={spend} />
          <Field label="Anything else Sam should know" optional multiline maxLength={1000} {...field("note")} />
          <Trap onChange={(value) => (trap.current = value)} />
          <div className={styles.actions}>
            <button type="submit" className="button" disabled={state.at === "sending"}>
              {state.at === "sending" ? "Sending…" : "Send it to Sam"}
            </button>
            <button type="button" className="button quiet" onClick={() => setState({ at: "closed" })}>
              Not yet
            </button>
          </div>
          {picture && <p className={styles.fine}>The picture you uploaded goes along with it.</p>}
        </form>
      )}
      <p className={styles.fine} aria-live="polite">
        {copied === "failed" && "Your browser blocked copying the link."}
      </p>
    </div>
  );
}
