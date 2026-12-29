import { clamp, lerp, smooth, span } from "@/lib/jewel/math";

/** Something the chain can't go through: a line of text, or a button. */
export type Box = { left: number; right: number; top: number; bottom: number };

/** A page with a chain on it, in pixels from its top left corner. */
export type Page = {
  width: number;
  height: number;
  /** How many pixels one unit is. */
  unit: number;
  /** The line the chain is on: how far down, and the edges it runs between. */
  y: number;
  left: number;
  right: number;
  /** The lines of text and the buttons under it: left, top, right and bottom. */
  words: readonly (readonly number[])[];
};

/** The bowl, and how a link is made, for a bowl and a link one unit in size. */
type Parts = { bowl: number; wall: number; pitch: number; reach: number; wide: number; thin: number };

/**
 * Finds the chain a way down past the words, and says where the bowl has to be to catch it. If there is a gap between them
 * it goes through that. If not, it goes off the right-hand end of them.
 */
export function route(page: Page, size: number, parts: Parts) {
  const { width, height, unit, words } = page;
  const round = parts.wide * size * 1.12;
  // The outsides of the end links line up with the margins.
  const long = Math.min(9.6, (page.right - page.left) / unit - 2 * parts.reach * size + parts.pitch * size);
  const count = Math.round(long / (parts.pitch * size));
  // A longer chain needs a bigger bowl.
  const grow = clamp(long / 5.2, 0.5, 1.4);

  const spans = words.map(([left, , right]) => [left, right]).sort((a, b) => a[0] - b[0]);
  let gap = [0, 0], end = -Infinity;
  for (const [left, right] of spans) {
    if (end > -Infinity && left - end > gap[1] - gap[0]) gap = [end, left];
    end = Math.max(end, right);
  }
  if (end === -Infinity) gap = [page.left, page.right];
  const through = gap[1] - gap[0] > round * 5 * unit;
  const over = through ? (gap[0] + gap[1]) / 2 : end + round * unit * 1.15;
  const x = through ? over : Math.min(over - 0.3 * grow * unit, width - 0.95 * grow * unit);
  const floor = Math.max(0, ...words.map(([, , , bottom]) => bottom));
  const y = Math.max(height * 0.885, floor + 22);

  // A line that is shorter than one below it counts as being as long, or the chain would catch on the longer one.
  const boxes: Box[] = words.map(([l, t, r, b]) => {
    const under = words.filter((w) => w[1] >= t && (through ? w[0] < over === l < over : true));
    const right = l < over ? Math.max(...under.map((w) => w[2])) : r;
    const left = l < over ? l : Math.min(...under.map((w) => w[0]));
    return { left: (left - x) / unit, right: (right - x) / unit, top: (y - t) / unit, bottom: (y - b) / unit };
  });
  if (through) {
    // In a very wide gap the chain is held up on both sides until it is near the bowl, or it would come down all round it.
    const top = Math.max(...boxes.map((b) => b.top), (y - page.y) / unit - round * 1.6), half = 1.12 * grow;
    const from = (gap[0] - x) / unit, to = (gap[1] - x) / unit;
    if (from < -half) boxes.push({ left: from - 0.1, right: -half, top, bottom: top - 0.03 }, { left: half, right: to + 0.1, top, bottom: top - 0.03 });
  }
  return {
    /** Where the middle of the bowl's rim is on the page, in pixels, and how big the bowl is. */
    bowl: { x, y, grow },
    chain: {
      count,
      gap: long / count,
      wide: parts.wide * size,
      thin: parts.thin * size,
      x: ((page.left + page.right) / 2 - x) / unit - long / 2 + long / count / 2,
      y: (y - page.y) / unit,
      boxes,
      bowl: parts.bowl * grow,
      wall: parts.wall * grow,
      past: through ? "gap" : "end",
      over: (over - x) / unit,
    } satisfies Options as Options,
  };
}

type Options = {
  /** How many links there are, and how far apart. */
  count: number;
  gap: number;
  /** From the middle of a link to its edge: across the flat of it, and through it. */
  wide: number;
  thin: number;
  /** Where the first link is. The others are in a line to the right of it. */
  x: number;
  y: number;
  /** The words under it. */
  boxes: Box[];
  /** Inside radius of the bowl it lands in, and how thick that is. Its middle is at 0, 0, 0 and its rim is level with that. */
  bowl: number;
  wall: number;
  /** Where it goes down: through a gap between the words, which is over the middle of the bowl, or past the right-hand end of them. */
  past: "gap" | "end";
  /** How far across the middle of that is. */
  over: number;
};

const FRAME = 1 / 60;
/** Each frame is worked out in this many smaller steps, which is what keeps the chain from stretching. */
const PARTS = 14;
const GRAVITY = 11;
/** It is always at rest by then. */
const LONGEST = 5;
/** How far it can bend from one link to the next. */
const BEND = Math.cos(0.42);

/**
 * A chain that lets go of its place under a headline, lands on the words below as if they were solid, slides off them and
 * piles up in a bowl. The whole fall is worked out once and kept, so that scrolling can play it at any speed, either way.
 */
export class Fall {
  /** How long it takes, in seconds. Known once it has all been worked out. */
  length = LONGEST;
  done = false;
  private readonly frames: Float32Array[] = [];
  private readonly at: Float64Array;
  private readonly was: Float64Array;
  /** Where everything was as the frame began. */
  private readonly start: Float64Array;
  private readonly speed: Float64Array;
  private readonly face: Float64Array;
  private readonly next: Float64Array;
  /** How long ago the last of it went in. */
  private inside = 0;

  constructor(private readonly o: Options) {
    const { count, gap, x, y } = o;
    this.at = new Float64Array(count * 3);
    this.was = new Float64Array(count * 3);
    this.start = new Float64Array(count * 3);
    this.speed = new Float64Array(count * 3);
    this.face = new Float64Array(count * 3);
    this.next = new Float64Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.at[i * 3] = x + i * gap;
      this.at[i * 3 + 1] = y;
      this.face[i * 3 + 2] = 1;
    }
    this.keep();
  }

  /** Works out all of it. It takes a few hundredths of a second. */
  work() {
    while (!this.done) this.frame();
    return this;
  }

  /** Where every link is at a time in the fall: its middle, and the way its flat side faces. Six numbers for each. */
  read(time: number, to: Float32Array) {
    const { frames } = this;
    const f = clamp(time / FRAME, 0, frames.length - 1);
    const i = Math.min(frames.length - 2, Math.floor(f));
    if (i < 0) return to.set(frames[0]);
    const a = frames[i], b = frames[i + 1], k = f - i;
    for (let j = 0; j < to.length; j++) to[j] = a[j] + (b[j] - a[j]) * k;
  }

  private keep() {
    const { count } = this.o;
    const one = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        one[i * 6 + k] = this.at[i * 3 + k];
        one[i * 6 + 3 + k] = this.face[i * 3 + k];
      }
    }
    this.frames.push(one);
  }

  private frame() {
    const { at, start, speed, o } = this;
    const time = (this.frames.length - 1) * FRAME;
    const h = FRAME / PARTS;
    start.set(at);
    for (let k = 0; k < PARTS; k++) {
      this.move(time + k * h, h);
      this.hold(k % 2 === 0);
      if (k % 3 === 0) this.pile();
      this.touch();
      this.settle(h);
    }
    // Once all of it is in the bowl it comes to rest, and then it's over.
    let top = -Infinity;
    for (let i = 0; i < o.count; i++) top = Math.max(top, at[i * 3 + 1]);
    this.inside = top < -0.12 * o.bowl || this.inside > 0.3 ? this.inside + FRAME : 0;
    const loose = 1 - smooth(span(this.inside, 0.3, 1));
    for (let i = 0; i < at.length; i++) {
      at[i] = start[i] + (at[i] - start[i]) * loose;
      speed[i] *= loose;
    }
    this.turn();
    this.keep();
    if (!loose || time > LONGEST) {
      this.done = true;
      this.length = (this.frames.length - 1) * FRAME;
    }
  }

  /** Gravity, and a hand to guide it. */
  private move(time: number, h: number) {
    const { at, was, speed, o } = this;
    const { count, over, past, bowl } = o;
    if (past === "end" && at[count * 3 - 2] > o.y - 0.5) {
      // There is nothing for it to fall through, so its end is drawn over the edge first.
      for (let i = Math.max(0, count - 6); i < count; i++) {
        const a = i * 3;
        if (at[a] < over) speed[a] += 15 * h;
        else speed[a + 1] -= 9 * h;
      }
    }
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      const x = at[a], y = at[a + 1];
      speed[a + 1] -= GRAVITY * h;
      if (y < o.y - 0.12 && y > 0) speed[a] -= (x - (past === "gap" ? 0 : over * 0.7)) * 9 * h;
      if (y < 0.1) {
        // Inside the bowl it is laid round in a coil. Once all of it is in, it loses what speed it has left.
        const deep = smooth(span(y, 0.1, -bowl * 0.5));
        const turn = time * 7.5, stir = 8.2 * bowl * deep * (1 - smooth(span(this.inside, 0, 0.25)));
        speed[a] += Math.cos(turn) * stir * h;
        speed[a + 2] += Math.sin(turn) * stir * 1.5 * h;
        const slow = Math.exp(-h * lerp(0.4, lerp(3.2, 11, smooth(span(this.inside, 0.05, 0.7))), deep));
        for (let k = 0; k < 3; k++) speed[a + k] *= slow;
      }
      for (let k = 0; k < 3; k++) {
        was[a + k] = at[a + k];
        at[a + k] += speed[a + k] * h;
      }
    }
  }

  /** Every link stays joined to the next, and bends only so far. */
  private hold(forward: boolean) {
    const { at, o } = this;
    const { count, gap } = o;
    const least = 2 * gap * BEND;
    for (let n = 0; n < count - 1; n++) {
      const i = forward ? n : count - 2 - n;
      const a = i * 3, b = a + 3;
      let dx = at[b] - at[a], dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2];
      let d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const want = d > gap ? gap : d < gap * 0.86 ? gap * 0.86 : d;
      if (want !== d) {
        const k = ((d - want) / d) * 0.5;
        at[a] += dx * k;
        at[a + 1] += dy * k;
        at[a + 2] += dz * k;
        at[b] -= dx * k;
        at[b + 1] -= dy * k;
        at[b + 2] -= dz * k;
      }
      if (i + 2 >= count) continue;
      const c = a + 6;
      dx = at[c] - at[a];
      dy = at[c + 1] - at[a + 1];
      dz = at[c + 2] - at[a + 2];
      d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      if (d >= least) continue;
      const k = ((d - least) / d) * 0.25;
      at[a] += dx * k;
      at[a + 1] += dy * k;
      at[a + 2] += dz * k;
      at[c] -= dx * k;
      at[c + 1] -= dy * k;
      at[c + 2] -= dz * k;
    }
  }

  /** Where it lies over itself, the links lie flat on top of each other. */
  private pile() {
    const { at, face, o } = this;
    const { count, wide, thin } = o;
    const high = thin * 1.9, across = wide * 1.75;
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      if (at[a + 1] > 0.05) continue;
      for (let j = i + 3; j < count; j++) {
        const b = j * 3;
        const dx = at[b] - at[a], dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > across * across) continue;
        const same = face[a] * face[b] + face[a + 1] * face[b + 1] + face[a + 2] * face[b + 2] < 0 ? -1 : 1;
        let nx = face[a] + face[b] * same, ny = face[a + 1] + face[b + 1] * same, nz = face[a + 2] + face[b + 2] * same;
        const n = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= n;
        ny /= n;
        nz /= n;
        const up = dx * nx + dy * ny + dz * nz;
        const flat = Math.max(0, d2 - up * up);
        const e = Math.sqrt((up * up) / (high * high) + flat / (across * across));
        if (e >= 1) continue;
        // The quickest way out from one another.
        const u = up / (high * high), f = 1 / (across * across);
        let gx = nx * u + (dx - nx * up) * f, gy = ny * u + (dy - ny * up) * f, gz = nz * u + (dz - nz * up) * f;
        const g2 = gx * gx + gy * gy + gz * gz;
        if (g2 < 1e-9) {
          gx = nx;
          gy = ny;
          gz = nz;
        }
        const push = Math.min(0.01, ((1 - e) * Math.max(e, 0.2)) / Math.max(g2, 1)) * 0.5;
        at[a] -= gx * push;
        at[a + 1] -= gy * push;
        at[a + 2] -= gz * push;
        at[b] += gx * push;
        at[b + 1] += gy * push;
        at[b + 2] += gz * push;
      }
    }
  }

  /** What it runs into. */
  private touch() {
    const { at, o } = this;
    const { count, wide, thin, boxes, bowl, wall } = o;
    const round = wide * 1.12;
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      let x = at[a], y = at[a + 1];
      if (y > 0) {
        // The words. The chain stays in the plane of the page until it is past them.
        at[a + 2] *= 0.9;
        for (const box of boxes) {
          const cx = clamp(x, box.left, box.right), cy = clamp(y, box.bottom, box.top);
          let nx = x - cx, ny = y - cy;
          let d = Math.hypot(nx, ny);
          if (d >= round) continue;
          if (d < 1e-6) {
            nx = 0;
            ny = 1;
            d = 0;
            y = box.top;
          } else {
            nx /= d;
            ny /= d;
          }
          at[a] = x + nx * (round - d);
          at[a + 1] = y + ny * (round - d);
          this.rub(a, nx, ny, 0, round - d, 0.03);
          x = at[a];
          y = at[a + 1];
        }
        // Whatever is on its way down comes in over the bowl.
        const near = smooth(span(y, Math.min(o.y * 0.6, bowl), 0));
        if (near > 0) x += (clamp(x, -bowl * 0.78, bowl * 0.78) - x) * 0.2 * near;
        at[a] = x;
        at[a + 1] = y;
      }
      // The rim, and then the inside of the bowl.
      const z = at[a + 2];
      const out = Math.hypot(x, z) || 1e-6;
      const ring = bowl + wall / 2;
      const rx = x - (x / out) * ring, rz = z - (z / out) * ring;
      const near = Math.hypot(rx, y, rz);
      const clear = wall / 2 + thin * 1.4;
      if (near < clear) {
        const k = (clear - near) / (near || 1);
        at[a] += rx * k;
        at[a + 1] += y * k;
        at[a + 2] += rz * k;
        this.rub(a, rx / near, y / near, rz / near, clear - near, 0.1);
      }
      if (at[a + 1] < 0) {
        const far = Math.hypot(at[a], at[a + 1], at[a + 2]);
        const most = bowl - thin * 1.15;
        if (far > most) {
          const nx = -at[a] / far, ny = -at[a + 1] / far, nz = -at[a + 2] / far;
          at[a] += nx * (far - most);
          at[a + 1] += ny * (far - most);
          at[a + 2] += nz * (far - most);
          this.rub(a, nx, ny, nz, far - most, 0.55);
        }
      }
    }
  }

  /** Takes back some of the sliding, where it is pressed against something. */
  private rub(a: number, nx: number, ny: number, nz: number, pressed: number, grip: number) {
    const { at, was } = this;
    const dx = at[a] - was[a], dy = at[a + 1] - was[a + 1], dz = at[a + 2] - was[a + 2];
    const along = dx * nx + dy * ny + dz * nz;
    const sx = dx - nx * along, sy = dy - ny * along, sz = dz - nz * along;
    const slid = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (slid < 1e-9) return;
    const k = Math.min(1, (pressed * grip) / slid);
    at[a] -= sx * k;
    at[a + 1] -= sy * k;
    at[a + 2] -= sz * k;
  }

  private settle(h: number) {
    const { at, was, speed } = this;
    for (let i = 0; i < at.length; i++) speed[i] = clamp((at[i] - was[i]) / h, -14, 14);
  }

  /** On the way down it faces us. In the bowl it turns to lie flat. */
  private turn() {
    const { at, face, next, o } = this;
    const { count, bowl } = o;
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      const x = at[a], y = at[a + 1], z = at[a + 2];
      const far = Math.hypot(x, y, z) || 1;
      const lying = smooth(span(y, -bowl * 0.1, -bowl * 0.62));
      let nx = (-x / far) * lying, ny = (-y / far) * lying, nz = (-z / far) * lying + (1 - lying);
      const ease = lerp(0.3, 0.16, lying);
      nx = face[a] + (nx - face[a]) * ease;
      ny = face[a + 1] + (ny - face[a + 1]) * ease;
      nz = face[a + 2] + (nz - face[a + 2]) * ease;
      const before = Math.max(0, i - 1) * 3, after = Math.min(count - 1, i + 1) * 3;
      nx = nx * 0.6 + (face[before] + face[after]) * 0.2;
      ny = ny * 0.6 + (face[before + 1] + face[after + 1]) * 0.2;
      nz = nz * 0.6 + (face[before + 2] + face[after + 2]) * 0.2;
      let tx = at[after] - at[before], ty = at[after + 1] - at[before + 1], tz = at[after + 2] - at[before + 2];
      const t = Math.hypot(tx, ty, tz) || 1;
      tx /= t;
      ty /= t;
      tz /= t;
      const d = nx * tx + ny * ty + nz * tz;
      nx -= tx * d;
      ny -= ty * d;
      nz -= tz * d;
      const n = Math.hypot(nx, ny, nz) || 1;
      next[a] = nx / n;
      next[a + 1] = ny / n;
      next[a + 2] = nz / n;
    }
    face.set(next);
  }
}
