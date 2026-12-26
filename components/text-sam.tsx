"use client";

import type { ReactNode } from "react";
import { textHref } from "@/lib/shop";
import { openTextBox } from "@/lib/text-box";

/**
 * A link that starts a text to Sam. On a phone it opens the messages app. Most computers do nothing
 * with such a link, so there it opens a box with a code to carry the text over to a phone.
 */
export function TextSam({ message, className, children }: { message?: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={textHref(message)}
      className={className}
      onClick={(event) => {
        if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
        event.preventDefault();
        openTextBox(message);
      }}
    >
      {children}
    </a>
  );
}
