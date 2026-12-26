"use client";

import { useId, useState } from "react";
import { CARD, nearestSize, widthOf } from "@/lib/ring-size";
import { Dialog } from "./dialog";
import styles from "./ring-sizer.module.css";

/** Screen pixels to a millimetre, once somebody has measured theirs. */
const KEY = "fancy-screen";
const [LOW, HIGH] = [2.4, 8.4];

const remembered = () => {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return saved >= LOW && saved <= HIGH ? saved : null;
  } catch {
    return null;
  }
};

/** "Find your size": lay a ring that fits on the screen and match a circle to it. */
export function RingSizer({ values, onPick }: { values: string[]; onPick: (size: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={styles.open} onClick={() => setOpen(true)}>
        Find your size
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Find your size.">
        <Sizer
          values={values}
          onPick={(size) => {
            onPick(size);
            setOpen(false);
          }}
        />
      </Dialog>
    </>
  );
}

function Sizer({ values, onPick }: { values: string[]; onPick: (size: string) => void }) {
  const id = useId();
  // Phones pack their pixels closer together than computers do, so start somewhere near.
  const [scale, setScale] = useState(() => remembered() ?? (window.innerWidth < 700 ? 6 : 4.6));
  const [measured, setMeasured] = useState(() => remembered() !== null);
  const [size, setSize] = useState(7);
  const pick = nearestSize(size, values);

  if (!measured) {
    return (
      <div className={styles.sizer}>
        <div className={styles.words}>
          <p>You need a ring that already fits, and a bank card to tell this page how big your screen is.</p>
          <p>
            <strong>First, the card.</strong> Hold it upright against the screen, over the shape, and slide until they are exactly as wide as
            each other.
          </p>
          <label htmlFor={`${id}-scale`}>Width of the card</label>
          <input
            id={`${id}-scale`}
            type="range"
            min={LOW}
            max={HIGH}
            step={0.01}
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
            aria-valuetext={`${Math.round(scale * CARD)} pixels`}
          />
          <button
            type="button"
            className="button"
            onClick={() => {
              setMeasured(true);
              try {
                localStorage.setItem(KEY, String(scale));
              } catch {
                // It only has to be measured again next time.
              }
            }}
          >
            It matches
          </button>
        </div>
        <div className={styles.table}>
          <div className={styles.card} style={{ width: scale * CARD }}>
            <span />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.sizer}>
      <div className={styles.words}>
        <p>
          <strong>Now the ring.</strong> Lay it on the circle and slide until the gold just fills the inside, with nothing showing past the edge.
        </p>
        <label htmlFor={`${id}-size`}>Size of the circle</label>
        <input
          id={`${id}-size`}
          type="range"
          min={3}
          max={14}
          step={0.25}
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
          aria-valuetext={`US size ${size}`}
        />
        <p className={styles.result} aria-live="polite">
          US {size}
          <span>{widthOf(size).toFixed(1)} mm across the inside</span>
        </p>
        {pick && (
          <button type="button" className="button" onClick={() => onPick(pick)}>
            Use size {pick}
          </button>
        )}
        <p className={styles.fine}>
          Between two sizes, take the bigger one. Sam can check it when you pick the ring up.{" "}
          <button type="button" onClick={() => setMeasured(false)}>
            Measure the screen again
          </button>
        </p>
      </div>
      <div className={styles.table}>
        <div className={styles.disc} style={{ width: scale * widthOf(size) }} />
      </div>
    </div>
  );
}
