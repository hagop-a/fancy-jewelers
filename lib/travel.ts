import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";

gsap.registerPlugin(ScrollToPlugin);

/**
 * Scrolls the page to a place on it at a pace that lets what is on the way play, however far that is. Scrolling by hand, or pressing
 * something else, takes over at once.
 */
export function travelTo(top: number) {
  const page = document.documentElement;
  const far = Math.abs(top - window.scrollY) / window.innerHeight;
  // The page has smooth scrolling of its own, which would fight with this.
  const over = () => (page.style.scrollBehavior = "");
  gsap.killTweensOf(window);
  page.style.scrollBehavior = "auto";
  gsap.to(window, {
    scrollTo: { y: top, autoKill: true, onAutoKill: over },
    duration: gsap.utils.clamp(0.7, 3.4, 0.55 + far * 0.75),
    ease: "sine.inOut",
    onComplete: over,
    onInterrupt: over,
  });
}
