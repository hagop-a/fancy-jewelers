import * as THREE from "three";
import { stone, type StoneShape, type Vec3 } from "./cuts";
import { createCuttingMaterial, type CuttingMaterial, type Samples } from "./gem";
import { smooth, span, TAU } from "./math";

/** The crystal's own eight faces. The most facets any finished stone has is 89. */
const CRYSTAL_FACES = 8;
export const MOST_PLANES = 89 + CRYSTAL_FACES;

/** How much longer a crystal is than it is wide, before any of it is cut. */
const TALL = 1.06;

/** When the crystal is sawn, as a share of the whole job. */
export const SAWN = 0.12;

type Job = { from: number; to: number; at: number; done: number };
const share = (job: Job, t: number) => (job.done > job.at ? span(t, job.at, job.done) : t >= job.at ? 1 : 0);

/** Where each kind of facet falls in the job. Cutters block out the big faces first, then the small ones. */
const STAGES: Record<string, [number, number]> = {
  girdle: [0.15, 0.36],
  "pavilion 0": [0.36, 0.56],
  "crown 0": [0.54, 0.72],
  later: [0.7, 1],
};

/**
 * A diamond at any point between rough crystal and finished stone.
 *
 * A finished stone is a list of planes. Cutting is those same planes arriving: each
 * starts out just touching the crystal and is ground inward to where it belongs, so
 * every stage in between is a real solid with real refraction.
 */
export class CutStone {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, CuttingMaterial>;
  /** Half the crystal's height, where half the finished stone's width is 1. */
  crystal = 0;
  /** Height of the flat top once the crystal has been sawn. */
  table = 0;
  /** How far the solid reaches from its middle right now. */
  reach = 1;
  /** The facet being worked on, for throwing dust off it. */
  readonly working = new THREE.Vector3();

  private jobs: Job[] = [];
  private normals: Vec3[] = [];
  private readonly distance = new Float64Array(MOST_PLANES);
  private count = 0;
  private finished = 0;
  private last = -1;
  private readonly position = new Float32Array(MOST_PLANES * 6 * 3 * 3);
  private readonly normal = new Float32Array(MOST_PLANES * 6 * 3 * 3);
  private readonly work = new Float32Array(MOST_PLANES * 6 * 3 * 2);
  /** Two buffers of polygon corners, swapped on every trim. */
  private corners: [Float64Array, Float64Array] = [new Float64Array(192), new Float64Array(192)];

  constructor(shape: StoneShape, options: { samples: Samples; bounces?: number; instances?: number }) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(this.normal, 3));
    geometry.setAttribute("work", new THREE.BufferAttribute(this.work, 2));
    const material = createCuttingMaterial(MOST_PLANES, options);
    this.mesh = options.instances
      ? new THREE.InstancedMesh(geometry, material, options.instances)
      : new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.setShape(shape);
  }

  setShape(shape: StoneShape) {
    const { planes, faces, crown, halfLength } = stone(shape);
    const points = faces.flat();
    const support = (n: Vec3) => {
      let best = -Infinity;
      for (const p of points) best = Math.max(best, n[0] * p[0] + n[1] * p[1] + n[2] * p[2]);
      return best;
    };

    // The smallest eight-sided crystal this stone could have come out of.
    const long = Math.sqrt(halfLength);
    const l = Math.hypot(1, 1 / TALL, 1 / long);
    const slope: Vec3 = [1 / l, 1 / TALL / l, 1 / long / l];
    let reach = 0;
    const own: Vec3[] = [];
    for (let i = 0; i < CRYSTAL_FACES; i++) {
      const n: Vec3 = [i & 1 ? slope[0] : -slope[0], i & 2 ? slope[1] : -slope[1], i & 4 ? slope[2] : -slope[2]];
      own.push(n);
      reach = Math.max(reach, support(n));
    }
    reach *= 1.02;
    const tip: Vec3 = [reach / slope[0], reach / slope[1], reach / slope[2]];
    this.crystal = tip[1];
    this.table = crown;

    this.normals = [...planes.map((p) => p.n), ...own];
    this.finished = planes.length;
    this.count = this.normals.length;

    const turn = (n: Vec3) => (Math.atan2(n[2], n[0]) + TAU) % TAU;
    const groups = new Map<string, number[]>();
    planes.forEach((p, i) => {
      const name = p.kind === "girdle" ? "girdle" : p.rank ? "later" : `${p.kind} 0`;
      groups.set(name, [...(groups.get(name) ?? []), i]);
    });
    this.jobs = new Array(this.count);
    planes.forEach((p, i) => {
      // An octahedron reaches furthest at whichever of its six corners points that way.
      const from = Math.max(Math.abs(p.n[0]) * tip[0], Math.abs(p.n[1]) * tip[1], Math.abs(p.n[2]) * tip[2]);
      this.jobs[i] = { from, to: p.d, at: SAWN, done: SAWN };
    });
    for (const [name, [start, end]] of Object.entries(STAGES)) {
      const group = (groups.get(name) ?? []).sort((a, b) => turn(planes[a].n) - turn(planes[b].n));
      const each = (end - start) / (group.length / 2.6 + 1);
      group.forEach((i, k) => {
        const at = start + (k / Math.max(1, group.length - 1)) * (end - start - each);
        this.jobs[i].at = at;
        this.jobs[i].done = at + each;
      });
    }
    for (let i = this.finished; i < this.count; i++) this.jobs[i] = { from: reach, to: reach, at: 2, done: 2 };

    const { uPlanes, uCount, uClear } = this.mesh.material.uniforms;
    uCount.value = this.count;
    uClear.value = this.finished;
    this.normals.forEach((n, i) => uPlanes.value[i].set(n[0], n[1], n[2], this.jobs[i].from));
    this.last = -1;
    this.cut(1);
  }

  /** Which way round the stone the work has got to, so it can be turned to face us. */
  static facing(t: number) {
    let turns = 0;
    for (const [start, end] of Object.values(STAGES)) turns += span(t, start, end);
    return turns * TAU;
  }

  /** Shapes the stone. 0 is the crystal as it came out of the ground, 1 is finished. */
  cut(t: number) {
    if (Math.abs(t - this.last) < 1e-5) return;
    this.last = t;
    const planes = this.mesh.material.uniforms.uPlanes.value;
    let active = -1;
    for (let i = 0; i < this.count; i++) {
      const job = this.jobs[i];
      const through = smooth(share(job, t));
      this.distance[i] = job.from + (job.to - job.from) * through;
      planes[i].w = this.distance[i];
      if (through > 0.02 && through < 0.98) active = i;
    }

    let vertex = 0;
    let furthest = 0;
    this.working.set(0, 0, 0);
    for (let i = 0; i < this.count; i++) {
      const job = this.jobs[i];
      const crystal = i >= this.finished;
      if (!crystal && this.distance[i] >= job.from - 1e-9) continue;
      const sides = this.face(i);
      if (sides < 3) continue;
      const p = this.corners[0];
      const n = this.normals[i];
      // A face is dull until its last pass on the wheel, and flashes as it comes off.
      const through = crystal ? 0 : share(job, t);
      for (let k = 0; k < sides; k++) furthest = Math.max(furthest, Math.hypot(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]));
      const rough = 1 - smooth(span(through, 0.55, 1));
      const fresh = smooth(span(through, 0.6, 1)) * (1 - smooth(span(t, job.done, job.done + 0.03)));
      if (i === active) {
        for (let k = 0; k < sides; k++) this.working.set(this.working.x + p[k * 3], this.working.y + p[k * 3 + 1], this.working.z + p[k * 3 + 2]);
        this.working.divideScalar(sides);
      }
      for (let k = 1; k < sides - 1; k++) {
        for (const corner of [0, k, k + 1]) {
          const o = vertex * 3;
          this.position[o] = p[corner * 3];
          this.position[o + 1] = p[corner * 3 + 1];
          this.position[o + 2] = p[corner * 3 + 2];
          this.normal[o] = n[0];
          this.normal[o + 1] = n[1];
          this.normal[o + 2] = n[2];
          this.work[vertex * 2] = rough;
          this.work[vertex * 2 + 1] = fresh;
          vertex++;
        }
      }
    }
    this.reach = furthest;
    const { geometry } = this.mesh;
    geometry.setDrawRange(0, vertex);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
    geometry.attributes.work.needsUpdate = true;
  }

  /** The polygon where plane `index` meets the solid, left in `corners[0]`. Returns how many corners it has. */
  private face(index: number) {
    const n = this.normals[index];
    const d = this.distance[index];
    // Two directions lying in the plane.
    let ux: number, uy: number, uz: number;
    if (Math.abs(n[1]) > 0.9) [ux, uy, uz] = [0, n[2], -n[1]];
    else [ux, uy, uz] = [-n[2], 0, n[0]];
    const l = Math.hypot(ux, uy, uz);
    ux /= l;
    uy /= l;
    uz /= l;
    const vx = n[1] * uz - n[2] * uy;
    const vy = n[2] * ux - n[0] * uz;
    const vz = n[0] * uy - n[1] * ux;
    let [from, to] = this.corners;
    let count = 4;
    const square = [-6, -6, 6, -6, 6, 6, -6, 6];
    for (let k = 0; k < 4; k++) {
      const a = square[k * 2];
      const b = square[k * 2 + 1];
      from[k * 3] = n[0] * d + ux * a + vx * b;
      from[k * 3 + 1] = n[1] * d + uy * a + vy * b;
      from[k * 3 + 2] = n[2] * d + uz * a + vz * b;
    }

    for (let j = 0; j < this.count && count >= 3; j++) {
      if (j === index) continue;
      // A facet not started yet touches the crystal at a corner and trims nothing.
      if (j < this.finished && this.distance[j] >= this.jobs[j].from - 1e-9) continue;
      const m = this.normals[j];
      const e = this.distance[j];
      let outside = false;
      for (let k = 0; k < count; k++) {
        const o = k * 3;
        if (m[0] * from[o] + m[1] * from[o + 1] + m[2] * from[o + 2] - e > 1e-7) {
          outside = true;
          break;
        }
      }
      if (!outside) continue;
      let next = 0;
      for (let k = 0; k < count; k++) {
        const a = k * 3;
        const b = ((k + 1) % count) * 3;
        const da = m[0] * from[a] + m[1] * from[a + 1] + m[2] * from[a + 2] - e;
        const db = m[0] * from[b] + m[1] * from[b + 1] + m[2] * from[b + 2] - e;
        if (da <= 1e-7) {
          to[next * 3] = from[a];
          to[next * 3 + 1] = from[a + 1];
          to[next * 3 + 2] = from[a + 2];
          next++;
        }
        if ((da < -1e-7 && db > 1e-7) || (da > 1e-7 && db < -1e-7)) {
          const t = da / (da - db);
          to[next * 3] = from[a] + (from[b] - from[a]) * t;
          to[next * 3 + 1] = from[a + 1] + (from[b + 1] - from[a + 1]) * t;
          to[next * 3 + 2] = from[a + 2] + (from[b + 2] - from[a + 2]) * t;
          next++;
        }
      }
      [from, to] = [to, from];
      count = next;
    }
    this.corners = [from, to];
    return count;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    if (this.mesh instanceof THREE.InstancedMesh) this.mesh.dispose();
  }
}

/** The point sawn off the top of a crystal, as its own small solid. */
export function sawnTip(cut: CutStone) {
  const geometry = new THREE.BufferGeometry();
  const planes = cut.mesh.material.uniforms.uPlanes.value;
  const count = cut.mesh.material.uniforms.uCount.value;
  const clear = cut.mesh.material.uniforms.uClear.value;
  const upper = planes.slice(clear, count).filter((p) => p.y > 0);
  const [nx, ny, nz, d] = [Math.abs(upper[0].x), upper[0].y, Math.abs(upper[0].z), upper[0].w];
  const top = d / ny;
  const x = (d - ny * cut.table) / nx;
  const z = (d - ny * cut.table) / nz;
  const apex: Vec3 = [0, top, 0];
  const base: Vec3[] = [[x, cut.table, 0], [0, cut.table, z], [-x, cut.table, 0], [0, cut.table, -z]];
  const positions: number[] = [];
  const normals: number[] = [];
  const work: number[] = [];
  const add = (corners: Vec3[], n: Vec3, rough: number) => {
    for (const p of corners) {
      positions.push(...p);
      normals.push(...n);
      work.push(rough, 0);
    }
  };
  base.forEach((a, i) => {
    const b = base[(i + 1) % 4];
    add([apex, b, a], [Math.sign(a[0] + b[0]) * nx, ny, Math.sign(a[2] + b[2]) * nz], 1);
  });
  add([base[0], base[1], base[2]], [0, -1, 0], 0.4);
  add([base[0], base[2], base[3]], [0, -1, 0], 0.4);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("work", new THREE.Float32BufferAttribute(work, 2));
  return {
    geometry,
    planes: [new THREE.Vector4(0, -1, 0, -cut.table), ...upper.map((p) => p.clone())],
  };
}
