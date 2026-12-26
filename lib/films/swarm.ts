import * as THREE from "three";
import { lettering, loadLettering } from "@/lib/fonts";
import { stone, type Cut } from "@/lib/jewel/cuts";
import { createGemGeometry } from "@/lib/jewel/gem";
import { wire } from "@/lib/jewel/grid";
import { lerp, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { along, Palette, tennis, type Placement } from "@/lib/jewel/parts";
import { namePendant, v } from "@/lib/jewel/pieces";
import { casts, SoftShadow } from "@/lib/jewel/shadow";
import { blendMetal, studioTilt, type Setup } from "@/lib/jewel/studio";
import { films } from ".";
import { condense, type Shown } from "./reveal";
import { BaseScene, chance, samplesHere } from "./scene";
import { SetRing } from "./set-ring";

/** Something the diamonds gather into, and the gold that appears behind them once they have. */
type Shape = {
  spots: Placement[];
  gold: THREE.Object3D | null;
  palette: Palette | null;
  shown: Shown;
  light: Setup;
  /** Where the big diamond goes: its middle, the way it faces, and its size. */
  big: Placement;
};

/** When the diamonds set off for each shape, and when they have all arrived. The first is where they start. */
const MOVES = [
  [-1, 0], [0.05, 0.16], [0.255, 0.36], [0.45, 0.555], [0.645, 0.75], [0.825, 0.905],
] as const;

const HEIGHT = track([[0, 3.7], [0.05, 3.7], [0.16, 3.5], [0.26, 3.5], [0.36, 3], [0.45, 3], [0.555, 2.9], [0.65, 2.9], [0.75, 3.1], [0.82, 3.1], [0.93, 3.4], [1, 3.4]]);
const WIDTH = track([[0, 0], [0.05, 0], [0.16, 3], [0.26, 3], [0.36, 2.9], [0.45, 2.9], [0.555, 2.95], [0.65, 2.95], [0.75, 2.75], [0.82, 2.75], [0.93, 2.75], [1, 2.75]]);
const ASIDE = track([[0, 0], [0.04, 0], [0.13, 1], [1, 1]]);

const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const X = new THREE.Vector3(1, 0, 0);

/** A round diamond as big as a fist, drawn along its edges in small ones. */
function brilliant(): Shape {
  const { faces } = stone("round");
  const size = 1.36;
  const lift = 0.2;
  const seen = new Set<string>();
  const spots: Placement[] = [];
  const key = (p: readonly number[]) => p.map((n) => n.toFixed(3)).join();
  for (const face of faces) {
    face.forEach((from, i) => {
      const to = face[(i + 1) % face.length];
      const name = [key(from), key(to)].sort().join("|");
      if (seen.has(name)) return;
      seen.add(name);
      const a = v(from[0], from[1] + lift, from[2]).multiplyScalar(size);
      const b = v(to[0], to[1] + lift, to[2]).multiplyScalar(size);
      const length = a.distanceTo(b);
      // The girdle is a band of tiny faces. One row of stones is enough for it.
      if (length < 0.05 || (Math.abs(from[1]) < 0.03 && Math.abs(to[1]) < 0.03 && from[1] < 0)) return;
      const count = Math.max(1, Math.round(length / 0.083));
      for (let k = 0; k < count; k++) {
        const position = a.clone().lerp(b, (k + 0.5) / count);
        spots.push({ position, facing: position.clone().setY(position.y * 1.4).normalize(), size: 0.036 });
      }
    });
  }
  return { spots, gold: null, palette: null, shown: { value: 0 }, light: "floor", big: { position: v(0, 0.12, 0), facing: Y, size: 0.34 } };
}

/** Three tennis necklaces, one inside another. */
function necklace(samples: 1 | 2 | 4): Shape {
  const palette = new Palette("yellow", samples);
  const shown = { value: 0 };
  condense(palette.metal, shown, new THREE.Vector4(1, 0, 0, 1.5));
  const gold = new THREE.Group();
  const spots: Placement[] = [];
  const drape = (w: number, bottom: number, top: number) =>
    new THREE.CatmullRomCurve3([
      v(-w * 1.1, top), v(-w * 1.02, lerp(bottom, top, 0.62)), v(-w * 0.79, lerp(bottom, top, 0.27)), v(-w * 0.43, lerp(bottom, top, 0.06)), v(0, bottom),
      v(w * 0.43, lerp(bottom, top, 0.06)), v(w * 0.79, lerp(bottom, top, 0.27)), v(w * 1.02, lerp(bottom, top, 0.62)), v(w * 1.1, top),
    ]);
  for (const [w, bottom, size, z] of [[0.78, 0.12, 0.054, 0], [1.02, -0.36, 0.064, 0.03], [1.27, -0.86, 0.076, 0.06]] as const) {
    const places = along(drape(w, bottom, 2), size * 2.06).map(({ point, tangent }) => ({
      position: point.setZ(z),
      facing: Z,
      size,
      roll: Math.atan2(-tangent.y, tangent.x),
    }));
    const strand = tennis(palette, places, false);
    // The stones in it are ours to place.
    strand.remove(strand.children[2]);
    gold.add(strand);
    spots.push(...places);
  }
  return { spots, gold, palette, shown, light: "wall", big: { position: v(0, -1.13, 0.12), facing: Z, size: 0.19 } };
}

/** The shop's name, as one of its own pendants. */
function name(samples: 1 | 2 | 4): Shape {
  const piece = namePendant({ metal: "yellow", samples, fonts: lettering });
  const shown = { value: 0 };
  const spots: Placement[] = [];
  const at = new THREE.Matrix4();
  piece.object.updateMatrixWorld(true);
  const taken: THREE.InstancedMesh[] = [];
  piece.object.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && o.geometry.getAttribute("turn")) taken.push(o);
  });
  for (const mesh of taken) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, at);
      at.premultiply(mesh.matrixWorld);
      const position = new THREE.Vector3().setFromMatrixPosition(at);
      spots.push({ position, facing: Z, size: new THREE.Vector3().setFromMatrixScale(at).x, roll: i * 0.7 });
    }
    mesh.parent!.remove(mesh);
    mesh.geometry.dispose();
    mesh.dispose();
  }
  const palette = { metal: piece.metals[0], satin: piece.metals[1], links: piece.metals[2] } as Palette;
  for (const metal of piece.metals) condense(metal, shown, new THREE.Vector4(1, 0, 0, 1.5));
  palette.dispose = () => piece.dispose();
  return { spots, gold: piece.object, palette, shown, light: "wall", big: { position: v(0.02, -0.98, 0.1), facing: Z, size: 0.13 } };
}

/** A crown, every line of it set with stones. */
function crown(samples: 1 | 2 | 4): Shape {
  const palette = new Palette("yellow", samples);
  const shown = { value: 0 };
  condense(palette.metal, shown, new THREE.Vector4(0, 1, 0, 1.1));
  const gold = new THREE.Group();
  const spots: Placement[] = [];
  const points = 8;
  const foot = -0.62;
  const wide = (y: number) => 0.98 + 0.13 * (y - foot);
  const at = (a: number, y: number, out = 0) => v(Math.sin(a) * (wide(y) + out), y, Math.cos(a) * (wide(y) + out));
  const outward = (p: THREE.Vector3) => v(p.x, 0.12, p.z).normalize();
  /** A gold wire with a row of stones along the outside of it. */
  const row = (path: THREE.Vector3[], size: number, closed = false, thick = 0.34) => {
    const curve = new THREE.CatmullRomCurve3(path, closed);
    gold.add(wire(curve.getSpacedPoints(closed ? 220 : 70).slice(0, closed ? 220 : 71), size * thick, palette.metal, { sides: 8, closed }));
    for (const { point } of along(curve, size * 2.1, closed)) {
      const facing = outward(point);
      spots.push({ position: point.addScaledVector(facing, size * 0.62), facing, size });
    }
  };
  const round = (y: number) => Array.from({ length: 48 }, (_, i) => at((i / 48) * TAU, y));
  row(round(foot + 0.09), 0.05, true, 0.5);
  row(round(foot + 0.2), 0.05, true, 0.5);
  for (const [y, r] of [[foot, 0.034], [foot + 0.29, 0.03]] as const) {
    gold.add(wire(new THREE.CatmullRomCurve3(round(y), true).getSpacedPoints(220).slice(0, 220), r, palette.metal, { sides: 10, closed: true }));
  }
  const step = TAU / points;
  for (let k = 0; k < points; k++) {
    const a = k * step;
    const arch = (height: number, from: number, to: number, lean: number) =>
      Array.from({ length: 15 }, (_, i) => {
        const t = i / 14;
        return at(lerp(from, to, t), foot + 0.29 + height * Math.pow(Math.sin(t * Math.PI), 0.8), lean * Math.sin(t * Math.PI));
      });
    // A tall point, a low one inside it, and a stem up the middle.
    row(arch(0.86, a - step / 2, a + step / 2, 0), 0.047);
    row(arch(0.4, a - step * 0.27, a + step * 0.27, 0.02), 0.036);
    row([at(a, foot + 0.72), at(a, foot + 0.86), at(a, foot + 1.02)], 0.036);
    const tip = at(a, foot + 1.24);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 24, 16), palette.metal);
    ball.position.copy(at(a, foot + 1.38));
    gold.add(ball);
    spots.push({ position: tip.addScaledVector(outward(tip), 0.04), facing: outward(tip), size: 0.082 });
    const low = at(a + step / 2, foot + 0.37);
    spots.push({ position: low.addScaledVector(outward(low), 0.05), facing: outward(low), size: 0.066 });
  }
  const front = at(0, foot + 0.5);
  return { spots, gold, palette, shown, light: "floor", big: { position: v(0, front.y, front.z + 0.1), facing: v(0, 0.12, 1).normalize(), size: 0.15 } };
}

/** A thousand small diamonds that gather into one piece after another. */
export class Swarm extends BaseScene {
  protected readonly steps = films.swarm.steps;
  private readonly count: number;
  private readonly shapes: (Shape | null)[];
  /** Which spot each diamond has in each shape, or -1 if it isn't needed there. */
  private readonly slots: Int16Array[] = [];
  private readonly order: Float32Array;
  private readonly small: THREE.InstancedMesh;
  private readonly palette: Palette;
  private readonly ring: SetRing;
  private readonly forged: Shown = { value: 0 };
  private readonly holders: THREE.Group[] = [];
  private readonly shadow: SoftShadow;
  private readonly look = new THREE.Vector3();
  private setup: Setup = "floor";
  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(),
    qa: new THREE.Quaternion(), qb: new THREE.Quaternion(), q: new THREE.Quaternion(), r: new THREE.Quaternion(),
    axis: new THREE.Vector3(), one: new THREE.Vector3(), color: new THREE.Color(), m: new THREE.Matrix4(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    this.count = window.innerWidth < 900 ? 860 : 1180;
    const { stage, count } = this;
    stage.light("floor");
    const samples = samplesHere();
    this.palette = new Palette("yellow", samples);
    this.ring = new SetRing({ samples, still, small: false, shown: this.forged });
    this.shapes = [null, brilliant(), necklace(samples), null, crown(samples), null];
    const geometry = createGemGeometry("melee");
    geometry.setAttribute("turn", new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    this.small = new THREE.InstancedMesh(geometry, this.palette.pave, count);
    this.small.frustumCulled = false;
    this.order = Float32Array.from({ length: count }, (_, i) => chance(i, 9));
    for (const shape of this.shapes) {
      const holder = new THREE.Group();
      if (shape?.gold) holder.add(shape.gold);
      this.holders.push(holder);
      stage.scene.add(holder);
    }
    this.holders[5].add(this.ring.group);
    this.shadow = new SoftShadow({ width: 11, height: 8, range: 3, blur: 0.5, opacity: 0.34 });
    this.shadow.mesh.position.set(0.12, -0.3, -1.5);
    stage.scene.add(this.small, this.shadow.mesh);
  }

  async warm() {
    await loadLettering();
    this.shapes[3] = name(samplesHere());
    this.holders[3].add(this.shapes[3].gold!);
    this.assign();
    this.done();
    await super.warm();
  }

  /** The ring's seats change with its cut, so they are read each time. */
  private spots(k: number): Placement[] {
    return k === 5 ? this.ring.model.seats : (this.shapes[k]?.spots ?? []);
  }

  /** Gives each shape's spots to diamonds that are already round that side, so they stream across instead of scrambling. */
  private assign() {
    const { count } = this;
    let angles = Array.from({ length: count }, (_, i) => Math.atan2(this.galaxy(i, 0, this.s.a).y, this.s.a.x));
    this.slots.length = 0;
    this.slots.push(new Int16Array(count).fill(-1));
    for (let k = 1; k < this.shapes.length; k++) {
      const spots = this.spots(k);
      const slots = new Int16Array(count).fill(-1);
      const from = angles.map((angle, i) => ({ i, angle: angle + (chance(i, k) - 0.5) * 0.8 })).sort((a, b) => a.angle - b.angle);
      const to = spots
        .map((spot, j) => ({ j, angle: Math.atan2(spot.position.y - 0.1, spot.position.x) + (chance(j, k + 40) - 0.5) * 0.5 }))
        .sort((a, b) => a.angle - b.angle);
      to.forEach(({ j }, n) => {
        if (n < count) slots[from[Math.floor(((n + 0.5) * count) / Math.max(count, 1) * Math.max(1, count / to.length) - 0.5) % count].i] = j;
      });
      this.slots.push(slots);
      angles = angles.map((angle, i) => (slots[i] < 0 ? angle : Math.atan2(spots[slots[i]].position.y, spots[slots[i]].position.x)));
    }
  }

  /** Where a diamond is in the opening: a wide, slowly turning swirl of them. */
  private galaxy(i: number, time: number, to: THREE.Vector3) {
    const far = Math.pow(chance(i, 1), 0.62);
    const arm = i % 3;
    const reach = 0.3 + far * 2.25;
    const spread = (chance(i, 2) - 0.5) * lerp(2.6, 0.75, far) * (0.4 + chance(i, 3));
    const angle = (arm / 3) * TAU + reach * 1.5 + spread - time * (0.16 / (0.45 + far));
    return to.set(Math.cos(angle) * reach, (chance(i, 4) - 0.5) * 0.34 * (1.2 - far), Math.sin(angle) * reach);
  }

  /** Diamonds with nothing to do circle at a distance. */
  private idle(i: number, time: number, to: THREE.Vector3) {
    const reach = 1.75 + 1.5 * chance(i, 11);
    const angle = chance(i, 12) * TAU + time * (0.05 + 0.05 * chance(i, 13));
    const tilt = 0.42;
    const x = Math.cos(angle) * reach;
    const z = Math.sin(angle) * reach * 0.8;
    const y = (chance(i, 14) - 0.5) * 0.8;
    return to.set(x, y * Math.cos(tilt) + z * tilt * 0.9 + 0.1, z * 0.62 - 0.75 + Math.sin(time * 0.4 + i) * 0.03);
  }

  setCut(cut: Cut) {
    super.setCut(cut);
    this.ring.setCut(cut);
  }

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    this.s.axis.setFromMatrixPosition(this.ring.model.gem.matrixWorld);
    if (this.before > 0.93) return this.near(x, y, this.s.axis.setFromMatrixPosition(this.holders[5].matrixWorld), 1.35);
    return this.near(x, y, this.s.axis, Math.max(0.16, this.ring.model.gem.getWorldScale(this.s.one).x));
  }

  protected draw(p: number, dt: number) {
    const { stage, s, shapes, holders, pointer, ring } = this;
    const t = this.time;
    const idle = this.still ? 0 : 1;
    const { tall } = this;
    const { aspect } = stage.camera;

    // Which two shapes we are between, and how far.
    let k = 0;
    while (k < MOVES.length - 1 && p >= MOVES[k + 1][0]) k++;
    const from = Math.max(0, k - 1);
    const move = k === 0 ? 1 : span(p, MOVES[k][0], MOVES[k][1]);

    // Camera.
    const height = Math.max(HEIGHT(p), WIDTH(p) / aspect);
    this.look.set(0, 0, 0);
    this.shoot(this.look, height);
    this.aside(ASIDE(p));

    // How each shape is held. They keep turning a little, and lean toward the pointer.
    const sway = Math.sin(t * 0.5) * 0.09 * idle;
    const nod = pointer.y * 0.12;
    const yaw = pointer.x * 0.2;
    const hold = (n: number, x: number, y: number, z = 0, lift = 0) => {
      holders[n].rotation.set(x + nod, y + yaw, z);
      holders[n].position.y = lift;
      holders[n].updateMatrixWorld(true);
    };
    // The opening swirl lies back above the headline.
    this.spot(lerp(0.34, 0.1, tall), lerp(0.53, 0.5, tall), 0, holders[0].position);
    holders[0].rotation.set(lerp(0.36, 0.62, tall) + nod * 0.6, yaw * 0.4, lerp(0.16, 0.36, tall));
    holders[0].scale.setScalar(lerp(0.98, 0.56, tall));
    holders[0].updateMatrixWorld(true);
    hold(1, 0.36, t * 0.22 * idle + p * 9);
    hold(2, 0.05, sway * 1.6);
    hold(3, 0.02, sway * 1.8);
    hold(4, 0.3, t * 0.2 * idle + p * 10, 0, -0.02);
    const ringTurn = -0.6 + (1 - smooth(span(p, 0.83, 0.955))) * 2.6 - this.whirl.left * (p > 0.93 ? 1 : 0);
    hold(5, 0.42, ringTurn + Math.sin(t * 0.45) * 0.12 * idle, 0, -0.3);

    // Gold appears behind each shape once most of the diamonds are in place, and goes as they leave.
    const tilt = track([[0.255, 0], [0.33, 1], [0.66, 1], [0.72, 0]])(p) * studioTilt("wall");
    let setup: Setup = "floor";
    for (let n = 1; n <= 4; n++) {
      const shape = shapes[n];
      if (!shape) continue;
      const come = span(p, lerp(MOVES[n][0], MOVES[n][1], 0.62), MOVES[n][1] + 0.012);
      const go = span(p, MOVES[n + 1][0] - 0.004, lerp(MOVES[n + 1][0], MOVES[n + 1][1], 0.36));
      shape.shown.value = smooth(come) * (1 - smooth(go));
      holders[n].visible = shape.shown.value > 0.001;
      if (holders[n].visible) {
        setup = shape.light;
        casts(holders[n], shape.shown.value);
      }
      const { palette } = shape;
      if (palette) {
        const blend = this.still ? 1 : 1 - Math.exp(-dt * 6);
        for (const metal of [palette.metal, palette.satin, palette.links]) if (metal) blendMetal(metal, this.metal, blend);
      }
    }
    if (setup !== this.setup) {
      this.setup = setup;
      stage.light(setup);
    }

    // The ring is made as the diamonds come down to it.
    const blend = this.still ? 1 : 1 - Math.exp(-dt * 6);
    ring.recolor(this.metal, blend);
    this.palette.setting.copy(ring.model.gem.material.uniforms.uSetting.value);
    this.forged.value = smooth(span(p, 0.85, 0.9));
    ring.update({ close: span(p, 0.925, 0.95) }, dt, smoother(span(p, 0.885, 0.935)), 1.7);
    this.placeBig(p, k, from, move, tilt);

    // The diamonds.
    const gems = this.palette.pave;
    gems.uniforms.uTilt.value = tilt;
    gems.uniforms.uArrive.value = 1;
    gems.uniforms.uSet.value = 0.45;
    const spotsA = this.spots(from), spotsB = this.spots(k);
    const slotsA = this.slots[from], slotsB = this.slots[k];
    const hA = holders[from], hB = holders[k];
    const away = k === 5 ? ring.away : 0;
    for (let i = 0; i < this.count; i++) {
      const late = this.order[i];
      const e = smoother(span(move, late * 0.42, late * 0.42 + 0.58));
      const flying = Math.sin(e * Math.PI);
      const sizeA = this.place(i, from, spotsA, slotsA, hA, t * idle, s.a, s.qa);
      let size = sizeA;
      if (e > 0 || k === 0) {
        const sizeB = this.place(i, k, spotsB, slotsB, hB, t * idle, s.b, s.qb);
        size = lerp(sizeA, sizeB, e);
        s.a.lerp(s.b, e);
        s.qa.slerp(s.qb, e);
        if (flying > 0.001) {
          // On the way they swing wide and round, as a flock does.
          const swing = flying * (0.55 + 0.5 * chance(i, 21));
          const c = Math.cos(swing), n = Math.sin(swing);
          const x = s.a.x * c - s.a.y * n, y = s.a.x * n + s.a.y * c;
          const wide = 1 + flying * (0.12 + 0.3 * chance(i, 22));
          s.a.set(x * wide, y * wide, s.a.z + flying * (chance(i, 23) - 0.35) * 1.3);
        }
      }
      const still_ = slotsB[i] >= 0 && e >= 1;
      if (!still_ || away > 0) {
        // Loose stones tumble.
        const loose = Math.max(flying, slotsB[i] < 0 ? 1 : 0, away);
        s.axis.set(chance(i, 31) - 0.5, chance(i, 32) - 0.5, chance(i, 33) - 0.5).normalize();
        s.qa.multiply(s.q.setFromAxisAngle(s.axis, loose * (t * (0.4 + chance(i, 34)) * idle + flying * 5 + i)));
      }
      if (away > 0 && slotsB[i] >= 0) s.a.addScaledVector(s.b.set(0, 1, 0).applyQuaternion(s.qb), away * (0.5 + 0.4 * late));
      // Loose ones keep out from behind the words.
      if (!still_) size *= this.clear(s.a);
      s.m.compose(s.a, s.qa, s.one.setScalar(Math.max(size, 1e-5)));
      this.small.setMatrixAt(i, s.m);
    }
    this.small.instanceMatrix.needsUpdate = true;

    this.shadow.opacity = lerp(0.26, 0.42, smooth(span(p, 0.06, 0.2)));
    this.shadow.render(stage.renderer, stage.scene);
  }

  /** One diamond's place, turn and size in one of the shapes. */
  private place(i: number, k: number, spots: Placement[], slots: Int16Array, holder: THREE.Object3D, time: number, at: THREE.Vector3, turn: THREE.Quaternion) {
    const { s } = this;
    if (k === 0) {
      this.galaxy(i, time, at).applyMatrix4(holder.matrixWorld);
      turn.setFromAxisAngle(X, 1.1);
      return lerp(0.024, 0.07, Math.pow(chance(i, 5), 2.6)) * holder.scale.x;
    }
    const slot = slots[i];
    if (slot < 0 || slot >= spots.length) {
      this.idle(i, time, at);
      turn.setFromAxisAngle(X, 1.1);
      // By the end only the ring is left.
      return lerp(0.016, 0.044, Math.pow(chance(i, 6), 2)) * (k === 5 ? 1 - smooth(span(this.now, 0.86 + 0.05 * chance(i, 7), 0.92 + 0.05 * chance(i, 7))) : 1);
    }
    const spot = spots[slot];
    at.copy(spot.position).applyMatrix4(holder.matrixWorld);
    turn.setFromUnitVectors(Y, spot.facing);
    if (spot.roll) turn.multiply(s.r.setFromAxisAngle(Y, spot.roll));
    turn.premultiply(holder.quaternion);
    return spot.size;
  }
  private now = 0;

  /** The one big diamond, which has a place in every shape and ends up in the ring. */
  private placeBig(p: number, k: number, from: number, move: number, tilt: number) {
    this.now = p;
    const { ring, holders, shapes, s } = this;
    const { gem } = ring.model;
    const spin = this.time * 0.35 * (this.still ? 0 : 1);
    const where = (n: number, at: THREE.Vector3, turn: THREE.Quaternion) => {
      if (n === 0) {
        at.setFromMatrixPosition(holders[0].matrixWorld);
        turn.setFromAxisAngle(X, 0.62).multiply(s.r.setFromAxisAngle(Y, spin - this.whirl.left));
        return lerp(0.52, 0.36, this.tall);
      }
      if (n === 5) {
        at.set(0, ring.model.seat + 1.7, 0).applyMatrix4(ring.model.group.matrixWorld);
        turn.setFromRotationMatrix(s.m.extractRotation(ring.model.group.matrixWorld));
        return ring.model.stoneSize;
      }
      const { big } = shapes[n]!;
      at.copy(big.position).applyMatrix4(holders[n].matrixWorld);
      turn.setFromUnitVectors(Y, big.facing).premultiply(holders[n].quaternion);
      turn.multiply(s.r.setFromAxisAngle(Y, (n === 1 ? spin : 0) - this.whirl.left));
      return big.size;
    };
    gem.material.uniforms.uTilt.value = tilt;
    // Once it is over the ring, the ring looks after it.
    if (k === 5 && move >= 1) return;
    const e = smoother(move);
    const sizeA = where(from, s.a, s.qa);
    const sizeB = where(k, s.b, s.qb);
    s.a.lerp(s.b, e);
    s.a.z += Math.sin(e * Math.PI) * 0.7;
    s.qa.slerp(s.qb, e);
    gem.visible = true;
    ring.hold(s.a, s.qa, lerp(sizeA, sizeB, e));
    gem.material.uniforms.uSet.value = 0;
  }

  dispose() {
    this.ring.dispose();
    this.shapes.forEach((shape) => shape?.palette?.dispose());
    this.palette.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}
