import { isStill } from "./motion";

/** How wide the piece is when it lands, about the size of the number on the bag. */
const LANDED = 30;

/**
 * Sends a piece into the bag in the header. It lifts off from where it is showing,
 * or from the button if that has scrolled away. `picture` should have no background.
 */
export function flyToBag(picture: string, stage: Element | null, button: Element) {
  const bag = document.querySelector("[data-bag]");
  if (!bag || isStill()) return;
  const to = bag.getBoundingClientRect();
  const shown = stage?.getBoundingClientRect();
  const inView = shown ? Math.min(shown.bottom, window.innerHeight) - Math.max(shown.top, 0) : 0;
  const whole = Boolean(shown && inView > shown.height * 0.5);
  const from = whole ? shown! : button.getBoundingClientRect();
  const size = whole ? Math.min(from.width, from.height) : 110;

  // One box goes sideways and the picture in it goes up. On different curves, that makes a throw instead of a straight line.
  const box = document.createElement("div");
  box.style.cssText = `position: fixed; z-index: 20; pointer-events: none; width: ${size}px; height: ${size}px;
    left: ${from.left + (from.width - size) / 2}px; top: ${from.top + (from.height - size) / 2}px`;
  const image = new Image(size, size);
  image.src = picture;
  image.alt = "";
  image.style.objectFit = "contain";
  box.append(image);
  document.body.append(box);

  const across = to.left + to.width / 2 - from.left - from.width / 2;
  const up = to.top + to.height / 2 - from.top - from.height / 2;
  const time = { duration: 820, fill: "forwards" } as const;
  box.animate({ translate: ["0px 0px", `${across}px 0px`] }, { ...time, easing: "cubic-bezier(0.6, 0, 0.7, 0.75)" });
  image.animate({ translate: ["0px 0px", `0px ${up}px`] }, { ...time, easing: "cubic-bezier(0.35, 0, 0.3, 1)" });
  image.animate({ scale: [1, LANDED / size] }, { ...time, easing: "cubic-bezier(0.3, 0, 0.35, 1)" });
  const fade = image.animate({ opacity: whole ? [1, 1, 0] : [0, 1, 1, 0], offset: whole ? [0, 0.88, 1] : [0, 0.12, 0.88, 1] }, time);
  const land = () => {
    box.remove();
    bag.animate({ scale: [1, 1.35, 1] }, { duration: 380, easing: "ease-out" });
  };
  fade.finished.then(land, land);
}
