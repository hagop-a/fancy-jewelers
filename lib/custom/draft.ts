import { useSyncExternalStore } from "react";
import { checkDesign, designQuery, FIRST, type Design } from "./design";

/**
 * The design being worked on. It is kept in the browser, so it is still there on
 * the next page, after a reload, or tomorrow.
 */
const KEY = "fancy-design";
const listeners = new Set<() => void>();
let current: Design | null = null;

function load(): Design {
  if (current) return current;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    current = saved && typeof saved === "object" ? checkDesign(saved as Record<string, unknown>) : FIRST;
  } catch {
    current = FIRST;
  }
  return current;
}

export function setDraft(change: Partial<Design>) {
  const next = checkDesign({ ...load(), ...change });
  if (designQuery(next) === designQuery(load()) && JSON.stringify(next) === JSON.stringify(load())) return;
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing or full storage: it still lasts until the tab closes.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useDraft = () => useSyncExternalStore(subscribe, load, () => FIRST);
