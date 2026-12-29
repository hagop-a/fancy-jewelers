import * as THREE from "three";
import { createGemGeometry, createGemMaterial, type GemMaterial, type Samples } from "@/lib/jewel/gem";
import { lerp, smoother, span, TAU } from "@/lib/jewel/math";
import type { Metal } from "@/lib/jewel/metals";
import { Palette, type Placement } from "@/lib/jewel/parts";
import { metalColor } from "@/lib/jewel/studio";
import { chance } from "./scene";

/** Where a small diamond is in the opening: a wide, slowly turning swirl of them with three arms. */
export function galaxy(i: number, time: number, to: THREE.Vector3) {
  const far = Math.pow(chance(i, 1), 0.62);
  const arm = i % 3;
  const reach = 0.3 + far * 2.25;
  const spread = (chance(i, 2) - 0.5) * lerp(2.6, 0.75, far) * (0.4 + chance(i, 3));
  const angle = (arm / 3) * TAU + reach * 1.5 + spread - time * (0.16 / (0.45 + far));
  return to.set(Math.cos(angle) * reach, (chance(i, 4) - 0.5) * 0.34 * (1.2 - far), Math.sin(angle) * reach);
}

const MIDDLE = { x: 0, y: 0 };
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

/** Somewhere the small diamonds can be. */
export type Perch = {
  /** Fills in where one of them goes and how it is turned, in the world, and says how big it is. */
  place(i: number, at: THREE.Vector3, turn: THREE.Quaternion): number;
  /** Whether it is held still there. Loose ones tumble, and keep out from behind the words. */
  holds?(i: number): boolean;
};

/** The swirl of diamonds over the headline, and everywhere they go after it. */
export class Flock {
  readonly count = window.innerWidth < 900 ? 860 : 1180;
  readonly small: THREE.InstancedMesh<THREE.BufferGeometry, GemMaterial>;
  /** The big one in the middle. */
  readonly big: THREE.Mesh<THREE.BufferGeometry, GemMaterial>;
  /** How the swirl lies, and how big the big one is in the middle of it. */
  readonly bed = new THREE.Group();
  heart = 0.52;
  private readonly palette: Palette;
  private readonly target = new THREE.Color();
  private time = 0;
  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), axis: new THREE.Vector3(), one: new THREE.Vector3(),
    qa: new THREE.Quaternion(), qb: new THREE.Quaternion(), q: new THREE.Quaternion(), m: new THREE.Matrix4(),
  };

  constructor(samples: Samples) {
    this.palette = new Palette("yellow", samples);
    const geometry = createGemGeometry("melee");
    geometry.setAttribute("turn", new THREE.InstancedBufferAttribute(new Float32Array(this.count), 1));
    this.small = new THREE.InstancedMesh(geometry, this.palette.pave, this.count);
    this.small.frustumCulled = false;
    this.big = new THREE.Mesh(createGemGeometry("round"), createGemMaterial("round", { samples, setting: metalColor("yellow"), set: 0 }));
    this.big.frustumCulled = false;
  }

  /** The swirl itself, lying back over the headline. */
  readonly swirl: Perch = {
    place: (i, at, turn) => {
      galaxy(i, this.time, at).applyMatrix4(this.bed.matrixWorld);
      turn.setFromAxisAngle(X, 1.1);
      return lerp(0.024, 0.07, Math.pow(chance(i, 5), 2.6)) * this.bed.scale.x;
    },
  };

  /**
   * Lays the swirl out round a place in the world, as it is at the top of the page. `tall` is 0 on a computer and 1 on a phone.
   * `low` is 1 on a phone held sideways, where there is only a little room between the menu and the headline.
   */
  lie(at: THREE.Vector3, tall: number, nod: number, yaw: number, time: number, low = 0) {
    const { bed } = this;
    this.time = time;
    bed.position.copy(at);
    bed.rotation.set(lerp(0.36, 0.62, tall) + nod, yaw, lerp(0.16, 0.36, tall));
    bed.scale.setScalar(lerp(0.98, 0.56, tall) * (1 - 0.38 * low));
    this.heart = lerp(0.52, 0.36, tall) * (1 - 0.38 * low);
    bed.updateMatrixWorld(true);
  }

  /**
   * Takes every small diamond from one place to another. They don't all go at once: `stagger` is how much of the move is taken
   * up by the last ones waiting. On the way they swing round `about`, as a flock does. `clear` keeps loose ones out from behind the words.
   * `times` says instead when each of them sets off and when it lands, two numbers for each, on the same scale as `move`.
   */
  fly(
    from: Perch,
    to: Perch,
    move: number,
    o: { swing?: number; wide?: number; lift?: number; stagger?: number; about?: { x: number; y: number }; clear?: (at: THREE.Vector3) => number; times?: Float32Array } = {},
  ) {
    const { s, small, count, time } = this;
    const { swing = 0.55, wide = 0.12, lift = 1.3, stagger = 0.42, about = MIDDLE, clear, times } = o;
    for (let i = 0; i < count; i++) {
      const late = chance(i, 9) * stagger;
      const e = smoother(times ? span(move, times[i * 2], times[i * 2 + 1]) : span(move, late, late + 1 - stagger));
      const flying = Math.sin(e * Math.PI);
      let size: number;
      if (e >= 1) size = to.place(i, s.a, s.qa);
      else {
        size = from.place(i, s.a, s.qa);
        if (e > 0) {
          size = lerp(size, to.place(i, s.b, s.qb), e);
          s.a.lerp(s.b, e);
          s.qa.slerp(s.qb, e);
          const round = flying * (swing + 0.5 * chance(i, 21));
          const c = Math.cos(round), n = Math.sin(round);
          const dx = s.a.x - about.x, dy = s.a.y - about.y;
          const x = dx * c - dy * n, y = dx * n + dy * c;
          const out = 1 + flying * (wide + 0.3 * chance(i, 22));
          s.a.set(about.x + x * out, about.y + y * out, s.a.z + flying * (chance(i, 23) - 0.35) * lift);
        }
      }
      const held = (e >= 1 && to.holds?.(i)) || (e <= 0 && from.holds?.(i));
      if (!held) {
        s.axis.set(chance(i, 31) - 0.5, chance(i, 32) - 0.5, chance(i, 33) - 0.5).normalize();
        // Coming to a place that will hold it, it stops tumbling.
        const loose = to.holds?.(i) ? 1 - e : from.holds?.(i) ? e : 1;
        s.qa.multiply(s.q.setFromAxisAngle(s.axis, loose * (time * (0.4 + chance(i, 34)) + flying * 5 + i)));
        if (clear) size *= clear(s.a);
      }
      small.setMatrixAt(i, s.m.compose(s.a, s.qa, s.one.setScalar(Math.max(size, 1e-5))));
    }
    small.instanceMatrix.needsUpdate = true;
  }

  /** Where the big one is, how it is turned and how big it is. */
  hold(at: THREE.Vector3, turn: THREE.Quaternion, size: number) {
    this.big.position.copy(at);
    this.big.quaternion.copy(turn);
    this.big.scale.setScalar(Math.max(size, 1e-5));
  }

  /** The way the big one lies in the middle of the swirl, turning slowly. */
  face(spin: number, to: THREE.Quaternion) {
    return to.setFromAxisAngle(X, 0.62).multiply(this.s.q.setFromAxisAngle(Y, spin));
  }

  /** How the stones are lit: `tilt` swings the lights round to the front, for things that face us, and `dark` turns them down. */
  light(tilt: number, dark: number, set = 0.45) {
    for (const gem of [this.small.material, this.big.material]) {
      gem.uniforms.uTilt.value = tilt;
      gem.uniforms.uDark.value = dark;
    }
    this.small.material.uniforms.uSet.value = set;
  }

  /** Eases the gold they reflect toward another alloy. */
  recolor(metal: Metal, amount: number) {
    this.target.copy(metalColor(metal));
    this.palette.setting.lerp(this.target, amount);
    this.big.material.uniforms.uSetting.value.lerp(this.target, amount);
  }

  dispose() {
    this.palette.dispose();
  }
}

/**
 * The places in a finished piece, given out to diamonds that are already round that side of it, so they stream in instead of
 * scrambling. The ones left over go to `rest`.
 */
export class Setting implements Perch {
  /** Set it for a piece whose places move about, such as petals that open, so that the stones turn with them. */
  live = false;
  private readonly slots: Int16Array;
  private readonly turns: THREE.Quaternion[];

  constructor(
    readonly spots: readonly Placement[],
    private readonly piece: THREE.Object3D,
    private readonly rest: Perch,
    count: number,
    /** The angle each diamond comes from. Or, for each of them, which place it gets, or -1. */
    from: ((i: number) => number) | Int16Array,
    /** Only the first of them are used, if there are fewer places than this. Another piece then has mostly the same ones in it. */
    pool = count,
  ) {
    this.slots = from instanceof Int16Array ? from : this.give(count, from, pool);
    this.turns = spots.map(({ facing, roll }) => {
      const q = new THREE.Quaternion().setFromUnitVectors(Y, facing);
      return roll ? q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, roll)) : q;
    });
  }

  private give(count: number, from: (i: number) => number, pool: number) {
    const { spots } = this;
    const slots = new Int16Array(count).fill(-1);
    const middle = new THREE.Vector3();
    for (const spot of spots) middle.addScaledVector(spot.position, 1 / Math.max(1, spots.length));
    const share = Math.max(1, pool / Math.max(1, spots.length));
    const waiting = Array.from({ length: Math.min(count, pool) }, (_, i) => ({ i, angle: turn(from(i)) + (chance(i, 41) - 0.5) * 0.8 })).sort((a, b) => a.angle - b.angle);
    const places = spots
      .map(({ position }, j) => ({ j, angle: turn(Math.atan2(position.y - middle.y, position.x - middle.x)) + (chance(j, 42) - 0.5) * 0.5 }))
      .sort((a, b) => a.angle - b.angle);
    places.forEach(({ j }, n) => {
      if (n < waiting.length) slots[waiting[Math.min(waiting.length - 1, Math.floor((n + 0.5) * share))].i] = j;
    });
    return slots;
  }

  place(i: number, at: THREE.Vector3, turned: THREE.Quaternion) {
    const slot = this.slots[i];
    if (slot < 0) return this.rest.place(i, at, turned);
    const { piece, spots, turns } = this;
    at.copy(spots[slot].position).applyMatrix4(piece.matrixWorld);
    if (this.live) turns[slot].setFromUnitVectors(Y, spots[slot].facing);
    turned.setFromRotationMatrix(this.m.extractRotation(piece.matrixWorld)).multiply(turns[slot]);
    return spots[slot].size * this.m.copy(piece.matrixWorld).getMaxScaleOnAxis();
  }
  private readonly m = new THREE.Matrix4();

  holds(i: number) {
    return this.slots[i] >= 0;
  }

  /** Which place it has, or -1. */
  slot(i: number) {
    return this.slots[i];
  }
}

/** Takes the small stones out of a piece and says where they were, so that loose ones can come and fill the places. */
export function takeStones(object: THREE.Object3D): Placement[] {
  object.updateMatrixWorld(true);
  const back = object.matrixWorld.clone().invert();
  const at = new THREE.Matrix4();
  const taken: THREE.InstancedMesh[] = [];
  object.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && o.geometry.getAttribute("turn")) taken.push(o);
  });
  const spots: Placement[] = [];
  for (const mesh of taken) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, at);
      at.premultiply(mesh.matrixWorld).premultiply(back);
      spots.push({
        position: new THREE.Vector3().setFromMatrixPosition(at),
        facing: new THREE.Vector3(0, 0, 1),
        size: new THREE.Vector3().setFromMatrixScale(at).x,
        roll: i * 0.7,
      });
    }
    mesh.parent!.remove(mesh);
    mesh.geometry.dispose();
    mesh.dispose();
  }
  return spots;
}

/** An angle from 0 to a whole turn. */
const turn = (angle: number) => ((angle % TAU) + TAU) % TAU;
