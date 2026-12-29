import * as THREE from "three";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { lerp, TAU } from "@/lib/jewel/math";

/** How wide the hole in a link of the chain is, and what turns a round link into a long one. */
export const LINK = 0.03;
const LONG = { x: 1.4, y: 0.92 };

/** Something old made of gold, and what it takes for it to fall and to be melted. */
export type Heirloom = {
  object: THREE.Object3D;
  /** Where it waits above the headline: across the screen and up it, from -1 to 1. On a computer, and on a phone. */
  wide: [number, number];
  tall: [number, number];
  /** How it is turned there. */
  turn: [number, number, number];
  /** Balls that stand for its shape when it runs into things, and how big they are. */
  balls: THREE.Vector3[];
  ball: number;
  /** The same shape in far more balls, for measuring how much gold there is and where. */
  body: { points: THREE.Vector3[]; thin: number }[];
};

const at = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

const arc = (r: number, from: number, to: number, n: number, closed = false) =>
  Array.from({ length: n }, (_, i) => {
    const a = lerp(from, to, i / (closed ? n : n - 1));
    return at(Math.cos(a) * r, Math.sin(a) * r);
  });

function wire(points: THREE.Vector3[], radius: number, closed: boolean, gold: THREE.Material, squash = 1) {
  const grid = new Grid(points.length, 18, closed);
  writeWire(grid, points, radius);
  if (squash !== 1) grid.geometry.scale(1, 1, squash);
  grid.geometry.computeBoundingSphere();
  return new THREE.Mesh(grid.geometry, gold);
}

/** The outline of a heart about two units across. */
function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.92);
  s.bezierCurveTo(-0.28, -0.6, -1.02, -0.16, -1.02, 0.42);
  s.bezierCurveTo(-1.02, 0.98, -0.3, 1.12, 0, 0.52);
  s.bezierCurveTo(0.3, 1.12, 1.02, 0.98, 1.02, 0.42);
  s.bezierCurveTo(1.02, -0.16, 0.28, -0.6, 0, -0.92);
  return s;
}

/** A heart cut from gold plate, its edges softened. */
function heart(size: number) {
  const geometry = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.04, bevelThickness: 0.26, bevelSize: 0.3, bevelOffset: -0.16, bevelSegments: 12, curveSegments: 40 });
  geometry.translate(0, 0, -0.02);
  geometry.scale(size, size, size);
  return geometry;
}

/** Points spread evenly inside a heart. */
function inHeart(size: number, step: number) {
  const outline = heartShape().getPoints(24);
  const inside = (x: number, y: number) => {
    let odd = false;
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
    });
    return odd;
  };
  const points: THREE.Vector3[] = [];
  for (let y = -0.9; y <= 1; y += step) for (let x = -1; x <= 1.001; x += step) if (inside(x, y)) points.push(at(x * size, y * size));
  return points;
}

/** A ring that was cut off a finger once, one earring, and a pendant that lost its chain. */
export function heirlooms(gold: THREE.Material): [ring: Heirloom, earring: Heirloom, heart: Heirloom] {
  const band = arc(0.37, 1.72, 1.42 + TAU, 90);
  const ring = wire(band, 0.05, false, gold, 2);

  const round = arc(0.33, 0, TAU, 90, true);
  const hoop = wire(round, 0.036, true, gold);
  hoop.add(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 10).translate(0, 0.42, 0), gold));

  const charm = new THREE.Group();
  charm.add(new THREE.Mesh(heart(0.21), gold), new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 12, 32).translate(0, 0.2, 0), gold));

  return [
    {
      object: ring, wide: [-0.5, 0.42], tall: [-0.5, 0.52], turn: [0.35, 0.75, 0.2],
      balls: arc(0.37, 1.72, 1.42 + TAU, 22).flatMap((p) => [at(p.x, p.y, -0.05), at(p.x, p.y, 0.05)]), ball: 0.048,
      body: [{ points: band.flatMap((p) => [-0.066, -0.033, 0, 0.033, 0.066].map((z) => at(p.x, p.y, z))), thin: 0.036 }],
    },
    {
      object: hoop, wide: [0.08, 0.5], tall: [0.38, 0.6], turn: [0.1, -0.7, -0.35],
      balls: [...arc(0.33, 0, TAU, 26, true), at(0, 0.42), at(0, 0.5)], ball: 0.036,
      body: [{ points: round, thin: 0.036 }, { points: Array.from({ length: 30 }, (_, i) => at(0, 0.32 + i * 0.0069)), thin: 0.012 }],
    },
    {
      object: charm, wide: [0.62, 0.44], tall: [0.06, 0.32], turn: [-0.42, 0.4, -0.16],
      balls: [...inHeart(0.21, 0.36), at(0, 0.24)], ball: 0.05,
      body: [
        { points: inHeart(0.21, 0.13).flatMap((p) => [-0.025, 0.025].map((z) => at(p.x, p.y, z))), thin: 0.03 },
        { points: arc(0.052, 0, TAU, 24, true).map((p) => at(p.x, p.y + 0.2)), thin: 0.015 },
      ],
    },
  ];
}

/** The links of a fine chain, each a long loop. */
export function links(count: number, gold: THREE.Material) {
  const mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(LINK, LINK * 0.24, 10, 24).scale(LONG.x, LONG.y, 1), gold, count);
  mesh.frustumCulled = false;
  return mesh;
}

/** The wire of one of those links, and half its thickness. */
export const LOOP = Array.from({ length: 28 }, (_, i) => at(Math.cos((i / 28) * TAU) * LINK * LONG.x, Math.sin((i / 28) * TAU) * LINK * LONG.y));
export const THIN = LINK * 0.24 * 1.15;
