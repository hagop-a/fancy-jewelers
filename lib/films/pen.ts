import * as THREE from "three";
import { clamp, lerp, smooth, span } from "@/lib/jewel/math";
import { v } from "@/lib/jewel/pieces";

/** Distance between points along the line. */
export const STEP = 0.02;

/** Draws with one line that never lifts, and remembers where diamonds go along it. */
export class Pen {
  readonly points: THREE.Vector2[] = [];
  readonly gems: { at: number; size: number; off: readonly [number, number] }[] = [];
  private x = 0;
  private y = 0;
  /** Where the drawing being made starts. */
  private left = 0;

  private put(x: number, y: number) {
    this.points.push(new THREE.Vector2(x, y));
    this.x = x;
    this.y = y;
  }

  /** Puts the pen down, to start with. */
  from(x: number, y: number) {
    this.put(x, y);
    return this;
  }

  /** Begins a drawing whose left side is at `x`. */
  begin(x: number) {
    this.left = x;
    return this;
  }

  line(x: number, y: number) {
    x += this.left;
    const from = new THREE.Vector2(this.x, this.y);
    const far = Math.hypot(x - this.x, y - this.y);
    const n = Math.max(1, Math.ceil(far / STEP));
    for (let i = 1; i <= n; i++) this.put(lerp(from.x, x, i / n), lerp(from.y, y, i / n));
    return this;
  }

  curve(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
    const { left } = this;
    const c = new THREE.CubicBezierCurve(
      new THREE.Vector2(this.x, this.y), new THREE.Vector2(ax + left, ay), new THREE.Vector2(bx + left, by), new THREE.Vector2(x + left, y),
    );
    const n = Math.max(2, Math.ceil(c.getLength() / STEP));
    for (let i = 1; i <= n; i++) {
      const p = c.getPointAt(i / n);
      this.put(p.x, p.y);
    }
    return this;
  }

  /** Smoothly through a run of points. */
  through(points: [number, number][]) {
    const curve = new THREE.CatmullRomCurve3(
      [v(this.x, this.y), ...points.map(([x, y]) => v(x + this.left, y))], false, "centripetal",
    );
    const n = Math.ceil(curve.getLength() / STEP);
    for (let i = 1; i <= n; i++) {
      const p = curve.getPointAt(i / n);
      this.put(p.x, p.y);
    }
    return this;
  }

  /** Where the line has got to, within this drawing. */
  get here(): [number, number] {
    return [this.x - this.left, this.y];
  }

  /** Sets a diamond right here, or a little way off the line. */
  gem(size = 0.05, x = 0, y = 0) {
    this.gems.push({ at: this.points.length - 1, size, off: [x, y] });
    return this;
  }
}

/**
 * The line as a piece of wire: evened out, with the points taken off its corners the way pliers would. Also says how far along it
 * each point is. Where the wire crosses itself, one strand passes in front of the other, except near its two ends.
 */
export function bent({ points: flat }: Pen) {
  const last = flat.length - 1;
  const points = flat.map((_, i) => {
    let x = 0, y = 0, w = 0;
    for (let k = -3; k <= 3; k++) {
      const q = flat[clamp(i + k, 0, last)];
      const by = 4 - Math.abs(k);
      x += q.x * by;
      y += q.y * by;
      w += by;
    }
    return v(x / w, y / w, 0);
  });
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + points[i].distanceTo(points[i - 1]));
  points.forEach((p, i) => (p.z = 0.034 * Math.sin(far[i] * 1.9) * smooth(span(far[i], 9, 11)) * (1 - smooth(span(i, last - 60, last)))));
  return { points, far };
}

/** The word itself, joined up, in one stroke. */
export const FANCY: [number, number][] = [
  [0.02, 0.36], [0.05, 0.45], [0.16, 0.48], [0.3, 0.46], [0.43, 0.5], [0.32, 0.47], [0.24, 0.42], [0.2, 0.26], [0.15, 0.08], [0.06, -0.01], [0.0, 0.05], [0.08, 0.17], [0.22, 0.25], [0.35, 0.25],
  [0.5, 0.2], [0.56, 0.18], [0.5, 0.23], [0.41, 0.19], [0.37, 0.09], [0.42, 0.0], [0.51, 0.05], [0.57, 0.18], [0.57, 0.06], [0.62, 0.0], [0.69, 0.08], [0.72, 0.2],
  [0.72, 0.1], [0.72, 0.01], [0.75, 0.12], [0.83, 0.22], [0.89, 0.18], [0.89, 0.06], [0.94, 0.0], [1.02, 0.06], [1.12, 0.19], [1.19, 0.2], [1.12, 0.23], [1.04, 0.16], [1.03, 0.05], [1.1, -0.01], [1.2, 0.05],
  [1.27, 0.2], [1.27, 0.07], [1.32, 0.0], [1.4, 0.06], [1.46, 0.21], [1.45, 0.02], [1.41, -0.16], [1.31, -0.25], [1.25, -0.18], [1.34, -0.07], [1.5, 0.03], [1.62, 0.14],
];

/** The new shop on North Wayne Road, with its name up on the roof. */
export function shopfront(pen: Pen, x: number) {
  pen.begin(x);
  const roof = 1.44, eaves = 1.08;
  pen.line(0.26, 0).line(0.26, roof);
  const big = 1.28;
  pen.through([[0.2, roof + 0.3], ...FANCY.map(([fx, fy]): [number, number] => [0.36 + fx * big, roof + 0.42 + fy * big])]).gem(0.05);
  pen.curve(2.66, roof + 0.62, 2.62, roof + 0.2, 2.54, roof).line(2.7, eaves);
  const flaps = 9;
  for (let i = 0; i < flaps; i++) {
    const a = lerp(2.7, 0.1, i / flaps), b = lerp(2.7, 0.1, (i + 1) / flaps);
    pen.curve(a, eaves - 0.13, b, eaves - 0.13, b, eaves);
    if (i < flaps - 1) pen.gem(0.036);
  }
  pen.line(0.26, roof).line(2.54, roof).line(2.54, 0);
  // The door, then the window beside it.
  pen.line(2.3, 0).line(2.3, 0.84).line(1.86, 0.84).line(1.86, 0.44).gem(0.04).line(1.86, 0.0).line(1.58, 0.0).line(1.58, 0.82).line(0.48, 0.82).line(0.48, 0.26).line(1.52, 0.26);
  pen.line(1.52, 0.05).line(1.9, 0.05).line(2.9, 0);
}
