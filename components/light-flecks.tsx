"use client";

import { useEffect, useRef } from "react";
import { isStill } from "@/lib/motion";
import { onTap } from "@/lib/tap";
import styles from "./light-flecks.module.css";

const PER_TAP = 6;
const MOST = 36;

/** Soft-edged light, split into colour toward its edges. The first is the big one. */
const LIGHT = [
  "rgb(240 243 190 / 0.95), rgb(240 253 246) 34%, rgb(236 250 255) 52%, rgb(188 203 250 / 0.95) 80%, rgb(226 208 248 / 0.9)",
  "rgb(250 226 190 / 0.95), rgb(255 255 255) 38%, rgb(224 247 255) 60%, rgb(190 206 252 / 0.95)",
  "rgb(178 186 255 / 0.9), rgb(186 244 214 / 0.9) 45%, rgb(252 240 178 / 0.9) 68%, rgb(255 188 188 / 0.9)",
];

const between = (low: number, high: number) => low + Math.random() * (high - low);

/** A facet's outline: a few uneven corners round a middle. The blur turns them into soft bends. */
const facet = (fewest: number) => {
  const corners = fewest + Math.floor(Math.random() * 2);
  const start = Math.random() * Math.PI * 2;
  const points = Array.from({ length: corners }, (_, i) => {
    const angle = start + ((i + between(-0.2, 0.2)) / corners) * Math.PI * 2;
    const reach = between(36, 50);
    return `${50 + Math.cos(angle) * reach}% ${50 + Math.sin(angle) * reach}%`;
  });
  return `polygon(${points.join(", ")})`;
};

/** Press an empty part of the page and light lands there, as if thrown by a diamond, then slips away. */
export function LightFlecks() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = layer.current!;

    const fleck = (x: number, y: number, i: number) => {
      const big = i === 0;
      const size = big ? between(84, 116) : between(16, 46);
      const outer = document.createElement("div");
      const light = document.createElement("div");
      outer.className = styles.fleck;
      outer.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size * between(0.7, 1)}px;filter:blur(${big ? 6 : 2.5}px)`;
      light.style.cssText = `width:100%;height:100%;clip-path:${facet(big ? 5 : 3)};background:linear-gradient(${between(60, 130)}deg, ${LIGHT[big ? 0 : 1 + (i % 2)]})`;
      outer.append(light);
      box.append(outer);

      // The big one lands under the finger, and the rest around it. All of them slide on a little, as light does.
      const way = ((i + Math.random()) / (PER_TAP - 1)) * Math.PI * 2;
      const reach = big ? 0 : between(70, 170);
      const dx = Math.cos(way) * reach;
      const dy = Math.sin(way) * reach * 0.8;
      const slide = between(14, 34);
      const turn = between(-20, 20);
      const at = (k: number, angle: number, scale: number) =>
        `translate(${dx * k + slide * (k - 1) * 4}px, ${dy * k - slide * (k - 1) * 2}px) rotate(${angle}deg) scale(${scale})`;
      outer.animate(
        [
          { transform: at(0.7, 0, 0.6), opacity: 0, easing: "cubic-bezier(0.22, 0.8, 0.24, 1)" },
          { transform: at(1, turn * 0.4, 1), opacity: 1, offset: 0.25, easing: "linear" },
          { transform: at(1.12, turn * 0.8, 1.04), opacity: 0.9, offset: 0.6, easing: "ease-in" },
          { transform: at(1.25, turn, 1.1), opacity: 0 },
        ],
        { duration: between(2000, 3000), delay: i * 35, fill: "both" },
      ).onfinish = () => outer.remove();
    };

    const stop = onTap(window, (event) => {
      const on = event.target;
      if (isStill() || !(on instanceof Element) || !on.closest("#main")) return;
      // Pictures and the pieces you can turn are not empty space. The ring at the top says for itself when it is pressed.
      if (on.closest("img, canvas, figure") && !on.closest("[data-stage]")) return;
      if (window.getSelection()?.isCollapsed === false) return;
      const room = Math.min(PER_TAP, MOST - box.childElementCount);
      for (let i = 0; i < room; i++) fleck(event.clientX, event.clientY, i);
    });
    return () => {
      stop();
      box.replaceChildren();
    };
  }, []);

  return <div ref={layer} className={styles.layer} aria-hidden="true" />;
}
