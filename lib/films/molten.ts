import * as THREE from "three";
import type { Cut } from "@/lib/jewel/cuts";
import { clamp, lerp, pulse, smooth, smoother, span, TAU, track } from "@/lib/jewel/math";
import { casts, SoftShadow } from "@/lib/jewel/shadow";
import { createMetal } from "@/lib/jewel/studio";
import type { Metal } from "@/lib/jewel/metals";
import { films } from ".";
import { BOWL, EMBER, Foundry, heated, type Clock, type Heat } from "./foundry";
import { heirlooms, links, type Heirloom } from "./heirlooms";
import { glowing, patch } from "./reveal";
import { BaseScene, samplesHere } from "./scene";
import { SetRing } from "./set-ring";

type Pour = {
  /** Which way is up, and how high the gold has got. */
  level: { value: THREE.Vector4 };
  heat: Heat;
  clock: Clock;
  /** Whether it is still running down the sides. */
  running: { value: number };
};

/** Fills a mold: only what is under the level is there, and it is as hot as it was poured. */
function filled(material: THREE.MeshStandardMaterial, pour: Pour) {
  patch(material, "filled", (shader) => {
    shader.uniforms.uLevel = pour.level;
    shader.uniforms.uHot = pour.heat;
    shader.uniforms.uClock = pour.clock;
    shader.uniforms.uRunning = pour.running;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPlace;\nvarying vec3 vOwn;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 own = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          own = instanceMatrix * own;
        #endif
        vOwn = own.xyz;
        vPlace = (modelMatrix * own).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vPlace;
        varying vec3 vOwn;
        uniform vec4 uLevel;
        uniform float uHot;
        uniform float uClock;
        uniform float uRunning;
        ${EMBER}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float deep = uLevel.w - dot(vPlace, uLevel.xyz) + 0.012 * sin(vPlace.x * 9.0 + uClock * 5.0) * uRunning;
        // Above the level, drops race down the channel on both sides to where it is filling.
        float turn_ = abs(atan(vOwn.x, -vOwn.y));
        float path_ = turn_ * 0.86 - uClock * 1.35 + 0.37 * sign(vOwn.x);
        float each_ = fract(sin(floor(path_) * 12.9898 + sign(vOwn.x)) * 43758.5453);
        // Round in front and drawn out behind, each a different length.
        float tail_ = (1.0 - fract(path_)) / mix(0.35, 0.95, each_);
        float drips = uRunning * step(length(vOwn.xy), 1.09) * step(abs(vOwn.z) * 9.0, sqrt(clamp(tail_ * 14.0, 0.0, 1.0)) * mix(1.0, 0.25, tail_)) * step(tail_, 1.0);
        if (deep < 0.0 && drips < 0.5) discard;
        // It cools from the outside in, and where it was filled first.
        float hot = uHot * (deep < 0.0 ? 1.0 : 1.0 - 0.1 * smoothstep(0.0, 1.6, deep));
        diffuseColor.rgb *= 1.0 - 0.88 * smoothstep(0.04, 0.45, hot);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float facing = gl_FrontFacing ? abs(dot(normal, normalize(vViewPosition))) : 1.0;
        totalEmissiveRadiance += ember(hot * mix(0.6, 1.0, smoothstep(0.0, 0.85, facing)) * mix(0.88, 1.0, stir(vPlace * 1.6, uClock)))
          * (1.0 + 0.5 * smoothstep(0.05, 0.0, deep) * uRunning);`,
      );
  });
}

const LINKS = 150;

const NIGHT = track([[0, 0], [0.045, 0], [0.14, 1], [0.7, 1], [0.812, 0], [1, 0]]);
const HEIGHT = track([[0, 3.7], [0.05, 3.7], [0.15, 3.5], [0.34, 3.1], [0.42, 5.9], [0.6, 5.7], [0.7, 4.5], [0.8, 3.9], [0.88, 3.4], [1, 3.4]]);
const WIDTH = track([[0, 2.6], [0.05, 2.6], [0.15, 2.5], [0.34, 2.4], [0.42, 2.9], [0.6, 2.8], [0.7, 3.3], [0.74, 3.3], [0.82, 2.75], [1, 2.75]]);
const FOCUS = track([[0, 0], [0.05, 0], [0.15, -0.05], [0.34, -0.12], [0.42, 0.72], [0.6, 0.6], [0.7, 0], [0.8, 0.36], [0.88, 0.2], [1, 0.2]]);
/** How far down we look on it. */
const TIP = track([[0, 0.12], [0.05, 0.12], [0.16, 0.6], [0.34, 0.66], [0.42, 0.2], [0.62, 0.16], [0.78, 0.42], [1, 0.42]]);
/** The bowl: where its middle is, and how far it is tipped. */
const BOWL_X = track([[0, 0], [0.35, 0], [0.42, 0.78], [0.5, 0.62], [0.6, 0.34], [0.64, 0.5]]);
const BOWL_Y = track([[0, -3.4], [0.06, -3.4], [0.15, 0], [0.35, 0], [0.42, 2.62], [0.6, 2.86], [0.66, 5.4]]);
const TILT = track([[0, 0], [0.38, 0], [0.425, 0.32], [0.6, 1.08], [0.63, 0.9]]);

/** An old piece, where it comes to rest in the bowl, how it lies there, and how long it waits before it drops. */
type Old = Heirloom & { inside: [number, number, number]; lie: [number, number, number]; falls: number };

/** Old gold is melted down in the dark, poured, and comes out as a new ring. */
export class Molten extends BaseScene {
  night = 0;
  protected readonly steps = films.molten.steps;
  private readonly holder = new THREE.Group();
  private readonly foundry = new Foundry(this.holder, this.stage.scene);
  private readonly pour: Pour = { level: { value: new THREE.Vector4(0, 1, 0, 9) }, heat: { value: 0 }, clock: this.foundry.clock, running: { value: 0 } };
  private readonly gold = createMetal("yellow", { roughness: 0.2 });
  private readonly old: Old[];
  private readonly chain: THREE.InstancedMesh;
  private readonly ring: SetRing;
  private readonly turner = new THREE.Group();
  private readonly glass: THREE.ShaderMaterial;
  private readonly mold = new THREE.Group();
  private moldFor: Cut | null = null;
  private readonly shadow: SoftShadow;
  private readonly s = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1),
    q: new THREE.Quaternion(), r: new THREE.Quaternion(), m: new THREE.Matrix4(), e: new THREE.Euler(),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, holder, foundry } = this;
    stage.light("floor");
    this.metals = [this.gold];
    heated(this.gold, foundry.heat, foundry.clock);

    this.ring = new SetRing({ samples: samplesHere(), still });
    for (const metal of this.ring.model.metals) filled(metal, this.pour);
    this.turner.add(this.ring.group, this.mold);

    // What goes into it, and a chain that is broken in the middle.
    const [cut, hoop, heart] = heirlooms(this.gold);
    this.old = [
      { ...cut, inside: [-0.24, -0.5, 0.12], lie: [1.25, 0.3, 0.4], falls: 0.02 },
      { ...hoop, inside: [0.28, -0.46, 0.14], lie: [1.05, -0.35, 0.2], falls: 0.05 },
      { ...heart, inside: [0.02, -0.4, -0.2], lie: [0.95, 0.15, 0.5], falls: 0 },
    ];
    this.chain = links(LINKS, this.gold);
    holder.add(...this.old.map(({ object }) => object), this.chain);

    // The mold, seen only as a glint along its edges.
    this.glass = this.keep(
      glowing({
        side: THREE.FrontSide,
        uniforms: { uPower: { value: 0 } },
        vertexShader: "varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }",
        fragmentShader: /* glsl */ `
          varying vec3 vN;
          varying vec3 vV;
          uniform float uPower;
          void main() {
            vec3 n = normalize(vN);
            float edge = pow(1.0 - abs(dot(n, normalize(vV))), 2.2);
            float top = 0.12 * smoothstep(0.6, 1.0, n.y);
            gl_FragColor = vec4(vec3(0.5, 0.62, 0.86) * (edge * 0.75 + top + 0.02) * uPower, 0.0);
          }`,
      }),
    );

    holder.add(this.turner);
    this.shadow = new SoftShadow({ width: 10, height: 9, range: 3.4, blur: 0.5, opacity: 0.42 });
    stage.scene.add(holder, this.shadow.mesh);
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
    if (this.still || this.before < 0.8) return false;
    return this.near(x, y, this.s.a.set(0, 0.25, 0).applyMatrix4(this.turner.matrixWorld), 1.25);
  }

  protected draw(p: number, dt: number) {
    const { stage, holder, s, pointer, ring, foundry, pour, turner } = this;
    const { crucible } = foundry;
    const { scene, camera } = stage;
    const t = (foundry.clock.value = this.still ? 0 : this.time);
    const dark = (this.night = this.still ? 0 : NIGHT(p));
    scene.environmentIntensity = lerp(1, 0.11, dark);
    ring.recolor(this.metal, this.still ? 1 : 1 - Math.exp(-dt * 6));

    const whole = smoother(span(p, 0.7, 0.86));
    holder.rotation.set(TIP(p) + pointer.y * 0.07, pointer.x * 0.12 * (1 - whole), 0);
    holder.position.set(0, 0, 0);
    holder.updateMatrixWorld(true);

    // Camera. At the top of the page the old pieces wait above the headline.
    const opening = 1 - smooth(span(p, 0.045, 0.14));
    const height = this.fit(HEIGHT(p), WIDTH(p));
    // The setting swings out to one side while the new ring is turned over.
    const turned = smoother(span(p, 0.655, 0.79));
    s.look.set(-0.42 * Math.sin(Math.PI * turned), FOCUS(p), 0).applyMatrix4(holder.matrixWorld);
    this.shoot(s.look, height);
    this.aside(1 - opening);
    camera.updateMatrixWorld();

    // Everything goes in, gets hot, and melts.
    const heat = smooth(span(p, 0.205, 0.33));
    const melted = smooth(span(p, 0.27, 0.352));
    foundry.heat.value = heat;
    crucible.position.set(BOWL_X(p), BOWL_Y(p), 0);
    crucible.rotation.set(0, 0, TILT(p));
    crucible.visible = p > 0.055 && p < 0.67;
    this.dropIn(p, melted, t, opening);

    const lip = foundry.fill(melted, p < 0.625);
    foundry.bake.value = heat * (1 - 0.5 * smooth(span(p, 0.58, 0.64)));

    // Out of the lip and down to the top of the mold.
    const pouring = p > 0.41 && p < 0.625;
    const starts = span(p, 0.418, 0.436), ends = span(p, 0.592, 0.61);
    foundry.liquid.visible = pouring && starts > 0 && ends < 1;
    if (foundry.liquid.visible) foundry.pour(lip, s.b.set(0, 1.2, lip.z), starts * starts, ends * ends, t);

    // The mold stands upside down, as it does in a real casting, and fills from the setting up.
    const fill = smooth(span(p, 0.436, 0.602));
    const spin = lerp(0, -0.6, whole) + (Math.sin(t * 0.45) * 0.1 + pointer.x * 0.2) * whole - this.whirl.left * whole;
    turner.rotation.set(0, spin, Math.PI * (1 - turned), "YXZ");
    turner.position.set(0, lerp(0.12, 0, turned), 0);
    s.a.setFromMatrixColumn(holder.matrixWorld, 1).normalize();
    pour.level.value.set(s.a.x, s.a.y, s.a.z, fill < 1 && !this.still ? lerp(-1.62, 1.24, fill) : 99);
    pour.running.value = pouring && starts >= 1 ? 1 - ends : 0;
    // Yellow, orange, red, and then only gold.
    pour.heat.value = this.still ? 0 : 1 - smooth(span(p, 0.605, 0.762));
    turner.visible = p > 0.36;

    const set = smoother(span(p, 0.81, 0.888));
    ring.update(
      { polish: span(p, 0.755, 0.85), seats: span(p, 0.75, 0.8), pave: span(p, 0.79, 0.9), close: span(p, 0.885, 0.925) },
      dt, set, 1.7, smooth(span(p, 0.81, 0.83)),
    );
    ring.dim(dark);
    // Nothing of it is there until the gold is.
    for (const part of ring.model.group.children) {
      if (part !== ring.model.gem) casts(part, fill);
    }

    this.moldAround(smooth(span(p, 0.375, 0.42)) * (1 - smooth(span(p, 0.6, 0.65))));
    this.light(p, t, heat, pouring);

    this.shadow.opacity = 0.42 * (1 - dark);
    this.shadow.mesh.visible = dark < 0.98;
    if (this.shadow.mesh.visible) {
      this.shadow.mesh.position.set(s.look.x + 0.16, s.look.y - 0.34, -1.75);
      this.shadow.render(stage.renderer, scene, [...foundry.haze, foundry.torch, foundry.sparks, this.mold]);
    }
  }

  /** Moves the old pieces from above the headline into the bowl, where they soften and sink. */
  private dropIn(p: number, melted: number, t: number, opening: number) {
    const { holder, s, tall, chain } = this;
    const { crucible } = this.foundry;
    s.m.copy(holder.matrixWorld).invert();
    const back = this.back.copy(s.m);
    const show = p < 0.36;
    const sink = melted * 0.16;
    this.old.forEach((piece, i) => {
      const { object: mesh, wide, tall: up, turn, inside, lie, falls } = piece;
      mesh.visible = show;
      if (!show) return;
      const go = smoother(span(p, 0.05 + falls, 0.135 + falls));
      this.spot(lerp(wide[0], up[0], tall), lerp(wide[1], up[1], tall) + 0.012 * Math.sin(t * 0.8 + i * 2) * opening, 0, s.a).applyMatrix4(back);
      s.b.set(...inside).add(crucible.position);
      s.b.y -= sink;
      mesh.position.lerpVectors(s.a, s.b, go);
      mesh.position.y += Math.sin(Math.PI * go) * 0.55;
      s.q.setFromEuler(s.e.set(turn[0], turn[1] + Math.sin(t * 0.5 + i) * 0.25, turn[2]));
      s.r.setFromEuler(s.e.set(...lie));
      mesh.quaternion.slerpQuaternions(s.q, s.r, go);
      mesh.scale.set(1, 1, 1).multiplyScalar(lerp(lerp(1, 0.86, tall), 1, go) * (1 - 0.55 * melted));
    });

    chain.visible = show;
    if (!show) return;
    const go = span(p, 0.075, 0.165);
    const place = (i: number, to: THREE.Vector3) => {
      const f = i / (LINKS - 1);
      // Waiting, it lies in two waves with a gap where it broke.
      const broken = f < 0.46 ? -0.02 : 0.02;
      const x = lerp(-0.94, 0.94, f) + broken;
      const y = lerp(0.2, 0.18, tall) + 0.07 * Math.sin(f * 9.2 + 0.6 + t * 0.35) + 0.035 * Math.sin(f * 21 - t * 0.5);
      this.spot(x, y, 0.1, to).applyMatrix4(back);
      // In the bowl it is a loose coil.
      const a = f * TAU * 2.7;
      const r = 0.5 - 0.22 * f + 0.05 * Math.sin(f * 31);
      s.b.set(Math.cos(a) * r, -Math.sqrt(Math.max(0, BOWL * BOWL - r * r)) + 0.06 + 0.1 * f + 0.02 * Math.sin(f * 57), Math.sin(a) * r).add(crucible.position);
      const mine = smoother(clamp(go * 1.7 - f * 0.7));
      to.lerp(s.b, mine);
      to.y += Math.sin(Math.PI * mine) * 0.42;
      return to;
    };
    const ahead = this.ahead, here = this.here;
    place(0, here);
    for (let i = 0; i < LINKS; i++) {
      if (i < LINKS - 1) place(i + 1, ahead);
      s.c.subVectors(ahead, here);
      if (i === Math.floor(LINKS * 0.46) - 1 || s.c.lengthSq() < 1e-10) s.c.copy(this.way);
      s.c.normalize();
      this.way.copy(s.c);
      s.q.setFromUnitVectors(ACROSS, s.c);
      s.r.setFromAxisAngle(ACROSS, (i % 2 ? Math.PI / 2 : 0) + 0.4);
      s.one.setScalar(lerp(1, 0.7, melted));
      chain.setMatrixAt(i, s.m.compose(here, s.q.multiply(s.r), s.one));
      here.copy(ahead);
    }
    chain.instanceMatrix.needsUpdate = true;
    s.one.setScalar(1);
  }
  private readonly back = new THREE.Matrix4();
  private readonly ahead = new THREE.Vector3();
  private readonly here = new THREE.Vector3();
  private readonly way = new THREE.Vector3(1, 0, 0);

  /** The mold is the ring's own shape, drawn as glass. Another cut needs another mold. */
  private moldAround(power: number) {
    const { mold, ring, glass } = this;
    mold.visible = power > 0.002;
    glass.uniforms.uPower.value = power;
    if (!mold.visible) return;
    if (this.moldFor !== ring.model.cut) {
      this.moldFor = ring.model.cut;
      mold.clear();
      ring.model.group.traverse((part) => {
        if (part instanceof THREE.Mesh && !(part instanceof THREE.InstancedMesh) && part !== ring.model.gem) {
          const twin = new THREE.Mesh(part.geometry, glass);
          twin.frustumCulled = false;
          twin.userData.of = part;
          twin.renderOrder = 2;
          mold.add(twin);
        }
      });
    }
    // Some of the parts are shaped by moving them, so the glass follows.
    for (const twin of mold.children) {
      const part = twin.userData.of as THREE.Mesh;
      twin.position.copy(part.position);
      twin.scale.copy(part.scale);
    }
  }

  /** The torch, the sparks and the glow in the air. */
  private light(p: number, t: number, heat: number, pouring: boolean) {
    const { foundry, s, holder, stage } = this;
    const { crucible } = foundry;
    foundry.burn(pulse(p, 0.16, 0.215, 0.345, 0.385), pulse(p, 0.19, 0.225, 0.335, 0.365), t);
    const cooling = this.pour.heat.value;
    const filling = smooth(span(p, 0.436, 0.602));
    s.a.copy(crucible.position).add(this.lift).applyMatrix4(holder.matrixWorld);
    foundry.glow(1, s.a, 0.9, 2.5, heat * (1 - smooth(span(p, 0.56, 0.62))) * this.night);
    s.b.set(0, lerp(-1.1, 0, filling), 0).applyMatrix4(holder.matrixWorld);
    foundry.glow(0, s.b, 1, lerp(1.4, 3, filling), this.night * (p > 0.43 ? cooling * smooth(span(p, 0.436, 0.5)) * (0.94 + 0.06 * Math.sin(t * 7)) : 0));

    const boiling = pulse(p, 0.26, 0.3, 0.34, 0.37) * 0.3;
    const splash = pouring ? smooth(span(p, 0.434, 0.445)) * (1 - span(p, 0.6, 0.612)) * 0.95 : 0;
    if (splash > boiling) s.a.set(0, 1.18, 0);
    else s.a.copy(crucible.position).add(this.lift);
    foundry.spray(s.a, Math.max(boiling, splash), splash > boiling ? 0.62 : 0.8, stage.renderer.getPixelRatio() * stage.height * 0.085);
  }
  private readonly lift = new THREE.Vector3(0, -0.34, 0);

  dispose() {
    this.mold.clear();
    this.ring.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}

const ACROSS = new THREE.Vector3(1, 0, 0);
