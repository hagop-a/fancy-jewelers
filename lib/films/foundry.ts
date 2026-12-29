import * as THREE from "three";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { lerp, smooth, span } from "@/lib/jewel/math";
import { glowing, patch } from "./reveal";
import { chance } from "./scene";

/** The colour of hot gold: nothing at 0, dull red, orange, then the yellow it pours at, 1. */
export const EMBER = /* glsl */ `
  vec3 ember(float h) {
    return vec3(1.0, 0.13, 0.015) * smoothstep(0.06, 0.5, h) * 0.92
      + vec3(0.08, 0.36, 0.02) * smoothstep(0.34, 0.8, h)
      + vec3(0.0, 0.11, 0.11) * smoothstep(0.76, 1.0, h);
  }
  float stir(vec3 p, float t) {
    float a = sin(p.x * 5.1 + t * 0.9 + 1.7 * sin(p.z * 4.3 - t * 0.7));
    float b = sin(p.z * 6.3 - t * 0.8 + 1.5 * sin(p.x * 3.7 + p.y * 3.0 + t * 0.5));
    return 0.5 + 0.25 * (a + b);
  }
`;

export type Heat = { value: number };
export type Clock = { value: number };

/** Lets a metal get hot enough to glow. */
export function heated(material: THREE.MeshStandardMaterial, heat: Heat, clock: Clock) {
  patch(material, "heated", (shader) => {
    shader.uniforms.uHeat = heat;
    shader.uniforms.uClock = clock;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvSpot = mvPosition.xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSpot;\nuniform float uHeat;\nuniform float uClock;\n${EMBER}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.86 * smoothstep(0.05, 0.5, uHeat);")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float facing = abs(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += ember(uHeat * mix(0.72, 1.0, facing) * mix(0.86, 1.0, stir(vSpot, uClock)));`,
      );
  });
}

/** Inside radius of the bowl it is melted in, and how thick it is. */
export const BOWL = 0.86;
export const WALL = 0.085;
/** How far out the lip is, against the bowl's radius, and how far below the rim. */
export const LIP = { out: 1.2, down: 0.05 };

/** A round clay bowl with a lip to pour from, on the left. */
function bowl() {
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * (Math.PI / 2);
    profile.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a) * BOWL), -Math.cos(a) * BOWL));
  }
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    profile.push(new THREE.Vector2(BOWL + (WALL / 2) * (1 - Math.cos(a)), (WALL / 2) * Math.sin(a)));
  }
  for (let i = 0; i <= 22; i++) {
    const a = Math.PI / 2 - (i / 22) * (Math.PI / 2);
    const r = Math.sin(a) * (BOWL + WALL);
    profile.push(new THREE.Vector2(Math.max(0.0001, r), Math.max(-Math.cos(a) * (BOWL + WALL), -(BOWL + WALL) * 0.965)));
  }
  const round = 192;
  const geometry = new THREE.LatheGeometry(profile, round);
  const p = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const off = Math.atan2(z, -x);
    const pull = Math.exp(-Math.pow(off / 0.3, 2)) * smooth(span(y, -0.42, 0.02));
    p.setXYZ(i, x * (1 + (LIP.out - 1) * pull), y - LIP.down * pull, z * (1 + 0.04 * pull));
  }
  geometry.computeVertexNormals();
  // Where the ends meet, both have to face the same way, or there would be a line down the front.
  const n = geometry.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < profile.length; i++) {
    const j = round * profile.length + i;
    a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, j)).normalize();
    n.setXYZ(i, a.x, a.y, a.z);
    n.setXYZ(j, a.x, a.y, a.z);
  }
  return geometry;
}

/** A warm glow in the air. It always faces us. */
export const haze = () =>
  new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    glowing({
      depthTest: false,
      uniforms: { uPower: { value: 0 } },
      vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec2 vP;
        uniform float uPower;
        void main() {
          float d = length(vP);
          gl_FragColor = vec4(vec3(1.0, 0.42, 0.1) * (0.3 * exp(-d * d * 5.0) + 0.1 * exp(-d * 2.6)) * uPower * smoothstep(1.0, 0.65, d), 0.0);
        }`,
    }),
  );

/** A clay bowl of melted gold, the torch that melts it, and everything that comes of pouring it: the stream, the sparks and the glow. */
export class Foundry {
  readonly clock: Clock = { value: 0 };
  /** How hot the gold is. Anything made with `heated` can share it. */
  readonly heat: Heat = { value: 0 };
  /** How much of that has got into the bowl. */
  readonly bake: Heat = { value: 0 };
  readonly crucible = new THREE.Group();
  readonly clay = new THREE.MeshStandardMaterial({ color: "#efebe4", roughness: 0.82, side: THREE.DoubleSide });
  readonly pool: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  readonly liquid: THREE.Mesh;
  readonly torch = new THREE.Group();
  readonly sparks: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly haze: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[];
  /** 1 to shade the stream as something round and shiny, rather than as light. */
  readonly round = { value: 0 };
  private readonly stream = new Grid(46, 14);
  private readonly fall = Array.from({ length: 46 }, () => new THREE.Vector3());
  private readonly flame: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly lip = new THREE.Vector3();

  /** The bowl and what is round it go in `holder`. The glow stays upright, so that goes in the scene itself. */
  constructor(holder: THREE.Object3D, scene: THREE.Scene) {
    const { crucible, clay } = this;
    // The bowl. Its inside is lit by what is in it.
    patch(clay, "clay", (shader) => {
      shader.uniforms.uBake = this.bake;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vClay;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvClay = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vClay;\nuniform float uBake;\n${EMBER}`)
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          float in_ = smoothstep(${(BOWL + WALL * 0.62).toFixed(3)}, ${(BOWL + WALL * 0.2).toFixed(3)}, length(vClay));
          float near_ = exp(-max(0.0, vClay.y + 0.3) * 2.2);
          totalEmissiveRadiance += ember(uBake * 0.62) * mix(0.05, 0.85, in_) * near_;
          // The outside is stained by years of heat.
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.72, 0.64), (1.0 - in_) * smoothstep(-0.15, 0.1, vClay.y) * 0.5);`,
        );
    });
    crucible.add(new THREE.Mesh(bowl(), clay));

    // Molten gold in the bowl. Its top stays level however the bowl is tipped.
    this.pool = new THREE.Mesh(
      new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { uClock: this.clock, uHeat: this.heat },
        side: THREE.DoubleSide,
        vertexShader: "varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          varying vec3 vP;
          uniform float uClock;
          uniform float uHeat;
          ${EMBER}
          void main() {
            float d = length(vP.xz);
            // A thin skin drifts and tears on top of it, and the wall takes some of its heat.
            float skin = smoothstep(0.52, 0.8, stir(vP * 0.85, uClock * 0.7)) * smoothstep(0.25, 0.9, d);
            float veins = smoothstep(0.1, 0.0, abs(stir(vP * 1.9 + 3.0, uClock * 0.5) - 0.5));
            float hot = 1.0 - 0.3 * skin + 0.1 * veins * skin - 0.34 * smoothstep(0.86, 1.0, d);
            gl_FragColor = vec4(min(ember(hot * mix(0.7, 1.0, uHeat)), vec3(1.0)), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    const melt = new THREE.ShaderMaterial({
      uniforms: { uClock: this.clock, uRound: this.round },
      side: THREE.DoubleSide,
      vertexShader: "varying vec3 vN; varying vec3 vP; varying vec3 vV; void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }",
      fragmentShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vP;
        varying vec3 vV;
        uniform float uClock;
        uniform float uRound;
        ${EMBER}
        void main() {
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float run = 0.5 + 0.5 * sin(vP.y * 13.0 + uClock * 26.0 + 2.0 * sin(vP.y * 5.0 + uClock * 11.0));
          vec3 light = ember(mix(mix(0.74, 0.5, uRound), 1.04, facing) * mix(0.93, 1.0, run));
          // A line of light runs down one side of it, broken up by its ripples.
          float side = normalize(vN).x * 0.8 + 0.34 + 0.12 * sin(vP.y * 21.0 + uClock * 31.0);
          light += vec3(1.0, 0.86, 0.6) * exp(-side * side * 60.0) * 0.55 * uRound;
          gl_FragColor = vec4(min(light, vec3(1.0)), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.liquid = new THREE.Mesh(this.stream.geometry, melt);
    this.liquid.frustumCulled = false;

    // The torch, and its flame.
    const brass = new THREE.MeshStandardMaterial({ color: "#c9cdd2", metalness: 1, roughness: 0.28 });
    const nozzle = new THREE.LatheGeometry(
      [[0.0001, 0], [0.036, 0], [0.04, 0.02], [0.044, 0.28], [0.066, 0.36], [0.066, 0.62], [0.05, 0.66], [0.05, 2.4]].map(([x, y]) => new THREE.Vector2(x, y)), 32,
    );
    this.torch.add(new THREE.Mesh(nozzle, brass));
    this.flame = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, -0.5, 0),
      glowing({
        uniforms: { uPower: { value: 0 }, uClock: this.clock },
        vertexShader: "varying vec2 vP; void main() { vP = vec2(position.x * 2.0, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          varying vec2 vP;
          uniform float uPower;
          uniform float uClock;
          void main() {
            float y = vP.y;
            float sway = 0.09 * y * sin(uClock * 17.0 + y * 9.0) + 0.05 * y * sin(uClock * 29.0 - y * 15.0);
            float x = vP.x + sway;
            // A bright blue cone near the tip, a pale one round it, and a soft wide one that licks the gold.
            float inner = smoothstep(0.17 * (1.0 - y / 0.36), 0.0, abs(x)) * smoothstep(0.36, 0.28, y);
            float wide = 0.12 + 0.62 * sqrt(y) * (1.0 - 0.35 * y);
            float outer = exp(-pow(x / wide, 2.0) * 5.0) * smoothstep(1.0, 0.45, y + 0.06 * sin(uClock * 23.0 + x * 9.0));
            vec3 light = vec3(0.42, 0.72, 1.0) * inner * 1.1 + mix(vec3(0.16, 0.26, 0.62), vec3(0.75, 0.34, 0.12), smoothstep(0.35, 0.95, y)) * outer * 0.62;
            gl_FragColor = vec4(light * uPower * smoothstep(0.0, 0.02, y), 0.0);
          }`,
      }),
    );
    this.torch.add(this.flame);

    // The air round it glows too.
    this.haze = [haze(), haze()];

    const count = 90;
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count * 4; i++) seeds[i] = chance(i, 21);
    const spray = new THREE.BufferGeometry();
    spray.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    spray.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
    this.sparks = new THREE.Points(
      spray,
      glowing({
        uniforms: { uClock: this.clock, uPower: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uSize: { value: 1 }, uJump: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec4 seed;
          uniform float uClock;
          uniform vec3 uFrom;
          uniform float uSize;
          uniform float uJump;
          uniform float uPower;
          varying float vLeft;
          void main() {
            float life = 0.5 + 0.7 * seed.w;
            float age = fract(uClock / life + seed.x);
            float turn = floor(uClock / life + seed.x) * 2.4 + seed.y * 6.2832;
            float t = age * life;
            vec3 way = vec3(cos(turn) * (0.25 + 0.75 * seed.z), 1.1 + 1.5 * seed.w, sin(turn) * (0.25 + 0.75 * seed.z)) * uJump;
            vec3 at = uFrom + way * t + vec3(0.0, -2.6, 0.0) * t * t;
            vLeft = (1.0 - age) * step(seed.x * 0.999, uPower);
            vec4 mv = modelViewMatrix * vec4(at, 1.0);
            gl_PointSize = uSize * (0.35 + 0.9 * seed.z) * (1.0 - 0.6 * age) / -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying float vLeft;
          ${EMBER}
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(ember(0.4 + 0.6 * vLeft) * smoothstep(1.0, 0.15, d) * smoothstep(0.0, 0.3, vLeft), 0.0);
          }`,
      }),
    );
    this.sparks.frustumCulled = false;

    holder.add(crucible, this.pool, this.liquid, this.torch, this.sparks);
    scene.add(...this.haze);
  }

  /** Lets what is melted in the bowl find its level, and says where the lip is that it would pour from. Call once the bowl is in place. */
  fill(melted: number, shown = true) {
    const { crucible, pool } = this;
    // As high as all of it comes to, or as high as the lip lets it stand once it is tipped.
    const lip = this.lip.set(-BOWL * LIP.out, -LIP.down, 0).applyAxisAngle(OUT, crucible.rotation.z);
    const deep = Math.min(lerp(-0.93, -0.36, melted) * BOWL, lip.y + 0.045);
    pool.visible = melted > 0.01 && deep > -BOWL * 0.97 && shown;
    pool.position.copy(crucible.position);
    pool.position.y += deep;
    pool.scale.setScalar(Math.sqrt(Math.max(0, BOWL * BOWL - deep * deep)) * 0.992);
    return lip.add(crucible.position);
  }

  /**
   * The stream, from the lip to where it lands, thinner the faster it falls. `head` is how far it has got, and `tail` how much
   * has gone by. `scale` can thin it further where it comes close to us.
   */
  pour(from: THREE.Vector3, to: THREE.Vector3, head: number, tail: number, t: number, thick = 0.088, scale?: (at: THREE.Vector3) => number) {
    const { fall } = this;
    const last = fall.length - 1;
    const drop = from.y - to.y;
    for (let i = 0; i <= last; i++) {
      const f = lerp(tail, Math.max(tail + 0.001, head), i / last);
      // It leaves sideways and falls straight, so it bends less and less.
      const over = smooth(Math.min(1, Math.sqrt(f) * 1.02));
      fall[i].set(lerp(from.x, to.x, over) + 0.007 * Math.sin(t * 13 + f * 17) * f, from.y - drop * f, lerp(from.z, to.z, over));
    }
    writeWire(this.stream, fall, (k) => {
      const f = lerp(tail, head, k);
      const thin = Math.pow(1 + 9 * f, -0.25);
      const ends = (head < 1 ? Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, k - 0.86) / 0.14, 2))) : 1) * (tail > 0 ? Math.sqrt(Math.min(1, k / 0.12)) : 1);
      const near = scale ? scale(fall[Math.round(k * last)]) : 1;
      return Math.max(1e-4, thick * thin * (1 + 0.045 * Math.sin(t * 19 - f * 17)) * ends * (1 - 0.45 * tail) * near);
    });
  }

  /** Brings the torch in from the upper left of a bowl at the origin, and burns it this strongly. Both 0 to 1. */
  burn(near: number, lit: number, t: number) {
    const { torch, flame } = this;
    torch.visible = near > 0.001;
    if (!torch.visible) return;
    torch.position.set(-0.78 - 1.5 * (1 - near), 0.92 + 1.7 * (1 - near), 0.5);
    torch.position.x += 0.05 * Math.sin(t * 0.9);
    torch.rotation.set(-0.3, 0, 0.62);
    // The flame is flat, and always turned to us.
    flame.scale.set(0.62, 1.35, 1);
    flame.material.uniforms.uPower.value = lit;
  }

  /** Where the lip is that it pours from. */
  spout(to: THREE.Vector3) {
    const { crucible } = this;
    return to.set(-BOWL * LIP.out, -LIP.down, 0).multiply(crucible.scale).applyAxisAngle(OUT, crucible.rotation.z).add(crucible.position);
  }

  /**
   * Brings the torch in to point at a place, and burns it this strongly. Both 0 to 1. `way` points from there to the torch, and is as
   * long as the flame. The flame is flat, and is kept turned to `eye`. Says where the flame starts.
   */
  aim(at: THREE.Vector3, way: THREE.Vector3, near: number, lit: number, eye: THREE.Vector3, to: THREE.Vector3) {
    const { torch, flame } = this;
    torch.visible = near > 0.001;
    const long = way.length();
    this.up.copy(way).divideScalar(long);
    to.copy(at).add(way).addScaledVector(this.up, 1.9 * (1 - near));
    torch.position.copy(to);
    this.front.copy(eye).sub(to);
    this.front.addScaledVector(this.up, -this.front.dot(this.up)).normalize();
    this.side.crossVectors(this.up, this.front);
    torch.quaternion.setFromRotationMatrix(this.turn.makeBasis(this.side, this.up, this.front));
    // The torch itself may have been made smaller or bigger than it was drawn.
    flame.scale.set(0.6 * long, 1.15 * long, 1).divideScalar(torch.scale.x);
    flame.material.uniforms.uPower.value = lit;
    return to;
  }
  private readonly up = new THREE.Vector3();
  private readonly front = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly turn = new THREE.Matrix4();

  /** One of the two glows in the air, round a place in the world. */
  glow(which: 0 | 1, at: THREE.Vector3, behind: number, size: number, power: number) {
    const haze = this.haze[which];
    haze.position.copy(at).setZ(at.z - behind);
    haze.scale.setScalar(size);
    haze.material.uniforms.uPower.value = power;
    haze.visible = power > 0.002;
  }

  /** Sparks jumping from a place in the holder. `size` is in pixels, one unit away. */
  spray(from: THREE.Vector3, power: number, jump: number, size: number) {
    const { sparks } = this;
    const { uniforms } = sparks.material;
    uniforms.uPower.value = power;
    sparks.visible = power > 0.01;
    uniforms.uFrom.value.copy(from);
    uniforms.uJump.value = jump;
    uniforms.uSize.value = size;
  }

  /** Just behind the bowl. Anything put there isn't cut through by it. */
  get back() {
    const { matrixWorld } = this.crucible;
    return matrixWorld.elements[14] - (BOWL + WALL) * 1.06 * matrixWorld.getMaxScaleOnAxis();
  }
}

const OUT = new THREE.Vector3(0, 0, 1);
