import * as THREE from "three";

const MOST = 260;

/** Sparks off a torch and grit off a wheel: a small pool of specks that fly, slow and fade. */
export class Dust {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly position = new Float32Array(MOST * 3);
  private readonly look = new Float32Array(MOST * 4);
  private readonly velocity = new Float32Array(MOST * 3);
  private readonly life = new Float32Array(MOST * 2);
  private readonly size = new Float32Array(MOST);
  private readonly fall = new Float32Array(MOST);
  private next = 0;
  private alive = false;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.position, 3));
    geometry.setAttribute("look", new THREE.BufferAttribute(this.look, 4));
    geometry.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    this.points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { uScale: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec4 look;
          attribute float size;
          uniform float uScale;
          varying vec4 vLook;
          void main() {
            vLook = look;
            vec4 p = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * p;
            gl_PointSize = look.a > 0.0 ? max(1.5, size * uScale / -p.z) : 0.0;
          }`,
        fragmentShader: /* glsl */ `
          varying vec4 vLook;
          void main() {
            float d = length(gl_PointCoord * 2.0 - 1.0);
            float a = vLook.a * smoothstep(1.0, 0.35, d);
            gl_FragColor = vec4(vLook.rgb * a, a);
          }`,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  /** Throws one speck. `fall` is how strongly it drops. */
  throw(
    from: THREE.Vector3,
    going: THREE.Vector3,
    options: { color: THREE.Color; size: number; seconds: number; fall: number },
  ) {
    const i = this.next;
    this.next = (i + 1) % MOST;
    from.toArray(this.position, i * 3);
    going.toArray(this.velocity, i * 3);
    options.color.toArray(this.look, i * 4);
    this.look[i * 4 + 3] = 1;
    this.life[i * 2] = this.life[i * 2 + 1] = options.seconds;
    this.size[i] = options.size;
    this.fall[i] = options.fall;
    this.alive = true;
  }

  frame(dt: number, pixels: number) {
    this.points.visible = this.alive;
    if (!this.alive) return;
    // Pixels covered by one world unit at a distance of one, so specks keep their size on any screen.
    this.points.material.uniforms.uScale.value = pixels;
    const drag = Math.exp(-dt * 2.2);
    this.alive = false;
    for (let i = 0; i < MOST; i++) {
      if (this.life[i * 2] <= 0) continue;
      this.life[i * 2] -= dt;
      const left = Math.max(0, this.life[i * 2] / this.life[i * 2 + 1]);
      this.look[i * 4 + 3] = Math.min(1, left * 1.8);
      if (left > 0) this.alive = true;
      this.velocity[i * 3 + 1] -= this.fall[i] * dt;
      for (let k = 0; k < 3; k++) {
        this.velocity[i * 3 + k] *= drag;
        this.position[i * 3 + k] += this.velocity[i * 3 + k] * dt;
      }
    }
    const { attributes } = this.points.geometry;
    attributes.position.needsUpdate = attributes.look.needsUpdate = attributes.size.needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
