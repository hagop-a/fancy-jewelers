import * as THREE from "three";
import { clamp, lerp, smooth, span } from "@/lib/jewel/math";
import { createMetal } from "@/lib/jewel/studio";
import { BOWL, EMBER, LIP, type Clock } from "./foundry";
import { patch } from "./reveal";

/** The gold is measured over a square this far from the middle of the bowl to each side, in this many steps. */
const WIDE = BOWL + 0.02;
const CELLS = 288;
/** Stages of melting, by how far each is blurred, in cells. The first is the pile gone soft. */
const STAGES = [3, 4, 5.6, 8, 11.5, 17];
/** The surface reaches past the bowl, so that it can run out along the lip. */
const REACH = 1.08;

/**
 * The melting spreads from where the flame lands. It would have got this far before the first of the gold lets go, which is when it goes
 * soft instead and sinks down onto the clay. From letting go to being part of the puddle takes as long as it does to spread `RUN`.
 */
const LEAD = 0.66;
const RUN = 0.7;
/** How far it has to spread to be done with the last of the gold. */
const SPREAD = LEAD + 0.74 + RUN;
/** How long the sinking takes, as a share of all of it. */
const SINK = 0.25;
/** No soft gold stands higher than this. */
const MOST = 0.13;

/** Something solid lying in the bowl, and points all over it with half how thick it is there. */
export type Lump = { object: THREE.Object3D; body: readonly { points: readonly THREE.Vector3[]; thin: number }[] };

/** How much there is under a level surface this deep in a round bowl. */
const volume = (deep: number) => (Math.PI * deep * deep * (3 * BOWL - deep)) / 3;
/**
 * The puddle that much gold makes. It won't wet the clay, so it stands up in a dome, unless it is `flat` because it is running out.
 * Says how far up the bowl it reaches, how far out that is, and how much higher it is in the middle.
 */
function puddle(much: number, flat = 0) {
  let low = 0, high = BOWL, edge = 0, dome = 0;
  for (let i = 0; i < 22; i++) {
    const deep = (low + high) / 2;
    edge = Math.sqrt(2 * BOWL * deep - deep * deep);
    dome = Math.min(0.3 * edge, 0.115) * (1 - flat);
    if (volume(deep) + 0.7 * Math.PI * edge * edge * dome < much) low = deep;
    else high = deep;
  }
  return { foot: low - BOWL, edge, dome };
}

/** Where the heat is, how far the gold has let go, and what it sees reflected in itself. Shared by the links, the melted gold and the bowl. */
const FIRE = /* glsl */ `
  uniform float uHeat, uMelt, uDrain, uFire, uDark, uTime, uBlur;
  uniform vec3 uSpot, uFrom, uEye, uUp;
  ${EMBER}

  /** Heat spreads out from where the flame lands, and the gold there lets go first. */
  float heatAt(vec2 q) {
    float d = length(q - uSpot.xz);
    return clamp(uHeat * 1.6 - d * 0.9, 0.0, 0.78);
  }
  /** How long ago the gold in some place let go. */
  float since(vec2 q) { return uMelt * ${SPREAD.toFixed(3)} - ${LEAD.toFixed(3)} - length(q - uSpot.xz); }
  float ripe(vec2 q) { return clamp(since(q) / 0.34, 0.0, 1.0); }
  /** Before that it goes soft and sinks. Gold carries heat so well that a whole ring does so at once. */
  float limp(float when) { return smoothstep(when, when + ${SINK.toFixed(3)}, uMelt); }

  /** The clay glows near the gold, and is lit by it further up. */
  vec3 clayLight(vec3 q, vec3 hot) {
    float d = length(q - hot);
    float heat = uHeat * (0.05 + 0.42 * exp(-d * d * 4.4));
    return ember(heat) * 0.6 + vec3(1.0, 0.2, 0.02) * uHeat * 0.22 * exp(-d * 2.1);
  }

  /** What there is to see from a place in the bowl, in some direction: the wall, the flame, or the night. */
  vec3 around(vec3 p, vec3 d) {
    float b = dot(p, d), c = dot(p, p) - ${(BOWL * BOWL).toFixed(4)};
    vec3 q = p + d * (sqrt(max(b * b - c, 0.0)) - b);
    float wall = smoothstep(0.04, -0.04, dot(q, uUp));
    vec3 clay = clayLight(q, uSpot) + vec3(0.36, 0.35, 0.34) * mix(1.0, 0.07, uDark);
    // Over the rim it is dark, but for one window high up behind it, in four panes.
    const vec3 to_ = vec3(0.196, 0.784, -0.589);
    vec2 pane = vec2(dot(d, vec3(0.949, 0.0, 0.316)), dot(d, vec3(-0.248, 0.621, 0.744))) / max(dot(d, to_), 0.05);
    vec2 soft = vec2(0.03 + 0.5 * uBlur);
    vec2 in_ = smoothstep(vec2(0.44, 0.3) + soft * 0.4, vec2(0.44, 0.3) - soft, abs(pane)) * max(vec2(uBlur), smoothstep(vec2(0.012), vec2(0.03), abs(pane - vec2(0.05, 0.02))));
    float room = max(dot(d, vec3(-0.46, 0.68, 0.571)), 0.0);
    vec3 night = vec3(0.012, 0.014, 0.024) + vec3(0.34, 0.33, 0.34) * room * room * room + vec3(0.92, 0.98, 1.1) * in_.x * in_.y * step(0.05, dot(d, to_)) * 1.3;
    vec3 light = mix(mix(vec3(0.9), night, uDark), clay, wall);
    for (int i = 0; i < 4; i++) {
      float f = (float(i) + 0.5) / 4.0;
      vec3 to = mix(uFrom, uSpot, f) - p;
      float ahead = dot(to, d);
      float off = dot(to, to) - ahead * ahead;
      float width = mix(0.0005, 0.0026, f);
      light += step(0.0, ahead) * exp(-off / width) * mix(vec3(1.2, 1.7, 2.6), vec3(1.5, 1.25, 1.15), f) * uFire;
    }
    return light;
  }

  /** Gold is a mirror, hot or cold. */
  vec3 mirrored(vec3 p, vec3 n, vec3 tint) {
    vec3 v = normalize(uEye - p);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    return around(p, reflect(-v, n)) * mix(tint, vec3(1.0), pow(1.0 - facing, 5.0));
  }
`;

/** The shape of the melted gold: how high it stands over the clay at any place in the bowl. */
const SHAPE = /* glsl */ `
  uniform sampler2D uSoftA, uSoftB;
  uniform float uFoot, uEdge, uDome, uRagged, uLip;
  float ground(vec2 q) { return -sqrt(max(${(BOWL * BOWL).toFixed(4)} - dot(q, q), 0.0)); }
  float pile(vec2 q, float stage) {
    vec2 uv = q / ${(2 * WIDE).toFixed(3)} + 0.5;
    vec4 a = max(vec4(0.0), 1.0 - abs(vec4(0.0, 1.0, 2.0, 3.0) - stage));
    vec2 b = max(vec2(0.0), 1.0 - abs(vec2(4.0, 5.0) - stage));
    return dot(texture2D(uSoftA, uv), a) + dot(texture2D(uSoftB, uv).xy, b);
  }
  /** When what lies there goes soft. */
  float when(vec2 q) { return texture2D(uSoftB, q / ${(2 * WIDE).toFixed(3)} + 0.5).w; }
  /** Tipped, it lies level all the way out along the lip, which is further out than the bowl is round. */
  bool spout(vec2 q) { return uLip > 0.5 && q.x < 0.0; }
  /** The puddle, round at the edge and a little higher in the middle. */
  float pool(vec2 q) {
    float a = atan(q.y, q.x);
    float edge = uEdge * (1.0 + uRagged * (0.55 * sin(a * 2.0 + 0.7) + 0.4 * sin(a * 3.0 + 2.1) + 0.3 * sin(a * 5.0 + 4.0)));
    if (edge < 0.001) return -1.0;
    float x = length(q) / edge, low = ground(q);
    if (x >= 1.0) return (1.0 - x) * edge * 3.0;
    return max(uFoot, low) - low + uDome * pow(1.0 - pow(x, 2.3), 0.56);
  }
  float thick(vec2 q) {
    float melted = pool(q);
    float swell = smoothstep(0.7, 1.0, limp(when(q)));
    // Never far under the clay, or it would show below the bowl where the two meet.
    if (swell <= 0.0) return max(melted, -0.01);
    // It swells up round what is sinking into it. Then it lets go, blurs, runs down toward the middle, and is taken up by the puddle.
    float u = ripe(q), v = clamp(since(q) / ${RUN.toFixed(3)}, 0.0, 1.0);
    float heap = pile(q * (1.0 + 0.7 * v * v + 2.4 * uDrain), 4.0 * u) * swell * (1.0 - smoothstep(0.3, 1.0, v)) - 0.008 * (1.0 - swell * (1.0 - u));
    float k = 0.012 + 0.05 * u;
    float h = max(k - abs(heap - melted), 0.0) / k;
    return max(heap, melted) + h * h * k * 0.25;
  }
  float high(vec2 q) { return spout(q) ? uFoot : ground(q) + thick(q); }
`;

/**
 * A pile of gold in a bowl, melting. The links are drawn as links until the heat gets to them. From there on a surface takes over
 * that starts out in exactly their shape, goes soft, and runs down into a pool holding as much gold as there was.
 */
export class Melt {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly look = {
    uTime: { value: 0 } as Clock,
    /** How far the heat has got, and how far the melting has. */
    uHeat: { value: 0 },
    uMelt: { value: 0 },
    /** How far the last of it has run down to the middle. */
    uDrain: { value: 0 },
    /** Where the flame lands and where it comes from, seen from the middle of the bowl, and how strong it is. */
    uSpot: { value: new THREE.Vector3(-0.1, -0.7, 0.06) },
    uFrom: { value: new THREE.Vector3(-0.7, 0.2, 0.3) },
    uFire: { value: 0 },
    /** How dark it is round the bowl. */
    uDark: { value: 1 },
    /** How far what it mirrors has run together, because it is on the move. */
    uBlur: { value: 0 },
    uEye: { value: new THREE.Vector3(0, 5, 5) },
    /** Which way is up out of the bowl, which changes as it is tipped. */
    uUp: { value: new THREE.Vector3(0, 1, 0) },
  };
  private readonly shape = {
    uSoftA: { value: null as THREE.DataTexture | null },
    uSoftB: { value: null as THREE.DataTexture | null },
    uFoot: { value: -1 },
    uEdge: { value: 0 },
    uDome: { value: 0 },
    uRagged: { value: 0 },
    uLip: { value: 0 },
  };
  /** From the world to the bowl, for the links, and from what the camera sees to the bowl, for the way things face. */
  private readonly into = { value: new THREE.Matrix4() };
  private readonly back = { value: new THREE.Matrix3() };
  /** Where the hot gold is for the clay, which turns with the bowl. */
  private readonly warm = { value: new THREE.Vector3() };
  /** How much gold there is, and how much of it has let go by each step of the melting. */
  private much = volume(0.15);
  private readonly share = new Float32Array(33);
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();

  constructor(clock: Clock, fine = window.innerWidth < 900 ? 150 : 230) {
    this.look.uTime = clock;
    const geometry = new THREE.PlaneGeometry(REACH * 2, REACH * 2, fine, fine).rotateX(-Math.PI / 2);
    const gold = createMetal("yellow", { roughness: 0.12 });
    patch(gold, "melt", (shader) => {
      Object.assign(shader.uniforms, this.look, this.shape);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vBowl;\n${FIRE}\n${SHAPE}`)
        .replace(
          "#include <begin_vertex>",
          `vec3 transformed = position;
          transformed.y = high(position.xz) - 0.002;
          vBowl = transformed;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vBowl;\nuniform mat3 normalMatrix;\n${FIRE}\n${SHAPE}`)
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec2 at_ = vBowl.xz;
          bool out_ = spout(at_);
          if (out_) {
            // Whatever is inside the clay there, with the lip pulled out of the round of the bowl just as it was when it was made.
            vec3 own = vec3(at_.x * uUp.y - vBowl.y * uUp.x, dot(vBowl, uUp), at_.y);
            float off = atan(own.z, -own.x), up = clamp((own.y + 0.42) / 0.44, 0.0, 1.0);
            float pull = exp(-off * off / 0.09) * up * up * (3.0 - 2.0 * up);
            if (own.y > 0.012 || length(vec3(own.x / (1.0 + ${(LIP.out - 1).toFixed(2)} * pull), own.y + ${LIP.down.toFixed(3)} * pull, own.z / (1.0 + 0.04 * pull))) > ${(BOWL + 0.004).toFixed(3)}) discard;
          } else if (length(at_) > ${BOWL.toFixed(3)} || thick(at_) < 0.003) discard;
          float runny = smoothstep(0.12, 0.6, ripe(at_)) * step(0.001, uMelt);
          runny = out_ ? 1.0 : max(runny, smoothstep(0.0, 0.03, pool(at_)));
          float hot = max(heatAt(at_), 0.72 * runny * smoothstep(0.0, 0.3, uHeat));
          vec3 tint = diffuseColor.rgb;
          diffuseColor.rgb *= 1.0 - 0.82 * smoothstep(0.05, 0.5, hot);`,
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.05, runny);")
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          const float e_ = 0.0056;
          vec2 slope = out_ ? vec2(0.0) : vec2(
            high(at_ + vec2(e_, 0.0)) - high(at_ - vec2(e_, 0.0)),
            high(at_ + vec2(0.0, e_)) - high(at_ - vec2(0.0, e_))) / (2.0 * e_);
          // The flame presses on it, and it trembles.
          vec2 from_ = at_ - uSpot.xz;
          float far_ = length(from_) + 1e-4;
          vec2 way_ = from_ / far_;
          slope += runny * uFire * way_ * (0.9 * far_ * exp(-far_ * far_ * 34.0) + 0.05 * sin(far_ * 74.0 - uTime * 21.0) * exp(-far_ * 5.5));
          slope += runny * 0.05 * vec2(sin(at_.y * 9.0 + uTime * 0.8 + 1.6 * sin(at_.x * 7.0 - uTime * 0.6)), cos(at_.x * 8.0 - uTime * 0.7 + 1.4 * sin(at_.y * 6.0 + uTime * 0.5)));
          slope += uBlur * vec2(0.05 * sin(at_.x * 11.0 + uTime * 6.0 + 1.2 * sin(at_.y * 8.0)), 0.04 * cos(at_.x * 8.0 + uTime * 5.0 + at_.y * 9.0));
          vec3 up_ = normalize(vec3(-slope.x, 1.0, -slope.y));
          normal = normalize(normalMatrix * up_);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          // It gives off light of its own, and mirrors the hot clay and the flame.
          float facing = abs(dot(normal, normalize(vViewPosition)));
          float own_ = mix(hot * mix(0.74, 1.0, facing) * mix(0.86, 1.0, stir(vBowl * 2.0, uTime)), 0.98 * hot + 0.12 * uFire * exp(-far_ * far_ * 16.0), runny);
          totalEmissiveRadiance += ember(own_) * mix(0.95, 0.22, runny);
          totalEmissiveRadiance += mirrored(vBowl, up_, tint) * mix(0.34, 1.08, runny) * smoothstep(0.0, 0.2, uHeat);
          totalEmissiveRadiance += vec3(0.34, 0.4, 0.62) * uFire * exp(-far_ * far_ * 60.0) * (0.24 + 0.05 * sin(uTime * 31.0));`,
        );
    });
    this.mesh = new THREE.Mesh(geometry, gold);
    this.mesh.frustumCulled = false;
  }

  /** Lets the gold be heated and sink, and gives way to the melted gold where it has got to. */
  soften(material: THREE.MeshStandardMaterial) {
    patch(material, "soften", (shader) => {
      Object.assign(shader.uniforms, this.look, { uInto: this.into, uBack: this.back });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\nattribute vec4 aSink;\nattribute float aWhen;\nvarying vec3 vBowl;\nuniform mat4 uInto;\nuniform mat3 uBack;\n${FIRE}`)
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec4 bowl_ = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            bowl_ = instanceMatrix * bowl_;
          #endif
          vBowl = (uInto * modelMatrix * bowl_).xyz;
          float limp_ = limp(aWhen), sink_ = aSink.w * limp_;
          #ifdef USE_INSTANCING
            // A link goes flat, too.
            sink_ -= 0.86 * limp_ * (vBowl.y - (uInto * modelMatrix * instanceMatrix[3]).y);
          #endif
          vBowl.y += sink_;
          vec3 bent_ = uBack * vNormal;
          vNormal = normalize((bent_ - aSink.xyz * (limp_ * bent_.y / max(1.0 + limp_ * aSink.y, 0.1))) * uBack);`,
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          // The bowl may be tipped, so down in the bowl isn't always down on the screen.
          vec3 rise_ = vec3(uBack[0][1], uBack[1][1], uBack[2][1]);
          mvPosition.xyz += rise_ * (sink_ / dot(rise_, rise_));
          gl_Position = projectionMatrix * mvPosition;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vBowl;\nuniform mat3 uBack;\n${FIRE}`)
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          bool in_ = vBowl.y < 0.05 && length(vBowl.xz) < ${(BOWL + 0.05).toFixed(3)};
          if (in_ && ripe(vBowl.xz) > 0.03) discard;
          float hot = in_ ? heatAt(vBowl.xz) : 0.0;
          vec3 tint = diffuseColor.rgb;
          diffuseColor.rgb *= 1.0 - 0.82 * smoothstep(0.05, 0.5, hot);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          if (in_ && uHeat > 0.0) {
            float facing = abs(dot(normal, normalize(vViewPosition)));
            totalEmissiveRadiance += ember(hot * mix(0.74, 1.0, facing) * mix(0.86, 1.0, stir(vBowl * 2.0, uTime))) * 0.95;
            totalEmissiveRadiance += mirrored(vBowl, normalize(uBack * normal), tint) * 0.34 * smoothstep(0.0, 0.2, uHeat);
          }`,
        );
    });
  }

  /** Makes the inside of a bowl glow round the gold. The clay's own shader already knows where it is on it. */
  bake(clay: THREE.MeshStandardMaterial) {
    patch(clay, "bake", (shader) => {
      Object.assign(shader.uniforms, this.look, { uWarm: this.warm });
      shader.fragmentShader = shader.fragmentShader
        // The colours of heat are in the clay's shader already, further down.
        .replace("#include <common>", `#include <common>\nuniform vec3 uWarm;\n${FIRE.replace(EMBER, "vec3 ember(float h);\nfloat stir(vec3 p, float t);")}`)
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          {
            float inner = smoothstep(${(BOWL + 0.055).toFixed(3)}, ${(BOWL + 0.016).toFixed(3)}, length(vClay));
            totalEmissiveRadiance += clayLight(vClay, uWarm) * inner;
            float by_ = length(vClay - uWarm);
            diffuseColor.rgb *= 1.0 - 0.75 * uHeat * uDark * inner * exp(-by_ * by_ * 3.2);
            // Darker at the bottom, where gold has been melted in it before.
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.74, 0.68), inner * smoothstep(-0.3, -0.8, vClay.y));
            float near_ = length(vClay - uWarm);
            totalEmissiveRadiance += vec3(0.3, 0.34, 0.5) * uFire * exp(-near_ * near_ * 18.0) * 0.1 * inner;
          }`,
        );
    });
  }

  /**
   * Measures a pile of links lying in the bowl. `loop` is the wire of one link, and `thin` is half as thick as that is. `into` takes
   * the places of the links to the bowl's own size and place. Anything else lying there goes in `others`.
   */
  take(links: THREE.InstancedMesh, loop: readonly THREE.Vector3[], thin: number, into: THREE.Matrix4, others: readonly Lump[] = []) {
    const { m } = this;
    const at = new THREE.Vector3();
    const column = new Columns();
    const add = (points: readonly THREE.Vector3[], thin: number, place: THREE.Matrix4) => {
      m.multiplyMatrices(into, place);
      const r = thin * m.getMaxScaleOnAxis();
      for (const point of points) column.add(at.copy(point).applyMatrix4(m), r);
    };
    const each = Array.from({ length: links.count }, (_, i) => {
      const place = new THREE.Matrix4();
      links.getMatrixAt(i, place);
      return place;
    });
    for (const place of each) add(loop, thin, place);
    for (const { object, body } of others) for (const { points, thin } of body) add(points, thin, object.matrix);

    // Gone soft, it all lies on the clay with no air left in it.
    const solid = column.join();
    this.much = clamp(column.much, 0.012, 0.16);
    this.count(solid);
    const packed = [new Uint16Array(CELLS * CELLS * 4), new Uint16Array(CELLS * CELLS * 4)];
    let before = 0;
    STAGES.forEach((wide, k) => {
      blur(solid, Math.sqrt(wide * wide - before * before));
      before = wide;
      if (!k) {
        for (let i = 0; i < solid.length; i++) solid[i] = MOST * (1 - Math.exp(-solid[i] / MOST));
        column.low.set(solid);
      }
      const data = packed[k >> 2];
      for (let i = 0; i < solid.length; i++) data[i * 4 + (k & 3)] = THREE.DataUtils.toHalfFloat(solid[i]);
    });

    // Everything goes down until it is just under the top of that, the links one by one and the rest a piece at a time. It has to be
    // there before the first of it lets go.
    const { x, z } = this.look.uSpot.value;
    const when = (p: THREE.Vector3) => (LEAD + Math.hypot(p.x - x, p.z - z)) / SPREAD - SINK;
    const sum = new Float32Array(CELLS * CELLS), weight = new Float32Array(CELLS * CELLS);
    const mark = (p: THREE.Vector3, time: number) => {
      const i = column.cell(p);
      sum[i] += time;
      weight[i] += 1;
    };
    const copies = links.instanceMatrix.count;
    const sink = floats(links.geometry, "aSink", 4, copies), whens = floats(links.geometry, "aWhen", 1, copies);
    each.forEach((place, i) => {
      m.multiplyMatrices(into, place);
      whens[i] = when(at.setFromMatrixPosition(m));
      sink[i * 4 + 3] = 0;
      for (const point of loop) {
        sink[i * 4 + 3] += column.sink(at.copy(point).applyMatrix4(m)) / loop.length;
        mark(at, whens[i]);
      }
    });
    for (const { object, body } of others) {
      m.multiplyMatrices(into, object.matrix);
      const size = m.getMaxScaleOnAxis();
      const marks = body.flatMap(({ points, thin }) => points.map((point) => {
        const p = point.clone().applyMatrix4(m);
        return { p, down: column.sink(p) + FLAT * p.y, far: (1.6 * thin * size) ** 2 };
      }));
      const first = Math.min(...marks.map(({ p }) => when(p)));
      for (const { p } of marks) mark(p, first);
      object.traverse((part) => {
        if (part instanceof THREE.Mesh) bend(part, part === object ? m : at_.multiplyMatrices(m, (part.updateMatrix(), part.matrix)), marks, first);
      });
    }
    blur(sum, 9);
    blur(weight, 9);
    for (let i = 0; i < sum.length; i++) packed[1][i * 4 + 3] = THREE.DataUtils.toHalfFloat(weight[i] > 1e-7 ? sum[i] / weight[i] : 1);

    const [a, b] = packed.map((data) => {
      const texture = new THREE.DataTexture(data, CELLS, CELLS, THREE.RGBAFormat, THREE.HalfFloatType);
      texture.magFilter = texture.minFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      return texture;
    });
    this.shape.uSoftA.value?.dispose();
    this.shape.uSoftB.value?.dispose();
    this.shape.uSoftA.value = a;
    this.shape.uSoftB.value = b;
  }

  /** Points the flame at the thick of the pile, and works out how much of it is in the puddle by each step, so that none goes missing. */
  private count(solid: Float32Array) {
    const { share, look } = this;
    let whole = 0, x = 0, z = 0;
    const each = (go: (q: number, px: number, pz: number) => void) => {
      for (let j = 1; j < CELLS; j += 3) for (let i = 1; i < CELLS; i += 3) if (solid[j * CELLS + i] > 0) go(solid[j * CELLS + i], middle(i), middle(j));
    };
    each((q, px, pz) => {
      whole += q;
      x += q * px;
      z += q * pz;
    });
    const spot = look.uSpot.value.set((x / (whole || 1)) * 0.85 - 0.05, 0, (z / (whole || 1)) * 0.85 - 0.02);
    spot.y = -Math.sqrt(BOWL * BOWL - spot.x * spot.x - spot.z * spot.z) + 0.09;
    share.fill(0);
    each((q, px, pz) => {
      const far = Math.hypot(px - spot.x, pz - spot.z);
      for (let k = 1; k < share.length; k++) {
        const since = (k / (share.length - 1)) * SPREAD - LEAD - far;
        share[k] += (q * smooth(span(since / RUN, 0.3, 1))) / (whole || 1);
      }
    });
  }

  /** How far the bowl has to be tipped for what is left in it to run out over the lip. */
  tip(left: number) {
    return Math.asin(clamp((0.012 - puddle(this.much * left, 1).foot) / (BOWL * LIP.out)));
  }

  /**
   * Call every frame, once the camera and the bowl are where they are going to be. `melted` is how much has melted, and `left` how much
   * of it hasn't been poured out.
   */
  update(crucible: THREE.Object3D, camera: THREE.Camera, melted: number, left = 1) {
    const { mesh, look, shape, into, back, warm } = this;
    // It stays level while the bowl is tipped, so it goes along with it but doesn't turn.
    mesh.position.copy(crucible.position);
    mesh.scale.copy(crucible.scale);
    mesh.updateMatrixWorld(true);
    into.value.copy(mesh.matrixWorld).invert();
    look.uEye.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(into.value);
    back.value.setFromMatrix4(this.m.copy(into.value).multiply(camera.matrixWorld));
    look.uUp.value.set(0, 1, 0).applyQuaternion(crucible.quaternion);
    warm.value.copy(look.uSpot.value).applyQuaternion(this.q.copy(crucible.quaternion).invert());

    look.uMelt.value = melted;
    look.uDrain.value = smooth(span(melted, 0.6, 0.96));
    const { share } = this;
    const step = melted * (share.length - 1), k = Math.min(share.length - 2, Math.floor(step));
    const gone = lerp(share[k], share[k + 1], step - k);
    // It lies flat once it is tipped far enough to run out along the lip.
    const lip = -BOWL * LIP.out * Math.sin(crucible.rotation.z);
    const running = smooth(span(puddle(this.much * left, 1).foot - lip, -0.16, -0.01));
    const { foot, edge, dome } = puddle(this.much * gone * left, running);
    const there = gone * left > 0.002;
    shape.uFoot.value = there ? foot : -1;
    shape.uEdge.value = there ? edge : 0;
    shape.uDome.value = dome;
    shape.uRagged.value = 0.24 * (1 - smooth(span(melted, 0.4, 1)));
    shape.uLip.value = running > 0.98 ? 1 : 0;
    look.uBlur.value = running;
    mesh.visible = look.uHeat.value > 0 && melted > 0 && left > 0.002;
  }

  /** How far below the middle of the bowl the top of the melted gold is, for a bowl of the ordinary size. */
  get surface() {
    return this.shape.uFoot.value + this.shape.uDome.value;
  }

  dispose() {
    this.shape.uSoftA.value?.dispose();
    this.shape.uSoftB.value?.dispose();
  }
}

/** How wide each of the small squares is that the gold is measured in, and where the middle of one of them is. */
const CELL = (2 * WIDE) / CELLS;
const middle = (i: number) => (i + 0.5) * CELL - WIDE;
const clayUnder = (x: number, z: number) => -Math.sqrt(Math.max(0, BOWL * BOWL - x * x - z * z));

/** How much flatter something is once it has gone soft, as a share of how thick it was. */
const FLAT = 0.6;
/** Points all over something solid, how far each goes down, and how far round it that counts for. */
type Mark = { p: THREE.Vector3; down: number; far: number };
const at_ = new THREE.Matrix4();

/**
 * Works out how far every point of something sinks: as far as what is near it in the thing itself, so that it bends and doesn't tear.
 * The steepness of that goes along, which is what turns the way it faces.
 */
function bend({ geometry }: THREE.Mesh, place: THREE.Matrix4, marks: readonly Mark[], when: number) {
  const { position } = geometry.attributes;
  const sink = floats(geometry, "aSink", 4);
  floats(geometry, "aWhen", 1).fill(when);
  const at = new THREE.Vector3(), way = new THREE.Vector3(), one = new THREE.Vector3(), two = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i).applyMatrix4(place);
    let all = 1e-9, sum = 0;
    one.set(0, 0, 0);
    two.set(0, 0, 0);
    for (const { p, down, far } of marks) {
      const d = p.distanceToSquared(at);
      if (d > far * 9) continue;
      const near = Math.exp(-d / far);
      all += near;
      sum += near * down;
      way.subVectors(p, at).multiplyScalar((2 * near) / far);
      one.addScaledVector(way, down);
      two.add(way);
    }
    const down = sum / all;
    one.addScaledVector(two, -down).divideScalar(all);
    one.y -= FLAT;
    one.toArray(sink, i * 4);
    sink[i * 4 + 3] = down - FLAT * at.y;
  }
}

/** Numbers that go with every point of a shape, or with every copy of it. Made once, and written over after that. */
function floats(geometry: THREE.BufferGeometry, name: string, size: number, copies = 0) {
  const count = copies || geometry.attributes.position.count;
  let attribute = geometry.getAttribute(name) as THREE.BufferAttribute | undefined;
  if (attribute?.count !== count) {
    const array = new Float32Array(count * size);
    attribute = copies ? new THREE.InstancedBufferAttribute(array, size) : new THREE.BufferAttribute(array, size);
    geometry.setAttribute(name, attribute);
  }
  attribute.needsUpdate = true;
  return attribute.array as Float32Array;
}

/** What there is over each small square of the clay: from how high to how high, as many times as there is something. */
class Columns {
  /** How much gold there is in all. */
  much = 0;
  /** How high it stands everywhere once the air has gone out of it. */
  readonly low = new Float32Array(CELLS * CELLS);
  private readonly over = new Map<number, number[]>();

  /** A ball this big. */
  add({ x, y, z }: THREE.Vector3, r: number) {
    const cx = (x + WIDE) / CELL - 0.5, cz = (z + WIDE) / CELL - 0.5;
    const reach = r / CELL;
    for (let j = Math.max(0, Math.ceil(cz - reach)); j <= Math.min(CELLS - 1, cz + reach); j++) {
      for (let i = Math.max(0, Math.ceil(cx - reach)); i <= Math.min(CELLS - 1, cx + reach); i++) {
        const left = r * r - ((i - cx) ** 2 + (j - cz) ** 2) * CELL * CELL;
        if (left <= 0) continue;
        const k = j * CELLS + i, half = Math.sqrt(left), up = y - clayUnder(middle(i), middle(j));
        const column = this.over.get(k);
        if (column) column.push(up - half, up + half);
        else this.over.set(k, [up - half, up + half]);
      }
    }
  }

  /** Joins whatever overlaps, and says how high all of it would stand with nothing in between. */
  join() {
    const solid = new Float32Array(CELLS * CELLS);
    for (const [k, column] of this.over) {
      const order = Array.from({ length: column.length / 2 }, (_, i) => i * 2).sort((a, b) => column[a] - column[b]);
      const joined: number[] = [];
      for (const i of order) {
        const last = joined.length - 1;
        if (last > 0 && column[i] <= joined[last]) joined[last] = Math.max(joined[last], column[i + 1]);
        else joined.push(column[i], column[i + 1]);
      }
      this.over.set(k, joined);
      for (let i = 0; i < joined.length; i += 2) solid[k] += joined[i + 1] - joined[i];
      this.much += solid[k] * CELL * CELL;
    }
    return solid;
  }

  /** How far the middle of something sinks before it is hidden in the soft gold. */
  sink({ x, y, z }: THREE.Vector3) {
    const [i, j, fx, fz] = this.near(x, z);
    const { low } = this, k = j * CELLS + i;
    const high = lerp(lerp(low[k], low[k + 1], fx), lerp(low[k + CELLS], low[k + CELLS + 1], fx), fz);
    return clayUnder(x, z) + 0.45 * high - 0.004 - y;
  }

  cell({ x, z }: THREE.Vector3) {
    const [i, j, fx, fz] = this.near(x, z);
    return (j + Math.round(fz)) * CELLS + i + Math.round(fx);
  }

  private near(x: number, z: number): [number, number, number, number] {
    const cx = clamp((x + WIDE) / CELL - 0.5, 1, CELLS - 2.001), cz = clamp((z + WIDE) / CELL - 0.5, 1, CELLS - 2.001);
    const i = Math.floor(cx), j = Math.floor(cz);
    return [i, j, cx - i, cz - j];
  }
}

/** Blurs a square of numbers in place. Three passes of a plain average come very close to the real thing. */
function blur(data: Float32Array, wide: number) {
  const line = new Float32Array(CELLS);
  const reach = Math.max(1, Math.round((Math.sqrt(4 * wide * wide + 1) - 1) / 2));
  const narrow = wide < 1.2;
  for (const [step, next] of [[1, CELLS], [CELLS, 1]]) {
    for (let j = 0; j < CELLS; j++) {
      const from = j * next;
      for (let pass = 0; pass < (narrow ? 1 : 3); pass++) {
        for (let i = 0; i < CELLS; i++) line[i] = data[from + i * step];
        if (narrow) {
          const side = wide * wide * 0.5;
          for (let i = 0; i < CELLS; i++) data[from + i * step] = line[i] * (1 - 2 * side) + ((line[i - 1] ?? 0) + (line[i + 1] ?? 0)) * side;
          continue;
        }
        let sum = 0;
        for (let i = 0; i < reach; i++) sum += line[i];
        for (let i = 0; i < CELLS; i++) {
          sum += (line[i + reach] ?? 0) - (line[i - reach - 1] ?? 0);
          data[from + i * step] = sum / (2 * reach + 1);
        }
      }
    }
  }
}
