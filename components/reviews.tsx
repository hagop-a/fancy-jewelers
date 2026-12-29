"use client";

import { type CSSProperties, type KeyboardEvent, useRef, useState } from "react";
import { reviewsHref, shop } from "@/lib/shop";
import styles from "./reviews.module.css";

/** Real Google reviews only: whole sentences, copied word for word. First names only, for privacy. */
const REVIEWS = [
  {
    topic: "Honesty",
    quote: "It’s hard to find someone as honest and trustworthy as Sam these days.",
    name: "Barbra",
  },
  {
    topic: "Family",
    quote:
      "Sam and his family treat every customer like family, and that personal touch is something you simply can’t find at a chain jewelry store.",
    name: "Katrina",
  },
  {
    topic: "Prices",
    quote: "He has the best quality and prices I’ve seen.",
    name: "Brianna",
  },
  {
    topic: "Patience",
    quote: "He took his time and had so much patience with my decision making.",
    name: "Azharea",
  },
  {
    topic: "Custom pieces",
    quote: "Anything that you can dream, he can make for you.",
    name: "Clara",
  },
  {
    topic: "Repairs",
    quote: "The repair of my jewelry was spot on. Great service! Friendly faces!",
    name: "Daniela",
  },
];

export function Reviews() {
  const [shown, setShown] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent) => {
    const last = REVIEWS.length - 1;
    const next = {
      ArrowRight: shown === last ? 0 : shown + 1,
      ArrowLeft: shown === 0 ? last : shown - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setShown(next);
    tabs.current[next]?.focus();
  };

  return (
    <section className={`wrap ${styles.reviews}`} aria-labelledby="reviews-title">
      <div className={styles.head}>
        <h2 id="reviews-title">What customers say about Sam</h2>
        <a href={reviewsHref} className="link">
          {shop.google.rating} stars from {shop.google.reviews} Google reviews
        </a>
      </div>
      <div role="tablist" aria-labelledby="reviews-title" className={styles.topics} onKeyDown={onKeyDown}>
        {REVIEWS.map(({ topic }, i) => (
          <button
            key={topic}
            ref={(tab) => {
              tabs.current[i] = tab;
            }}
            type="button"
            role="tab"
            className="rule"
            id={`review-tab-${i}`}
            aria-controls={`review-${i}`}
            aria-selected={i === shown}
            tabIndex={i === shown ? 0 : -1}
            onClick={() => setShown(i)}
          >
            {topic}
          </button>
        ))}
      </div>
      {/* Every quote sits in the same spot, so the page never jumps when a longer one comes up. */}
      <div className={styles.stage}>
        {REVIEWS.map(({ quote, name }, i) => (
          <div
            key={name}
            role="tabpanel"
            id={`review-${i}`}
            aria-labelledby={`review-tab-${i}`}
            className={i === shown ? styles.shown : undefined}
          >
            <figure>
              <blockquote>
                {`“${quote}”`.split(" ").map((word, w) => (
                  <span key={w} style={{ "--w": w } as CSSProperties}>
                    {word}{" "}
                  </span>
                ))}
              </blockquote>
              <figcaption>{name}, on Google</figcaption>
            </figure>
          </div>
        ))}
      </div>
    </section>
  );
}
