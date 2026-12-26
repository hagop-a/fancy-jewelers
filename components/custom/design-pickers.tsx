"use client";

import { useId } from "react";
import { suits, type PieceKind, type Shape } from "@/lib/custom/design";
import { MOTIF_LABEL, MOTIF_OUTLINE, MOTIFS, type Motif } from "@/lib/custom/motifs";
import { lettering } from "@/lib/fonts";
import { GEMSTONE_LABEL, GEMSTONES, type Gemstone } from "@/lib/jewel/gemstones";
import { Facets } from "../facets";
import styles from "./design-pickers.module.css";

export function MotifIcon({ motif, size = 30 }: { motif: Motif; size?: number }) {
  const { d, line, back } = MOTIF_OUTLINE[motif];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      {line ? (
        <path d={d} fill="none" stroke="currentColor" strokeWidth={line} strokeLinejoin="round" />
      ) : (
        <path d={d} fill="currentColor" fillRule={back ? "evenodd" : "nonzero"} />
      )}
    </svg>
  );
}

const LABEL: Record<Shape, string> = {
  ...MOTIF_LABEL,
  stone: "A single stone",
  name: "A name",
  letter: "A letter",
  hoop: "Hoops",
  drawing: "Your drawing",
};

function Icon({ shape }: { shape: Shape }) {
  switch (shape) {
    case "stone":
      return <Facets cut="round" size={30} />;
    case "name":
      return (
        <span className={styles.name} style={{ fontFamily: lettering.script }}>
          Lily
        </span>
      );
    case "letter":
      return <span className={styles.letter}>A</span>;
    case "hoop":
      return (
        <svg viewBox="0 0 30 30" width={30} height={30} fill="none" stroke="currentColor" aria-hidden="true">
          <circle cx="15" cy="16" r="11" strokeWidth="3" />
        </svg>
      );
    case "drawing":
      return (
        <svg viewBox="0 0 30 30" width={30} height={30} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 20c3-9 7-12 9-9s-5 11-1 11 5-13 9-13-1 12 5 9" />
        </svg>
      );
    default:
      return <MotifIcon motif={shape} />;
  }
}

/** What a pendant or a pair of earrings is made around. */
export function ShapePicker({
  piece,
  value,
  onChange,
  drawn,
}: {
  piece: PieceKind;
  value: Shape;
  onChange: (shape: Shape) => void;
  /** Whether there is a drawing to go back to. */
  drawn: boolean;
}) {
  const name = useId();
  const shapes = (["stone", "name", "letter", "hoop", ...MOTIFS, ...(drawn ? ["drawing"] : [])] as Shape[]).filter((s) => suits(piece, s));
  return (
    <fieldset className={styles.picker}>
      <legend>
        Shape <strong>{LABEL[value]}</strong>
      </legend>
      <div className={styles.shapes}>
        {shapes.map((shape) => (
          <label key={shape} className={styles.shape} title={LABEL[shape]}>
            <input type="radio" name={name} value={shape} checked={shape === value} onChange={() => onChange(shape)} aria-label={LABEL[shape]} />
            <Icon shape={shape} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function StonePicker({ value, onChange }: { value: Gemstone; onChange: (stone: Gemstone) => void }) {
  const name = useId();
  return (
    <fieldset className={styles.picker}>
      <legend>
        Stone <strong>{GEMSTONE_LABEL[value]}</strong>
      </legend>
      <div className={styles.stones}>
        {GEMSTONES.map((stone) => (
          <label key={stone} className={styles.stone} title={GEMSTONE_LABEL[stone]}>
            <input type="radio" name={name} value={stone} checked={stone === value} onChange={() => onChange(stone)} aria-label={GEMSTONE_LABEL[stone]} />
            <span className={styles[stone]}>
              <Facets cut="round" size={30} />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
