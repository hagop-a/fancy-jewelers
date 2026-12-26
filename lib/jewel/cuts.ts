/**
 * Diamond cuts, described the way a cutter would: as a set of flat facets.
 *
 * Every stone is a convex solid, so it can be stored as a list of planes. The
 * same list builds the mesh, drives the ray tracing in the gem shader, and draws
 * the flat facet diagrams on the page. No WebGL here, so it also runs on the server.
 *
 * Units: half the stone's width is 1. x is width, z is length, y is up.
 */
import { TAU } from "./math.ts";

export type Vec3 = [number, number, number];
/** What a facet is for, which is also when a cutter gets to it. */
export type FacetKind = "table" | "girdle" | "crown" | "pavilion";
/** Points inside the stone satisfy n·p <= d. Rank 0 facets are cut before rank 1, and so on. */
export type Plane = { n: Vec3; d: number; kind: FacetKind; rank: number };
export type Point2 = [number, number];

export const CUTS = ["round", "oval", "cushion", "pear", "marquise", "emerald"] as const;
export type Cut = (typeof CUTS)[number];
/** `melee` is the small, simply faceted stone used for pavé. */
export type StoneShape = Cut | "melee";

export type Stone = {
  outline: Point2[];
  planes: Plane[];
  faces: Vec3[][];
  /** Height from girdle to table, and from girdle to culet. */
  crown: number;
  pavilion: number;
  /** Half the stone's length, where half its width is 1. */
  halfLength: number;
};

const rad = (deg: number) => (deg * Math.PI) / 180;

function superellipse(a: number, b: number, n: number): Point2[] {
  const points: Point2[] = [];
  for (let i = 0; i < 720; i++) {
    const t = (i / 720) * TAU;
    const c = Math.cos(t);
    const s = Math.sin(t);
    points.push([
      a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n),
      b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n),
    ]);
  }
  return points;
}

/** An arc that leaves (1, 0) heading straight along z and meets the axis at `tip`. */
function sideArc(tip: number, steps: number): Point2[] {
  const r = (1 + tip * tip) / 2;
  const end = Math.asin(tip / r);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * end;
    return [1 - r + r * Math.cos(a), r * Math.sin(a)] as Point2;
  });
}

function pearOutline(tip: number): Point2[] {
  const points: Point2[] = [];
  for (let i = 0; i <= 240; i++) {
    const t = Math.PI + (i / 240) * Math.PI;
    points.push([Math.cos(t), Math.sin(t)]);
  }
  const side = sideArc(tip, 160);
  points.push(...side.slice(1));
  points.push(...side.slice(0, -1).reverse().map(([x, z]) => [-x, z] as Point2));
  return points;
}

function marquiseOutline(tip: number): Point2[] {
  const side = sideArc(tip, 160);
  const right = [...side.slice(1).reverse().map(([x, z]) => [x, -z] as Point2), ...side];
  return [...right, ...right.slice(1, -1).reverse().map(([x, z]) => [-x, z] as Point2)];
}

/** How far the outline reaches in direction `phi`. */
function reach(outline: Point2[], phi: number) {
  const mx = Math.cos(phi);
  const mz = Math.sin(phi);
  let best = -Infinity;
  for (const [x, z] of outline) best = Math.max(best, x * mx + z * mz);
  return best;
}

/** The outline point furthest in direction `phi`: where a prong would touch. */
export function outlinePoint(outline: Point2[], phi: number): Point2 {
  const mx = Math.cos(phi);
  const mz = Math.sin(phi);
  let best = -Infinity;
  let sum: Point2 = [0, 0];
  let count = 0;
  for (const [x, z] of outline) {
    const d = x * mx + z * mz;
    if (d > best + 1e-6) {
      best = d;
      sum = [x, z];
      count = 1;
    } else if (d > best - 1e-6) {
      sum = [sum[0] + x, sum[1] + z];
      count++;
    }
  }
  return [sum[0] / count, sum[1] / count];
}

const tablePlane = (y: number): Plane => ({ n: [0, 1, 0], d: y, kind: "table", rank: 0 });
const girdlePlane = (phi: number, d: number): Plane => ({
  n: [Math.cos(phi), 0, Math.sin(phi)],
  d,
  kind: "girdle",
  rank: 0,
});

function crownPlane(phi: number, tan: number, at: number, y: number, rank: number): Plane {
  const a = Math.atan(tan);
  const s = Math.sin(a);
  const c = Math.cos(a);
  return { n: [Math.cos(phi) * s, c, Math.sin(phi) * s], d: s * at + c * y, kind: "crown", rank };
}

function pavilionPlane(phi: number, tan: number, at: number, y: number, rank: number): Plane {
  const a = Math.atan(tan);
  const s = Math.sin(a);
  const c = Math.cos(a);
  return { n: [Math.cos(phi) * s, -c, Math.sin(phi) * s], d: s * at - c * y, kind: "pavilion", rank };
}

type BrilliantOptions = {
  table: number;
  crown: number;
  pavilion: number;
  girdle: number;
  girdleFacets: number;
  /** Small stones skip the star and half facets. */
  simple?: boolean;
};

function brilliant(outline: Point2[], o: BrilliantOptions): Plane[] {
  const step = TAU / 8;
  const top = o.girdle / 2;
  const planes: Plane[] = [tablePlane(top + o.crown)];
  const crownTan = (h: number) => o.crown / (h * (1 - o.table));

  for (let k = 0; k < 8; k++) {
    const main = k * step;
    const h = reach(outline, main);
    planes.push(crownPlane(main, crownTan(h), h, top, 0));
    planes.push(pavilionPlane(main, o.pavilion / h, h, -top, 0));

    if (o.simple) continue;

    const star = main + step / 2;
    const hs = reach(outline, star);
    planes.push(crownPlane(star, 0.59 * crownTan(hs), o.table * hs * Math.cos(step / 2), top + o.crown, 1));

    for (const side of [-1, 1]) {
      const half = main + (side * step) / 4;
      const hh = reach(outline, half);
      planes.push(crownPlane(half, 1.18 * crownTan(hh), hh, top, 1));
      planes.push(pavilionPlane(half, (1.019 * o.pavilion) / hh, hh, -top, 1));
    }
  }
  for (let k = 0; k < o.girdleFacets; k++) {
    const phi = ((k + 0.5) / o.girdleFacets) * TAU;
    planes.push(girdlePlane(phi, reach(outline, phi)));
  }
  return planes;
}

const EMERALD = { length: 1.38, corner: 0.34 };

function emeraldOutline(): Point2[] {
  const { length: l, corner: c } = EMERALD;
  return [
    [1, -(l - c)], [1, l - c], [1 - c, l], [-(1 - c), l],
    [-1, l - c], [-1, -(l - c)], [-(1 - c), -l], [1 - c, -l],
  ];
}

function stepCut(outline: Point2[], girdle: number): Plane[] {
  const crown = [[1.0, 0.11], [0.72, 0.11], [0.5, 0.09]];
  const pavilion = [[1.4, 0.28], [1.0, 0.3], [0.76, 1]];
  const top = girdle / 2;
  const planes: Plane[] = [tablePlane(top + crown.reduce((s, [, h]) => s + h, 0))];
  for (let k = 0; k < 8; k++) {
    const phi = (k * TAU) / 8;
    const h = reach(outline, phi);
    planes.push(girdlePlane(phi, h));
    let inset = 0;
    let y = top;
    crown.forEach(([tan, rise], tier) => {
      planes.push(crownPlane(phi, tan, h - inset, y, tier));
      inset += rise / tan;
      y += rise;
    });
    inset = 0;
    y = -top;
    pavilion.forEach(([tan, drop], tier) => {
      planes.push(pavilionPlane(phi, tan, h - inset, y, tier));
      inset += drop / tan;
      y -= drop;
    });
  }
  return planes;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The polygon where a plane meets the solid: start huge, trim by every other plane. */
function cutFace(planes: Plane[], index: number): Vec3[] {
  const { n, d } = planes[index];
  const u = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
  const v = cross(n, u);
  const at = (a: number, b: number): Vec3 => [
    n[0] * d + (u[0] * a + v[0] * b) * 8,
    n[1] * d + (u[1] * a + v[1] * b) * 8,
    n[2] * d + (u[2] * a + v[2] * b) * 8,
  ];
  let poly: Vec3[] = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];

  for (let j = 0; j < planes.length && poly.length; j++) {
    if (j === index) continue;
    const p = planes[j];
    const next: Vec3[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const da = dot(p.n, a) - p.d;
      const db = dot(p.n, b) - p.d;
      if (da <= 1e-7) next.push(a);
      if ((da < -1e-7 && db > 1e-7) || (da > 1e-7 && db < -1e-7)) {
        const t = da / (da - db);
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      }
    }
    poly = next;
  }
  return poly.filter((p, i) => {
    const q = poly[(i + 1) % poly.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-5;
  });
}

function area(poly: Vec3[]) {
  let s: Vec3 = [0, 0, 0];
  for (let i = 1; i < poly.length - 1; i++) {
    const a: Vec3 = [poly[i][0] - poly[0][0], poly[i][1] - poly[0][1], poly[i][2] - poly[0][2]];
    const b: Vec3 = [poly[i + 1][0] - poly[0][0], poly[i + 1][1] - poly[0][1], poly[i + 1][2] - poly[0][2]];
    const c = cross(a, b);
    s = [s[0] + c[0], s[1] + c[1], s[2] + c[2]];
  }
  return Math.hypot(...s) / 2;
}

function describe(shape: StoneShape): { outline: Point2[]; planes: Plane[] } {
  const standard = { table: 0.56, crown: 0.302, pavilion: 0.861, girdle: 0.045, girdleFacets: 32 };
  switch (shape) {
    case "round": {
      const outline = superellipse(1, 1, 2);
      return { outline, planes: brilliant(outline, standard) };
    }
    case "melee": {
      const outline = superellipse(1, 1, 2);
      return { outline, planes: brilliant(outline, { ...standard, girdleFacets: 16, simple: true }) };
    }
    case "oval": {
      const outline = superellipse(1, 1.38, 2);
      return { outline, planes: brilliant(outline, { ...standard, pavilion: 0.88 }) };
    }
    case "cushion": {
      const outline = superellipse(1, 1.1, 3);
      return { outline, planes: brilliant(outline, { ...standard, pavilion: 0.9, crown: 0.32 }) };
    }
    case "pear": {
      const outline = pearOutline(1.85);
      return { outline, planes: brilliant(outline, { ...standard, pavilion: 0.86 }) };
    }
    case "marquise": {
      const outline = marquiseOutline(1.95);
      return { outline, planes: brilliant(outline, { ...standard, pavilion: 0.86 }) };
    }
    case "emerald": {
      const outline = emeraldOutline();
      return { outline, planes: stepCut(outline, 0.06) };
    }
  }
}

const cache = new Map<StoneShape, Stone>();

export function stone(shape: StoneShape): Stone {
  const known = cache.get(shape);
  if (known) return known;

  const { outline, planes: all } = describe(shape);
  const planes: Plane[] = [];
  const faces: Vec3[][] = [];
  all.forEach((plane, i) => {
    const face = cutFace(all, i);
    if (face.length < 3 || area(face) < 1e-5) return;
    planes.push(plane);
    faces.push(face);
  });
  const ys = faces.flat().map((p) => p[1]);
  const made: Stone = {
    outline,
    planes,
    faces,
    crown: Math.max(...ys),
    pavilion: -Math.min(...ys),
    halfLength: Math.max(...outline.map(([, z]) => Math.abs(z))),
  };
  cache.set(shape, made);
  return made;
}

/** Where a setter would put prongs, as directions around the stone in radians. */
export const PRONGS: Record<Cut, number[]> = {
  round: [30, 90, 150, 210, 270, 330].map(rad),
  oval: [48, 132, 228, 312].map(rad),
  cushion: [45, 135, 225, 315].map(rad),
  pear: [90, 12, 168, 238, 302].map(rad),
  marquise: [90, 270, 24, 156, 204, 336].map(rad),
  emerald: [45, 135, 225, 315].map(rad),
};

/** Facet lines seen from above, as SVG path data. Points are drawn with the tip up. */
export function facetDiagram(cut: Cut) {
  const { faces, planes, halfLength } = stone(cut);
  const show = (v: number) => String(Math.round(v * 1000) / 1000 + 0);
  const paths = faces
    .filter((_, i) => planes[i].n[1] > 0.05)
    .map((face) => `M${face.map(([x, , z]) => `${show(x)} ${show(-z)}`).join("L")}Z`);
  return { paths, halfLength };
}
