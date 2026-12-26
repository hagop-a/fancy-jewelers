"use client";

import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import styles from "./field.module.css";

type Shared = { label: string; error?: string; hint?: string; optional?: boolean; className?: string };
type Props = Shared &
  (
    | ({ multiline?: false } & InputHTMLAttributes<HTMLInputElement>)
    | ({ multiline: true } & TextareaHTMLAttributes<HTMLTextAreaElement>)
  );

/** A labelled text field that says what is wrong with it, for forms. */
export function Field({ label, error, hint, optional, className = "", ...rest }: Props) {
  const id = useId();
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
  const shared = { id, "aria-invalid": error ? true : undefined, "aria-describedby": described, required: false } as const;
  return (
    <div className={`${styles.field} ${className}`}>
      <label htmlFor={id}>
        {label}
        {optional && <span> (optional)</span>}
      </label>
      {rest.multiline ? (
        <Area {...rest} {...shared} />
      ) : (
        <Line {...rest} {...shared} />
      )}
      {error ? (
        <p id={`${id}-error`} className={styles.error} role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className={styles.hint}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function Area({ multiline: _multiline, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { multiline?: boolean }) {
  void _multiline;
  return <textarea rows={2} {...props} />;
}

function Line({ multiline: _multiline, ...props }: InputHTMLAttributes<HTMLInputElement> & { multiline?: boolean }) {
  void _multiline;
  return <input {...props} />;
}

/**
 * A field people never see but form-filling robots do. Anything typed into it
 * marks the message as junk.
 */
export function Trap({ onChange }: { onChange: (value: string) => void }) {
  return (
    <div className="visually-hidden" aria-hidden="true">
      <label>
        Leave this empty
        <input tabIndex={-1} autoComplete="off" name="website" onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}
