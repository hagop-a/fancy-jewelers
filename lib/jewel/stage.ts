import * as THREE from "three";
import { lerp } from "./math";
import { createEnvironment, studioTilt, type Setup } from "./studio";

export const FOV = 26;

/** Camera distance at which `height` world units fill the frame top to bottom. */
export const distanceFor = (height: number) => height / 2 / Math.tan((FOV * Math.PI) / 360);

/**
 * A transparent canvas with the studio set up. The canvas element is created here
 * and removed on dispose, because Next keeps hidden pages mounted and a canvas
 * cannot be given a second WebGL context once its first is gone.
 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  width = 1;
  height = 1;
  /**
   * Where the last words are below the finished ring instead of beside it, the part of the screen that is clear for the
   * ring, from 0 at the top to 1 at the bottom. The page measures it.
   */
  room: { from: number; to: number } | null = null;
  private readonly lights = new Map<Setup, THREE.WebGLRenderTarget>();
  private readonly observer: ResizeObserver;
  private pixelRatio: number;
  private readonly fullRatio: number;
  private frames = 0;
  private elapsed = 0;
  private before = 0;
  private settled = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly options: {
      maxPixelRatio?: number;
      onResize?: () => void;
      preserve?: boolean;
      /** The browser took the graphics away (false), as phones do to tabs left in the background, or gave them back (true). */
      onContext?: (alive: boolean) => void;
    } = {},
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-hidden", "true");
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: options.preserve,
    });
    this.renderer.setClearColor(0x000000, 0);
    // Asking for the errors makes the whole page wait for the graphics card, so only do it while developing.
    this.renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.pixelRatio = this.fullRatio = Math.min(window.devicePixelRatio || 1, options.maxPixelRatio ?? 2);
    this.canvas.addEventListener("webglcontextlost", this.onContext);
    this.canvas.addEventListener("webglcontextrestored", this.onContext);
    host.appendChild(this.canvas);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
  }

  private readonly onContext = (event: Event) => this.options.onContext?.(event.type === "webglcontextrestored");

  /** The lights for a kind of piece, for a metal that keeps to them whatever the rest of the scene is lit by. Built the first time they are needed. */
  studio(setup: Setup) {
    let target = this.lights.get(setup);
    if (!target) {
      target = createEnvironment(this.renderer, setup);
      this.lights.set(setup, target);
    }
    return target.texture;
  }

  /** Lights the scene for a kind of piece. */
  light(setup: Setup) {
    this.scene.environment = this.studio(setup);
    this.scene.environmentRotation.set(studioTilt(setup), 0, 0);
  }

  private resize() {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    if (width === this.width && height === this.height && this.canvas.width > 1) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.options.onResize?.();
  }

  /**
   * Lowers resolution on devices that cannot keep up, rather than dropping frames.
   * If a lower one is no faster, something else is holding the frame rate (phones
   * saving battery draw at 30 a second), so the sharpness goes back.
   */
  pace(seconds: number) {
    if (this.settled) return;
    this.elapsed += seconds;
    if (++this.frames < 30) return;
    const average = this.elapsed / this.frames;
    this.frames = this.elapsed = 0;
    if (this.before && average > this.before * 0.9) {
      this.settled = true;
      this.draw(this.fullRatio);
    } else if (average > 1 / 42 && this.pixelRatio > 1) {
      this.before = average;
      this.draw(Math.max(1, this.pixelRatio * 0.75));
    } else {
      this.before = 0;
    }
  }

  /**
   * Slides the picture to the right and up, by shares of the screen, to leave space for the words. As `end` goes from
   * 0 to 1 it moves into the room above the last ones, made smaller if it has to be. `ring` is how tall the ring is
   * before that, as a share of the screen.
   */
  compose(right: number, up: number, end = 0, ring = 1) {
    const { width, height, room } = this;
    let [across, down, size] = [0.5 + right, 0.5 - up, 1];
    if (room && end > 0) {
      across = lerp(across, 0.5, end);
      down = lerp(down, (room.from + room.to) / 2, end);
      size = lerp(1, Math.min(1, Math.max(0.3, (room.to - room.from) / ring)), end);
    }
    this.camera.setViewOffset(width, height, width * (0.5 - across / size), height * (0.5 - down / size), width / size, height / size);
    this.corner = Math.hypot(Math.max(across, 1 - across) * (width / height), Math.max(down, 1 - down)) / size;
  }
  /** How far the furthest corner of the screen is from the middle of the picture, for a picture that is 1 high. */
  corner = 1;

  private draw(pixelRatio: number) {
    this.pixelRatio = pixelRatio;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** Hands the graphics back all at once. Done before anything else is cleaned up, it saves freeing each part by hand. */
  release() {
    this.canvas.removeEventListener("webglcontextlost", this.onContext);
    this.canvas.removeEventListener("webglcontextrestored", this.onContext);
    this.renderer.forceContextLoss();
  }

  dispose() {
    this.observer.disconnect();
    this.lights.forEach((target) => target.dispose());
    this.renderer.dispose();
    this.canvas.remove();
  }
}

export function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}
