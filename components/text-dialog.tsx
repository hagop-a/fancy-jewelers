"use client";

import { useEffect, useState } from "react";
import { shop, textHref } from "@/lib/shop";
import { closeTextBox, useTextBox } from "@/lib/text-box";
import { Dialog } from "./dialog";
import styles from "./text-dialog.module.css";

type Code = { size: number; path: string };

/** Draws a code as one path, a run of dark squares at a time. Null if there is too much to fit in one. */
async function draw(text: string): Promise<Code | null> {
  const { encode } = await import("uqr");
  try {
    const { data, size } = encode(text, { ecc: "L", boostEcc: true, border: 0 });
    let path = "";
    data.forEach((row, y) => {
      for (let x = 0; x < size; x++) {
        if (!row[x]) continue;
        const from = x;
        while (x < size && row[x]) x++;
        path += `M${from} ${y}h${x - from}v1h${from - x}z`;
      }
    });
    return { size, path };
  } catch {
    return null;
  }
}

/** Where a text to Sam goes on a computer: a code that opens it, already written, on a phone. */
export function TextDialog() {
  const message = useTextBox();
  return (
    <Dialog open={message !== undefined} onClose={closeTextBox} title="Text Sam from your phone.">
      <Way message={message ?? ""} />
    </Dialog>
  );
}

function Way({ message }: { message: string }) {
  const [code, setCode] = useState<Code | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);

  useEffect(() => {
    let gone = false;
    // The form of address both iPhone and Android cameras know as a text message.
    draw(`SMSTO:${shop.text.number}:${message}`).then((made) => !gone && setCode(made));
    return () => {
      gone = true;
    };
  }, [message]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message || shop.text.label);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  return (
    <div className={styles.way}>
      <div className={styles.code}>
        {code && (
          <svg viewBox={`-4 -4 ${code.size + 8} ${code.size + 8}`} role="img" aria-label={`A code that starts a text to ${shop.text.label}`} shapeRendering="crispEdges">
            <path d={code.path} fill="#16181a" />
          </svg>
        )}
      </div>
      <div className={styles.words}>
        <p>
          {message
            ? "Point your phone’s camera at the code. The text opens already written, so all you do is press send."
            : "Point your phone’s camera at the code to start a text."}
        </p>
        <p>
          Or text <strong>{shop.text.label}</strong> yourself.
        </p>
        {message && <blockquote tabIndex={0}>{message}</blockquote>}
        <div className={styles.actions}>
          <button type="button" className="button" onClick={copy}>
            {copied === "yes" ? "Copied" : message ? "Copy the message" : "Copy the number"}
          </button>
          <a href={textHref(message || undefined)} className="button quiet">
            Open Messages here
          </a>
        </div>
        <p className={styles.fine} aria-live="polite">
          {copied === "no" && "Your browser blocked copying. You can select it above instead."}
        </p>
      </div>
    </div>
  );
}
