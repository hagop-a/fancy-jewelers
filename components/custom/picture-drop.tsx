"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BLANK, type Art } from "@/lib/custom/art";
import { openPicture, traceEdges, UnreadablePicture, type Picture } from "@/lib/custom/trace";
import styles from "./picture-drop.module.css";

/** Takes a picture and finds the shape in it. What it found is drawn over the top in gold. */
export function PictureDrop({
  picture,
  art,
  onPicture,
  onArt,
}: {
  picture: Picture | null;
  art: Art;
  onPicture: (picture: Picture | null) => void;
  onArt: (art: Art) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [keep, setKeep] = useState(0.5);
  const [swap, setSwap] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState("");

  const trace = (from: Picture, level: number, inside: boolean) => {
    const outlines = traceEdges(from, level, inside);
    setProblem(outlines.length ? "" : "No clear shape at this setting. Move the slider, or try a picture with a plainer background.");
    onArt({ ...BLANK, outlines });
  };

  const take = async (file: File | undefined | null) => {
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) return setProblem("That file isn’t a picture. Use a JPG or a PNG.");
    try {
      const opened = await openPicture(file);
      setKeep(0.5);
      setSwap(false);
      onPicture(opened);
      trace(opened, 0.5, false);
    } catch (error) {
      if (!(error instanceof UnreadablePicture)) throw error;
      setProblem("This browser can’t open that picture. Try a JPG or a PNG, or a screenshot of it.");
    }
  };

  // A picture can also be pasted straight in.
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file) return;
      event.preventDefault();
      latest.current(file);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, []);

  return (
    <div
      className={styles.drop}
      data-over={over || undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files[0]);
      }}
    >
      <input
        ref={input}
        id={`${id}-file`}
        type="file"
        accept="image/*"
        className="visually-hidden"
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {picture ? (
        <>
          <div className={styles.frame}>
            {/* The picture is local to this browser, so there is nothing for next/image to optimize. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={picture.preview} alt="Your picture" />
            <svg viewBox="0 0 512 512" aria-hidden="true">
              <path d={art.outlines.map((o) => `M${o.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`).join("")} fillRule="evenodd" />
            </svg>
          </div>
          <div className={styles.controls}>
            <label htmlFor={`${id}-keep`}>How much of it to keep</label>
            <input
              id={`${id}-keep`}
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={keep}
              onChange={(e) => {
                const next = Number(e.target.value);
                setKeep(next);
                trace(picture, next, swap);
              }}
            />
            <div className={styles.buttons}>
              <button
                type="button"
                aria-pressed={swap}
                onClick={() => {
                  setSwap(!swap);
                  trace(picture, keep, !swap);
                }}
              >
                Swap gold and gaps
              </button>
              <button type="button" onClick={() => input.current?.click()}>
                Use another picture
              </button>
            </div>
          </div>
        </>
      ) : (
        <button type="button" className={styles.empty} onClick={() => input.current?.click()}>
          <strong>Choose a picture</strong>
          <span>A logo, a sketch on paper or a silhouette works best. You can also drop one here or paste it.</span>
        </button>
      )}
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    </div>
  );
}
