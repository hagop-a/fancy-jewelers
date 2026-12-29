import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Cut, Point2 } from "./cuts";
import type { GemMaterial, Samples } from "./gem";
import type { Gemstone } from "./gemstones";
import { wire } from "./grid";
import { smooth, span, TAU } from "./math";
import type { Metal } from "./metals";
import { SAMPLE_LETTER, SAMPLE_NAME, type NameStyle } from "./names";
import { along, cable, Palette, pave, relief, rope, stones, tennis, type Placement } from "./parts";
import { grow, joined, paint, type Shape, type StoneSpot } from "./relief";
import { FINISHED, RingModel } from "./ring";

export type Pose = {
  /** Turn around the upright axis, then lift of the camera, in radians. */
  turn: number;
  lift: number;
  /** World height that fills the frame, and the height the camera looks at. */
  height: number;
  focus: number;
};

export type Piece = {
  object: THREE.Object3D;
  metals: THREE.MeshStandardMaterial[];
  settings: THREE.Color[];
  gems: GemMaterial[];
  /** Standing on a surface, or lying against one. */
  ground: "floor" | "wall";
  /** Height of the floor, or how far back the wall is. */
  at: number;
  front: Pose;
  side: Pose;
  /** Widest part, so narrow frames can fit it. */
  width: number;
  /** Plays the last steps of making it, from 0 to 1: the metal cools, then the stones go in. */
  arrive: (t: number) => void;
  dispose: () => void;
};

export type PieceOptions = {
  metal: Metal;
  samples: Samples;
  text?: string;
  fonts?: Fonts;
  /** Rings with a big stone come on a plain band or one set with small diamonds. */
  band?: "plain" | "diamond";
  /** The main stone. Small stones around a big one are always diamonds. */
  stone?: Gemstone;
  cut?: Cut;
  carat?: number;
  halo?: boolean;
  /** Letters and shapes are filled with stones, unless this is false. */
  iced?: boolean;
};
export type Fonts = { script: string; block: string };

export const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const FRONT = v(0, 0, 1);

function release(object: THREE.Object3D) {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (child instanceof THREE.InstancedMesh) child.dispose();
    }
  });
}

type Rest = Omit<Piece, "object" | "metals" | "settings" | "gems" | "arrive" | "dispose">;

export function finish(palette: Palette, object: THREE.Object3D, rest: Rest, rings: RingModel[] = []): Piece {
  return {
    object,
    metals: [palette.metal, palette.satin, palette.links, ...rings.flatMap((r) => r.metals)],
    settings: [palette.setting, ...rings.map((r) => r.gem.material.uniforms.uSetting.value)],
    gems: [...palette.gems, ...rings.map((r) => r.gem.material)],
    ...rest,
    arrive: (t) => {
      palette.glow.value = 1 - smooth(span(t, 0, 0.62));
      // On a ring the small stones go in alongside the big one, once there is nothing left to cool.
      for (const gem of palette.gems) gem.uniforms.uArrive.value = rings.length ? span(t, 0.1, 0.92) : span(t, 0.34, 1);
      for (const r of rings) r.arrive(t);
    },
    dispose: () => {
      rings.forEach((r) => r.dispose());
      release(object);
      palette.dispose();
    },
  };
}

/** The small stones a ring has places for. */
const melee = (palette: Palette, model: RingModel) =>
  stones(palette, model.seats.map((seat, i) => ({ ...seat, roll: i * 0.7 })));

function ring(o: PieceOptions, cut: Cut): Piece {
  const palette = new Palette(o.metal, o.samples);
  const model = new RingModel({
    cut, metal: o.metal, samples: o.samples, shank: o.band ?? "plain", stone: o.stone, carat: o.carat, halo: o.halo,
  });
  if (model.seats.length) model.group.add(melee(palette, model));
  return finish(
    palette,
    model.group,
    {
      ground: "floor",
      at: -1.07,
      width: 2.5,
      front: { turn: -0.5, lift: 0.62, height: 3.5, focus: 0.4 },
      side: { turn: 0.42, lift: 0.86, height: 2, focus: 1.12 },
    },
    [model],
  );
}

function plainBand(o: PieceOptions): Piece {
  const model = new RingModel({ metal: o.metal, bandWidth: 0.2 });
  model.update({ ...FINISHED, setting: 0 });
  model.gem.visible = false;
  return finish(
    new Palette(o.metal, o.samples),
    model.group,
    {
      ground: "floor",
      at: -1.07,
      width: 2.5,
      front: { turn: -0.66, lift: 0.24, height: 3, focus: 0 },
      side: { turn: 0.95, lift: 0.5, height: 2.7, focus: 0 },
    },
    [model],
  );
}

function diamondBand(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples, o.stone);
  const model = new RingModel({ metal: o.metal, bandWidth: 0.1 });
  model.update({ ...FINISHED, setting: 0 });
  model.gem.visible = false;
  const group = new THREE.Group();
  const size = 0.122;
  const radius = 1.075;
  const count = Math.floor((TAU * radius) / (size * 2.06));
  const places: Placement[] = [];
  const beads: THREE.BufferGeometry[] = [];
  const beadMaterial = palette.metal;
  const holder = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    const out = v(Math.cos(a), Math.sin(a));
    places.push({ position: out.clone().multiplyScalar(radius + 0.012), facing: out, size });
    const b = ((i + 0.5) / count) * TAU;
    const between = v(Math.cos(b), Math.sin(b));
    for (const z of [-0.082, 0.082]) {
      const path = [0.96, 1.02, 1.08, 1.115, 1.128].map((r) => between.clone().multiplyScalar(r).add(v(0, 0, z)));
      const prong = wire(path, (t) => 0.026 * (t > 0.99 ? 0.01 : 1 - t * t * 0.35), beadMaterial, { sides: 10 });
      holder.add(prong);
      beads.push(prong.geometry);
    }
  }
  group.add(model.group, stones(palette, places), holder);
  return finish(
    palette,
    group,
    {
      ground: "floor",
      at: -1.2,
      width: 2.7,
      front: { turn: -0.66, lift: 0.26, height: 3.2, focus: -0.02 },
      side: { turn: 1.12, lift: 0.4, height: 1.9, focus: 0.55 },
    },
    [model],
  );
}

/** Half the width of a round stone on a ring. */
const ROUND = 0.42;

/** A stone in its own prongs with no band, for studs and pendants. */
function loneStone(o: PieceOptions, palette: Palette, size: number) {
  const cut = o.cut ?? "round";
  const model = new RingModel({
    cut, metal: o.metal, samples: o.samples, shank: "none", stone: o.stone, carat: o.carat, halo: o.halo,
    prongs: cut === "round" ? [45, 135, 225, 315] : undefined,
  });
  if (model.seats.length) model.group.add(melee(palette, model));
  const holder = new THREE.Group();
  model.group.position.y = -model.seat;
  // A pear hangs from its point.
  model.group.rotation.y = cut === "pear" ? Math.PI : 0;
  const tilt = new THREE.Group();
  tilt.add(model.group);
  tilt.rotation.x = Math.PI / 2;
  holder.add(tilt);
  // Sized as a round stone would be, so other cuts and weights keep their own proportions beside it.
  holder.scale.setScalar(size / ROUND);
  return { holder, model };
}

function studs(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples);
  const group = new THREE.Group();
  const models: RingModel[] = [];
  ([[-0.62, 0.1, 0.22, -0.14], [0.62, -0.1, -0.36, 0.2]] as const).forEach(([x, y, turn, nod]) => {
    const { holder, model } = loneStone(o, palette, o.halo ? 0.38 : 0.44);
    holder.position.set(x, y, 0);
    holder.rotation.set(nod, turn, x);
    const post = wire([v(0, 0, -0.45), v(0, 0, -0.8), v(0, 0, -1.25)], 0.032, model.metals[1]);
    holder.add(post);
    group.add(holder);
    models.push(model);
  });
  return finish(
    palette,
    group,
    {
      ground: "wall",
      at: -0.75,
      width: 2.3,
      front: { turn: 0, lift: 0, height: 2.5, focus: 0 },
      side: { turn: 0.62, lift: 0.22, height: 2.5, focus: 0 },
    },
    models,
  );
}

function hoops(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples);
  const group = new THREE.Group();
  const at = (a: number) => v(Math.cos(a) * 0.86, Math.sin(a) * 0.9);
  const from = Math.PI / 2 + 0.16;
  const sweep = TAU - 0.72;
  for (const [x, y, turn, lean] of [[-0.62, 0.1, 0.8, 0.06], [0.56, -0.08, -0.5, -0.08]]) {
    const one = new THREE.Group();
    const points = Array.from({ length: 180 }, (_, i) => at(from + (i / 179) * sweep));
    // Thin where it meets the ear, fuller at the front.
    const hoop = wire(points, (t) => {
      const body = 0.034 + 0.05 * Math.pow(Math.sin(t * Math.PI), 1.3);
      const end = Math.min(t, 1 - t) / 0.008;
      return end < 1 ? body * Math.sqrt(1 - (1 - end) ** 2) : body;
    }, palette.metal, { sides: 32 });
    // The post that goes through the ear, closing the gap.
    const a = at(from), b = at(from + sweep);
    const arch = new THREE.CatmullRomCurve3([b, b.clone().lerp(a, 0.35).add(v(0, 0.04)), b.clone().lerp(a, 0.7).add(v(0, 0.035)), a]);
    const post = wire(arch.getPoints(24), 0.0125, palette.metal);
    one.add(hoop, post);
    one.position.set(x, y, 0);
    one.rotation.set(0, turn, lean);
    group.add(one);
  }
  return finish(palette, group, {
    ground: "wall",
    at: -0.8,
    width: 3.1,
    front: { turn: 0, lift: 0, height: 3.1, focus: 0 },
    side: { turn: 0.7, lift: 0.12, height: 2.9, focus: 0 },
  });
}

/** Both halves of a chain, falling from out of frame to where a pendant hangs. */
export function hang(x: number, y: number, z: number, spread = 1.5, top = 2.9) {
  return [-1, 1].map(
    (side) =>
      new THREE.CatmullRomCurve3([
        v(x, y, z),
        v(x + side * spread * 0.22, y + (top - y) * 0.27, z * 0.6),
        v(x + side * spread * 0.55, y + (top - y) * 0.62, z * 0.2),
        v(x + side * spread, top, 0),
      ]),
  );
}

/** A loop a chain can pass through, seen from the front. */
export function bail(palette: Palette, x: number, y: number, height: number, width: number, z = 0) {
  const points = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * TAU;
    return v(x, y + Math.sin(a) * height * 0.5, z + Math.cos(a) * height * 0.3);
  });
  const mesh = wire(points, 0.035, palette.links, { sides: 16, closed: true });
  // Widen into a band rather than a wire.
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, x + (p.getX(i) - x) * (width / 0.07));
  p.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  return mesh;
}

function solitairePendant(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples);
  const group = new THREE.Group();
  const { holder, model } = loneStone(o, palette, 0.4);
  holder.position.y = -0.55;
  group.add(holder, bail(palette, 0, 0.02, 0.34, 0.1));
  for (const curve of hang(0, 0.12, 0, 1.25, 2.3)) group.add(cable(palette, curve, 0.034));
  return finish(
    palette,
    group,
    {
      ground: "wall",
      at: -0.42,
      width: 2.2,
      front: { turn: 0.1, lift: 0.02, height: 2.9, focus: 0.1 },
      side: { turn: -0.62, lift: 0.16, height: 1.9, focus: -0.3 },
    },
    [model],
  );
}

export const SCALE = 1 / 360;

function crown(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  c.beginPath();
  c.moveTo(x - w * 0.42, y);
  c.lineTo(x - w * 0.52, y - h * 0.66);
  c.lineTo(x - w * 0.24, y - h * 0.34);
  c.lineTo(x, y - h * 0.86);
  c.lineTo(x + w * 0.24, y - h * 0.34);
  c.lineTo(x + w * 0.52, y - h * 0.66);
  c.lineTo(x + w * 0.42, y);
  c.closePath();
  c.fill();
  c.lineWidth = w * 0.06;
  c.stroke();
  for (const [dx, dy] of [[-0.52, 0.7], [0, 0.92], [0.52, 0.7]]) {
    c.beginPath();
    c.arc(x + w * dx, y - h * dy, w * 0.085, 0, TAU);
    c.fill();
  }
}

function heart(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y + s * 0.95);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.95, y - s * 1.15, x, y - s * 0.42);
  c.bezierCurveTo(x + s * 0.95, y - s * 1.15, x + s * 1.5, y - s * 0.1, x, y + s * 0.95);
  c.fill();
}

/** The first pixel of metal down a column, or null if there is none. */
export function topOf(shape: Shape, x: number) {
  for (let y = 0; y < shape.height; y++) if (shape.at(x, y) >= 0) return y;
  return null;
}

/**
 * Where a crown can stand on a letter: the nearest spots either side of centre that
 * reach about its full height. An A has them in the middle, an M or a U out on its arms.
 */
function footing(letter: Shape, centre: number): Point2[] {
  const tops = Array.from({ length: letter.width }, (_, x) => topOf(letter, x) ?? Infinity);
  const highest = Math.min(...tops);
  const find = (from: number, way: number): Point2 | null => {
    for (let x = from; x > 0 && x < letter.width; x += way) if (tops[x] < highest + 34) return [x, tops[x]];
    return null;
  };
  const left = find(centre - 25, -1);
  const right = find(centre + 25, 1);
  if (left && right) return [left, right];
  // An L is tall on one side only, so both legs go there.
  const one = left ?? right;
  if (!one) return [];
  const other = find(one[0] + (left ? -46 : 46), left ? -1 : 1);
  return other ? [one, other] : [one];
}

function initial(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples, o.stone);
  const group = new THREE.Group();
  const letter = Array.from((o.text ?? "").trim().toLocaleUpperCase())[0] ?? SAMPLE_LETTER;
  const width = 760, height = 900;
  const middle = width / 2;
  const origin: Point2 = [middle, height * 0.55];
  const draw = (c: CanvasRenderingContext2D) => {
    c.font = `400 560px ${o.fonts?.block ?? "Georgia, serif"}`;
    c.textAlign = "center";
    const m = c.measureText(letter);
    const left = m.actualBoundingBoxLeft, right = m.actualBoundingBoxRight;
    const fit = Math.min(1, 640 / (left + right), 520 / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
    // Centre what can be seen of the letter, not the space the typeface leaves around it.
    c.save();
    c.translate(middle + ((left - right) / 2) * fit, 330 + m.actualBoundingBoxAscent * fit);
    c.scale(fit, fit);
    c.lineWidth = 26;
    c.fillText(letter, 0, 0);
    c.strokeText(letter, 0, 0);
    c.restore();
  };
  const legs = footing(paint({ width, height, paint: draw }), middle);
  const shape = joined(
    paint({
      width,
      height,
      paint: (c) => {
        draw(c);
        crown(c, middle, 250, 210, 170);
        c.lineWidth = 20;
        for (const [x, y] of legs) {
          c.beginPath();
          c.moveTo(middle + Math.max(-72, Math.min(72, x - middle)), 240);
          c.lineTo(x, y + 16);
          c.stroke();
        }
      },
    }),
    26,
  );
  group.add(
    relief(palette, shape, {
      scale: SCALE,
      origin,
      depth: 0.17,
      ...(o.iced === false ? { bevel: 0.055, reach: DOME } : { bevel: 0.018, stones: { radius: 0.043, rim: 0.02 } }),
    }),
  );
  const top = (origin[1] - 60) * SCALE;
  group.add(bail(palette, 0, top + 0.05, 0.34, 0.14, 0.07));
  for (const curve of hang(0, top + 0.13, 0.05, 1.5, 2.9)) group.add(rope(palette, curve, 0.066));
  return finish(palette, group, {
    ground: "wall",
    at: -0.14,
    width: 2.3,
    front: { turn: 0.12, lift: 0.02, height: 3.2, focus: 0.22 },
    side: { turn: -0.6, lift: 0.1, height: 2.4, focus: 0.25 },
  });
}

function cross(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples);
  const group = new THREE.Group();
  // Sized from the stones outward: three across, a fixed count along each arm.
  const pitch = 0.109, rim = 0.024;
  const arms = { up: 5, down: 12, across: 6 };
  const extent = (cells: number) => (cells + 0.5) * pitch + rim;
  const px = 1 / SCALE;
  const w = Math.ceil(extent(arms.across) * 2 * px) + 60;
  const h = Math.ceil((extent(arms.up) + extent(arms.down)) * px) + 60;
  const origin: Point2 = [w / 2, 30 + extent(arms.up) * px];
  const field = paint({
    width: w,
    height: h,
    paint: (c) => {
      const half = extent(1) * px;
      c.fillRect(origin[0] - half, 30, half * 2, h - 60);
      c.fillRect(30, origin[1] - half, w - 60, half * 2);
    },
  });
  const spots: StoneSpot[] = [];
  for (let i = -arms.across; i <= arms.across; i++) {
    for (let j = -arms.down; j <= arms.up; j++) {
      if (Math.abs(i) <= 1 || Math.abs(j) <= 1) spots.push({ x: i * pitch, y: j * pitch, r: pitch * 0.49 });
    }
  }
  group.add(relief(palette, field, { scale: SCALE, origin, depth: 0.18, bevel: 0.018 }), pave(palette, spots, 0.18));
  const top = extent(arms.up);
  group.add(bail(palette, 0, top + 0.1, 0.38, 0.17, 0.08));
  for (const curve of hang(0, top + 0.2, 0.05, 1.45, 2.6)) group.add(rope(palette, curve, 0.056));
  return finish(palette, group, {
    ground: "wall",
    at: -0.14,
    width: 1.9,
    front: { turn: 0.14, lift: 0.02, height: 3.1, focus: -0.1 },
    side: { turn: -0.62, lift: 0.1, height: 1.9, focus: 0.1 },
  });
}

function goldBar(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples);
  const group = new THREE.Group();
  const w = 620, h = 860;
  const origin: Point2 = [w / 2, h / 2];
  const frame = paint({
    width: w,
    height: h,
    paint: (c) => {
      const outer = new Path2D();
      outer.roundRect(60, 60, w - 120, h - 120, 86);
      outer.roundRect(146, 146, w - 292, h - 292, 26);
      c.fill(outer, "evenodd");
    },
  });
  group.add(relief(palette, frame, { scale: SCALE, origin, depth: 0.2, bevel: 0.018 }));
  const fw = (w / 2 - 103) * SCALE, fh = (h / 2 - 103) * SCALE, fr = 50 * SCALE;
  const track = new THREE.CurvePath<THREE.Vector3>();
  const corners: [number, number, number][] = [[fw - fr, fh - fr, 0], [-fw + fr, fh - fr, 1], [-fw + fr, -fh + fr, 2], [fw - fr, -fh + fr, 3]];
  const onCorner = ([x, y, q]: [number, number, number], t: number) => {
    const a = (q + t) * (Math.PI / 2);
    return v(x + Math.cos(a) * fr, y + Math.sin(a) * fr);
  };
  corners.forEach((corner, i) => {
    const arc = Array.from({ length: 9 }, (_, k) => onCorner(corner, k / 8));
    for (let k = 0; k < 8; k++) track.add(new THREE.LineCurve3(arc[k], arc[k + 1]));
    track.add(new THREE.LineCurve3(arc[8], onCorner(corners[(i + 1) % 4], 0)));
  });
  const around = along(track, 0.176, true);
  group.add(pave(palette, around.map(({ point }) => ({ x: point.x, y: point.y, r: 0.086 })), 0.2));
  const bw = (w - 284) * SCALE, bh = (h - 284) * SCALE;
  const bar = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, 0.13, 4, 0.03), palette.metal);
  bar.position.z = 0.085;
  group.add(bar);

  // The bar's face: a plain border and a cut diamond, stamped in relief.
  const stamp = paint({
    width: w,
    height: h,
    paint: (c) => {
      const cx = w / 2;
      c.lineWidth = 9;
      c.strokeRect(182, 182, w - 364, h - 364);
      c.lineJoin = "miter";
      c.lineWidth = 11;
      const s = 104, y = h / 2 - 70;
      c.beginPath();
      c.moveTo(cx - s, y);
      c.lineTo(cx - s * 0.55, y - s * 0.52);
      c.lineTo(cx + s * 0.55, y - s * 0.52);
      c.lineTo(cx + s, y);
      c.lineTo(cx, y + s * 1.12);
      c.closePath();
      c.moveTo(cx - s, y);
      c.lineTo(cx + s, y);
      c.moveTo(cx - s * 0.55, y - s * 0.52);
      c.lineTo(cx - s * 0.34, y);
      c.lineTo(cx, y - s * 0.52);
      c.lineTo(cx + s * 0.34, y);
      c.lineTo(cx + s * 0.55, y - s * 0.52);
      // The lower facets stop short of the point, where the lines would run together.
      c.moveTo(cx - s * 0.34, y);
      c.lineTo(cx - s * 0.13, y + s * 0.7);
      c.moveTo(cx + s * 0.34, y);
      c.lineTo(cx + s * 0.13, y + s * 0.7);
      c.stroke();
      c.textAlign = "center";
      c.font = `400 58px ${o.fonts?.block ?? "Georgia, serif"}`;
      c.fillText("FANCY", cx, h / 2 + 142);
    },
  });
  const face = relief(palette, stamp, { scale: SCALE, origin, depth: 0.05, bevel: 0.011, z: 0.138 });
  group.add(face);

  const top = (origin[1] - 60) * SCALE;
  const loop = bail(palette, 0, top + 0.16, 0.5, 0.26, 0.1);
  const bright = Array.from({ length: 4 }, (_, i) => {
    const a = 0.95 - i * 0.62;
    return {
      position: v(0, top + 0.16 + Math.sin(a) * 0.29, 0.1 + Math.cos(a) * 0.188),
      facing: v(0, Math.sin(a) * 0.6, Math.cos(a)).normalize(),
      size: 0.062,
    };
  });
  group.add(loop, stones(palette, bright));
  for (const curve of hang(0, top + 0.3, 0.05, 1.45, 2.9)) group.add(rope(palette, curve, 0.07));
  return finish(palette, group, {
    ground: "wall",
    at: -0.14,
    width: 2,
    front: { turn: 0.16, lift: 0.02, height: 3.5, focus: 0.28 },
    side: { turn: -0.62, lift: -0.06, height: 2.3, focus: 0.3 },
  });
}

/** A U-shaped drape, as on a stand. */
const drape = (width: number, top: number, bottom: number) =>
  new THREE.CatmullRomCurve3([
    v(-width * 1.12, top), v(-width * 1.02, top * 0.42), v(-width * 0.78, bottom * 0.42),
    v(-width * 0.42, bottom * 0.88), v(0, bottom), v(width * 0.42, bottom * 0.88),
    v(width * 0.78, bottom * 0.42), v(width * 1.02, top * 0.42), v(width * 1.12, top),
  ]);

function tennisNecklace(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples, o.stone);
  const size = 0.092;
  const places = along(drape(1.12, 1.9, -1.12), size * 2.04).map(({ point, tangent }) => ({
    position: point,
    facing: FRONT,
    size,
    roll: Math.atan2(-tangent.y, tangent.x),
  }));
  return finish(palette, tennis(palette, places, false), {
    ground: "wall",
    at: -0.16,
    width: 2.7,
    front: { turn: 0, lift: 0.06, height: 2.9, focus: 0.1 },
    side: { turn: 0.5, lift: 0.3, height: 1.25, focus: -0.95 },
  });
}

function ropeChain(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples);
  const group = new THREE.Group();
  group.add(rope(palette, drape(1.1, 1.9, -1.1), 0.105));
  return finish(palette, group, {
    ground: "wall",
    at: -0.12,
    width: 2.7,
    front: { turn: 0, lift: 0.06, height: 2.9, focus: 0.1 },
    side: { turn: 0.5, lift: 0.3, height: 1.25, focus: -0.95 },
  });
}

class Loop extends THREE.Curve<THREE.Vector3> {
  constructor(
    private readonly a: number,
    private readonly b: number,
    private readonly wave = 0,
  ) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const angle = t * TAU;
    return target.set(Math.cos(angle) * this.a, Math.sin(angle * 2 + 0.6) * this.wave, Math.sin(angle) * this.b);
  }
}

function tennisBracelet(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples, o.stone);
  const size = 0.098;
  const places = along(new Loop(1.2, 0.98), size * 2.05, true).map(({ point, tangent }) => ({
    position: point,
    facing: v(-tangent.z, 0, tangent.x).multiplyScalar(-1).normalize(),
    size,
  }));
  return finish(palette, tennis(palette, places, true), {
    ground: "floor",
    at: -0.115,
    width: 2.9,
    front: { turn: -0.35, lift: 0.52, height: 2.5, focus: 0 },
    side: { turn: 0.5, lift: 0.26, height: 1.5, focus: 0 },
  });
}

function bangle(o: PieceOptions): Piece {
  const palette = new Palette(o.metal, o.samples);
  const points = Array.from({ length: 180 }, (_, i) => new Loop(1.22, 1.02).getPoint(i / 180));
  const mesh = wire(points, 0.075, palette.metal, { sides: 32, closed: true });
  // Oval section: taller than it is thick.
  mesh.scale.y = 1.35;
  return finish(palette, mesh, {
    ground: "floor",
    at: -0.105,
    width: 2.9,
    front: { turn: -0.4, lift: 0.56, height: 2.6, focus: 0 },
    side: { turn: 0.7, lift: 0.24, height: 1.9, focus: 0 },
  });
}

/** Block letters stand apart; the backing plate is what joins them. */
const BLOCK_GAP = "16px";
/** How far in from the edge polished letters go on curving. */
const DOME = 0.075;

/**
 * A name pendant in its separate parts: the letters on their backing plate, and the small heart and chain they hang from.
 * `chain` adds that much more of it at the top, for tall screens.
 */
export function nameParts(o: PieceOptions & { style?: NameStyle; chain?: number }) {
  const palette = new Palette(o.metal, o.samples, o.stone);
  const letters = new THREE.Group();
  const hanger = new THREE.Group();
  const style = o.style ?? "script";
  const iced = o.iced ?? true;
  const text = (o.text ?? "").trim() || SAMPLE_NAME;
  const shown = style === "block" ? text.toLocaleUpperCase() : text;

  const family = style === "script" ? (o.fonts?.script ?? "cursive") : (o.fonts?.block ?? "serif");
  const size = 300;
  const font = `400 ${size}px ${family}, "Noto Naskh Arabic", "Geeza Pro", "Noto Serif Armenian", "Mshtakan", serif`;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = font;
  if (style === "block") probe.letterSpacing = BLOCK_GAP;
  const m = probe.measureText(shown);
  const left = m.actualBoundingBoxLeft, right = m.actualBoundingBoxRight;
  const up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent;
  const pad = 60;
  // Long names are drawn smaller so the working image stays a sensible size.
  const fit = Math.min(1, 1500 / (left + right), 420 / (up + down));
  const width = Math.ceil((left + right) * fit + pad * 2);
  const height = Math.ceil((up + down) * fit + pad * 2);
  const weight = (style === "script" ? 13 : 8) / fit;

  const face = paint({
    width,
    height,
    paint: (c) => {
      c.translate(pad, pad);
      c.scale(fit, fit);
      c.translate(left, up);
      c.font = font;
      if (style === "block") c.letterSpacing = BLOCK_GAP;
      c.fillText(shown, 0, 0);
      c.lineWidth = weight;
      c.strokeText(shown, 0, 0);
    },
  });
  const plate = joined(grow(face, 8.5), 22);

  // Hang from the balance point, so the finished piece would sit level.
  let sum = 0, moment = 0, top = height, bottom = 0, first = width, final = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (plate.data[y * width + x] < 0) continue;
      sum++;
      moment += x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < first) first = x;
      if (x > final) final = x;
    }
  }
  const balance = sum ? moment / sum : width / 2;
  const scale = 2.5 / Math.max(width - pad * 2, 520);
  const origin: Point2 = [balance, (top + bottom) / 2];
  const stoneSize = Math.min(0.044, Math.max(0.026, 9.4 * scale));
  letters.add(relief(palette, plate, { scale, origin, depth: 0.09, bevel: 0.016 }));
  letters.add(
    relief(palette, face, {
      scale,
      origin,
      depth: 0.1,
      z: 0.08,
      // With no stones to catch the light, polished letters are domed instead.
      ...(iced ? { bevel: 0.016, stones: { radius: stoneSize, rim: stoneSize * 0.28 } } : { bevel: 0.045, reach: DOME }),
    }),
  );

  // Height of the lettering above any point along the name.
  const crest = (origin[1] - top) * scale;
  const reach = (x: number) => {
    const y = topOf(plate, Math.round(balance + x / scale));
    return y === null ? -crest : (origin[1] - y) * scale;
  };
  let near = -Infinity;
  for (let x = -0.26; x <= 0.26; x += 0.02) near = Math.max(near, reach(x));

  const heartField = paint({ width: 260, height: 260, paint: (c) => heart(c, 130, 132, 92) });
  const heartSize = 0.0019;
  // Clear of the letters right below it, and never far below the tallest one.
  const heartY = Math.max(near + 0.34, crest - 0.16);
  const badge = relief(palette, heartField, {
    scale: heartSize,
    origin: [130, 130],
    depth: 0.12,
    ...(iced ? { bevel: 0.014, stones: { radius: 0.034, rim: 0.012 } } : { bevel: 0.05, reach: DOME }),
  });
  badge.position.set(0, heartY, 0.03);
  hanger.add(badge);

  // Two short links drop from the heart to wherever the lettering is beneath them.
  for (const x of [-0.075, 0.075]) {
    const end = reach(x) - 0.05;
    hanger.add(wire([v(x, heartY - 0.04, 0.07), v(x, (heartY + end) / 2, 0.065), v(x, end, 0.06)], 0.02, palette.metal));
  }
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      v(side * 0.1, heartY + 0.1, 0.05), v(side * 0.42, heartY + 0.42, 0.03),
      v(side * 0.86, heartY + 0.98, 0.01), v(side * 1.3, heartY + 1.75, 0),
      ...(o.chain ? [v(side * (1.3 + o.chain * 0.36), heartY + 1.75 + o.chain * 0.6, 0), v(side * (1.3 + o.chain * 0.5), heartY + 1.75 + o.chain, 0)] : []),
    ]);
    hanger.add(rope(palette, curve, 0.058));
  }

  return {
    palette, letters, hanger,
    /** The outline of the plate, and what turns its pixels into places on the piece. */
    plate, scale, origin,
    /** The top and bottom of the letters, and how far they reach either side. */
    top: crest,
    bottom: (origin[1] - bottom) * scale,
    left: (first - balance) * scale,
    right: (final - balance) * scale,
    /** How high up the heart is. */
    heart: heartY,
    /** Halfway up the whole of it, chain and all. */
    middle: (heartY + 0.35 + (origin[1] - bottom) * scale) / 2,
  };
}

/** The name pendant: letters on a backing plate, hanging from a small heart. */
export function namePendant(o: PieceOptions & { style?: NameStyle }): Piece {
  const { palette, letters, hanger, middle, left, right } = nameParts(o);
  const group = new THREE.Group();
  group.add(letters, hanger);
  group.position.y = -middle;
  const holder = new THREE.Group();
  holder.add(group);
  return finish(palette, holder, {
    ground: "wall",
    at: -0.13,
    width: Math.max(2, Math.max(-left, right) * 2 + 0.3),
    front: { turn: 0, lift: 0.02, height: 2.7, focus: 0 },
    side: { turn: -0.55, lift: 0.14, height: 2.1, focus: -0.15 },
  });
}

const builders: Record<string, (o: PieceOptions) => Piece> = {
  "diamond-band": diamondBand,
  "plain-band": plainBand,
  "name-pendant": namePendant,
  "crown-initial": initial,
  "gold-bar": goldBar,
  "diamond-cross": cross,
  "solitaire-pendant": solitairePendant,
  "tennis-necklace": tennisNecklace,
  "rope-chain": ropeChain,
  "tennis-bracelet": tennisBracelet,
  "gold-bangle": bangle,
  "diamond-studs": studs,
  "gold-hoops": hoops,
};

export function buildPiece(slug: string, options: PieceOptions): Piece | null {
  if (slug.endsWith("-solitaire")) return ring(options, slug.replace("-solitaire", "") as Cut);
  return builders[slug]?.(options) ?? null;
}
