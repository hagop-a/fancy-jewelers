"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { isStill } from "@/lib/motion";
import { GiftPaper } from "./gift-paper";
import styles from "./gift-wrap.module.css";

/**
 * TEMPORARY: wraps the home page as a Christmas present. Hold and drag to tear the paper off.
 * To unwrap the site for good, delete gift-wrap.tsx, gift-wrap.module.css and gift-paper.ts,
 * and take <GiftWrap /> out of app/page.tsx.
 */
const GREETING = "Merry Christmas";
const NAME = "Baba";

/** How much has to be torn away before the rest falls off by itself. */
const ENOUGH = 0.3;

/** It stays open while moving around the site. Refreshing the home page wraps it again. */
let opened = false;

const TILE = `<svg xmlns='http://www.w3.org/2000/svg' width='88' height='88' fill='none' stroke='#d9b264' stroke-width='.9'><path stroke-opacity='.34' d='M0 0l88 88M88 0L0 88'/><g stroke-opacity='.85'><path d='M39 34h10l5 5v10l-5 5H39l-5-5V39z' fill='#11402f'/><path d='M41 39h6l2 2v6l-2 2h-6l-2-2v-6zM39 34l2 5M49 34l-2 5M54 39l-5 2M54 49l-5-2M49 54l-2-5M39 54l2-5M34 49l5-2M34 39l5 2'/></g></svg>`;
const TILE_URL = `data:image/svg+xml,${encodeURIComponent(TILE)}`;

/** Where the last of it comes apart: down the middle, unevenly. Rounded so server and browser agree exactly. */
const SEAM = Array.from({ length: 41 }, (_, i): [number, number] => {
  const jag = Math.sin(i * 127.1) * 0.9 + Math.sin(i * 0.55) * 1.8 + (i % 2 ? 0.7 : -0.7);
  return [Number((50 + jag).toFixed(2)), i * 2.5];
});
const along = SEAM.map(([x, y]) => `${x}% ${y}%`).join(", ");
const look = {
  "--tile": `url("${TILE_URL}")`,
  "--left": `polygon(0% 0%, ${along}, 0% 100%)`,
  "--right": `polygon(100% 0%, ${along}, 100% 100%)`,
} as CSSProperties;

export function GiftWrap() {
  const [stage, setStage] = useState<"wrapped" | "falling" | "gone">(() => (opened ? "gone" : "wrapped"));
  /** Whether the ribbon has been pulled off yet. */
  const [untied, setUntied] = useState(false);
  const [holding, setHolding] = useState(false);
  const [ready, setReady] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLCanvasElement>(null);
  const halves = useRef<(HTMLCanvasElement | null)[]>([]);
  const paper = useRef<GiftPaper | null>(null);
  const timers = useRef<number[]>([]);
  const wrapped = stage === "wrapped";

  // Nothing under the paper can be reached by keyboard until it is off.
  useEffect(() => {
    if (!wrapped) return;
    const under = document.querySelectorAll<HTMLElement>("body > header, body > main, body > footer");
    under.forEach((el) => (el.inert = true));
    return () => under.forEach((el) => (el.inert = false));
  }, [wrapped]);

  useEffect(() => {
    if (!wrapped) return;
    let made: GiftPaper | null = null;
    const tile = new Image();
    const resize = () => made?.resize();
    tile.onload = () => {
      const at = () => parseFloat(getComputedStyle(root.current!).getPropertyValue("--at")) / 100;
      made = paper.current = new GiftPaper(sheet.current!, tile, at);
      setReady(true);
    };
    tile.src = TILE_URL;
    window.addEventListener("resize", resize);
    return () => {
      tile.onload = null;
      window.removeEventListener("resize", resize);
      made?.dispose();
      paper.current = null;
    };
  }, [wrapped]);

  useEffect(() => {
    const waiting = timers.current;
    return () => waiting.forEach((timer) => window.clearTimeout(timer));
  }, []);

  if (stage === "gone") return null;

  /** The rest comes apart and falls. */
  const fall = () => {
    if (opened) return;
    opened = true;
    setHolding(false);
    for (const half of halves.current) if (half) paper.current?.copyTo(half, SEAM);
    setStage("falling");
    timers.current.push(window.setTimeout(() => setStage("gone"), isStill() ? 700 : 2000));
  };

  /** For anyone using a keyboard or a screen reader, who can't drag. */
  const open = () => {
    if (untied) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    setUntied(true);
    timers.current.push(window.setTimeout(fall, isStill() ? 0 : 1300));
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!wrapped || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    window.scrollTo({ top: 0, behavior: "instant" });
    paper.current?.start(event.clientX, event.clientY);
    setHolding(true);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!holding || !wrapped || !paper.current) return;
    if (!untied) setUntied(true);
    const native = event.nativeEvent;
    const path = native.getCoalescedEvents?.() ?? [];
    for (const { clientX, clientY } of path.length ? path : [native]) paper.current.move(clientX, clientY);
    if (paper.current.torn > ENOUGH) fall();
  };

  const up = () => {
    if (!holding) return;
    setHolding(false);
    paper.current?.end();
  };

  return (
    <div
      ref={root}
      className={styles.gift}
      data-gift
      data-stage={stage}
      data-untied={untied || undefined}
      data-holding={holding || undefined}
      data-ready={ready || undefined}
      style={look}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <noscript>
        <style>{"[data-gift]{display:none!important}html{overflow:auto!important}"}</style>
      </noscript>

      <canvas ref={sheet} className={styles.sheet} aria-hidden="true" />
      {[styles.left, styles.right].map((side, i) => (
        <div key={side} className={`${styles.half} ${side}`} aria-hidden="true">
          <canvas
            ref={(el) => {
              halves.current[i] = el;
            }}
          />
        </div>
      ))}

      <div className={styles.across} />
      <div className={styles.down} />

      <div className={styles.knot}>
        <p className={styles.tag}>
          <span className={styles.greeting}>{GREETING}</span> <span className={styles.name}>{NAME}</span>
        </p>
        <Bow />
      </div>

      <button type="button" className={styles.hint} onClick={open}>
        Hold and drag to tear it open
      </button>
    </div>
  );
}

function Bow() {
  const loop = (
    <>
      <path d="M200 122C168 52 74 4 34 40 2 70 22 142 84 150c44 5 86-10 116-28z" fill="url(#gift-satin)" />
      <path d="M192 122C160 84 98 50 68 68c-22 14-10 52 30 58 34 5 66 2 94-4z" fill="url(#gift-inside)" />
      <path d="M196 116C160 62 84 18 44 42" className={styles.shine} />
      <path d="M190 126c-32 14-70 20-104 14" className={styles.crease} />
      <path d="M194 120c-22-14-40-26-62-34" className={styles.crease} />
    </>
  );
  const tail = (
    <>
      <path d="M186 128c-8 56-36 104-82 150l34-3 14 27c34-46 54-102 58-168z" fill="url(#gift-satin)" />
      <path d="M194 140c-8 48-26 92-54 130" className={styles.crease} />
    </>
  );
  const mirror = "translate(400 0) scale(-1 1)";
  return (
    <svg viewBox="0 0 400 310" className={styles.bow} aria-hidden="true">
      <defs>
        <linearGradient id="gift-satin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c9963f" />
          <stop offset="0.28" stopColor="#f8e3ae" />
          <stop offset="0.5" stopColor="#dcae58" />
          <stop offset="0.76" stopColor="#b27f2c" />
          <stop offset="1" stopColor="#8a5e1c" />
        </linearGradient>
        <linearGradient id="gift-inside" x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0" stopColor="#b07d2c" />
          <stop offset="1" stopColor="#5f3f10" />
        </linearGradient>
        <linearGradient id="gift-knot" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#a87528" />
          <stop offset="0.38" stopColor="#fae8ba" />
          <stop offset="0.62" stopColor="#dcae58" />
          <stop offset="1" stopColor="#94661f" />
        </linearGradient>
      </defs>
      <g className={styles.tails}>
        <g>{tail}</g>
        <g transform={mirror}>{tail}</g>
      </g>
      <g className={styles.loops}>
        <g>{loop}</g>
        <g transform={mirror}>{loop}</g>
      </g>
      <g className={styles.tie}>
        <path d="M178 100c12-9 32-9 44 0 6 14 6 32 0 46-12 9-32 9-44 0-6-14-6-32 0-46z" fill="url(#gift-knot)" />
        <path d="M190 100c-4 14-4 30 0 46M211 99c4 15 3 32-1 47" className={styles.crease} />
      </g>
    </svg>
  );
}
