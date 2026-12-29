import * as THREE from "three";
import type { Cut } from "@/lib/jewel/cuts";
import { Dust } from "@/lib/jewel/dust";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { clamp, lerp, pulse, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { Palette, stones, type Placement } from "@/lib/jewel/parts";
import { v } from "@/lib/jewel/pieces";
import { SoftShadow } from "@/lib/jewel/shadow";
import { FOV } from "@/lib/jewel/stage";
import { createMetal, type Setup } from "@/lib/jewel/studio";
import { films } from ".";
import { bent, Pen, shopfront, STEP } from "./pen";
import { cedar, curl, detroit, EYE, maple } from "./places";
import { patch } from "./reveal";
import { BaseScene, chance, samplesHere } from "./scene";
import { SetRing } from "./set-ring";

/** Thickness of the wire. */
const WIRE = 0.023;
const SIDES = 10;

/** The fire. */
function flame(pen: Pen, x: number) {
  pen.begin(x);
  pen.line(0.7, 0);
  pen.through([[0.36, 0.14], [0.2, 0.5], [0.3, 0.86], [0.46, 1.1], [0.5, 1.36]]).gem(0.04);
  pen.through([[0.6, 1.2], [0.68, 1.02], [0.76, 1.24], [0.8, 1.6], [0.94, 1.98], [1.16, 2.26]]).gem(0.06);
  pen.through([[1.12, 1.94], [1.2, 1.6], [1.36, 1.32], [1.44, 1.12], [1.5, 1.3], [1.6, 1.56]]).gem(0.04);
  pen.through([[1.68, 1.2], [1.78, 0.84], [1.76, 0.44], [1.56, 0.14], [1.24, 0.03], [0.92, 0.1], [0.74, 0.34], [0.8, 0.64], [0.96, 0.86], [1.04, 1.12]]).gem(0.05);
  pen.through([[1.14, 0.86], [1.28, 0.62], [1.32, 0.36], [1.2, 0.16], [1.3, 0.03], [1.56, 0], [1.9, 0]]);
  pen.line(2.72, 0);
}

/** Where each drawing starts, and how wide it is. */
const CEDAR = 5.9, MAPLE = 11, DETROIT = 16.8, FLAME = 24.8, SHOP = 29.7;
/** The ring stands on the line at the end of it. */
const RING_X = 35.2;
/** The plain runs of wire between drawings, and how much of each is taken up when we stand back to see them all. */
const SLACK = [
  [3.6, CEDAR, 1.6], [CEDAR + 2.76, MAPLE + 0.3, 1.75], [MAPLE + 2.4, DETROIT, 2.8], [DETROIT + 5, FLAME + 0.2, 2.3], [FLAME + 2.75, SHOP + 0.1, 1.5], [SHOP + 2.8, RING_X - 1, 0.9],
] as const;
const TURNS = 4;

type Way = {
  points: THREE.Vector3[];
  gems: { at: number; size: number }[];
  /** How far along the wire each part starts and ends. */
  marks: Record<"hero" | "cedar" | "maple" | "detroit" | "flame" | "gap" | "shop" | "coil" | "end", number>;
};

/** The whole line, from under the headline to the last turn round the ring. */
function draw(): Way {
  const pen = new Pen().from(-9, 0);
  const hero = curl(pen);
  const mark = (make: () => void) => {
    make();
    return pen.points.length - 1;
  };
  const c = mark(() => cedar(pen, CEDAR));
  const m = mark(() => (pen.begin(0).line(MAPLE, 0), maple(pen, MAPLE)));
  const d = mark(() => (pen.begin(0).line(DETROIT, 0), detroit(pen, DETROIT)));
  const f = mark(() => (pen.begin(0).line(FLAME, 0), flame(pen, FLAME)));
  const s = mark(() => (pen.begin(0).line(SHOP, 0), shopfront(pen, SHOP)));
  pen.begin(0).line(RING_X, 0);
  const coil = pen.points.length - 1;
  const { points: soft, far } = bent(pen);
  const start = far[coil];
  const around = TURNS * TAU;
  const n = Math.ceil(around / STEP);
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * around;
    soft.push(v(RING_X + Math.sin(a), 1 - Math.cos(a), lerp(0, -0.17, smooth(clamp(a / 1.2))) + 0.34 * (i / n) * smooth(clamp(a / 1.2))));
    far.push(start + a);
  }
  return {
    points: soft,
    gems: pen.gems.map(({ at, size }) => ({ at: far[at], size })),
    marks: { hero: far[hero], cedar: far[c], maple: far[m], detroit: far[d], flame: far[f], gap: far[f - 30], shop: far[s], coil: start, end: far[far.length - 1] },
  };
}

/** How far above its place the diamond waits while the prongs go up. */
const HOVER = 0.72;

const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

/** Camera: what is in the middle of the shot, and how much there is round it. */
const MIDDLE = { cedar: CEDAR + 1.38, maple: MAPLE + 1.32, detroit: DETROIT + 2.45, flame: FLAME + 1.25, shop: SHOP + 1.4 };
const NAMES: [string, number][] = [["Lebanon", MIDDLE.cedar], ["Toronto", MIDDLE.maple], ["Detroit", MIDDLE.detroit], ["The fire", FLAME + 1], ["Westland", MIDDLE.shop]];

/** Takes up some of the slack between the drawings, so they stand closer together. The ring's end stays put. */
const gather = (x: number, amount: number) => {
  if (!amount) return x;
  let to = x;
  for (const [a, b, slack] of SLACK) to += amount * slack * clamp((b - x) / (b - a));
  return to;
};

/** One gold wire, drawn out by a diamond, that is the story of Sam's life until it winds up into a ring. */
export class Line extends BaseScene {
  protected readonly steps = films.line.steps;
  private readonly way = draw();
  private readonly far: number[] = [];
  private readonly grid: Grid;
  private readonly wire: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly look = {
    uHead: { value: 0 }, uTail: { value: 0 }, uFuse: { value: 0 }, uHot: { value: new THREE.Vector4(0, 0, 0, 0) }, uBurn: { value: new THREE.Vector3(0, 0, 0) }, uTime: { value: 0 },
    uMelt: { value: 0 }, uGap: { value: new THREE.Vector2(-9, 0) }, uGather: { value: 0 }, uFar: { value: 1 },
    uSlack: { value: SLACK.map(([a, b, slack]) => v(a, b, slack)) },
  };
  private readonly palette: Palette;
  private readonly gems: THREE.InstancedMesh;
  private readonly places: Placement[];
  private readonly ring: SetRing;
  private readonly holder = new THREE.Group();
  private readonly shadow: SoftShadow;
  private readonly names: THREE.Group;
  private setup: Setup = "wall";
  private readonly dust = new Dust();
  private readonly ember = new THREE.Color("#ff8a2c");
  private readonly head: (p: number) => number;
  private readonly tail: (p: number) => number;
  private readonly x: (p: number) => number;
  private readonly s = {
    at: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), one: new THREE.Vector3(),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), m: new THREE.Matrix4(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, way } = this;
    const { points, marks } = way;
    stage.light("wall");
    const samples = samplesHere();

    this.far.push(0);
    for (let i = 1; i < points.length; i++) this.far.push(this.far[i - 1] + points[i].distanceTo(points[i - 1]));
    this.grid = new Grid(points.length, SIDES);
    writeWire(this.grid, points, WIRE);
    const centre = new Float32Array(points.length * SIDES * 3);
    const along = new Float32Array(points.length * SIDES * 2);
    points.forEach((p, i) => {
      for (let j = 0; j < SIDES; j++) {
        p.toArray(centre, (i * SIDES + j) * 3);
        along[(i * SIDES + j) * 2] = this.far[i];
        along[(i * SIDES + j) * 2 + 1] = this.far[i] > marks.coil ? 1 : 0;
      }
    });
    this.grid.geometry.setAttribute("centre", new THREE.BufferAttribute(centre, 3));
    this.grid.geometry.setAttribute("along", new THREE.BufferAttribute(along, 2));
    this.wire = new THREE.Mesh(this.grid.geometry, this.gold());
    this.wire.frustumCulled = false;
    this.metals = [this.wire.material];

    this.palette = new Palette("yellow", samples);
    this.settings = [this.palette.setting];
    this.places = way.gems.map(({ at, size }) => ({ position: this.on(at, new THREE.Vector3()), facing: v(0, 0.16, 1).normalize(), size }));
    this.gems = stones(this.palette, this.places);

    this.ring = new SetRing({ samples, still });
    this.ring.group.position.y = -1;
    this.holder.position.set(RING_X, 1, 0);
    this.ring.group.position.set(0, 0, 0);
    this.holder.add(this.ring.group);

    // The pen goes quickly between the drawings and takes its time over them.
    const { hero, cedar, maple, detroit, flame, shop, coil, end } = marks;
    const starts = (x: number) => this.far[way.points.findIndex((p, i) => this.far[i] > hero + 3 && p.x > x)];
    this.head = track([
      [0, hero], [0.03, hero], [0.08, starts(CEDAR) - 0.6], [0.098, starts(CEDAR) + 0.5], [0.178, cedar], [0.215, cedar + 0.5], [0.246, starts(MAPLE) + 0.5], [0.322, maple], [0.355, maple + 0.4],
      [0.386, starts(DETROIT) - 0.2], [0.482, detroit], [0.505, detroit + 0.4], [0.528, starts(FLAME) + 0.4], [0.584, flame], [0.632, flame], [0.668, starts(SHOP) - 0.2], [0.752, shop], [0.775, shop + 0.3],
      [0.81, coil], [0.866, end], [1, end],
    ]);
    this.tail = track([[0, 0], [0.8, 0], [0.818, cedar * 0.5], [0.87, coil + 0.4], [1, coil + 0.4]]);
    this.x = track([
      [0, 0], [0.04, 0], [0.105, MIDDLE.cedar], [0.2, MIDDLE.cedar], [0.256, MIDDLE.maple], [0.345, MIDDLE.maple], [0.4, MIDDLE.detroit], [0.498, MIDDLE.detroit],
      [0.546, MIDDLE.flame], [0.632, MIDDLE.flame], [0.682, MIDDLE.shop], [0.765, MIDDLE.shop], [0.875, RING_X], [1, RING_X],
    ]);
    this.names = this.label();
    this.shadow = new SoftShadow({ width: 9, height: 6.4, range: 1.6, blur: 0.2, opacity: 0.5, resolution: 768 });
    stage.scene.add(this.wire, this.gems, this.holder, this.shadow.mesh, this.names, this.dust.points);
    this.done();
  }

  /** The name of each place, for when they are all in view. */
  private label() {
    const group = new THREE.Group();
    const face = getComputedStyle(document.documentElement).getPropertyValue("--font-display") || "serif";
    for (const [text, x] of NAMES) {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 96;
      const c = canvas.getContext("2d")!;
      c.font = `64px ${face}, serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#16181a";
      c.fillText(text, 256, 48);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 0.6),
        new THREE.MeshBasicMaterial({ map: this.keep(map), transparent: true, depthWrite: false, toneMapped: false }),
      );
      plane.position.set(x, -0.62, 0);
      plane.userData.x = x;
      group.add(plane);
    }
    return group;
  }

  private gold() {
    const metal = createMetal("yellow", { roughness: 0.14 });
    patch(metal, "line", (shader) => {
      Object.assign(shader.uniforms, this.look);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute vec3 centre;
          attribute vec2 along;
          uniform float uHead, uTail, uFuse, uGather, uFar;
          uniform vec2 uGap;
          uniform vec3 uSlack[${SLACK.length}];
          varying vec3 vSpot;
          varying float vAlong;
          varying float vCoil;
          // Rounds the wire off where it stops.
          float tip(float left) { float k = clamp(1.0 - left / ${WIRE.toFixed(3)}, 0.0, 1.0); return left <= 0.0 ? 0.0 : sqrt(1.0 - k * k); }`,
        )
        .replace(
          "#include <begin_vertex>",
          `vAlong = along.x;
          vCoil = along.y;
          float thick = tip(uHead - along.x) * tip(along.x - uTail);
          float gap = abs(along.x - uGap.x) - uGap.y;
          if (uGap.y > 0.0) thick *= tip(gap);
          // Wound on, the turns run together into one thick bar.
          thick *= mix(uFar, ${(0.082 / WIRE).toFixed(3)}, along.y * uFuse);
          vec3 middle = centre;
          middle.z *= 1.0 - along.y * uFuse;
          for (int i = 0; i < ${SLACK.length}; i++) {
            middle.x += uGather * uSlack[i].z * clamp((uSlack[i].y - centre.x) / (uSlack[i].y - uSlack[i].x), 0.0, 1.0);
          }
          vec3 transformed = middle + (position - centre) * thick;
          vSpot = middle;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying float vAlong;\nvarying float vCoil;\nuniform float uMelt;\nuniform vec4 uHot;\nuniform vec3 uBurn;\nuniform float uTime;")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          // Where the torch is, and the drawing that is on fire.
          float reach = distance(vSpot, uHot.xyz);
          float glow = uHot.w * exp(-reach * reach * 9.0);
          float inFire = smoothstep(uBurn.x - 0.3, uBurn.x + 0.5, vAlong) * smoothstep(uBurn.y + 0.35, uBurn.y - 0.1, vAlong);
          float flicker = 0.72 + 0.28 * sin(vSpot.y * 7.0 - uTime * 6.0 + 1.6 * sin(vSpot.x * 5.0 + uTime * 2.3));
          glow = max(max(glow, uBurn.z * inFire * flicker), uMelt * vCoil);
          diffuseColor.rgb *= 1.0 - 0.8 * min(glow, 1.0);
          totalEmissiveRadiance += vec3(1.0, 0.2, 0.01) * glow + vec3(0.2, 0.5, 0.08) * pow(glow, 3.0);`,
        );
    });
    return metal;
  }

  /** The place a distance along the wire. */
  private on(at: number, to: THREE.Vector3) {
    const { points } = this.way;
    const { far } = this;
    let low = 0, high = far.length - 1;
    if (at <= 0) return to.copy(points[0]);
    if (at >= far[high]) return to.copy(points[high]);
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (far[mid] <= at) low = mid;
      else high = mid;
    }
    return to.lerpVectors(points[low], points[high], (at - far[low]) / (far[high] - far[low]));
  }

  setCut(cut: Cut) {
    super.setCut(cut);
    this.ring.setCut(cut);
  }

  touches(x: number, y: number) {
    if (this.still || this.before < 0) return false;
    if (this.before > 0.93) return this.near(x, y, this.s.a.setFromMatrixPosition(this.holder.matrixWorld), 1.35);
    const { gem } = this.ring.model;
    return this.near(x, y, this.s.a.setFromMatrixPosition(gem.matrixWorld), Math.max(0.12, gem.getWorldScale(this.s.one).x));
  }

  protected draw(p: number, dt: number) {
    const { stage, way, look, s, ring, holder, pointer, tall } = this;
    const { marks } = way;
    const { aspect } = stage.camera;
    const idle = this.still ? 0 : 1;
    const t = this.time * idle;
    look.uTime.value = t;

    // Camera. It goes along with the pen, falls back to take in the whole line, then goes to the ring.
    const opening = 1 - smooth(span(p, 0.035, 0.1));
    const wide = smoother(span(p, 0.762, 0.8)) * (1 - smoother(span(p, 0.824, 0.875)));
    const close = Math.max(HEIGHT(p), lerp(ROOM(p), WIDTH(p), tall) / aspect);
    // The whole of it on a computer. A phone is too narrow for that, so there it is as much as can still be made out.
    const height = lerp(lerp(close, lerp(22.6 / aspect, 11.5 / aspect, tall), wide), lerp(3.6, 4.2, tall), opening);
    const half = (height * aspect) / 2;
    look.uGather.value = wide;
    look.uFar.value = 1 + wide * lerp(0.55, 1.3, tall);
    // At the top of the page the wire is the line under the headline, 66% of the way down.
    const start = lerp(2.62 - half * 0.9, 1.56, tall);
    const across = lerp(this.x(p), RING_X + 1.4 - lerp(11, 5.4, tall), wide);
    s.at.set(lerp(across, start, opening), lerp(lerp(FOCUS(p), 0.75, wide), 0.16 * height, opening), 0);
    this.shoot(s.at, height);
    stage.camera.position.x += pointer.x * 0.2;
    stage.camera.position.y -= pointer.y * 0.14;
    stage.camera.lookAt(s.at);
    this.aside((1 - opening) * (1 - wide * (1 - tall)));
    stage.camera.updateMatrixWorld();
    this.names.visible = wide > 0.01 && tall < 1;
    if (this.names.visible) {
      const there = smooth(span(p, 0.784, 0.8));
      for (const plane of this.names.children as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[]) {
        const { x } = plane.userData;
        plane.position.x = gather(x, wide);
        // Each goes as the wire above it is pulled away.
        plane.material.opacity = there * (1 - tall) * (1 - smooth(span(p, 0.812 + (x / RING_X) * 0.022, 0.822 + (x / RING_X) * 0.022)));
      }
    }

    // The wire.
    const head = this.head(p);
    const tail = this.tail(p);
    look.uHead.value = head;
    look.uTail.value = tail;
    const fuse = smoother(span(p, 0.862, 0.892));
    look.uFuse.value = fuse;
    look.uMelt.value = pulse(p, 0.858, 0.874, 0.88, 0.893) * 1.05;
    // The drawings lie flat, and are lit from the front. The ring stands up. While it glows, the change can't be seen.
    const setup: Setup = p < 0.877 && !this.still ? "wall" : "floor";
    if (setup !== this.setup) stage.light((this.setup = setup));
    this.wire.visible = p < 0.892;
    const ringAt = (at: number) => {
      let low = 0, high = this.far.length - 1;
      while (high - low > 1) {
        const mid = (low + high) >> 1;
        if (this.far[mid] <= at) low = mid;
        else high = mid;
      }
      return low;
    };
    // Nothing is drawn that isn't there yet, or that is far off to the left.
    const left = wide > 0 ? 0 : this.far.findIndex((_, i) => way.points[i].x > s.at.x - half * 1.4 - 0.6);
    const first = Math.max(ringAt(tail), left, 0);
    const last = Math.min(ringAt(head) + 2, this.far.length - 1);
    this.grid.geometry.setDrawRange(first * SIDES * 6, Math.max(0, last - first) * SIDES * 6);

    // The fire takes hold as the flame is drawn. The wire parts there, and is soldered together again.
    const burn = smooth(span(p, 0.528, 0.575)) * (1 - smooth(span(p, 0.628, 0.668)));
    look.uBurn.value.set(marks.detroit + 3.4, marks.gap + 0.1, burn);
    const parted = smooth(span(p, 0.586, 0.604)) * (1 - smooth(span(p, 0.634, 0.65)));
    look.uGap.value.set(marks.gap, parted * 0.24);
    const torch = smooth(span(p, 0.63, 0.645)) * (1 - smooth(span(p, 0.655, 0.7)));
    this.on(marks.gap, s.a);
    look.uHot.value.set(s.a.x, s.a.y, s.a.z, torch * 1.15);

    // The ring takes over from the coil once the turns have run together.
    const shown = smoother(span(p, 0.88, 0.955));
    holder.rotation.set(
      0.42 * shown + pointer.y * 0.1 * shown,
      (-0.6 + Math.sin(t * 0.45) * 0.12 + pointer.x * 0.2) * shown + (1 - shown) * Math.sin(Math.PI * shown) * 0.6 - this.whirl.left * (p > 0.93 ? 1 : 0),
      0,
    );
    holder.updateMatrixWorld(true);
    const blend = this.still ? 1 : 1 - Math.exp(-dt * 6);
    ring.recolor(this.metal, blend);
    const set = smoother(span(p, 0.912, 0.945));
    ring.update(
      {
        shape: smooth(span(p, 0.886, 0.908)), polish: 1, setting: span(p, 0.892, 0.93), seats: span(p, 0.91, 0.935), pave: span(p, 0.918, 0.955), close: span(p, 0.938, 0.958),
      },
      dt, set, HOVER,
    );
    for (const part of ring.model.group.children) if (part !== ring.model.gem) part.visible = p >= 0.892 || this.still;

    this.leadOn(p, head, t, wide);
    this.setGems(p, head, tail, t, wide);
    if (!this.still) this.throwEmbers(burn, torch, dt);
    this.dust.frame(dt, (stage.height * stage.renderer.getPixelRatio()) / 2 / Math.tan((FOV * Math.PI) / 360));

    // From far off it would be lost, and it doesn't know the drawings have moved together.
    const near = 1 - smooth(span(wide, 0, 0.12));
    this.shadow.mesh.position.set(s.at.x + 0.06, s.at.y - 0.1, lerp(-0.34, -1.75, shown));
    this.shadow.opacity = lerp(0.5, 0.42, shown) * near;
    this.shadow.mesh.visible = near > 0.01;
    if (this.shadow.mesh.visible) this.shadow.render(stage.renderer, stage.scene, [this.dust.points, this.names]);
  }

  /** Embers rising off the fire, and sparks off the torch. */
  private throwEmbers(burn: number, torch: number, dt: number) {
    const { s, way } = this;
    for (let n = burn > 0.2 ? burn * 26 * dt + Math.random() : 0; n >= 1; n--) {
      this.on(lerp(way.marks.detroit + 3.6, way.marks.gap - 0.6, Math.random()), s.a);
      s.b.set((Math.random() - 0.5) * 0.3, 0.5 + Math.random() * 0.7, (Math.random() - 0.2) * 0.4);
      this.dust.throw(s.a, s.b, { color: this.ember, size: 0.008 + Math.random() * 0.018, seconds: 0.8 + Math.random() * 1.1, fall: -0.9 });
    }
    for (let n = torch > 0.3 ? torch * 50 * dt + Math.random() : 0; n >= 1; n--) {
      this.on(way.marks.gap, s.a);
      s.b.set((Math.random() - 0.5) * 2.4, Math.random() * 1.9, Math.random() * 1.2);
      this.dust.throw(s.a, s.b, { color: this.ember, size: 0.008 + Math.random() * 0.012, seconds: 0.35 + Math.random() * 0.4, fall: 3.4 });
    }
  }

  /** The diamond goes ahead of the wire, and ends up over the ring. */
  private leadOn(p: number, head: number, t: number, wide: number) {
    const { ring, s, tall } = this;
    // Past here the ring looks after it.
    if (p >= 0.912) return;
    const { model } = ring;
    this.on(head, s.a);
    s.a.x = gather(s.a.x, wide);
    const opening = 1 - smooth(span(p, 0.03, 0.07));
    // It starts off sitting in the middle of the curl.
    s.a.lerp(s.b.set(...EYE, 0.12), 1 - smoother(span(p, 0.026, 0.052)));
    s.a.z += 0.09;
    const waits = smooth(span(p, 0.575, 0.6)) * (1 - smooth(span(p, 0.62, 0.634)));
    const leaves = smoother(span(p, 0.848, 0.906));
    s.b.set(0, model.seat + HOVER, 0).applyMatrix4(model.group.matrixWorld);
    s.a.lerp(s.b, leaves);
    s.a.y += Math.sin(t * 0.8) * 0.02 * opening - 0.012 * waits;
    // Face up a little toward us, turning as it goes.
    s.q.setFromAxisAngle(X, lerp(0.62, 0, leaves));
    s.q.multiply(s.r.setFromAxisAngle(Y, head * 0.6 * (1 - leaves) + t * 0.4 * (1 - leaves) - this.whirl.left));
    const size = lerp(lerp(0.13, lerp(0.35, 0.33, tall), opening) * (1 + wide * 0.9), model.stoneSize, leaves);
    ring.model.gem.visible = true;
    ring.model.gem.material.uniforms.uSet.value = 0;
    ring.hold(s.a, s.q, size);
  }

  /** Each drawing has diamonds along it. They ride the wire in as it is wound up. */
  private setGems(p: number, head: number, tail: number, t: number, wide: number) {
    const { way, s, gems, places } = this;
    gems.visible = p < 0.9;
    if (!gems.visible) return;
    const swept = tail > 0.5;
    way.gems.forEach(({ at, size }, i) => {
      const here = swept ? Math.max(at, Math.min(tail + 0.1 + i * 0.112, way.marks.end)) : at;
      this.on(here, s.a);
      s.a.x = gather(s.a.x, wide);
      const pop = span(head - at, 0.12, 0.9);
      const back = 1 + 2.2 * Math.pow(pop - 1, 3) + 1.2 * Math.pow(pop - 1, 2);
      const gone = smooth(span(here, way.marks.coil - 0.4, way.marks.coil + 2)) * (swept ? 1 : 0);
      s.a.z += WIRE * 1.1 + size * 0.3;
      s.b.copy(places[i].facing);
      s.b.x += Math.sin(t * 0.9 + i * 1.7) * 0.16;
      s.b.y += Math.sin(t * 0.7 + i * 2.3) * 0.12;
      s.q.setFromUnitVectors(Y, s.b.normalize()).multiply(s.r.setFromAxisAngle(Y, chance(i, 3) * TAU));
      s.m.compose(s.a, s.q, s.one.setScalar(Math.max(1e-5, lerp(size, 0.05, Math.min(1, Math.max(0, here - at) * 4)) * (pop > 0 ? back : 0) * (1 - gone) * (1 + wide * 0.5))));
      gems.setMatrixAt(i, s.m);
    });
    gems.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.ring.dispose();
    this.palette.dispose();
    this.dust.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}

const HEIGHT = track([[0, 3.5], [0.2, 3.3], [0.35, 3.3], [0.4, 3.3], [0.498, 3.3], [0.546, 3.3], [0.632, 3.3], [0.682, 3.4], [0.765, 3.4], [0.875, 3.7], [0.905, 4.15], [0.925, 4.1], [0.958, 3.4], [1, 3.4]]);
/** Wide enough for each drawing on a phone, and on a computer for the words beside it too. */
const WIDTH = track([[0, 2.9], [0.2, 2.9], [0.256, 2.6], [0.345, 2.6], [0.4, 5.2], [0.498, 5.2], [0.546, 2.75], [0.632, 2.75], [0.682, 3.05], [0.765, 3.05], [0.875, 2.75], [1, 2.75]]);
const ROOM = track([[0, 4.6], [0.345, 4.6], [0.4, 8], [0.498, 8], [0.546, 4.6], [1, 4.4]]);
const FOCUS = track([[0, 1.05], [0.345, 1.02], [0.4, 0.95], [0.498, 0.95], [0.546, 1.05], [0.632, 1.05], [0.682, 1.12], [0.765, 1.12], [0.875, 1.4], [0.905, 1.72], [0.925, 1.68], [0.958, 1.32], [1, 1.32]]);
