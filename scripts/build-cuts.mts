/**
 * Draws public/cuts.svg, one symbol per diamond cut, from the same facets the 3D
 * stones use. Run with `npm run cuts` after changing lib/jewel/cuts.ts.
 */
import { writeFileSync } from "node:fs";
import { CUTS, facetDiagram } from "../lib/jewel/cuts.ts";

const symbols = CUTS.map((cut) => {
  const { paths, halfLength } = facetDiagram(cut);
  const w = 1.05;
  const h = halfLength + 0.05;
  const drawn = paths.map((d) => `<path d="${d}" pathLength="1"/>`).join("");
  return `<symbol id="${cut}" viewBox="${-w} ${-h} ${w * 2} ${h * 2}">${drawn}</symbol>`;
});
writeFileSync(
  new URL("../public/cuts.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linejoin="round">${symbols.join("\n")}</svg>\n`,
);
console.log(`public/cuts.svg: ${CUTS.length} cuts`);
