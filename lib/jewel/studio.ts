import * as THREE from "three";
import type { Metal } from "./metals";

const METAL_COLOR: Record<Metal, string> = {
  yellow: "#fad389",
  white: "#e4e5e7",
  rose: "#f3c1a8",
};

/** What is being done to the band: heat at its seam, and polish travelling round it. Both 0 to 1. */
export type Work = { heat: { value: number }; polish: { value: number } };

/**
 * The photo studio everything is lit by: a white tent with an overhead softbox
 * and dark cards at the sides. The cards matter as much as the lights, because
 * polished gold on a white page only reads as gold when it has something dark
 * to reflect.
 */
const TENT = /* glsl */ `
  uniform float uSides;
  uniform float uHorizon;
  uniform float uSweep;
  float panel(vec3 d, vec3 c, vec3 u, vec2 size, float soft) {
    float w = dot(d, c);
    if (w <= 0.0) return 0.0;
    vec3 v = cross(c, u);
    vec2 p = abs(vec2(dot(d, u), dot(d, v)) / w);
    // Flat distances stretch far from the centre, so long cards need more softening at their ends.
    vec2 s = soft * (1.0 + size * size);
    vec2 q = 1.0 - smoothstep(size - s, size + s, p);
    return q.x * q.y;
  }
  vec3 tent(vec3 d) {
    float base = mix(0.5, 1.0, smoothstep(-0.2, 0.8, d.y));
    base = mix(base, 0.78, smoothstep(-0.3, -0.95, d.y));
    // Horizon card: the dark line along every polished edge.
    base *= 1.0 - uHorizon * exp(-pow((d.y + 0.06) / 0.17, 2.0));
    // Tall dark cards either side of the camera.
    base *= 1.0 - 0.85 * uSides * panel(d, normalize(vec3(-0.86, 0.1, 0.5)), normalize(vec3(0.5, 0.0, 0.86)), vec2(0.26, 1.6), 0.1);
    base *= 1.0 - 0.8 * uSides * panel(d, normalize(vec3(0.8, 0.1, 0.6)), normalize(vec3(-0.6, 0.0, 0.8)), vec2(0.2, 1.6), 0.09);
    base *= 1.0 - 0.7 * panel(d, normalize(vec3(0.15, 0.5, 0.85)), vec3(1.0, 0.0, 0.0), vec2(0.5, 0.12), 0.07);
    vec3 c = vec3(base);
    // Overhead softbox, a long strip light at camera left, and a cool rim.
    c += 2.4 * panel(d, normalize(vec3(-0.15, 0.95, 0.25)), vec3(1.0, 0.0, 0.0), vec2(0.8, 0.36), 0.07);
    c += 3.4 * panel(d, normalize(vec3(-0.45, 0.42, 0.79)), normalize(vec3(0.87, 0.0, 0.5)), vec2(0.09, 0.7), 0.035);
    c += vec3(1.3, 1.4, 1.55) * panel(d, normalize(vec3(0.75, 0.35, -0.55)), normalize(vec3(0.6, 0.0, 0.8)), vec2(0.28, 0.6), 0.1);
    c += 1.3 * panel(d, normalize(vec3(0.25, -0.75, 0.6)), vec3(0.92, 0.0, -0.38), vec2(0.7, 0.14), 0.06);
    // Bands of light and shade that cross a flat face at an angle, and slide over it as it moves.
    float across = dot(d, vec3(0.8, 0.364, -0.477));
    c *= 1.0 + uSweep * (0.75 * exp(-pow((across - 0.1) / 0.075, 2.0)) - 0.34 * exp(-pow((across + 0.13) / 0.1, 2.0))
      + 0.5 * exp(-pow((across + 0.42) / 0.09, 2.0)) - 0.3 * exp(-pow((across - 0.36) / 0.12, 2.0)));
    return c;
  }
`;

/** Pieces stand on a table under the lights, or lie flat facing them. */
export type Setup = "floor" | "wall";

/**
 * Flat faces act as mirrors. Seen square on they need light in front of them, and
 * turned they would fill with the dark side cards. So for a wall the lights swing
 * round to the front, the side cards fade back, and a few bands give the face shape.
 */
const SETUP: Record<Setup, { tilt: number; sides: number; horizon: number; sweep: number }> = {
  floor: { tilt: 0, sides: 1, horizon: 0.93, sweep: 0 },
  wall: { tilt: 0.92, sides: 0, horizon: 0.86, sweep: 1 },
};

/** How far the lights swing round toward the camera, in radians. */
export const studioTilt = (setup: Setup) => SETUP[setup].tilt;

export function createEnvironment(renderer: THREE.WebGLRenderer, setup: Setup) {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSides: { value: SETUP[setup].sides },
      uHorizon: { value: SETUP[setup].horizon },
      uSweep: { value: SETUP[setup].sweep },
    },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; ${TENT} void main() { gl_FragColor = vec4(tent(normalize(vD)), 1.0); }`,
  });
  const geometry = new THREE.SphereGeometry(10, 48, 24);
  scene.add(new THREE.Mesh(geometry, material));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0, 0.1, 50, { size: 512 });
  pmrem.dispose();
  geometry.dispose();
  material.dispose();
  return target;
}

/** Heat all through a fresh casting: 1 as it is poured, 0 once it has cooled. */
export type Glow = { value: number };

export function createMetal(metal: Metal, options: { roughness?: number; shade?: number; work?: Work; glow?: Glow } = {}) {
  const material = new THREE.MeshStandardMaterial({
    color: METAL_COLOR[metal],
    metalness: 1,
    roughness: options.roughness ?? 0.1,
    side: THREE.DoubleSide,
  });
  const { work, shade, glow } = options;
  if (glow) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uGlow = glow;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uGlow;")
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          // It cools from left to right, from yellow heat down through red.
          float side = clamp(0.5 - vViewPosition.x * 0.36, 0.0, 1.0);
          float hot = clamp(uGlow * 1.7 - (1.0 - side) * 0.7, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - 0.84 * smoothstep(0.0, 0.5, hot);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          // Brightest where it is thick and faces us; the edges lose their heat first.
          float facing = abs(dot(normal, normalize(vViewPosition)));
          vec2 pool = vViewPosition.xy * 5.0;
          float stir = 0.5 + 0.5 * sin(pool.x + 1.7 * sin(pool.y * 0.8 + 0.6) + 1.3 * sin(pool.x * 0.5 - pool.y));
          float heat = hot * mix(0.4, 1.0, facing * facing) * mix(0.78, 1.0, stir);
          totalEmissiveRadiance += vec3(0.9, 0.17, 0.0) * heat + vec3(0.14, 0.42, 0.05) * pow(heat, 4.0);`,
        );
    };
  }
  if (shade !== undefined) {
    // Down in a hole, where less light reaches. Kept out of the colour so the alloy can still change.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uShade = { value: shade };
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uShade;")
        .replace("#include <opaque_fragment>", "outgoingLight *= uShade;\n#include <opaque_fragment>");
    };
  }
  if (work) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uHeat = work.heat;
      shader.uniforms.uPolish = work.polish;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vBand;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBand = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vBand;\nuniform float uHeat;\nuniform float uPolish;")
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          // Soldering glow, strongest where the two ends of the band meet.
          float fromSeam = distance(vBand, vec3(0.0, 1.0, 0.0));
          float glow = uHeat * exp(-fromSeam * fromSeam * mix(26.0, 5.0, uHeat));
          diffuseColor.rgb *= 1.0 - 0.75 * glow;
          totalEmissiveRadiance += vec3(0.86, 0.2, 0.0) * glow + vec3(0.1, 0.42, 0.06) * pow(glow, 4.0);`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
          // The wheel starts at the seam and goes once round, leaving a mirror behind it.
          float round_ = atan(-vBand.x, -vBand.y) / 6.2831853 + 0.5;
          float wheel = uPolish * 1.16 - 0.08;
          roughnessFactor = mix(0.09, 0.36, smoothstep(wheel - 0.05, wheel + 0.03, round_));
          float gleam = (round_ - wheel) / 0.022;
          totalEmissiveRadiance += vec3(1.0, 0.86, 0.6) * exp(-gleam * gleam) * 1.1 * step(0.001, uPolish) * step(uPolish, 0.999);`,
        );
    };
  }
  return material;
}

const colorScratch = new THREE.Color();

/** Eases a metal material toward another alloy. Returns true while still changing. */
export function blendMetal(material: THREE.MeshStandardMaterial, metal: Metal, amount: number) {
  colorScratch.set(METAL_COLOR[metal]);
  const c = material.color;
  const gap = Math.abs(c.r - colorScratch.r) + Math.abs(c.g - colorScratch.g) + Math.abs(c.b - colorScratch.b);
  if (gap < 0.002) {
    c.copy(colorScratch);
    return false;
  }
  c.lerp(colorScratch, amount);
  return true;
}

export const metalColor = (metal: Metal) => new THREE.Color(METAL_COLOR[metal]);
