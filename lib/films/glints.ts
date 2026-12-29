import * as THREE from "three";
import type { Clock } from "./foundry";
import { glowing } from "./reveal";

/** A point of light with four faint rays, for something small that shines in the dark. `p` runs from -1 to 1 across it. */
const FLARE = /* glsl */ `
  float flare(vec2 p, float rays) {
    float d = length(p);
    float far = smoothstep(1.0, 0.35, d);
    float cross_ = exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 4.2) + exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 4.2);
    return (exp(-d * d * 60.0) + 0.16 * exp(-d * 9.0) + rays * 0.6 * cross_) * far;
  }
`;

/** A little light on every small diamond, which comes and goes as it turns. It takes their places straight from them. */
export class Glints {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly buffer: THREE.InterleavedBuffer;

  constructor(private readonly stones: THREE.InstancedMesh, clock: Clock) {
    this.buffer = new THREE.InterleavedBuffer(stones.instanceMatrix.array as Float32Array, 16);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("wide", new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
    geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(this.buffer, 3, 12));
    this.points = new THREE.Points(
      geometry,
      glowing({
        uniforms: { uClock: clock, uPower: { value: 0 }, uPixels: { value: 1 }, uSize: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec3 wide;
          uniform float uClock, uPower, uPixels, uSize;
          varying float vLight;
          varying float vRays;
          varying vec3 vHue;
          float dice(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
          void main() {
            float id = float(gl_VertexID);
            float seed = dice(id), other = dice(id + 0.5);
            // Most are faint. A few stand out.
            float bright = 0.34 + 0.66 * pow(other, 4.0);
            float twinkle = 0.62 + 0.38 * sin(uClock * (0.7 + 2.3 * seed) + seed * 40.0);
            vLight = uPower * mix(bright, 1.0, 0.35) * twinkle * smoothstep(0.001, 0.008, length(wide));
            vRays = smoothstep(0.55, 1.0, bright);
            vHue = mix(vec3(0.78, 0.87, 1.0), vec3(1.0, 0.93, 0.82), seed);
            // In front of the stone, or it would be hidden behind it.
            gl_Position = projectionMatrix * (viewMatrix * vec4(position, 1.0) + vec4(0.0, 0.0, length(wide) * 1.1, 0.0));
            gl_PointSize = vLight > 0.004 ? uPixels * uSize * mix(9.0, 38.0, bright) : 0.0;
          }`,
        fragmentShader: /* glsl */ `
          varying float vLight;
          varying float vRays;
          varying vec3 vHue;
          ${FLARE}
          void main() { gl_FragColor = vec4(vHue * flare(gl_PointCoord * 2.0 - 1.0, vRays) * vLight, 0.0); }`,
      }),
    );
    this.points.frustumCulled = false;
  }

  /** How bright they all are, and how big, for a screen with this many pixels to a point. Call once the stones are in place. */
  show(power: number, pixels: number, size = 1) {
    const { points, stones, buffer } = this;
    points.visible = power > 0.004 && stones.visible;
    if (!points.visible) return;
    buffer.needsUpdate = true;
    const { uPower, uPixels, uSize } = points.material.uniforms;
    uPower.value = power;
    uPixels.value = pixels;
    uSize.value = size;
  }
}

/** The light round one big stone. It always faces us. */
export function shine() {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    glowing({
      depthTest: false,
      uniforms: { uPower: { value: 0 } },
      vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec2 vP;
        uniform float uPower;
        ${FLARE}
        void main() { gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * (0.55 * flare(vP, 1.0) + 0.1 * exp(-length(vP) * 5.0) * smoothstep(1.0, 0.4, length(vP))) * uPower, 0.0); }`,
    }),
  );
  mesh.renderOrder = 2;
  return mesh;
}
