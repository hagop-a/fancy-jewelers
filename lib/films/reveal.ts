import * as THREE from "three";

/** Adds to a material's shader on top of whatever has already been added. `key` has to be different for each kind of change. */
export function patch(
  material: THREE.Material,
  key: string,
  edit: (shader: THREE.WebGLProgramParametersWithUniforms) => void,
) {
  const before = material.onBeforeCompile;
  const beforeKey = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    edit(shader);
  };
  material.customProgramCacheKey = () => `${beforeKey}|${key}`;
}

/** Adds light to the page rather than covering it. */
export const glowing = (options: THREE.ShaderMaterialParameters) =>
  new THREE.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    ...options,
  });

const NOISE = /* glsl */ `
  float rvHash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float rvNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rvHash(i), rvHash(i + vec3(1, 0, 0)), f.x), mix(rvHash(i + vec3(0, 1, 0)), rvHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(rvHash(i + vec3(0, 0, 1)), rvHash(i + vec3(1, 0, 1)), f.x), mix(rvHash(i + vec3(0, 1, 1)), rvHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;

/** 0 is nothing there, 1 is all of it. */
export type Shown = { value: number };

/**
 * Lets a metal condense out of the air: it spreads across from one side in a ragged,
 * glowing edge. `across` is the direction it spreads, and how far that is to go.
 */
export function condense(material: THREE.MeshStandardMaterial, shown: Shown, across = new THREE.Vector4(1, 0, 0, 1.6)) {
  patch(material, "condense", (shader) => {
    shader.uniforms.uShown = shown;
    shader.uniforms.uAcross = { value: across };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWhere;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 where = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          where = instanceMatrix * where;
        #endif
        vWhere = (modelMatrix * where).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWhere;\nuniform float uShown;\nuniform vec4 uAcross;\n${NOISE}`)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        if (uShown < 0.999) {
          float way = clamp(dot(vWhere, uAcross.xyz) / uAcross.w * 0.5 + 0.5, 0.0, 1.0);
          float edge = way * 0.62 + (0.7 * rvNoise(vWhere * 7.0) + 0.3 * rvNoise(vWhere * 19.0)) * 0.38;
          float over = uShown * 1.02 - edge;
          if (over < 0.0) discard;
          totalEmissiveRadiance += vec3(1.0, 0.62, 0.2) * smoothstep(0.09, 0.0, over) * 1.3;
        }`,
      );
  });
}

/**
 * Lets the gold of a piece come in along a line, and go again. Every point has a `late`: when its turn comes, and when it has to go, each
 * from 0 to 1. Things there are many of, such as cups and links, grow one after another. Anything else is drawn from one end to the other,
 * unless its `late` is below 0, and then it is left alone.
 */
export function unfold(material: THREE.MeshStandardMaterial, shown: Shown, gone: Shown) {
  patch(material, "unfold", (shader) => {
    shader.uniforms.uShown = shown;
    shader.uniforms.uGone = gone;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 late;\nuniform float uShown;\nuniform float uGone;\nvarying float vThere;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float grown = smoothstep(0.0, 0.09, uShown * 1.1 - late.x) * (1.0 - smoothstep(0.0, 0.05, uGone * 1.06 - late.y));
          transformed *= grown;
          vThere = grown - 0.002;
        #else
          vThere = late.x < 0.0 ? 1.0 : min(uShown * 1.001 - late.x, late.y - uGone * 1.001) + 0.0001;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vThere;")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vThere < 0.0) discard;");
  });
}

/**
 * Lets the band of a ring swell out of a thin wire that is drawn once round it. That starts and ends at the top, and goes down the left side
 * first. It has to be the band's own material, because it is worked out from where the points are on it.
 */
export function swell(material: THREE.MeshStandardMaterial, round: Shown) {
  patch(material, "swell", (shader) => {
    shader.uniforms.uRound = round;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uRound;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        if (uRound < 0.999) {
          float turned = atan(-transformed.x, transformed.y) / 6.2831853;
          turned += step(turned, 0.0);
          // Its first end stays thin until the other one comes round to meet it.
          float thick = smoothstep(0.0, 0.1, uRound * 1.1 - turned) * mix(smoothstep(0.0, 0.07, turned), 1.0, smoothstep(0.88, 0.999, uRound));
          transformed = mix(vec3(normalize(transformed.xy), 0.0), transformed, thick);
        }`,
      );
  });
}
