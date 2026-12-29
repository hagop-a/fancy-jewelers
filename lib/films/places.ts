import { lerp } from "@/lib/jewel/math";
import type { Pen } from "./pen";

/** The places in Sam's life, each drawn without lifting the pen. They stand on the ground, with their left side at `x`. */

/** Up past the end of the headline and round in a curl, with room for a diamond in the middle of it. Then off to the right. */
export function curl(pen: Pen) {
  pen.begin(0).line(1.5, 0);
  pen.curve(2.24, 0, 2.6, 0.24, 2.62, 0.78).curve(2.64, 1.5, 2.3, 2.06, 1.66, 2.06).curve(1.18, 2.06, 0.84, 1.76, 0.84, 1.42);
  pen.curve(0.84, 1.08, 1.12, 0.84, 1.48, 0.84).curve(1.82, 0.84, 2.06, 1.08, 2.06, 1.4).curve(2.06, 1.62, 1.9, 1.78, 1.68, 1.78);
  /** Where the line stops while the headline is up. */
  const end = pen.points.length;
  pen.curve(1.36, 1.78, 1.4, 1.42, 1.86, 1.4).curve(2.9, 1.34, 2.7, 0.02, 3.6, 0);
  return end;
}
/** The middle of the curl. */
export const EYE = [1.46, 1.42] as const;

/** A cedar of Lebanon, like the one on the flag: a thick trunk, and flat layers spreading wide on either side of it. */
export function cedar(pen: Pen, x: number) {
  pen.begin(x);
  const c = 1.38;
  /** The top edge of a layer, in tufts, from where the line is through each of these. */
  const tufts = (points: [number, number][]) => {
    for (const [px, py] of points) {
      const [ax, ay] = pen.here;
      const lift = 0.13 + Math.abs(px - ax) * 0.12;
      pen.curve(ax + (px - ax) * 0.12, ay + lift, px - (px - ax) * 0.12, py + lift, px, py);
    }
  };
  /** The flat underside of one, out to its tip or back to the trunk. */
  const under = (px: number, py: number) => {
    const [ax, ay] = pen.here;
    pen.curve(lerp(ax, px, 0.35), ay - 0.05, lerp(ax, px, 0.7), py - 0.08, px, py);
  };
  pen.line(c - 0.42, 0).curve(c - 0.22, 0.02, c - 0.17, 0.14, c - 0.15, 0.6);
  under(0.1, 0.7);
  pen.gem(0.052);
  tufts([[0.34, 0.88], [0.68, 0.94], [1.0, 0.95], [c - 0.12, 0.98]]);
  pen.line(c - 0.11, 1.1);
  under(0.4, 1.2);
  pen.gem(0.052);
  tufts([[0.66, 1.38], [0.98, 1.41], [c - 0.09, 1.42]]);
  pen.line(c - 0.08, 1.54);
  under(0.66, 1.66);
  pen.gem(0.052);
  tufts([[0.86, 1.86], [1.12, 2.02]]);
  tufts([[c, 2.08]]);
  pen.gem(0.08);
  tufts([[1.66, 2.0], [1.94, 1.84], [2.14, 1.62]]);
  pen.gem(0.052);
  under(c + 0.08, 1.5);
  pen.line(c + 0.09, 1.38);
  tufts([[1.82, 1.38], [2.16, 1.32], [2.42, 1.12]]);
  pen.gem(0.052);
  under(c + 0.11, 1.02);
  pen.line(c + 0.12, 0.9);
  tufts([[1.86, 0.88], [2.22, 0.84], [2.5, 0.78], [2.7, 0.6]]);
  pen.gem(0.052);
  under(c + 0.15, 0.52);
  pen.curve(c + 0.17, 0.14, c + 0.22, 0.02, c + 0.42, 0).line(c * 2, 0);
}

/** Canada's maple leaf, in the proportions of the flag. */
export function maple(pen: Pen, x: number) {
  pen.begin(x);
  const half: [number, number, boolean?][] = [
    [-90, 2030], [-45, 1167], [-156, 1069], [-1015, 1220, true], [-899, 900], [-919, 827], [-1860, 65, true], [-1648, -34], [-1614, -113],
    [-1800, -685, true], [-1258, -570], [-1185, -608], [-1080, -855, true], [-657, -401], [-546, -458], [-750, -1510, true], [-423, -1321], [-332, -1348],
  ];
  const s = 2.2 / 4030;
  const c = 1.32;
  const at = (px: number, py: number): [number, number] => [c + px * s, (2030 - py) * s];
  pen.line(at(-240, 0)[0], 0);
  for (const [px, py, tip] of half) {
    pen.line(...at(px, py));
    if (tip) pen.gem(0.05);
  }
  pen.line(...at(0, -2000)).gem(0.075);
  for (const [px, py, tip] of [...half].reverse()) {
    pen.line(...at(-px, py));
    if (tip) pen.gem(0.05);
  }
  pen.line(at(240, 0)[0], 0).line(c * 2, 0);
}

/** Detroit from the river: the Ambassador Bridge, the towers downtown, the Renaissance Center. And a heart. */
export function detroit(pen: Pen, x: number) {
  pen.begin(x);
  const box = (l: number, r: number, h: number) => pen.line(l, 0).line(l, h).line(r, h).line(r, 0);
  // The bridge: up one tower, along the cable, up the next.
  pen.line(0.05, 0.22).curve(0.24, 0.34, 0.38, 0.6, 0.46, 1.04).gem(0.045).line(0.46, 0).line(0.54, 0).line(0.54, 1.04);
  pen.curve(0.68, 0.42, 1.2, 0.42, 1.34, 1.04).gem(0.045).line(1.34, 0).line(1.42, 0).line(1.42, 1.04).curve(1.5, 0.6, 1.62, 0.36, 1.78, 0.26).line(1.78, 0);
  // Penobscot, with its steps and the ball on top.
  pen.line(1.92, 0).line(1.92, 1.06).line(1.99, 1.06).line(1.99, 1.26).line(2.06, 1.26).line(2.06, 1.42).line(2.11, 1.42).line(2.11, 1.74).gem(0.062);
  pen.line(2.11, 1.42).line(2.16, 1.42).line(2.16, 1.26).line(2.23, 1.26).line(2.23, 1.06).line(2.3, 1.06).line(2.3, 0);
  // Its neighbour with the gables.
  pen.line(2.42, 0).line(2.42, 1.4).line(2.52, 1.64).gem(0.04).line(2.6, 1.42).line(2.68, 1.64).gem(0.04).line(2.78, 1.4).line(2.78, 0);
  // The Renaissance Center: shorter towers round a tall one.
  box(2.92, 3.12, 1.16);
  pen.line(3.22, 0).line(3.22, 1.74).curve(3.23, 1.84, 3.32, 1.86, 3.4, 1.86).gem(0.055).curve(3.48, 1.86, 3.57, 1.84, 3.58, 1.74).line(3.58, 0);
  box(3.68, 3.88, 1.16);
  // And the love of his life.
  pen.line(4.1, 0).curve(4.24, 0, 4.34, 0.02, 4.42, 0.09);
  pen.curve(4.1, 0.34, 3.94, 0.5, 4.01, 0.7).curve(4.08, 0.86, 4.34, 0.86, 4.43, 0.65).gem(0.055);
  pen.curve(4.52, 0.86, 4.78, 0.86, 4.85, 0.7).curve(4.92, 0.5, 4.76, 0.34, 4.46, 0.09);
  pen.curve(4.54, 0.02, 4.64, 0, 4.76, 0).line(5, 0);
}

/** How many years the shop was in the Advance Building. There is a window for each of them. */
export const YEARS = 33;

/** The Advance Building in Southfield: five floors of offices, and a diamond set in every window. */
export function advance(pen: Pen, x: number) {
  pen.begin(x);
  const left = 0.2, right = 2.58, roof = 1.9, over = 0.09;
  const floors = 5, across = 7;
  const floor = roof / floors, room = (right - left) / across;
  const w = 0.215, h = 0.215, sill = 0.09;
  // Up the wall, and round the edge of the roof.
  pen.line(left, 0).line(left, roof).line(left - over, roof).line(left - over, roof + 0.1).line(right + over, roof + 0.1).line(right + over, roof).line(left, roof);
  // Along one floor and back along the next, and once round every window on the way.
  for (let f = floors - 1; f >= 0; f--) {
    const y = f * floor + sill;
    const on = (floors - 1 - f) % 2 === 0;
    const wall = on ? right : left;
    pen.line(on ? left : right, y);
    for (let i = 0; i < across; i++) {
      const middle = on ? left + (i + 0.5) * room : right - (i + 0.5) * room;
      const end = middle + (on ? w / 2 : -w / 2), start = middle * 2 - end;
      // The front door is on the ground floor, as wide as two of them.
      if (f === 0 && i === 2) {
        const [a, b] = [middle - w / 2, middle + room + w / 2];
        pen.line(a, y).line(a, 0).line(a, h + sill).line((a + b) / 2, h + sill).line((a + b) / 2, 0).line((a + b) / 2, h + sill).line(b, h + sill).line(b, 0).line(b, y);
        i++;
        continue;
      }
      pen.line(end, y).line(end, y + h).line(middle, y + h).gem(w / 2 - 0.028, 0, -h / 2).line(start, y + h).line(start, y).line(end, y);
    }
    pen.line(wall, y);
  }
  // The other wall, up and down again.
  pen.line(right, roof).line(right, 0).line(2.86, 0);
}
