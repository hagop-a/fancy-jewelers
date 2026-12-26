import { useSyncExternalStore } from "react";

/** The text waiting to be sent from a phone. Undefined while the box is closed; "" is a text with nothing written yet. */
let waiting: string | undefined;
const listeners = new Set<() => void>();

const set = (next: string | undefined) => {
  waiting = next;
  listeners.forEach((run) => run());
};

/** Shows ways to send this text from a phone, for computers that can't send one themselves. */
export const openTextBox = (message = "") => set(message);
export const closeTextBox = () => set(undefined);

const subscribe = (run: () => void) => {
  listeners.add(run);
  return () => {
    listeners.delete(run);
  };
};
export const useTextBox = () => useSyncExternalStore(subscribe, () => waiting, () => undefined);
