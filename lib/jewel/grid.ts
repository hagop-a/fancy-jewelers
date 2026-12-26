import * as THREE from "three";
import { TAU } from "./math";

/**
 * A surface made of rings of points, for anything drawn out like wire: bands,
 * prongs, rails, chain. The points can be rewritten every frame, which is how
 * the band bends.
 */
export class Grid {
  readonly geometry = new THREE.BufferGeometry();
  readonly position: Float32Array;
  private readonly normal: Float32Array;

  constructor(
    readonly rings: number,
    readonly sides: number,
    readonly closed = false,
  ) {
    this.position = new Float32Array(rings * sides * 3);
    this.normal = new Float32Array(rings * sides * 3);
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.position, 3));
    this.geometry.setAttribute("normal", new THREE.BufferAttribute(this.normal, 3));
    const index: number[] = [];
    const last = closed ? rings : rings - 1;
    for (let i = 0; i < last; i++) {
      const next = (i + 1) % rings;
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        const a = i * sides + j;
        const b = next * sides + j;
        const c = next * sides + k;
        const d = i * sides + k;
        index.push(a, d, b, b, d, c);
      }
    }
    this.geometry.setIndex(index);
  }

  set(ring: number, side: number, x: number, y: number, z: number) {
    const o = (ring * this.sides + side) * 3;
    this.position[o] = x;
    this.position[o + 1] = y;
    this.position[o + 2] = z;
  }

  /** Recomputes smooth normals from neighbouring points. Call after moving points. */
  commit() {
    const { rings, sides, position: p, normal: n, closed } = this;
    for (let i = 0; i < rings; i++) {
      const before = closed ? (i - 1 + rings) % rings : Math.max(i - 1, 0);
      const after = closed ? (i + 1) % rings : Math.min(i + 1, rings - 1);
      for (let j = 0; j < sides; j++) {
        const l = (before * sides + j) * 3;
        const r = (after * sides + j) * 3;
        const d = (i * sides + ((j - 1 + sides) % sides)) * 3;
        const u = (i * sides + ((j + 1) % sides)) * 3;
        const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2];
        const bx = p[u] - p[d], by = p[u + 1] - p[d + 1], bz = p[u + 2] - p[d + 2];
        let nx = by * az - bz * ay;
        let ny = bz * ax - bx * az;
        let nz = bx * ay - by * ax;
        const length = Math.hypot(nx, ny, nz);
        const o = (i * sides + j) * 3;
        if (length < 1e-12) {
          // A ring pinched to a point, as at a rounded tip: face along the wire.
          nx = i < rings / 2 ? -ax : ax;
          ny = i < rings / 2 ? -ay : ay;
          nz = i < rings / 2 ? -az : az;
          const m = Math.hypot(nx, ny, nz) || 1;
          n[o] = nx / m;
          n[o + 1] = ny / m;
          n[o + 2] = nz / m;
        } else {
          n[o] = nx / length;
          n[o + 1] = ny / length;
          n[o + 2] = nz / length;
        }
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
  }
}

const tangent = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const lastSide = new THREE.Vector3();

/** Writes a round wire along `points` into a grid, carrying its frame so it never twists. */
export function writeWire(
  grid: Grid,
  points: THREE.Vector3[],
  radius: number | ((t: number) => number),
) {
  const { rings, sides, closed } = grid;
  lastSide.set(0, 0, 0);
  for (let i = 0; i < rings; i++) {
    const before = points[closed ? (i - 1 + rings) % rings : Math.max(i - 1, 0)];
    const after = points[closed ? (i + 1) % rings : Math.min(i + 1, rings - 1)];
    tangent.subVectors(after, before);
    if (tangent.lengthSq() < 1e-14) tangent.set(0, 1, 0);
    tangent.normalize();
    if (lastSide.lengthSq() === 0) {
      side.set(0, 0, 1);
      if (Math.abs(tangent.z) > 0.9) side.set(1, 0, 0);
    } else side.copy(lastSide);
    side.addScaledVector(tangent, -side.dot(tangent)).normalize();
    lastSide.copy(side);
    up.crossVectors(tangent, side);
    const t = i / (rings - 1);
    const r = typeof radius === "number" ? radius : radius(t);
    const c = points[i];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU;
      const cs = Math.cos(a) * r;
      const sn = Math.sin(a) * r;
      grid.set(i, j, c.x + side.x * cs + up.x * sn, c.y + side.y * cs + up.y * sn, c.z + side.z * cs + up.z * sn);
    }
  }
  grid.commit();
}

/** A finished wire mesh, for parts that do not move. */
export function wire(
  points: THREE.Vector3[],
  radius: number | ((t: number) => number),
  material: THREE.Material,
  options: { sides?: number; closed?: boolean } = {},
) {
  const grid = new Grid(points.length, options.sides ?? 14, options.closed);
  writeWire(grid, points, radius);
  return new THREE.Mesh(grid.geometry, material);
}

/** Tapers a radius to a rounded end over the last `length` fraction of a wire. */
export const roundedTip = (t: number, length: number) =>
  t < 1 - length ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((t - 1 + length) / length, 2)));
