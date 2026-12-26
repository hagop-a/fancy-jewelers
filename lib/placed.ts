import { useSyncExternalStore } from "react";
import type { Placed } from "./order";

/**
 * The order just placed, kept in this tab so the confirmation page can show it.
 * Orders paid through Stripe are read back from Stripe instead.
 */
const KEY = "fancy-order";
/** The number of an order that has gone off to be paid, so the bag is emptied for that one and no other. */
const WAITING = "fancy-waiting";

const listeners = new Set<() => void>();
let current: Placed | null | undefined;

function read(): Placed | null {
  if (current !== undefined) return current;
  try {
    current = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Placed | null;
  } catch {
    current = null;
  }
  return current;
}

export function setPlaced(placed: Placed) {
  current = placed;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(placed));
  } catch {
    // Private browsing: it still shows, just not after a reload.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const usePlaced = () => useSyncExternalStore(subscribe, read, () => null);

export function waitFor(number: string) {
  try {
    localStorage.setItem(WAITING, number);
  } catch {
    // The bag then stays full after paying, which is a nuisance but harmless.
  }
}

/** Whether this is the order that left from here to be paid. Only says yes once. */
export function wasWaitingFor(number: string): boolean {
  try {
    if (localStorage.getItem(WAITING) !== number) return false;
    localStorage.removeItem(WAITING);
    return true;
  } catch {
    return false;
  }
}
