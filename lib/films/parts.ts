import * as THREE from "three";
import type { Cut } from "@/lib/jewel/cuts";
import { lerp, smooth, smoother, span, track } from "@/lib/jewel/math";
import type { Metal } from "@/lib/jewel/metals";
import { SoftShadow } from "@/lib/jewel/shadow";
import { studioTilt } from "@/lib/jewel/studio";
import { films } from ".";
import { BaseScene, samplesHere } from "./scene";
import { SetRing } from "./set-ring";

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const about = (axis: THREE.Vector3, angle: number) => new THREE.Quaternion().setFromAxisAngle(axis, angle);

type Slot = readonly [x: number, y: number];

/** One of the bigger parts. Everything about where it belongs is in the ring's own space. */
type Part = {
  mesh: THREE.Mesh;
  middle: THREE.Vector3;
  /** Turned to lie flat on the page, and how far its middle is off the page then. */
  flat: THREE.Quaternion;
  lift: number;
  /** Its place in one long row, and in a block for narrower spaces. */
  row: Slot;
  block: Slot;
  /** How far out it hangs before it goes home, and when it does. */
  apart: THREE.Vector3;
  home: readonly [from: number, to: number];
  order: number;
};

/** A tiny one: a stone, or a bead of gold. */
type Crumb = {
  mesh: THREE.InstancedMesh;
  index: number;
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  size: number;
  flat: THREE.Quaternion;
  lift: number;
  row: Slot;
  block: Slot;
  apart: THREE.Vector3;
  home: readonly [from: number, to: number];
  order: number;
};

/** How far above its seat the big stone hangs. */
const ABOVE = 1.12;
/** When the last of it goes home, apart from the big stone. */
const DONE = 0.745;
const SET = [0.775, 0.872] as const;

const HEIGHT = track([[0.05, 5.8], [0.15, 5], [0.2, 4.9], [0.3, 5.3], [0.4, 5.2], [0.54, 4.8], [0.62, 4.1], [0.74, 4], [0.82, 3.9], [0.92, 3.4], [1, 3.4]]);
const FOCUS = track([[0.15, 0], [0.3, 0.86], [0.4, 0.86], [0.54, 0.95], [0.62, 1.12], [0.74, 1.1], [0.82, 0.9], [0.92, 0.2], [1, 0.2]]);
const TURN = track([[0.18, -1.5], [0.3, -0.75], [0.42, -0.25], [0.52, 0.35], [0.6, 0.62], [0.72, -0.35], [0.84, -0.75], [0.95, -0.6], [1, -0.6]]);
const TIP = track([[0.18, 0.3], [0.3, 0.36], [0.5, 0.4], [0.62, 0.62], [0.72, 0.6], [0.84, 0.42], [1, 0.42]]);

/** Every piece of the ring in tidy rows, then hanging in the air, then going together. */
export class Parts extends BaseScene {
  protected readonly steps = films.parts.steps;
  private readonly holder = new THREE.Group();
  private readonly ring: SetRing;
  private parts: Part[] = [];
  private crumbs: Crumb[] = [];
  private madeFor: Cut | null = null;
  private together = false;
  private readonly guides: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly under: SoftShadow;
  private readonly behind: SoftShadow;
  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), look: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), held: new THREE.Quaternion(), m: new THREE.Matrix4(), n: new THREE.Matrix4(), back: new THREE.Matrix4(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, holder } = this;
    stage.light("floor");
    this.ring = new SetRing({ samples: samplesHere(), still });
    holder.add(this.ring.group);

    const lines = new THREE.BufferGeometry();
    lines.setAttribute("position", new THREE.BufferAttribute(new Float32Array(40 * 3), 3));
    this.guides = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: "#6d757a", transparent: true, opacity: 0, depthWrite: false }));
    this.guides.frustumCulled = false;
    holder.add(this.guides);

    // One shadow for things lying on the page, and a softer one behind the ring in front of it.
    this.under = new SoftShadow({ width: 10.4, height: 6.2, range: 1.1, blur: 0.1, opacity: 0.5, resolution: 1024 });
    this.behind = new SoftShadow({ width: 10, height: 9, range: 3.6, blur: 0.5, opacity: 0.42 });
    stage.scene.add(holder, this.under.mesh, this.behind.mesh);
    this.done();
  }

  setCut(cut: Cut) {
    super.setCut(cut);
    this.ring.setCut(cut);
  }

  setMetal(metal: Metal) {
    super.setMetal(metal);
    if (this.still) this.ring.recolor(metal, 1);
  }

  touches(x: number, y: number) {
    if (this.still || this.before < 0.27) return false;
    return this.near(x, y, this.s.a.set(0, 0.35, 0).applyMatrix4(this.holder.matrixWorld), 1.25);
  }

  /** Gives every part its place in the rows and in the air. Another cut has other parts. */
  private layOut() {
    const { model } = this.ring;
    if (this.madeFor === model.cut) return;
    this.madeFor = model.cut;
    this.together = false;
    const { band, arches, prongs, rail, collar, gallery, beads } = model.parts;
    this.parts = [];
    this.crumbs = [];
    const box = new THREE.Box3();
    const add = (mesh: THREE.Mesh, flat: THREE.Quaternion, row: Slot, block: Slot, apart: THREE.Vector3, home: readonly [number, number], order: number) => {
      mesh.geometry.computeBoundingBox();
      const middle = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
      box.makeEmpty();
      const p = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i += 3) box.expandByPoint(v.fromBufferAttribute(p, i).sub(middle).applyQuaternion(flat));
      this.parts.push({ mesh, middle, flat, lift: -box.min.z, row, block, apart, home, order });
    };
    add(band, new THREE.Quaternion(), [-2.88, 0], [-0.78, 0.96], new THREE.Vector3(0, -0.5, 0), [0.405, 0.455], 0);
    arches.forEach((mesh, i) =>
      add(mesh, new THREE.Quaternion(), [i ? -1.38 : -0.7, 0.58], [i ? -1.52 : -0.88, -0.7], new THREE.Vector3(i ? -0.46 : 0.46, 0.16, 0), [0.432 + i * 0.014, 0.49 + i * 0.014], 0.12 + i * 0.05),
    );
    add(rail, about(X, Math.PI / 2), [-1.4, -0.58], [0.8, 0.5], new THREE.Vector3(0, 0.46, 0), [0.52, 0.562], 0.2);
    add(collar, about(X, Math.PI / 2), [-1.4, -0.58], [0.8, 0.5], new THREE.Vector3(0, 0.1, 0), [0.425, 0.46], 0.24);
    if (gallery) add(gallery, about(X, Math.PI / 2), [-0.66, -0.58], [1.55, 0.5], new THREE.Vector3(0, 0.7, 0), [0.542, 0.584], 0.28);
    prongs.forEach(({ mesh, out }, i) => {
      const n = Math.ceil(prongs.length / 2);
      add(
        mesh, about(Y, Math.atan2(out.y, out.x)),
        [0.08 + (i % n) * (0.84 / Math.max(1, n - 1)), i < n ? 0.58 : -0.58], [-0.3 + i * (1.86 / Math.max(1, prongs.length - 1)), -0.7],
        new THREE.Vector3(out.x * 0.38, 0.32, out.y * 0.38), [0.468 + i * 0.009, 0.512 + i * 0.009], 0.32 + i * 0.04,
      );
    });

    // Small stones, biggest first, then the beads that hold them.
    const { melee } = this.ring;
    const count = model.seats.length;
    if (melee) {
      const upward = new THREE.Quaternion().setFromUnitVectors(Y, Z);
      const places = model.seats.map((_, i) => i).sort((a, b) => model.seats[b].size - model.seats[a].size || a - b);
      const slot: number[] = [];
      places.forEach((seat, i) => (slot[seat] = i));
      model.seats.forEach(({ position, facing, size }, i) => {
        const k = slot[i];
        const hidden = Math.abs(facing.y) < 0.4 && Math.hypot(position.x, position.z) < model.stoneSize * 1.1;
        const apart = hidden ? new THREE.Vector3(facing.x, 0, facing.z).multiplyScalar(0.3).add(new THREE.Vector3(0, 0.7, 0)) : facing.clone().multiplyScalar(0.36).add(new THREE.Vector3(0, 0.1, 0));
        const starts = 0.592 + 0.105 * (i / count);
        this.crumbs.push({
          mesh: melee, index: i, at: position, size,
          turn: new THREE.Quaternion().setFromUnitVectors(Y, facing).multiply(about(Y, i * 0.7)),
          flat: upward.clone().multiply(about(Y, 0.39)), lift: size * 0.5,
          row: [1.5 + (k % 7) * 0.155, 0.95 - Math.floor(k / 7) * 0.155], block: [-1.76 + (k % 13) * 0.15, -1.32 - Math.floor(k / 13) * 0.15],
          apart, home: [starts, starts + 0.042], order: 0.5 + 0.3 * (k / count),
        });
      });
    }
    let n = 0;
    const total = beads.reduce((sum, set) => sum + set.beads.length, 0);
    beads.forEach(({ mesh, beads: set }, kind) => {
      set.forEach(({ position, size, at }, i) => {
        const out = new THREE.Vector3(position.x, position.y, 0).normalize();
        const grip = kind === 0 && beads.length > 1;
        const starts = grip ? 0.61 + 0.105 * (at / count) : 0.556 + 0.03 * at;
        this.crumbs.push({
          mesh, index: i, at: position, size, turn: IDENTITY, flat: IDENTITY, lift: size,
          row: [1.5 + (n % 25) * 0.0388, -0.42 - Math.floor(n / 25) * 0.0388], block: [0.38 + (n % 38) * 0.0388, -1.34 - Math.floor(n / 38) * 0.0388],
          apart: out.multiplyScalar(grip ? 0.22 : 0.15).add(new THREE.Vector3(0, 0.06, Math.sign(position.z) * 0.07)),
          home: [starts, starts + 0.03], order: 0.7 + 0.3 * (n / total),
        });
        n++;
      });
    });
  }

  protected draw(p: number, dt: number) {
    const { stage, holder, s, pointer, tall, ring, guides } = this;
    const { scene, camera } = stage;
    const t = this.still ? 0 : this.time;
    const { model } = ring;
    ring.recolor(this.metal, this.still ? 1 : 1 - Math.exp(-dt * 6));

    const up = this.still ? 1 : smoother(span(p, 0.2, 0.33));
    const loose = smooth(span(p, 0.24, 0.34));
    holder.rotation.set(TIP(p) + pointer.y * 0.12, TURN(p) + (Math.sin(t * 0.45) * 0.1 + pointer.x * 0.2) * loose - this.whirl.left, 0);
    holder.position.set(0, 0, 0);
    holder.updateMatrixWorld(true);

    // Camera. The rows sit above the headline first, then to the side of the words.
    const opening = 1 - smooth(span(p, 0.045, 0.14));
    const height = lerp(
      this.fit(HEIGHT(p), lerp(lerp(4.1, 3.1, smooth(span(p, 0.2, 0.3))), 2.75, smooth(span(p, 0.45, 0.6)))),
      Math.max(lerp(5.9, 10.9, tall), lerp(8.9, 4.3, tall) / camera.aspect), opening,
    );
    s.look.set(0, FOCUS(p), 0).applyMatrix4(holder.matrixWorld).multiplyScalar(up);
    s.look.y -= (opening * lerp(0.445, 0.44, tall) * height) / 2;
    this.shoot(s.look, height);
    this.aside(1 - opening);
    camera.updateMatrixWorld();

    // On the page the light comes from the front. It swings overhead as they lift off.
    const tilt = studioTilt("wall") * (1 - up);
    scene.environmentRotation.set(tilt, 0, 0);
    model.gem.material.uniforms.uTilt.value = tilt;
    if (ring.melee) (ring.melee.material as typeof model.gem.material).uniforms.uTilt.value = tilt;

    const down = this.still ? 1 : smoother(span(p, ...SET));
    ring.update({ close: this.still ? 1 : span(p, 0.876, 0.925) }, dt, down, ABOVE);
    this.layOut();
    this.arrange(p, tall, down);

    // Fine lines join what is hanging to where it goes.
    const shown = up * (1 - smooth(span(p, 0.5, 0.58))) * smooth(span(p, 0.27, 0.32));
    guides.visible = shown > 0.002;
    guides.material.opacity = 0.42 * shown;

    this.under.opacity = 0.5 * (1 - up);
    this.under.mesh.visible = up < 1;
    this.under.mesh.position.set(0, s.look.y * opening + 0.02, -0.004);
    this.behind.opacity = 0.42 * up;
    this.behind.mesh.visible = up > 0;
    this.behind.mesh.position.set(s.look.x + 0.16, s.look.y - 0.34, -1.75);
    if (up < 1) this.under.render(stage.renderer, scene, [this.behind.mesh, guides]);
    if (up > 0) this.behind.render(stage.renderer, scene, [this.under.mesh, guides]);
  }

  /** Puts every piece where it is just now, between the page, the air and the ring. */
  private arrange(p: number, tall: number, down: number) {
    const { holder, ring, s, parts, crumbs, guides } = this;
    const { model } = ring;
    if (this.still || p >= DONE) {
      // All of it is home. From here on the ring looks after itself.
      if (!this.together) {
        this.together = true;
        for (const { mesh } of parts) mesh.matrixAutoUpdate = true;
        this.place(crumbs, 1, tall);
        model.settleBeads();
      }
      return;
    }
    this.together = false;
    s.back.copy(holder.matrixWorld).invert();
    s.held.copy(holder.quaternion);
    const line = guides.geometry.attributes.position as THREE.BufferAttribute;
    let at = 0;
    const draw = (from: THREE.Vector3, to: THREE.Vector3) => {
      line.setXYZ(at++, from.x, from.y, from.z);
      line.setXYZ(at++, to.x, to.y, to.z);
    };

    for (const part of parts) {
      const { mesh, middle, flat, lift, row, block, apart, home, order } = part;
      const gone = 1 - smoother(span(p, home[0], home[1]));
      const up = this.path(p, order, tall, row, block, lift);
      s.b.copy(middle).addScaledVector(apart, gone).applyMatrix4(holder.matrixWorld);
      s.a.lerp(s.b, up);
      s.a.z += Math.sin(Math.PI * up) * 0.6;
      s.q.slerpQuaternions(flat, s.held, up);
      mesh.matrixAutoUpdate = false;
      s.m.compose(s.a, s.q, s.one.set(1, 1, 1));
      s.n.makeTranslation(-middle.x, -middle.y, -middle.z);
      mesh.matrix.copy(s.back).multiply(s.m).multiply(s.n);
      mesh.matrixWorldNeedsUpdate = true;
      if (apart.x || apart.z) draw(s.b.copy(middle).addScaledVector(apart, gone), middle);
    }
    // One straight up the middle, that everything else hangs on.
    draw(s.a.set(0, 0.55, 0), s.b.set(0, model.seat + (1 - down) * ABOVE, 0));
    guides.geometry.setDrawRange(0, at);
    line.needsUpdate = true;

    this.place(crumbs, p, tall);

    // The big stone comes last, and lies at the end of the row until then.
    const up = this.path(p, 0.95, tall, [3.22, 0], [1.25, 1.56], model.stoneSize * 0.45);
    if (up < 1) {
      s.b.set(0, model.seat + (1 - down) * ABOVE, 0).applyMatrix4(holder.matrixWorld);
      s.a.lerp(s.b, up);
      s.a.z += Math.sin(Math.PI * up) * 0.6;
      s.q.slerpQuaternions(this.faceUp, s.held, up);
      ring.hold(s.a, s.q, model.stoneSize);
    }
  }
  private readonly faceUp = about(X, Math.PI / 2);

  /** Where something lies on the page just now, left in `s.a`. Returns how far it has lifted off, from 0 to 1. */
  private path(p: number, order: number, tall: number, row: Slot, block: Slot, lift: number) {
    const sorted = smoother(span(p, 0.045 + 0.045 * order, 0.125 + 0.045 * order));
    const k = Math.max(smooth(tall), sorted);
    this.s.a.set(lerp(row[0], block[0], k), lerp(row[1], block[1], k), lift + Math.sin(Math.PI * sorted) * 0.22 * (1 - tall));
    return smoother(span(p, 0.2 + 0.055 * order, 0.29 + 0.055 * order));
  }

  private place(crumbs: Crumb[], p: number, tall: number) {
    const { holder, s } = this;
    s.back.copy(holder.matrixWorld).invert();
    s.held.copy(holder.quaternion);
    const touched = new Set<THREE.InstancedMesh>();
    for (const crumb of crumbs) {
      const { mesh, index, at, turn, size, flat, lift, row, block, apart, home, order } = crumb;
      touched.add(mesh);
      const gone = 1 - smoother(span(p, home[0], home[1]));
      const up = this.path(p, order, tall, row, block, lift);
      if (up >= 1) {
        s.a.copy(at).addScaledVector(apart, gone);
        mesh.setMatrixAt(index, s.m.compose(s.a, turn, s.one.setScalar(size)));
        continue;
      }
      s.b.copy(at).addScaledVector(apart, gone).applyMatrix4(holder.matrixWorld);
      s.a.lerp(s.b, up);
      s.a.z += Math.sin(Math.PI * up) * (0.35 + 0.5 * order);
      s.q.slerpQuaternions(flat, s.r.copy(s.held).multiply(turn), up);
      s.m.compose(s.a, s.q, s.one.setScalar(size));
      mesh.setMatrixAt(index, s.n.copy(s.back).multiply(s.m));
    }
    touched.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
  }

  dispose() {
    this.ring.dispose();
    this.under.dispose();
    this.behind.dispose();
    super.dispose();
  }
}

const IDENTITY = new THREE.Quaternion();
