"use client";

import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, type ReactNode } from "react";
import { isStill, onStillChange } from "@/lib/motion";
import styles from "./bench-drawings.module.css";

gsap.registerPlugin(DrawSVGPlugin, MotionPathPlugin, ScrollTrigger);

type Play = (line: gsap.core.Timeline, part: (name: string) => Element[]) => void;

/**
 * A small drawing that stands on a line across the page. It finishes itself once it is on the screen, and again when it is pointed
 * at or pressed. Where things should hold still, it is there finished.
 */
function Drawing({ play, wait, box = "0 0 360 150", className = "", children }: { play: Play; wait: number; box?: string; className?: string; children: ReactNode }) {
  const drawing = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = drawing.current!;
    let context: gsap.Context | null = null;
    let line: gsap.core.Timeline | null = null;
    const set = () => {
      context?.revert();
      line = null;
      context = gsap.context(() => {
        if (isStill()) return;
        line = gsap.timeline({ delay: wait, scrollTrigger: { trigger: svg, start: "center 92%", once: true } });
        play(line, (name) => Array.from(svg.querySelectorAll(`[data-part="${name}"]`)));
      }, svg);
      svg.dataset.set = "";
    };
    const again = () => {
      if (line && line.totalProgress() === 1) line.restart();
    };
    set();
    const stop = onStillChange(set);
    svg.addEventListener("pointerenter", again);
    svg.addEventListener("click", again);
    return () => {
      stop();
      svg.removeEventListener("pointerenter", again);
      svg.removeEventListener("click", again);
      context?.revert();
    };
  }, [play, wait]);

  return (
    <svg ref={drawing} viewBox={box} className={`${styles.drawing} ${className}`} aria-hidden="true">
      {children}
    </svg>
  );
}

/** One link of the chain, seen from the front. `x` is its middle. */
const Link = ({ x }: { x: number }) => (
  <>
    <rect x={x - 31} y={111} width={62} height={36} rx={18} />
    <rect x={x - 21} y={121} width={42} height={16} rx={8} />
  </>
);

/** The links in between, seen edge on, with the ends tucked behind their neighbours. */
const Edge = ({ x }: { x: number }) => <path d={`M${x - 24} 125.5h48M${x - 24} 132.5h48`} />;

const mend: Play = (line, part) => {
  line
    .fromTo(part("link"), { drawSVG: "0% 80%" }, { drawSVG: "0% 100%", duration: 0.95, ease: "power2.inOut" })
    .fromTo(part("spark"), { scale: 0.3, autoAlpha: 0, svgOrigin: "128 108" }, { scale: 1, autoAlpha: 1, duration: 0.5, ease: "back.out(2.6)" }, "-=0.08");
};

/** A broken link closes, and the seam sparks. */
export function RepairDrawing() {
  return (
    <Drawing play={mend} wait={0.25}>
      <path d="M0 125.5h34M0 132.5h34" />
      <Link x={52} />
      <Edge x={94} />
      {/* The one being mended. It is drawn from the right of the gap all the way round to the left of it. */}
      <path data-part="link" d="M182 111h21a18 18 0 0 1 0 36h-26a18 18 0 0 1 0-36h5" transform="translate(-54 0)" />
      <path data-part="link" d="M182 121h11a8 8 0 0 1 0 16h-26a8 8 0 0 1 0-16h15" transform="translate(-49 0)" />
      <Edge x={178} />
      <Link x={220} />
      <Edge x={262} />
      <Link x={304} />
      <path d="M322 125.5h38M322 132.5h38" />
      <g data-part="spark" className={styles.spark}>
        <path d="M128 99V72M114 102 98 80M142 102l16-22M106 108 86 98M150 108l20-10" />
      </g>
    </Drawing>
  );
}

const CROWN = "M96 128 78 58l42 30 22-52 38 44 38-44 22 52 42-30-18 70z";

const cutOut: Play = (line, part) => {
  const [outline] = part("outline") as SVGPathElement[];
  const cutting = { duration: 2.5, ease: "sine.inOut" };
  line
    .fromTo(outline, { drawSVG: "0%" }, { drawSVG: "100%", ...cutting })
    .fromTo(part("laser"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.12 }, 0)
    .to(part("laser"), { motionPath: { path: outline, align: outline, alignOrigin: [0.5, 0.5] }, immediateRender: true, ...cutting }, 0)
    .to(part("laser"), { autoAlpha: 0, duration: 0.2 }, 2.42)
    .fromTo(part("foot"), { drawSVG: "50% 50%" }, { drawSVG: "0% 100%", duration: 0.6, ease: "power2.out" }, 2.42);
};

/** A pencil sketch of a crown, and the laser going round it. */
export function IdeaDrawing() {
  return (
    <Drawing play={cutOut} wait={0.6}>
      {/* It stands on the bench. */}
      <g transform="translate(0 9)">
        <path d={CROWN} className={styles.sketch} />
        <path data-part="outline" d={CROWN} className={styles.cut} />
        <path data-part="foot" d="M96 140h168" className={styles.cut} strokeLinecap="butt" />
        <g data-part="laser" className={styles.laser}>
          <path d="M0-9V9M-9 0H9M-5.5-5.5l11 11M5.5-5.5l-11 11" />
        </g>
      </g>
    </Drawing>
  );
}

const drop: Play = (line, part) => {
  const ring = part("ring");
  line
    .fromTo(ring, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.18, ease: "none" })
    // It drops down the stick until it fits, then rocks a little before it lies level.
    .fromTo(ring, { y: -92, rotation: -5, svgOrigin: "180 92" }, { y: 0, duration: 0.62, ease: "power2.in" }, 0)
    .to(ring, { rotation: 0, svgOrigin: "180 92", duration: 1.1, ease: "elastic.out(1.1, 0.34)" }, 0.6);
};

/** A ring dropping onto the stick that tells its size. */
export function SizeDrawing() {
  return (
    <Drawing play={drop} wait={1}>
      <path d="M151 142 170 12a10 4 0 0 1 20 0l19 130" />
      <path d="M140 149v-5a3 3 0 0 1 3-3h74a3 3 0 0 1 3 3v5" />
      <path d="M170 34q10 4 20 0M167 52q13 4 26 0M164.500 70q15.500 5 31 0M162 88q18 5 36 0M159 106q21 6 42 0M156.500 124q23.500 6 47 0" className={styles.marks} />
      <g data-part="ring">
        <path className={styles.cover} d="M154 96a26 8 0 0 0 52 0v-7a26 8 0 0 1-52 0z" />
        <path d="M154 89a26 8 0 0 0 52 0M154 96a26 8 0 0 0 52 0M154 89v7M206 89v7M154 89a26 8 0 0 1 7-5M206 89a26 8 0 0 0-7-5" />
        <path className={styles.cover} d="m180 105-13-14 6-7h14l6 7z" />
        <path d="m180 105-13-14 6-7h14l6 7zM167 91h26M173 84l3 7 4 14 4-14 3-7" />
      </g>
    </Drawing>
  );
}

/** The shop on North Wayne Road, the way the gold wire draws it in Sam's story: up the wall, then the word on the roof, then the front. */
const SHOP = {
  wall: "M26 262L26 118",
  word: "M26 118C24 108 19.4 99.5 20 88C20.9 71.7 34.7 41.8 38.6 29.9C40.3 24.6 39.7 21 42.4 18.4C45.4 15.6 51.5 14.9 56.5 14.6C62.1 14.2 68.6 17.6 74.4 17.1C80.1 16.7 91.1 12.1 91 12C91 11.9 81.2 14 77 15.8C73.1 17.5 69.2 18.8 66.7 22.2C63.4 26.8 63.5 35.7 61.6 42.7C59.6 50.2 58.7 59.7 55.2 65.8C52.3 70.7 47.1 77.3 43.7 77.3C40.9 77.3 36.3 72.8 36 69.6C35.6 65.5 41.7 58.4 46.2 54.2C51 49.8 58.1 45.6 64.2 44C69.6 42.6 75.1 43.1 80.8 44C87.1 45 95 48.7 100 50.4C103.1 51.4 107.4 53.4 107.7 53C108 52.4 103 47 100 46.6C96.7 46.1 91.2 48.8 88.5 51.7C85.6 54.7 83.1 60.4 83.4 64.5C83.6 68.5 86.8 75.1 89.8 76C92.7 76.9 98.2 72.9 101.3 69.6C104.9 65.7 107.7 52.7 109 53C110.1 53.2 107.5 64.3 109 68.3C110.1 71.6 113 76 115.4 76C118.1 76 122.2 69.8 124.3 65.8C126.6 61.4 127.6 50.3 128.2 50.4C128.7 50.5 128.2 59 128.2 63.2C128.2 67.1 127.6 74.6 128.2 74.7C128.8 74.8 129.8 65 132 60.6C134.4 56 138.8 48.4 142.2 47.8C144.8 47.4 148.5 50.3 149.9 53C151.8 56.4 148.5 64.3 149.9 68.3C151.1 71.6 153.8 75.7 156.3 76C159.2 76.3 163.2 71.7 166.6 68.3C170.9 64 174.9 54.3 179.4 51.7C182.3 50 188.2 51.2 188.3 50.4C188.4 49.5 182.3 46.1 179.4 46.6C175.9 47.1 171.1 51.7 169.1 55.5C167.2 59.4 166.3 65.9 167.8 69.6C169.2 73 173.4 77 176.8 77.3C180.6 77.6 186.1 73.4 189.6 69.6C193.7 65 197.2 50.1 198.6 50.4C199.8 50.7 197.1 62.5 198.6 67C199.7 70.7 202.3 75.6 205 76C207.8 76.4 212.4 72 215.2 68.3C218.8 63.7 221.7 48.9 222.9 49.1C224.1 49.4 222.7 65.5 221.6 73.4C220.5 81.3 220 90.5 216.5 96.5C213.5 101.6 207.3 108.2 203.7 108C200.7 107.8 196 102.4 196 99C196 94.9 202.7 89.2 207.5 85C213.1 80.1 221.9 76.8 228 72.2C233.7 67.8 238.2 62.8 243.4 58.1C266 56 262 98 254 118",
  front: "M254 118L270 154C270 167 241.1 167 241.1 154C241.1 167 212.2 167 212.2 154C212.2 167 183.3 167 183.3 154C183.3 167 154.4 167 154.4 154C154.4 167 125.6 167 125.6 154C125.6 167 96.7 167 96.7 154C96.7 167 67.8 167 67.8 154C67.8 167 38.9 167 38.9 154C38.9 167 10 167 10 154L26 118L254 118L254 262L230 262L230 178L186 178L186 262L158 262L158 180L48 180L48 236L158 236",
};

const oneLine: Play = (line, part) => {
  const pen = gsap.timeline({ paused: true });
  // The same speed all the way along, so it looks like one line.
  for (const path of part("line") as SVGPathElement[]) {
    pen.fromTo(path, { drawSVG: "0%" }, { drawSVG: "100%", duration: path.getTotalLength() / 1000, ease: "none" });
  }
  line.add(pen.tweenFromTo(0, pen.duration(), { ease: "power1.inOut" }));
};

/** The shop, drawn without lifting the pen. */
export function ShopDrawing({ className }: { className?: string }) {
  return (
    <Drawing play={oneLine} wait={0.35} box="0 0 272 262" className={className}>
      <path data-part="line" d={SHOP.wall} />
      <path data-part="line" d={SHOP.word} className={styles.gold} />
      <path data-part="line" d={SHOP.front} />
    </Drawing>
  );
}
