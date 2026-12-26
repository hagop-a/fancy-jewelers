"use client";

import { useId } from "react";
import type { Cut } from "@/lib/jewel/cuts";
import { CUT_NAMES } from "@/lib/jewel/shapes";
import { CUT_LABEL, METAL_LABEL, METALS, type Metal } from "@/lib/catalog";
import { Facets } from "./facets";
import styles from "./pickers.module.css";

export function CutPicker({ value, onChange, className }: { value: Cut; onChange: (cut: Cut) => void; className?: string }) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend>
        Cut <strong>{CUT_LABEL[value]}</strong>
      </legend>
      <div className={styles.row}>
        {CUT_NAMES.map((cut) => (
          <label key={cut} className={`${styles.option} ${styles.cut}`} title={CUT_LABEL[cut]}>
            <input type="radio" name={name} value={cut} checked={cut === value} onChange={() => onChange(cut)} aria-label={CUT_LABEL[cut]} />
            <Facets cut={cut} size={34} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function MetalPicker({ value, onChange, className }: { value: Metal; onChange: (metal: Metal) => void; className?: string }) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend>
        Metal <strong>{METAL_LABEL[value]}</strong>
      </legend>
      <div className={styles.row}>
        {METALS.map((metal) => (
          <label key={metal} className={`${styles.option} ${styles.metal}`} title={METAL_LABEL[metal]}>
            <input type="radio" name={name} value={metal} checked={metal === value} onChange={() => onChange(metal)} aria-label={METAL_LABEL[metal]} />
            <span className={styles[metal]} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
