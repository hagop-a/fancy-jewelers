import * as THREE from "three";
import { Caustics } from "./caustics";
import { CutStone, SAWN, sawnTip } from "./cutting";
import type { Cut } from "./cuts";
import { Dust } from "./dust";
import { createCuttingMaterial } from "./gem";
import { clamp, easeOut, lerp, pulse, smooth, smoother, span, TAU, track } from "./math";
import { MOST_SEATS, RingModel, settling, type RingState } from "./ring";
import { SoftShadow } from "./shadow";
import { distanceFor, FOV, Stage } from "./stage";
import type { Metal } from "./metals";
import { blendMetal, createMetal, metalColor } from "./studio";

/**
 * The scroll story, as keys of [progress, value]. Progress runs 0 at the top of
 * the page to 1 when the finished ring can be customised:
 *
 *   .05 bend   .19 join and polish   .35 saw   .4 cut   .565 build
 *   .665 small stones   .785 big stone   .86 fold prongs   .95 finished
 */
const HEIGHT = track([
  [0.05, 4.4], [0.17, 4.4], [0.235, 2.3], [0.262, 2.6], [0.315, 3.2], [0.36, 2.35], [0.53, 2.1], [0.59, 2.4],
  [0.66, 2.45], [0.72, 2.05], [0.785, 2.2], [0.86, 1.8], [0.95, 3.5], [1, 3.5],
]);
/** Narrow screens are limited by width instead, so each shot also says how wide it must be. */
const WIDTH = track([
  [0.05, 2.9], [0.17, 2.9], [0.235, 1.8], [0.262, 1.95], [0.315, 2.6], [0.36, 1.95], [0.53, 2.05], [0.59, 1.8],
  [0.66, 1.75], [0.72, 1.6], [0.785, 1.7], [0.86, 1.35], [0.95, 2.7], [1, 2.7],
]);
/** Which point up the ring's own axis the camera looks at. */
const FOCUS = track([
  [0.05, 0.3], [0.17, 0.3], [0.235, 0.82], [0.262, 0.62], [0.315, 0.05], [0.42, 0.9], [0.59, 1.3], [0.66, 1.2],
  [0.72, 1.12], [0.785, 1.36], [0.86, 1.42], [0.95, 0.32], [1, 0.32],
]);
const TILT = track([
  [0, 0], [0.18, 0], [0.24, 0.16], [0.315, 0.22], [0.56, 0.3], [0.66, 0.36], [0.72, 0.56], [0.785, 0.4], [0.86, 0.62], [0.95, 0.42], [1, 0.42],
]);
const TURN = track([
  [0, 0], [0.18, 0], [0.25, -0.34], [0.315, 0.6], [0.56, 0.5], [0.66, -0.3], [0.72, -0.82], [0.785, -0.36], [0.86, -0.6],
  [0.955, -0.6 + TAU], [1, -0.6 + TAU],
]);
/** How far aside the subject moves to leave room for the words. */
const ASIDE = track([[0, 0], [0.035, 0], [0.11, 1], [1, 1]]);
/** Whether the camera is up with the diamond rather than down with the ring. */
const ALOFT = track([[0.32, 0], [0.36, 1], [0.545, 1], [0.6, 0]]);

/** How the stone leans toward us at each stage of being cut, by how far cut it is. */
const LEAN = track([
  [0, 0.16], [SAWN, 0.2], [0.3, 0.34], [0.38, -0.3], [0.5, -0.42], [0.6, 0.5], [0.74, 0.72], [1, 0.98],
]);

const CUTTING = [0.355, 0.548] as const;
/** Where the diamond hangs while it is cut, well clear of the ring below. */
const ALOFT_AT = new THREE.Vector3(0, 3.5, 0);

/** Matches --gutter in globals.css, so the bar lines up with the headline above it. */
const gutter = (width: number) => clamp(width * 0.05, 20, 80);
const BAR = Math.PI * 2.05;

export const TOTAL_SWAP = 2.9;

function ringAt(p: number): RingState {
  return {
    bend: smooth(span(p, 0.05, 0.188)),
    seam: smooth(span(p, 0.216, 0.246)),
    heat: pulse(p, 0.188, 0.226, 0.25, 0.3),
    shape: smooth(span(p, 0.255, 0.305)),
    polish: span(p, 0.258, 0.33),
    setting: span(p, 0.565, 0.655),
    seats: span(p, 0.625, 0.69),
    pave: span(p, 0.672, 0.79),
    close: span(p, 0.862, 0.925),
  };
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgb(255 196 92 / 0.95)");
  g.addColorStop(0.28, "rgb(255 160 62 / 0.45)");
  g.addColorStop(0.6, "rgb(255 140 60 / 0.12)");
  g.addColorStop(1, "rgb(255 140 60 / 0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Turned metal catches the light in wedges that stay put however fast the disc spins. */
function turnedTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const g = c.createConicGradient(0.5, 256, 256);
  const wedges = [0.62, 1, 0.66, 0.5, 0.92, 0.6, 0.55, 1, 0.7, 0.48, 0.86, 0.62];
  wedges.forEach((v, i) => g.addColorStop(i / (wedges.length - 1), `rgb(${v * 255} ${v * 255} ${v * 255})`));
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  c.strokeStyle = "rgb(0 0 0 / 0.07)";
  for (let r = 40; r < 256; r += 5) {
    c.beginPath();
    c.arc(256, 256, r, 0, TAU);
    c.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A diamond saw: a sheet of bronze barely thicker than paper, on a small hub. */
function saw() {
  const group = new THREE.Group();
  const bronze = createMetal("rose", { roughness: 0.3 });
  bronze.color.set("#e7b58a");
  bronze.map = turnedTexture();
  const steel = createMetal("white", { roughness: 0.2 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.007, 160, 1), bronze);
  const hub = new THREE.Group();
  hub.add(
    new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 48, 1), steel),
    new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 6, 1), steel),
  );
  group.add(disc, hub);
  return { group, hub };
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** Steady pseudo-random numbers, so the small stones always scatter the same way. */
const chance = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export class RingStory {
  readonly stage: Stage;
  private readonly ring: RingModel;
  private readonly pivot = new THREE.Group();
  private readonly shadow: SoftShadow;
  private readonly stone: CutStone;
  private readonly small: CutStone;
  private readonly tip: THREE.Mesh<THREE.BufferGeometry, ReturnType<typeof createCuttingMaterial>>;
  private readonly blade = saw();
  private readonly flecks: Caustics;
  private readonly dust = new Dust();
  private readonly ember = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, toneMapped: false }),
  );
  private metal: Metal = "yellow";
  private cut: Cut = "round";
  private pendingCut: Cut | null = null;
  private swap = Infinity;
  private swapped = true;
  private ready = false;
  private time = 0;
  private before = -1;
  /** A spin from being pressed: how far there is still to turn, and how fast it is going. */
  private whirl = { left: 0, speed: 0, ring: false };
  private pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  /** Each small stone's place in the circle, as an angle. */
  private slots: number[] = [];

  private readonly look = new THREE.Vector3();
  private readonly hero = new THREE.Vector3();
  private readonly settingTarget = new THREE.Color();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly lean = new THREE.Quaternion();
  private readonly q = new THREE.Quaternion();
  private readonly r = new THREE.Quaternion();
  private readonly turnTo = new THREE.Quaternion();
  private readonly scratch = new THREE.Object3D();
  private readonly spark = new THREE.Color("#ff9a3c");
  private readonly ash = new THREE.Color("#7f8a94");

  constructor(
    host: HTMLElement,
    private readonly still = false,
    onContext?: (alive: boolean) => void,
  ) {
    this.stage = new Stage(host, { onResize: () => this.ready && this.refresh(), onContext });
    this.stage.light("floor");
    // Phones draw at high density already; bigger, coarser screens need the extra samples.
    const samples = window.devicePixelRatio >= 2 ? (window.innerWidth < 900 ? 1 : 2) : 4;
    this.ring = new RingModel({ shank: "diamond" });
    this.ring.gem.visible = false;
    this.stone = new CutStone("round", { samples });
    this.small = new CutStone("melee", { samples, bounces: 4, instances: MOST_SEATS });
    this.flecks = new Caustics(this.stone, 9, 7, "#f5f6f6");
    this.tip = new THREE.Mesh(new THREE.BufferGeometry(), createCuttingMaterial(5, { samples }));
    this.tip.material.uniforms.uCount.value = 5;
    this.tip.material.uniforms.uClear.value = 1;
    this.pivot.add(this.ring.group);
    this.shadow = new SoftShadow({ width: 11, height: 8, range: 3, blur: 0.62, opacity: 0.5 });
    this.stage.scene.add(
      this.pivot, this.stone.mesh, this.small.mesh, this.tip, this.blade.group,
      this.shadow.mesh, this.flecks.mesh, this.ember, this.dust.points,
    );
    this.shape("round");
    this.ready = true;
  }

  /** Gets everything ready to draw before it is needed, so nothing stutters the first time it appears. */
  async warm() {
    const all: [THREE.Object3D, boolean][] = [];
    this.stage.scene.traverse((o) => all.push([o, o.visible]));
    for (const [o] of all) o.visible = o !== this.ring.gem;
    const ready = this.stage.renderer.compileAsync(this.stage.scene, this.stage.camera);
    for (const [o, visible] of all) o.visible = visible;
    await ready;
  }

  point(x: number, y: number) {
    this.pointer.tx = x;
    this.pointer.ty = y;
  }

  /** Whether a point on the canvas, in CSS pixels, is on the diamond, or on the finished ring. */
  touches(x: number, y: number) {
    const { a, b, stage, stone } = this;
    if (this.still || this.before < 0) return false;
    const finished = this.before > 0.93;
    // While it is being set, the stone belongs to neither.
    if (!finished && this.before > 0.78) return false;
    if (finished) a.set(0, 0.25, 0).applyMatrix4(this.pivot.matrixWorld);
    else a.copy(stone.mesh.position);
    // The rough crystal is a good deal bigger than the diamond that comes out of it.
    const radius = finished ? 1.35 : this.ring.stoneSize * lerp(1.5, 1.15, span(this.before, ...CUTTING));
    b.setFromMatrixColumn(stage.camera.matrixWorld, 0).multiplyScalar(radius).add(a);
    a.project(stage.camera);
    b.project(stage.camera);
    const half = { x: stage.width / 2, y: stage.height / 2 };
    const reach = Math.max(28, Math.abs(b.x - a.x) * half.x);
    return Math.hypot((a.x + 1) * half.x - x, (1 - a.y) * half.y - y) < reach;
  }

  /** Spins what was pressed two whole turns, so it comes to rest just as it was. Pressing again adds more. */
  twirl() {
    const ring = this.before > 0.93;
    if (ring !== this.whirl.ring) this.whirl = { left: 0, speed: 0, ring };
    this.whirl.left = Math.min(this.whirl.left + TAU * 2, TAU * 6);
  }

  /** Gathers speed, then eases to a stop. */
  private spinDown(dt: number) {
    const { whirl } = this;
    if (!whirl.left) return;
    const pull = 3.4;
    const steps = Math.ceil(dt / 0.01);
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      whirl.speed += (pull * pull * whirl.left - 2 * pull * whirl.speed) * h;
      whirl.left -= whirl.speed * h;
    }
    if (Math.abs(whirl.left) < 0.001 && Math.abs(whirl.speed) < 0.01) whirl.left = whirl.speed = 0;
  }

  setMetal(metal: Metal) {
    this.metal = metal;
  }

  /** Unsets the old stone, rebuilds the head for the new cut, and sets the new one. */
  setCut(cut: Cut) {
    const current = this.pendingCut ?? this.cut;
    if (cut === current) return;
    if (this.still) {
      this.shape(cut);
      return;
    }
    this.pendingCut = cut;
    if (this.swapped) {
      this.swap = 0;
      this.swapped = false;
    }
  }

  private get smallMesh() {
    return this.small.mesh as unknown as THREE.InstancedMesh;
  }

  private shape(cut: Cut) {
    this.cut = cut;
    this.ring.setCut(cut);
    this.stone.setShape(cut);
    this.stone.mesh.scale.setScalar(this.ring.stoneSize);
    const { geometry, planes } = sawnTip(this.stone);
    this.tip.geometry.dispose();
    this.tip.geometry = geometry;
    planes.forEach((plane, i) => this.tip.material.uniforms.uPlanes.value[i].copy(plane));
    const { seats } = this.ring;
    this.smallMesh.count = seats.length;
    // Largest at the front, getting smaller round both sides, like a graduated necklace.
    const total = seats.reduce((sum, seat) => sum + seat.size, 0);
    const used = [0, 0];
    this.slots = seats.map(({ size }, i) => {
      const wide = (size / total) * TAU;
      const middle = used[i % 2] + wide / 2;
      used[i % 2] += wide;
      return TAU / 4 + (i % 2 ? middle : -middle);
    });
  }

  frame(p: number, dt: number) {
    const { stage, ring, pivot } = this;
    this.time += this.still ? 0 : dt;
    const t = this.time;
    const pointer = this.pointer;
    const ease = 1 - Math.exp(-dt * 4);
    pointer.x += (pointer.tx - pointer.x) * ease;
    pointer.y += (pointer.ty - pointer.y) * ease;

    this.spinDown(dt);

    const state = ringAt(p);
    let lift = 0;
    let fade = 1;
    if (!this.swapped) {
      this.swap += dt / TOTAL_SWAP;
      const s = this.swap;
      if (s >= 0.46 && this.pendingCut) {
        this.shape(this.pendingCut);
        this.pendingCut = null;
      }
      state.close = Math.min(state.close, Math.max(1 - span(s, 0, 0.13), span(s, 0.88, 1)));
      state.pave = Math.min(state.pave, Math.max(1 - span(s, 0.06, 0.38), span(s, 0.62, 0.92)));
      state.seats = Math.min(state.seats, Math.max(1 - span(s, 0.3, 0.4), span(s, 0.56, 0.7)));
      state.setting = Math.min(state.setting, Math.max(1 - span(s, 0.3, 0.46), span(s, 0.46, 0.66)));
      lift = s < 0.46 ? smooth(span(s, 0.1, 0.36)) : 1 - easeOut(span(s, 0.7, 0.9));
      fade = s < 0.46 ? 1 - smooth(span(s, 0.28, 0.42)) : smooth(span(s, 0.62, 0.74));
      if (s >= 1) this.swapped = true;
    }
    ring.update(state);

    // Colour changes flow through the metal instead of switching.
    const blend = this.still ? 1 : 1 - Math.exp(-dt * 6);
    for (const metal of ring.metals) blendMetal(metal, this.metal, blend);
    this.settingTarget.copy(metalColor(this.metal));
    const gem = this.stone.mesh.material.uniforms;
    gem.uSetting.value.lerp(this.settingTarget, blend);
    this.small.mesh.material.uniforms.uSetting.value.copy(gem.uSetting.value);

    // The opening shot is framed so the bar runs exactly margin to margin on a wide screen;
    // on a tall one it runs off both edges like a rule across the page.
    const aspect = stage.camera.aspect;
    const tall = clamp((1.15 - aspect) / 0.4);
    const barWidth = (BAR * stage.width) / (stage.width - gutter(stage.width) * 2);
    const heroHeight = lerp(Math.max(barWidth / aspect, 3.7), 2.9 / aspect, tall);
    const begun = smooth(span(p, 0.035, 0.15));
    // The widest screens can't be filled without cutting off the diamond, so there the bar starts
    // out longer. Stretched along its length, it looks no different.
    pivot.scale.x = lerp(Math.max(1, (heroHeight * aspect) / barWidth), 1, begun);

    const idle = this.still ? 0 : 1;
    const swayAmount = lerp(0.03, 0.12, smooth(span(p, 0.18, 0.3)));
    pivot.rotation.set(
      TILT(p) + pointer.y * swayAmount * 0.8,
      TURN(p) + Math.sin(t * 0.45) * swayAmount * idle + pointer.x * swayAmount * 1.4 - (this.whirl.ring ? this.whirl.left : 0),
      0,
    );
    pivot.updateMatrixWorld(true);

    // Camera.
    const height = lerp(heroHeight, Math.max(HEIGHT(p), WIDTH(p) / aspect), begun);
    const distance = distanceFor(height);
    const aloft = ALOFT(p);
    this.look.set(0, FOCUS(p), 0).applyMatrix4(pivot.matrixWorld);
    // Hold the bar two thirds of the way down whatever the screen shape.
    const heroFocus = 0.16 * height - 1;
    this.look.y = lerp(heroFocus, this.look.y, begun);
    this.look.lerp(ALOFT_AT, aloft);
    stage.camera.position.set(this.look.x, this.look.y, this.look.z + distance);
    stage.camera.lookAt(this.look);
    // Standing still, it has a place of its own beside the words instead of sharing the whole screen with them.
    const aside = this.still ? 0 : ASIDE(p);
    const shiftX = -0.17 * aside * (1 - tall) * stage.width;
    const shiftY = lerp(0, 0.13, tall) * aside * stage.height;
    stage.camera.setViewOffset(stage.width, stage.height, shiftX, shiftY, stage.width, stage.height);

    const cut = span(p, ...CUTTING);
    this.moveStone(p, cut, { height, distance, aspect, tall, heroFocus, lift, idle });
    gem.uFire.value = lerp(1.6, 3, smooth(cut));
    gem.uFade.value = fade;
    this.stone.mesh.material.transparent = fade < 1;
    this.stone.mesh.visible = fade > 0.002;
    this.moveTip(p);
    this.moveSmall(p, state.pave);

    // The paper sits close behind the bar, then falls back as the ring starts to turn.
    const back = smooth(span(p, 0.06, 0.28));
    const wall = lerp(-0.42, -1.75, back);
    this.shadow.mesh.position.set(this.look.x * 0.2 + 0.1, lerp(-0.18, -0.34, back) + aloft * ALOFT_AT.y, wall);
    this.shadow.opacity = lerp(0.42, 0.5, back);

    const at = this.stone.mesh.position;
    this.flecks.strength = Math.max(
      1 - smooth(span(p, 0.07, 0.17)),
      smooth(span(p, 0.49, 0.545)) * (1 - smooth(span(p, 0.57, 0.605))),
      smooth(span(p, 0.925, 0.965)) * 0.8 * (1 - lift) * fade,
    );
    this.flecks.crystal = 1 - smooth(span(cut, 0.1, 0.8));
    this.flecks.mesh.position.set(at.x * 0.7, at.y - 0.9 * (1 - aloft) - 0.35 * aloft, wall - 0.01);
    this.flecks.render(stage.renderer);

    // Light from the hot seam spilling onto the paper behind it.
    this.ember.position.set(0, 1, 0).applyMatrix4(pivot.matrixWorld);
    this.ember.position.z -= 0.25;
    this.ember.material.opacity = state.heat * 0.5;
    this.ember.visible = state.heat > 0.002;
    this.ember.scale.setScalar(lerp(0.9, 1.9, state.heat) * (1 + Math.sin(t * 9) * 0.015 * idle));

    if (!this.still) this.throwDust(p, dt, state, cut);
    this.dust.frame(dt, (stage.height * stage.renderer.getPixelRatio()) / 2 / Math.tan((FOV * Math.PI) / 360));

    this.shadow.render(stage.renderer, stage.scene, [this.ember, this.flecks.mesh, this.dust.points]);
    stage.render();
    if (!this.still) stage.pace(dt);
    this.before = p;
  }

  /** Beside the headline as a rough crystal, up out of the way, cut, then down into its prongs. */
  private moveStone(
    p: number,
    cut: number,
    v: { height: number; distance: number; aspect: number; tall: number; heroFocus: number; lift: number; idle: number },
  ) {
    const { ring, pivot, stone } = this;
    const t = this.time;
    stone.cut(cut);

    const heroZ = lerp(2.5, 3.9, v.tall);
    const near = (v.distance - heroZ) / v.distance;
    const reachX = v.height * v.aspect * 0.5 * near;
    const reachY = v.height * 0.5 * near;
    this.hero.set(
      lerp(0.46, 0.3, v.tall) * reachX,
      v.heroFocus + lerp(0.44, 0.4, v.tall) * reachY + Math.sin(t * 0.7) * 0.03 * v.idle,
      heroZ,
    );
    const leave = smoother(span(p, 0.03, 0.17));
    const drop = smoother(span(p, 0.785, 0.868));
    const at = stone.mesh.position;
    at.lerpVectors(this.hero, ALOFT_AT, leave);
    at.y += Math.sin(t * 0.9) * 0.02 * leave * (1 - drop) * v.idle;
    this.a.set(0, ring.seat + v.lift * 1.5, 0).applyMatrix4(pivot.matrixWorld);
    // It comes down over the ring, not from wherever it was being cut.
    this.b.set(0, ring.seat + 1.5, 0).applyMatrix4(pivot.matrixWorld);
    at.lerp(this.b, smooth(span(p, 0.6, 0.76)));
    at.lerp(this.a, drop);

    // On the wheel the face being cut is turned toward us; off it, the stone drifts.
    const working = smooth(span(p, 0.3, 0.35)) * (1 - smooth(span(p, 0.535, 0.58)));
    const drift = Math.sin(t * 0.21) * 1.5 * v.idle * (1 - working) * (1 - drop) + v.lift * 0.9 - (this.whirl.ring ? 0 : this.whirl.left);
    this.lean.setFromAxisAngle(X, lerp(lerp(0.3, LEAN(cut), smooth(span(p, 0.1, 0.34))), 0.5, smooth(span(p, 0.58, 0.68))));
    this.q.setFromAxisAngle(Z, lerp(-0.2, 0, leave));
    this.lean.premultiply(this.q);
    stone.mesh.quaternion.copy(this.lean).multiply(this.q.setFromAxisAngle(Y, this.spin(cut) + drift));
    // Ends up square to the ring.
    this.q.copy(pivot.quaternion).multiply(this.r.setFromAxisAngle(Y, v.lift * 0.9));
    stone.mesh.quaternion.slerp(this.q, drop);
    stone.mesh.material.uniforms.uSet.value = drop * (1 - v.lift);
    stone.mesh.updateMatrixWorld();
  }

  /** Which way round the stone is held at each stage. It ends a whole number of turns from where it began. */
  private spin(cut: number) {
    return CutStone.facing(cut) - 0.35 * (1 - smooth(cut));
  }

  /** The saw goes through the crystal and its point comes away. */
  private moveTip(p: number) {
    const { stone, tip, blade } = this;
    const size = this.ring.stoneSize;
    const sawn = lerp(...CUTTING, SAWN);
    const enter = smooth(span(p, 0.342, sawn));
    const leave = smooth(span(p, sawn + 0.004, sawn + 0.036));
    blade.group.visible = enter > 0.001 && leave < 0.999;
    if (blade.group.visible) {
      const x = lerp(3.6, 0.36, enter) + leave * 3.4;
      blade.group.position.set(x, stone.table * size, 0).applyQuaternion(this.lean).add(stone.mesh.position);
      blade.group.quaternion.copy(this.lean);
      blade.hub.rotation.y = this.time * 11;
    }

    const away = span(p, sawn, 0.415);
    tip.visible = p >= sawn && p < 0.42;
    if (tip.visible || (p > sawn && p < 0.52)) {
      const rise = easeOut(away);
      // Keeps the lean it had on the saw, however the big piece is held after that.
      tip.quaternion.setFromAxisAngle(X, LEAN(SAWN) + 0.12 * rise);
      tip.position.set(0.12 * rise, 0.07 * smooth(span(away, 0, 0.3)) + 0.3 * rise, 0.1 * rise).applyQuaternion(tip.quaternion).add(stone.mesh.position);
      tip.quaternion.multiply(this.q.setFromAxisAngle(Z, -0.14 * rise)).multiply(this.r.setFromAxisAngle(Y, this.spin(SAWN) + rise * 0.7));
      tip.scale.setScalar(size);
      tip.updateMatrixWorld();
      const gone = smooth(span(p, 0.4, 0.42));
      tip.material.uniforms.uFade.value = 1 - gone;
      tip.material.uniforms.uFire.value = 1.6;
      tip.material.transparent = gone > 0;
      tip.material.depthWrite = gone === 0;
    }
  }

  /**
   * The offcut breaks into small crystals, which are cut as they circle the big stone,
   * wait above the ring as it is built, then go to their seats one after another.
   */
  private moveSmall(p: number, pave: number) {
    const { ring, small, stone, scratch, pivot } = this;
    const mesh = this.smallMesh;
    mesh.visible = p > 0.398;
    if (!mesh.visible) return;
    small.cut(span(p, 0.44, 0.545));
    small.mesh.material.uniforms.uSet.value = 0.6 * smooth(span(pave, 0.2, 1));
    const n = ring.seats.length;
    const down = smoother(span(p, 0.555, 0.635));
    const radius = lerp(0.86, 0.74, down);
    const sway = Math.sin(this.time * 0.35) * 0.1;
    // The circle faces us around the stone, then lies flat above the ring like a crown.
    this.a.set(0, 1.94, 0).applyMatrix4(pivot.matrixWorld);
    this.a.lerpVectors(ALOFT_AT, this.a, down);
    this.turnTo.setFromAxisAngle(X, lerp(Math.PI / 2 - 0.24, 0.34, down));
    for (let i = 0; i < n; i++) {
      const seat = ring.seats[i];
      const angle = this.slots[i] + sway;
      this.b.set(Math.cos(angle), 0, Math.sin(angle)).applyQuaternion(this.turnTo);
      // Faces us in the circle; once it lies flat, faces outward and a little up.
      this.d.copy(Z).addScaledVector(this.b, 0.35);
      this.c.copy(this.b).addScaledVector(Y, 0.55).addScaledVector(Z, 0.5);
      this.d.lerp(this.c, down).normalize();
      this.b.multiplyScalar(radius).add(this.a);
      this.q.setFromUnitVectors(Y, this.d);

      const out = smoother(span(p, 0.402 + chance(i, 1) * 0.016, 0.448 + chance(i, 1) * 0.02));
      if (out < 1) {
        // Somewhere inside the piece that was sawn off.
        const up = 1 - Math.sqrt(chance(i, 2));
        const room = 0.62 * (1 - up);
        const way = chance(i, 3) * TAU;
        this.c.set(Math.cos(way) * room * chance(i, 4), stone.table + 0.16 + up * 0.85, Math.sin(way) * room * chance(i, 4));
        this.c.applyMatrix4(this.tip.matrixWorld);
        this.b.lerpVectors(this.c, this.b, out);
      }

      const s = settling(i, n, pave);
      if (s > 0) {
        const go = smoother(s);
        const { position, facing } = seat;
        this.c.copy(position).applyMatrix4(pivot.matrixWorld);
        this.d.copy(facing).applyQuaternion(pivot.quaternion);
        // Swings round to come straight down onto its seat.
        scratch.position.copy(this.c).addScaledVector(this.d, 0.5);
        const u = 1 - go;
        this.b.multiplyScalar(u * u).addScaledVector(scratch.position, 2 * u * go).addScaledVector(this.c, go * go);
        this.q.slerp(this.r.setFromUnitVectors(Y, this.d), smooth(span(go, 0.1, 0.8)));
      }
      scratch.position.copy(this.b);
      scratch.quaternion.copy(this.q).multiply(this.r.setFromAxisAngle(Y, i * 0.7 + (1 - out) * 5 + (1 - s) * this.time * 0.5));
      scratch.scale.setScalar(seat.size * lerp(0.2, 1, smooth(span(p, 0.398, 0.424))) * lerp(1.18, 1, smooth(s)));
      scratch.updateMatrix();
      mesh.setMatrixAt(i, scratch.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private throwDust(p: number, dt: number, state: RingState, cut: number) {
    const moved = this.before < 0 ? 0 : Math.abs(p - this.before);
    const { a, b } = this;
    const kick = (strength: number, up: number) =>
      b.set((Math.random() - 0.5) * 2, Math.random() * up, (Math.random() - 0.35) * 1.4).multiplyScalar(strength * (0.4 + Math.random()));

    // Sparks while the torch is on the seam, whether or not anyone is scrolling.
    for (let n = state.heat > 0.35 ? state.heat * 46 * dt + Math.random() : 0; n >= 1; n--) {
      a.set((Math.random() - 0.5) * 0.12, 1.05, (Math.random() - 0.5) * 0.12).applyMatrix4(this.pivot.matrixWorld);
      this.dust.throw(a, kick(1.5, 1.6), { color: this.spark, size: 0.008 + Math.random() * 0.012, seconds: 0.35 + Math.random() * 0.5, fall: 3.2 });
    }
    // Grit off the face being ground, only while it is actually being ground.
    if (cut > 0 && cut < 1 && this.stone.working.lengthSq() > 0) {
      for (let n = Math.min(6, moved * 2600); n > Math.random(); n--) {
        a.copy(this.stone.working).applyMatrix4(this.stone.mesh.matrixWorld);
        this.dust.throw(a, kick(0.7, 0.7), { color: this.ash, size: 0.004 + Math.random() * 0.008, seconds: 0.4 + Math.random() * 0.7, fall: 0.9 });
      }
    }
    // And from the saw, where the blade meets the crystal.
    if (p > 0.352 && p < lerp(...CUTTING, SAWN)) {
      for (let n = Math.min(8, moved * 5200); n > Math.random(); n--) {
        a.copy(this.blade.group.position);
        a.x += Math.random() * 0.25 - 0.86;
        a.z += 0.18;
        this.dust.throw(a, kick(0.8, 0.5), { color: this.ash, size: 0.004 + Math.random() * 0.009, seconds: 0.5 + Math.random() * 0.6, fall: 1.4 });
      }
    }
  }

  /** Redraws the finished ring when nothing is animating, for reduced motion. */
  refresh() {
    if (this.still) this.frame(1, 0);
  }

  dispose() {
    this.stage.release();
    this.ring.dispose();
    this.stone.dispose();
    this.small.dispose();
    this.tip.geometry.dispose();
    this.tip.material.dispose();
    this.blade.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      part.material.map?.dispose();
      part.material.dispose();
    });
    this.dust.dispose();
    this.shadow.dispose();
    this.flecks.dispose();
    this.ember.material.map?.dispose();
    this.ember.material.dispose();
    this.stage.dispose();
  }
}
