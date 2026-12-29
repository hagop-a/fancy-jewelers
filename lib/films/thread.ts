import * as THREE from "three";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { clamp, lerp, smooth, span } from "@/lib/jewel/math";
import { createMetal } from "@/lib/jewel/studio";
import { EMBER, type Clock } from "./foundry";
import { patch } from "./reveal";

/** Points along the thread, how many of them round off each end, and how many there are round it. */
const POINTS = 1150;
const TIP = 8;
const SIDES = 10;
/** Points along a shape, and along the way from one to the next. */
const ALONG = 900;
const ACROSS = 120;

/** One shape the thread can take: its points, evenly spaced, how thick it is at each, what the whole of it is fixed to, and how long it is. */
export type Shape = { points: THREE.Vector3[]; thick: Float32Array; on: THREE.Object3D; long: number };

/** Lays the thread out evenly along a line. `thick` is half its thickness, all along or by how far along it is, from 0 to 1. */
export function shape(line: readonly THREE.Vector3[], thick: number | ((f: number) => number), on: THREE.Object3D): Shape {
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + line[i].distanceTo(line[i - 1]));
  const long = far[far.length - 1] || 1e-6;
  let k = 0;
  const points = Array.from({ length: ALONG }, (_, i) => {
    const at = (i / (ALONG - 1)) * long;
    while (k < line.length - 2 && far[k + 1] < at) k++;
    return line[k].clone().lerp(line[k + 1], (at - far[k]) / (far[k + 1] - far[k] || 1));
  });
  return { points, thick: Float32Array.from({ length: ALONG }, (_, i) => (typeof thick === "number" ? thick : thick(i / (ALONG - 1)))), on, long };
}

type Way = {
  /** How far it carries on the way it was going before it turns, and from how far off it lines up with the next shape. */
  out: number;
  into: number;
  /** How far toward us it swings on the way. */
  toward: number;
  /** Moves the place it lines up from, to make the turn into the next shape a wider one. */
  round?: THREE.Vector3;
  /** Goes through these places instead, starting and ending the same way. */
  via?: readonly THREE.Vector3[];
  /** Bends the way across some more, by how far along it is, from 0 to 1. */
  sway?: (at: THREE.Vector3, u: number) => void;
  /** How far the front and the back of the thread have got, for how far the move has. Both from 0 to 1. */
  lead?: (move: number) => number;
  trail?: (move: number) => number;
};

/**
 * The way from one shape to the next: out at the end of the first, across in one curve, and in at the start of the second. The thread
 * only ever slides along it, as a pen does, so there is nowhere for it to tangle.
 */
export class Trip {
  /** How long the part between the two shapes is. */
  gap = 0;
  private readonly across = Array.from({ length: ACROSS }, () => new THREE.Vector3());
  private readonly far = new Float32Array(ACROSS);
  private readonly s = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), t: new THREE.Vector3() };
  private readonly lead: (move: number) => number;
  private readonly trail: (move: number) => number;
  private readonly curve: THREE.CatmullRomCurve3 | null = null;
  private seen = 1;

  constructor(readonly from: Shape, readonly to: Shape, private readonly way: Way) {
    this.lead = way.lead ?? smooth;
    this.trail = way.trail ?? smooth;
    if (way.via) {
      const end = () => [new THREE.Vector3(), new THREE.Vector3()];
      this.curve = new THREE.CatmullRomCurve3([...end(), ...way.via, ...end()], false, "centripetal");
    }
  }

  /** Works out the way across again, from where the two shapes are just now. */
  update() {
    const { from, to, across, far, way, s } = this;
    const last = from.points.length - 1;
    s.a.copy(from.points[last]).applyMatrix4(from.on.matrixWorld);
    s.t.copy(from.points[last - 4]).applyMatrix4(from.on.matrixWorld);
    s.c.subVectors(s.a, s.t).normalize().multiplyScalar(way.out).add(s.a);
    s.b.copy(to.points[0]).applyMatrix4(to.on.matrixWorld);
    s.t.copy(to.points[4]).applyMatrix4(to.on.matrixWorld);
    s.d.subVectors(s.b, s.t).normalize().multiplyScalar(way.into).add(s.b);
    s.c.z += way.toward;
    s.d.z += way.toward;
    if (way.round) s.d.add(way.round);
    if (this.curve) {
      // A little of each end, so that it leaves and arrives the way the shapes run.
      const { points } = this.curve;
      points[0].copy(s.a).multiplyScalar(2).sub(s.c);
      points[1].copy(s.a);
      points[points.length - 2].copy(s.b);
      points[points.length - 1].copy(s.b).multiplyScalar(2).sub(s.d);
    }
    for (let i = 0; i < ACROSS; i++) {
      const u = i / (ACROSS - 1), v = 1 - u;
      const at = across[i];
      if (this.curve) this.curve.getPoint((1 + u * (this.curve.points.length - 3)) / (this.curve.points.length - 1), at);
      else {
        at.copy(s.a).multiplyScalar(v * v * v);
        at.addScaledVector(s.c, 3 * v * v * u).addScaledVector(s.d, 3 * v * u * u).addScaledVector(s.b, u * u * u);
      }
      way.sway?.(at, u);
      far[i] = i ? far[i - 1] + at.distanceTo(across[i - 1]) : 0;
    }
    this.gap = far[ACROSS - 1];
  }

  /** How far along the whole way the front of the thread is, and the back of it. */
  head(move: number) {
    return this.from.long + (this.gap + this.to.long) * this.lead(clamp(move));
  }
  tail(move: number) {
    return (this.from.long + this.gap) * this.trail(clamp(move));
  }

  /** How much of the second shape is there, and how much of the first has gone, from 0 to 1. */
  drawn(move: number) {
    return clamp((this.head(move) - this.from.long - this.gap) / this.to.long);
  }
  erased(move: number) {
    return clamp(this.tail(move) / this.from.long);
  }

  /** How far the move has got when the front reaches a place on the second shape, and when the back leaves one on the first. */
  reaches(f: number) {
    return when(this.lead, (this.gap + f * this.to.long) / (this.gap + this.to.long));
  }
  leaves(f: number) {
    return when(this.trail, (f * this.from.long) / (this.from.long + this.gap));
  }

  /** Fills in the place that is this far along, and says how thick the thread is there. Has to be asked for in order. */
  place(at: number, to: THREE.Vector3): number {
    const { from, to: next, gap, across, far } = this;
    if (at <= from.long) return on(from, at / from.long, to);
    if (at >= from.long + gap) return on(next, (at - from.long - gap) / next.long, to);
    const way = at - from.long;
    if (far[this.seen - 1] > way) this.seen = 1;
    while (this.seen < ACROSS - 1 && far[this.seen] < way) this.seen++;
    const k = this.seen;
    to.lerpVectors(across[k - 1], across[k], (way - far[k - 1]) / (far[k] - far[k - 1] || 1));
    return lerp(from.thick[from.thick.length - 1], next.thick[0], smooth(way / gap));
  }
}

function on(shape: Shape, f: number, to: THREE.Vector3) {
  const { points, thick } = shape;
  const x = clamp(f) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(x));
  to.lerpVectors(points[i], points[i + 1], x - i).applyMatrix4(shape.on.matrixWorld);
  return lerp(thick[i], thick[i + 1], x - i);
}

/** Where something that only ever rises from 0 to 1 gets to a value. */
function when(rise: (x: number) => number, value: number) {
  let a = 0, b = 1;
  for (let i = 0; i < 18; i++) {
    const middle = (a + b) / 2;
    if (rise(middle) < value) a = middle;
    else b = middle;
  }
  return (a + b) / 2;
}

/** One length of gold that is never broken, which runs from one shape into the next. */
export class Thread {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly grid = new Grid(POINTS, SIDES);
  private readonly points = Array.from({ length: POINTS }, () => new THREE.Vector3());
  private readonly thick = new Float32Array(POINTS);
  private readonly heat: THREE.BufferAttribute;
  private was = "";

  constructor(clock: Clock) {
    const gold = createMetal("yellow", { roughness: 0.09 });
    this.heat = new THREE.BufferAttribute(new Float32Array(POINTS * SIDES), 1);
    this.grid.geometry.setAttribute("heat", this.heat);
    patch(gold, "thread", (shader) => {
      shader.uniforms.uClock = clock;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float heat;\nvarying float vHeat;\nvarying vec3 vSpot;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvHeat = heat;\nvSpot = mvPosition.xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vHeat;\nvarying vec3 vSpot;\nuniform float uClock;\n${EMBER}`)
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.7 * smoothstep(0.25, 0.8, vHeat);")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          if (vHeat > 0.01) {
            // Darker round the edges, with the light of a window running down it, as on anything wet.
            vec3 eye = normalize(vViewPosition);
            float facing = abs(dot(normal, eye));
            float moving = stir(vSpot * 1.6, uClock);
            totalEmissiveRadiance += ember(vHeat * mix(0.5, 0.94, facing * facing) * mix(0.84, 1.0, moving)) * 0.86;
            float window_ = dot(reflect(-eye, normal), normalize(vec3(-0.5, 0.42, 0.75)));
            totalEmissiveRadiance += vec3(1.0, 0.86, 0.56) * smoothstep(0.9, 0.985, window_) * (0.35 + 0.4 * moving) * smoothstep(0.1, 0.7, vHeat);
          }`,
        );
    });
    this.mesh = new THREE.Mesh(this.grid.geometry, gold);
    this.mesh.frustumCulled = false;
  }

  /**
   * Puts it `move` of the way along a trip. `heat` says how hot it is at a place, from how far along the way that is and how far the
   * front has got. `neck` is how much wider it is right where it starts, as it is where it comes up out of a pool.
   */
  run(trip: Trip, move: number, o: { heat?: (at: number, head: number) => number; neck?: number } = {}) {
    const { points, thick, heat, mesh } = this;
    const { neck = 0 } = o;
    mesh.visible = true;
    // Standing still, it only has to follow what it is fixed to.
    const still = move >= 1 && !o.heat ? `${trip.to.long}|${trip.to.on.matrixWorld.elements.map((n) => n.toFixed(5)).join()}` : "";
    if (still && still === this.was) return;
    this.was = still;
    trip.update();
    const head = trip.head(move), tail = trip.tail(move);
    const most = (head - tail) * 0.45;
    const first = Math.min(most, trip.place(tail, points[0]));
    const last = Math.min(most, trip.place(head, points[0]));
    for (let i = 0; i < POINTS; i++) {
      const end = POINTS - 1 - i;
      let at: number, r: number;
      if (i < TIP) {
        // Both ends are round.
        const a = ((i / TIP) * Math.PI) / 2;
        at = tail + first * (1 - Math.cos(a));
        r = first * Math.sin(a);
        trip.place(at, points[i]);
      } else if (end < TIP) {
        const a = ((end / TIP) * Math.PI) / 2;
        at = head - last * (1 - Math.cos(a));
        r = last * Math.sin(a);
        trip.place(at, points[i]);
      } else {
        at = lerp(tail + first, head - last, (i - TIP) / (POINTS - 1 - TIP * 2));
        r = Math.min(most, trip.place(at, points[i]));
      }
      if (neck) r *= 1 + neck * Math.exp(-at / 0.055);
      thick[i] = r;
      const hot = o.heat?.(at, head) ?? 0;
      for (let j = 0; j < SIDES; j++) heat.array[i * SIDES + j] = hot;
    }
    writeWire(this.grid, points, (t) => thick[Math.round(t * (POINTS - 1))]);
    heat.needsUpdate = true;
  }
}

/** Goes from one value to the next at even speed, but starts and stops gently. `soft` is how much of the way that takes at each end. */
export function glide(x: number, soft = 0.25) {
  const t = clamp(x);
  const top = 1 / (1 - soft);
  if (t < soft) return (top * t * t) / (2 * soft);
  if (t > 1 - soft) return 1 - (top * (1 - t) * (1 - t)) / (2 * soft);
  return top * (t - soft / 2);
}

/** The same, but only between these two moments. */
export const glides = (from: number, to: number, soft?: number) => (x: number) => glide(span(x, from, to), soft);
