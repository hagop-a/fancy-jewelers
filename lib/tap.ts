/**
 * Calls back for a quick press that stays put, by mouse, pen or finger. Scrolls, drags and long
 * presses don't count, and neither does pressing something that already does a job of its own.
 * A handler that uses the tap calls preventDefault, so that handlers further out leave it alone.
 */
export function onTap(target: HTMLElement | Window, handler: (event: PointerEvent) => void) {
  const busy = "a, button, input, select, textarea, label, summary, dialog, [role=button], [role=tab], [role=slider], [contenteditable]";
  let from: { id: number; x: number; y: number; time: number } | null = null;

  const down = (event: Event) => {
    const e = event as PointerEvent;
    from = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp } : null;
  };
  const cancel = () => {
    from = null;
  };
  const up = (event: Event) => {
    const e = event as PointerEvent;
    const start = from;
    from = null;
    if (!start || e.defaultPrevented || e.pointerId !== start.id || e.timeStamp - start.time > 500) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;
    if (e.target instanceof Element && e.target.closest(busy)) return;
    handler(e);
  };

  target.addEventListener("pointerdown", down);
  target.addEventListener("pointerup", up);
  target.addEventListener("pointercancel", cancel);
  return () => {
    target.removeEventListener("pointerdown", down);
    target.removeEventListener("pointerup", up);
    target.removeEventListener("pointercancel", cancel);
  };
}
