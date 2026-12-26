"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BLANK, isBlank, line, PAD, paintArt, simplify, WIDTHS, type Art, type Dot, type Stroke } from "@/lib/custom/art";
import { isStill } from "@/lib/motion";
import styles from "./drawing-pad.module.css";

const INK = "#16181a";
/** Milliseconds a fresh line takes to cool from hot metal to ink. */
const COOL = 700;
const WIDTH_LABEL = ["Thin", "Medium", "Thick"];

const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(" ")})`;
const HOT = [255, 138, 20], COLD = [22, 24, 26];

/** A sheet to draw on. Lines go down hot and cool as they set. */
export function DrawingPad({ art, onChange }: { art: Art; onChange: (art: Art) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Stroke | null>(null);
  const fresh = useRef<{ stroke: Stroke; since: number } | null>(null);
  const [width, setWidth] = useState(1);
  const [erasing, setErasing] = useState(false);
  const [past, setPast] = useState<Art[]>([]);
  const shown = useRef(art);

  const draw = useCallback(function draw() {
    const element = canvas.current;
    const c = element?.getContext("2d");
    if (!element || !c) return;
    const now = shown.current;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, element.width, element.height);
    const s = element.width / PAD;
    c.setTransform(s, 0, 0, s, 0, 0);
    c.fillStyle = c.strokeStyle = INK;
    const drawing = live.current;
    paintArt(c, drawing?.erase ? { ...now, strokes: [...now.strokes, drawing] } : now);
    const over = (stroke: Stroke, colour: string) => {
      c.strokeStyle = colour;
      c.lineWidth = stroke.width;
      for (const flip of now.mirror ? [false, true] : [false]) {
        c.stroke(line(flip ? stroke.points.map(([x, y]): Dot => [PAD - x, y]) : stroke.points));
      }
    };
    if (drawing && !drawing.erase) over(drawing, mix(HOT, COLD, 0));
    const cooling = fresh.current;
    if (cooling) {
      const t = (performance.now() - cooling.since) / COOL;
      if (t >= 1) fresh.current = null;
      else {
        over(cooling.stroke, mix(HOT, COLD, t * t));
        requestAnimationFrame(draw);
      }
    }
  }, []);

  useEffect(() => {
    shown.current = art;
    draw();
  }, [art, draw]);

  useEffect(() => {
    const element = canvas.current!;
    const fit = new ResizeObserver(() => {
      const size = Math.round(element.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
      if (!size || element.width === size) return;
      element.width = element.height = size;
      draw();
    });
    fit.observe(element);
    return () => fit.disconnect();
  }, [draw]);

  const commit = (next: Art) => {
    setPast((before) => [...before.slice(-40), art]);
    onChange(next);
  };

  const place = (event: { clientX: number; clientY: number }): Dot => {
    const box = canvas.current!.getBoundingClientRect();
    const at = (v: number, from: number, size: number) => Math.min(PAD - 1, Math.max(0, ((v - from) / size) * PAD));
    return [at(event.clientX, box.left, box.width), at(event.clientY, box.top, box.height)];
  };

  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (live.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    live.current = { width: WIDTHS[width], erase: erasing, points: [place(event)] };
    draw();
  };
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = live.current;
    if (!stroke) return;
    const steps = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const step of steps.length ? steps : [event]) {
      const dot = place(step);
      const last = stroke.points[stroke.points.length - 1];
      if (Math.hypot(dot[0] - last[0], dot[1] - last[1]) > 2) stroke.points.push(dot);
    }
    draw();
  };
  const up = () => {
    const stroke = live.current;
    if (!stroke) return;
    live.current = null;
    const done = { ...stroke, points: simplify(stroke.points, 1.4) };
    if (!done.erase && !isStill()) {
      fresh.current = { stroke: done, since: performance.now() };
    }
    commit({ ...art, strokes: [...art.strokes, done] });
  };

  const undo = () => {
    const before = past[past.length - 1];
    if (!before) return;
    setPast(past.slice(0, -1));
    onChange(before);
  };

  const empty = isBlank(art);
  return (
    <div className={styles.pad}>
      <div className={styles.sheet} data-mirror={art.mirror || undefined}>
        {empty && <p className={styles.hint}>Draw here with a finger, a pen or the mouse.</p>}
        <canvas
          ref={canvas}
          width={512}
          height={512}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          role="img"
          aria-label={empty ? "An empty drawing pad" : `Your drawing, ${art.strokes.length || art.outlines.length} lines so far`}
        />
      </div>
      <div className={styles.tools}>
        <div role="group" aria-label="Pen width" className={styles.pens}>
          {WIDTHS.map((w, i) => (
            <button key={w} type="button" aria-label={`${WIDTH_LABEL[i]} pen`} aria-pressed={!erasing && width === i} onClick={() => { setWidth(i); setErasing(false); }}>
              <span style={{ width: 6 + i * 6, height: 6 + i * 6 }} />
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={erasing} onClick={() => setErasing(!erasing)}>
          Erase
        </button>
        <button type="button" aria-pressed={art.mirror} onClick={() => commit({ ...art, mirror: !art.mirror })}>
          Mirror
        </button>
        <button type="button" aria-pressed={art.solid} onClick={() => commit({ ...art, solid: !art.solid })}>
          Fill it in
        </button>
        <button type="button" onClick={undo} disabled={!past.length}>
          Undo
        </button>
        <button type="button" onClick={() => commit({ ...BLANK, mirror: art.mirror, solid: art.solid })} disabled={empty}>
          Clear
        </button>
      </div>
    </div>
  );
}
