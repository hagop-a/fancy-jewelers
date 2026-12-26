import * as THREE from "three";

/** Lightens the shadow of something that is only partly there, from 0 for none to 1 for all of it. */
export function casts(object: THREE.Object3D, amount: number) {
  object.traverse((part) => {
    part.userData.cast = amount;
  });
}

/**
 * A soft shadow on a flat surface. Photographs the scene's silhouette from the
 * light's side of the surface, blurs it, and lays it down. Parts closer to the
 * surface cast darker, which is what makes a piece look like it is resting there.
 */
export class SoftShadow {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly camera: THREE.OrthographicCamera;
  private readonly targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly depth: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(
    private readonly options: {
      width: number;
      height: number;
      /** How far from the surface something can be and still cast. */
      range: number;
      blur: number;
      opacity: number;
      resolution?: number;
    },
  ) {
    const { width, height, range, opacity } = options;
    const resolution = options.resolution ?? 512;
    const size: [number, number] =
      width > height
        ? [resolution, Math.round((resolution * height) / width)]
        : [Math.round((resolution * width) / height), resolution];
    const settings = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true };
    this.targets = [
      new THREE.WebGLRenderTarget(...size, settings),
      new THREE.WebGLRenderTarget(...size, { ...settings, depthBuffer: false }),
    ];
    this.camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0, range);

    this.depth = new THREE.ShaderMaterial({
      uniforms: { uCast: { value: 1 } },
      vertexShader: /* glsl */ `
        varying float vDepth;
        void main() {
          mat4 m = modelMatrix;
          #ifdef USE_INSTANCING
            m = modelMatrix * instanceMatrix;
          #endif
          vec4 p = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
          vDepth = p.z * 0.5 + 0.5;
          gl_Position = p;
        }`,
      fragmentShader: /* glsl */ `
        varying float vDepth;
        uniform float uCast;
        void main() { float near = 1.0 - clamp(vDepth, 0.0, 1.0); gl_FragColor = vec4(near * near * uCast); }`,
      side: THREE.DoubleSide,
    });
    this.depth.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
      this.depth.uniforms.uCast.value = object.userData.cast ?? 1;
      this.depth.uniformsNeedUpdate = true;
    };
    this.blur = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, step: { value: new THREE.Vector2() } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D map;
        uniform vec2 step;
        void main() {
          float sum = 0.0;
          float total = 0.0;
          for (int i = -10; i <= 10; i++) {
            float x = float(i) / 10.0;
            float w = exp(-x * x * 3.5);
            sum += texture2D(map, vUv + step * x).r * w;
            total += w;
          }
          gl_FragColor = vec4(sum / total);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.ShaderMaterial({
        uniforms: { map: { value: this.targets[0].texture }, opacity: { value: opacity } },
        // The shadow camera looks back out of the surface, so its picture is mirrored.
        vertexShader: `varying vec2 vUv; void main() { vUv = vec2(1.0 - uv.x, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform sampler2D map;
          uniform float opacity;
          void main() {
            vec2 e = smoothstep(vec2(0.0), vec2(0.08), vUv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - vUv);
            float a = texture2D(map, vUv).r * opacity * e.x * e.y;
            gl_FragColor = vec4(vec3(0.05, 0.055, 0.07) * a, a);
          }`,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
      }),
    );
    this.mesh.renderOrder = -1;
  }

  set opacity(value: number) {
    this.mesh.material.uniforms.opacity.value = value;
  }

  private readonly toward = new THREE.Vector3();

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, hide: THREE.Object3D[] = []) {
    const { mesh, camera, targets, blur, quad } = this;
    const { width, height } = this.options;
    mesh.updateWorldMatrix(true, false);
    camera.position.setFromMatrixPosition(mesh.matrixWorld);
    // Look out from the surface, so depth 0 is touching it.
    camera.quaternion.setFromRotationMatrix(mesh.matrixWorld);
    this.toward.set(0, 0, 1).applyQuaternion(camera.quaternion);
    camera.rotateY(Math.PI);
    camera.updateMatrixWorld();

    const hidden = [mesh as THREE.Object3D, ...hide].map((o) => [o, o.visible] as const);
    hidden.forEach(([o]) => (o.visible = false));
    const background = scene.background;
    const target = renderer.getRenderTarget();
    const clear = renderer.getClearAlpha();
    scene.background = null;
    scene.overrideMaterial = this.depth;
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(targets[0]);
    renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = background;
    hidden.forEach(([o, v]) => (o.visible = v));

    quad.material = blur;
    for (const scale of [1, 0.45]) {
      blur.uniforms.map.value = targets[0].texture;
      blur.uniforms.step.value.set((this.options.blur * scale) / width, 0);
      renderer.setRenderTarget(targets[1]);
      renderer.render(quad, this.quadCamera);
      blur.uniforms.map.value = targets[1].texture;
      blur.uniforms.step.value.set(0, (this.options.blur * scale) / height);
      renderer.setRenderTarget(targets[0]);
      renderer.render(quad, this.quadCamera);
    }
    renderer.setRenderTarget(target);
    renderer.setClearAlpha(clear);
  }

  dispose() {
    this.targets.forEach((t) => t.dispose());
    this.depth.dispose();
    this.blur.dispose();
    this.quad.geometry.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
