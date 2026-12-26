import * as THREE from "three";
import { stone } from "@/lib/jewel/cuts";
import { createBeams, createGemGeometry, createLitMaterial } from "@/lib/jewel/gem";
import { lerp, smooth, smoother, span, track } from "@/lib/jewel/math";
import { v } from "@/lib/jewel/pieces";
import { SoftShadow } from "@/lib/jewel/shadow";
import { distanceFor, FOV } from "@/lib/jewel/stage";
import type { Cut } from "@/lib/jewel/cuts";
import { films } from ".";
import { BaseScene, samplesHere } from "./scene";
import { SetRing } from "./set-ring";

/**
 * The way in, in the stone's own space, found by trying a great many: through the crown, off two
 * faces underneath, and out of the top toward us.
 */
const WAY = v(0.306, -0.947, 0.097).normalize();
const AIM = v(-0.689, 0.18, 0.061);

/** Six colours that add up to white, from red to violet. */
const COLORS = [
  [0.46, 0, 0.02], [0.3, 0.13, 0], [0.14, 0.32, 0], [0, 0.33, 0.14], [0, 0.17, 0.46], [0.12, 0.05, 0.38],
] as const;
/** Diamond bends blue light more than red. The gap is stretched several times over here, to be easier to see. */
const BEND = 2.42;
const SPREAD = 0.15;
/** The most of it that still leaves through one face, so the fan of colour outside has no gaps. */
const FAN = 0.112;
/** Straight runs followed inside the stone for each colour. */
const RUNS = 6;

type Route = { points: THREE.Vector3[]; exit: number; out: THREE.Vector3; length: number[] };

const COLOR = COLORS.map(([r, g, b]) => v(r, g, b));

/** Follows one colour of light through the stone's real facets. */
function follow(bend: number): Route {
  const { planes } = stone("round");
  const faces = planes.map(({ n, d }) => ({ n: v(...n), d }));
  const from = AIM.clone().addScaledVector(WAY, -4);
  let way = WAY.clone();
  // In through the last face it crosses on the way.
  let far = -Infinity;
  let face = faces[0];
  for (const f of faces) {
    const a = f.n.dot(way);
    if (a >= 0) continue;
    const t = (f.d - f.n.dot(from)) / a;
    if (t > far) [far, face] = [t, f];
  }
  const points = [from.clone().addScaledVector(way, far)];
  const refract = (d: THREE.Vector3, n: THREE.Vector3, eta: number) => {
    const c = -d.dot(n);
    const k = 1 - eta * eta * (1 - c * c);
    return k < 0 ? null : d.clone().multiplyScalar(eta).addScaledVector(n, eta * c - Math.sqrt(k)).normalize();
  };
  way = refract(way, face.n, 1 / bend)!;
  let exit = 0;
  let out = way;
  for (let i = 0; i < RUNS; i++) {
    const at = points[i];
    let near = Infinity;
    for (const f of faces) {
      const a = f.n.dot(way);
      if (a < 1e-6) continue;
      const t = (f.d - f.n.dot(at)) / a;
      if (t > 1e-6 && t < near) [near, face] = [t, f];
    }
    points.push(at.clone().addScaledVector(way, near));
    const leaving = refract(way, face.n.clone().negate(), bend);
    // What gets out first is the show. The little that is reflected there goes on round inside.
    if (leaving && !exit) {
      exit = i + 1;
      out = leaving;
    }
    way = way.reflect(face.n).normalize();
  }
  const length = [0];
  points.forEach((p, i) => i && length.push(length[i - 1] + p.distanceTo(points[i - 1])));
  return { points, exit, out, length };
}

/** Lights down at the start, and up again to show what the stone was in all along. */
const DARK = track([[0.045, 0], [0.09, 1], [0.772, 1], [0.842, 0]]);
/** How far the light has got along its way, in half-widths of the stone. 0 is where it goes in. It is sent twice. */
const SENT = track([[0.088, -9], [0.122, 0], [0.134, 2.6], [0.175, 9]]);
const AGAIN = track([[0.285, -9], [0.338, 0], [0.425, 1], [0.5, 1.45], [0.6, 2.6], [0.66, 4.2], [0.71, 9]]);
const LIT = track([[0.086, 0], [0.09, 1], [0.235, 1], [0.27, 0], [0.284, 0], [0.288, 1], [0.745, 1], [0.785, 0]]);

/** When the camera goes in through the stone's side, and when it comes out of the top. */
const IN = 0.338;
const OUT = 0.655;

/** Outside: how much is in shot, and where from. */
const HEIGHT = track([[0, 1.75], [0.05, 1.75], [0.12, 1.7], [0.25, 1.55], [0.62, 1.5], [0.7, 1.75], [0.77, 2.1], [0.87, 3.4], [1, 3.4]]);
const WIDTH = track([[0, 1.3], [0.05, 1.3], [0.12, 1.45], [0.25, 1.3], [0.62, 1.2], [0.7, 1.4], [0.77, 1.7], [0.87, 2.75], [1, 2.75]]);
const RISE = track([[0, 0.32], [0.1, 0.24], [0.25, 0.3], [0.62, 0.6], [0.7, 0.5], [0.78, 0.26], [0.87, 0], [1, 0]]);
const ROUND = track([[0, 0.3], [0.1, 0], [0.25, -0.2], [0.62, 0.35], [0.7, 0.3], [0.78, 0.05], [0.87, 0], [1, 0]]);

/** Inside: where the camera is, and what it is looking at, in the stone's own space. */
const keyed = (keys: [number, number, number, number][]) => {
  const [x, y, z] = [1, 2, 3].map((k) => track(keys.map((key) => [key[0], key[k]] as const)));
  return (p: number, to: THREE.Vector3) => to.set(x(p), y(p), z(p));
};
const AT = keyed([
  [0.25, -1.7, 1.9, 1.5], [0.31, -0.98, 0.82, 0.46], [IN, -0.7, 0.3, 0.16], [0.37, -0.48, 0.12, 0.26], [0.43, -0.12, 0.08, 0.42],
  [0.51, 0.02, -0.14, 0.4], [0.58, -0.04, -0.08, 0.38], [0.63, 0.06, 0.16, 0.42], [OUT, 0.2, 0.37, 0.45], [0.7, 0.75, 1.3, 1.1],
]);
const TOWARD = keyed([
  [0.25, -0.5, 0.1, 0.05], [0.31, -0.5, 0, 0.06], [IN, -0.3, -0.5, 0.08], [0.37, -0.22, -0.69, 0.08], [0.43, -0.14, -0.7, 0.02],
  [0.51, -0.04, -0.76, 0], [0.58, 0, -0.72, 0.02], [0.63, 0.04, -0.6, 0.02], [OUT, 0.05, -0.45, 0.02], [0.7, 0, 0, 0],
]);
const WIDE = track([[0.25, 30], [0.31, 48], [IN, 66], [0.43, 80], [0.51, 74], [0.6, 82], [OUT, 74], [0.7, 40]]);

/** The size and place of the ring once the lights are up. */
const LOOK = v(0, -1.16, 0);

const spectrum = /* glsl */ `
  vec3 spectrum(float h) {
    vec3 c = clamp(abs(mod(h * 4.7 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.4) * vec3(1.0, 0.9, 1.0);
    return c * smoothstep(0.0, 0.1, h) * smoothstep(1.0, 0.86, h);
  }
`;

/** Adds light to the page rather than covering it. */
const glowing = (options: THREE.ShaderMaterialParameters) =>
  new THREE.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    ...options,
  });

/** The lights go down, and one ray of light goes into a diamond. We go in after it. */
export class Light extends BaseScene {
  protected readonly steps = films.light.steps;
  night = 0;
  private readonly holder = new THREE.Group();
  private readonly ring: SetRing;
  private readonly beams = createBeams(COLORS.length * RUNS, 0.013);
  private readonly routes = COLORS.map((_, i) => follow(BEND + lerp(-SPREAD, SPREAD, i / (COLORS.length - 1))));
  private readonly gem: THREE.Mesh<THREE.BufferGeometry, ReturnType<typeof createLitMaterial>>;
  private readonly within: THREE.Mesh<THREE.BufferGeometry, ReturnType<typeof createLitMaterial>>;
  private readonly ray: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly fan: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly glints: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly flash: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly shadow: SoftShadow;
  private readonly size: number;
  private readonly seat: number;
  private readonly s = {
    at: new THREE.Vector3(), to: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0),
  };

  constructor(host: HTMLElement, still: boolean, onContext?: (alive: boolean) => void) {
    super(host, still, onContext);
    const { stage, holder } = this;
    stage.light("floor");
    const samples = samplesHere();
    this.ring = new SetRing({ samples, still });
    this.size = this.ring.model.stoneSize;
    this.seat = this.ring.model.seat;
    // Everything turns about the middle of the stone.
    this.ring.group.position.y = -this.seat;
    const lit = Math.min(samples, 2) as 1 | 2;
    this.gem = new THREE.Mesh(createGemGeometry("round"), createLitMaterial("round", this.beams, false, { samples: lit, set: 0 }));
    this.gem.scale.setScalar(this.size);
    this.within = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), createLitMaterial("round", this.beams, true, { samples: 1, bounces: 5, set: 0 }));
    this.within.scale.setScalar(this.size);
    this.within.frustumCulled = false;
    this.within.material.side = THREE.DoubleSide;
    this.ray = this.makeRay();
    this.fan = this.makeFan();
    this.glints = this.makeGlints();
    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      glowing({
        uniforms: { uFlash: { value: 0 } },
        vertexShader: `varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: `varying vec2 vAt; uniform float uFlash; void main() { gl_FragColor = vec4(vec3(0.9, 0.95, 1.0) * uFlash * (1.15 - 0.35 * dot(vAt, vAt)), 0.0); }`,
        depthTest: false,
      }),
    );
    this.flash.frustumCulled = false;
    this.flash.renderOrder = 9;
    holder.add(this.ring.group, this.gem, this.within, this.ray, this.fan, this.glints);
    this.shadow = new SoftShadow({ width: 11, height: 8, range: 3, blur: 0.5, opacity: 0.4 });
    stage.scene.add(holder, this.shadow.mesh, this.flash);
    this.done();
  }

  /** The ray outside the stone, as a strip that always faces the camera. */
  private makeRay() {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      glowing({
        uniforms: { uHead: { value: 0 }, uTail: { value: 9 }, uPower: { value: 0 }, uWide: { value: 0.05 } },
        vertexShader: /* glsl */ `
          uniform float uHead, uTail, uWide;
          varying vec2 vAt;
          void main() {
            vAt = vec2(position.x * 2.0, position.y + 0.5);
            vec3 from = vec3(${this.routes[0].points[0].toArray().map((n) => n.toFixed(5)).join()});
            vec3 way = vec3(${WAY.toArray().map((n) => n.toFixed(5)).join()});
            vec3 here = from + way * mix(-uTail, uHead, vAt.y);
            vec3 at = (modelMatrix * vec4(here, 1.0)).xyz;
            vec3 along = normalize(mat3(modelMatrix) * way);
            vec3 side = normalize(cross(along, cameraPosition - at));
            gl_Position = projectionMatrix * viewMatrix * vec4(at + side * position.x * uWide, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vAt;
          uniform float uPower, uHead;
          void main() {
            float x = vAt.x * vAt.x;
            float core = exp(-x * 180.0) * 1.3 + exp(-x * 9.0) * 0.16 * (1.0 - x);
            // Narrows to a point while it is still on its way.
            float tip = mix(1.0, smoothstep(1.0, 0.95, vAt.y), step(uHead, -0.01));
            gl_FragColor = vec4(vec3(0.96, 0.98, 1.0) * core * uPower * tip * smoothstep(0.0, 0.5, vAt.y), 0.0);
          }`,
      }),
    );
    mesh.scale.setScalar(this.size);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    return mesh;
  }

  /** What comes out: every colour going its own way. */
  private makeFan() {
    const many = 48;
    const from: number[] = [], way: number[] = [], look: number[] = [], index: number[] = [];
    for (let i = 0; i < many; i++) {
      const h = i / (many - 1);
      const route = follow(BEND + lerp(-FAN, FAN, h));
      for (const t of [0, 1]) {
        from.push(...route.points[route.exit].toArray());
        way.push(...route.out.toArray());
        look.push(t, h);
      }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(from, 3));
    geometry.setAttribute("way", new THREE.Float32BufferAttribute(way, 3));
    geometry.setAttribute("look", new THREE.Float32BufferAttribute(look, 2));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(
      geometry,
      glowing({
        uniforms: { uReach: { value: 0 }, uPower: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec3 way;
          attribute vec2 look;
          uniform float uReach;
          varying vec2 vLook;
          void main() {
            vLook = vec2(look.x * uReach, look.y);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position + way * look.x * uReach, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vLook;
          uniform float uPower, uReach;
          ${spectrum}
          void main() {
            float far = vLook.x;
            float fade = exp(-far * 0.2) * smoothstep(uReach, uReach * 0.55, far) + 0.8 * exp(-far * 3.0);
            gl_FragColor = vec4(spectrum(vLook.y) * fade * uPower, 0.0);
          }`,
      }),
    );
    mesh.scale.setScalar(this.size);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    return mesh;
  }

  /** Small flares where light goes in and comes out. */
  private makeGlints() {
    const route = this.routes[2];
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = null;
    const quad = new THREE.PlaneGeometry(1, 1);
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.setIndex(quad.index);
    geometry.setAttribute("spot", new THREE.InstancedBufferAttribute(new Float32Array([...route.points[0].toArray(), ...route.points[route.exit].toArray()]), 3));
    geometry.setAttribute("which", new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 1));
    geometry.instanceCount = 2;
    const mesh = new THREE.Mesh(
      geometry,
      glowing({
        uniforms: { uPower: { value: new THREE.Vector2() } },
        vertexShader: /* glsl */ `
          attribute vec3 spot;
          attribute float which;
          uniform vec2 uPower;
          varying vec2 vAt;
          varying float vPower;
          void main() {
            vAt = position.xy * 2.0;
            vPower = mix(uPower.x, uPower.y, which);
            vec4 at = modelViewMatrix * vec4(spot, 1.0);
            at.xy += position.xy * 0.5;
            at.z += 0.02;
            gl_Position = projectionMatrix * at;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vAt;
          varying float vPower;
          void main() {
            float d = length(vAt);
            vec2 q = abs(vAt);
            float star = exp(-q.x * 30.0 - q.y * 3.2) + exp(-q.y * 30.0 - q.x * 3.2);
            float glow = exp(-d * d * 60.0) * 1.2 + 0.24 * exp(-d * d * 9.0) + 0.5 * star;
            gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * glow * vPower * smoothstep(1.0, 0.5, d), 0.0);
          }`,
      }),
    );
    mesh.scale.setScalar(this.size);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  }

  setCut(cut: Cut) {
    super.setCut(cut);
    this.ring.setCut(cut);
  }

  touches(x: number, y: number) {
    const { before } = this;
    if (this.still || before < 0) return false;
    if (before > 0.93) return this.near(x, y, this.s.a.copy(LOOK).applyMatrix4(this.holder.matrixWorld), 1.35);
    return before < 0.3 && this.near(x, y, this.s.a.setFromMatrixPosition(this.holder.matrixWorld), this.size * 1.05);
  }

  protected draw(p: number, dt: number) {
    const { stage, holder, ring, s, pointer, tall } = this;
    const { camera, scene } = stage;
    const idle = this.still ? 0 : 1;
    const t = this.time * idle;
    const dark = smooth(DARK(p));
    this.night = dark;
    scene.environmentIntensity = lerp(1, 0.07, dark);

    // How the stone is held: rolled over a little while light is going through it, then as the ring is shown.
    const shown = smoother(span(p, 0.785, 0.925));
    const loose = 1 - smooth(span(p, 0.05, 0.1));
    const ended = p > 0.5 ? 1 : 0;
    holder.rotation.set(
      lerp(0, 0.42, shown) + pointer.y * 0.08 * Math.max(loose, shown),
      (Math.sin(t * 0.35) * 0.5 + t * 0.12 - this.whirl.left * (1 - ended)) * loose + pointer.x * 0.16 * Math.max(loose, shown)
        + (-0.6 + Math.sin(t * 0.45) * 0.12) * shown - this.whirl.left * ended * shown,
      lerp(0.2, 0, Math.max(shown, loose * 0.4)),
    );
    holder.updateMatrixWorld(true);

    // The camera: outside looking at the stone, or going in after the light.
    const height = Math.max(HEIGHT(p), WIDTH(p) / camera.aspect);
    const rise = RISE(p) - pointer.y * 0.05 * dark;
    const round = ROUND(p) + pointer.x * 0.08 * dark;
    s.to.set(0, 0, 0).lerp(s.a.copy(LOOK).applyMatrix4(holder.matrixWorld), smooth(span(p, 0.775, 0.87)));
    s.at.set(Math.sin(round) * Math.cos(rise), Math.sin(rise), Math.cos(round) * Math.cos(rise)).multiplyScalar(distanceFor(height)).add(s.to);
    const dive = smoother(span(p, 0.262, 0.325)) * (1 - smoother(span(p, OUT + 0.005, 0.715)));
    let wide = FOV;
    if (dive > 0) {
      AT(p, s.a);
      s.a.x += pointer.x * 0.04;
      s.a.y -= pointer.y * 0.03;
      s.at.lerp(s.a.applyMatrix4(this.gem.matrixWorld), dive);
      s.to.lerp(TOWARD(p, s.b).applyMatrix4(this.gem.matrixWorld), dive);
      wide = lerp(FOV, WIDE(p), dive);
    }
    camera.fov = wide;
    camera.near = lerp(0.1, 0.004, dive);
    camera.position.copy(s.at);
    camera.up.copy(s.up);
    camera.lookAt(s.to);
    // Up beside the headline first, then beside the captions.
    const settle = smooth(span(p, 0.03, 0.11));
    const right = lerp(lerp(0.42, 0.34, settle), 0, tall);
    const up = lerp(lerp(0.5, 0, settle), lerp(0.46, 0.27, settle), tall);
    if (this.still) camera.clearViewOffset();
    else camera.setViewOffset(stage.width, stage.height, (-right * stage.width) / 2, (up * stage.height) / 2, stage.width, stage.height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // The light.
    const power = LIT(p) * dark;
    const head = p < 0.28 ? SENT(p) : AGAIN(p);
    this.sendLight(head, power, p);

    const inside = p >= IN && p < OUT;
    this.within.visible = inside;
    this.gem.visible = !inside && p < 0.86;
    this.ray.visible = this.fan.visible = this.glints.visible = !inside && power > 0.001;
    // The ring was round it all along. Out of the dark, it only has to fade in.
    const there = smooth(span(p, 0.715, 0.765));
    this.ring.group.visible = there > 0;
    this.ring.fade(there);
    const over = (at: number) => Math.exp(-(((p - at) / 0.0075) ** 2));
    this.flash.material.uniforms.uFlash.value = this.still ? 0 : over(IN) + over(OUT) * 0.9;
    this.flash.visible = this.flash.material.uniforms.uFlash.value > 0.004;

    const gem = this.gem.material.uniforms;
    gem.uDark.value = this.within.material.uniforms.uDark.value = dark;
    const blend = this.still ? 1 : 1 - Math.exp(-dt * 6);
    ring.recolor(this.metal, blend);
    gem.uSetting.value.copy(ring.model.gem.material.uniforms.uSetting.value);
    gem.uSet.value = smooth(span(p, 0.765, 0.84));
    ring.update({}, dt);
    ring.dim(dark);
    // Two of the same stone in the same place. The ring's own takes over once the lights are coming up.
    if (this.gem.visible) ring.model.gem.visible = false;

    this.shadow.mesh.position.set(0.14, lerp(-0.4, LOOK.y - 0.1, shown), lerp(-0.95, -1.75, shown));
    this.shadow.mesh.visible = dark < 0.98 && !inside;
    this.shadow.opacity = 0.42 * (1 - dark);
    if (this.shadow.mesh.visible) this.shadow.render(stage.renderer, scene, [this.ray, this.fan, this.glints, this.flash, this.within]);
  }

  /** Draws each colour as far as it has got. */
  private sendLight(head: number, power: number, p: number) {
    const { beams, routes } = this;
    let n = 0;
    if (power > 0.001) {
      for (let r = 0; r < RUNS; r++) {
        routes.forEach((route, c) => {
          if (head <= route.length[r]) return;
          const run = route.length[r + 1] - route.length[r];
          const far = Math.min(1, (head - route.length[r]) / run);
          beams.uFrom.value[n].copy(route.points[r]);
          beams.uTo.value[n].copy(route.points[r]).lerp(route.points[r + 1], far);
          // Most of it leaves at the first way out. What is left goes on, fainter each time.
          const left = r < route.exit ? 1 : 0.42 * Math.pow(0.72, r - route.exit);
          beams.uHue.value[n].copy(COLOR[c]).multiplyScalar(power * left * 1.1);
          n++;
        });
      }
    }
    beams.uRays.value = n;
    beams.uThick.value = lerp(0.016, 0.0105, smooth(span(p, 0.28, 0.4)) * (1 - smooth(span(p, 0.62, 0.7))));

    const ray = this.ray.material.uniforms;
    ray.uHead.value = Math.min(0, head);
    ray.uPower.value = power * (head > -8.9 ? 1 : 0);
    ray.uWide.value = lerp(0.3, 0.18, smooth(span(p, 0.26, 0.32)));
    const out = routes[2].length[routes[2].exit];
    const fan = this.fan.material.uniforms;
    fan.uReach.value = Math.max(0, head - out) * 1.15;
    fan.uPower.value = power * 0.85;
    this.glints.material.uniforms.uPower.value.set(
      power * smooth(span(head, -0.3, 0.05)), power * smooth(span(head, out - 0.1, out + 0.2)),
    );
  }

  dispose() {
    this.ring.dispose();
    this.shadow.dispose();
    super.dispose();
  }
}
