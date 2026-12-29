import * as THREE from "three";
import { clamp, lerp, smooth, span } from "@/lib/jewel/math";

/** Something stiff: balls that stand for its shape, seen from its own middle, and where it is and how it is turned to begin with. */
export type Body = { balls: readonly THREE.Vector3[]; ball: number; scale: number; at: THREE.Vector3; turn: THREE.Quaternion };

type Options = {
  /** Lengths of chain, as the places their links start from. */
  chains: readonly THREE.Vector3[][];
  /** Half as thick as a link is, for when it runs into things. */
  link: number;
  bodies: readonly Body[];
  /** The words. They are solid but for a gap this far to each side of 0, from `top` down to `bottom`. */
  gap: { half: number; top: number; bottom: number };
  /** Inside radius of the bowl, and how thick it is. Its middle is at 0, 0, 0 and its rim is level with that. */
  bowl: number;
  wall: number;
};

const FRAME = 1 / 60;
/** Each frame is worked out in this many smaller steps, which is what keeps the chain from stretching. */
const PARTS = 9;
const GRAVITY = 10;
/** The air slows things a little, or they would be gone before they had been seen. */
const AIR = 1.5;
/** It is always at rest by then. */
const LONGEST = 5.5;

/** What is kept of a stiff body between one step and the next. */
type Stiff = { first: number; count: number; own: Float64Array; at: THREE.Vector3; turn: THREE.Quaternion; middle: THREE.Vector3 };

/**
 * Loose jewelry falling through a gap in a headline and landing in a bowl: lengths of chain, and stiff things such as rings.
 * The whole fall is worked out once and kept, so that scrolling can play it at any speed, either way.
 */
export class Tumble {
  /** How long it takes, in seconds. */
  length = 0;
  /** How many links there are in all. */
  readonly count: number;
  private readonly frames: Float32Array[] = [];
  private readonly at: Float64Array;
  private readonly was: Float64Array;
  private readonly start: Float64Array;
  private readonly speed: Float64Array;
  /** How far apart neighbouring links are. 0 at the end of a chain. */
  private readonly rest: Float64Array;
  /** How big each ball is, and which body it belongs to. Links have -1. */
  private readonly size: Float64Array;
  private readonly owner: Int16Array;
  private readonly stiff: Stiff[] = [];
  private readonly total: number;
  /** How long ago the last of it went in. */
  private inside = 0;
  private readonly s = { a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(), m: new Float64Array(9) };

  constructor(private readonly o: Options) {
    const { chains, bodies, link } = o;
    this.count = chains.reduce((sum, chain) => sum + chain.length, 0);
    this.total = this.count + bodies.reduce((sum, body) => sum + body.balls.length, 0);
    const { count, total } = this;
    this.at = new Float64Array(total * 3);
    this.was = new Float64Array(total * 3);
    this.start = new Float64Array(total * 3);
    this.speed = new Float64Array(total * 3);
    this.rest = new Float64Array(count);
    this.size = new Float64Array(total).fill(link);
    this.owner = new Int16Array(total).fill(-1);
    let i = 0;
    for (const chain of chains) {
      chain.forEach((p, k) => {
        p.toArray(this.at, i * 3);
        this.rest[i++] = k < chain.length - 1 ? p.distanceTo(chain[k + 1]) : 0;
      });
    }
    bodies.forEach((body, b) => {
      const n = body.balls.length;
      const middle = new THREE.Vector3();
      for (const p of body.balls) middle.addScaledVector(p, body.scale / n);
      const own = new Float64Array(n * 3);
      const one: Stiff = { first: i, count: n, own, at: new THREE.Vector3(), turn: body.turn.clone(), middle };
      body.balls.forEach((p, k) => {
        this.s.a.copy(p).multiplyScalar(body.scale);
        this.s.b.copy(this.s.a).sub(middle).toArray(own, k * 3);
        this.s.a.applyQuaternion(body.turn).add(body.at).toArray(this.at, i * 3);
        this.size[i] = body.ball * body.scale;
        this.owner[i++] = b;
      });
      this.stiff.push(one);
    });
    for (const body of this.stiff) this.fit(body);
    this.keep();
    while (!this.length) this.frame();
  }

  /** Where every link is at a time in the fall, three numbers for each. */
  links(time: number, to: Float32Array) {
    const [a, b, k] = this.between(time);
    for (let j = 0; j < this.count * 3; j++) to[j] = a[j] + (b[j] - a[j]) * k;
  }

  /** Where one of the stiff things is at a time in the fall, and how it is turned. */
  body(i: number, time: number, at: THREE.Vector3, turn: THREE.Quaternion) {
    const [a, b, k] = this.between(time);
    const o = this.count * 3 + i * 7;
    at.fromArray(a, o).lerp(this.s.a.fromArray(b, o), k);
    turn.fromArray(a, o + 3).slerp(this.s.q.fromArray(b, o + 3), k);
  }

  private between(time: number): [Float32Array, Float32Array, number] {
    const { frames } = this;
    const f = clamp(time / FRAME, 0, frames.length - 1);
    const i = Math.min(frames.length - 2, Math.floor(f));
    return [frames[i], frames[i + 1], f - i];
  }

  private keep() {
    const { count, stiff, at } = this;
    const one = new Float32Array(count * 3 + stiff.length * 7);
    for (let i = 0; i < count * 3; i++) one[i] = at[i];
    stiff.forEach((body, b) => {
      const o = count * 3 + b * 7;
      // Kept as the place of the thing's own middle, which isn't quite the middle of its balls.
      this.s.a.copy(body.middle).applyQuaternion(body.turn).negate().add(body.at).toArray(one, o);
      body.turn.toArray(one, o + 3);
    });
    this.frames.push(one);
  }

  private frame() {
    const { at, start, speed, stiff, total, o } = this;
    const time = (this.frames.length - 1) * FRAME;
    const h = FRAME / PARTS;
    start.set(at);
    for (let k = 0; k < PARTS; k++) {
      this.move(time + k * h, h);
      this.hold(k % 2 === 0);
      this.hold(k % 2 !== 0);
      if (k % 2 === 0) this.meet();
      this.touch();
      for (const body of stiff) this.stiffen(body);
      this.settle(h);
    }
    let top = -Infinity;
    for (let i = 0; i < total; i++) top = Math.max(top, at[i * 3 + 1]);
    // Once all of it is in the bowl it comes to rest, and then it's over.
    this.inside = top < 0.02 * o.bowl || this.inside > 0.4 ? this.inside + FRAME : 0;
    const loose = 1 - smooth(span(this.inside, 0.45, 1.3));
    for (let i = 0; i < at.length; i++) {
      at[i] = start[i] + (at[i] - start[i]) * loose;
      speed[i] *= loose;
    }
    for (const body of stiff) this.fit(body);
    this.keep();
    if (!loose || time > LONGEST) this.length = (this.frames.length - 1) * FRAME;
  }

  /** Gravity, the air, and a hand to guide it. */
  private move(time: number, h: number) {
    const { at, was, speed, total, o } = this;
    const { gap, bowl } = o;
    const air = Math.exp(-AIR * h);
    const done = smooth(span(this.inside, 0, 0.6));
    for (let i = 0; i < total; i++) {
      const a = i * 3;
      const x = at[a], y = at[a + 1], z = at[a + 2];
      speed[a + 1] -= GRAVITY * h;
      if (y > gap.top - 0.1) {
        // Over the words it slides toward the gap.
        speed[a] -= clamp(x * 9, -7, 7) * h;
        speed[a] *= 1 - 0.6 * h;
      } else if (y > 0) {
        speed[a] -= x * 5 * h;
        speed[a + 2] -= z * 7 * h;
      }
      if (y > 0) for (let k = 0; k < 3; k++) speed[a + k] *= air;
      else {
        // In the bowl the chain is laid round in a coil, and everything loses what speed it has left.
        const deep = smooth(span(y, 0.05, -bowl * 0.5));
        if (this.owner[i] < 0) {
          const turn = time * 6.5, stir = 5.5 * bowl * deep * (1 - done);
          speed[a] += Math.cos(turn) * stir * h;
          speed[a + 2] += Math.sin(turn) * stir * h;
        }
        const slow = Math.exp(-h * lerp(0.6, lerp(2.4, 10, done), deep));
        for (let k = 0; k < 3; k++) speed[a + k] *= slow;
      }
      for (let k = 0; k < 3; k++) {
        was[a + k] = at[a + k];
        at[a + k] += speed[a + k] * h;
      }
    }
  }

  /** Every link stays joined to the next. */
  private hold(forward: boolean) {
    const { at, rest, count } = this;
    for (let n = 0; n < count - 1; n++) {
      const i = forward ? n : count - 2 - n;
      const far = rest[i];
      if (!far) continue;
      const a = i * 3, b = a + 3;
      const dx = at[b] - at[a], dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const want = d > far ? far : d < far * 0.7 ? far * 0.7 : d;
      if (want === d) continue;
      const k = ((d - want) / d) * 0.5;
      at[a] += dx * k;
      at[a + 1] += dy * k;
      at[a + 2] += dz * k;
      at[b] -= dx * k;
      at[b + 1] -= dy * k;
      at[b + 2] -= dz * k;
    }
  }

  /** In the bowl nothing goes through anything else. */
  private meet() {
    const { at, size, owner, total } = this;
    for (let i = 0; i < total; i++) {
      const a = i * 3;
      if (at[a + 1] > 0.15) continue;
      for (let j = i + 1; j < total; j++) {
        if (owner[i] >= 0 ? owner[i] === owner[j] : owner[j] < 0 && j - i < 3) continue;
        const b = j * 3;
        const reach = (size[i] + size[j]) * 0.98;
        const dx = at[b] - at[a];
        if (dx > reach || dx < -reach) continue;
        const dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > reach * reach || d2 < 1e-10) continue;
        const d = Math.sqrt(d2);
        // A link gives way to anything heavier than itself.
        const [mine, its] = owner[i] < 0 && owner[j] >= 0 ? [0.85, 0.15] : [0.5, 0.5];
        const push = Math.min(0.012, reach - d) / d;
        at[a] -= dx * push * mine;
        at[a + 1] -= dy * push * mine;
        at[a + 2] -= dz * push * mine;
        at[b] += dx * push * its;
        at[b + 1] += dy * push * its;
        at[b + 2] += dz * push * its;
      }
    }
  }

  /** The words, the rim and the inside of the bowl. */
  private touch() {
    const { at, size, owner, total, o } = this;
    const { gap, bowl, wall } = o;
    for (let i = 0; i < total; i++) {
      const a = i * 3, r = size[i];
      const x = at[a], y = at[a + 1];
      if (y > gap.bottom - r && Math.abs(x) > gap.half - r) {
        // The nearest place on whichever half of the words it is next to.
        const side = x < 0 ? -1 : 1;
        const cx = side * Math.max(gap.half, Math.abs(x)), cy = clamp(y, gap.bottom, gap.top);
        let nx = x - cx, ny = y - cy;
        const d = Math.hypot(nx, ny);
        if (d < r) {
          if (d < 1e-6) {
            // It is inside them, so it goes out by the nearer way.
            const up = gap.top - y < Math.abs(x) - gap.half;
            nx = up ? 0 : -side;
            ny = up ? 1 : 0;
            at[a] = up ? x : side * (gap.half - r);
            at[a + 1] = up ? gap.top + r : y;
          } else {
            nx /= d;
            ny /= d;
            at[a] = cx + nx * r;
            at[a + 1] = cy + ny * r;
          }
          this.rub(a, nx, ny, 0, r - d, 0.02);
        }
      }
      if (at[a + 1] > gap.bottom) {
        // It stays in the plane of the page until it is past them.
        at[a + 2] = clamp(at[a + 2], -0.45, 0.45);
        continue;
      }
      // Whatever is on its way down comes in over the bowl.
      const near = smooth(span(at[a + 1], gap.bottom, 0));
      const out = Math.hypot(at[a], at[a + 2]) || 1e-6;
      const most = bowl * 0.84;
      if (at[a + 1] > -0.02 && out > most) {
        const k = 1 - (1 - most / out) * 0.3 * near;
        at[a] *= k;
        at[a + 2] *= k;
      }
      // The rim.
      const wide = Math.hypot(at[a], at[a + 2]) || 1e-6;
      const ring = bowl + wall / 2;
      const rx = at[a] - (at[a] / wide) * ring, rz = at[a + 2] - (at[a + 2] / wide) * ring;
      const d = Math.hypot(rx, at[a + 1], rz);
      const clear = wall / 2 + r;
      if (d < clear) {
        const k = (clear - d) / (d || 1);
        const ry = at[a + 1];
        at[a] += rx * k;
        at[a + 1] += ry * k;
        at[a + 2] += rz * k;
        this.rub(a, rx / d, ry / d, rz / d, clear - d, 0.1);
      }
      if (at[a + 1] < 0) {
        const far = Math.hypot(at[a], at[a + 1], at[a + 2]);
        const deepest = bowl - r;
        if (far > deepest) {
          const nx = -at[a] / far, ny = -at[a + 1] / far, nz = -at[a + 2] / far;
          at[a] += nx * (far - deepest);
          at[a + 1] += ny * (far - deepest);
          at[a + 2] += nz * (far - deepest);
          this.rub(a, nx, ny, nz, far - deepest, owner[i] < 0 ? 0.5 : 0.3);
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

  /** Finds the place and the turn that best match where a stiff body's balls have got to. */
  private fit(body: Stiff) {
    const { at } = this;
    const { m, a: way, q } = this.s;
    const { first, count, own, turn } = body;
    let x = 0, y = 0, z = 0;
    for (let i = first; i < first + count; i++) {
      x += at[i * 3];
      y += at[i * 3 + 1];
      z += at[i * 3 + 2];
    }
    body.at.set(x / count, y / count, z / count);
    m.fill(0);
    for (let k = 0; k < count; k++) {
      const i = (first + k) * 3;
      const px = at[i] - body.at.x, py = at[i + 1] - body.at.y, pz = at[i + 2] - body.at.z;
      for (let c = 0; c < 3; c++) {
        const by = own[k * 3 + c];
        m[c * 3] += px * by;
        m[c * 3 + 1] += py * by;
        m[c * 3 + 2] += pz * by;
      }
    }
    // Turns the last answer until its three directions line up with those of the balls.
    for (let n = 0; n < 6; n++) {
      way.set(0, 0, 0);
      let along = 1e-9;
      for (let c = 0; c < 3; c++) {
        const [ux, uy, uz] = this.column(turn, c);
        const mx = m[c * 3], my = m[c * 3 + 1], mz = m[c * 3 + 2];
        way.x += uy * mz - uz * my;
        way.y += uz * mx - ux * mz;
        way.z += ux * my - uy * mx;
        along += ux * mx + uy * my + uz * mz;
      }
      way.divideScalar(Math.abs(along));
      const angle = way.length();
      if (angle < 1e-7) break;
      turn.premultiply(q.setFromAxisAngle(way.divideScalar(angle), Math.min(angle, 0.6))).normalize();
    }
  }

  /** One of the three directions of a turn. */
  private column({ x, y, z, w }: THREE.Quaternion, c: number): [number, number, number] {
    if (c === 0) return [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
    if (c === 1) return [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
    return [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
  }

  /** Puts a stiff body's balls back into its shape. */
  private stiffen(body: Stiff) {
    this.fit(body);
    const { at } = this;
    const { a } = this.s;
    for (let k = 0; k < body.count; k++) a.fromArray(body.own, k * 3).applyQuaternion(body.turn).add(body.at).toArray(at, (body.first + k) * 3);
  }

  private settle(h: number) {
    const { at, was, speed } = this;
    for (let i = 0; i < at.length; i++) speed[i] = clamp((at[i] - was[i]) / h, -12, 12);
  }
}
