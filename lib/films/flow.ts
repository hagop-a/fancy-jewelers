import * as THREE from "three";
import type { Point2 } from "@/lib/jewel/cuts";
import { clamp, lerp, smooth, span } from "@/lib/jewel/math";
import type { Placement } from "@/lib/jewel/parts";
import { cast, Field, setStones, soften, type Shape } from "@/lib/jewel/relief";
import { createMetal } from "@/lib/jewel/studio";
import { EMBER, type Clock } from "./foundry";
import { patch } from "./reveal";
import { chance } from "./scene";

/** How the edge of the gold is rounded off: how high it stands, and how far in from the edge that takes. */
type Round = { high: number; wide: number };

/** The straight bar under the headline. */
export class Bar {
  constructor(
    readonly left: number,
    readonly right: number,
    readonly up: number,
    readonly half: number,
  ) {}
}

/** A shape for the gold to run into and set as. Everything about it is measured from its middle. */
export class Form {
  /** A picture of how far every place is from the outline, and what turns a place into a place on that. */
  readonly map: THREE.DataTexture;
  readonly fit: THREE.Vector4;
  /** Where the diamonds go: a row of them just inside the edge. */
  readonly spots: Placement[] = [];
  readonly top: number;
  readonly bottom: number;
  readonly soft: Shape;

  constructor(
    readonly shape: Shape,
    readonly o: { scale: number; origin: Point2; round: Round; depth: number; stone: { radius: number; rim: number } },
  ) {
    const { scale, origin, round, depth, stone } = o;
    const { width: w, height: h } = shape;
    const soft = (this.soft = soften(shape));
    const data = new Uint16Array(w * h);
    let top = h, bottom = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = soft.data[y * w + x];
        data[(h - 1 - y) * w + x] = THREE.DataUtils.toHalfFloat(d * scale);
        if (d > 0) {
          if (y < top) top = y;
          if (y > bottom) bottom = y;
        }
      }
    }
    this.top = (origin[1] - top) * scale;
    this.bottom = (origin[1] - bottom) * scale;
    this.map = picture(data, w, h);
    this.fit = new THREE.Vector4(1 / (scale * w), 1 / (scale * h), (origin[0] + 0.5) / w, 1 - (origin[1] + 0.5) / h);

    // Each diamond leans the way the gold does where it sits.
    for (const { x, y, r } of setStones(shape, { scale, origin, ...stone, edge: true })) {
      const px = x / scale + origin[0], py = origin[1] - y / scale;
      const reach = Math.max(3, (round.wide / scale) * 0.3);
      const gx = soft.at(px + reach, py) - soft.at(px - reach, py), gy = soft.at(px, py - reach) - soft.at(px, py + reach);
      const out = clamp(1 - (soft.at(px, py) * scale) / round.wide), up = Math.sqrt(1 - out * out);
      const facing = new THREE.Vector3((-gx * round.high * out) / (2 * reach), (-gy * round.high * out) / (2 * reach), round.wide * up).normalize();
      this.spots.push({
        position: new THREE.Vector3(x, y, depth - round.high + round.high * up).addScaledVector(facing, r * 0.2),
        facing,
        size: r,
        roll: this.spots.length * 0.7,
      });
    }
  }

  get round() {
    return this.o.round;
  }

  /** The highest and the lowest gold there is straight up and down from a place, or nothing if there is none. */
  column(x: number): [number, number] | null {
    const { soft, o } = this;
    const px = Math.round(x / o.scale + o.origin[0]);
    if (px < 0 || px >= soft.width) return null;
    let top = -1, bottom = -1;
    for (let y = 0; y < soft.height; y++) {
      if (soft.data[y * soft.width + px] <= 0) continue;
      if (top < 0) top = y;
      bottom = y;
    }
    return top < 0 ? null : [(o.origin[1] - top) * o.scale, (o.origin[1] - bottom) * o.scale];
  }

  /** The nearest place well inside the gold. */
  within(x: number, y: number): Point2 {
    const { soft, o } = this;
    const px = x / o.scale + o.origin[0], py = o.origin[1] - y / o.scale;
    const deep = Math.min(o.round.wide * 0.4, 0.05) / o.scale;
    let best: Point2 = [x, y], near = Infinity;
    for (let j = 2; j < soft.height; j += 4) {
      for (let i = 2; i < soft.width; i += 4) {
        const far = (i - px) ** 2 + (j - py) ** 2;
        if (far < near && soft.data[j * soft.width + i] > deep) [near, best] = [far, [(i - o.origin[0]) * o.scale, (o.origin[1] - j) * o.scale]];
      }
    }
    return best;
  }

  /** The same thing as a solid piece of metal, front and back. */
  solid(metal: THREE.Material) {
    const { scale, origin, round, depth } = this.o;
    const geometry = cast(this.shape, { scale, origin, depth, bevel: round.high, reach: round.wide });
    const front = new THREE.Mesh(geometry, metal), back = new THREE.Mesh(geometry, metal);
    back.scale.z = -0.3;
    const piece = new THREE.Group();
    piece.add(front, back);
    return piece;
  }

  dispose() {
    this.map.dispose();
  }
}

/** Numbers as a picture that can be read in between its pixels. */
function picture(data: Uint16Array, w: number, h: number, format: THREE.PixelFormat = THREE.RedFormat) {
  const texture = new THREE.DataTexture(data, w, h, format, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
const half = THREE.DataUtils.toHalfFloat;

/** Pixels of a drawing to a cell of the picture below, and the cells it can run on to from each, up to a knight's move away. */
const CELL = 4;
const MOVES = Array.from({ length: 25 }, (_, k) => [(k % 5) - 2, Math.floor(k / 5) - 2]).filter(([x, y]) => x % 2 || y % 2);

/**
 * The order in which gold gets to every part of a shape, running out from a few places in it: it goes quickest downhill, and along
 * the middle of a stroke. Followed backward it is the order in which the shape empties again.
 */
class Order {
  readonly map: THREE.DataTexture;
  readonly fit: THREE.Vector4;
  /** How far each part of it is along, from first to last. */
  private readonly ranks: Float32Array;

  constructor(
    { soft, o }: Form,
    from: readonly { x: number; y: number; after: number }[],
    /** How far it is to go up, across and down, against going the same way on the level. */
    pace: { up: number; down: number },
  ) {
    const { scale, origin } = o;
    const w = Math.ceil(soft.width / CELL), h = Math.ceil(soft.height / CELL), n = w * h;
    const unit = CELL * scale;
    const deep = new Float32Array(n);
    let most = 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) most = Math.max(most, (deep[j * w + i] = soft.at((i + 0.5) * CELL, (j + 0.5) * CELL)));
    const cost = MOVES.map(([x, y]) => {
      const far = Math.hypot(x, y);
      return far * (y < 0 ? lerp(1, pace.up, -y / far) : lerp(1, pace.down, y / far));
    });
    const fine = 2 / Math.min(1, pace.up, pace.down);
    const far = new Float32Array(n).fill(Infinity);
    const waiting: (number[] | undefined)[] = [];
    const reach = (i: number, d: number) => {
      far[i] = d;
      (waiting[Math.floor(d * fine)] ??= []).push(i);
    };
    for (const { x, y, after } of from) {
      const i = clamp(Math.floor((x / scale + origin[0]) / CELL), 0, w - 1), j = clamp(Math.floor((origin[1] - y / scale) / CELL), 0, h - 1);
      reach(Math.floor(j) * w + Math.floor(i), after / unit);
    }
    for (let turn = 0; turn < waiting.length; turn++) {
      const now = waiting[turn];
      for (let k = 0; now && k < now.length; k++) {
        const c = now[k], d = far[c];
        if (Math.floor(d * fine) < turn) continue;
        const x = c % w, y = (c - x) / w;
        for (let m = 0; m < MOVES.length; m++) {
          const nx = x + MOVES[m][0], ny = y + MOVES[m][1];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const next = ny * w + nx;
          if (deep[next] <= -1) continue;
          // It drags along the sides.
          const e = d + cost[m] * (1 + 0.5 * (1 - clamp(deep[next] / Math.min(most, 24))) ** 2);
          if (e < far[next] - 1e-4) reach(next, e);
        }
      }
    }
    const ranks: number[] = [];
    let last = 0;
    for (let c = 0; c < n; c++) if (far[c] < Infinity) last = Math.max(last, far[c]);
    for (let c = 0; c < n; c++) if (deep[c] > 0) ranks.push(far[c] < Infinity ? far[c] * unit : last * unit);
    this.ranks = Float32Array.from(ranks).sort();

    // Outside the outline it goes by what is nearest, so that it can be read right up to the edge and past it.
    const around = (c: number) => {
      const x = c % w, y = (c - x) / w, near: number[] = [];
      for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) near.push(j * w + i);
      return near;
    };
    let rim = new Set<number>();
    for (let c = 0; c < n; c++) if (far[c] < Infinity) for (const o of around(c)) if (far[o] === Infinity) rim.add(o);
    while (rim.size) {
      const found: [number, number][] = [];
      const beyond = new Set<number>();
      for (const c of rim) {
        let sum = 0, many = 0;
        for (const o of around(c)) {
          if (far[o] < Infinity) [sum, many] = [sum + far[o], many + 1];
          else if (!rim.has(o)) beyond.add(o);
        }
        found.push([c, sum / many]);
      }
      for (const [c, d] of found) far[c] = d;
      rim = beyond;
    }
    const smoothed = soften(new Field(w, h, far), 5).data;
    const data = new Uint16Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[(h - 1 - y) * w + x] = half(smoothed[y * w + x] * unit);
    this.map = picture(data, w, h);
    this.fit = new THREE.Vector4(1 / (scale * w * CELL), 1 / (scale * h * CELL), (origin[0] + 0.5) / (w * CELL), 1 - (origin[1] + 0.5) / (h * CELL));
  }

  /** How far it has got when this much of the shape is full, from 0 to 1. */
  at(full: number) {
    const { ranks } = this;
    if (full <= 0) return -1;
    const k = clamp(full) * (ranks.length - 1), i = Math.floor(k);
    // At the end it goes on a little, so that the last of it is as round as the rest.
    return lerp(ranks[i], ranks[Math.min(i + 1, ranks.length - 1)], k - i) + 0.45 * smooth(span(full, 0.9, 1));
  }

  dispose() {
    this.map.dispose();
  }
}

/** How fast the gold leaves, and how it speeds up as it falls, by how much of a whole pour goes by. */
const OUT = 1.8, PULL = 78;
const fallen = (time: number) => OUT * time + 0.5 * PULL * time * time;
const falling = (far: number) => (far > 0 ? (Math.sqrt(OUT * OUT + 2 * PULL * far) - OUT) / PULL : 0);

/** At most this many streams, this many loose drops, and this many steps along each stream and along the bar. */
const MANY = 5, DROPS = 26, LONG = 384;

/** One stream: where it leaves and where it lands, how thick it is, and when it starts, stops and first lands. */
type Stream = { x: number; y: number; tx: number; ty: number; thick: number; leave: number; stop: number };

/** A shape somewhere on the page. */
type Side<R> = { rest: R; x: number; y: number };

/**
 * All the gold going from one shape to another. It runs down inside the first to its lowest places, falls from them in streams, and
 * runs out through the second from where those land. `x` and `y` are where the middle of each shape is.
 */
export class Trip {
  readonly streams: Stream[] = [];
  readonly leaving: Order | null = null;
  readonly coming: Order;
  /** For the bar: the stretch of it that goes into each stream. */
  readonly reaches: [number, number][] = [];
  /** Where it gathers when it doesn't fall. */
  readonly ball: Point2 | null = null;

  constructor(
    readonly from: Side<Bar | Form>,
    readonly to: Side<Form>,
    /** At most how many streams, or where in the new shape they land. With none it gathers into a ball, and spreads out again. */
    streams: number | readonly number[],
  ) {
    const { rest } = from, next = to.rest;
    const bar = rest instanceof Bar;
    const places = typeof streams === "number" ? (bar ? [] : lowest(rest, next, from.x - to.x, streams)) : streams;
    if (!bar && !places.length) {
      // From the middle out.
      const a = rest.within(0, 0), b = next.within(0, 0);
      this.ball = [(a[0] + from.x + b[0] + to.x) / 2, (a[1] + from.y + b[1] + to.y) / 2];
      this.leaving = new Order(rest, [{ x: a[0], y: a[1], after: 0 }], { up: 1, down: 1 });
      this.coming = new Order(next, [{ x: b[0], y: b[1], after: 0 }], { up: 1.1, down: 0.8 });
      return;
    }
    const lands = places.map((x) => ({ x, y: (next.column(x)?.[0] ?? next.top) - 0.045 }));
    const late = lands.map((_, k) => 0.34 * chance(k, 91) + (k % 2 ? 0.16 : 0));
    const soonest = Math.min(...late);
    this.coming = new Order(next, lands.map((at, k) => ({ ...at, after: late[k] - soonest })), { up: 1.5, down: 0.62 });
    // On a phone the bar is narrower than what it makes.
    const squeeze = bar ? Math.min(1, (rest.right - 0.08) / Math.max(...places.map(Math.abs))) : 1;
    const starts = places.map((x) => {
      const at = (x + to.x - from.x) * squeeze;
      if (bar) return { x: at, y: rest.up - rest.half * 0.4, after: 0 };
      return { x: at, y: (rest.column(at)?.[1] ?? rest.bottom) + 0.03, after: 0 };
    });
    if (bar) {
      starts.forEach(({ x }, k) => {
        this.reaches.push([k ? (x + starts[k - 1].x) / 2 : rest.left, k < starts.length - 1 ? (x + starts[k + 1].x) / 2 : rest.right]);
      });
    } else this.leaving = new Order(rest, starts.map((at, k) => ({ ...at, after: 0.3 * chance(k, 92) })), { up: 1.25, down: 0.7 });
    lands.forEach((land, k) => {
      const y = starts[k].y + from.y, ty = land.y + to.y;
      const lands = when((t) => this.coming.at(this.full(t)) >= late[k] - soonest);
      this.streams.push({
        x: starts[k].x + from.x, y, tx: land.x + to.x, ty,
        thick: bar ? rest.half * 1.28 : 0.072,
        leave: lands - falling(y - ty),
        stop: bar ? 0.6 + 0.07 * chance(k, 93) : when((t) => this.leaving!.at(this.left(t)) <= 0.3 * chance(k, 92) + 0.02),
      });
    });
  }

  /** How much of the old shape is still there, and how full the new one is. */
  left(t: number) {
    return this.ball ? 1 - smooth(span(t, 0.03, 0.52)) : 1 - Math.pow(span(t, 0.12, 0.73), 1.12);
  }
  full(t: number) {
    return this.ball ? smooth(span(t, 0.42, 0.98)) : span(t, 0.38, 0.975);
  }

  dispose() {
    this.leaving?.dispose();
    this.coming.dispose();
  }
}

/** The first time something is true, over a pour. */
function when(is: (t: number) => boolean) {
  for (let t = 0; t < 1; t += 0.004) if (is(t)) return t;
  return 1;
}

/** The lowest places in a shape, one for each part that hangs down, that are over some part of the next. */
function lowest(from: Form, to: Form, shift: number, most: number) {
  const step = 0.02, found: { x: number; low: number }[] = [];
  for (let x = -2; x <= 2; x += step) {
    const low = from.column(x - shift)?.[1];
    if (low !== undefined && to.column(x) && to.column(x - 0.05) && to.column(x + 0.05)) found.push({ x, low });
  }
  const hanging = found.filter(({ x, low }) => found.every((o) => Math.abs(o.x - x) > 0.13 || o.low >= low - 0.006));
  const picked: number[] = [];
  // Along a straight edge they are all as low as each other, and it lets go here and there.
  for (const { x } of hanging.map((f, i) => ({ ...f, low: f.low + 0.05 * chance(i, 94) })).sort((a, b) => a.low - b.low)) {
    if (picked.length < most && picked.every((o) => Math.abs(o - x) > 0.4)) picked.push(x);
  }
  return picked.sort((a, b) => a - b);
}

/** Works out the gold for every place on the page: how far in from its edge that is, how round the edge is there, and how hot it is. */
const FIELD = /* glsl */ `
  varying vec2 vPage;
  uniform sampler2D uOld, uNew, uOldRun, uNewRun, uBarRun, uStreams;
  uniform vec4 uOldFit, uNewFit, uOldRunFit, uNewRunFit, uBar, uBall;
  uniform vec2 uOldRound, uNewRound, uLevel, uHot;
  uniform float uBarOn, uBarLong, uPixel;
  uniform vec4 uReach[${MANY}], uDrops[${DROPS}];

  float both(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return max(a, b) + h * h * k * 0.25;
  }
  float form(sampler2D map, vec4 fit, sampler2D run, vec4 runFit, float level, float wide) {
    if (level < 0.0) return -1.0;
    vec2 uv = vPage * fit.xy + fit.zw, on = clamp(uv, 0.0, 1.0);
    float d = texture2D(map, on).r - length((uv - on) / fit.xy);
    float front = level - texture2D(run, clamp(vPage * runFit.xy + runFit.zw, 0.0, 1.0)).r;
    return -both(-d, -front, wide * 0.7);
  }

  float d_ = -1.0, sum_ = 1e-9, wide_ = 0.0, hot_ = 0.0;
  void add(float d, float k, float wide, float hot) {
    d_ = both(d_, d, k);
    float w = exp(clamp(d, -0.4, 0.25) * 46.0);
    sum_ += w;
    wide_ += w * wide;
    hot_ += w * hot;
  }

  void main() {
    vec2 p = vPage;
    if (uBarOn > 0.5) {
      float x = clamp(p.x, uBar.x + uBar.w, max(uBar.x + uBar.w, uBar.y - uBar.w));
      vec4 run = texture2D(uBarRun, vec2((x - uBar.x) / uBarLong, 0.5));
      float r = uBar.w + run.x;
      add((r - length(vec2(p.x - x, p.y - uBar.z - run.y))) / sqrt(1.0 + run.z * run.z), 0.03, max(r, 0.012), run.w);
    } else add(form(uOld, uOldFit, uOldRun, uOldRunFit, uLevel.x, uOldRound.y), 0.03, uOldRound.y, uHot.x);
    float old = d_;
    add(form(uNew, uNewFit, uNewRun, uNewRunFit, uLevel.y, uNewRound.y), 0.05, uNewRound.y, uHot.y);
    float whole = d_;
    for (int k = 0; k < ${MANY}; k++) {
      vec4 r = uReach[k];
      if (r.y <= 0.0 || abs(p.x - r.x) > r.y || p.y > r.z + 0.3 || p.y < r.w - 0.3) continue;
      vec4 run = texture2D(uStreams, vec2(clamp((r.z - p.y) / (r.z - r.w), 0.0, 1.0), (float(k) + 0.5) / ${MANY}.0));
      float past = max(0.0, max(p.y - r.z, r.w - p.y));
      float d = (run.x - length(vec2(p.x - run.y, past))) / sqrt(1.0 + run.z * run.z);
      // It goes under the surface of what it lands in, and takes on the round of whatever it is joined to.
      float body = uBarOn > 0.5 && old > -0.1 ? -1.0 : whole;
      add(d - 0.4 * smoothstep(0.0, 0.05, body), 0.075, mix(max(run.x, 0.012), old > -0.1 ? uOldRound.y : uNewRound.y, smoothstep(-0.03, 0.03, body)), 1.0);
    }
    for (int k = 0; k < ${DROPS}; k++) {
      vec4 o = uDrops[k];
      if (o.z > 0.0) add(o.z - length((p - o.xy) * vec2(1.0, o.w)), 0.05, o.z, 1.0);
    }
    if (uBall.z > 0.0) add(uBall.z - length((p - uBall.xy) * vec2(1.0 + uBall.w, 1.0 - uBall.w)), 0.2, uBall.z, 1.0);
    gl_FragColor = vec4(d_, wide_ / sum_, smoothstep(-uPixel, uPixel, d_), hot_ / sum_);
  }
`;

/** The bright room that liquid gold mirrors: a pale floor and ceiling with a dark band between them, a window high on the left and a tall lamp on the right. */
const ROOM = /* glsl */ `
  vec3 room(vec3 d) {
    vec3 c = mix(vec3(0.62, 0.6, 0.57), vec3(1.02, 1.0, 0.96), smoothstep(-0.14, 0.42, d.y));
    c *= mix(1.0, 0.34, smoothstep(0.66, 0.98, d.y));
    c = mix(c, vec3(0.74, 0.69, 0.62) * smoothstep(-1.05, -0.5, d.y), smoothstep(-0.44, -0.62, d.y));
    c = mix(c, vec3(0.05, 0.032, 0.022), smoothstep(-0.18, -0.31, d.y) * smoothstep(-0.6, -0.41, d.y));
    c *= mix(1.0, 0.3, smoothstep(0.5, 0.92, -d.x));
    const vec3 to_ = vec3(-0.436, 0.563, 0.702);
    vec2 pane = vec2(dot(d, vec3(0.85, 0.0, 0.528)), dot(d, vec3(0.297, 0.826, -0.478))) / max(dot(d, to_), 0.05);
    vec2 in_ = smoothstep(vec2(0.36, 0.44), vec2(0.31, 0.39), abs(pane)) * smoothstep(vec2(0.014), vec2(0.03), abs(pane));
    c = mix(c, vec3(1.9, 1.88, 1.8), in_.x * in_.y * step(0.05, dot(d, to_)));
    float lamp = smoothstep(0.115, 0.075, abs(d.x - 0.7)) * smoothstep(0.62, 0.5, abs(d.y - 0.12)) * step(0.0, d.z);
    return mix(c, vec3(1.5, 1.42, 1.28), lamp);
  }
`;

/**
 * Liquid gold on a page. Where it is gets worked out from how far along it is, so it runs backward as well as forward. How far
 * every place is from its edge goes into a small picture first, and the surface is made from that.
 */
export class Flow {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  /** Its shadow on the page behind it, and its light when it is hot. */
  readonly shade: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly look = {
    uField: { value: null as THREE.Texture | null },
    /** The part of the page that is in the picture: its corner, and one over its size. */
    uFrame: { value: new THREE.Vector4() },
    uClock: { value: 0 } as Clock,
    uShown: { value: 1 },
    /** Where each stream lands, and how hard. */
    uHit: { value: Array.from({ length: MANY }, () => new THREE.Vector3()) },
  };
  private readonly field = {
    uFrame: this.look.uFrame,
    uOld: { value: null as THREE.Texture | null },
    uNew: { value: null as THREE.Texture | null },
    uOldRun: { value: null as THREE.Texture | null },
    uNewRun: { value: null as THREE.Texture | null },
    uOldFit: { value: new THREE.Vector4(1, 1, 0, 0) },
    uNewFit: { value: new THREE.Vector4(1, 1, 0, 0) },
    uOldRunFit: { value: new THREE.Vector4(1, 1, 0, 0) },
    uNewRunFit: { value: new THREE.Vector4(1, 1, 0, 0) },
    uOldRound: { value: new THREE.Vector2(0.1, 0.1) },
    uNewRound: { value: new THREE.Vector2(0.1, 0.1) },
    /** How far the gold has gone down in the old shape, and how far it has got in the new one. */
    uLevel: { value: new THREE.Vector2() },
    /** How hot the old one is, and the new one. */
    uHot: { value: new THREE.Vector2() },
    /** How long the whole bar is, however much of it has been drawn. */
    uBarLong: { value: 1 },
    uBar: { value: new THREE.Vector4() },
    uBarOn: { value: 0 },
    uBarRun: { value: null as THREE.Texture | null },
    uStreams: { value: null as THREE.Texture | null },
    uReach: { value: Array.from({ length: MANY }, () => new THREE.Vector4()) },
    uDrops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4()) },
    uBall: { value: new THREE.Vector4() },
    uPixel: { value: 0.002 },
  };
  private readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly work: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly streams = new Uint16Array(LONG * MANY * 4);
  private readonly along = new Uint16Array(LONG * 4);
  private readonly corner = new THREE.Vector3();
  private readonly clear = new THREE.Color();

  constructor(
    clock: Clock,
    /** How far behind it the page is. */
    private readonly behind = 0.3,
  ) {
    const { look, field } = this;
    look.uClock = clock;
    this.target = new THREE.WebGLRenderTarget(8, 8, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    look.uField.value = this.target.texture;
    field.uStreams.value = picture(this.streams, LONG, MANY, THREE.RGBAFormat);
    field.uBarRun.value = picture(this.along, LONG, 1, THREE.RGBAFormat);
    this.work = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: field,
        depthTest: false, depthWrite: false, toneMapped: false,
        vertexShader: "varying vec2 vPage; uniform vec4 uFrame; void main() { vPage = uFrame.xy + uv / uFrame.zw; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: FIELD,
      }),
    );
    this.work.frustumCulled = false;
    this.scene.add(this.work);

    const gold = createMetal("yellow", { roughness: 0.11 });
    gold.transparent = true;
    gold.depthWrite = false;
    patch(gold, "flow", (shader) => {
      Object.assign(shader.uniforms, look);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vPlace;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vPlace;
          uniform sampler2D uField;
          uniform vec4 uFrame;
          uniform vec3 uHit[${MANY}];
          uniform float uClock, uShown;
          vec4 gold(vec2 p) { return textureLod(uField, (p - uFrame.xy) * uFrame.zw, 0.0); }
          ${ROOM}
          ${EMBER}`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec2 at_ = vPlace.xy;
          vec4 here = gold(at_);
          float pixel = fwidth(at_.x) + fwidth(at_.y);
          diffuseColor.a = smoothstep(-0.5, 0.5, here.x / pixel) * uShown;
          if (diffuseColor.a < 0.004) discard;
          float hot = clamp(here.w, 0.0, 1.0);
          vec3 tint = diffuseColor.rgb;
          diffuseColor.rgb *= 1.0 - smoothstep(0.0, 0.55, hot);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          float e_ = max(0.008, here.y * mix(0.26, 0.4, hot));
          vec2 slope = vec2(gold(at_ + vec2(e_, 0.0)).x - gold(at_ - vec2(e_, 0.0)).x, gold(at_ + vec2(0.0, e_)).x - gold(at_ - vec2(0.0, e_)).x) / (2.0 * e_);
          slope /= max(1.0, length(slope));
          float edge_ = clamp(1.0 - here.x / here.y, 0.0, 1.0);
          float high_ = clamp(1.15 - 2.35 * here.y, 0.5, 1.0);
          vec2 lean = -slope * high_ * edge_ / max(sqrt(1.0 - edge_ * edge_), 0.05);
          // It never lies quite still while it is hot, and rings run out from where more of it lands.
          float loose = hot * smoothstep(0.02, 0.1, here.y) * (1.0 - 0.6 * edge_);
          vec2 q_ = at_ + 0.05 * vec2(sin(at_.y * 7.0 + uClock * 1.1), cos(at_.x * 6.0 - uClock * 0.9));
          lean += loose * 0.17 * vec2(sin(q_.y * 8.3 + uClock * 1.9 + 1.5 * sin(q_.x * 5.1 - uClock * 1.2)), cos(q_.x * 7.1 - uClock * 1.6 + 1.7 * sin(q_.y * 5.7 + uClock)));
          for (int k = 0; k < ${MANY}; k++) {
            if (uHit[k].z <= 0.0) continue;
            vec2 off = at_ - uHit[k].xy;
            float far = length(off) + 1e-4;
            lean += loose * uHit[k].z * 0.14 * (off / far) * sin(far * 27.0 - uClock * 11.0) * exp(-far * 4.2) * smoothstep(0.02, 0.12, far);
          }
          vec3 up_ = normalize(vec3(lean, 1.0));
          normal = normalize(mat3(viewMatrix) * up_);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          if (hot > 0.0) {
            // Hot, it is as good as a mirror, and a deeper colour, and gives off a little light of its own.
            vec3 out_ = reflect(normalize(vPlace - cameraPosition), up_);
            float facing = clamp(dot(up_, normalize(cameraPosition - vPlace)), 0.0, 1.0);
            vec3 deep_ = mix(tint, vec3(1.0, 0.62, 0.2), 0.36);
            float wet = smoothstep(0.0, 0.55, hot);
            totalEmissiveRadiance += room(out_) * mix(deep_, vec3(1.0, 0.95, 0.85), pow(1.0 - facing, 5.0)) * wet;
            totalEmissiveRadiance += ember(hot * mix(0.5, 0.82, facing)) * 0.11 * wet;
          }`,
        );
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gold);
    this.shade = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false,
        uniforms: { uField: look.uField, uFrame: look.uFrame, uShown: look.uShown, uSoft: { value: 3 }, uOff: { value: new THREE.Vector2(-0.05, 0.1) } },
        vertexShader: "varying vec2 vPlace; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPlace = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: /* glsl */ `
          varying vec2 vPlace;
          uniform sampler2D uField;
          uniform vec4 uFrame;
          uniform vec2 uOff;
          uniform float uSoft, uShown;
          void main() {
            vec2 sum = vec2(0.0);
            for (int i = 0; i < 12; i++) {
              float a = float(i) * 2.39996, r = 0.13 * sqrt((float(i) + 0.5) / 12.0);
              sum += textureLod(uField, (vPlace + uOff + r * vec2(cos(a), sin(a)) - uFrame.xy) * uFrame.zw, uSoft).ba;
            }
            sum /= 12.0;
            float hot = clamp(sum.y, 0.0, 1.0);
            float a = sum.x * mix(0.3, 0.34, hot) * uShown;
            gl_FragColor = vec4(mix(vec3(0.05, 0.055, 0.07), vec3(0.86, 0.45, 0.13), hot * 0.8) * a, a);
          }`,
      }),
    );
    this.mesh.frustumCulled = this.shade.frustumCulled = false;
    this.shade.renderOrder = -1;
  }

  private put(which: "Old" | "New", { rest, x, y }: Side<Form>, { map, fit }: Order) {
    const { field } = this;
    field[`u${which}Round`].value.set(rest.round.high, rest.round.wide);
    field[`u${which}`].value = rest.map;
    field[`u${which}Fit`].value.set(rest.fit.x, rest.fit.y, rest.fit.z - x * rest.fit.x, rest.fit.w - y * rest.fit.y);
    field[`u${which}Run`].value = map;
    field[`u${which}RunFit`].value.set(fit.x, fit.y, fit.z - x * fit.x, fit.w - y * fit.y);
  }

  /** How much of the bar has been drawn, as the page opens. */
  drawn(amount: number) {
    const { value: bar } = this.field.uBar;
    bar.y = lerp(bar.x, bar.y, amount);
  }

  /** Puts all of the gold where it is part of the way through a pour. At 1 the shape is full and only the last drops are still falling. `cold` is how far it has cooled. */
  pour(trip: Trip, t: number, cold: number, time: number) {
    const { field, look } = this;
    const { from, to, leaving, coming, ball } = trip;
    this.put("New", to, coming);
    field.uBarOn.value = leaving ? 0 : 1;
    if (leaving) this.put("Old", from as Side<Form>, leaving);
    else this.melt(trip, from as Side<Bar>, t);
    const left = trip.left(t), full = trip.full(t);
    field.uLevel.value.set(leaving && left > 0 ? leaving.at(left) : -1, full > 0 ? coming.at(full) : -1);
    field.uHot.value.set(smooth(span(t, 0, 0.1)), 1 - cold);
    look.uHit.value.forEach((hit) => hit.setZ(0));
    field.uReach.value.forEach((reach) => reach.set(0, 0, 0, 0));
    this.loose = 0;
    trip.streams.forEach((stream, k) => this.stream(stream, k, t, time));
    while (this.loose < DROPS) this.drop(0, 0, 0);
    (field.uStreams.value as THREE.Texture).needsUpdate = true;
    // Gathered up, it trembles like water in the air.
    const held = ball ? clamp((1 - left) * 1.05) * (1 - clamp(full * 1.02)) : 0;
    field.uBall.value.set(ball?.[0] ?? 0, ball?.[1] ?? 0, held > 0.001 ? 0.46 * Math.cbrt(held) : 0, 0.05 * Math.sin(time * 5.2) + 0.07 * Math.sin(t * 17));
  }
  private loose = 0;

  private drop(x: number, y: number, r: number, tall = 1) {
    if (this.loose < DROPS) this.field.uDrops.value[this.loose++].set(x, y, r, tall);
  }

  /** The bar as it lets go: it thins between the streams until it parts there, and each stretch draws in to where it is running out. */
  private melt({ streams, reaches }: Trip, { rest, x, y }: Side<Bar>, t: number) {
    const { field, along } = this;
    const { left, right, up, half: thick } = rest;
    const long = right - left;
    field.uBar.value.set(left + x, right + x, up + y, thick);
    field.uBarLong.value = long;
    const wide = new Float32Array(LONG), low = new Float32Array(LONG);
    const soft = smooth(span(t, 0.015, 0.2));
    for (let i = 0; i < LONG; i++) {
      const at = left + (i / (LONG - 1)) * long;
      let k = 0;
      while (k < reaches.length - 1 && at > reaches[k][1]) k++;
      const { x: sx, stop, leave } = streams[k];
      const out = at - (sx - x);
      const reach = out < 0 ? sx - x - reaches[k][0] : reaches[k][1] - (sx - x);
      // Once it has parted, its ends draw in, and what is left gets thinner near the end.
      const gone = span(t, 0.2, stop);
      const end = lerp(reach, 0.02, Math.pow(gone, 0.85));
      const u = Math.abs(out) / Math.max(end, 1e-4);
      const middle = out < 0 ? k > 0 : k < reaches.length - 1;
      const neck = middle || gone > 0 ? 1 - soft * Math.exp(-(((reach - Math.abs(out)) / lerp(0.3, 0.05, soft)) ** 2)) * (gone > 0 ? 0 : 1) : 1;
      const round = gone > 0 ? (u < 1 ? Math.sqrt(1 - Math.pow(u, lerp(7, 1.7, Math.min(1, gone * 2.2)))) : -Math.min(3, (u - 1) * 6 + 0.12)) : 1;
      // Blobs form along it on the way, as they do on any thread of something liquid.
      const blob = soft * (0.12 * Math.sin(at * 8.4 + 1) + 0.1 * Math.sin(at * 14.7 + 2.6)) * (1 - gone);
      const swell = 0.4 * smooth(span(t, 0.03, leave + 0.02)) * (1 - gone) * Math.exp(-((out / 0.1) ** 2));
      const size = round < 0 ? round * thick : thick * neck * round * (1 + blob + swell) * (1 - 0.2 * gone);
      wide[i] = size;
      // Whatever it gains, it gains underneath, and it dips over the places where it is running out.
      low[i] = -Math.max(0, size - thick) - soft * thick * (0.5 * Math.exp(-((out / 0.1) ** 2)) + 0.45 * Math.exp(-((out / 0.3) ** 2)));
    }
    const step = long / (LONG - 1);
    for (let i = 0; i < LONG; i++) {
      const at = left + (i / (LONG - 1)) * long;
      const slope = (wide[Math.min(LONG - 1, i + 1)] - wide[Math.max(0, i - 1)]) / (2 * step);
      let near = Infinity;
      for (const { x: sx } of streams) near = Math.min(near, Math.abs(at - (sx - x)));
      along[i * 4] = half(wide[i] - thick);
      along[i * 4 + 1] = half(low[i]);
      along[i * 4 + 2] = half(clamp(slope, -3, 3));
      // The heat spreads out along it from where it will run.
      along[i * 4 + 3] = half(smooth(span(t * 7 - near * 0.7, 0, 0.45)));
    }
    (field.uBarRun.value as THREE.Texture).needsUpdate = true;
  }

  /** One stream. Every bit of it left at some moment and has been falling since, so it gets thinner on the way as it speeds up. */
  private stream({ x, y, tx, ty, thick, leave, stop }: Stream, k: number, t: number, time: number) {
    const { field, look, streams } = this;
    const high = y, low = ty;
    const shape = (e: number, tau: number, down: number) => {
      const on = smooth(span(e, leave - 0.002, leave + 0.03)) * Math.pow(1 - smooth(span(e, stop - 0.2, stop)), 0.7);
      if (on <= 0.002) return -0.05;
      const thin = Math.pow(OUT / (OUT + PULL * tau), 0.27);
      const wave = 1 + 0.05 * Math.sin(e * 140 + k * 2.1) * smooth(span(tau, 0.02, 0.1)) + 0.025 * Math.sin(e * 250 + k);
      return thick * on * thin * wave * (1 + 0.9 * Math.exp(-Math.max(0, down) / 0.05)) - 0.004;
    };
    // Before it lets go it hangs there in a drop.
    const begun = t > leave - 0.08;
    const across = (at: number) => lerp(x, tx, smooth(span(y - at, 0, Math.max(0.1, y - ty)))) + 0.01 * Math.sin(at * 4 + time * 1.3 + k * 2) * smooth(span(y - at, 0.1, 0.6));
    const row = k * LONG * 4;
    let before = 0;
    const step = (high - low) / (LONG - 1);
    for (let i = 0; i < LONG; i++) {
      const at = high - i * step, down = y - at, tau = falling(down);
      const r = begun ? shape(t - tau, tau, down) : -0.05;
      streams[row + i * 4] = half(r);
      streams[row + i * 4 + 1] = half(across(at));
      streams[row + i * 4 + 2] = half(i && r > 0 && before > 0 ? clamp((before - r) / step, -3, 3) : 0);
      before = r;
    }
    field.uReach.value[k].set((x + tx) / 2, begun ? Math.abs(x - tx) / 2 + 0.36 : 0, high, low);
    if (!begun) return;
    const grown = smooth(span(t, leave - 0.08, leave)), since = t - leave;
    const head = y + 0.02 - (since > 0 ? fallen(since) : 0) - thick * lerp(0.25, 1.2, grown * grown);
    if (head > ty) this.drop(across(head), head, thick * 1.32 * Math.sqrt(grown) * lerp(1, 0.84, clamp(since * 6)), lerp(0.8, 0.9, clamp(since * 8)));
    // The last of it goes in drops.
    [0.012, 0.034, 0.066].forEach((after, i) => {
      const e = t - stop - after;
      if (e < -0.03) return;
      const at = y - (e > 0 ? fallen(e) : 0);
      if (at > ty) this.drop(across(at), at, thick * [0.5, 0.36, 0.27][i] * smooth(span(e, -0.03, 0.01)), 0.9);
    });
    // Where it lands, a few drops jump, and rings run out for as long as it keeps coming.
    const lands = leave + falling(y - ty);
    for (let i = 0; i < 2; i++) {
      const e = (t - lands - 0.004 * i) / 0.085;
      if (e > 0 && e < 1) this.drop(tx + (i ? 1 : -1) * (0.05 + 0.2 * e) * lerp(0.7, 1.2, chance(k, 95 + i)), ty + 0.05 + 0.62 * e * (1 - e) * lerp(0.7, 1.3, chance(k, 97 + i)), thick * 0.24 * Math.sin(Math.PI * clamp(e * 1.02)));
    }
    look.uHit.value[k].set(tx, ty, smooth(span(t, lands, lands + 0.02)) * (1 - smooth(span(t, stop + falling(y - ty) - 0.06, stop + falling(y - ty) + 0.08))));
  }

  /** Works the gold out for the part of the page that is in view. Call once the camera is set, before the scene is drawn. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, width: number, height: number) {
    const { target, look, field, mesh, shade, corner, behind } = this;
    let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      corner.set(x * 1.02, y * 1.02, 0.5).unproject(camera).sub(camera.position);
      corner.multiplyScalar(-(camera.position.z + behind) / corner.z).add(camera.position);
      left = Math.min(left, corner.x);
      right = Math.max(right, corner.x);
      low = Math.min(low, corner.y);
      high = Math.max(high, corner.y);
    }
    // A little more than that, so that shadows of what is just out of view are there too.
    const more = 0.25;
    left -= more;
    right += more;
    low -= more;
    high += more;
    const w = right - left, h = high - low;
    look.uFrame.value.set(left, low, 1 / w, 1 / h);
    const fine = Math.min(1.3, 1500 / width);
    const tw = Math.max(8, Math.round(width * fine)), th = Math.max(8, Math.round(height * fine));
    if (target.width !== tw || target.height !== th) target.setSize(tw, th);
    field.uPixel.value = w / tw;
    shade.material.uniforms.uSoft.value = Math.max(0, Math.log2(0.05 / (w / tw)));
    mesh.position.set((left + right) / 2, (low + high) / 2, 0);
    mesh.scale.set(w, h, 1);
    shade.position.set((left + right) / 2, (low + high) / 2, -behind);
    shade.scale.set(w, h, 1);

    const was = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.scene, this.eye);
    renderer.setRenderTarget(was);
    renderer.setClearColor(this.clear, alpha);
  }

  dispose() {
    this.target.dispose();
    this.work.geometry.dispose();
    this.work.material.dispose();
    this.field.uStreams.value?.dispose();
    this.field.uBarRun.value?.dispose();
  }
}
