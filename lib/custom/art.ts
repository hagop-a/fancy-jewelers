import { clamp } from "../jewel/math";

/**
 * A customer's drawing, kept as lines rather than pixels. That makes it small
 * enough to travel in a link, and sharp at any size when it is cast.
 */

/** Drawings live on a square this many units across. */
export const PAD = 512;

export type Dot = [number, number];
export type Stroke = { width: number; erase: boolean; points: Dot[] };
export type Art = {
  /** Everything is repeated across the middle, left to right. */
  mirror: boolean;
  /** Closed shapes are solid instead of outlined. */
  solid: boolean;
  strokes: Stroke[];
  /** Edges traced from a picture. Where one sits inside another, it is a hole. */
  outlines: Dot[][];
};

export const BLANK: Art = { mirror: false, solid: false, strokes: [], outlines: [] };
export const isBlank = (art: Art) => !art.outlines.length && !art.strokes.some((s) => !s.erase);

/** Line widths on offer, in pad units. The middle one is just wide enough for a row of stones. */
export const WIDTHS = [22, 40, 68] as const;

/** Enough for a detailed sketch, and still a link that can be sent in a text. */
const MOST_DOTS = 1400;

/** Drops points that do not change the line by more than `slack` (Douglas and Peucker's method). */
export function simplify(points: Dot[], slack: number): Dot[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const spans: [number, number][] = [[0, points.length - 1]];
  while (spans.length) {
    const [a, b] = spans.pop()!;
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax, dy = points[b][1] - ay;
    const length = Math.hypot(dx, dy);
    let worst = slack, split = -1;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] - ax, py = points[i][1] - ay;
      const away = length < 1e-6 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / length;
      if (away > worst) {
        worst = away;
        split = i;
      }
    }
    if (split < 0) continue;
    keep[split] = 1;
    spans.push([a, split], [split, b]);
  }
  return points.filter((_, i) => keep[i]);
}

/** Draws the art into a canvas already scaled so that PAD units fit where it belongs. */
export function paintArt(c: CanvasRenderingContext2D, art: Art) {
  c.lineCap = c.lineJoin = "round";
  if (art.outlines.length) {
    const path = new Path2D();
    for (const outline of art.outlines) smoothLoop(path, outline);
    c.fill(path, "evenodd");
  }
  for (const stroke of art.strokes) {
    c.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
    c.lineWidth = stroke.width;
    for (const flip of art.mirror ? [false, true] : [false]) {
      const points = flip ? stroke.points.map(([x, y]): Dot => [PAD - x, y]) : stroke.points;
      const path = line(points);
      if (art.solid && !stroke.erase && points.length > 3) c.fill(path);
      c.stroke(path);
    }
  }
  c.globalCompositeOperation = "source-over";
}

/** Runs through the midpoints, so corners between recorded points come out as curves. */
export function line(points: Dot[]) {
  const path = new Path2D();
  const [first] = points;
  path.moveTo(first[0], first[1]);
  if (points.length < 3) {
    const end = points[1] ?? first;
    path.lineTo(end[0] + 0.01, end[1]);
    return path;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    if (i === points.length - 2) path.quadraticCurveTo(x, y, nx, ny);
    else path.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  return path;
}

/** Real corners stay sharp; everything else is rounded through its midpoints. */
function smoothLoop(path: Path2D, points: Dot[]) {
  const n = points.length;
  if (n < 3) return;
  const mid = (a: Dot, b: Dot): Dot => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(points[n - 1], points[0]);
  path.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const before = points[(i + n - 1) % n], here = points[i], after = points[(i + 1) % n];
    const next = mid(here, after);
    const ax = here[0] - before[0], ay = here[1] - before[1];
    const bx = after[0] - here[0], by = after[1] - here[1];
    const turn = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
    if (turn < 0.5) {
      path.lineTo(here[0], here[1]);
      path.lineTo(next[0], next[1]);
    } else path.quadraticCurveTo(here[0], here[1], next[0], next[1]);
  }
  path.closePath();
}

const whole = (n: number) => Math.round(clamp(n, 0, PAD - 1));

/** Packs a drawing into text that is safe in a web address. */
export function packArt(art: Art): string {
  const bytes: number[] = [(art.mirror ? 1 : 0) | (art.solid ? 2 : 0)];
  const number = (n: number) => {
    while (n > 127) {
      bytes.push((n & 127) | 128);
      n >>>= 7;
    }
    bytes.push(n);
  };
  const run = (points: Dot[]) => {
    const tidy: Dot[] = points.map(([x, y]) => [whole(x), whole(y)]);
    number(tidy.length);
    tidy.forEach(([x, y], i) => {
      if (!i) {
        number(x);
        return number(y);
      }
      // Each point is stored as its distance from the last, with the sign in the lowest bit.
      for (const step of [x - tidy[i - 1][0], y - tidy[i - 1][1]]) number(step < 0 ? -step * 2 - 1 : step * 2);
    });
  };
  number(art.strokes.length);
  for (const stroke of art.strokes) {
    bytes.push((stroke.erase ? 128 : 0) | Math.min(127, Math.round(stroke.width)));
    run(stroke.points);
  }
  number(art.outlines.length);
  art.outlines.forEach(run);
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Unpacks a drawing. Anything that is not one comes back as null. */
export function unpackArt(packed: string): Art | null {
  if (!/^[\w-]{4,9000}$/.test(packed)) return null;
  try {
    const text = atob(packed.replace(/-/g, "+").replace(/_/g, "/"));
    let at = 0;
    let dots = 0;
    const byte = () => {
      if (at >= text.length) throw new Error("cut short");
      return text.charCodeAt(at++);
    };
    const number = () => {
      let n = 0;
      for (let shift = 0; shift < 28; shift += 7) {
        const b = byte();
        n |= (b & 127) << shift;
        if (b < 128) return n;
      }
      throw new Error("too long");
    };
    const run = () => {
      const count = number();
      dots += count;
      if (!count || dots > MOST_DOTS * 2) throw new Error("too much");
      const points: Dot[] = [];
      let x = 0, y = 0;
      for (let i = 0; i < count; i++) {
        if (!i) {
          x = number();
          y = number();
        } else {
          const dx = number(), dy = number();
          x += dx & 1 ? -(dx + 1) / 2 : dx / 2;
          y += dy & 1 ? -(dy + 1) / 2 : dy / 2;
        }
        if (x < 0 || y < 0 || x >= PAD || y >= PAD) throw new Error("off the pad");
        points.push([x, y]);
      }
      return points;
    };
    const flags = byte();
    const strokes: Stroke[] = [];
    for (let n = number(); n > 0; n--) {
      const head = byte();
      strokes.push({ erase: head > 127, width: Math.max(2, head & 127), points: run() });
    }
    const outlines: Dot[][] = [];
    for (let n = number(); n > 0; n--) outlines.push(run());
    return { mirror: Boolean(flags & 1), solid: Boolean(flags & 2), strokes, outlines };
  } catch {
    return null;
  }
}

/** Thins a drawing out, a little more each time, until it is light enough to share. */
export function lighten(art: Art): Art {
  let slack = 0.9;
  let next = art;
  const count = (a: Art) => [...a.strokes.map((s) => s.points), ...a.outlines].reduce((sum, p) => sum + p.length, 0);
  for (let i = 0; i < 6; i++, slack *= 1.6) {
    next = {
      ...art,
      strokes: art.strokes.map((s) => ({ ...s, points: simplify(s.points, slack) })),
      outlines: art.outlines.map((o) => simplify(o, slack)).filter((o) => o.length > 2),
    };
    if (count(next) <= MOST_DOTS) break;
  }
  return next;
}
