import * as THREE from "three";
import { stone, type StoneShape } from "./cuts";
import type { Gemstone } from "./gemstones";

const vertexShader = /* glsl */ `
  varying vec3 vPoint;
  varying vec3 vFacet;
  varying vec3 vEye;
  varying vec3 vX;
  varying vec3 vY;
  varying vec3 vZ;
  #ifdef ROUGH
    attribute vec2 work;
    varying vec2 vWork;
  #endif
  #ifdef USE_INSTANCING
    // Each stone's turn, from 0 to 1, when a row of them goes in one after another.
    attribute float turn;
    uniform float uArrive;
  #endif
  #ifdef LAMP
    // Something hot that the stones are near: where it is, and how big.
    uniform vec4 uLamp;
    varying vec4 vLamp;
  #endif
  void main() {
    #ifdef ROUGH
      vWork = work;
    #endif
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = modelMatrix * instanceMatrix;
      float landed = clamp(uArrive * 1.35 - turn, 0.0, 0.35) / 0.35;
      float gap = 1.0 - landed;
      m[3].xyz += m[1].xyz * gap * gap * 3.2;
      float grown = max(landed * (2.0 - landed), 1e-3);
      m[0] *= grown;
      m[1] *= grown;
      m[2] *= grown;
    #endif
    vPoint = position;
    vFacet = normal;
    mat4 back = inverse(m);
    vEye = (back * vec4(cameraPosition, 1.0)).xyz;
    vX = normalize(m[0].xyz);
    vY = normalize(m[1].xyz);
    vZ = normalize(m[2].xyz);
    #ifdef LAMP
      vec3 way = uLamp.xyz - m[3].xyz;
      float far = max(length(way), 1e-4), wide = min(uLamp.w / far, 0.999);
      vLamp = vec4(way / far, sqrt(1.0 - wide * wide));
    #endif
    #ifdef INSIDE
      // The camera is in the stone, so it fills the screen whichever way we look.
      vec4 ahead = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
      vPoint = vEye + (back * vec4(mat3(inverse(viewMatrix)) * ahead.xyz / ahead.w, 0.0)).xyz;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    #else
      gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
    #endif
  }
`;

/**
 * Follows light through the stone. Because the stone is convex and we know every
 * facet plane, each bounce is an exact intersection rather than an approximation:
 * enter, bounce between facets while the angle is too shallow to escape, and pick
 * up a little of the studio each time some light gets out.
 */
const fragmentShader = /* glsl */ `
  varying vec3 vPoint;
  varying vec3 vFacet;
  varying vec3 vEye;
  varying vec3 vX;
  varying vec3 vY;
  varying vec3 vZ;
  uniform vec4 uPlanes[PLANES];
  uniform vec3 uSetting;
  uniform float uSet;
  uniform float uFire;
  uniform float uFade;
  uniform float uTilt;
  uniform vec3 uTint;
  uniform float uIor;
  uniform float uDark;

  #ifdef LAMP
    // The way to something hot, how wide it looks from here, and the light it gives.
    varying vec4 vLamp;
    uniform vec3 uGlow;
  #endif

  #ifdef BEAMS
    // Rays crossing the stone, in its own space: where each begins, how far it has got, and its colour.
    uniform vec3 uFrom[BEAMS];
    uniform vec3 uTo[BEAMS];
    uniform vec3 uHue[BEAMS];
    uniform int uRays;
    uniform float uThick;

    // How much of their light is seen along a stretch of our own line of sight.
    vec3 beams(vec3 o, vec3 d, float far) {
      vec3 sum = vec3(0.0);
      for (int i = 0; i < BEAMS; i++) {
        if (i >= uRays) break;
        vec3 u = uTo[i] - uFrom[i];
        vec3 w = o - uFrom[i];
        float uu = max(dot(u, u), 1e-6), ud = dot(u, d), uw = dot(u, w), dw = dot(d, w);
        float s = clamp((ud * uw - uu * dw) / max(uu - ud * ud, 1e-6), 0.0, far);
        float k = clamp((uw + s * ud) / uu, 0.0, 1.0);
        s = clamp(dot(u * k - w, d), 0.0, far);
        vec3 gap = w + d * s - u * k;
        float q = dot(gap, gap) / (uThick * uThick);
        sum += uHue[i] * (exp(-q) + 0.075 / (1.0 + q * 0.06));
      }
      return sum;
    }
  #endif

  #ifdef ROUGH
    // A stone still being cut: how dull this face is, and how freshly polished.
    varying vec2 vWork;
    uniform int uCount;
    uniform int uClear;
    #define FACETS uCount
    // The uneven skin of a crystal nobody has polished yet.
    vec3 skin(vec3 p) {
      return vec3(
        sin(p.y * 6.1 + 1.7 * sin(p.z * 4.3 + p.x * 2.0)),
        sin(p.z * 5.3 + 1.9 * sin(p.x * 5.1 + p.y * 1.7)),
        sin(p.x * 6.7 + 1.5 * sin(p.y * 4.7 + p.z * 2.3))
      );
    }
  #else
    #define FACETS PLANES
  #endif

  vec3 toWorld(vec3 v) { return vX * v.x + vY * v.y + vZ * v.z; }

  float box(vec3 d, vec3 c, vec3 u, vec2 size, float soft) {
    float w = dot(d, c);
    if (w <= 0.0) return 0.0;
    vec3 v = cross(c, u);
    vec2 p = abs(vec2(dot(d, u), dot(d, v)) / w);
    vec2 q = 1.0 - smoothstep(size - soft, size + soft, p);
    return q.x * q.y;
  }
  float lamp(vec3 d, vec3 at, float tight) {
    return pow(max(dot(d, normalize(at)), 0.0), tight);
  }

  // What the stone sees: a bright tent broken up by dark cards, plus small hard
  // lamps. The lamps are what split into colour.
  float sky(vec3 d, vec3 eye) {
    float l = mix(0.4, 1.08, smoothstep(-0.25, 0.4, d.y));
    l *= 1.0 - 0.88 * box(d, normalize(vec3(0.72, 0.42, 0.55)), normalize(vec3(0.6, 0.0, -0.79)), vec2(0.26, 0.9), 0.05);
    l *= 1.0 - 0.85 * box(d, normalize(vec3(-0.8, 0.5, 0.1)), normalize(vec3(0.12, 0.0, 0.99)), vec2(0.3, 0.8), 0.05);
    l *= 1.0 - 0.8 * box(d, normalize(vec3(0.1, 0.55, -0.83)), vec3(1.0, 0.0, 0.0), vec2(0.36, 0.42), 0.05);
    // The viewer blocks light too; that shadow draws the arrows in a round stone.
    l *= 1.0 - 0.88 * smoothstep(0.87, 0.95, dot(d, eye));
    l += 1.1 * box(d, normalize(vec3(-0.2, 0.93, 0.3)), vec3(1.0, 0.0, 0.0), vec2(0.5, 0.3), 0.06);
    float s = lamp(d, vec3(-0.5, 0.75, 0.55), 700.0) + lamp(d, vec3(0.45, 0.85, 0.3), 900.0)
      + lamp(d, vec3(0.15, 0.6, 0.8), 1100.0) + lamp(d, vec3(-0.85, 0.35, 0.3), 700.0)
      + lamp(d, vec3(0.9, 0.3, 0.2), 700.0) + lamp(d, vec3(-0.2, 0.5, -0.8), 900.0)
      + lamp(d, vec3(0.5, 0.45, -0.7), 700.0) + lamp(d, vec3(0.0, 0.98, -0.15), 1100.0)
      + lamp(d, vec3(-0.6, 0.15, 0.75), 700.0) + lamp(d, vec3(0.75, 0.6, -0.1), 800.0);
    return l + 9.0 * s;
  }

  // Low angles see the gold the stone is sitting in.
  vec3 studio(vec3 d, vec3 eye) {
    // Pieces shown face-on have the lights swung round in front of them.
    float c = cos(uTilt), s = sin(uTilt);
    vec3 a = vec3(d.x, d.y * c + d.z * s, d.z * c - d.y * s);
    vec3 b = vec3(eye.x, eye.y * c + eye.z * s, eye.z * c - eye.y * s);
    float l = sky(a, b);
    float under = uSet * smoothstep(-0.05, -0.7, d.y);
    vec3 day = mix(vec3(l), uSetting * (0.45 + l), under * 0.26);
    // With the lights down there is a little blue left in the room, and the far lamps still show.
    vec3 dusk = vec3(0.05, 0.075, 0.14) * min(l, 2.2) + vec3(0.34, 0.37, 0.42) * max(l - 2.2, 0.0);
    #ifdef LAMP
      // Here there are lamps enough to make them flash, and hot gold for them to see.
      float bright = min(l, 2.2) / 2.2, near = dot(d, vLamp.xyz);
      dusk += vec3(0.62, 0.7, 0.84) * bright * bright * bright + vec3(0.3, 0.33, 0.38) * max(l - 2.2, 0.0);
      dusk += uGlow * (smoothstep(vLamp.w - 0.03, vLamp.w + 0.03, near) + 0.16 * pow(max(near, 0.0), 5.0));
    #endif
    return mix(day, dusk, uDark);
  }

  float schlick(float c, float k) { return k + (1.0 - k) * pow(1.0 - c, 5.0); }

  // Exact reflectance leaving the stone; 1.0 past the critical angle.
  float leaving(float c, float ior) {
    float s2 = ior * ior * (1.0 - c * c);
    if (s2 >= 1.0) return 1.0;
    float t = sqrt(1.0 - s2);
    float a = (ior * c - t) / (ior * c + t);
    float b = (c - ior * t) / (c + ior * t);
    return 0.5 * (a * a + b * b);
  }

  vec3 bend(vec3 d, vec3 n, float ior, vec3 fallback) {
    vec3 r = refract(d, -n, ior);
    return dot(r, r) < 0.5 ? fallback : r;
  }

  vec3 trace(vec3 p) {
    #ifdef INSIDE
      vec3 d = normalize(p - vEye);
      vec3 eye = vec3(0.0);
      vec3 color = vec3(0.0);
      float left = 1.0;
      vec3 tone = vec3(1.0);
      p = vEye;
    #else
    vec3 n = normalize(vFacet);
    #ifdef ROUGH
      n = normalize(n + vWork.x * (0.05 * skin(p) + 0.022 * skin(p * 3.7)));
    #endif
    vec3 d = normalize(p - vEye);
    vec3 eye = toWorld(-d);
    float facing = max(dot(-d, n), 0.0);
    float f = schlick(facing, pow((uIor - 1.0) / (uIor + 1.0), 2.0));
    vec3 color = f * studio(toWorld(reflect(d, n)), eye);
    float left = 1.0 - f;
    // Colour builds up with distance: the further light travels inside, the deeper it gets.
    vec3 tone = vec3(1.0);
    d = refract(d, n, 1.0 / uIor);
    #endif

    for (int bounce = 0; bounce < BOUNCES; bounce++) {
      float t = 1e6;
      vec3 hit = vec3(0.0, 1.0, 0.0);
      int face = 0;
      for (int i = 0; i < PLANES; i++) {
        if (i >= FACETS) break;
        vec4 plane = uPlanes[i];
        float along = dot(plane.xyz, d);
        if (along > 1e-5) {
          float ti = (plane.w - dot(plane.xyz, p)) / along;
          if (ti < t) { t = ti; hit = plane.xyz; face = i; }
        }
      }
      #ifdef BEAMS
        color += left * tone * beams(p, d, t);
      #endif
      p += d * max(t, 0.0);
      tone *= exp(-uTint * max(t, 0.0));
      #ifdef ROUGH
        if (face >= uClear) hit = normalize(hit + 0.06 * skin(p));
      #endif
      float c = max(dot(d, hit), 0.0);
      float back = leaving(c, uIor);
      if (back < 1.0) {
        vec3 g = refract(d, -hit, uIor);
        float spread = 0.034 * uFire;
        vec3 r = bend(d, hit, uIor - spread, g);
        vec3 b = bend(d, hit, uIor + spread, g);
        vec3 escaped = vec3(
          studio(toWorld(r), eye).r,
          studio(toWorld(g), eye).g,
          studio(toWorld(b), eye).b
        );
        color += left * (1.0 - back) * escaped * tone;
      }
      left *= back;
      if (left < 0.015) break;
      d = reflect(d, hit);
    }
    color += left * 0.35 * tone * (1.0 - 0.93 * uDark);
    #ifdef ROUGH
      float shade = 0.7 + 0.34 * smoothstep(-0.7, 0.8, toWorld(n).y);
      color = mix(color, vec3(0.9, 0.93, 0.95) * shade, vWork.x * 0.4);
      color += vWork.y * vec3(0.5, 0.47, 0.4);
    #endif
    return color;
  }

  void main() {
    vec3 color = vec3(0.0);
    vec3 dx = dFdx(vPoint);
    vec3 dy = dFdy(vPoint);
    #if SAMPLES == 2
      color = 0.5 * (trace(vPoint + dx * 0.25 + dy * 0.25) + trace(vPoint - dx * 0.25 - dy * 0.25));
    #elif SAMPLES == 4
      color += trace(vPoint + dx * 0.125 + dy * 0.375);
      color += trace(vPoint - dx * 0.125 - dy * 0.375);
      color += trace(vPoint + dx * 0.375 - dy * 0.125);
      color += trace(vPoint - dx * 0.375 + dy * 0.125);
      color *= 0.25;
    #else
      color = trace(vPoint);
    #endif
    // A little photographic contrast: deeper darks, cleaner whites.
    color = min(color, vec3(1.0));
    color = mix(color, color * color * (3.0 - 2.0 * color), 0.55);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    gl_FragColor *= uFade;
  }
`;

/** Rays per pixel. More smooths the facet edges seen inside the stone. */
export type Samples = 1 | 2 | 4;

export type GemMaterial = THREE.ShaderMaterial & {
  uniforms: {
    uPlanes: { value: THREE.Vector4[] };
    uSetting: { value: THREE.Color };
    uSet: { value: number };
    uFire: { value: number };
    uFade: { value: number };
    uTilt: { value: number };
    uTint: { value: THREE.Vector3 };
    uIor: { value: number };
    uArrive: { value: number };
    /** How far down the lights are, from 0 to 1. */
    uDark: { value: number };
  };
};

type GemOptions = { bounces?: number; samples?: Samples; setting?: THREE.Color; set?: number; kind?: Gemstone };

/**
 * What is left of white light after it has crossed a stone once, and how strongly
 * the stone bends it. Coloured stones bend light less than diamond, so they glow
 * where a diamond would flash.
 */
const GEM_LOOK: Record<Gemstone, { colour: [number, number, number]; ior: number; fire: number }> = {
  diamond: { colour: [1, 1, 1], ior: 2.418, fire: 3 },
  sapphire: { colour: [0.05, 0.13, 0.78], ior: 1.95, fire: 1 },
  ruby: { colour: [0.86, 0.02, 0.1], ior: 1.95, fire: 1 },
  emerald: { colour: [0.03, 0.62, 0.27], ior: 1.9, fire: 0.8 },
  amethyst: { colour: [0.46, 0.14, 0.8], ior: 1.9, fire: 1 },
  aquamarine: { colour: [0.42, 0.86, 0.95], ior: 1.95, fire: 1.4 },
  garnet: { colour: [0.5, 0.01, 0.035], ior: 1.95, fire: 1 },
  peridot: { colour: [0.56, 0.82, 0.1], ior: 1.95, fire: 1.2 },
  tourmaline: { colour: [0.95, 0.28, 0.52], ior: 1.95, fire: 1.2 },
  citrine: { colour: [0.98, 0.66, 0.08], ior: 1.95, fire: 1.2 },
};

/** Distance light covers on an average crossing, in stone half-widths. */
const CROSSING = 1.9;

export function paintGem(material: GemMaterial, kind: Gemstone) {
  const { colour, ior, fire } = GEM_LOOK[kind];
  material.uniforms.uTint.value.set(...(colour.map((c) => -Math.log(c) / CROSSING) as [number, number, number]));
  material.uniforms.uIor.value = ior;
  material.uniforms.uFire.value = fire;
}

function gemMaterial(planes: THREE.Vector4[], options: GemOptions) {
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    premultipliedAlpha: true,
    defines: {
      PLANES: planes.length,
      BOUNCES: options.bounces ?? 6,
      SAMPLES: options.samples ?? 1,
    },
    uniforms: {
      uPlanes: { value: planes },
      uSetting: { value: options.setting ?? new THREE.Color("#e8bd5a") },
      uSet: { value: options.set ?? 1 },
      uFire: { value: 3 },
      uFade: { value: 1 },
      uTilt: { value: 0 },
      uTint: { value: new THREE.Vector3() },
      uIor: { value: 2.418 },
      uArrive: { value: 1 },
      uDark: { value: 0 },
    },
  }) as GemMaterial;
  if (options.kind) paintGem(material, options.kind);
  return material;
}

export const createGemMaterial = (shape: StoneShape, options: GemOptions = {}) =>
  gemMaterial(stone(shape).planes.map(({ n, d }) => new THREE.Vector4(n[0], n[1], n[2], d)), options);

/** Rays of light to be seen inside a stone. Shared between the view from outside and the one from inside. */
export type Beams = {
  uFrom: { value: THREE.Vector3[] };
  uTo: { value: THREE.Vector3[] };
  uHue: { value: THREE.Vector3[] };
  uRays: { value: number };
  uThick: { value: number };
};

export const createBeams = (most: number, thick: number): Beams => ({
  uFrom: { value: Array.from({ length: most }, () => new THREE.Vector3()) },
  uTo: { value: Array.from({ length: most }, () => new THREE.Vector3()) },
  uHue: { value: Array.from({ length: most }, () => new THREE.Vector3()) },
  uRays: { value: 0 },
  uThick: { value: thick },
});

/** A stone with rays of light crossing it, seen from outside or from within. Within, it needs a plane from -1 to 1 to draw on. */
export function createLitMaterial(shape: StoneShape, beams: Beams, inside: boolean, options: GemOptions = {}) {
  const material = createGemMaterial(shape, options);
  material.defines.BEAMS = beams.uFrom.value.length;
  if (inside) {
    material.defines.INSIDE = "";
    material.depthTest = material.depthWrite = false;
  }
  Object.assign(material.uniforms, beams);
  return material;
}

/** Something hot near the stones: where it is and how big, and the light it gives. */
export type Lamp = { uLamp: { value: THREE.Vector4 }; uGlow: { value: THREE.Color } };

/** Lets a stone see it. Only does anything while the lights are down. Has to be done before the stone is first drawn. */
export function nearLamp(material: GemMaterial, lamp: Lamp) {
  material.defines.LAMP = "";
  Object.assign(material.uniforms, lamp);
}

export type CuttingMaterial = GemMaterial & {
  uniforms: {
    /** How many of the planes are in use, and how many of those are finished facets rather than crystal. */
    uCount: { value: number };
    uClear: { value: number };
  };
};

/** For a stone that is still being cut: the planes can move, and faces can be dull. */
export function createCuttingMaterial(mostPlanes: number, options: GemOptions = {}) {
  const material = gemMaterial(Array.from({ length: mostPlanes }, () => new THREE.Vector4()), options);
  material.defines.ROUGH = "";
  material.uniforms.uCount = { value: 0 };
  material.uniforms.uClear = { value: 0 };
  return material as CuttingMaterial;
}

export function createGemGeometry(shape: StoneShape) {
  const { planes, faces } = stone(shape);
  const positions: number[] = [];
  const normals: number[] = [];
  faces.forEach((face, f) => {
    const n = planes[f].n;
    for (let i = 1; i < face.length - 1; i++) {
      for (const p of [face[0], face[i], face[i + 1]]) {
        positions.push(...p);
        normals.push(...n);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}
