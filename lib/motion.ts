/** Remembers, on this device, that a visitor turned the moving parts off. */
const KEY = "fancy-motion";
const listeners = new Set<() => void>();
const device = () => window.matchMedia("(prefers-reduced-motion: reduce)");

/** Runs before the page is first drawn, so nothing starts moving and then stops. See app/layout.tsx. */
export const MOTION_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="off")document.documentElement.dataset.motion="off"}catch{}`;

/** True when things should hold still: the device asks for that, or the visitor turned motion off here. */
export const isStill = () => askedByDevice() || switchedOff();

/** Calls back whenever `isStill` may have changed. Returns a function that stops listening. */
export function onStillChange(run: () => void) {
  const query = device();
  listeners.add(run);
  query.addEventListener("change", run);
  return () => {
    listeners.delete(run);
    query.removeEventListener("change", run);
  };
}

export function setMotion(on: boolean) {
  if (on) delete document.documentElement.dataset.motion;
  else document.documentElement.dataset.motion = "off";
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "off");
  } catch {
    // Private browsing: it holds for this page, and has to be asked for again on the next visit.
  }
  listeners.forEach((run) => run());
}

/** Whether the visitor turned motion off here, and whether their device already asks every site for less of it. */
export const switchedOff = () => document.documentElement.dataset.motion === "off";
export const askedByDevice = () => device().matches;
