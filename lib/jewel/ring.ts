import * as THREE from "three";
import { outlinePoint, PRONGS, stone, type Cut } from "./cuts";
import { createGemGeometry, createGemMaterial, type GemMaterial, type Samples } from "./gem";
import type { Gemstone } from "./gemstones";
import { Grid, roundedTip, writeWire } from "./grid";
import { clamp, easeOut, lerp, smooth, smoother, span, TAU } from "./math";
import type { Metal } from "./metals";
import { createMetal, metalColor, type Work } from "./studio";

/** How far along each step of making the ring is. Everything runs 0 to 1. */
export type RingState = {
  /** Straight bar to closed circle. */
  bend: number;
  /** The two ends fusing together. */
  seam: number;
  /** Glow at the seam. */
  heat: number;
  /** Round bar to shaped, comfortable band. */
  shape: number;
  /** Satin to mirror, travelling once around the band. */
  polish: number;
  /** Arches, prongs and rails growing out of the band. */
  setting: number;
  /** Seats drilled for the small stones, and the beaded edge rolled beside them. */
  seats: number;
  /** Small stones going in one after another. */
  pave: number;
  /** Prongs folding over the big stone. */
  close: number;
};

export const FINISHED: RingState = {
  bend: 1, seam: 1, heat: 0, shape: 1, polish: 1, setting: 1, seats: 1, pave: 1, close: 1,
};

/** A plain band, one set with small diamonds up to the stone, or no band at all, as in a stud. */
export type Shank = "plain" | "diamond" | "none";

/** Where a small stone belongs, in the ring's own space. */
export type Seat = { position: THREE.Vector3; facing: THREE.Vector3; size: number };

/** How far the i-th of n small stones is into its trip, given how far along the whole row is. */
export const settling = (i: number, n: number, pave: number) => span(pave, (i / n) * 0.7, (i / n) * 0.7 + 0.3);

const RINGS = 341;
const SIDES = 36;
const HALF = Math.PI;
const PRONG_RINGS = 40;
const PRONG_SIDES = 14;
const PRONG_RADIUS = 0.031;
const SETTING_BASE = 1.035;
/** Size of the rail that ties the prongs together, against the stone's outline. */
const RAIL = 0.74;

/** Where the small stones start and where the arch leaves the band, in radians from the top. */
const LOW = 1.4;
const LEAVE = 0.74;
const ARCH_RINGS = 60;
const ARCH_SIDES = 24;
/** The most small stones any cut needs. */
export const MOST_SEATS = 72;

/** The weight a stone has at the sizes below, going by its width against a size 7 band. */
export const USUAL_CARAT = 1.7;

/** Stone half-widths in band units, so each cut looks like a similar carat weight. */
const STONE_SIZE: Record<Cut, number> = {
  round: 0.42, oval: 0.36, cushion: 0.385, pear: 0.33, marquise: 0.285, emerald: 0.345,
};

type Prong = { grid: Grid; contact: THREE.Vector2; out: THREE.Vector2 };
/** A point along the top of the shoulder: where it is, which way is out, and how wide the metal is there. */
type Station = { x: number; y: number; nx: number; ny: number; half: number; along: number };
type Bead = { position: THREE.Vector3; size: number; at: number };

const scratch = new THREE.Object3D();
const Y = new THREE.Vector3(0, 1, 0);

export class RingModel {
  readonly group = new THREE.Group();
  readonly gem: THREE.Mesh<THREE.BufferGeometry, GemMaterial>;
  readonly metal: THREE.MeshStandardMaterial;
  cut: Cut = "round";
  /** Where the middle of the stone's girdle sits once it is set. */
  seat = 0;
  stoneSize = 0;
  /** The small stones, in the order they go in. The ring itself never draws them. */
  seats: Seat[] = [];

  private readonly work: Work = { heat: { value: 0 }, polish: { value: 1 } };
  private readonly settingMetal: THREE.MeshStandardMaterial;
  private readonly drilled: THREE.MeshStandardMaterial;
  private readonly band = new Grid(RINGS, SIDES);
  private readonly head = new THREE.Group();
  private prongs: Prong[] = [];
  private rail: Grid | null = null;
  private railPath: THREE.Vector3[] = [];
  private collar: THREE.Mesh | null = null;
  private stations: Station[] = [];
  private arches: Grid[] = [];
  private gallery: { grid: Grid; path: { p: THREE.Vector3; out: THREE.Vector3 }[]; y: number } | null = null;
  private grips: { mesh: THREE.InstancedMesh; beads: Bead[] } | null = null;
  private edge: { mesh: THREE.InstancedMesh; beads: Bead[] } | null = null;
  private holes: THREE.InstancedMesh | null = null;
  private shelf: { mesh: THREE.Mesh; y: number } | null = null;
  private last = "";
  private bandLast = "";
  private smallLast = "";
  private readonly halfX = new Float32Array((RINGS + 1) / 2);
  private readonly halfY = new Float32Array((RINGS + 1) / 2);
  private readonly halfA = new Float32Array((RINGS + 1) / 2);

  private readonly prongAngles?: number[];
  private readonly bandWidth: number;
  private readonly samples: Samples;
  private readonly shank: Shank;
  private readonly halo: boolean;
  private readonly kind: Gemstone;
  private readonly scale: number;

  constructor(
    options: {
      cut?: Cut;
      metal?: Metal;
      samples?: Samples;
      bandWidth?: number;
      shank?: Shank;
      /** Prong directions in degrees, when the usual ones for the cut will not do. */
      prongs?: number[];
      /** What the big stone is, what it weighs, and whether small ones circle it. */
      stone?: Gemstone;
      carat?: number;
      halo?: boolean;
    } = {},
  ) {
    this.kind = options.stone ?? "diamond";
    this.scale = Math.cbrt((options.carat ?? USUAL_CARAT) / USUAL_CARAT);
    this.halo = options.halo ?? false;
    this.prongAngles = options.prongs?.map((d) => (d * Math.PI) / 180);
    const metal = options.metal ?? "yellow";
    this.shank = options.shank ?? "plain";
    this.metal = createMetal(metal, { work: this.work });
    this.settingMetal = createMetal(metal);
    this.drilled = createMetal(metal, { roughness: 0.35, shade: 0.42 });
    this.bandWidth = options.bandWidth ?? (this.shank === "diamond" ? 0.107 : 0.1);
    this.samples = options.samples ?? 1;
    this.gem = new THREE.Mesh(new THREE.BufferGeometry(), createGemMaterial("round"));
    this.gem.material.dispose();
    const band = new THREE.Mesh(this.band.geometry, this.metal);
    band.visible = this.shank !== "none";
    this.group.add(band, this.head, this.gem);
    this.setCut(options.cut ?? "round");
    this.gem.material.uniforms.uSetting.value.copy(metalColor(metal));
    this.update(FINISHED);
  }

  /** Everything it is made of, for taking it apart. Another cut has other parts. */
  get parts() {
    const [band] = this.group.children;
    const meshes = this.head.children as THREE.Mesh[];
    const of = (geometry?: THREE.BufferGeometry) => meshes.find((mesh) => mesh.geometry === geometry);
    return {
      band: band as THREE.Mesh,
      arches: this.arches.map((grid) => of(grid.geometry)!),
      prongs: this.prongs.map(({ grid, out }) => ({ mesh: of(grid.geometry)!, out })),
      rail: of(this.rail?.geometry)!,
      collar: this.collar!,
      gallery: of(this.gallery?.grid.geometry),
      /** The tiny gold beads: the ones that hold the stones, and the ones along the edge. */
      beads: [this.grips, this.edge].flatMap((set) => (set ? [set] : [])),
    };
  }

  /** Puts the beads back where they belong after something else has moved them. */
  settleBeads() {
    this.smallLast = "";
  }

  /** The metals to recolour together when the alloy changes. */
  get metals() {
    return [this.metal, this.settingMetal, this.drilled];
  }

  setCut(cut: Cut) {
    this.cut = cut;
    const s = stone(cut);
    const size = STONE_SIZE[cut] * this.scale;
    this.stoneSize = size;
    this.seat = 1.1 + size * s.pavilion;

    const setting = this.gem.material.uniforms.uSetting.value.clone();
    this.gem.geometry.dispose();
    this.gem.geometry = createGemGeometry(cut);
    this.gem.material.dispose();
    this.gem.material = createGemMaterial(cut, { samples: this.samples, setting, kind: this.kind });
    this.gem.scale.setScalar(size);
    this.gem.position.set(0, this.seat, 0);

    this.clearHead();
    for (const angle of this.prongAngles ?? PRONGS[cut]) {
      const [x, z] = outlinePoint(s.outline, angle);
      const grid = new Grid(PRONG_RINGS, PRONG_SIDES);
      this.prongs.push({
        grid,
        contact: new THREE.Vector2(x * size, z * size),
        out: new THREE.Vector2(Math.cos(angle), Math.sin(angle)),
      });
      this.head.add(new THREE.Mesh(grid.geometry, this.settingMetal));
    }

    // The rail follows the stone's outline, smaller and lower, tying the prongs together.
    this.railPath = this.around(RAIL, 120);
    this.rail = new Grid(121, 10);
    this.head.add(new THREE.Mesh(this.rail.geometry, this.settingMetal));

    // A small foot where the prongs come together and meet the band.
    const profile = Array.from({ length: 15 }, (_, i) => {
      const a = (i / 14) * (Math.PI / 2);
      return new THREE.Vector2(0.022 + 0.05 * Math.cos(a), SETTING_BASE - 0.01 + 0.05 * Math.sin(a));
    });
    profile.unshift(new THREE.Vector2(0.072, SETTING_BASE - 0.06));
    profile.push(new THREE.Vector2(0.0001, SETTING_BASE + 0.042));
    this.collar = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), this.settingMetal);
    this.head.add(this.collar);
    const small = { grips: [] as Bead[], edge: [] as Bead[] };
    if (this.shank === "diamond") this.buildShoulders(small);
    if (this.halo) this.buildHalo(small);
    if (small.grips.length) {
      const bead = new THREE.IcosahedronGeometry(1, 2);
      const scatter = (beads: Bead[]) => {
        const mesh = new THREE.InstancedMesh(bead, this.settingMetal, beads.length);
        mesh.frustumCulled = false;
        this.head.add(mesh);
        return { mesh, beads };
      };
      this.grips = scatter(small.grips);
      this.edge = scatter(small.edge);
    }
    this.last = this.smallLast = "";
  }

  /** The stone's outline scaled down, as an evenly spaced loop. The last point repeats the first. */
  private around(scale: number, steps: number) {
    const { outline } = stone(this.cut);
    const loop = new THREE.CatmullRomCurve3(
      Array.from({ length: 64 }, (_, i) => {
        const [x, z] = outlinePoint(outline, (i / 64) * TAU);
        return new THREE.Vector3(x, 0, z).multiplyScalar(this.stoneSize * scale);
      }).filter((p, i, all) => i === 0 || p.distanceTo(all[i - 1]) > 0.004),
      true,
      "centripetal",
    );
    return loop.getSpacedPoints(steps);
  }

  private get railY() {
    return lerp(SETTING_BASE + 0.08, this.seat, 0.5);
  }

  /** The band's own cross-section, `s` of the way from the bottom of the ring (0) to the top (1). */
  private section(s: number) {
    const taper = 1 - 0.2 * smoother(clamp(s));
    return {
      half: this.bandWidth * taper,
      outer: 0.062 * lerp(1, 0.94, 1 - taper),
      // Flattened on top where stones will sit, so the edges are crisp.
      square: this.shank === "diamond" ? lerp(0.78, 0.5, smooth(span((1 - s) * HALF, LOW + 0.42, LOW + 0.14))) : 0.78,
    };
  }

  /**
   * Everything a diamond band has that a plain one does not: two arches that lift off
   * the band and carry the row up to the head, a bead-set line of stones along them,
   * and a second row hidden under the big stone, seen only from the side.
   */
  private buildShoulders({ grips, edge }: { grips: Bead[]; edge: Bead[] }) {
    const { half, outer } = this.section(1 - LEAVE / HALF);
    const surface = 1 + outer;
    const [reach] = outlinePoint(stone(this.cut).outline, 0);
    const end = new THREE.Vector2(reach * this.stoneSize * RAIL + 0.016, this.railY + 0.012);
    const start = new THREE.Vector2(Math.sin(LEAVE) * surface, Math.cos(LEAVE) * surface);
    const pull = start.distanceTo(end) * 0.4;
    const curve = new THREE.CubicBezierCurve(
      start,
      new THREE.Vector2(start.x - Math.cos(LEAVE) * pull, start.y + Math.sin(LEAVE) * pull),
      new THREE.Vector2(end.x + pull * 0.5, end.y - pull * 0.86),
      end,
    );
    this.stations = [];
    const add = (x: number, y: number, nx: number, ny: number, width: number) => {
      const before = this.stations.at(-1);
      const along = before ? before.along + Math.hypot(x - before.x, y - before.y) : 0;
      this.stations.push({ x, y, nx, ny, half: width, along });
    };
    for (let i = 0; i < 80; i++) {
      const angle = lerp(LOW + 0.1, LEAVE, i / 80);
      const here = this.section(1 - angle / HALF);
      add(Math.sin(angle) * (1 + here.outer), Math.cos(angle) * (1 + here.outer), Math.sin(angle), Math.cos(angle), here.half);
    }
    for (let i = 0; i <= 80; i++) {
      const p = curve.getPointAt(i / 80);
      const t = curve.getTangentAt(i / 80);
      add(p.x, p.y, t.y, -t.x, lerp(half, half * 0.8, smooth(i / 80)));
    }

    for (let side = 0; side < 2; side++) {
      const grid = new Grid(ARCH_RINGS, ARCH_SIDES);
      this.arches.push(grid);
      this.head.add(new THREE.Mesh(grid.geometry, this.settingMetal));
    }

    // Stones up each shoulder, largest at the bottom, with beads between them.
    const total = this.stations.at(-1)!.along;
    const row: { at: number; r: number }[] = [];
    let at = 0.1;
    while (true) {
      const r = lerp(0.055, 0.044, at / total);
      if (at + r > total - 0.012) break;
      row.push({ at, r });
      at += r * 2.13;
    }
    const count = row.length * 2;
    const shoulder: Seat[] = [];
    row.forEach(({ at: here, r }, i) => {
      for (const side of [1, -1]) {
        const s = this.station(here);
        const facing = new THREE.Vector3(s.nx * side, s.ny, 0);
        shoulder.push({ position: new THREE.Vector3(s.x * side, s.y, 0).addScaledVector(facing, -r * 0.06), facing, size: r });
      }
      for (const [gap, last] of [[here - r * 1.065, i], [here + r * 1.065, i + 1]] as const) {
        if (last === i && i > 0) continue;
        const s = this.station(gap);
        for (const side of [1, -1]) {
          for (const across of [-1, 1]) {
            grips.push({
              position: new THREE.Vector3((s.x + s.nx * 0.003) * side, s.y + s.ny * 0.003, across * r * 0.74),
              size: 0.0152,
              at: Math.min(i * 2 + (side < 0 ? 1 : 0), count - 1),
            });
          }
        }
      }
    });
    const pitch = 0.0205;
    const beads = Math.floor((total - 0.03) / pitch);
    for (let i = 0; i < beads; i++) {
      const s = this.station(0.03 + i * pitch);
      for (const side of [1, -1]) {
        for (const across of [-1, 1]) {
          edge.push({
            position: new THREE.Vector3((s.x - s.nx * 0.0125) * side, s.y - s.ny * 0.0125, across * s.half * 0.915),
            size: 0.0105,
            at: i / beads,
          });
        }
      }
    }

    // The hidden row: a narrow wall just under the stone, inside the prongs.
    const depth = this.stoneSize * stone(this.cut).pavilion;
    const y = lerp(this.railY, this.seat, 0.44);
    const scale = (y - (this.seat - depth)) / depth + 0.042 / this.stoneSize;
    const loop = this.around(scale, 160);
    const path = loop.slice(0, 160).map((p, i) => {
      const a = loop[(i + 159) % 160];
      const b = loop[(i + 1) % 160];
      return { p, out: new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize() };
    });
    if (path[0].out.dot(path[0].p) < 0) path.forEach(({ out }) => out.negate());
    this.gallery = { grid: new Grid(160, 14, true), path, y };
    this.head.add(new THREE.Mesh(this.gallery.grid.geometry, this.settingMetal));

    const r = 0.0315;
    const girth = loop[0].distanceTo(loop[1]) * 160;
    const stops = this.prongs
      .map(({ contact }) => {
        let best = 0;
        path.forEach(({ p }, i) => {
          const d = Math.hypot(p.x - contact.x, p.z - contact.y);
          if (d < Math.hypot(path[best].p.x - contact.x, path[best].p.z - contact.y)) best = i;
        });
        return best / 160;
      })
      .sort((a, b) => a - b);
    const hidden: (Seat & { turn: number })[] = [];
    stops.forEach((from, i) => {
      const gap = ((stops[(i + 1) % stops.length] - from + 1) % 1 || 1) * girth;
      const room = gap - 2 * (PRONG_RADIUS + r * 0.86);
      const n = Math.max(0, Math.floor(room / (r * 2.16)) + 1);
      for (let k = 0; k < n; k++) {
        const along = from + (gap / 2 + (k - (n - 1) / 2) * r * 2.16) / girth;
        const { p, out } = path[Math.round(((along + 1) % 1) * 160) % 160];
        const facing = out.clone().multiplyScalar(0.95).addScaledVector(Y, 0.31).normalize();
        hidden.push({
          position: new THREE.Vector3(p.x, y, p.z).addScaledVector(out, 0.0155),
          facing,
          size: r,
          turn: Math.abs(Math.atan2(p.x, p.z)),
        });
      }
    });
    hidden.sort((a, b) => a.turn - b.turn);
    this.seats = [...shoulder, ...hidden.map(({ position, facing, size }) => ({ position, facing, size }))].slice(0, MOST_SEATS);

    this.holes = new THREE.InstancedMesh(bowl(), this.drilled, count);
    this.holes.frustumCulled = false;
    this.head.add(this.holes);
  }

  /** Small stones circling the big one, on a narrow shelf just below its edge. */
  private buildHalo({ grips, edge }: { grips: Bead[]; edge: Bead[] }) {
    const r = 0.05;
    const wide = r * 1.16;
    // Close enough to frame the stone. The prongs come up through its inner edge.
    const outline = this.around(1, 240).slice(0, 240);
    const outward = outline.map((_, i) => {
      const a = outline[(i + 239) % 240];
      const b = outline[(i + 1) % 240];
      return new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize();
    });
    if (outward[0].dot(outline[0]) < 0) outward.forEach((n) => n.negate());
    const loop = new THREE.CatmullRomCurve3(
      outline.map((p, i) => p.clone().addScaledVector(outward[i], PRONG_RADIUS * 1.2 + r)),
      true,
      "centripetal",
    );
    const steps = 200;
    const points = loop.getSpacedPoints(steps).slice(0, steps);
    const outs = points.map((_, i) => {
      const a = points[(i + steps - 1) % steps];
      const b = points[(i + 1) % steps];
      return new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize();
    });
    if (outs[0].dot(points[0]) < 0) outs.forEach((n) => n.negate());

    const y = this.seat - 0.05;
    const grid = new Grid(steps, 16, true);
    points.forEach((p, i) => {
      for (let j = 0; j < 16; j++) {
        const a = (j / 16) * TAU;
        const across = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.55) * wide;
        const tall = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.55) * 0.03;
        // Undercut, so light can reach the big stone from the side.
        const off = across * (tall < 0 ? 0.8 : 1);
        grid.set(i, j, p.x + outs[i].x * off, tall, p.z + outs[i].z * off);
      }
    });
    grid.commit();
    const mesh = new THREE.Mesh(grid.geometry, this.settingMetal);
    this.head.add(mesh);
    this.shelf = { mesh, y };

    const length = loop.getLength();
    const n = Math.round(length / (r * 2.1));
    const on = (t: number) => {
      const at = Math.round((((t % 1) + 1) % 1) * steps) % steps;
      return { p: points[at], out: outs[at] };
    };
    const before = this.seats.length;
    const top = y + 0.03;
    for (let i = 0; i < n; i++) {
      const { p } = on(i / n);
      this.seats.push({ position: new THREE.Vector3(p.x, top - r * 0.02, p.z), facing: Y.clone(), size: r });
      const gap = on((i + 0.5) / n);
      for (const side of [-1, 1]) {
        grips.push({
          position: new THREE.Vector3(gap.p.x, top + 0.004, gap.p.z).addScaledVector(gap.out, side * r * 0.72),
          size: 0.0145,
          at: before + i,
        });
      }
    }
    const beads = Math.floor(length / 0.0215);
    for (let i = 0; i < beads; i++) {
      const { p, out } = on(i / beads);
      edge.push({ position: new THREE.Vector3(p.x, top - 0.01, p.z).addScaledVector(out, wide * 0.98), size: 0.0105, at: i / beads });
    }
  }

  /** The shoulder's top surface, a given distance up from where the stones begin. */
  private station(along: number): Station {
    const all = this.stations;
    let i = 1;
    while (i < all.length - 1 && all[i].along < along) i++;
    const a = all[i - 1];
    const b = all[i];
    const t = clamp((along - a.along) / (b.along - a.along));
    const nx = lerp(a.nx, b.nx, t);
    const ny = lerp(a.ny, b.ny, t);
    const l = Math.hypot(nx, ny);
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), nx: nx / l, ny: ny / l, half: lerp(a.half, b.half, t), along };
  }

  update(state: RingState) {
    this.work.heat.value = state.heat;
    this.work.polish.value = state.polish;

    const bandKey = [state.bend, state.seam, state.shape].map((v) => v.toFixed(5)).join();
    if (bandKey !== this.bandLast) {
      this.bandLast = bandKey;
      this.writeBand(state);
    }
    const key = [state.setting, state.close].map((v) => v.toFixed(5)).join();
    if (key !== this.last) {
      this.last = key;
      this.writeHead(state);
    }
    if (this.grips) {
      const small = [state.seats, state.pave, state.setting].map((v) => v.toFixed(5)).join();
      if (small !== this.smallLast) {
        this.smallLast = small;
        this.writeSmall(state);
      }
    }
  }

  /**
   * The bar wraps from its middle outward, as it would around a mandrel: the part
   * already in contact is curved, and the ends stay straight until they are reached.
   */
  private writeBand({ bend, seam, shape }: RingState) {
    const mid = (RINGS - 1) / 2;
    const steps = 6;
    const soft = 1.5;
    const reached = bend * (HALF + soft);
    let x = 0, y = -1, a = 0;
    this.halfX[0] = 0;
    this.halfY[0] = -1;
    this.halfA[0] = 0;
    // The last few rings are the end cap, so the curve itself spans mid - 3 rings.
    const curveRings = mid - 3;
    const ds = HALF / curveRings / steps;
    for (let i = 1; i <= curveRings; i++) {
      for (let k = 0; k < steps; k++) {
        const s = ((i - 1) * steps + k + 0.5) * ds;
        const curvature = smooth(clamp((reached - s) / soft));
        a += curvature * ds * 0.5;
        x += Math.cos(a) * ds;
        y += Math.sin(a) * ds;
        a += curvature * ds * 0.5;
      }
      this.halfX[i] = x;
      this.halfY[i] = y;
      this.halfA[i] = a;
    }
    for (let i = curveRings + 1; i <= mid; i++) {
      this.halfX[i] = x;
      this.halfY[i] = y;
      this.halfA[i] = a;
    }

    const chamfer = 1 - seam;
    for (let r = 0; r < RINGS; r++) {
      const i = Math.abs(r - mid);
      const dir = r < mid ? -1 : 1;
      const angle = this.halfA[i];
      const cx = this.halfX[i] * dir;
      const cy = this.halfY[i];
      // Outward from the centre of the circle, in the plane of the ring.
      const ox = Math.sin(angle) * dir;
      const oy = -Math.cos(angle);

      let scale = 1;
      if (i === mid) scale = 0;
      else if (i === mid - 1) scale = lerp(1, 0.72, chamfer);
      else if (i === mid - 2) scale = lerp(1, 0.9, chamfer);
      else if (i === mid - 3) scale = lerp(1, 0.985, chamfer);

      // The finished band narrows slightly toward the stone.
      const finished = this.section(i / curveRings);
      const halfWidth = lerp(0.082, finished.half, shape) * scale;
      const outer = lerp(0.082, finished.outer, shape) * scale;
      const inner = lerp(0.082, 0.042, shape) * scale;
      const square = lerp(1, finished.square, shape);
      const squareIn = lerp(1, 0.78, shape);

      for (let j = 0; j < SIDES; j++) {
        const t = -(j / SIDES) * TAU;
        const c = Math.cos(t);
        const w = Math.sin(t);
        const power = c > 0 ? square : squareIn;
        const across = Math.sign(w) * Math.pow(Math.abs(w), power) * halfWidth;
        const depth = Math.sign(c) * Math.pow(Math.abs(c), power) * (c > 0 ? outer : inner);
        this.band.set(r, j, cx + ox * depth, cy + oy * depth, across);
      }
    }
    this.band.commit();
  }

  private readonly curvePoints = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
  private readonly prongCurve = new THREE.CatmullRomCurve3(this.curvePoints, false, "centripetal");
  private readonly samplePoints = Array.from({ length: PRONG_RINGS }, () => new THREE.Vector3());

  private writeHead({ setting, close }: RingState) {
    const s = stone(this.cut);
    const size = this.stoneSize;
    this.head.visible = setting > 0.001;
    if (!this.head.visible) return;

    const rise = easeOut(span(setting, 0, 0.25));
    this.collar!.scale.set(lerp(0.3, 1, rise), 1, lerp(0.3, 1, rise));
    this.collar!.position.y = lerp(-0.14, 0, rise);

    this.writeArches(smooth(span(setting, 0, 0.5)));

    const railY = this.railY;
    const count = this.prongs.length;
    this.prongs.forEach((prong, i) => {
      const stagger = (i / count) * 0.2;
      const length = smooth(span(setting, 0.24 + stagger, 0.76 + stagger));
      const fold = smoother(span(close, (i / count) * 0.25, 0.75 + (i / count) * 0.25));
      const { contact: c, out: o } = prong;
      const [p0, p1, p2, p3, p4] = this.curvePoints;
      const splay = 1 - fold;
      const lean = PRONG_RADIUS * 0.72;
      p0.set(c.x * 0.1, SETTING_BASE + 0.02, c.y * 0.1);
      p1.set(c.x * RAIL, railY, c.y * RAIL);
      p2.set(
        c.x + o.x * (lean + 0.022 * splay),
        this.seat - 0.02,
        c.y + o.y * (lean + 0.022 * splay),
      );
      // Folded, the tip rests on the crown; open, it stands clear so the stone can pass.
      const over = size * 0.15;
      const crownRise = size * s.crown * 0.46;
      p3.set(
        c.x + o.x * lerp(lean * 0.35, 0.09, splay),
        this.seat + lerp(crownRise * 0.72 + PRONG_RADIUS * 0.4, 0.09, splay),
        c.y + o.y * lerp(lean * 0.35, 0.09, splay),
      );
      p4.set(
        c.x + o.x * lerp(-over, 0.124, splay),
        this.seat + lerp(crownRise + PRONG_RADIUS * 0.62, 0.2, splay),
        c.y + o.y * lerp(-over, 0.124, splay),
      );
      this.prongCurve.updateArcLengths();
      const visible = Math.max(length, 0.02);
      for (let k = 0; k < PRONG_RINGS; k++) {
        // Bunch samples toward the tip so its rounding stays smooth.
        const t = 1 - Math.pow(1 - k / (PRONG_RINGS - 1), 1.6);
        this.prongCurve.getPoint(this.prongCurve.getUtoTmapping(t * visible), this.samplePoints[k]);
      }
      writeWire(prong.grid, this.samplePoints, (k) => {
        const t = 1 - Math.pow(1 - k, 1.6);
        // Filed to a claw: full where it carries the stone, then drawn in to a point.
        const waist = lerp(0.9, 1.1, smooth(clamp((t - 0.5) / 0.28))) * lerp(1, 0.72, smooth(clamp((t - 0.8) / 0.2)));
        return PRONG_RADIUS * waist * roundedTip(t, 0.085 / visible) * Math.min(1, length * 12);
      });
    });

    // The rail is drawn round like a pen stroke once the prongs are up.
    const drawn = smooth(span(setting, 0.58, 0.9));
    const rail = this.rail!;
    const path = this.railPath;
    const points = path.map((_, i) => {
      const at = (i / (path.length - 1)) * drawn * (path.length - 1);
      const low = Math.floor(at);
      const high = Math.min(low + 1, path.length - 1);
      const p = new THREE.Vector3().lerpVectors(path[low], path[high], at - low);
      p.y = railY;
      return p;
    });
    writeWire(rail, points, drawn > 0.002 ? 0.019 : 0);

    const last = smooth(span(setting, 0.74, 1));
    this.writeGallery(last);
    if (this.shelf) {
      this.shelf.mesh.position.y = this.shelf.y - 0.1 * (1 - last);
      this.shelf.mesh.scale.setScalar(Math.max(1e-4, last));
    }
  }

  /** The arches climb out of the band and reach for the head. */
  private writeArches(grown: number) {
    if (!this.arches.length) return;
    const leaves = this.stations[80].along;
    const from = leaves - 0.05;
    const length = (this.stations.at(-1)!.along + 0.004 - from) * grown;
    this.arches.forEach((grid, side) => {
      const dir = side ? -1 : 1;
      for (let i = 0; i < ARCH_RINGS; i++) {
        // The last few rings close the end off.
        const u = Math.min(1, i / (ARCH_RINGS - 5));
        const tip = i < ARCH_RINGS - 5 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((i - ARCH_RINGS + 5) / 4, 2)));
        const at = from + length * u;
        const s = this.station(at);
        const lifted = smooth(span(at, leaves - 0.03, leaves + 0.2));
        const thick = lerp(0.02, 0.066, lifted) * lerp(0.7, 1, tip) * (grown > 0.001 ? 1 : 0);
        const half = s.half * lerp(0.82, 1, tip) * (i === ARCH_RINGS - 1 ? 0 : 1);
        const depth = i === ARCH_RINGS - 1 ? 0 : thick / 2;
        const cx = s.x - (s.nx * thick) / 2;
        const cy = s.y - (s.ny * thick) / 2;
        const lift = 0.0012;
        for (let j = 0; j < ARCH_SIDES; j++) {
          const t = -(j / ARCH_SIDES) * TAU * dir;
          const c = Math.cos(t);
          const w = Math.sin(t);
          const power = c > 0 ? 0.5 : 0.8;
          const across = Math.sign(w) * Math.pow(Math.abs(w), power) * half;
          const out = Math.sign(c) * Math.pow(Math.abs(c), power) * depth + lift;
          grid.set(i, j, (cx + s.nx * out) * dir, cy + s.ny * out, across);
        }
      }
      grid.commit();
    });
  }

  private writeGallery(grown: number) {
    if (!this.gallery) return;
    const { grid, path, y } = this.gallery;
    path.forEach(({ p, out }, i) => {
      for (let j = 0; j < 14; j++) {
        const a = (j / 14) * TAU;
        const wide = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.7) * 0.014 * grown;
        const tall = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.6) * 0.036 * grown;
        // Leaning out at the top, so the stones face slightly up.
        const off = wide - tall * 0.3;
        grid.set(i, j, p.x + out.x * off, y + tall - 0.05 * (1 - grown), p.z + out.z * off);
      }
    });
    grid.commit();
  }

  /** Seats, beads and edges: the parts too small to be worth rebuilding as geometry. */
  private writeSmall({ seats, pave, setting }: RingState) {
    const n = this.seats.length;
    const count = this.holes?.count ?? 0;
    const built = smooth(span(setting, 0.35, 0.5));
    for (let i = 0; i < count; i++) {
      const { position, facing, size } = this.seats[i];
      const cut = smooth(span(seats, (i / count) * 0.7, (i / count) * 0.7 + 0.12));
      const covered = smooth(span(settling(i, n, pave), 0.82, 0.96));
      scratch.position.copy(position).addScaledVector(facing, size * 0.06 + 0.0022);
      scratch.quaternion.setFromUnitVectors(Y, facing);
      scratch.scale.setScalar(Math.max(1e-6, size * 0.94 * cut * (1 - covered) * built));
      scratch.updateMatrix();
      this.holes!.setMatrixAt(i, scratch.matrix);
    }
    if (this.holes) {
      this.holes.instanceMatrix.needsUpdate = true;
      this.holes.visible = seats > 0 && pave < 1;
    }

    scratch.quaternion.identity();
    const place = ({ mesh, beads }: { mesh: THREE.InstancedMesh; beads: Bead[] }, size: (b: Bead) => number) => {
      beads.forEach((b, i) => {
        scratch.position.copy(b.position);
        scratch.scale.setScalar(Math.max(1e-6, b.size * size(b)));
        scratch.updateMatrix();
        mesh.setMatrixAt(i, scratch.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    // The beaded edge is rolled along from the bottom; grips close over each stone as it lands.
    place(this.edge!, (b) => built * smooth(span(seats, 0.1 + b.at * 0.7, 0.22 + b.at * 0.7)));
    place(this.grips!, (b) => smooth(span(settling(b.at, n, pave), 0.88, 1)));
  }

  /**
   * The last of the work, played on its own when a finished ring comes into view:
   * small stones go in, the big one drops, and the prongs fold over it.
   */
  arrive(t: number) {
    const drop = smoother(span(t, 0.12, 0.62));
    this.update({ ...FINISHED, pave: span(t, 0.1, 0.92), close: span(t, 0.56, 0.96) });
    this.gem.position.y = this.seat + (1 - drop) * this.stoneSize * 2.5;
    this.gem.scale.setScalar(Math.max(1e-4, this.stoneSize * easeOut(span(t, 0.02, 0.24))));
  }

  private clearHead() {
    for (const child of [...this.head.children]) {
      (child as THREE.Mesh).geometry.dispose();
      if (child instanceof THREE.InstancedMesh) child.dispose();
      this.head.remove(child);
    }
    this.prongs = [];
    this.arches = [];
    this.seats = [];
    this.rail = null;
    this.collar = null;
    this.gallery = null;
    this.shelf = null;
    this.grips = this.edge = this.holes = null;
  }

  dispose() {
    this.clearHead();
    this.band.dispose();
    this.metal.dispose();
    this.settingMetal.dispose();
    this.drilled.dispose();
    this.gem.geometry.dispose();
    this.gem.material.dispose();
  }
}

/** A flat disc shaded as though it were hollow: a seat, drilled and waiting. */
function bowl() {
  const geometry = new THREE.RingGeometry(0.0001, 1, 22, 3);
  const { position, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = -position.getY(i);
    position.setXYZ(i, x, 0, z);
    const l = Math.hypot(x * 1.3, 1, z * 1.3);
    normal.setXYZ(i, (-x * 1.3) / l, 1 / l, (-z * 1.3) / l);
  }
  return geometry;
}
