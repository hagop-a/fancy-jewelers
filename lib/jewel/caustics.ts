import * as THREE from "three";
import { MOST_PLANES, type CutStone } from "./cutting";

const GRID = 60;
const COLORS = 9;

/**
 * The flecks of coloured light a diamond throws onto paper. A bundle of parallel
 * rays is traced through the stone's real facets, once per wavelength, and each
 * ray is drawn as a faint dot where it lands. Where facets send many rays the
 * same way the dots pile up into a fleck, split into a small spectrum.
 */
export class Caustics {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly matrix = new THREE.Matrix4();
  private readonly light = new THREE.Vector3(0.3, -0.4, -0.86).normalize();

  constructor(
    private readonly gem: CutStone,
    private readonly width: number,
    private readonly height: number,
    paper: string,
  ) {
    const resolution = 900;
    this.target = new THREE.WebGLRenderTarget(resolution, Math.round((resolution * height) / width), {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });

    const seeds: number[] = [];
    for (let c = 0; c < COLORS; c++) {
      for (let i = 0; i < GRID; i++) {
        for (let j = 0; j < GRID; j++) {
          const x = ((i + 0.5 + (c % 3) / 3) / GRID) * 2 - 1;
          const y = ((j + 0.5 + Math.floor(c / 3) / 3) / GRID) * 2 - 1;
          if (x * x + y * y < 1.02) seeds.push(x, y, (c + 0.5) / COLORS);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(seeds, 3));
    this.points = new THREE.Points(geometry, this.rays());
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.ShaderMaterial({
        uniforms: {
          map: { value: this.target.texture },
          paper: { value: new THREE.Color(paper).convertLinearToSRGB() },
          strength: { value: 1 },
        },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform sampler2D map;
          uniform vec3 paper;
          uniform float strength;
          void main() {
            vec2 e = smoothstep(vec2(0.0), vec2(0.12), vUv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - vUv);
            // Drop the faintest crumbs of light; they read as dust rather than sparkle.
            vec3 light = max(texture2D(map, vUv).rgb - 0.1, 0.0);
            light = (1.0 - exp(-light * 1.7)) * strength * e.x * e.y;
            float low = min(light.r, min(light.g, light.b));
            float high = max(light.r, max(light.g, light.b));
            // White paper cannot get much brighter, so coloured light shows as a tint:
            // take away the colours that are missing.
            float a = 0.62 * (high - low);
            gl_FragColor = vec4(paper * 0.62 * (light - low) + (1.0 - paper) * low, a);
          }`,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.mesh.renderOrder = -2;
  }

  set strength(value: number) {
    this.mesh.material.uniforms.strength.value = value;
    this.mesh.visible = value > 0.003;
  }

  /**
   * A crystal's few big faces throw broad patches instead of small flecks. They need
   * more light to show at all, and wider bands of colour to read as more than white.
   */
  set crystal(value: number) {
    const { uGain, uSpread } = this.points.material.uniforms;
    uGain.value = 1 + 2.4 * value;
    uSpread.value = 0.045 * (1 + 3.2 * value);
  }

  private rays() {
    const { uPlanes, uCount } = this.gem.mesh.material.uniforms;
    return new THREE.ShaderMaterial({
      defines: { PLANES: MOST_PLANES },
      uniforms: {
        // The stone's own planes, so the light changes as the stone is cut.
        uPlanes,
        uCount,
        uGem: { value: new THREE.Matrix4() },
        uGemInverse: { value: new THREE.Matrix4() },
        uLight: { value: new THREE.Vector3() },
        uWall: { value: 0 },
        uCentre: { value: new THREE.Vector2() },
        uHalf: { value: new THREE.Vector2(this.width / 2, this.height / 2) },
        uReach: { value: 1 },
        uGain: { value: 1 },
        uSpread: { value: 0.045 },
      },
      vertexShader: /* glsl */ `
        uniform vec4 uPlanes[PLANES];
        uniform int uCount;
        uniform mat4 uGem;
        uniform mat4 uGemInverse;
        uniform vec3 uLight;
        uniform float uWall;
        uniform vec2 uCentre;
        uniform vec2 uHalf;
        uniform float uReach;
        uniform float uSpread;
        varying vec3 vColor;

        vec3 spectrum(float t) {
          vec3 c = vec3(
            smoothstep(0.52, 0.18, t) + 0.38 * smoothstep(0.8, 1.0, t),
            smoothstep(0.12, 0.4, t) * smoothstep(0.78, 0.5, t),
            smoothstep(0.5, 0.78, t)
          );
          return c * vec3(1.0, 1.12, 1.05);
        }

        void main() {
          vColor = vec3(0.0);
          gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
          gl_PointSize = 0.0;

          vec3 d = normalize(mat3(uGemInverse) * uLight);
          vec3 u = normalize(cross(d, abs(d.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
          vec3 v = cross(d, u);
          vec3 p = (u * position.x + v * position.y) * uReach - d * 6.0;

          float enter = -1e6;
          float leave = 1e6;
          vec3 n = vec3(0.0, 1.0, 0.0);
          for (int i = 0; i < PLANES; i++) {
            if (i >= uCount) break;
            float along = dot(uPlanes[i].xyz, d);
            float t = (uPlanes[i].w - dot(uPlanes[i].xyz, p)) / along;
            if (along < -1e-6 && t > enter) { enter = t; n = uPlanes[i].xyz; }
            if (along > 1e-6) leave = min(leave, t);
          }
          if (enter >= leave) return;
          p += d * enter;

          float ior = mix(2.43 - uSpread, 2.43 + uSpread, position.z);
          float energy = 1.0;
          d = refract(d, n, 1.0 / ior);
          bool out_ = false;
          for (int bounce = 0; bounce < 6; bounce++) {
            float t = 1e6;
            vec3 hit = vec3(0.0, 1.0, 0.0);
            for (int i = 0; i < PLANES; i++) {
              if (i >= uCount) break;
              float along = dot(uPlanes[i].xyz, d);
              if (along > 1e-5) {
                float ti = (uPlanes[i].w - dot(uPlanes[i].xyz, p)) / along;
                if (ti < t) { t = ti; hit = uPlanes[i].xyz; }
              }
            }
            p += d * max(t, 0.0);
            vec3 r = refract(d, -hit, ior);
            if (dot(r, r) > 0.5) { d = r; out_ = true; break; }
            d = reflect(d, hit);
            energy *= 0.97;
          }
          if (!out_) return;

          vec3 at = (uGem * vec4(p, 1.0)).xyz;
          vec3 going = normalize(mat3(uGem) * d);
          if (going.z > -0.12) return;
          vec2 land = at.xy + going.xy * ((uWall - at.z) / going.z);
          vec2 q = (land - uCentre) / uHalf;
          if (abs(q.x) > 1.0 || abs(q.y) > 1.0) return;
          gl_Position = vec4(q, 0.0, 1.0);
          gl_PointSize = 13.0;
          vColor = spectrum(position.z) * energy;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        uniform float uGain;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float w = exp(-dot(q, q) * 2.6);
          gl_FragColor = vec4(vColor * w * 0.017 * uGain, 1.0);
        }`,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    });
  }

  render(renderer: THREE.WebGLRenderer) {
    if (!this.mesh.visible) return;
    const gem = this.gem.mesh;
    gem.updateWorldMatrix(true, false);
    this.mesh.updateWorldMatrix(true, false);
    const u = this.points.material.uniforms;
    u.uGem.value.copy(gem.matrixWorld);
    u.uGemInverse.value.copy(this.matrix.copy(gem.matrixWorld).invert());
    u.uLight.value.copy(this.light);
    u.uReach.value = this.gem.reach;
    // Treat the paper as nearer than it is, so the flecks stay gathered around the stone.
    u.uWall.value = Math.max(this.mesh.position.z, gem.position.z - 2);
    u.uCentre.value.set(this.mesh.position.x, this.mesh.position.y);
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(target);
  }

  dispose() {
    this.target.dispose();
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
