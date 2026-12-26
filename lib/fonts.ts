import { Alfa_Slab_One, Grand_Hotel } from "next/font/google";
import { SAMPLE_NAME } from "./jewel/names";

/** Lettering for name pendants and initials. Only fetched when a pendant is drawn. */
const script = Grand_Hotel({ weight: "400", subsets: ["latin", "latin-ext"], preload: false });
const block = Alfa_Slab_One({ weight: "400", subsets: ["latin", "latin-ext"], preload: false });

export const lettering = { script: script.style.fontFamily, block: block.style.fontFamily };

/** Canvas text silently falls back if a font is not loaded yet, so wait for it. If it never comes, the fallback will do. */
export async function loadLettering(text = SAMPLE_NAME) {
  await Promise.allSettled(
    Object.values(lettering).map((family) => document.fonts.load(`400 100px ${family}`, text || SAMPLE_NAME)),
  );
}
