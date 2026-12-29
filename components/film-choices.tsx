"use client";

import { useId } from "react";
import { MOTIF_LABEL, MOTIFS, type Motif } from "@/lib/custom/motifs";
import { SAMPLE_NAME } from "@/lib/jewel/names";
import styles from "./film-choices.module.css";
import { MotifIcon } from "./motif-icon";
import { Entry } from "./name-fields";

/** Choices at the end of an animation that only some of them have. They are fetched along with one that does. */

export function NameChoice({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  return (
    <div className={styles.name}>
      <Entry label="A name, or any word" value={value} onChange={onChange} placeholder={SAMPLE_NAME} />
    </div>
  );
}

export function ShapeChoice({ value, onChange, className }: { value: Motif; onChange: (shape: Motif) => void; className?: string }) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend>
        Shape <strong>{MOTIF_LABEL[value]}</strong>
      </legend>
      <div className={styles.shapes}>
        {MOTIFS.map((motif) => (
          <label key={motif} className={styles.shape} title={MOTIF_LABEL[motif]}>
            <input type="radio" name={name} value={motif} checked={motif === value} onChange={() => onChange(motif)} aria-label={MOTIF_LABEL[motif]} />
            <MotifIcon motif={motif} size={26} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
