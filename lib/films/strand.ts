import * as THREE from "three";
import { Grid, writeWire } from "@/lib/jewel/grid";
import { createMetal } from "@/lib/jewel/studio";
import { EMBER, type Clock } from "./foundry";
import { glowing, patch } from "./reveal";

type Options = {
  sides?: number;
  roughness?: number;
  /** How much thicker or thinner it is, by how far along it is. */
  thick?: (far: number) => number;
  /** How far the light of it reaches when it is hot. Left out, it throws none. */
  reach?: number;
  /** How well it still mirrors the lights while it is hot, from 0 to 1. */
  wet?: number;
};

/** The heat at any point: some of it all through, and more of it near the end that has just been poured. */
const HEAT = /* glsl */ `
  uniform float uHead, uTail, uHeat, uFresh, uCool;
  float heatAt(float along) { return max(uHeat, uFresh * exp(-max(uHead - along, 0.0) / uCool)); }
`;

/** A length of gold that can be drawn out from one end and used up from the other, and glows where it is fresh from the heat. */
export class Strand {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly halo: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  /** How far along it each of its points is. */
  readonly far: number[] = [0];
  readonly look = {
    uHead: { value: 0 },
    uTail: { value: 0 },
    /** Heat all through it. */
    uHeat: { value: 0 },
    /** Heat at the head, and how far behind that it has mostly gone. */
    uFresh: { value: 0 },
    uCool: { value: 1 },
    uWide: { value: 1 },
  };
  private readonly sides: number;

  constructor(
    readonly points: THREE.Vector3[],
    readonly radius: number,
    clock: Clock,
    { sides = 10, roughness = 0.14, thick, reach, wet = 0 }: Options = {},
  ) {
    const { far, look } = this;
    this.sides = sides;
    for (let i = 1; i < points.length; i++) far.push(far[i - 1] + points[i].distanceTo(points[i - 1]));
    const grid = new Grid(points.length, sides);
    writeWire(grid, points, radius);
    const centre = new Float32Array(points.length * sides * 3);
    const along = new Float32Array(points.length * sides * 2);
    points.forEach((p, i) => {
      for (let j = 0; j < sides; j++) {
        const k = i * sides + j;
        p.toArray(centre, k * 3);
        along[k * 2] = far[i];
        along[k * 2 + 1] = thick?.(far[i]) ?? 1;
      }
    });
    grid.geometry.setAttribute("centre", new THREE.BufferAttribute(centre, 3));
    grid.geometry.setAttribute("along", new THREE.BufferAttribute(along, 2));
    this.mesh = new THREE.Mesh(grid.geometry, this.gold(clock, roughness, wet));
    this.mesh.frustumCulled = false;
    look.uHead.value = this.length;
    if (reach) this.halo = this.light(reach);
  }

  get length() {
    return this.far[this.far.length - 1];
  }

  private gold(clock: Clock, roughness: number, wet: number) {
    const metal = createMetal("yellow", { roughness });
    patch(metal, "strand", (shader) => {
      Object.assign(shader.uniforms, this.look, { uClock: clock });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute vec3 centre;
          attribute vec2 along;
          uniform float uHead, uTail, uWide, uFresh;
          varying vec2 vAlong;
          varying vec3 vSpot;
          // Rounds it off where it stops.
          float tip(float left) { float k = clamp(1.0 - left / ${this.radius.toFixed(4)}, 0.0, 1.0); return left <= 0.0 ? 0.0 : sqrt(1.0 - k * k); }`,
        )
        .replace(
          "#include <begin_vertex>",
          `vAlong = along;
          float left = uHead - along.x;
          // It stands a little higher where it is still running.
          float thick = tip(left) * tip(along.x - uTail) * uWide * along.y * (1.0 + 0.28 * uFresh * exp(-left * 2.6));
          vec3 transformed = centre + (position - centre) * thick;`,
        )
        .replace("#include <project_vertex>", "#include <project_vertex>\nvSpot = mvPosition.xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec2 vAlong;\nvarying vec3 vSpot;\nuniform float uClock;\n${EMBER}\n${HEAT}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\nfloat hot = heatAt(vAlong.x);\ndiffuseColor.rgb *= 1.0 - ${(0.86 * (1 - wet)).toFixed(3)} * smoothstep(0.05, 0.5, hot);`)
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          float facing = abs(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance += ember(hot * mix(0.72, 1.0, facing) * mix(0.88, 1.0, stir(vSpot, uClock)));`,
        );
    });
    return metal;
  }

  /** A ribbon down the middle of it, always turned to us, that fades out to either side. */
  private light(reach: number) {
    const { points, far, look } = this;
    const n = points.length;
    const position: number[] = [], way: number[] = [], edge: number[] = [], index: number[] = [];
    const tangent = new THREE.Vector3(), last = new THREE.Vector3();
    /** A corner of the ribbon, to one side of the line or the other, and in a round patch behind the place or ahead of it. */
    const corner = (i: number, side: number, on = 0) => {
      position.push(...points[i].toArray());
      way.push(...tangent.toArray());
      return edge.push(side, far[i], on) / 3 - 1;
    };
    let was: number[] = [];
    points.forEach((_, i) => {
      last.copy(tangent);
      tangent.subVectors(points[Math.min(n - 1, i + 2)], points[Math.max(0, i - 2)]).normalize();
      const now = [corner(i, -1), corner(i, 1)];
      // Where the line doubles back the ribbon would twist, so it stops there and starts again, with a round patch between.
      const turns = i > 0 && last.dot(tangent) < 0.8;
      const [a, b, c, d] = turns ? [corner(i, -1, -1), corner(i, 1, -1), corner(i, -1, 1), corner(i, 1, 1)] : [...was, ...now];
      if (i) index.push(a, b, c, c, b, d);
      was = now;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("way", new THREE.Float32BufferAttribute(way, 3));
    geometry.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 3));
    geometry.setIndex(index);
    const halo = new THREE.Mesh(
      geometry,
      glowing({
        // Where it crosses itself, or turns a corner, the light doesn't add up.
        blending: THREE.CustomBlending,
        blendEquation: THREE.MaxEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        uniforms: { ...look, uPower: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec3 way;
          attribute vec3 edge;
          varying vec2 vOff;
          varying float vFar;
          void main() {
            vFar = edge.y;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vec2 to = normalize((modelViewMatrix * vec4(way, 0.0)).xy + vec2(1e-5));
            vOff = vec2(-to.y, to.x) * edge.x + to * edge.z;
            mv.xy += vOff * ${reach.toFixed(3)};
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vOff;
          varying float vFar;
          uniform float uPower;
          ${EMBER}
          ${HEAT}
          void main() {
            if (vFar > uHead || vFar < uTail) discard;
            float d = length(vOff);
            float hot = heatAt(vFar);
            float fall = (0.42 * exp(-d * d * 22.0) + 0.2 * exp(-d * 4.2)) * smoothstep(0.0, ${reach.toFixed(3)}, vFar - uTail) * smoothstep(0.0, ${(reach * 0.8).toFixed(3)}, uHead - vFar);
            gl_FragColor = vec4(mix(vec3(1.0, 0.24, 0.04), vec3(1.0, 0.5, 0.14), hot) * fall * hot * hot * smoothstep(1.0, 0.6, d) * uPower, 0.0);
          }`,
      }),
    );
    halo.frustumCulled = false;
    halo.renderOrder = -0.5;
    return halo;
  }

  /** The index of the last point at or before this far along. */
  index(far: number) {
    let low = 0, high = this.far.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (this.far[mid] <= far) low = mid;
      else high = mid;
    }
    return low;
  }

  /** The place this far along it. */
  at(far: number, to: THREE.Vector3) {
    const { points } = this;
    if (far <= 0) return to.copy(points[0]);
    if (far >= this.length) return to.copy(points[points.length - 1]);
    const i = this.index(far);
    return to.lerpVectors(points[i], points[i + 1], (far - this.far[i]) / (this.far[i + 1] - this.far[i]));
  }

  /** Shows it from one place to another, and nothing past either. */
  show(tail: number, head: number) {
    const { mesh, halo, look, sides } = this;
    look.uTail.value = tail;
    look.uHead.value = head;
    const there = head > tail;
    mesh.visible = there;
    if (halo) halo.visible = there && Math.max(look.uHeat.value, look.uFresh.value) > 0.01;
    if (!there) return;
    const first = this.index(tail), last = Math.min(this.index(head) + 2, this.far.length - 1);
    mesh.geometry.setDrawRange(first * sides * 6, (last - first) * sides * 6);
    halo?.geometry.setDrawRange(first * 6, (last - first) * 6);
  }
}
