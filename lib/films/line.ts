import * as THREE from "three";
import type { Cut } from "@/lib/jewel/cuts";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { clamp, lerp, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { Palette, stones, type Placement } from "@/lib/jewel/parts";
import { v } from "@/lib/jewel/pieces";
import { SoftShadow } from "@/lib/jewel/shadow";
import { createMetal } from "@/lib/jewel/studio";
import { films } from ".";
import { patch } from "./reveal";
import { BaseScene, chance, samplesHere } from "./scene";
import { SetRing } from "./set-ring";

/** Thickness of the wire, and the distance between points along it. */
const WIRE = 0.023;
const STEP = 0.02;
const SIDES = 10;

/** Draws with one line that never lifts, and remembers where diamonds go along it. */
class Pen {
  readonly points: THREE.Vector2[] = [];
  readonly gems: { at: number; size: number }[] = [];
  private x = 0;
  private y = 0;
  /** Where the drawing being made starts. */
  private left = 0;

  private put(x: number, y: number) {
    this.points.push(new THREE.Vector2(x, y));
    this.x = x;
    this.y = y;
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

  /** Sets a diamond right here. */
  gem(size = 0.05) {
    this.gems.push({ at: this.points.length - 1, size });
    return this;
  }
}

/** The cedar on Lebanon's flag. */
function cedar(pen: Pen, x: number) {
  pen.begin(x);
  const c = 1.32;
  const tiers = [[0.42, 1.24, 0.13], [0.79, 1.04, 0.42], [1.14, 0.82, 0.34], [1.47, 0.58, 0.25], [1.76, 0.34, 0.15]];
  const top = 2.16;
  pen.line(c - 0.2, 0).curve(c - 0.12, 0.02, c - 0.14, 0.2, c - 0.13, 0.42);
  const next = (i: number) => (i + 1 < tiers.length ? { y: tiers[i + 1][0], inner: tiers[i + 1][2] } : { y: top, inner: 0 });
  tiers.forEach(([y, wide, inner], i) => {
    const up = next(i);
    pen.curve(c - inner - 0.2, y - 0.05, c - wide * 0.7, y - 0.03, c - wide, y).gem(0.052);
    pen.curve(c - wide - 0.03, y + 0.15, c - up.inner - 0.32, up.y - 0.1, c - up.inner, up.y);
  });
  pen.gem(0.085);
  [...tiers].reverse().forEach(([y, wide, inner], k) => {
    const i = tiers.length - 1 - k;
    const up = next(i);
    pen.curve(c + up.inner + 0.32, up.y - 0.1, c + wide + 0.03, y + 0.15, c + wide, y).gem(0.052);
    pen.curve(c + wide * 0.7, y - 0.03, c + inner + 0.2, y - 0.05, c + inner, y);
  });
  pen.curve(c + 0.14, 0.2, c + 0.12, 0.02, c + 0.2, 0).line(c * 2, 0);
}

/** Canada's maple leaf, in the proportions of the flag. */
function maple(pen: Pen, x: number) {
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
function detroit(pen: Pen, x: number) {
  pen.begin(x);
  const box = (l: number, r: number, h: number, base = 0.0) => pen.line(l, base).line(l, h).line(r, h).line(r, base);
  // The bridge: up one tower, along the cable, up the next.
  pen.line(0.06, 0.24).curve(0.2, 0.34, 0.3, 0.6, 0.36, 0.98).gem(0.04).line(0.36, 0).line(0.42, 0).line(0.42, 0.98);
  pen.curve(0.54, 0.44, 0.96, 0.44, 1.08, 0.98).gem(0.04).line(1.08, 0).line(1.14, 0).line(1.14, 0.98).curve(1.2, 0.6, 1.28, 0.4, 1.38, 0.3).line(1.38, 0);
  // Penobscot, with its steps and its ball on top.
  pen.line(1.46, 0).line(1.46, 1.08).line(1.51, 1.08).line(1.51, 1.26).line(1.56, 1.26).line(1.56, 1.4).line(1.605, 1.4).line(1.605, 1.68).gem(0.055);
  pen.line(1.605, 1.4).line(1.65, 1.4).line(1.65, 1.26).line(1.7, 1.26).line(1.7, 1.08).line(1.75, 1.08).line(1.75, 0);
  // Its neighbour with the gables.
  pen.line(1.84, 0).line(1.84, 1.36).line(1.92, 1.58).gem(0.036).line(1.98, 1.4).line(2.04, 1.58).gem(0.036).line(2.12, 1.36).line(2.12, 0);
  // The Renaissance Center: four towers round a taller one.
  box(2.22, 2.37, 1.12);
  box(2.4, 2.55, 1.2);
  pen.line(2.58, 0).line(2.58, 1.72).curve(2.59, 1.79, 2.7, 1.79, 2.76, 1.79).gem(0.05).curve(2.82, 1.79, 2.93, 1.79, 2.94, 1.72).line(2.94, 0);
  box(2.97, 3.12, 1.2);
  box(3.15, 3.3, 1.12);
  // And the love of his life.
  pen.line(3.52, 0).curve(3.62, 0, 3.7, 0.02, 3.76, 0.08);
  pen.curve(3.5, 0.3, 3.36, 0.44, 3.42, 0.62).curve(3.48, 0.76, 3.7, 0.76, 3.78, 0.58).gem(0.05);
  pen.curve(3.86, 0.76, 4.08, 0.76, 4.14, 0.62).curve(4.2, 0.44, 4.06, 0.3, 3.8, 0.08);
  pen.curve(3.86, 0.02, 3.94, 0, 4.04, 0).line(4.3, 0);
}

/** The fire. */
function flame(pen: Pen, x: number) {
  pen.begin(x);
  pen.line(0.7, 0);
  pen.through([[0.36, 0.14], [0.2, 0.5], [0.3, 0.86], [0.46, 1.1], [0.5, 1.36]]).gem(0.04);
  pen.through([[0.6, 1.2], [0.68, 1.02], [0.76, 1.24], [0.8, 1.6], [0.94, 1.98], [1.16, 2.26]]).gem(0.06);
  pen.through([[1.12, 1.94], [1.2, 1.6], [1.36, 1.32], [1.44, 1.12], [1.5, 1.3], [1.6, 1.56]]).gem(0.04);
  pen.through([[1.68, 1.2], [1.78, 0.84], [1.76, 0.44], [1.56, 0.14], [1.24, 0.03], [0.92, 0.1], [0.74, 0.34], [0.8, 0.64], [0.96, 0.86], [1.04, 1.12]]).gem(0.05);
  pen.through([[1.14, 0.86], [1.28, 0.62], [1.32, 0.36], [1.2, 0.16], [1.3, 0.03], [1.56, 0], [1.9, 0]]);
  pen.line(2.9, 0);
}

/** The new shop on North Wayne Road. */
function shopfront(pen: Pen, x: number) {
  pen.begin(x);
  pen.line(0.26, 0).line(0.26, 2.02).gem(0.045).line(2.54, 2.02).gem(0.045).line(2.54, 1.5).line(2.7, 1.12);
  const flaps = 9;
  for (let i = 0; i < flaps; i++) {
    const a = lerp(2.7, 0.1, i / flaps), b = lerp(2.7, 0.1, (i + 1) / flaps);
    pen.curve(a, 1, b, 1, b, 1.12);
    if (i < flaps - 1) pen.gem(0.036);
  }
  pen.line(0.26, 1.5).line(2.54, 1.5).line(2.54, 0);
  // The door, then the window beside it.
  pen.line(2.3, 0).line(2.3, 0.88).line(1.86, 0.88).line(1.86, 0.44).gem(0.04).line(1.86, 0.03).line(1.6, 0.03).line(1.6, 0.86).line(0.48, 0.86).line(0.48, 0.26).line(1.6, 0.26);
  pen.gem(0.036).line(1.6, 0.0).line(2.9, 0);
}

/** Where each drawing starts, and how wide it is. */
const CEDAR = 4.4, MAPLE = 8.3, DETROIT = 12.2, FLAME = 17.8, SHOP = 21.9;
/** The ring stands on the line at the end of it. */
const RING_X = 27.4;
const TURNS = 4;

type Way = {
  points: THREE.Vector3[];
  gems: { at: number; size: number }[];
  /** How far along the wire each part starts and ends. */
  marks: Record<"hero" | "cedar" | "maple" | "detroit" | "flame" | "gap" | "shop" | "coil" | "end", number>;
};

/** The whole line, from under the headline to the last turn round the ring. */
function draw(): Way {
  const pen = new Pen();
  pen.points.push(new THREE.Vector2(-9, 0));
  pen.begin(0);
  Object.assign(pen, { x: -9, y: 0 });
  pen.line(1.5, 0);
  // Up past the end of the headline, round in a loop, and off to the right.
  pen.through([[2.12, 0.05], [2.5, 0.36], [2.5, 0.82], [2.12, 1.2], [1.5, 1.36], [0.94, 1.2], [0.72, 1.46], [0.94, 1.84], [1.38, 1.84], [1.62, 1.5], [1.98, 1.42]]);
  const hero = pen.points.length;
  pen.through([[2.5, 1.62], [3.02, 1.3], [3.24, 0.6], [3.62, 0.08], [4.1, 0]]);
  const mark = (make: () => void) => {
    make();
    return pen.points.length - 1;
  };
  const c = mark(() => cedar(pen, CEDAR));
  const m = mark(() => (pen.begin(0).line(MAPLE, 0), maple(pen, MAPLE)));
  const d = mark(() => (pen.begin(0).line(DETROIT, 0), detroit(pen, DETROIT)));
  const f = mark(() => (pen.begin(0).line(FLAME, 0), flame(pen, FLAME)));
  const s = mark(() => (pen.begin(0).line(SHOP, 0), shopfront(pen, SHOP)));
  pen.begin(0).line(RING_X, 0);
  const coil = pen.points.length - 1;

  // Even it out, and take the points off the corners the way pliers would.
  const flat = pen.points;
  const soft = flat.map((_, i) => {
    let x = 0, y = 0, w = 0;
    for (let k = -3; k <= 3; k++) {
      const q = flat[clamp(i + k, 0, flat.length - 1)];
      const by = 4 - Math.abs(k);
      x += q.x * by;
      y += q.y * by;
      w += by;
    }
    return v(x / w, y / w, 0);
  });
  const far = [0];
  for (let i = 1; i < soft.length; i++) far.push(far[i - 1] + soft[i].distanceTo(soft[i - 1]));
  // Where the wire crosses itself, one strand has to pass in front of the other.
  soft.forEach((p, i) => (p.z = 0.034 * Math.sin(far[i] * 1.9) * smooth(span(far[i], 9, 11)) * (1 - smooth(span(i, coil - 60, coil)))));
  const start = far[coil];
  const around = TURNS * TAU;
  const n = Math.ceil(around / STEP);
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * around;
    soft.push(v(RING_X + Math.sin(a), 1 - Math.cos(a), lerp(0, -0.17, smooth(clamp(a / 1.2))) + 0.34 * (i / n) * smooth(clamp(a / 1.2))));
    far.push(start + a);
  }
  return {
    points: soft,
    gems: pen.gems.map(({ at, size }) => ({ at: far[at], size })),
    marks: { hero: far[hero], cedar: far[c], maple: far[m], detroit: far[d], flame: far[f - 34], gap: far[f - 18], shop: far[s], coil: start, end: far[far.length - 1] },
  };
}

const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

/** Camera: what is in the middle of the shot, and how much there is round it. */
const MIDDLE = { cedar: CEDAR + 1.32, maple: MAPLE + 1.32, detroit: DETROIT + 2.14, flame: FLAME + 1.25, shop: SHOP + 1.4 };

/** One gold wire, drawn out by a diamond, that is the story of Sam's life until it winds up into a ring. */
export class Line extends BaseScene {
  protected readonly steps = films.line.steps;
  private readonly way = draw();
  private readonly far: number[] = [];
  private readonly grid: Grid;
  private readonly wire: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly look = {
    uHead: { value: 0 }, uTail: { value: 0 }, uFuse: { value: 0 }, uHot: { value: new THREE.Vector4(0, 0, 0, 0) }, uBurn: { value: new THREE.Vector3(0, 0, 0) }, uTime: { value: 0 },
    uGap: { value: new THREE.Vector2(-9, 0) },
  };
  private readonly palette: Palette;
  private readonly gems: THREE.InstancedMesh;
  private readonly places: Placement[];
  private readonly ring: SetRing;
  private readonly holder = new THREE.Group();
  private readonly shadow: SoftShadow;
  private readonly head: (p: number) => number;
  private readonly tail: (p: number) => number;
  private readonly x: (p: number) => number;
  private readonly s = {
    at: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), one: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), m: new THREE.Matrix4(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, way } = this;
    const { points, marks } = way;
    stage.light("floor");
    const samples = samplesHere();

    this.far.push(0);
    for (let i = 1; i < points.length; i++) this.far.push(this.far[i - 1] + points[i].distanceTo(points[i - 1]));
    this.grid = new Grid(points.length, SIDES);
    writeWire(this.grid, points, WIRE);
    const centre = new Float32Array(points.length * SIDES * 3);
    const along = new Float32Array(points.length * SIDES * 2);
    points.forEach((p, i) => {
      for (let j = 0; j < SIDES; j++) {
        p.toArray(centre, (i * SIDES + j) * 3);
        along[(i * SIDES + j) * 2] = this.far[i];
        along[(i * SIDES + j) * 2 + 1] = this.far[i] > marks.coil ? 1 : 0;
      }
    });
    this.grid.geometry.setAttribute("centre", new THREE.BufferAttribute(centre, 3));
    this.grid.geometry.setAttribute("along", new THREE.BufferAttribute(along, 2));
    this.wire = new THREE.Mesh(this.grid.geometry, this.gold());
    this.wire.frustumCulled = false;
    this.metals = [this.wire.material];

    this.palette = new Palette("yellow", samples);
    this.settings = [this.palette.setting];
    this.places = way.gems.map(({ at, size }) => ({ position: this.on(at, new THREE.Vector3()), facing: v(0, 0.16, 1).normalize(), size }));
    this.gems = stones(this.palette, this.places);

    this.ring = new SetRing({ samples, still });
    this.ring.group.position.y = -1;
    this.holder.position.set(RING_X, 1, 0);
    this.ring.group.position.set(0, 0, 0);
    this.holder.add(this.ring.group);

    // The pen goes quickly between the drawings and takes its time over them.
    const { hero, cedar, maple, detroit, flame, gap, shop, coil, end } = marks;
    this.head = track([
      [0, hero], [0.03, hero], [0.082, hero + 3.4], [0.165, cedar - 1], [0.2, cedar + 0.3], [0.232, cedar + 1.9], [0.312, maple - 1], [0.348, maple + 0.3], [0.375, maple + 1.8],
      [0.462, detroit - 0.8], [0.498, detroit + 0.4], [0.516, detroit + 1.4], [0.572, flame], [0.632, flame], [0.655, gap + 1.4], [0.73, shop - 0.6], [0.775, shop + 0.4], [0.805, coil], [0.862, end], [1, end],
    ]);
    this.tail = track([[0, 0], [0.79, 0], [0.812, cedar * 0.5], [0.868, coil + 0.4], [1, coil + 0.4]]);
    this.x = track([
      [0, 0], [0.04, 0], [0.105, MIDDLE.cedar], [0.205, MIDDLE.cedar], [0.258, MIDDLE.maple], [0.35, MIDDLE.maple], [0.402, MIDDLE.detroit], [0.5, MIDDLE.detroit],
      [0.545, MIDDLE.flame], [0.632, MIDDLE.flame], [0.682, MIDDLE.shop], [0.765, MIDDLE.shop], [0.806, 16], [0.822, 17], [0.87, RING_X], [1, RING_X],
    ]);

    this.shadow = new SoftShadow({ width: 9, height: 6.4, range: 1.6, blur: 0.2, opacity: 0.5, resolution: 768 });
    stage.scene.add(this.wire, this.gems, this.holder, this.shadow.mesh);
    this.done();
  }

  private gold() {
    const metal = createMetal("yellow", { roughness: 0.14 });
    patch(metal, "line", (shader) => {
      Object.assign(shader.uniforms, this.look);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute vec3 centre;
          attribute vec2 along;
          uniform float uHead, uTail, uFuse;
          uniform vec2 uGap;
          varying vec3 vSpot;
          varying float vAlong;
          // Rounds the wire off where it stops.
          float tip(float left) { float k = clamp(1.0 - left / ${WIRE.toFixed(3)}, 0.0, 1.0); return left <= 0.0 ? 0.0 : sqrt(1.0 - k * k); }`,
        )
        .replace(
          "#include <begin_vertex>",
          `vAlong = along.x;
          float thick = tip(uHead - along.x) * tip(along.x - uTail);
          float gap = abs(along.x - uGap.x) - uGap.y;
          if (uGap.y > 0.0) thick *= tip(gap);
          // Wound on, the turns run together into one thick bar.
          thick *= mix(1.0, ${(0.082 / WIRE).toFixed(3)}, along.y * uFuse);
          vec3 middle = centre;
          middle.z *= 1.0 - along.y * uFuse;
          vec3 transformed = middle + (position - centre) * thick;
          vSpot = middle;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying float vAlong;\nuniform vec4 uHot;\nuniform vec3 uBurn;\nuniform float uTime;")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          // Where the torch is, and the drawing that is on fire.
          float reach = distance(vSpot, uHot.xyz);
          float glow = uHot.w * exp(-reach * reach * 9.0);
          float inFire = smoothstep(uBurn.x - 0.3, uBurn.x + 0.5, vAlong) * smoothstep(uBurn.y + 0.35, uBurn.y - 0.1, vAlong);
          float flicker = 0.72 + 0.28 * sin(vSpot.y * 7.0 - uTime * 6.0 + 1.6 * sin(vSpot.x * 5.0 + uTime * 2.3));
          glow = max(glow, uBurn.z * inFire * flicker);
          diffuseColor.rgb *= 1.0 - 0.8 * min(glow, 1.0);
          totalEmissiveRadiance += vec3(1.0, 0.2, 0.01) * glow + vec3(0.2, 0.5, 0.08) * pow(glow, 3.0);`,
        );
    });
    return metal;
  }

  /** The place a distance along the wire. */
  private on(at: number, to: THREE.Vector3) {
    const { points } = this.way;
    const { far } = this;
    let low = 0, high = far.length - 1;
    if (at <= 0) return to.copy(points[0]);
    if (at >= far[high]) return to.copy(points[high]);
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (far[mid] <= at) low = mid;
      else high = mid;
    }
    return to.lerpVectors(points[low], points[high], (at - far[low]) / (far[high] - far[low]));
  }

  setCut(cut: Cut) {
    super.setCut(cut);
    this.ring.setCut(cut);
  }

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before > 0.93) return this.near(x, y, this.s.a.setFromMatrixPosition(this.holder.matrixWorld), 1.35);
    const { gem } = this.ring.model;
    return this.near(x, y, this.s.a.setFromMatrixPosition(gem.matrixWorld), Math.max(0.12, gem.getWorldScale(this.s.one).x));
  }

  protected draw(p: number, dt: number) {
    const { stage, way, look, s, ring, holder, pointer, tall } = this;
    const { marks } = way;
    const { aspect } = stage.camera;
    const idle = this.still ? 0 : 1;
    const t = this.time * idle;
    look.uTime.value = t;

    // Camera. It goes along with the pen, falls back to take in the whole line, then goes to the ring.
    const opening = 1 - smooth(span(p, 0.035, 0.1));
    const wide = lerp(1, 0, tall) * smooth(span(p, 0.768, 0.806)) * (1 - smooth(span(p, 0.822, 0.87)));
    const close = Math.max(HEIGHT(p), WIDTH(p) / aspect);
    const height = lerp(lerp(close, 26 / aspect, wide), lerp(3.6, 4.2, tall), opening);
    // At the top of the page the wire is the line under the headline, 66% of the way down.
    const half = (height * aspect) / 2;
    const start = lerp(0, 2.62 - half * 0.9, 1) + lerp(0, 0.42, tall);
    s.at.set(lerp(this.x(p), start, opening), lerp(lerp(FOCUS(p), 1, wide), 0.16 * height, opening), 0);
    s.at.x += pointer.x * 0.03 * height * 0.3;
    this.shoot(s.at, height);
    stage.camera.position.x += pointer.x * 0.22;
    stage.camera.position.y -= pointer.y * 0.16;
    stage.camera.lookAt(s.at);
    this.aside((1 - opening) * (1 - wide));
    stage.camera.updateMatrixWorld();

    // The wire.
    const head = this.head(p);
    const tail = this.tail(p);
    look.uHead.value = head;
    look.uTail.value = tail;
    const fuse = smoother(span(p, 0.862, 0.892));
    look.uFuse.value = fuse;
    this.wire.visible = p < 0.892;
    const ringAt = (at: number) => {
      let low = 0, high = this.far.length - 1;
      while (high - low > 1) {
        const mid = (low + high) >> 1;
        if (this.far[mid] <= at) low = mid;
        else high = mid;
      }
      return low;
    };
    // Nothing is drawn that isn't there yet, or that is far off to the left.
    const left = p < 0.77 || p > 0.86 ? this.far.findIndex((_, i) => way.points[i].x > s.at.x - half - 4) : 0;
    const first = Math.max(ringAt(tail), left, 0);
    const last = Math.min(ringAt(head) + 2, this.far.length - 1);
    this.grid.geometry.setDrawRange(first * SIDES * 6, Math.max(0, last - first) * SIDES * 6);

    // The fire takes hold as the flame is drawn. The wire parts there, and is soldered together again.
    const burn = smooth(span(p, 0.528, 0.575)) * (1 - smooth(span(p, 0.628, 0.668)));
    look.uBurn.value.set(marks.detroit + 1.2, marks.flame, burn);
    const parted = smooth(span(p, 0.575, 0.595)) * (1 - smooth(span(p, 0.634, 0.648)));
    look.uGap.value.set(marks.gap, parted * 0.16);
    const torch = smooth(span(p, 0.63, 0.645)) * (1 - smooth(span(p, 0.655, 0.7)));
    this.on(marks.gap, s.a);
    look.uHot.value.set(s.a.x, s.a.y, s.a.z, torch * 1.15);

    // The ring takes over from the coil once the turns have run together.
    const shown = smoother(span(p, 0.88, 0.955));
    holder.visible = p > 0.7 || this.still;
    holder.rotation.set(
      0.42 * shown + pointer.y * 0.1 * shown,
      (-0.6 + Math.sin(t * 0.45) * 0.12 + pointer.x * 0.2) * shown + (1 - shown) * Math.sin(Math.PI * shown) * 0.6 - this.whirl.left * (p > 0.93 ? 1 : 0),
      0,
    );
    holder.updateMatrixWorld(true);
    const blend = this.still ? 1 : 1 - Math.exp(-dt * 6);
    ring.recolor(this.metal, blend);
    const set = smoother(span(p, 0.912, 0.945));
    ring.update(
      {
        shape: smooth(span(p, 0.886, 0.908)), polish: 1, setting: span(p, 0.892, 0.93), seats: span(p, 0.91, 0.935), pave: span(p, 0.918, 0.955), close: span(p, 0.938, 0.958),
      },
      dt, set, 1.5,
    );
    for (const part of ring.model.group.children) if (part !== ring.model.gem) part.visible = p >= 0.892 || this.still;

    this.leadOn(p, head, t);
    this.setGems(p, head, tail, t);

    const near = 1 - smooth(span(height, 5, 9)) * (1 - tall);
    this.shadow.mesh.position.set(s.at.x + 0.06, s.at.y - 0.1, lerp(-0.34, -1.75, shown));
    this.shadow.opacity = lerp(0.5, 0.42, shown) * near;
    this.shadow.mesh.visible = near > 0.01;
    if (this.shadow.mesh.visible) this.shadow.render(stage.renderer, stage.scene);
  }

  /** The diamond goes ahead of the wire, and ends up over the ring. */
  private leadOn(p: number, head: number, t: number) {
    const { ring, s, tall } = this;
    // Past here the ring looks after it.
    if (p >= 0.912) return;
    const { model } = ring;
    this.on(head, s.a);
    s.a.z += 0.09;
    const opening = 1 - smooth(span(p, 0.03, 0.09));
    const waits = smooth(span(p, 0.575, 0.6)) * (1 - smooth(span(p, 0.62, 0.634)));
    const leaves = smoother(span(p, 0.848, 0.906));
    s.b.set(0, model.seat + 1.5, 0).applyMatrix4(model.group.matrixWorld);
    s.a.lerp(s.b, leaves);
    s.a.y += Math.sin(t * 0.8) * 0.02 * opening - 0.012 * waits;
    // Face up a little toward us, turning as it goes.
    s.q.setFromAxisAngle(X, lerp(0.62, 0, leaves));
    s.q.multiply(s.r.setFromAxisAngle(Y, head * 0.6 * (1 - leaves) + t * 0.4 * (1 - leaves) - this.whirl.left));
    const size = lerp(lerp(0.13, lerp(0.34, 0.26, tall), opening), model.stoneSize, leaves);
    ring.model.gem.visible = true;
    ring.model.gem.material.uniforms.uSet.value = 0;
    ring.hold(s.a, s.q, size);
  }

  /** Each drawing has diamonds along it. They ride the wire in as it is wound up. */
  private setGems(p: number, head: number, tail: number, t: number) {
    const { way, s, gems, places } = this;
    gems.visible = p < 0.9;
    if (!gems.visible) return;
    const swept = tail > 0.5;
    way.gems.forEach(({ at, size }, i) => {
      const here = swept ? Math.max(at, Math.min(tail + 0.1 + (way.gems.length - i) * 0.07, way.marks.end)) : at;
      this.on(here, s.a);
      const pop = span(head - at, 0.12, 0.9);
      const back = 1 + 2.2 * Math.pow(pop - 1, 3) + 1.2 * Math.pow(pop - 1, 2);
      const gone = smooth(span(here, way.marks.coil - 0.4, way.marks.coil + 2)) * (swept ? 1 : 0);
      s.a.z += WIRE * 1.1 + size * 0.3;
      s.b.copy(places[i].facing);
      s.b.x += Math.sin(t * 0.9 + i * 1.7) * 0.16;
      s.b.y += Math.sin(t * 0.7 + i * 2.3) * 0.12;
      s.q.setFromUnitVectors(Y, s.b.normalize()).multiply(s.r.setFromAxisAngle(Y, chance(i, 3) * TAU));
      s.m.compose(s.a, s.q, s.one.setScalar(Math.max(1e-5, size * (pop > 0 ? back : 0) * (1 - gone))));
      gems.setMatrixAt(i, s.m);
    });
    gems.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.ring.dispose();
    this.palette.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}

const HEIGHT = track([[0, 3.5], [0.2, 3.3], [0.35, 3.3], [0.402, 3.3], [0.5, 3.3], [0.632, 3.3], [0.765, 3.2], [0.87, 3.5], [0.93, 3.4], [1, 3.4]]);
const WIDTH = track([[0, 2.9], [0.2, 2.9], [0.35, 2.7], [0.402, 4.5], [0.5, 4.5], [0.545, 2.7], [0.632, 2.7], [0.682, 3], [0.765, 3], [0.8, 5], [0.87, 2.75], [1, 2.75]]);
const FOCUS = track([[0, 1.05], [0.5, 1.02], [0.765, 1.02], [0.87, 1.25], [0.94, 1.32], [1, 1.32]]);
