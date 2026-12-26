"use client";

import { useEffect, useRef } from "react";
import { catalog } from "@/lib/catalog";
import type { Shot } from "@/lib/jewel/photograph";

declare global {
  interface Window {
    photograph?: (shot: Shot) => Promise<string>;
    /** Everything to photograph, and the start of each file name. */
    benchPieces?: { piece: string; band?: "diamond"; file: string }[];
  }
}

export function StudioBench() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dispose = () => {};
    let gone = false;
    import("@/lib/jewel/photograph").then(({ createBooth }) => {
      if (gone || !host.current) return;
      const booth = createBooth(host.current);
      window.photograph = booth.photograph;
      window.benchPieces = catalog.flatMap((p) => [
        { piece: p.slug, file: p.slug },
        ...(p.diamondBand ? [{ piece: p.slug, band: "diamond" as const, file: `${p.slug}-diamond` }] : []),
      ]);
      dispose = booth.dispose;
    });
    return () => {
      gone = true;
      window.photograph = undefined;
      dispose();
    };
  }, []);
  return <div ref={host} style={{ width: 800, height: 800 }} />;
}
