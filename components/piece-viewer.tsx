"use client";

import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import type { Look, Viewer } from "@/lib/jewel/viewer";
import { isStill, onStillChange } from "@/lib/motion";
import styles from "./piece-viewer.module.css";

export type PieceHandle = {
  /** A picture of the piece as a data URL, or null where there is no 3D. `cutout` is just as it is being held, with no background. */
  snapshot: (options?: { cutout?: boolean }) => string | null;
};

/**
 * A live 3D piece. `children` is the still picture shown until the 3D is ready,
 * and for good on devices without WebGL. With no picture, those get `words`.
 */
export function PieceViewer({
  look,
  closeUp = false,
  entrance = false,
  label,
  className = "",
  handle,
  words,
  onFlat,
  children,
}: {
  look: Look;
  closeUp?: boolean;
  /** Play the piece being finished when it first appears, not only when it changes. */
  entrance?: boolean;
  label: string;
  className?: string;
  handle?: Ref<PieceHandle>;
  /** The piece described, for when it can't be shown. */
  words?: string;
  /** Called with true if this device has no 3D. Has to stay the same function between renders. */
  onFlat?: (flat: boolean) => void;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [flat, setFlat] = useState(false);
  const [revived, setRevived] = useState(0);
  useImperativeHandle(handle, () => ({ snapshot: (options) => viewer.current?.snapshot(options) ?? null }), []);
  const wanted = useRef({ look, closeUp });
  // Looks are plain data, so comparing them as text is enough to know when one has really changed.
  const said = JSON.stringify(look);

  useEffect(() => {
    wanted.current = { look: JSON.parse(said) as Look, closeUp };
    viewer.current?.show(wanted.current.look);
  }, [said, closeUp]);

  const seen = useRef(closeUp);
  useEffect(() => {
    if (seen.current === closeUp) return;
    seen.current = closeUp;
    viewer.current?.focus(closeUp);
  }, [closeUp]);

  useEffect(() => {
    const element = host.current!;
    let gone = false;
    let live: Viewer | null = null;
    let loading = false;
    const still = isStill();
    const stopListening = onStillChange(() => isStill() !== still && setRevived((n) => n + 1));

    const parts = () => Promise.all([import("@/lib/jewel/viewer"), import("@/lib/jewel/stage")]);
    const load = async () => {
      if (loading) return;
      loading = true;
      stopWaiting();
      const [{ Viewer: Make }, { webglAvailable }] = await parts();
      if (gone) return;
      if (!webglAvailable()) {
        setFlat(true);
        onFlat?.(true);
        return;
      }
      live = new Make(element, still, entrance, (alive) => {
        // While the graphics are gone the still picture shows. Once they are back, everything is made again.
        if (alive) setRevived((n) => n + 1);
        else delete element.dataset.ready;
      });
      if (inView) live.begin();
      viewer.current = live;
      await live.show(wanted.current.look);
      if (gone) return;
      if (wanted.current.closeUp) live.focus(true);
      if (onScreen) live.start();
    };

    // Making a piece holds up everything else for a few frames. While it is still out of sight, that waits until nothing is moving.
    let calm = 0;
    const settle = () => {
      clearTimeout(calm);
      calm = window.setTimeout(load, 500);
    };
    const stopWaiting = () => {
      clearTimeout(calm);
      window.removeEventListener("scroll", settle);
    };

    let onScreen = false;
    let inView = false;
    const watch = (rootMargin: string, run: (inside: boolean) => void) => {
      const watcher = new IntersectionObserver((entries) => run(entries[entries.length - 1].isIntersecting), { rootMargin });
      watcher.observe(element);
      return watcher;
    };
    const watchers = [
      // Fetched a screen ahead and made as soon as there is a quiet moment, so it is there by the time anyone reaches it.
      watch("100% 0px", (near) => {
        if (!near || loading) return;
        parts();
        window.addEventListener("scroll", settle, { passive: true });
        settle();
      }),
      watch("10% 0px", (close) => close && load()),
      // Only spends graphics power while it can be seen.
      watch("120px 0px", (seen) => {
        onScreen = seen;
        if (seen) live?.start();
        else live?.stop();
      }),
      watch("-22% 0px", (seen) => {
        inView ||= seen;
        if (seen) live?.begin();
      }),
    ];
    return () => {
      gone = true;
      stopListening();
      stopWaiting();
      watchers.forEach((watcher) => watcher.disconnect());
      viewer.current = null;
      live?.dispose();
    };
  }, [entrance, onFlat, revived]);

  const written = flat && words && !children;
  return (
    <div className={`${styles.viewer} ${className}`} role={written ? undefined : "img"} aria-label={written ? undefined : label}>
      {written ? (
        <div className={styles.words}>
          <p>{words}</p>
          <p>This browser can’t show it in 3D. Sam still gets everything you choose.</p>
        </div>
      ) : (
        <div className={styles.picture}>{children}</div>
      )}
      <div ref={host} className={styles.live} hidden={flat} />
    </div>
  );
}
