"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { asset } from "@/lib/base";
import { CUT_LABEL, METAL_LABEL, type Metal } from "@/lib/catalog";
import type { Film as Details } from "@/lib/films";
import type { FilmScene } from "@/lib/films/scene";
import { loadScene } from "@/lib/films/scenes";
import type { Cut } from "@/lib/jewel/cuts";
import { clamp, smooth, span } from "@/lib/jewel/math";
import { isStill, onStillChange } from "@/lib/motion";
import { shop } from "@/lib/shop";
import { onTap } from "@/lib/tap";
import styles from "./film.module.css";
import { CutPicker, MetalPicker } from "./pickers";
import { TextSam } from "./text-sam";

/** The top of the home page: the motto, and an animation that plays as the page is scrolled. */
export function Film({ film }: { film: Details }) {
  const section = useRef<HTMLElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const finale = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const scene = useRef<FilmScene | null>(null);
  const [cut, setCut] = useState<Cut>("round");
  const [metal, setMetal] = useState<Metal>("yellow");
  const choice = useRef({ cut, metal });

  useEffect(() => {
    choice.current = { cut, metal };
    scene.current?.setCut(cut);
    scene.current?.setMetal(metal);
    scene.current?.refresh();
  }, [cut, metal]);

  useEffect(() => {
    const root = section.current!;
    const page = document.documentElement;
    const first = film.steps[0].from;
    const last = film.steps[film.steps.length - 1].to;
    const [veilFrom, veilTo] = film.veil ?? [first, first + 0.03];
    let live: FilmScene | null = null;
    let frame = 0;
    let shown = -1;
    let before = 0;
    let visible = true;
    let night = 0;

    const target = () => {
      const box = root.getBoundingClientRect();
      return clamp(-box.top / Math.max(1, box.height - window.innerHeight));
    };

    const words = (p: number) => {
      const out = 1 - smooth(span(p, 0.018, 0.045));
      hero.current!.style.opacity = String(out);
      hero.current!.style.visibility = out > 0 ? "visible" : "hidden";
      veil.current!.style.opacity = String(smooth(span(p, veilFrom, veilTo)));
      film.steps.forEach((step, i) => {
        const el = steps.current[i];
        if (!el) return;
        const enter = smooth(span(p, step.from, step.from + 0.022));
        const leave = smooth(span(p, step.to - 0.018, step.to));
        el.style.opacity = String(enter * (1 - leave));
        el.style.transform = `translateY(calc(var(--rest, -50%) + ${(1 - enter) * 36 - leave * 36}px))`;
      });
      const end = smooth(span(p, film.finale, film.finale + 0.035));
      const panel = finale.current!;
      panel.style.opacity = String(end);
      panel.style.pointerEvents = end > 0.5 ? "auto" : "none";
      panel.style.transform = `translateY(calc(var(--rest, -50%) + ${(1 - end) * 36}px))`;
      skip.current!.style.opacity = String(smooth(span(p, 0.05, 0.08)) * (1 - smooth(span(p, last - 0.06, last - 0.02))));
      skip.current!.style.visibility = p > 0.05 && p < last - 0.02 ? "visible" : "hidden";
    };

    /** Some of them go dark for a while. The words and the header have to follow. */
    const dim = (dark: number) => {
      if (Math.abs(dark - night) < 0.002 && (dark !== 0 || night === 0)) return;
      night = dark;
      root.style.setProperty("--night", dark.toFixed(3));
      page.toggleAttribute("data-night", dark > 0.5);
    };

    const tick = (now: number) => {
      frame = 0;
      if (!live || !visible) return;
      const dt = Math.min((now - before) / 1000 || 0.016, 0.1);
      before = now;
      const to = target();
      // Follow the scroll with a little weight, so a mouse wheel's steps feel continuous.
      shown = shown < 0 ? to : shown + (to - shown) * (1 - Math.exp(-dt * 7));
      if (Math.abs(to - shown) < 0.00005) shown = to;
      words(shown);
      live.frame(shown, dt);
      dim(live.night ?? 0);
      frame = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!frame && live && visible) {
        before = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) page.removeAttribute("data-night");
      else page.toggleAttribute("data-night", night > 0.5);
      wake();
    });

    const point = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      live?.point((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
      root.style.cursor = touching(event) ? "pointer" : "";
    };

    /** Whether the pointer is on something in the picture that can be pressed. */
    const touching = (event: PointerEvent) => {
      const box = host.current?.getBoundingClientRect();
      return Boolean(box && live?.touches(event.clientX - box.left, event.clientY - box.top));
    };

    const press = (event: PointerEvent) => {
      if (!touching(event)) return;
      event.preventDefault();
      live?.twirl();
    };

    /** Lays the section out for a picture that stands still, or for one that is played by scrolling. */
    const hold = (still: boolean) => {
      root.classList.toggle(styles.still, still);
      root.dataset.stage = still ? "still" : "moving";
    };

    let stopTaps = () => {};
    let dispose = () => {};
    let runs = 0;
    const start = async () => {
      // Anything still loading when the page is left, or motion is switched off, gives up.
      const run = ++runs;
      const still = isStill();
      hold(still);
      const [Scene, { webglAvailable }] = await Promise.all([loadScene[film.id](), import("@/lib/jewel/stage")]);
      if (run !== runs || !host.current) return;
      if (!webglAvailable()) {
        hold(true);
        root.classList.add(styles.flat);
        return;
      }
      const made = new Scene(host.current, still, (alive) => {
        // Phones can take the graphics from a tab left in the background. Start over when they come back.
        root.classList.remove(styles.ready);
        if (alive) restart();
      });
      made.setCut(choice.current.cut);
      made.setMetal(choice.current.metal);
      await made.warm();
      if (run !== runs) {
        made.dispose();
        return;
      }
      // Something may have been picked while it was warming up.
      made.setCut(choice.current.cut);
      made.setMetal(choice.current.metal);
      live = made;
      scene.current = made;
      root.classList.add(styles.ready);
      if (still) {
        made.refresh();
      } else {
        watcher.observe(root);
        window.addEventListener("pointermove", point, { passive: true });
        stopTaps = onTap(root, press);
        wake();
      }
      dispose = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        watcher.disconnect();
        window.removeEventListener("pointermove", point);
        stopTaps();
        root.style.cursor = "";
        dim(0);
        scene.current = null;
        live?.dispose();
        live = null;
        root.classList.remove(styles.ready);
      };
    };
    start();

    const restart = () => {
      dispose();
      dispose = () => {};
      shown = -1;
      start();
    };
    let was = isStill();
    const stopListening = onStillChange(() => {
      if (isStill() === was) return;
      was = isStill();
      restart();
    });

    return () => {
      runs++;
      stopListening();
      dispose();
    };
  }, [film]);

  /** Jumps to the end. The animation catches up in under a second, like winding a film on. */
  const reveal = () => {
    const root = section.current!;
    if (root.classList.contains(styles.still)) return;
    const box = root.getBoundingClientRect();
    if (-box.top < (box.height - window.innerHeight) * 0.98) {
      window.scrollTo({ top: window.scrollY + box.bottom - window.innerHeight, behavior: "instant" });
    }
  };

  const { end } = film;
  const fill = (text: string, spoken = false) =>
    text.replace("{cut}", spoken ? CUT_LABEL[cut].toLowerCase() : cut).replace("{metal}", spoken ? METAL_LABEL[metal].toLowerCase() : metal);
  const look = {
    "--long": `${film.length[0] * 100}svh`,
    "--long-phone": `${film.length[1] * 100}svh`,
    // Only fetched where there is no 3D to draw with.
    "--photo": `url("${asset(fill(film.photo ?? "/pieces/{cut}-solitaire-diamond-{metal}-front.webp"))}")`,
  } as CSSProperties;

  return (
    <section ref={section} className={styles.story} data-stage="moving" data-film={film.id} aria-label={film.label} style={look}>
      <div className={styles.stage}>
        <div ref={host} className={styles.canvas} />
        <div ref={veil} className={styles.veil} />

        <div ref={hero} className={styles.hero}>
          <h1 className={styles.title}>{shop.motto}</h1>
          <div className={styles.below}>
            <p className={styles.lede}>
              Custom rings, name pendants, fine jewelry and repairs. Sam Alajajian does all of it{" "}
              <span className={styles.together}>in-house</span>, at his bench in Westland, Michigan.
            </p>
            <div className={styles.actions}>
              <Link href="/shop" className="button">
                Shop jewelry
              </Link>
              <TextSam className="button quiet">Text Sam</TextSam>
            </div>
          </div>
          <p className={styles.cue}>{film.cue}</p>
        </div>

        <ol className={styles.steps}>
          {film.steps.map((step, i) => (
            <li
              key={step.title}
              ref={(el) => {
                steps.current[i] = el;
              }}
              className={styles.step}
              data-high={step.high || undefined}
            >
              <h2>{step.title}</h2>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>

        <button ref={skip} type="button" className={styles.skip} onClick={reveal}>
          {film.skip}
        </button>

        {/* Can be tabbed to at any time; doing so brings the end into view. */}
        <div ref={finale} className={styles.finale} onFocus={reveal}>
          <h2>{end.title}</h2>
          {end.text && <p className={styles.said}>{end.text}</p>}
          {end.cut && <CutPicker className={styles.picker} value={cut} onChange={setCut} />}
          {end.metal && <MetalPicker className={styles.picker} value={metal} onChange={setMetal} />}
          <div className={styles.choice}>
            <Link href={fill(end.link.href)} className="button">
              {end.link.label}
            </Link>
            <TextSam message={fill(end.message, true)} className="button quiet">
              Text Sam about it
            </TextSam>
          </div>
        </div>
      </div>
    </section>
  );
}
