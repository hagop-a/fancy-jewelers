import * as THREE from "three";
import type { Point2 } from "./cuts";
import { clamp } from "./math";

/**
 * Turns anything that can be drawn on a 2D canvas into a cast metal shape with
 * stones set across its face. Working from a drawing means overlapping letters
 * fuse into one piece by themselves, and any typeface or language works.
 */

export type StoneSpot = { x: number; y: number; r: number };
export type Drawing = { width: number; height: number; paint: (c: CanvasRenderingContext2D) => void };

/** One number for every pixel of a drawing. */
export class Field {
  readonly data: Float32Array;
  constructor(
    readonly width: number,
    readonly height: number,
    data?: Float32Array,
  ) {
    this.data = data ?? new Float32Array(width * height);
  }
  at(x: number, y: number) {
    const cx = Math.min(this.width - 1, Math.max(0, Math.round(x)));
    const cy = Math.min(this.height - 1, Math.max(0, Math.round(y)));
    return this.data[cy * this.width + cx];
  }
}

/**
 * A shape, held as the distance from every pixel to its outline: positive in the
 * metal, negative outside it. Edges, offsets and stone rows all come from this.
 */
export type Shape = Field;

let shared: HTMLCanvasElement | null = null;

/** Draws a shape. */
export function paint({ width, height, paint: draw }: Drawing): Shape {
  shared ??= document.createElement("canvas");
  shared.width = width;
  shared.height = height;
  const c = shared.getContext("2d", { willReadFrequently: true })!;
  c.clearRect(0, 0, width, height);
  c.fillStyle = c.strokeStyle = "#000";
  c.lineJoin = c.lineCap = "round";
  c.save();
  draw(c);
  c.restore();
  const pixels = c.getImageData(0, 0, width, height).data;
  const inside = new Float32Array(width * height);
  const outside = new Float32Array(width * height);
  for (let i = 0; i < inside.length; i++) {
    // A pixel that is only partly covered says how far through it the edge runs.
    const covered = pixels[i * 4 + 3] / 255;
    const past = (covered - 0.5) ** 2;
    inside[i] = covered >= 1 ? FAR : covered > 0.5 ? past : 0;
    outside[i] = covered <= 0 ? FAR : covered < 0.5 ? past : 0;
  }
  nearest(inside, width, height);
  nearest(outside, width, height);
  for (let i = 0; i < inside.length; i++) inside[i] = Math.sqrt(inside[i]) - Math.sqrt(outside[i]);
  return new Field(width, height, inside);
}

const FAR = 1e10;

/** Squared distance from every pixel to the nearest zero, in place (Felzenszwalb's transform). */
function nearest(grid: Float32Array, w: number, h: number) {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const pass = (start: number, stride: number, length: number) => {
    for (let q = 0; q < length; q++) f[q] = grid[start + q * stride];
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < length; q++) {
      let s = 0;
      do {
        const r = v[k];
        s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r);
      } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while (z[k + 1] < q) k++;
      grid[start + q * stride] = Math.min(FAR, (q - v[k]) * (q - v[k]) + f[v[k]]);
    }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
}

/** The same shape with its outline moved outward by some pixels, corners rounded. */
export const grow = ({ width, height, data }: Shape, by: number): Shape => new Field(width, height, data.map((d) => d + by));

/** Two shapes as one. */
export const union = (a: Shape, b: Shape): Shape =>
  new Field(a.width, a.height, a.data.map((d, i) => Math.max(d, b.data[i])));

/** Rounds off corners slightly, as casting and polishing would. */
export function soften(field: Field, passes = 3) {
  const { width: w, height: h } = field;
  let source = field.data;
  for (let pass = 0; pass < passes; pass++) {
    const next = source.slice();
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        next[i] =
          (source[i] * 4 +
            (source[i - 1] + source[i + 1] + source[i - w] + source[i + w]) * 2 +
            source[i - w - 1] + source[i - w + 1] + source[i + w - 1] + source[i + w + 1]) / 16;
      }
    }
    source = next;
  }
  return new Field(w, h, source);
}

export type CastOptions = {
  /** Size of a pixel, and the pixel that lands at (0, 0). */
  scale: number;
  origin: Point2;
  depth: number;
  /** Height of the rounded edge. */
  bevel: number;
  /** How far in from the outline the rounding reaches. The same as its height if left out. */
  reach?: number;
};

/** Pixels between points of the mesh, and steps around the rounded edge. */
const STEP = 3;
const ROUNDS = 5;

/**
 * Casts a shape in metal: a flat face with a rounded edge, standing on the wall
 * behind it. Every point's height and slope come straight from its distance to the
 * outline, so strokes thinner than the rounding become ridges rather than folding
 * over themselves the way an inset outline would.
 */
export function cast(shape: Shape, o: CastOptions) {
  const { width: w, height: h, data } = soften(shape);
  const { scale, origin, depth, bevel } = o;
  const across = o.reach ?? bevel;
  const edge = across / scale;
  const levels = Array.from({ length: ROUNDS }, (_, k) => edge * (1 - Math.cos((((k + 1) / ROUNDS) * Math.PI) / 2)));
  // Slopes are measured over a wider span on a wide rounding, so opposite sides blend in the middle.
  const reach = Math.max(3, Math.round(edge * 0.3));

  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];

  const sample = (x: number, y: number) => {
    const cx = clamp(x, 0, w - 1.001);
    const cy = clamp(y, 0, h - 1.001);
    const x0 = Math.floor(cx), y0 = Math.floor(cy);
    const fx = cx - x0, fy = cy - y0;
    const i = y0 * w + x0;
    return (
      (data[i] * (1 - fx) + data[i + 1] * fx) * (1 - fy) + (data[i + w] * (1 - fx) + data[i + w + 1] * fx) * fy
    );
  };
  const add = (x: number, y: number, d: number) => {
    // `out` runs from 1 at the outline to 0 where the face is flat.
    const out = clamp(1 - d / edge);
    const up = Math.sqrt(1 - out * out);
    let nx = 0, ny = 0, nz = 1;
    if (out > 0) {
      // Outward is downhill. Pixels count down the page and the metal's y goes up, so y flips.
      const lean = (bevel * out) / (reach * 2);
      nx = (sample(x - reach, y) - sample(x + reach, y)) * lean;
      ny = (sample(x, y + reach) - sample(x, y - reach)) * lean;
      nz = across * up;
      const length = Math.hypot(nx, ny, nz);
      if (length > 1e-9) {
        nx /= length;
        ny /= length;
        nz /= length;
      } else nz = 1;
    }
    position.push((x - origin[0]) * scale, (origin[1] - y) * scale, depth - bevel + bevel * up);
    normal.push(nx, ny, nz);
    return position.length / 3 - 1;
  };
  /** The same point where it meets the wall. */
  const foot = (k: number) => {
    position.push(position[k * 3], position[k * 3 + 1], 0);
    normal.push(normal[k * 3], normal[k * 3 + 1], normal[k * 3 + 2]);
    return position.length / 3 - 1;
  };

  const cols = Math.floor((w - 1) / STEP) + 1;
  const rows = Math.floor((h - 1) / STEP) + 1;
  const made = new Int32Array(cols * rows).fill(-1);
  const height = (n: number) => data[Math.floor(n / cols) * STEP * w + (n % cols) * STEP];
  const node = (n: number) => {
    if (made[n] < 0) made[n] = add((n % cols) * STEP, Math.floor(n / cols) * STEP, height(n));
    return made[n];
  };
  const face = (a: number, b: number, c: number, ccw: boolean) => {
    if (a === b || b === c || a === c) return;
    if (ccw) index.push(a, b, c);
    else index.push(a, c, b);
  };
  /** Where the distance reaches `level` on the way from one mesh point to another. */
  const cut = (a: number, b: number, level: number) => {
    const da = height(a), db = height(b);
    const t = db === da ? 0 : (level - da) / (db - da);
    const ax = (a % cols) * STEP, ay = Math.floor(a / cols) * STEP;
    const bx = (b % cols) * STEP, by = Math.floor(b / cols) * STEP;
    return add(ax + (bx - ax) * t, ay + (by - ay) * t, level);
  };

  /** One triangle of the mesh, sliced along the outline and along each step of the rounding. */
  const slice = (a: number, b: number, c: number) => {
    const da = height(a), db = height(b), dc = height(c);
    if (da <= 0 && db <= 0 && dc <= 0) return;
    if (da >= edge && db >= edge && dc >= edge) return face(node(a), node(b), node(c), false);
    // Sorted from the lowest up, so each slice runs from the long side to a short one.
    let [low, mid, top] = [a, b, c];
    let ccw = false;
    if (height(low) > height(mid)) [low, mid, ccw] = [mid, low, !ccw];
    if (height(mid) > height(top)) [mid, top, ccw] = [top, mid, !ccw];
    if (height(low) > height(mid)) [low, mid, ccw] = [mid, low, !ccw];
    const dLow = height(low), dMid = height(mid), dTop = height(top);
    const short = (level: number) => (level < dMid ? cut(low, mid, level) : cut(mid, top, level));

    let p: number, q: number;
    let passed = false;
    if (dLow > 0) {
      p = q = node(low);
    } else {
      p = cut(low, top, 0);
      q = short(0);
      const [l, r] = ccw ? [p, q] : [q, p];
      const lf = foot(l), rf = foot(r);
      index.push(lf, rf, r, lf, r, l);
      passed = dMid <= 0;
    }
    for (const level of [...levels.filter((l) => l > dLow && l < dTop), Infinity]) {
      const last = level === Infinity;
      const p2 = last ? node(top) : cut(low, top, level);
      const q2 = last ? p2 : short(level);
      if (!passed && dMid <= level) {
        const m = node(mid);
        face(p, q, m, ccw);
        face(p, m, q2, ccw);
        passed = true;
      } else face(p, q, q2, ccw);
      face(p, q2, p2, ccw);
      p = p2;
      q = q2;
    }
  };

  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i, b = a + 1, d = a + cols, c = d + 1;
      // Alternate the diagonal so curves lean neither way. Listed clockwise as seen from the front.
      if ((i + j) % 2) {
        slice(a, b, d);
        slice(b, c, d);
      } else {
        slice(a, b, c);
        slice(a, c, d);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Traces the lines where a field crosses `level`. The inside is kept on the left. */
function contours(field: Field, level: number): Point2[][] {
  const { width: w, height: h, data } = field;
  // Every crossing lies on a grid edge; key edges as 2 * index (rightward) or + 1 (downward).
  const next = new Map<number, number>();
  const points = new Map<number, Point2>();
  const across = (x: number, y: number) => {
    const key = (y * w + x) * 2;
    if (!points.has(key)) {
      const a = data[y * w + x], b = data[y * w + x + 1];
      points.set(key, [x + (level - a) / (b - a), y]);
    }
    return key;
  };
  const down = (x: number, y: number) => {
    const key = (y * w + x) * 2 + 1;
    if (!points.has(key)) {
      const a = data[y * w + x], b = data[(y + 1) * w + x];
      points.set(key, [x, y + (level - a) / (b - a)]);
    }
    return key;
  };
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x;
      const tl = data[i] >= level, tr = data[i + 1] >= level;
      const bl = data[i + w] >= level, br = data[i + w + 1] >= level;
      const code = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const t = () => across(x, y), b = () => across(x, y + 1);
      const l = () => down(x, y), r = () => down(x + 1, y);
      switch (code) {
        case 1: next.set(b(), l()); break;
        case 2: next.set(r(), b()); break;
        case 3: next.set(r(), l()); break;
        case 4: next.set(t(), r()); break;
        case 5: next.set(t(), l()); next.set(b(), r()); break;
        case 6: next.set(t(), b()); break;
        case 7: next.set(t(), l()); break;
        case 8: next.set(l(), t()); break;
        case 9: next.set(b(), t()); break;
        case 10: next.set(l(), b()); next.set(r(), t()); break;
        case 11: next.set(r(), t()); break;
        case 12: next.set(l(), r()); break;
        case 13: next.set(b(), r()); break;
        case 14: next.set(l(), b()); break;
      }
    }
  }
  const loops: Point2[][] = [];
  while (next.size) {
    const first = next.keys().next().value!;
    const loop: Point2[] = [];
    let at: number | undefined = first;
    while (at !== undefined && next.has(at)) {
      loop.push(points.get(at)!);
      const to: number = next.get(at)!;
      next.delete(at);
      at = to;
    }
    if (loop.length > 6) loops.push(loop);
  }
  return loops;
}

/**
 * Packs round stones into a shape: a row that follows the edge, then as many full
 * size stones as fit inside it, then smaller ones in the gaps. `edge` stops after the first row.
 */
export function setStones(shape: Shape, o: { scale: number; origin: Point2; radius: number; rim: number; edge?: boolean }): StoneSpot[] {
  const r = o.radius / o.scale;
  const rim = o.rim / o.scale;
  const cell = r * 2;
  const cols = Math.ceil(shape.width / cell) + 2;
  const buckets: StoneSpot[][] = Array.from({ length: cols * (Math.ceil(shape.height / cell) + 2) }, () => []);
  const spots: StoneSpot[] = [];
  const limit = 1400;
  const bucket = (x: number, y: number) => (Math.floor(y / cell) + 1) * cols + Math.floor(x / cell) + 1;

  const free = (x: number, y: number, radius: number, slack: number) => {
    const middle = bucket(x, y);
    for (let row = middle - cols; row <= middle + cols; row += cols) {
      for (let k = row - 1; k <= row + 1; k++) {
        for (const s of buckets[k] ?? []) {
          const apart = (s.r + radius) * slack;
          if ((s.x - x) ** 2 + (s.y - y) ** 2 < apart * apart) return false;
        }
      }
    }
    return true;
  };
  const place = (x: number, y: number, radius: number) => {
    const spot = { x, y, r: radius };
    buckets[bucket(x, y)].push(spot);
    spots.push(spot);
  };

  for (const loop of contours(shape, r + rim)) {
    const lengths = loop.map((p, i) => {
      const q = loop[(i + 1) % loop.length];
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    const total = lengths.reduce((a, b) => a + b, 0);
    const count = Math.floor(total / (r * 2.04));
    if (count < 1) continue;
    const gap = total / count;
    let walked = 0, target = 0;
    for (let i = 0; i < loop.length; i++) {
      while (target <= walked + lengths[i] && target < total - gap * 0.5) {
        const t = lengths[i] ? (target - walked) / lengths[i] : 0;
        const q = loop[(i + 1) % loop.length];
        const x = loop[i][0] + (q[0] - loop[i][0]) * t;
        const y = loop[i][1] + (q[1] - loop[i][1]) * t;
        if (free(x, y, r, 0.97)) place(x, y, r);
        target += gap;
      }
      walked += lengths[i];
    }
  }
  for (const size of o.edge ? [] : [1, 0.8, 0.62, 0.47]) {
    const radius = r * size;
    const step = Math.max(1, radius * 0.28);
    for (let y = 0; y < shape.height && spots.length < limit; y += step) {
      for (let x = 0; x < shape.width; x += step) {
        if (shape.at(x, y) >= radius + rim * 0.7 && free(x, y, radius, 1)) place(x, y, radius);
      }
    }
  }
  return spots.map((s) => ({
    x: (s.x - o.origin[0]) * o.scale,
    y: (o.origin[1] - s.y) * o.scale,
    r: s.r * o.scale,
  }));
}

/**
 * Joins loose pieces, such as the dot of an i, to the main body with a short bar
 * `thickness` pixels wide, so what is drawn could really be made.
 */
export function joined(shape: Shape, thickness: number): Shape {
  const bars = bridges(shape);
  if (!bars.length) return shape;
  return union(
    shape,
    paint({
      width: shape.width,
      height: shape.height,
      paint: (c) => {
        c.lineWidth = thickness;
        for (const [a, b] of bars) {
          c.beginPath();
          c.moveTo(...a);
          c.lineTo(...b);
          c.stroke();
        }
      },
    }),
  );
}

/** The shortest bars that would tie every loose part to the biggest one, in pixels. */
function bridges(shape: Shape): [Point2, Point2][] {
  const f = 4;
  const w = Math.floor(shape.width / f);
  const h = Math.floor(shape.height / f);
  const label = new Int32Array(w * h);
  const solid = (x: number, y: number) => shape.data[y * f * shape.width + x * f] >= 0;
  const parts: Point2[][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (label[y * w + x] || !solid(x, y)) continue;
      const part: Point2[] = [];
      const queue: Point2[] = [[x, y]];
      label[y * w + x] = parts.length + 1;
      while (queue.length) {
        const [cx, cy] = queue.pop()!;
        part.push([cx, cy]);
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || label[ny * w + nx] || !solid(nx, ny)) continue;
          label[ny * w + nx] = parts.length + 1;
          queue.push([nx, ny]);
        }
      }
      parts.push(part);
    }
  }
  if (parts.length < 2) return [];
  const edge = (part: Point2[]) =>
    part.filter(([x, y]) =>
      [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nx = x + dx, ny = y + dy;
        return nx < 0 || ny < 0 || nx >= w || ny >= h || !label[ny * w + nx];
      }),
    );
  parts.sort((a, b) => b.length - a.length);
  let body = edge(parts[0]);
  const loose = parts.slice(1).filter((p) => p.length > 3).map(edge);
  const bars: [Point2, Point2][] = [];
  while (loose.length) {
    let best = Infinity, which = 0;
    let bar: [Point2, Point2] = [[0, 0], [0, 0]];
    loose.forEach((part, i) => {
      for (const a of part) {
        for (const b of body) {
          const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
          if (d < best) {
            best = d;
            which = i;
            bar = [a, b];
          }
        }
      }
    });
    bars.push([[bar[0][0] * f, bar[0][1] * f], [bar[1][0] * f, bar[1][1] * f]]);
    body = body.concat(loose[which]);
    loose.splice(which, 1);
  }
  return bars;
}
