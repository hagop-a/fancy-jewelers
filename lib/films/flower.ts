import * as THREE from "three";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { clamp, lerp, smooth, span, TAU } from "@/lib/jewel/math";
import { Palette, stones, type Placement } from "@/lib/jewel/parts";
import { RingModel } from "@/lib/jewel/ring";
import { createMetal } from "@/lib/jewel/studio";
import { patch } from "./reveal";
import { chance, samplesHere } from "./scene";

/** A sunflower's number, so the petals fall into spirals both ways round. */
export const PETALS = 34;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Points along a petal, and around it: across the front, then back across the back. */
const RINGS = 26;
/** Closer together toward the tip, so it comes to a clean point. */
const ALONG = Array.from({ length: RINGS }, (_, i) => 1 - Math.pow(1 - i / (RINGS - 1), 1.55));
const ringAt = (t: number) => (1 - Math.pow(1 - clamp(t), 1 / 1.55)) * (RINGS - 1);
const FRONT = [-1, -0.95, -0.84, -0.6, -0.3, 0, 0.3, 0.6, 0.84, 0.95, 1];
const SIDES = FRONT.length * 2;

/** The flower sits on the ring here, where the ring's middle is (0, 0) and its radius is 1. */
export const FOOT = 1.05;

type Petal = {
  long: number;
  wide: number;
  /** Where it joins: how far out from the middle, and how high. */
  out: number;
  up: number;
  /** Which way it leans at its foot and at its tip, shut and open, as angles from straight up. */
  shut: [number, number];
  open: [number, number];
  /** How deeply it is cupped, shut and open. Smaller is deeper. */
  cup: [number, number];
  phase: number;
};

/** How wide a petal is along its length. */
const outline = (t: number) => (Math.pow(t, 0.62) * Math.pow(1 - t, 0.72)) / 0.4035;

const rib = {
  out: new Float32Array(RINGS), up: new Float32Array(RINGS), sin: new Float32Array(RINGS), cos: new Float32Array(RINGS),
};

/** Works out the middle line of a petal, `o` of the way open. */
function spine({ long, out, up, shut, open }: Petal, o: number) {
  let r = out, y = up;
  for (let i = 0; i < RINGS; i++) {
    const t = ALONG[i];
    const angle = lerp(lerp(shut[0], shut[1], t), lerp(open[0], open[1], Math.pow(t, 1.35)), o);
    rib.sin[i] = Math.sin(angle);
    rib.cos[i] = Math.cos(angle);
    if (i) {
      const step = long * (t - ALONG[i - 1]);
      r += ((rib.sin[i] + rib.sin[i - 1]) / 2) * step;
      y += ((rib.cos[i] + rib.cos[i - 1]) / 2) * step;
    }
    rib.out[i] = r;
    rib.up[i] = y;
  }
}

/** Shapes a petal. `place` takes it from its own space, where it grows up y and opens toward x, to where it belongs. */
function writePetal(grid: Grid, petal: Petal, o: number, place: THREE.Matrix4, grown = 1) {
  spine(petal, o);
  const e = place.elements;
  for (let i = 0; i < RINGS; i++) {
    const t = ALONG[i];
    const wide = i === RINGS - 1 ? 0 : petal.wide * Math.max(0.1 * (1 - t), outline(t));
    // Shut, it wraps round what is inside it.
    const round = lerp(petal.cup[0] * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08))), petal.cup[1], o);
    for (let j = 0; j < SIDES; j++) {
      const front = j < FRONT.length;
      const u = front ? FRONT[j] : FRONT[SIDES - 1 - j];
      const a = (u * wide) / round;
      const rim = 0.006 + 0.011 * smooth(span(Math.abs(u), 0.7, 0.95)) * smooth(span(t, 0, 0.12)) * smooth(span(t, 1, 0.9));
      const thick = (Math.abs(u) === 1 ? 0.25 : 1) * rim * (front ? 1 : -1) * (i === RINGS - 1 ? 0.3 : 1);
      const ruffle = 0.018 * Math.sin(t * 8 + petal.phase) * u * u * o * t;
      const inward = round * (1 - Math.cos(a)) + thick * Math.cos(a) + ruffle;
      const side = round * Math.sin(a) - thick * Math.sin(a);
      const x = (rib.out[i] - rib.cos[i] * inward) * grown;
      const y = (rib.up[i] + rib.sin[i] * inward) * grown;
      const z = side * grown;
      grid.set(i, j, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
  }
  grid.commit();
}

/** A place on the middle line of the petal last worked out, and the way its face is turned. */
function onRib(t: number, lift: number, place: THREE.Matrix4, grown: number, at: THREE.Vector3, facing: THREE.Vector3) {
  const f = ringAt(t);
  const i = Math.min(RINGS - 2, Math.floor(f));
  const k = f - i;
  const sin = lerp(rib.sin[i], rib.sin[i + 1], k), cos = lerp(rib.cos[i], rib.cos[i + 1], k);
  at.set((lerp(rib.out[i], rib.out[i + 1], k) - cos * lift) * grown, (lerp(rib.up[i], rib.up[i + 1], k) + sin * lift) * grown, 0).applyMatrix4(place);
  facing.set(-cos, sin, 0).transformDirection(place);
}

/** Tells the shader where on a petal it is: along it, and across it. */
const VEINS = Float32Array.from({ length: RINGS * SIDES * 2 }, (_, i) => {
  const point = i >> 1, side = point % SIDES;
  return i % 2 ? FRONT[side < FRONT.length ? side : SIDES - 1 - side] : ALONG[Math.floor(point / SIDES)];
});

/**
 * Finishes the petals the way a goldsmith would: fine lines cut from the foot to the tip, a satin face
 * and a bright polished edge. It is darker down where they crowd together, too.
 */
function engrave(material: THREE.MeshStandardMaterial) {
  patch(material, "engrave", (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 vein;\nvarying vec2 vVein;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvVein = vein;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vVein;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float edge = max(smoothstep(0.8, 0.88, abs(vVein.y)), smoothstep(0.93, 0.98, vVein.x));
        diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(0.0, 0.62, vVein.x)) * mix(0.93, 1.0, edge);`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.24, 0.08, edge);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        // Too fine to see, they fade away instead of shimmering.
        float line = vVein.y * 13.0 * (1.0 + 0.25 * vVein.x);
        vec2 step_ = vec2(dFdx(line), dFdy(line));
        float seen = (1.0 - edge) * smoothstep(0.42, 0.14, length(step_)) * smoothstep(0.02, 0.2, vVein.x) * smoothstep(0.93, 0.66, vVein.x);
        vec2 slope = 0.0042 * seen * sin(6.2831853 * line) * step_;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float area = dot(sx, r1);
        normal = normalize(abs(area) * normal - sign(area) * (slope.x * r1 + slope.y * r2));`,
      );
  });
}

/** One petal or leaf, and the diamonds on it. */
export type Part = { petal: Petal; grid: Grid; place: THREE.Matrix4; last: number; gems: { t: number; size: number; index: number }[] };

const Y = new THREE.Vector3(0, 1, 0);
const DOWN = Math.PI * 1.5;
const STEM_RINGS = 190;

/** A gold flower with a diamond on every petal, and a stem that can hang down or be bent round into a ring. */
export class Flower {
  readonly group = new THREE.Group();
  readonly metals: THREE.MeshStandardMaterial[];
  readonly settings: THREE.Color[];
  readonly petals: Part[] = [];
  readonly sepals: Part[] = [];
  readonly leaves: (Part & { s: number; way: 1 | -1; side: number })[] = [];
  /** Where every small diamond goes just now. */
  readonly spots: Placement[] = [];
  /** The small diamonds themselves. */
  readonly gems: THREE.InstancedMesh;
  /** What holds the big diamond, in the middle. */
  readonly heart: RingModel;
  readonly stalk: THREE.Mesh;
  readonly cup: THREE.Mesh;
  readonly palette: Palette;
  readonly path = Array.from({ length: STEM_RINGS }, () => new THREE.Vector3());
  private readonly gold = createMetal("yellow");
  private readonly bright = createMetal("yellow", { roughness: 0.08 });
  private readonly stem = new Grid(STEM_RINGS, 12);
  private readonly vine = new Grid(STEM_RINGS * 2, 7);
  private readonly twist = Array.from({ length: STEM_RINGS * 2 }, () => new THREE.Vector3());
  private readonly stamens: { wire: THREE.InstancedMesh; tips: THREE.InstancedMesh; turn: number[] };
  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), m: new THREE.Matrix4(), one: new THREE.Vector3(),
  };

  constructor() {
    const holder = this.group;
    engrave(this.gold);
    const samples = samplesHere();
    this.palette = new Palette("yellow", samples);
    this.heart = new RingModel({ shank: "none", samples, carat: 0.95 });
    this.metals = [this.gold, this.bright, this.palette.metal, ...this.heart.metals];
    this.settings = [this.palette.setting, this.heart.gem.material.uniforms.uSetting.value];

    const add = (petal: Petal, place: THREE.Matrix4, gems: { t: number; size: number }[]): Part => {
      const grid = new Grid(RINGS, SIDES);
      grid.geometry.setAttribute("vein", new THREE.BufferAttribute(VEINS, 2));
      const mesh = new THREE.Mesh(grid.geometry, this.gold);
      mesh.frustumCulled = false;
      holder.add(mesh);
      const set = gems.map((gem) => {
        this.spots.push({ position: new THREE.Vector3(), facing: Y.clone(), size: gem.size });
        return { ...gem, index: this.spots.length - 1 };
      });
      return { petal, grid, place, last: -1, gems: set };
    };
    /** Evenly graded stones up the middle of a petal. */
    const row = (from: number, to: number, long: number, big: number) => {
      const set: { t: number; size: number }[] = [];
      let t = from;
      while (t < to) {
        const size = big * lerp(1, 0.52, (t - from) / (to - from));
        set.push({ t, size });
        t += (size * 2.12) / long;
      }
      return set;
    };

    for (let i = 0; i < PETALS; i++) {
      // The first is at the heart of it, and each after that is bigger and further out.
      const k = Math.sqrt((i + 0.6) / PETALS);
      const long = lerp(0.36, 1.06, k);
      const petal: Petal = {
        long,
        wide: lerp(0.15, 0.34, k),
        out: lerp(0.05, 0.12, k),
        up: lerp(0.17, -0.03, k),
        shut: [lerp(0.2, 0.62, k), lerp(-0.24, -0.62, k)],
        open: [lerp(0.9, 1.05, k), lerp(0.84, 1.72, k)],
        // Open, the outer ones lie nearly flat, so their edges stay under the petals above.
        cup: [lerp(0.12, 0.36, k), lerp(0.36, 1.9, k)],
        phase: chance(i, 4) * TAU,
      };
      const place = new THREE.Matrix4().makeRotationY(i * GOLDEN).setPosition(0, FOOT, 0);
      this.petals.push(add(petal, place, row(0.34, 0.86, long, lerp(0.026, 0.043, k))));
    }
    for (let i = 0; i < 5; i++) {
      const petal: Petal = {
        long: 0.52, wide: 0.13, out: 0.09, up: -0.03, shut: [0.9, 0.1], open: [1.3, 2.15], cup: [0.4, 0.7], phase: i,
      };
      this.sepals.push(add(petal, new THREE.Matrix4().makeRotationY((i / 5) * TAU + 0.3).setPosition(0, FOOT, 0), []));
    }
    // Leaves near the flower, on both ends of the stem, so they end up on both shoulders of the ring.
    for (const way of [1, -1] as const) {
      [0.46, 0.7, 0.98].forEach((s, i) => {
        const long = 0.56 - i * 0.09;
        const petal: Petal = {
          long, wide: 0.15 - i * 0.02, out: 0.02, up: 0, shut: [0.1, 0.02], open: [0.75, 0.42], cup: [0.12, 0.4], phase: i * 2,
        };
        const leaf = add(petal, new THREE.Matrix4(), row(0.24, 0.84, long, 0.03));
        this.leaves.push({ ...leaf, s: way > 0 ? s : TAU - s, way, side: (i % 2 ? -1 : 1) * way });
      });
    }

    const order = this.spots.map((_, i) => i);
    const turns = new Array<number>(order.length).fill(0);
    this.petals.forEach(({ gems }, i) => gems.forEach(({ t, index }) => (turns[index] = (i / PETALS) * 0.72 + t * 0.28)));
    this.leaves.forEach(({ gems }) => gems.forEach(({ t, index }) => (turns[index] = t * 0.4)));
    this.gems = stones(this.palette, this.spots, turns);
    holder.add(this.gems);

    const tube = new THREE.CylinderGeometry(0.0055, 0.0085, 1, 6, 1).translate(0, 0.5, 0);
    const bead = new THREE.IcosahedronGeometry(0.024, 3);
    const many = 21;
    this.stamens = {
      wire: new THREE.InstancedMesh(tube, this.bright, many),
      tips: new THREE.InstancedMesh(bead, this.bright, many),
      turn: Array.from({ length: many }, (_, i) => i * GOLDEN),
    };
    this.stamens.wire.frustumCulled = this.stamens.tips.frustumCulled = false;

    const profile = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 13) * Math.PI * 0.5;
      return new THREE.Vector2(0.045 + 0.115 * Math.sin(a), FOOT - 0.13 + 0.15 * (1 - Math.cos(a)));
    });
    this.cup = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), this.bright);
    const stem = (this.stalk = new THREE.Mesh(this.stem.geometry, this.bright));
    const vine = new THREE.Mesh(this.vine.geometry, this.bright);
    stem.frustumCulled = vine.frustumCulled = false;
    holder.add(stem, vine, this.cup, this.heart.group, this.stamens.wire, this.stamens.tips);
  }

  /** Reshapes a petal, if it has moved enough to see: `o` of the way open, and `grown` to this share of its size. */
  shape(part: Part, o: number, grown = 1) {
    // Both in one number, since growing never matters by more than this either.
    const now = o + grown * 8;
    if (Math.abs(now - part.last) < 0.0004) return;
    part.last = now;
    writePetal(part.grid, part.petal, o, part.place, Math.max(1e-4, grown));
    for (const { t, size, index } of part.gems) {
      const spot = this.spots[index];
      onRib(t, 0.008 + size * 0.05, part.place, grown, spot.position, spot.facing);
      spot.size = Math.max(1e-5, size * grown);
    }
  }

  readonly corner = { up: 0, low: 0 };

  /**
   * Draws the stem as a line that starts under the flower and turns as it goes. Growing, it drops and
   * runs off to the left under the headline. Later it hangs straight, then turns all the way round. `wound` is how much of the finer wire there is.
   */
  bendStem(opening: number, lean: number, curl: number, wound = 1) {
    const { path, twist } = this;
    const long = lerp(8.4, TAU, Math.max(curl, 1 - opening));
    const step = long / (STEM_RINGS - 1);
    let x = 0, y = FOOT - lerp(0.1, 0.05, curl);
    const from = 0.5, bend = 0.72;
    this.corner.up = Math.round((from - 0.02) / step);
    this.corner.low = Math.min(STEM_RINGS - 1, Math.round((from + bend + 0.5) / step));
    const ease = (s: number) => {
      const straight = DOWN - lean * smooth(span(s, 0, from)) - (Math.PI / 2) * opening * smooth(span(s, from, from + bend));
      return lerp(straight, Math.PI + s, curl);
    };
    for (let i = 0; i < STEM_RINGS; i++) {
      path[i].set(x, y, 0);
      const way = ease((i + 0.5) * step);
      x += Math.cos(way) * step;
      y += Math.sin(way) * step;
    }
    if (curl > 0) {
      // Rounding would leave the two ends a hair apart. They meet under the flower.
      const gap = path[STEM_RINGS - 1];
      const dx = -gap.x * smooth(span(curl, 0.9, 1)), dy = (FOOT - 0.05 - gap.y) * smooth(span(curl, 0.9, 1));
      path.forEach((point, i) => {
        const k = i / (STEM_RINGS - 1);
        point.x += dx * k;
        point.y += dy * k;
      });
    }
    writeWire(this.stem, path, (k) => {
      const s = k * long;
      const neck = 1 + 0.5 * Math.exp(-s * 9) + (curl ? 0.5 * Math.exp(-(long - s) * 9) * curl : 0);
      return lerp(0.036, 0.05, curl) * neck;
    });
    // A finer wire winds round it.
    const n = twist.length;
    for (let i = 0; i < n; i++) {
      const f = (i / (n - 1)) * (STEM_RINGS - 1);
      const a = Math.min(STEM_RINGS - 2, Math.floor(f));
      this.s.a.lerpVectors(path[a], path[a + 1], f - a);
      this.s.b.subVectors(path[a + 1], path[a]).normalize();
      const turn = (i / (n - 1)) * long * 7;
      const r = lerp(0.036, 0.05, curl) + 0.012;
      twist[i].copy(this.s.a);
      twist[i].x += -this.s.b.y * Math.cos(turn) * r;
      twist[i].y += this.s.b.x * Math.cos(turn) * r;
      twist[i].z += Math.sin(turn) * r;
    }
    writeWire(this.vine, twist, 0.0125 * wound);
  }

  /** Puts a leaf on the stem, growing toward the flower. */
  placeLeaf(leaf: (typeof this.leaves)[number], o: number, curl: number) {
    const { s, path } = this;
    const long = this.path.reduce((sum, point, i) => (i ? sum + point.distanceTo(path[i - 1]) : 0), 0);
    // On the ring they sit a little lower, clear of the petals, and lie closer to the band.
    const f = clamp((leaf.s + leaf.way * 0.24 * curl) / long, 0, 0.999) * (STEM_RINGS - 1);
    const i = Math.min(STEM_RINGS - 2, Math.floor(f));
    s.a.lerpVectors(path[i], path[i + 1], f - i);
    // Up the stem toward the flower, whichever end this is.
    s.b.subVectors(path[i], path[i + 1]).normalize().multiplyScalar(leaf.way);
    const outward = s.c.set(-s.b.y, s.b.x, 0).multiplyScalar(-leaf.way);
    // To the front and back in turn, and a little outward.
    outward.multiplyScalar(lerp(0.55, 0.95, curl)).add(s.d.set(0, 0, leaf.side)).normalize();
    s.d.crossVectors(outward, s.b).normalize();
    leaf.place.makeBasis(outward, s.b, s.d).setPosition(s.a.x, s.a.y, s.a.z);
    const grown = smooth(clamp(o * 1.6));
    leaf.petal.open[0] = lerp(0.75, 0.62, curl);
    leaf.petal.open[1] = lerp(0.42, -0.2, curl);
    writePetal(leaf.grid, leaf.petal, o, leaf.place, Math.max(1e-4, grown));
    for (const { t, size, index } of leaf.gems) {
      const spot = this.spots[index];
      onRib(t, 0.008 + size * 0.05, leaf.place, grown, spot.position, spot.facing);
      spot.size = Math.max(1e-5, size * grown);
    }
  }

  setGems(petals: number, leaves: number) {
    const { gems, spots, s } = this;
    const first = this.leaves[0].gems[0].index;
    const turn = gems.geometry.getAttribute("turn") as THREE.InstancedBufferAttribute;
    spots.forEach(({ position, facing, size }, i) => {
      const arrive = i < first ? petals : leaves;
      const landed = clamp(arrive * 1.35 - turn.array[i], 0, 0.35) / 0.35;
      const gap = 1 - landed;
      s.a.copy(position).addScaledVector(facing, gap * gap * 0.42);
      s.q.setFromUnitVectors(Y, facing).multiply(s.r.setFromAxisAngle(Y, i * 0.7));
      s.m.compose(s.a, s.q, s.one.setScalar(Math.max(1e-5, size * landed * (2 - landed))));
      gems.setMatrixAt(i, s.m);
    });
    gems.instanceMatrix.needsUpdate = true;
    // Their arrival is worked out here, so the shader's own is over with.
    this.palette.pave.uniforms.uArrive.value = 2;
  }

  setStamens(grown: number, t: number) {
    const { s, stamens } = this;
    const { wire, tips } = stamens;
    wire.visible = tips.visible = grown > 0.001;
    if (!wire.visible) return;
    stamens.turn.forEach((turn, i) => {
      const ring = 0.17 + 0.05 * chance(i, 8);
      const tilt = 0.7 + 0.24 * chance(i, 9) + Math.sin(t * 0.9 + i) * 0.012;
      const long = (0.38 + 0.1 * chance(i, 10)) * grown;
      s.a.set(Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn));
      s.b.set(Math.cos(turn) * ring, FOOT + 0.1, Math.sin(turn) * ring);
      s.q.setFromUnitVectors(Y, s.a);
      wire.setMatrixAt(i, s.m.compose(s.b, s.q, s.one.set(1, Math.max(long, 1e-4), 1)));
      tips.setMatrixAt(i, s.m.compose(s.c.copy(s.b).addScaledVector(s.a, long), s.q, s.one.setScalar(Math.max(grown, 1e-4))));
    });
    wire.instanceMatrix.needsUpdate = tips.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.heart.dispose();
    this.palette.dispose();
  }
}
