"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { asset } from "@/lib/base";
import type { Captions } from "@/lib/captions";
import { CUT_LABEL, METAL_LABEL, type Metal } from "@/lib/catalog";
import { MOTIF_LABEL, type Motif } from "@/lib/custom/motifs";
import type { Film as Details, Step } from "@/lib/films";
import { pace } from "@/lib/films/pace";
import type { FilmScene } from "@/lib/films/scene";
import { loadScene } from "@/lib/films/scenes";
import type { Cut } from "@/lib/jewel/cuts";
import { clamp, pulse, smooth, span } from "@/lib/jewel/math";
import { SAMPLE_NAME } from "@/lib/jewel/names";
import { isStill, onStillChange } from "@/lib/motion";
import { shop } from "@/lib/shop";
import { onTap } from "@/lib/tap";
import styles from "./film.module.css";
import { CutPicker, MetalPicker } from "./pickers";
import { TextSam } from "./text-sam";

const NameChoice = dynamic(() => import("./film-choices").then((m) => m.NameChoice));
const ShapeChoice = dynamic(() => import("./film-choices").then((m) => m.ShapeChoice));

/** The top of the home page and of Our story: a headline, and an animation that plays as the page is scrolled. */
export function Film({ film }: { film: Details }) {
  const section = useRef<HTMLElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const brow = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const below = useRef<HTMLDivElement>(null);
  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const finale = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const marks = useRef<HTMLElement>(null);
  const travel = useRef<((to: number) => void) | null>(null);
  const scene = useRef<FilmScene | null>(null);
  const [cut, setCut] = useState<Cut>("round");
  const [metal, setMetal] = useState<Metal>("yellow");
  const [name, setName] = useState("");
  const [shape, setShape] = useState<Motif>("heart");
  const choice = useRef({ cut, metal, name, shape });

  useEffect(() => {
    Object.assign(choice.current, { cut, metal, shape });
    scene.current?.setCut(cut);
    scene.current?.setMetal(metal);
    scene.current?.setShape?.(shape);
    scene.current?.refresh();
  }, [cut, metal, shape]);

  // A name is made once the typing stops for a moment.
  useEffect(() => {
    choice.current.name = name;
    const pause = setTimeout(() => scene.current?.setName?.(name), 450);
    return () => clearTimeout(pause);
  }, [name]);

  useEffect(() => {
    // The parts themselves: when the page is left, the refs are emptied before this is cleaned up.
    const root = section.current!;
    const picture = host.current!;
    const lead = hero.current!;
    const headline = title.current!;
    const rest = Array.from(lead.children).filter((el): el is HTMLElement => el !== headline);
    const under = below.current!;
    const shade = veil.current!;
    const top = brow.current;
    const panel = finale.current!;
    const jump = skip.current!;
    const chapters = marks.current;
    const fills = chapters ? Array.from(chapters.querySelectorAll<HTMLElement>("[data-fill]")) : [];
    const page = document.documentElement;
    const first = film.steps[0].from;
    const last = film.steps[film.steps.length - 1].to;
    const [veilFrom, veilTo] = film.veil ?? [first - 0.035, first - 0.005];
    const [leaveFrom, leaveTo] = film.leave ?? [0.018, 0.045];
    const flow = pace(film.pace);
    let live: FilmScene | null = null;
    let lines: Captions | null = null;
    /** The parts of the page that move apart, and how far each of them has to go: to the left, or to the right. */
    let apart: { el: HTMLElement; by: number }[] = [];
    let way = 0;
    let chapter = -1;
    /** Where the last words are along the bottom, the ring has to fit between them and the header. */
    const measure = () => {
      const height = root.firstElementChild!.clientHeight;
      if (!live || !height) return;
      const along = getComputedStyle(panel).getPropertyValue("--rest").trim() === "0px";
      live.stage.room = along ? { from: 62 / height, to: (panel.offsetTop - 14) / height } : null;
      live.around?.(places());
      if (film.parts) live.opening?.(gap());
    };
    /** Where the headline is going to part, and how far everything has to move to clear the gap. */
    const gap = () => {
      for (const { el } of apart) el.style.transform = "";
      const sheet = lead.style.transform;
      lead.style.transform = "";
      const box = picture.getBoundingClientRect();
      const [first, last] = headline.children as unknown as HTMLElement[];
      const [text, buttons] = under.children as unknown as HTMLElement[];
      const at = (el: HTMLElement) => {
        // Where the letters are, not the whole width of a line that has wrapped.
        const range = document.createRange();
        range.selectNodeContents(el);
        const { left, right, top, bottom } = range.getBoundingClientRect();
        return { left: left - box.left, right: right - box.left, top: top - box.top, bottom: bottom - box.top };
      };
      const [a, b, c, d] = [first, last, text, buttons].map(at);
      // On one line it opens between the two words. Where the last word has a line of its own, it opens in the middle of the page.
      const beside = b.left > a.right - 4;
      const [left, right] = [[a, c], [b, d]].map((side) => Math.max(...side.map((it) => it.right - it.left)));
      const edge = Math.max(14, box.width * 0.022);
      // Wide enough for the widest thing that falls through it, and a little more if that leaves both sides on the page.
      const most = beside ? clamp((box.width - left - right) / 2 - edge - 10, box.height * 0.112, box.height * 0.125) : box.height * 0.112;
      const half = Math.min(most, box.width * 0.31);
      const room = half + (beside ? 10 : 6);
      let x = box.width / 2;
      if (beside) {
        // Wherever there is the most room for everything on both sides.
        const from = edge + left + room, to = box.width - edge - right - room;
        x = from < to ? clamp((a.right + b.left) / 2, from, to) : (from + to) / 2;
      }
      apart = [
        { el: first, by: -Math.max(0, a.right - (x - room)) },
        { el: last, by: Math.max(0, x + room - b.left) },
        { el: text, by: -Math.max(0, c.right - (x - room)) },
        { el: buttons, by: Math.max(0, x + room - d.left) },
      ];
      lead.style.transform = sheet;
      move(shown);
      // The letters start a little below the top of their line.
      return { x, half, top: Math.min(a.top, b.top) + (a.bottom - a.top) * (beside ? 0.24 : 0.14), bottom: Math.max(c.bottom, d.bottom) };
    };
    const move = (p: number) => {
      const [from, to] = film.parts ?? [0, 1];
      const open = smooth(span(p, from, to));
      for (const { el, by } of apart) el.style.transform = open && by ? `translate3d(${(by * open).toFixed(2)}px, 0, 0)` : "";
    };
    /** Where every line of text and every button under the headline is, for things that have to go round them. */
    const places = () => {
      const box = picture.getBoundingClientRect();
      const [text, buttons] = under.children as unknown as (Element | undefined)[];
      if (!text || !buttons) return [];
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines: number[][] = [];
      for (const { left, top, right, bottom, width } of range.getClientRects()) {
        if (width < 1) continue;
        // Part of a line that is wrapped in something of its own counts as the same line.
        const same = lines.find((line) => Math.abs(line[1] - top) < 6);
        if (same) [same[0], same[2]] = [Math.min(same[0], left), Math.max(same[2], right)];
        else lines.push([left, top, right, bottom]);
      }
      for (const button of buttons.children) {
        const { left, top, right, bottom } = button.getBoundingClientRect();
        lines.push([left, top, right, bottom]);
      }
      return lines.map(([l, t, r, b]) => [l - box.left, t - box.top, r - box.left, b - box.top]);
    };
    const sizes = new ResizeObserver(measure);
    let frame = 0;
    /** How far down the page we are, eased, and how far into the animation that is. Both from 0 to 1. */
    let scrolled = -1;
    let shown = -1;
    let before = 0;
    let visible = true;
    let night = 0;

    const target = () => {
      const box = root.getBoundingClientRect();
      return clamp(-box.top / Math.max(1, box.height - window.innerHeight));
    };

    const words = (p: number) => {
      const out = 1 - smooth(span(p, leaveFrom, leaveTo));
      lead.style.opacity = String(out);
      // Once it is out of sight the headline can still be read out, but there is nothing left to press.
      headline.style.pointerEvents = out > 0 ? "" : "none";
      for (const el of rest) el.style.visibility = out > 0 ? "visible" : "hidden";
      if (film.parts) move(p);
      shade.style.opacity = String(smooth(span(p, veilFrom, veilTo)));
      if (top && film.strings) top.style.opacity = String(pulse(p, film.strings[0], film.strings[0] + 0.04, film.strings[1] - 0.03, film.strings[1]));
      lines?.show(
        film.steps.findIndex(({ from, to }) => p >= from + 0.004 && p < to - 0.012),
        p >= way,
      );
      way = p;
      film.steps.forEach((step, i) => {
        const el = steps.current[i];
        if (!el || lines) return;
        const enter = smooth(span(p, step.from, step.from + 0.022));
        const leave = smooth(span(p, step.to - 0.018, step.to));
        el.style.opacity = String(enter * (1 - leave));
        el.style.transform = `translateY(calc(var(--rest, -50%) + ${(1 - enter) * 36 - leave * 36}px))`;
      });
      const end = smooth(span(p, film.finale, film.finale + 0.035));
      panel.style.opacity = String(end);
      panel.style.pointerEvents = end > 0.5 ? "auto" : "none";
      panel.style.transform = `translateY(calc(var(--rest, -50%) + ${(1 - end) * 36}px))`;
      // It comes in where the line about scrolling was, once that has gone. The row of chapters stays until the last one is over.
      const [near, over] = chapters ? [last - 0.012, last + 0.02] : [last - 0.06, last - 0.02];
      jump.style.opacity = String(smooth(span(p, leaveTo + 0.005, leaveTo + 0.035)) * (1 - smooth(span(p, near, over))));
      jump.style.visibility = p > leaveTo + 0.005 && p < over ? "visible" : "hidden";
      if (!chapters) return;
      chapters.style.opacity = jump.style.opacity;
      chapters.style.visibility = jump.style.visibility;
      let at = 0;
      fills.forEach((fill, i) => {
        const from = i ? film.steps[i].from - 0.012 : leaveTo;
        if (p >= from) at = i;
        fill.style.transform = `scaleX(${span(p, from, film.steps[i + 1] ? film.steps[i + 1].from - 0.012 : last).toFixed(4)})`;
      });
      if (at === chapter) return;
      fills[chapter]?.closest("button")?.removeAttribute("aria-current");
      fills[at]?.closest("button")?.setAttribute("aria-current", "step");
      chapter = at;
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
      scrolled = scrolled < 0 ? to : scrolled + (to - scrolled) * (1 - Math.exp(-dt * 7));
      if (Math.abs(to - scrolled) < 0.00005) scrolled = to;
      shown = flow.film(scrolled);
      words(shown);
      live.frame(shown, dt);
      if (film.parts) lead.style.transform = live.sheet ?? "";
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
      root.style.cursor = !touching(event) ? "" : film.gsap && shown > film.finale ? "grab" : "pointer";
    };

    /** Whether the pointer is on something in the picture that can be pressed. */
    const touching = (event: PointerEvent) => {
      const box = picture.getBoundingClientRect();
      return Boolean(live?.touches(event.clientX - box.left, event.clientY - box.top));
    };

    const press = (event: PointerEvent) => {
      if (!touching(event)) return;
      event.preventDefault();
      if (!live?.tap) return live?.twirl();
      const box = picture.getBoundingClientRect();
      live.tap(event.clientX - box.left, event.clientY - box.top);
    };

    /** Tells it everything that has been picked. */
    const choose = (made: FilmScene) => {
      const { cut, metal, name, shape } = choice.current;
      made.setCut(cut);
      made.setMetal(metal);
      made.setShape?.(shape);
      made.setName?.(name);
    };

    /** Lays the section out for a picture that stands still, or for one that is played by scrolling. */
    const hold = (still: boolean) => {
      root.classList.toggle(styles.still, still);
      root.dataset.stage = still ? "still" : "moving";
    };

    /** What only some of them use, fetched for those. */
    const dress = async (run: number) => {
      const [{ captions }, { turntable }, { travelTo }] = await Promise.all([import("@/lib/captions"), import("@/lib/turntable"), import("@/lib/travel")]);
      if (run !== runs || !live) return;
      travel.current = travelTo;
      const items = steps.current.filter((el) => el !== null);
      for (const el of items) {
        el.style.opacity = "";
        el.style.transform = "translateY(var(--rest, -50%))";
      }
      lines = captions(items);
      const stopTurning = turntable(root, (event) => shown > film.finale && touching(event), (angle) => live?.steer?.(angle));
      undress = () => {
        stopTurning();
        lines?.dispose();
        lines = null;
        for (const el of items) el.style.transform = "";
      };
    };

    let undress = () => {};
    let stopTaps = () => {};
    let dispose = () => {};
    let runs = 0;
    const start = async () => {
      // Anything still loading when the page is left, or motion is switched off, gives up.
      const run = ++runs;
      const still = isStill();
      hold(still);
      const [Scene, { webglAvailable }] = await Promise.all([loadScene[film.id](), import("@/lib/jewel/stage")]);
      if (run !== runs) return;
      if (!webglAvailable()) {
        hold(true);
        root.classList.add(styles.flat);
        return;
      }
      const made = new Scene(picture, still, (alive) => {
        // Phones can take the graphics from a tab left in the background. Start over when they come back.
        root.classList.remove(styles.ready);
        if (alive) restart();
      });
      choose(made);
      made.around?.(places());
      if (film.parts && !still) made.opening?.(gap());
      await made.warm();
      if (run !== runs) {
        made.dispose();
        return;
      }
      // Something may have been picked while it was warming up.
      choose(made);
      live = made;
      scene.current = made;
      root.classList.add(styles.ready);
      if (still) {
        made.refresh();
      } else {
        watcher.observe(root);
        sizes.observe(picture);
        sizes.observe(panel);
        sizes.observe(under);
        measure();
        window.addEventListener("pointermove", point, { passive: true });
        stopTaps = onTap(root, press);
        if (film.gsap) dress(run);
        wake();
      }
      dispose = () => {
        undress();
        undress = () => {};
        cancelAnimationFrame(frame);
        frame = 0;
        watcher.disconnect();
        sizes.disconnect();
        window.removeEventListener("pointermove", point);
        stopTaps();
        root.style.cursor = "";
        for (const { el } of apart) el.style.transform = "";
        apart = [];
        lead.style.transform = "";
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
      scrolled = shown = -1;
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

  /** Plays through to one part of it, from wherever we are. */
  const visit = (step: Step) => {
    const box = section.current!.getBoundingClientRect();
    const to = window.scrollY + box.top + (box.height - window.innerHeight) * pace(film.pace).page(step.rest ?? step.to - 0.03);
    if (travel.current) travel.current(to);
    else window.scrollTo({ top: to, behavior: "instant" });
  };

  const { end, hero: opens } = film;
  /** The headline can part in front of its last word. */
  const last = shop.motto.lastIndexOf(" ");
  const said = name.trim() || SAMPLE_NAME;
  const fill = (text: string, spoken = false) =>
    text
      .replace("{cut}", spoken ? CUT_LABEL[cut].toLowerCase() : cut)
      .replace("{metal}", spoken ? METAL_LABEL[metal].toLowerCase() : metal)
      .replace("{shape}", spoken ? MOTIF_LABEL[shape].toLowerCase() : shape)
      .replace("{name}", () => (spoken ? said : encodeURIComponent(said)));
  const look = {
    "--long": `${film.length[0] * 100}svh`,
    "--long-phone": `${film.length[1] * 100}svh`,
    // Only fetched where there is no 3D to draw with.
    "--photo": `url("${asset(fill(film.photo ?? "/pieces/{cut}-solitaire-diamond-{metal}-front.webp"))}")`,
  } as CSSProperties;

  return (
    <section ref={section} className={styles.story} data-stage="moving" data-film={film.id} data-turns={film.gsap} data-parts={film.parts ? "" : undefined} aria-label={film.label} style={look}>
      <div className={styles.stage}>
        <div ref={host} className={styles.canvas} />
        <div ref={veil} className={styles.veil} />
        {film.strings && <div ref={brow} className={styles.brow} />}

        <div ref={hero} className={styles.hero}>
          <h1 ref={title} className={styles.title}>
            {opens?.title ?? (
              <>
                <span>{shop.motto.slice(0, last)}</span> <span>{shop.motto.slice(last + 1)}</span>
              </>
            )}
          </h1>
          <div ref={below} className={styles.below}>
            <p className={styles.lede}>
              {opens?.text ?? (
                <>
                  Custom rings, name pendants, fine jewelry and repairs. Sam Alajajian does all of it{" "}
                  <span className={styles.together}>in-house</span>, at his bench in Westland, Michigan.
                </>
              )}
            </p>
            {!opens && (
              <div className={styles.actions}>
                <Link href="/shop" className="button">
                  Shop jewelry
                </Link>
                <TextSam className="button quiet">Text Sam</TextSam>
              </div>
            )}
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
              {step.text && <p>{step.text}</p>}
            </li>
          ))}
        </ol>

        <button ref={skip} type="button" className={styles.skip} onClick={reveal}>
          {film.skip}
        </button>

        {film.steps[0].mark && (
          <nav ref={marks} className={styles.marks} aria-label="Parts of this animation">
            <ol>
              {film.steps.map((step) => (
                <li key={step.mark}>
                  <button type="button" onClick={() => visit(step)}>
                    <span className={styles.track}>
                      <span data-fill="" />
                    </span>
                    <span className={styles.mark}>{step.mark}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}

        {/* Can be tabbed to at any time; doing so brings the end into view. */}
        <div ref={finale} className={styles.finale} onFocus={reveal}>
          <h2>{end.title}</h2>
          {end.text && <p className={styles.said}>{end.text}</p>}
          {end.name && <NameChoice value={name} onChange={setName} />}
          {end.shape && <ShapeChoice className={styles.picker} value={shape} onChange={setShape} />}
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
