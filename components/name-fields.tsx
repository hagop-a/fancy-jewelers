"use client";

import { forwardRef, useId } from "react";
import { cleanName, NAME_LIMIT, type Finish, type NameStyle } from "@/lib/jewel/names";
import styles from "./name-fields.module.css";
import { Segments } from "./segments";

export type NameDesign = { name: string; lettering: NameStyle; finish: Finish };

/** The big text field shared by name and initial pendants. */
export const Entry = forwardRef<
  HTMLInputElement,
  { label: string; value: string; onChange: (value: string) => void; placeholder: string; limit?: number; error?: string }
>(function Entry({ label, value, onChange, placeholder, limit = NAME_LIMIT, error }, ref) {
  const id = useId();
  return (
    <div className={styles.entry}>
      <label htmlFor={id}>{label}</label>
      <input
        ref={ref}
        id={id}
        dir="auto"
        value={value}
        onChange={(e) => {
          const clean = Array.from(cleanName(e.target.value));
          // For a single letter, typing another replaces it.
          onChange((limit === 1 ? clean.filter((c) => c.trim()).slice(-1) : clean.slice(0, limit)).join(""));
        }}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="done"
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : (
        <p className={styles.full} aria-live="polite">
          {limit > 1 && Array.from(value).length >= limit && "That’s as long as the preview goes. Ask Sam about anything longer."}
        </p>
      )}
    </div>
  );
});

export function DesignChoices({ design, onChange }: { design: NameDesign; onChange: (design: NameDesign) => void }) {
  return (
    <>
      <Segments
        legend="Lettering"
        value={design.lettering}
        onChange={(lettering) => onChange({ ...design, lettering })}
        options={[
          { value: "script", label: "Script" },
          { value: "block", label: "Block" },
        ]}
      />
      <Segments
        legend="Finish"
        value={design.finish}
        onChange={(finish) => onChange({ ...design, finish })}
        options={[
          { value: "diamonds", label: "Diamonds" },
          { value: "polished", label: "Polished gold" },
        ]}
      />
    </>
  );
}
