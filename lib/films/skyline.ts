import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createGemGeometry, createGemMaterial } from "@/lib/jewel/gem";
import { Grid } from "@/lib/jewel/grid";
import { clamp, easeOut, lerp, pulse, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { Palette, stones, type Placement } from "@/lib/jewel/parts";
import { FINISHED, RingModel } from "@/lib/jewel/ring";
import { SoftShadow } from "@/lib/jewel/shadow";
import { createMetal, studioTilt, type Setup } from "@/lib/jewel/studio";
import { films, type Step } from ".";
import { glowing, patch } from "./reveal";
import { BaseScene, chance, samplesHere } from "./scene";

/**
 * Everything stands on one long bar of gold, the riverfront. A place on it is given by how far along it
 * is (`s`, 0 in the middle), how high above it, and how far toward us. As the bar bends round into a
 * ring of radius 1, every building is carried along with it.
 */
const GROUND = 0.052;

type Spot = { at: THREE.Vector3; facing: THREE.Vector3; size: number };
type Made = { parts: THREE.BufferGeometry[]; stones: Spot[] };
type Outline = [number, number][];

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Flat triangles with crisp edges, but smooth round the ribs and the towers. */
function solid(points: number[]) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  const creased = toCreasedNormals(geometry, 0.95);
  geometry.dispose();
  return creased;
}

const quad = (to: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) =>
  to.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);

/** Carries an outline up through a list of heights and sizes, and closes it on top. */
function raise(outline: Outline, levels: [height: number, size: number][]) {
  const to: number[] = [];
  const at = ([x, z]: [number, number], [y, k]: [number, number]) => v3(x * k, y, z * k);
  for (let l = 1; l < levels.length; l++) {
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length];
      quad(to, at(p, levels[l - 1]), at(q, levels[l - 1]), at(q, levels[l]), at(p, levels[l]));
    });
  }
  const [y, k] = levels[levels.length - 1];
  outline.forEach(([x, z], i) => {
    const [a, b] = outline[(i + 1) % outline.length];
    to.push(0, y, 0, x * k, y, z * k, a * k, y, b * k);
  });
  return solid(to);
}

/** How wide a rib and a channel are against each other. */
const RIB = 1;
const CHANNEL = 1.5;

/**
 * The walls of a tower, `w` across and `d` deep. Going along a wall, r is a rounded rib and c is a
 * channel for a row of stones. Also says where the channels are.
 */
function walls(w: number, d: number, front: string, side: string) {
  const outline: Outline = [];
  const channels: { at: THREE.Vector3; facing: THREE.Vector3; wide: number }[] = [];
  const sides = [
    { from: v3(-w / 2, 0, d / 2), way: v3(1, 0, 0), long: w, plan: front },
    { from: v3(w / 2, 0, d / 2), way: v3(0, 0, -1), long: d, plan: side },
    { from: v3(w / 2, 0, -d / 2), way: v3(-1, 0, 0), long: w, plan: front },
    { from: v3(-w / 2, 0, -d / 2), way: v3(0, 0, 1), long: d, plan: side },
  ];
  for (const { from, way, long, plan } of sides) {
    const out = v3(-way.z, 0, way.x).negate();
    const unit = long / Array.from(plan).reduce((sum, kind) => sum + (kind === "c" ? CHANNEL : RIB), 0);
    let along = 0;
    const add = (t: number, off: number) => {
      const p = from.clone().addScaledVector(way, t).addScaledVector(out, off);
      outline.push([p.x, p.z]);
    };
    for (const kind of plan) {
      const wide = unit * (kind === "c" ? CHANNEL : RIB);
      if (kind === "c") {
        add(along, -0.002);
        add(along + wide, -0.002);
        channels.push({ at: from.clone().addScaledVector(way, along + wide / 2), facing: out.clone(), wide });
      } else {
        for (let i = 0; i < 5; i++) add(along + (wide * i) / 5, wide * 0.34 * Math.sin((Math.PI * i) / 5));
      }
      along += wide;
    }
  }
  return { outline, channels };
}

/** A tower that steps in as it goes up, with a small ledge at every step, and stones up its channels. */
function tower(w: number, d: number, front: string, side: string, tiers: [top: number, size: number][], every = 1): Made {
  const { outline, channels } = walls(w, d, front, side);
  const levels: [number, number][] = [[-0.03, tiers[0][1]]];
  const set: Spot[] = [];
  let floor = 0;
  for (const [top, size] of tiers) {
    levels.push([floor, size], [top - 0.012, size], [top - 0.009, size * 1.045], [top, size * 1.045]);
    for (const { at, facing, wide } of channels) {
      const r = wide * size * 0.47;
      const n = Math.floor((top - 0.014 - floor - r * 0.7) / (r * 2.12 * every));
      for (let i = 0; i < n; i++) {
        set.push({ at: v3(at.x * size, floor + r * 1.35 + i * r * 2.12 * every, at.z * size).addScaledVector(facing, r * 0.05), facing, size: r });
      }
    }
    floor = top;
  }
  return { parts: [raise(outline, levels)], stones: set };
}

/** Moves a part of a building to where it belongs on it. */
const place = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => geometry.translate(x, y, z);
const plain = (geometry: THREE.BufferGeometry) => {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute("uv");
  return flat;
};

/** A round tower with a ridge at every floor, and rows of stones round it. */
function drum(r: number, h: number, floors: number, rows: number[], x = 0, z = 0): Made {
  const outline: Outline = Array.from({ length: 48 }, (_, i) => [Math.sin((i / 48) * TAU) * r, Math.cos((i / 48) * TAU) * r]);
  const levels: [number, number][] = [[-0.03, 1]];
  const each = h / floors;
  for (let f = 0; f < floors; f++) {
    const inset = rows.includes(f);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) levels.push([(f + t) * each, inset ? 0.965 : 0.96 + 0.075 * Math.sin(Math.PI * t)]);
  }
  levels.push([h + 0.006, 1.03], [h + 0.02, 1.03], [h + 0.02, 0.72], [h + 0.036, 0.72]);
  const set: Spot[] = [];
  const size = each * 0.46;
  const n = Math.floor((TAU * r * 0.965) / (size * 2.12));
  for (const f of rows) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const facing = v3(Math.sin(a), 0, Math.cos(a));
      set.push({ at: v3(x, (f + 0.5) * each, z).addScaledVector(facing, r * 0.972), facing, size });
    }
  }
  return { parts: [place(raise(outline, levels), x, 0, z)], stones: set };
}

const join = (...made: Made[]): Made => ({ parts: made.flatMap((m) => m.parts), stones: made.flatMap((m) => m.stones) });
const extra = (...parts: THREE.BufferGeometry[]): Made => ({ parts: parts.map(plain), stones: [] });

const spire = (x: number, y: number, z: number, h: number, r: number) =>
  place(new THREE.CylinderGeometry(r * 0.12, r, h, 12, 1), x, y + h / 2, z);

/** A pointed roof with a gable on all four sides. */
function gables(w: number, d: number, y: number, h: number) {
  const to: number[] = [];
  for (const [a, b, turn] of [[w / 2, d / 2, false], [d / 2, w / 2, true]] as const) {
    const p = (u: number, up: number, t: number) => (turn ? v3(t, y + up, -u) : v3(u, y + up, t));
    quad(to, p(a, 0, b), p(a, 0, -b), p(0, h, -b), p(0, h, b));
    quad(to, p(-a, 0, -b), p(-a, 0, b), p(0, h, b), p(0, h, -b));
    for (const t of [b, -b]) {
      const tri = t > 0 ? [p(-a, 0, t), p(a, 0, t), p(0, h, t)] : [p(a, 0, t), p(-a, 0, t), p(0, h, t)];
      tri.forEach((q) => to.push(q.x, q.y, q.z));
    }
  }
  return solid(to);
}

/** How tall the building that holds the big stone is. */
const HOLDS = 0.25;
/** The mast on the Penobscot Building, and its red light. */
const LIGHT = { s: 0.45, z: -0.02, up: 0.548 };

/** The buildings, as they stand from the bridge on the left to the far end of downtown on the right. */
function city(): { s: number; z: number; made: Made }[] {
  const renaissance = join(
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => drum(0.058, 0.33, 15, [2, 5, 8, 11], x * 0.112, z * 0.088)),
    drum(0.078, 0.54, 22, [2, 5, 8, 11, 14, 17, 20]),
    extra(raise(walls(0.4, 0.33, "rrrrrrrrrrrr", "rrrrrrrrrr").outline, [[-0.03, 1], [0.036, 1], [0.04, 1.02], [0.048, 1.02]])),
  );
  const ally = join(
    tower(0.16, 0.14, "rcrrcr", "rcrrcr", [[0.06, 1.12], [0.34, 1]]),
    extra(
      gables(0.158, 0.138, 0.34, 0.1),
      ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => spire(x * 0.076, 0.32, z * 0.066, 0.115, 0.012)),
      spire(0, 0.425, 0, 0.085, 0.009),
    ),
  );
  const penobscot = join(
    tower(0.17, 0.13, "rcrrrcr", "rrcrr", [[0.3, 1], [0.36, 0.84], [0.405, 0.67], [0.44, 0.5]]),
    extra(spire(0, 0.43, 0, 0.09, 0.013)),
  );
  const book = join(
    tower(0.15, 0.13, "rcrrcr", "rrcrr", [[0.05, 1.1], [0.3, 1], [0.325, 1.06]]),
    extra(raise(walls(0.15, 0.13, "rrrrrrrr", "rrrrrrr").outline, [[0.32, 1], [0.385, 0.66], [0.39, 0.7], [0.4, 0.7], [0.4, 0.3], [0.43, 0.3]])),
  );
  const stott = tower(0.105, 0.105, "rcr", "rcr", [[0.29, 1], [0.345, 0.82], [0.385, 0.64], [0.415, 0.44]]);
  const guardian = tower(0.36, 0.27, "rcrrcrrcrrcr", "rcrrcrrcr", [[0.1, 1], [0.165, 0.8], [0.213, 0.62], [HOLDS, 0.46]]);
  const block = (w: number, d: number, h: number, top = 0) =>
    tower(w, d, w > 0.1 ? "rcrrcr" : "rcr", "rcr", top ? [[h - top, 1], [h, 0.74]] : [[h, 1]], 2);
  return [
    { s: -0.98, z: 0.05, made: block(0.09, 0.09, 0.11) },
    { s: -0.86, z: -0.06, made: block(0.12, 0.1, 0.2, 0.05) },
    { s: -0.76, z: 0.09, made: block(0.09, 0.08, 0.13) },
    { s: -0.65, z: -0.02, made: stott },
    { s: -0.54, z: 0.12, made: block(0.08, 0.08, 0.16, 0.04) },
    { s: -0.43, z: -0.03, made: book },
    { s: -0.27, z: 0.11, made: block(0.1, 0.08, 0.1) },
    { s: 0, z: 0, made: guardian },
    { s: 0.28, z: 0.1, made: block(0.1, 0.09, 0.13, 0.04) },
    { s: LIGHT.s, z: LIGHT.z, made: penobscot },
    { s: 0.58, z: 0.12, made: block(0.08, 0.08, 0.12) },
    { s: 0.69, z: -0.03, made: ally },
    { s: 1.02, z: 0, made: renaissance },
    { s: 1.3, z: 0.02, made: block(0.11, 0.1, 0.17, 0.05) },
    { s: 1.42, z: -0.03, made: block(0.09, 0.09, 0.09) },
  ];
}

/** The bridge: where its towers stand, where its cables come down, and how high everything is. */
const BRIDGE = { towers: [-2.04, -1.26], ends: [-2.5, -1.06], top: 0.33, low: 0.115, deck: 0.075, z: 0.105 };

/** How high the cable is at a place along the bridge. */
function cableAt(s: number) {
  const { towers: [a, b], ends: [from, to], top, low, deck } = BRIDGE;
  if (s < a) return lerp(deck, top, Math.pow(span(s, from, a), 1.35));
  if (s > b) return lerp(deck, top, Math.pow(span(s, to, b), 1.35));
  const t = ((s - a) / (b - a)) * 2 - 1;
  return lerp(low, top, t * t);
}

/** Half the width of the band: broad under the city, and narrow where it goes round the finger. */
const halfWidth = (s: number) => lerp(0.1, 0.245, smooth(span(Math.abs(s), 2.7, 1.1)));

const BAND_RINGS = 220;
const BAND_SIDES = 28;
const LINK = 0.0088;

const NIGHT = track([[0, 0], [0.045, 0], [0.15, 1], [0.64, 1], [0.735, 0], [1, 0]]);
const CURVE = track([[0, 0], [0.655, 0], [0.7, 0.12], [0.8, 0.9], [0.835, 1], [1, 1]]);
/** Where along the riverfront we are looking: on a computer, and on a phone. */
const ALONG = track([[0, -0.2], [0.05, -0.2], [0.13, -0.2], [0.2, -0.16], [0.28, 0.5], [0.34, 0.6], [0.415, -1.86], [0.49, -1.62], [0.57, -0.1], [0.65, 0], [1, 0]]);
const ALONG_TALL = track([[0, 0.72], [0.05, 0.72], [0.2, 0.68], [0.26, 0.5], [0.35, 0.9], [0.415, -1.5], [0.49, -1.86], [0.57, 0.42], [0.63, 0.4], [0.7, 0], [1, 0]]);
const HEIGHT = track([[0, 2.05], [0.05, 2.05], [0.13, 1.75], [0.2, 1.62], [0.28, 1.14], [0.34, 1.06], [0.415, 1.12], [0.49, 1.2], [0.57, 1.7], [0.65, 1.8], [0.72, 3.1], [0.83, 4.1], [1, 3.9]]);
const HEIGHT_TALL = track([[0, 2.1], [0.05, 2.1], [0.13, 1.85], [0.2, 1.72], [0.28, 1.6], [0.35, 1.6], [0.415, 1.7], [0.49, 1.6], [0.57, 2], [0.65, 2.1], [0.72, 4], [0.83, 6.6], [1, 6.5]]);
/** How far up the screen the riverfront is, from -1 to 1. */
const HORIZON = track([[0, 0.1], [0.05, 0.1], [0.14, -0.42], [0.2, -0.5], [0.34, -0.56], [0.49, -0.6], [0.57, -0.55], [0.655, -0.5]]);
const HORIZON_TALL = track([[0, 0.12], [0.05, 0.12], [0.14, 0.06], [0.34, 0], [0.655, 0.02]]);

/** Where the studio lights are, how far they are tipped toward us, and how much of them is held back. */
export type Swing = { setup: Setup; tilt: number; hush: number };

/**
 * By day the walls face us, so the lights stand in front of them. At night, and for the ring, they are overhead. They swing up there as
 * night falls, and at its darkest the gold gives back almost none of them, so nobody sees them change over.
 */
export const swing = (p: number, from: number, darkest: number, to: number): Swing => ({
  setup: p < darkest ? "wall" : "floor",
  tilt: studioTilt("wall") * (1 - smooth(span(p, from, darkest - 0.002))),
  hush: pulse(p, from, darkest - 0.002, darkest + 0.002, to),
});

/** Everything there is to say about one moment of it. */
export type Moment = {
  /** How dark it is, and how many of the lights in the city have come on. */
  dark: number;
  lit: number;
  studio: Swing;
  /** How far we have come round to look at a ring, not a city. */
  whole: number;
  /** Where along the riverfront we are looking, how much is in view from top to bottom, and how far up the screen the riverfront is, from -1 to 1. */
  along: number;
  height: number;
  horizon: number;
  /** How far the picture is moved over to make room for the words. */
  beside: number;
  /** 0 when the city turns a little with the pointer, 1 when we lean to the side instead. */
  lean: number;
  /** The setting for the big stone: how much of it is made, and how far its prongs have closed. */
  made: number;
  closed: number;
  /** How far the big stone has risen into the sky, how far it has come down again, and how much of its light is on the water. */
  rise: number;
  down: number;
  glade: number;
  /** How strong the shadow behind the city is by day. */
  shade: number;
};

/** How much of the city has been built. */
export type Growth = {
  /** Something that changes whenever any of the rest does. */
  at: number;
  /** How far up a building is, and the bridge at some place along it. */
  block(s: number, i: number): number;
  bridge(s: number): number;
  /** Where the bar starts and ends, and how broad it is at a place on it, from 0 for a thin wire to 1 for all of it. */
  from: number;
  to: number;
  broad(s: number): number;
};

/** How thick the bar is where it is still only a wire. */
export const THIN = 0.0138;
/** How far behind the city the moon is. */
export const SKY = -0.9;

/** Detroit in gold, by day and by night, and the ring it turns out to be standing on. */
export class Skyline extends BaseScene {
  night = 0;
  protected readonly steps: readonly Step[] = films.skyline.steps;
  protected readonly holder = new THREE.Group();
  private readonly gold = createMetal("yellow", { roughness: 0.13 });
  private readonly links = createMetal("yellow", { roughness: 0.16 });
  protected readonly palette: Palette;
  protected readonly heart: RingModel;
  private readonly band = new Grid(BAND_RINGS, BAND_SIDES);
  private readonly deck = new Grid(90, 8);
  private readonly blocks: { s: number; z: number; mesh: THREE.Mesh; first: number; stones: Spot[]; grown: number }[] = [];
  private readonly posts: { s: number; mesh: THREE.Mesh }[] = [];
  private readonly chain: { mesh: THREE.InstancedMesh; at: { s: number; z: number }[] };
  private readonly ropes: { mesh: THREE.InstancedMesh; at: { s: number; z: number }[] };
  private readonly lamps: { s: number; z: number; index: number }[] = [];
  private readonly spots: Placement[] = [];
  private readonly gems: THREE.InstancedMesh;
  private readonly ruby: THREE.Mesh<THREE.BufferGeometry, ReturnType<typeof createGemMaterial>>;
  protected readonly lights: { seat: THREE.InstancedBufferAttribute; glow: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; water: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> };
  /** How far up the canvas the riverfront is, in pixels. The moon isn't drawn below it, so it rises from behind the city. */
  private readonly horizon = { value: 0 };
  protected readonly halo: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly glade: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly shadow: SoftShadow;
  private curve = -1;
  private settled = "";
  protected readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(), one: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), t: new THREE.Quaternion(), m: new THREE.Matrix4(), e: new THREE.Euler(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, holder, spots } = this;
    stage.light("floor");
    const samples = samplesHere();
    this.palette = new Palette("yellow", samples);
    this.heart = new RingModel({ shank: "none", samples });
    this.heart.group.position.y = GROUND + HOLDS - 0.042;
    this.heart.group.remove(this.heart.gem);
    this.metals = [this.gold, this.links, this.palette.metal, ...this.heart.metals];
    this.settings = [this.palette.setting, this.heart.gem.material.uniforms.uSetting.value];

    for (const { s, z, made } of city()) {
      const geometry = mergeGeometries(made.parts);
      made.parts.forEach((part) => part.dispose());
      const mesh = new THREE.Mesh(geometry, this.gold);
      this.blocks.push({ s, z, mesh, first: spots.length, stones: made.stones, grown: 1 });
      for (const { size } of made.stones) spots.push({ position: new THREE.Vector3(), facing: new THREE.Vector3(0, 1, 0), size });
      holder.add(mesh);
    }

    // The bridge. Its cables are chain, hung with lights.
    const { towers, ends, top, z: apart } = BRIDGE;
    for (const s of towers) {
      const legs = [-1, 1].flatMap((side) => [
        place(new THREE.CylinderGeometry(0.0125, 0.0185, top + 0.05, 4, 1).rotateY(Math.PI / 4), 0, (top + 0.05) / 2 - 0.03, side * apart),
        place(new THREE.SphereGeometry(0.0145, 16, 12), 0, top + 0.026, side * apart),
        place(new THREE.CylinderGeometry(0.02, 0.026, 0.04, 4, 1).rotateY(Math.PI / 4), 0, 0, side * apart),
      ]);
      const beams = [0.075, 0.2, top - 0.01].map((y) => place(new THREE.BoxGeometry(0.016, 0.016, apart * 2), 0, y, 0));
      const braces = [0.137, 0.26].flatMap((y) =>
        [-1, 1].map((way) => place(new THREE.BoxGeometry(0.007, 0.007, 0.235).rotateX(way * 0.5), 0, y, 0)),
      );
      const parts = [...legs, ...beams, ...braces].map(plain);
      const mesh = new THREE.Mesh(toCreasedNormals(mergeGeometries(parts), 0.7), this.gold);
      parts.forEach((part) => part.dispose());
      this.posts.push({ s, mesh });
      holder.add(mesh);
    }
    const at: { s: number; z: number }[] = [];
    let lamp = 0;
    for (let s = ends[0], walked = 0; s < ends[1]; ) {
      const slope = Math.atan2(cableAt(s + 0.002) - cableAt(s - 0.002), 0.004);
      for (const side of [-1, 1]) at.push({ s, z: side * apart });
      if (walked >= lamp) {
        for (const side of [-1, 1]) {
          this.lamps.push({ s, z: side * apart, index: spots.length });
          spots.push({ position: new THREE.Vector3(), facing: new THREE.Vector3(0, 0, side), size: 0.0155 });
        }
        lamp += 0.052;
      }
      s += Math.cos(slope) * LINK * 1.95;
      walked += LINK * 1.95;
    }
    const link = new THREE.TorusGeometry(LINK, LINK * 0.25, 8, 18).scale(1.35, 0.92, 1);
    this.chain = { mesh: new THREE.InstancedMesh(link, this.links, at.length), at };
    const hang: { s: number; z: number }[] = [];
    for (let s = ends[0] + 0.09; s < ends[1] - 0.05; s += 0.041) {
      if (towers.every((t) => Math.abs(t - s) > 0.018)) for (const side of [-1, 1]) hang.push({ s, z: side * apart });
    }
    this.ropes = { mesh: new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0022, 0.0022, 1, 6, 1).translate(0, 0.5, 0), this.links, hang.length), at: hang };
    this.chain.mesh.frustumCulled = this.ropes.mesh.frustumCulled = false;

    this.gems = stones(this.palette, spots, spots.map(() => 0));
    this.palette.pave.uniforms.uArrive.value = 2;
    this.ruby = new THREE.Mesh(createGemGeometry("round"), createGemMaterial("round", { kind: "ruby", samples }));
    this.lights = this.buildLights();

    patch(this.heart.gem.material, "horizon", (shader) => {
      shader.uniforms.uHorizon = this.horizon;
      shader.fragmentShader = shader.fragmentShader.replace("void main() {", "uniform float uHorizon;\nvoid main() {\nif (gl_FragCoord.y < uHorizon) discard;");
    });
    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      glowing({
        uniforms: { uPower: { value: 0 }, uHorizon: this.horizon },
        vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          varying vec2 vP;
          uniform float uPower;
          uniform float uHorizon;
          void main() {
            if (gl_FragCoord.y < uHorizon) discard;
            float d = length(vP);
            float glow = 0.34 * exp(-d * d * 5.0) + 0.16 * exp(-d * 3.2) + 0.05 * exp(-pow((d - 0.62) / 0.05, 2.0));
            gl_FragColor = vec4(vec3(0.66, 0.78, 1.0) * glow * uPower * smoothstep(1.0, 0.7, d), 0.0);
          }`,
      }),
    );
    this.glade = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0),
      glowing({
        uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
        vertexShader: "varying vec2 vP; void main() { vP = vec2(position.x * 2.0, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          varying vec2 vP;
          uniform float uPower;
          uniform float uTime;
          float hash(float n) { return fract(sin(n * 91.7) * 43758.5); }
          void main() {
            // Broken into dashes by the ripples, longer and further apart as they come toward us.
            float rows = 46.0 * (1.0 - 0.42 * vP.y) * vP.y;
            float row = floor(rows);
            float seed = hash(row);
            float wide = mix(0.1, 0.62, sqrt(vP.y)) * (0.45 + 0.75 * seed) * (0.8 + 0.2 * sin(uTime * (0.8 + seed) + seed * 30.0));
            float off = 0.16 * sin(uTime * (0.5 + 0.7 * seed) + row * 2.3) * (0.3 + vP.y);
            float across = smoothstep(wide, wide * 0.3, abs(vP.x - off));
            float down = sin(3.14159 * fract(rows));
            float glow = across * down * down * exp(-vP.y * 2.1) * smoothstep(0.0, 0.05, vP.y);
            gl_FragColor = vec4(vec3(0.72, 0.82, 1.0) * glow * uPower, 0.0);
          }`,
      }),
    );

    const band = new THREE.Mesh(this.band.geometry, this.gold);
    const deck = new THREE.Mesh(this.deck.geometry, this.gold);
    band.frustumCulled = deck.frustumCulled = false;
    holder.add(band, deck, this.chain.mesh, this.ropes.mesh, this.gems, this.ruby, this.heart.group, this.lights.glow, this.lights.water);
    this.shadow = new SoftShadow({ width: 12, height: 8.5, range: 3.4, blur: 0.5, opacity: 0.4 });
    stage.scene.add(holder, this.heart.gem, this.halo, this.glade, this.shadow.mesh);
    this.done();
  }

  /** A soft light for every stone, for after dark, and its reflection on the river. */
  private buildLights() {
    const n = this.spots.length + 1;
    const look = new Float32Array(n * 4);
    const when = new Float32Array(n * 2);
    const bridge = this.lamps[0].index;
    for (let i = 0; i < n; i++) {
      const [r, g, b, size] =
        i === n - 1 ? [1.5, 0.05, 0.08, 0.2]
        : i >= bridge ? [0.62, 0.74, 1, 0.085]
        : chance(i, 3) < 0.18 ? [0.7, 0.76, 0.9, this.spots[i].size * 4.6] : [1, 0.66, 0.3, this.spots[i].size * 5];
      // Not every room is lit, and some are brighter than others.
      const bright = i === n - 1 ? 1 : i >= bridge ? 0.62 : chance(i, 5) < 0.3 ? 0.06 : 0.28 + 0.5 * chance(i, 6);
      look.set([r * bright, g * bright, b * bright, size], i * 4);
      when.set([i === n - 1 ? 0.02 : i >= bridge ? 0.55 + 0.4 * ((i - bridge) / (n - 1 - bridge)) : 0.05 + 0.8 * chance(i, 7), chance(i, 8)], i * 2);
    }
    const geometry = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    geometry.setIndex(plane.index);
    geometry.setAttribute("position", plane.attributes.position);
    const seat = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    geometry.setAttribute("seat", seat);
    geometry.setAttribute("look", new THREE.InstancedBufferAttribute(look, 4));
    geometry.setAttribute("when", new THREE.InstancedBufferAttribute(when, 2));
    geometry.instanceCount = n;
    const uniforms = { uLit: { value: 0 }, uTime: { value: 0 }, uPower: { value: 0 } };
    const shared = /* glsl */ `
      attribute vec3 seat;
      attribute vec4 look;
      attribute vec2 when;
      uniform float uLit;
      uniform float uTime;
      uniform float uPower;
      varying vec2 vP;
      varying vec3 vHue;
      vec3 hue() {
        float on = smoothstep(0.0, 0.05, uLit * 1.06 - when.x);
        float beat = look.r > 1.2 ? 0.55 + 0.45 * sin(uTime * 1.9) : 0.93 + 0.07 * sin(uTime * (0.6 + 1.4 * when.y) + when.y * 40.0);
        return look.rgb * on * beat * uPower;
      }`;
    const glow = new THREE.Mesh(
      geometry,
      glowing({
        uniforms,
        vertexShader: `${shared}
          void main() {
            vP = position.xy * 2.0;
            vHue = hue();
            vec4 at = modelViewMatrix * vec4(seat, 1.0);
            at.xy += position.xy * look.w;
            at.z += 0.02;
            gl_Position = projectionMatrix * at;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP;
          varying vec3 vHue;
          void main() {
            float d = dot(vP, vP);
            float glow = exp(-d * 11.0) + 0.17 * exp(-d * 2.4);
            gl_FragColor = vec4(vHue * glow * smoothstep(1.0, 0.55, d), 0.0);
          }`,
      }),
    );
    const water = new THREE.Mesh(
      geometry,
      glowing({
        uniforms,
        vertexShader: `${shared}
          varying float vLong;
          varying vec2 vAt;
          void main() {
            vP = position.xy * 2.0;
            float up = seat.y - 1.0;
            vHue = hue() * 0.5 / (1.0 + 2.6 * up);
            vec3 at = vec3(seat.x, 0.93 - up * 0.62, 0.27);
            vLong = 0.07 + 0.3 * up;
            at.x += position.x * (0.014 + look.w * 0.22);
            at.y += position.y * vLong * 2.0;
            vAt = at.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP;
          varying vec3 vHue;
          varying vec2 vAt;
          uniform float uTime;
          void main() {
            float ripple = 0.5 + 0.5 * sin(vAt.y * 210.0 + uTime * 1.7 + 3.0 * sin(vAt.x * 26.0 + uTime * 0.6));
            float glow = exp(-vP.x * vP.x * 3.2) * exp(-vP.y * vP.y * 2.6) * mix(0.3, 1.0, ripple) * smoothstep(0.935, 0.9, vAt.y);
            gl_FragColor = vec4(vHue * glow * (1.0 - vP.x * vP.x) * smoothstep(1.0, 0.8, abs(vP.y)), 0.0);
          }`,
      }),
    );
    glow.frustumCulled = water.frustumCulled = false;
    glow.renderOrder = 3;
    water.renderOrder = 2;
    return { seat, glow, water };
  }

  /** Takes a place on the straight riverfront to where it is now that the bar has bent. */
  private onto(s: number, up: number, z: number, to: THREE.Vector3) {
    const k = this.curve;
    if (k < 1e-4) return to.set(s, 1 + up, z);
    const half = Math.sin((s * k) / 2);
    return to.set((1 / k + up) * Math.sin(s * k), 1 + up * Math.cos(s * k) - (2 * half * half) / k, z);
  }

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before > 0.8) return this.near(x, y, this.s.a.set(0, 0.4, 0).applyMatrix4(this.holder.matrixWorld), 1.35);
    return this.before > 0.54 && this.near(x, y, this.heart.gem.position, this.heart.gem.scale.x);
  }

  protected draw(p: number) {
    const { tall } = this;
    // The city goes up when the page opens, and stays up.
    const since = this.still ? 9 : Math.min(this.time, 2.6);
    const bridge = easeOut(span(since, 0.9, 2));
    this.build(CURVE(p), {
      at: since,
      block: (s, i) => {
        const wait = 0.25 + 0.48 * Math.abs(s) + 0.12 * chance(i, 2);
        return Math.max(0.001, easeOut(span(since, wait, wait + 1.1)));
      },
      bridge: () => bridge,
      from: -Infinity,
      to: Infinity,
      broad: () => 1,
    });
    const whole = smoother(span(p, 0.7, 0.86));
    this.show({
      dark: NIGHT(p),
      lit: span(p, 0.095, 0.25),
      studio: swing(p, 0.09, 0.16, 0.215),
      whole,
      along: lerp(ALONG(p), ALONG_TALL(p), tall),
      height: lerp(HEIGHT(p), HEIGHT_TALL(p), tall),
      horizon: lerp(HORIZON(p), HORIZON_TALL(p), tall),
      beside: whole,
      lean: 0,
      made: span(p, 0.62, 0.75),
      closed: span(p, 0.875, 0.925),
      rise: easeOut(span(p, 0.475, 0.59)),
      down: smoother(span(p, 0.665, 0.875)),
      glade: 1 - smooth(span(p, 0.65, 0.69)),
      shade: 1,
    });
  }

  /** Draws one moment of it, with the city as it has been built. */
  protected show(m: Moment) {
    const { stage, holder, s, pointer, heart, lights } = this;
    const { scene, camera } = stage;
    const t = this.still ? 0 : this.time;
    const { dark, whole, rise, down } = m;
    this.night = dark;

    holder.rotation.set(
      lerp((0.03 + pointer.y * 0.03) * (1 - m.lean), 0.42 + pointer.y * 0.12, whole),
      lerp(pointer.x * 0.05 * (1 - m.lean), -0.56 + Math.sin(t * 0.45) * 0.1 + pointer.x * 0.2, whole) - this.whirl.left * whole,
      0,
    );
    holder.updateMatrixWorld(true);

    // Camera. While it is a city, the riverfront is kept level at a chosen height on the screen.
    const height = lerp(m.height, this.fit(3.9, 3.05), whole);
    s.look.set(m.along, 1 - (m.horizon * height) / 2, 0);
    s.look.lerp(s.a.set(0, 0.44, 0).applyMatrix4(holder.matrixWorld), whole);
    this.shoot(s.look, height);
    if (m.lean) {
      camera.position.x += pointer.x * 0.12 * m.lean;
      camera.position.y -= pointer.y * 0.085 * m.lean;
      camera.lookAt(s.look);
    }
    this.aside(m.beside, 2.85);
    camera.updateMatrixWorld();

    stage.light(m.studio.setup);
    scene.environmentRotation.x = m.studio.tilt;
    scene.environmentIntensity = lerp(1, 0.2, dark) * lerp(1, 0.12, m.studio.hush);
    this.palette.pave.uniforms.uTilt.value = m.studio.tilt;
    this.palette.pave.uniforms.uDark.value = dark * 0.9;
    this.ruby.material.uniforms.uDark.value = dark * 0.5;
    const { uniforms } = lights.glow.material;
    uniforms.uLit.value = m.lit;
    uniforms.uTime.value = t;
    uniforms.uPower.value = dark;
    lights.glow.visible = dark > 0.01;
    lights.water.visible = dark > 0.01 && this.curve < 0.002;

    // The big stone rises over the river as the moon, comes down, and is set.
    heart.update({ ...FINISHED, setting: m.made, close: m.closed });
    const { gem } = heart;
    gem.visible = rise > 0;
    this.carry(m, height);
    gem.material.uniforms.uSet.value = down;

    this.halo.visible = this.glade.visible = dark > 0.01 && rise > 0;
    this.halo.position.copy(gem.position).setZ(gem.position.z - 0.4);
    this.halo.scale.setScalar(gem.scale.x * 5);
    this.halo.material.uniforms.uPower.value = dark * rise * (1 - down);
    // Its path of light on the water, straight below it.
    const edge = s.c.copy(gem.position).project(camera);
    s.b.set(edge.x, 0, 0.5).unproject(camera).sub(camera.position);
    this.glade.position.copy(camera.position).addScaledVector(s.b, (0.27 - camera.position.z) / s.b.z).setY(0.935);
    this.glade.scale.set(0.46 * lerp(1, 0.8, this.tall), 0.62, 1);
    this.glade.material.uniforms.uPower.value = dark * smooth(span(rise, 0.5, 1)) * m.glade;
    this.glade.material.uniforms.uTime.value = t;

    const shade = 0.4 * (1 - dark) * m.shade;
    this.shadow.opacity = shade;
    this.shadow.mesh.visible = shade > 0.005;
    if (this.shadow.mesh.visible) {
      this.shadow.mesh.position.set(s.look.x + 0.14, s.look.y - 0.3, -1.75);
      this.shadow.render(stage.renderer, scene, [this.halo, this.glade, lights.glow, lights.water, ...this.flat]);
    }
  }

  /** Things that don't throw a shadow on the wall behind the city. */
  protected readonly flat: THREE.Object3D[] = [];

  /** Where the moon is on the screen, `z` nearer than the middle of the city. */
  protected sky(z: number, to: THREE.Vector3, rise = 1) {
    const { tall } = this;
    return this.spot(lerp(0.36, 0.28, tall), lerp(-0.9, lerp(0.42, 0.52, tall), rise), z, to);
  }

  /** Puts the big stone where it is just now: up in the sky, on its way down, or in its setting. `height` is how much is in view. */
  protected carry({ rise, down }: Moment, height: number) {
    const { heart, holder, s, tall } = this;
    const { gem } = heart;
    const seat = s.a.set(0, heart.group.position.y + heart.seat, 0).applyMatrix4(holder.matrixWorld);
    const sky = this.sky(SKY, s.b, rise);
    gem.position.lerpVectors(sky, seat, down);
    gem.position.y += Math.sin(Math.PI * down) * 0.3;
    // Face on to us in the sky, and face up once it is set.
    s.q.setFromEuler(s.e.set(Math.PI / 2 - 0.1, 0, 0)).multiply(s.t.setFromAxisAngle(UP, (this.still ? 0 : this.time) * 0.12 + this.whirl.left));
    s.r.setFromRotationMatrix(holder.matrixWorld);
    gem.quaternion.slerpQuaternions(s.q, s.r, smoother(span(down, 0.25, 0.95)));
    gem.scale.setScalar(lerp(lerp(0.2, 0.24, tall) * height * 0.5, heart.stoneSize, down));
    gem.material.uniforms.uFade.value = smooth(span(rise, 0, 0.2));
    gem.material.transparent = rise < 0.2;
    const level = s.c.set(s.look.x, 0.965, 0.2).project(this.stage.camera).y;
    this.horizon.value = rise > 0 && rise < 1 ? (level * 0.5 + 0.5) * this.stage.canvas.height : 0;
  }

  /** Stands everything on the riverfront, as much of it as there is yet and as far round as it has bent. */
  protected build(curve: number, growth: Growth) {
    const { blocks, posts, spots, s, gems, chain, ropes, lamps, lights } = this;
    const key = `${curve.toFixed(5)}|${growth.at.toFixed(3)}`;
    if (key === this.settled) return;
    this.settled = key;
    this.curve = curve;
    const { to } = growth;
    /** What isn't there yet waits a long way down, out of sight. */
    const AWAY = -60;
    const shine = (index: number, at: THREE.Vector3, on: boolean) => lights.seat.setXYZ(index, at.x, on ? at.y : AWAY, at.z);

    blocks.forEach((block, b) => {
      const { mesh, z } = block;
      const grown = (block.grown = growth.block(block.s, b));
      mesh.visible = grown > 0;
      this.onto(block.s, GROUND, z, mesh.position);
      mesh.rotation.z = -block.s * curve;
      mesh.scale.y = Math.max(grown, 1e-4);
      mesh.updateMatrix();
      s.q.copy(mesh.quaternion);
      block.stones.forEach(({ at, facing, size }, i) => {
        const index = block.first + i;
        const spot = spots[index];
        spot.position.copy(at).applyMatrix4(mesh.matrix);
        if (grown <= 0) spot.position.y = AWAY;
        s.r.setFromUnitVectors(UP, facing).premultiply(s.q);
        gems.setMatrixAt(index, s.m.compose(spot.position, s.r, s.one.setScalar(size * smooth(span(grown, 0.5, 1)) + 1e-5)));
        shine(index, spot.position, grown > 0.6);
      });
    });
    const reach = (x: number) => GROUND + cableAt(x) * Math.max(growth.bridge(x), 0.001);
    for (const { s: at, mesh } of posts) {
      const up = growth.bridge(at);
      mesh.visible = to > at + 0.03;
      this.onto(at, GROUND, 0, mesh.position);
      mesh.rotation.z = -at * curve;
      mesh.scale.y = Math.max(up, 0.001);
    }
    for (const { s: at, z, index } of lamps) {
      const { position, facing, size } = spots[index];
      this.onto(at, reach(at) + 0.004, z + Math.sign(z) * 0.0085, position);
      if (at >= to) position.y = AWAY;
      s.r.setFromUnitVectors(UP, facing);
      const up = at < to ? growth.bridge(at) : 0;
      gems.setMatrixAt(index, s.m.compose(position, s.r, s.one.setScalar(size * up + 1e-5)));
      shine(index, position, up > 0.6);
    }
    chain.at.forEach(({ s: at, z }, i) => {
      this.onto(at, reach(at), z, s.a);
      if (at >= to) s.a.y = AWAY;
      const slope = Math.atan((reach(at + 0.002) - reach(at - 0.002)) / 0.004);
      s.q.setFromEuler(s.e.set(((i >> 1) % 2 ? Math.PI / 2 : 0) + 0.35, 0, 0));
      s.r.setFromAxisAngle(OUT, slope - at * curve).multiply(s.q);
      chain.mesh.setMatrixAt(i, s.m.compose(s.a, s.r, s.one.setScalar(1)));
    });
    ropes.at.forEach(({ s: at, z }, i) => {
      const up = at < to ? growth.bridge(at) : 0;
      this.onto(at, GROUND + BRIDGE.deck * up, z, s.a);
      if (at >= to) s.a.y = AWAY;
      s.r.setFromAxisAngle(OUT, -at * curve);
      ropes.mesh.setMatrixAt(i, s.m.compose(s.a, s.r, s.one.set(1, Math.max(1e-4, (cableAt(at) - BRIDGE.deck) * up), 1)));
    });
    const mast = blocks.find((b) => b.s === LIGHT.s)!.grown;
    this.onto(LIGHT.s, GROUND + LIGHT.up * mast, LIGHT.z, this.ruby.position);
    this.ruby.rotation.set(0, 0, -LIGHT.s * curve);
    this.ruby.rotateX(0.7);
    this.ruby.scale.setScalar(0.034 * Math.min(1, mast * 3) + 1e-5);
    shine(spots.length, this.ruby.position, mast > 0.6);
    gems.instanceMatrix.needsUpdate = chain.mesh.instanceMatrix.needsUpdate = ropes.mesh.instanceMatrix.needsUpdate = lights.seat.needsUpdate = true;
    this.writeBand(growth);
    this.writeDeck(growth);
  }

  private bar = "";
  private writeBand({ from, to, broad }: Growth) {
    const { band, s, curve } = this;
    // Straight, it runs off both sides of the widest screen. The extra is drawn in as it bends.
    const long = lerp(5.5, Math.PI, clamp(curve * 1.6));
    const [start, end] = [Math.max(from, -long), Math.min(to, long)];
    const key = `${curve}|${start}|${end}`;
    if (key === this.bar) return;
    this.bar = key;
    for (let i = 0; i < BAND_RINGS; i++) {
      // The first two and last two are flat ends.
      const at = lerp(start, end, clamp((i - 2) / (BAND_RINGS - 5)));
      const open = i === 0 || i === BAND_RINGS - 1 ? 0 : 1;
      const full = broad(at);
      const half = lerp(THIN, halfWidth(at), full) * open;
      const top = lerp(THIN, GROUND, full), under = lerp(THIN, 0.045, full);
      for (let j = 0; j < BAND_SIDES; j++) {
        const a = -(j / BAND_SIDES) * TAU;
        const c = Math.cos(a), w = Math.sin(a);
        const up = Math.sign(c) * Math.pow(Math.abs(c), lerp(1, c > 0 ? 0.42 : 0.7, full)) * (c > 0 ? top : under) * open;
        const p = this.onto(at, up, Math.sign(w) * Math.pow(Math.abs(w), lerp(1, 0.5, full)) * half, s.a);
        band.set(i, j, p.x, p.y, p.z);
      }
    }
    band.commit();
  }

  private writeDeck({ bridge, to }: Growth) {
    const { deck, s } = this;
    const { ends, deck: high, z } = BRIDGE;
    const corners = [[1, 1], [1, 0.4], [1, -0.4], [1, -1], [-1, -1], [-1, -0.4], [-1, 0.4], [-1, 1]];
    for (let i = 0; i < deck.rings; i++) {
      const at = Math.min(to, lerp(ends[0] - 0.1, ends[1] + 0.1, i / (deck.rings - 1)));
      const y = lerp(-0.02, high, smooth(span(at, ends[0] - 0.1, ends[0] + 0.12)) * smooth(span(at, ends[1] + 0.1, ends[1] - 0.12))) * Math.max(bridge(at), 0.01);
      corners.forEach(([side, tall], j) => {
        const p = this.onto(at, GROUND + y + tall * 0.006, side * (z + 0.008), s.a);
        deck.set(i, j, p.x, p.y, p.z);
      });
    }
    deck.commit();
  }

  dispose() {
    this.heart.dispose();
    this.palette.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const OUT = new THREE.Vector3(0, 0, 1);
