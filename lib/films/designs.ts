import * as THREE from "three";
import { MOTIF_OUTLINE } from "@/lib/custom/motifs";
import type { Samples } from "@/lib/jewel/gem";
import { wire } from "@/lib/jewel/grid";
import { lerp, smooth, span, TAU } from "@/lib/jewel/math";
import { along, Palette, prongs, rope, tennis, type Placement } from "@/lib/jewel/parts";
import { v } from "@/lib/jewel/pieces";
import { casts } from "@/lib/jewel/shadow";
import { FANCY } from "./pen";
import { unfold, type Shown } from "./reveal";
import { shape, type Shape } from "./thread";

const FRONT = v(0, 0, 1);

/** A piece of jewelry built round one unbroken line of gold. Everything else in it comes in as the line goes by, and goes with it too. */
export class Design {
  /** What holds it: how it is turned, and where it is. */
  readonly holder = new THREE.Group();
  /** Everything but the line and the stones. */
  readonly gold = new THREE.Group();
  readonly palette: Palette;
  line!: Shape;
  /** Where the small stones go, and how far along the line each of those is, from 0 to 1. */
  readonly spots: Placement[] = [];
  readonly late: number[] = [];
  /** The place of the big one, and how far along the line that is. */
  big: Placement & { late: number } = { position: v(0, 0), facing: FRONT, size: 0.1, late: 1 };
  private readonly shown: Shown = { value: 0 };
  private readonly gone: Shown = { value: 0 };
  /** Things that are either there or not, and when their turn comes. */
  private readonly whole: { object: THREE.Object3D; late: number; goes: number }[] = [];

  constructor(samples: Samples) {
    this.palette = new Palette("yellow", samples);
    for (const metal of [this.palette.metal, this.palette.links]) unfold(metal, this.shown, this.gone);
    this.holder.add(this.gold);
  }

  /** Shows it as far as the line has been drawn, less what of the line has gone again. */
  update(shown: number, gone: number) {
    const { gold, holder } = this;
    this.shown.value = shown;
    this.gone.value = gone;
    gold.visible = shown > 0 && gone < 1;
    if (!gold.visible) return;
    for (const { object, late, goes } of this.whole) {
      const grown = smooth(span(shown * 1.1, late, late + 0.1)) * (1 - smooth(span(gone * 1.06, goes, goes + 0.06)));
      object.visible = grown > 0.001;
      object.scale.setScalar(Math.max(grown, 1e-4));
    }
    casts(holder, smooth(shown) * (1 - smooth(gone)));
  }

  /** Adds many of the same thing. `late` says when each of them comes, and `goes` when it goes. */
  many(mesh: THREE.InstancedMesh, late: (i: number) => number, goes = late) {
    mesh.geometry.setAttribute("late", new THREE.InstancedBufferAttribute(Float32Array.from({ length: mesh.count * 2 }, (_, i) => (i % 2 ? goes : late)(i >> 1)), 2));
    this.gold.add(mesh);
  }

  /** Adds a wire that is drawn along with the line. */
  wire(points: THREE.Vector3[], thick: number, sides = 9) {
    const mesh = wire(points, thick, this.palette.metal, { sides });
    mesh.geometry.setAttribute("late", new THREE.BufferAttribute(Float32Array.from({ length: points.length * sides * 2 }, (_, i) => Math.floor((i >> 1) / sides) / (points.length - 1)), 2));
    mesh.frustumCulled = false;
    this.gold.add(mesh);
  }

  /** Adds something that grows all in one go, out of the middle of itself. */
  one(object: THREE.Object3D, late: number, goes = late) {
    object.traverse((part) => {
      if (part instanceof THREE.Mesh) part.geometry.setAttribute("late", new THREE.BufferAttribute(new Float32Array(part.geometry.attributes.position.count * 2).fill(-1), 2));
    });
    this.whole.push({ object, late, goes });
    this.gold.add(object);
  }

  /** Places for stones along the line, as close as they will go without running into each other. Where it crosses itself one row stops. */
  beset(points: readonly THREE.Vector3[], wire: number, size: number, from = 0, to = 1) {
    const { spots, late } = this;
    points.forEach((p, i) => {
      if (spots.some((o) => Math.hypot(o.position.x - p.x, o.position.y - p.y) < (o.size + size) * 0.97)) return;
      spots.push({ position: v(p.x, p.y, p.z + wire * 0.72 + size * 0.24), facing: FRONT, size, roll: spots.length * 0.7 });
      late.push(lerp(from, to, i / (points.length - 1)));
    });
  }

  /**
   * A rope chain going up out of sight on one side, with a small ring where it is fixed on. If that comes near the end of the line, the
   * chain comes down to meet it. Both let go as soon as the line starts to leave.
   */
  hang(from: THREE.Vector3, side: 1 | -1, late: number) {
    const curve = new THREE.CatmullRomCurve3([from, v(from.x + side * 0.09, from.y + 0.5, -0.01), v(from.x + side * 0.3, from.y + 1.6, -0.02), v(from.x + side * 0.62, from.y + 3, -0.02), v(from.x + side * 0.9, from.y + 4.2, -0.02)]);
    const chain = rope(this.palette, curve, 0.03);
    const up = (i: number) => 0.22 * (i / chain.count);
    this.many(chain, late > 0.7 ? (i) => late - up(i) : (i) => late + up(i), (i) => up(i));
    this.loop(from.x, from.y, 0.044, late, 0);
  }

  loop(x: number, y: number, r: number, late: number, goes = late) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.3, 12, 32), this.palette.metal);
    ring.position.set(x, y, 0);
    this.one(ring, late, goes);
  }

  /** What holds the big stone: a wire basket with four prongs. */
  basket(x: number, y: number, r: number, late: number, goes: number, z = 0) {
    const holds = prongs(this.palette, r);
    holds.position.set(x, y, z);
    this.one(holds, late, goes);
    this.big = { position: v(x, y, z + 0.075 * (r / 0.215)), facing: FRONT, size: r, late };
  }

  dispose() {
    this.palette.dispose();
  }
}

/** Three tennis necklaces, one inside another. The line is the longest of them, and the other two are drawn along with it. */
export function necklace(samples: Samples) {
  const piece = new Design(samples);
  const drape = (w: number, bottom: number, top = 2.05) => {
    const side = [[0.43, 0.06], [0.79, 0.27], [1.02, 0.62], [1.1, 1], [1.15, 1.5], [1.18, 2.1]].map(([x, y]) => [x * w, lerp(bottom, top, y)]);
    return new THREE.CatmullRomCurve3([...side.map(([x, y]) => v(-x, y)).reverse(), v(0, bottom), ...side.map(([x, y]) => v(x, y))]);
  };
  const rows = [[0.78, 0.12, 0.054, 0], [1.02, -0.36, 0.064, 0.03], [1.27, -0.86, 0.076, 0.06]] as const;
  rows.forEach(([w, bottom, size, z], row) => {
    const curve = drape(w, bottom);
    const places = along(curve, size * 2.06).map(({ point, tangent }) => ({ position: point.setZ(z), facing: FRONT, size, roll: Math.atan2(-tangent.y, tangent.x) }));
    const strand = tennis(piece.palette, places, false);
    const [cups, links, stones] = strand.children as [THREE.InstancedMesh, THREE.Mesh, THREE.InstancedMesh];
    // The stones in it are the ones that fly in, and the line takes the place of its links.
    for (const spare of [links, stones]) {
      strand.remove(spare);
      spare.geometry.dispose();
    }
    const late = (i: number) => i / (places.length - 1);
    piece.many(cups, late);
    piece.spots.push(...places);
    piece.late.push(...places.map((_, i) => late(i)));
    const run = curve.getSpacedPoints(420).map((p) => p.setZ(z - size * 0.66));
    if (row < 2) piece.wire(run, size * 0.26);
    else piece.line = shape(run, size * 0.26, piece.holder);
  });
  piece.loop(0, -0.955, 0.03, 0.5);
  piece.basket(0, -1.165, 0.185, 0.52, 0.42, 0.045);
  return piece;
}

/** Where the line crosses itself, one part has to pass over the other. */
function weave(points: THREE.Vector3[], depth: number) {
  let far = 0;
  points.forEach((p, i) => {
    if (i) far += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    p.z = depth * Math.sin(far * 1.9);
  });
  return points;
}

/** "Fancy," in one stroke of gold, set with diamonds from end to end. */
export function name(samples: Samples) {
  const piece = new Design(samples);
  const big = 1.6, wire = 0.036;
  const at = ([x, y]: readonly [number, number]) => v((x - 0.82) * big, (y - 0.06) * big);
  const curve = new THREE.CatmullRomCurve3(FANCY.map(at), false, "centripetal");
  const points = weave(curve.getSpacedPoints(1100), 0.032);
  piece.line = shape(points, wire, piece.holder);
  piece.beset(points, wire, 0.037);
  piece.hang(at([0.05, 0.47]).add(v(-0.01, 0.055)), -1, 0.03);
  piece.hang(points[points.length - 1].clone().add(v(0.02, 0.055)), 1, 0.97);
  // One more hangs from the tail of the y.
  const low = points.reduce((a, b) => (b.y < a.y ? b : a));
  const drop = 0.13, late = points.indexOf(low) / points.length;
  piece.loop(low.x, low.y - 0.045, 0.034, late);
  piece.basket(low.x, low.y - 0.075 - drop, drop, late, late - 0.12);
  return piece;
}

/** A butterfly in filigree: once round the outside, and then a curl in each wing, without lifting. */
export function butterfly(samples: Samples) {
  const piece = new Design(samples);
  const big = 0.0235, wire = 0.03;
  const at = (x: number, y: number) => v((x - 50) * big, (46 - y) * big);
  const [x0, y0, ...rest] = MOTIF_OUTLINE.butterfly.d.match(/-?[\d.]+/g)!.map(Number);
  const outside: THREE.Vector3[] = [at(x0, y0)];
  for (let i = 0; i < rest.length; i += 6) {
    const [a, b, c, d, x, y] = rest.slice(i, i + 6);
    outside.push(...new THREE.CubicBezierCurve3(outside[outside.length - 1], at(a, b), at(c, d), at(x, y)).getSpacedPoints(80).slice(1));
  }
  const mirror = (points: [number, number][]) => points.map(([x, y]): [number, number] => [100 - x, y]);
  const upper: [number, number][] = [[43, 29], [31, 19], [19, 16], [14, 23], [18, 34], [29, 40], [36, 35], [33, 28], [27, 29]];
  const lower: [number, number][] = [[44, 60], [33, 61], [25, 68], [27, 78], [36, 79], [40, 71], [35, 67]];
  const back = (points: [number, number][]) => [...points, ...points.slice(0, -1).reverse()];
  const curls = (points: [number, number][]) => new THREE.CatmullRomCurve3(points.map(([x, y]) => at(x, y)), false, "centripetal");
  // Down the middle, and out into each wing and back.
  const inside = curls([[50, 36], ...back(upper), [50, 36], ...back(mirror(upper)), [50, 36], [50, 49], [50, 62], ...back(lower), [50, 62], ...back(mirror(lower)), [50, 62]]);
  const curled = inside.getSpacedPoints(900);
  const far = (points: THREE.Vector3[]) => points.reduce((sum, p, i) => (i ? sum + p.distanceTo(points[i - 1]) : 0), 0);
  const share = far(outside) / (far(outside) + inside.getLength());
  piece.line = shape([...outside, ...curled.slice(1)], (f) => lerp(wire, wire * 0.8, smooth(span(f, share - 0.02, share + 0.02))), piece.holder);
  piece.beset(outside, wire, 0.047, 0, share);
  piece.beset(curled, wire, 0.03, share, 1);
  // Each corner has a chain, from the time the line has been there.
  const near = (x: number) => (outside.reduce((best, p, i) => (p.distanceTo(at(x, 7.5)) < outside[best].distanceTo(at(x, 7.5)) ? i : best), 0) / outside.length) * share;
  piece.hang(at(14, 7.5).add(v(0, 0.05)), -1, near(14));
  piece.hang(at(86, 7.5).add(v(0, 0.05)), 1, near(86));
  piece.basket(0, at(50, 48.5).y, 0.165, 0.86, 0.12);
  return piece;
}

/** Once round a finger, starting and ending at the top, where the two ends run into each other. The ring's radius is 1. */
export const around = Array.from({ length: 367 }, (_, i) => v(-Math.sin(((i - 3) / 360) * TAU), Math.cos(((i - 3) / 360) * TAU)));
