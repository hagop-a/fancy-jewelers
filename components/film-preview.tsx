"use client";

import { useEffect, useRef } from "react";
import { asset } from "@/lib/base";
import type { FilmId } from "@/lib/films";
import { isStill, onStillChange } from "@/lib/motion";

/** The moment in each recording that its still picture shows, in seconds. It starts from there, since several of them open alike. */
const FROM: Record<FilmId, number> = {
  bench: 4.67, swarm: 9.67, light: 9.17, line: 7.79, bloom: 7.67, skyline: 10.02, molten: 8.42, parts: 6, pour: 10.83, letters: 9.04, liquid: 8.38, orbit: 10.83, dream: 10.02,
};

/** A short silent recording of an animation. It plays while it can be seen, and holds still for anyone who asked for that. */
export function FilmPreview({ id }: { id: FilmId }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = video.current!;
    let seen = false;
    const play = () => {
      if (!seen || isStill()) return el.pause();
      el.muted = true;
      // Refused when a phone is saving power. The picture it starts from is shown instead.
      el.play().catch(() => {});
    };
    const watcher = new IntersectionObserver(
      ([entry]) => {
        seen = entry.isIntersecting;
        play();
      },
      { threshold: 0.4 },
    );
    watcher.observe(el);
    const stopListening = onStillChange(play);
    return () => {
      watcher.disconnect();
      stopListening();
    };
  }, []);

  return <video ref={video} src={asset(`/films/${id}.mp4#t=${FROM[id]}`)} poster={asset(`/films/${id}.webp`)} width={1200} height={750} muted loop playsInline preload="none" aria-hidden />;
}
