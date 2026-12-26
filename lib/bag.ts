import { useSyncExternalStore } from "react";
import { cents, checkItems, describeItem, MOST, nameOf, sameItem, totalsFor, type BagItem } from "./order";

/** The bag. It lives in the browser, and every copy of the page shares it. */
const KEY = "fancy-bag";
const EMPTY: BagItem[] = [];
const listeners = new Set<() => void>();
let cached: BagItem[] = EMPTY;
let cachedRaw: string | null = null;

/** Reads the saved bag, dropping anything damaged or no longer sold. */
function read(): BagItem[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return cached;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    cached = checkItems(JSON.parse(raw ?? "[]"));
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function write(items: BagItem[]) {
  cached = items;
  const raw = JSON.stringify(items);
  cachedRaw = raw;
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // Private browsing or full storage: the bag still works until the tab closes.
    cachedRaw = null;
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const useBag = () => useSyncExternalStore(subscribe, read, () => EMPTY);

export function addToBag(item: Omit<BagItem, "quantity">) {
  const items = read();
  const one = { ...item, quantity: 1 };
  const found = items.some((i) => sameItem(i, one));
  write(
    found
      ? items.map((i) => (sameItem(i, one) ? { ...i, quantity: Math.min(MOST, i.quantity + 1) } : i))
      : [...items, one],
  );
}

export function setQuantity(item: BagItem, quantity: number) {
  const next = Math.min(MOST, Math.max(0, quantity));
  write(
    read()
      .map((i) => (sameItem(i, item) ? { ...i, quantity: next } : i))
      .filter((i) => i.quantity > 0),
  );
}

export const emptyBag = () => write(EMPTY);

export const bagCount = (items: BagItem[]) => items.reduce((sum, i) => sum + i.quantity, 0);

/** The bag as a text message to Sam, for people who would rather not order online. */
export function orderMessage(items: BagItem[], ending = "I’ll pick up in store.") {
  const lines = items.map((i) => `${i.quantity} × ${nameOf(i)} (${describeItem(i)})`);
  return `Hi Sam, I’d like to order:\n${lines.join("\n")}\nTotal on the site, before tax: ${cents(totalsFor(items).subtotal)}\n${ending}`;
}
