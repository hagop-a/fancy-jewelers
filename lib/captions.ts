import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(SplitText);

/**
 * Captions that come in a line at a time, each line rising out of the page, and go the same way. One is on the page at a time.
 * They play at their own speed once they are due, so stopping halfway down the page never leaves half a sentence. The rest can't be
 * seen, but they are never hidden from a screen reader, which reads all of them in order.
 */
export function captions(items: readonly HTMLElement[]) {
  let now = -1;
  const all = items.map((item, i) => {
    const caption = { item, lines: [] as Element[], split: null as SplitText | null };
    gsap.set(item, { opacity: 0 });
    caption.split = SplitText.create(Array.from(item.children), {
      type: "lines",
      mask: "lines",
      // The words stay in order in the page, so there is nothing to explain to a screen reader.
      aria: "none",
      // Splits them again when the typeface arrives, or the page changes width.
      autoSplit: true,
      onSplit: ({ lines, masks }) => {
        caption.lines = lines;
        // The tails of letters hang below their line, and have to fit through the gap.
        gsap.set(masks, { paddingBottom: "0.14em", marginBottom: "-0.14em" });
        gsap.set(lines, { yPercent: i === now ? 0 : 120 });
      },
    });
    return caption;
  });

  /** Brings in one of them, or none. `on` is whether the page is going forward. */
  const show = (next: number, on: boolean) => {
    if (next === now) return;
    const way = on ? 1 : -1;
    const last = all[now], coming = all[next];
    now = next;
    if (last) {
      gsap.killTweensOf([last.item, ...last.lines]);
      gsap.to(last.lines, { yPercent: -120 * way, duration: 0.34, ease: "power2.in", stagger: 0.03 * way });
      // It is gone before the next one starts to show.
      gsap.to(last.item, { opacity: 0, duration: 0.2, delay: 0.1 });
    }
    if (coming) {
      gsap.killTweensOf([coming.item, ...coming.lines]);
      gsap.set(coming.item, { opacity: 1 });
      gsap.fromTo(coming.lines, { yPercent: 120 * way }, { yPercent: 0, duration: 0.85, ease: "power3.out", stagger: 0.075 * way, delay: last ? 0.3 : 0 });
    }
  };

  const dispose = () => {
    for (const { item, lines, split } of all) {
      gsap.killTweensOf([item, ...lines]);
      split?.revert();
      gsap.set(item, { clearProps: "opacity" });
    }
  };

  return { show, dispose };
}

export type Captions = ReturnType<typeof captions>;
