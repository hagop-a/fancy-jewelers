import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createGemGeometry, createGemMaterial, type GemMaterial, type Samples } from "./gem";
import { roundedTip, wire } from "./grid";
import { TAU } from "./math";
import type { Gemstone } from "./gemstones";
import { createMetal, metalColor, type Glow } from "./studio";
import type { Metal } from "./metals";
import { cast, setStones, type CastOptions, type Shape, type StoneSpot } from "./relief";

/** Shared materials for one piece, so changing the alloy recolours everything at once. */
export class Palette {
  readonly metal: THREE.MeshStandardMaterial;
  readonly satin: THREE.MeshStandardMaterial;
  /** Chains and the loops they run through, which are never still hot from casting. */
  readonly links: THREE.MeshStandardMaterial;
  readonly setting: THREE.Color;
  readonly glow: Glow = { value: 0 };
  private melee: GemMaterial | null = null;

  constructor(
    metal: Metal,
    readonly samples: Samples,
    readonly stone: Gemstone = "diamond",
  ) {
    this.metal = createMetal(metal, { glow: this.glow });
    this.satin = createMetal(metal, { roughness: 0.3, glow: this.glow });
    this.links = createMetal(metal);
    this.setting = metalColor(metal);
  }

  /** Small stones: fewer bounces, since each covers only a few pixels. */
  get pave() {
    this.melee ??= createGemMaterial("melee", { bounces: 4, samples: this.samples, setting: this.setting, set: 0.6, kind: this.stone });
    return this.melee;
  }

  get gems() {
    return this.melee ? [this.melee] : [];
  }

  dispose() {
    this.metal.dispose();
    this.satin.dispose();
    this.links.dispose();
    this.melee?.dispose();
  }
}

const dummy = new THREE.Object3D();
const Y = new THREE.Vector3(0, 1, 0);

export type Placement = { position: THREE.Vector3; facing: THREE.Vector3; size: number; roll?: number };

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, places: Placement[]) {
  const mesh = new THREE.InstancedMesh(geometry, material, places.length);
  places.forEach(({ position, facing, size, roll }, i) => {
    dummy.position.copy(position);
    dummy.quaternion.setFromUnitVectors(Y, facing);
    if (roll) dummy.rotateY(roll);
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** `turns` says when each stone goes in, from 0 to 1. Left out, they go in the order given. */
export function stones(palette: Palette, places: Placement[], turns?: number[]) {
  const geometry = createGemGeometry("melee");
  const order = Float32Array.from(places, (_, i) => turns?.[i] ?? i / Math.max(1, places.length - 1));
  geometry.setAttribute("turn", new THREE.InstancedBufferAttribute(order, 1));
  return instanced(geometry, palette.pave, places);
}

/** A four-prong seat for a stone of radius 1 facing up. */
function seatGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const a = ((k + 0.5) / 4) * TAU;
    const c = Math.cos(a), s = Math.sin(a);
    const points = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      const y = -0.95 + t * 1.24;
      const reach = t < 0.8 ? 0.74 + 0.3 * (t / 0.8) : 1.04 - 0.24 * ((t - 0.8) / 0.2);
      return new THREE.Vector3(c * reach, y, s * reach);
    });
    parts.push(wire(points, (t) => 0.16 * roundedTip(t, 0.12), null!, { sides: 8 }).geometry);
  }
  const loop = (radius: number, y: number, thickness: number) => {
    const points = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * TAU;
      return new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius);
    });
    parts.push(wire(points, thickness, null!, { sides: 8, closed: true }).geometry);
  };
  loop(0.88, -0.42, 0.11);
  loop(0.76, -0.9, 0.12);
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** A ring of wire with four prongs, to hold one big stone of this radius that faces us. */
export function prongs(palette: Palette, r: number) {
  const thick = r / 0.215;
  const group = new THREE.Group();
  const round = Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos((i / 48) * TAU) * r * 0.8, Math.sin((i / 48) * TAU) * r * 0.8, 0));
  group.add(wire(round, 0.018 * thick, palette.metal, { sides: 10, closed: true }));
  for (let k = 0; k < 4; k++) {
    const a = ((k + 0.5) / 4) * TAU;
    const at = (out: number, z: number) => new THREE.Vector3(Math.cos(a) * r * out, Math.sin(a) * r * out, z * thick);
    group.add(wire([at(0.8, -0.02), at(0.97, 0.05), at(1, 0.1), at(0.9, 0.135)], (f) => 0.02 * thick * Math.sqrt(1 - Math.pow(f, 6)), palette.metal, { sides: 10 }));
  }
  return group;
}

/** A line of stones, each in its own seat, joined by short links. */
export function tennis(palette: Palette, places: Placement[], closed: boolean) {
  const group = new THREE.Group();
  const links: THREE.BufferGeometry[] = [];
  const last = closed ? places.length : places.length - 1;
  for (let i = 0; i < last; i++) {
    const a = places[i];
    const b = places[(i + 1) % places.length];
    const from = a.position.clone().addScaledVector(a.facing, -a.size * 0.66);
    const to = b.position.clone().addScaledVector(b.facing, -b.size * 0.66);
    links.push(wire([from, from.clone().lerp(to, 0.5), to], a.size * 0.24, null!, { sides: 8 }).geometry);
  }
  const joined = mergeGeometries(links);
  links.forEach((l) => l.dispose());
  group.add(instanced(seatGeometry(), palette.metal, places), new THREE.Mesh(joined, palette.metal), stones(palette, places));
  return group;
}

/** Even spacing along a curve, with room for closed loops to meet. */
export function along(curve: THREE.Curve<THREE.Vector3>, spacing: number, closed = false) {
  const length = curve.getLength();
  const count = Math.max(2, Math.round(length / spacing));
  return Array.from({ length: closed ? count : count + 1 }, (_, i) => ({
    point: curve.getPointAt(i / count),
    tangent: curve.getTangentAt(i / count).normalize(),
  }));
}

/** Rope chain: small round links stacked along two strands that twist together. */
export function rope(palette: Palette, curve: THREE.Curve<THREE.Vector3>, radius: number) {
  const link = new THREE.TorusGeometry(radius * 0.385, radius * 0.135, 7, 16);
  const steps = along(curve, radius * 0.125);
  const mesh = new THREE.InstancedMesh(link, palette.links, steps.length);
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const out = new THREE.Vector3();
  const around = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const strandWay = new THREE.Vector3();
  const pitch = radius * 3.9;
  const orbit = radius * 0.47;
  let walked = 0;
  steps.forEach(({ point, tangent }, i) => {
    if (i) walked += point.distanceTo(steps[i - 1].point);
    side.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
    if (side.lengthSq() < 0.01) side.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
    side.normalize();
    up.crossVectors(tangent, side);
    // Two strands, half a turn apart, winding round the line of the chain.
    const turn = (walked / pitch) * TAU + (i % 2 ? Math.PI : 0);
    out.copy(side).multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn));
    around.crossVectors(tangent, out);
    strandWay.copy(tangent).addScaledVector(around, (TAU * orbit) / pitch).normalize();
    // Links stack across the strand, leaning back a little as real ones do.
    strandWay.addScaledVector(tangent, 0.2).normalize();
    around.crossVectors(strandWay, out).normalize();
    out.crossVectors(around, strandWay).normalize();
    basis.makeBasis(out, around, strandWay);
    dummy.quaternion.setFromRotationMatrix(basis);
    dummy.position.copy(point).addScaledVector(out, orbit);
    dummy.scale.set(1, 1.12, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}

/** Fine cable chain: oval links, each a quarter turn from its neighbour. */
export function cable(palette: Palette, curve: THREE.Curve<THREE.Vector3>, size: number) {
  const link = new THREE.TorusGeometry(size, size * 0.22, 8, 22);
  link.scale(1.35, 0.92, 1);
  const steps = along(curve, size * 1.95);
  const mesh = new THREE.InstancedMesh(link, palette.links, steps.length);
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  steps.forEach(({ point, tangent }, i) => {
    side.set(0, 0, 1).addScaledVector(tangent, -tangent.z).normalize();
    up.crossVectors(side, tangent);
    basis.makeBasis(tangent, up, side);
    dummy.quaternion.setFromRotationMatrix(basis);
    dummy.rotateX((i % 2 ? 1 : 0) * (Math.PI / 2) + 0.35);
    dummy.position.copy(point);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}

/** Stones pressed into the face of a relief, with tiny beads holding them. */
export function pave(palette: Palette, spots: StoneSpot[], z: number, beads = true) {
  const group = new THREE.Group();
  const front = new THREE.Vector3(0, 0, 1);
  // They go in from left to right, not quite in step.
  const xs = spots.map((s) => s.x);
  const first = Math.min(...xs);
  const across = Math.max(...xs) - first || 1;
  group.add(
    stones(
      palette,
      spots.map(({ x, y, r }, i) => ({ position: new THREE.Vector3(x, y, z + r * 0.12), facing: front, size: r, roll: i * 0.7 })),
      spots.map(({ x }, i) => ((x - first) / across) * 0.84 + ((i * 0.618) % 1) * 0.16),
    ),
  );
  if (!beads || !spots.length) return group;

  const size = Math.max(...spots.map((s) => s.r)) * 2.3;
  const grid = new Map<string, number[]>();
  const key = (x: number, y: number) => `${Math.floor(x / size)},${Math.floor(y / size)}`;
  spots.forEach((s, i) => {
    const k = key(s.x, s.y);
    const bucket = grid.get(k);
    if (bucket) bucket.push(i);
    else grid.set(k, [i]);
  });
  const places: Placement[] = [];
  spots.forEach((s, i) => {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of grid.get(key(s.x + dx * size, s.y + dy * size)) ?? []) {
          if (j <= i) continue;
          const o = spots[j];
          const d = Math.hypot(o.x - s.x, o.y - s.y);
          const touch = s.r + o.r;
          if (d > touch * 1.14) continue;
          const mx = s.x + ((o.x - s.x) * s.r) / touch;
          const my = s.y + ((o.y - s.y) * s.r) / touch;
          const nx = -(o.y - s.y) / d;
          const ny = (o.x - s.x) / d;
          const off = Math.min(s.r, o.r) * 0.52;
          for (const sign of [-1, 1]) {
            places.push({
              position: new THREE.Vector3(mx + nx * off * sign, my + ny * off * sign, z + Math.min(s.r, o.r) * 0.2),
              facing: front,
              size: Math.min(s.r, o.r) * 0.23,
            });
          }
        }
      }
    }
  });
  if (places.length) group.add(instanced(new THREE.IcosahedronGeometry(1, 2), palette.metal, places));
  return group;
}

export type ReliefOptions = CastOptions & { z?: number; stones?: { radius: number; rim: number } };

/** One cast layer, with stones across its face if asked for. */
export function relief(palette: Palette, shape: Shape, o: ReliefOptions) {
  const group = new THREE.Group();
  const z = o.z ?? 0;
  const body = new THREE.Mesh(cast(shape, o), palette.metal);
  body.position.z = z;
  group.add(body);
  if (o.stones) {
    const spots = setStones(shape, { scale: o.scale, origin: o.origin, ...o.stones });
    group.add(pave(palette, spots, z + o.depth));
  }
  return group;
}
