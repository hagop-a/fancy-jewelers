import gsap from "gsap";
import { InertiaPlugin } from "gsap/InertiaPlugin";

gsap.registerPlugin(InertiaPlugin);

const ROUND = Math.PI * 2;
/** Pixels to a full turn. */
const REACH = 560;

/**
 * Lets a piece be turned by dragging it sideways. Let go of, it carries on at the speed it was going, slows down, and comes to rest
 * facing the front. Scrolling and pinching still work, since only a sideways drag counts.
 */
export function turntable(
  root: HTMLElement,
  /** Whether the pointer is on the piece. */
  touching: (event: PointerEvent) => boolean,
  /** Turns it this far, or lets go of it once it has come to rest. */
  turn: (angle: number | null) => void,
) {
  const at = { angle: 0 };
  const [speed] = InertiaPlugin.track(at as unknown as Element, "angle");
  let hold: { id: number; x: number; y: number; from: number; turning: boolean } | null = null;
  let rest: gsap.core.Tween | null = null;

  const down = (event: PointerEvent) => {
    if (!event.isPrimary || event.button || (event.target as Element).closest("a, button, input, label") || !touching(event)) return;
    hold = { id: event.pointerId, x: event.clientX, y: event.clientY, from: at.angle, turning: false };
    root.style.userSelect = "none";
  };
  const move = (event: PointerEvent) => {
    if (!hold || event.pointerId !== hold.id) return;
    const x = event.clientX - hold.x;
    if (!hold.turning) {
      if (Math.abs(x) < 6 || Math.abs(x) < Math.abs(event.clientY - hold.y)) return;
      rest?.kill();
      rest = null;
      hold.turning = true;
      hold.from = at.angle - (x / REACH) * ROUND;
      root.setPointerCapture(event.pointerId);
      root.dataset.turning = "";
    }
    at.angle = hold.from + (x / REACH) * ROUND;
    turn(at.angle);
  };
  const up = (event: PointerEvent) => {
    if (!hold || event.pointerId !== hold.id) return;
    const { turning } = hold;
    hold = null;
    root.style.userSelect = "";
    delete root.dataset.turning;
    if (!turning) return;
    rest = gsap.to(at, {
      inertia: { angle: { velocity: speed.get("angle"), end: (end: number) => Math.round(end / ROUND) * ROUND }, resistance: 6, duration: { min: 0.7, max: 2.8 } },
      onUpdate: () => turn(at.angle),
      onComplete: () => {
        at.angle = 0;
        rest = null;
        turn(null);
      },
    });
  };

  root.addEventListener("pointerdown", down);
  root.addEventListener("pointermove", move);
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", up);
  return () => {
    rest?.kill();
    InertiaPlugin.untrack(at as unknown as Element);
    root.style.userSelect = "";
    delete root.dataset.turning;
    root.removeEventListener("pointerdown", down);
    root.removeEventListener("pointermove", move);
    root.removeEventListener("pointerup", up);
    root.removeEventListener("pointercancel", up);
  };
}
