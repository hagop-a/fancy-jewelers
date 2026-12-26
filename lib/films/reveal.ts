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
