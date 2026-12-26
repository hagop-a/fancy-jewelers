/**
 * Takes out what can't run on GitHub Pages, just before it is built there. It deletes files, so it
 * refuses to run anywhere but on GitHub. To try it by hand, use a spare copy of the project and set CI=true.
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";

if (process.env.CI !== "true") {
  console.error("This deletes parts of the site, and is only meant for GitHub. See the top of the file.");
  process.exit(1);
}
for (const path of ["app/api", "app/setup", "app/studio", "app/checkout/practice", "app/robots.ts", "app/sitemap.ts"]) {
  rmSync(path, { recursive: true, force: true });
}
// The same promise, in the words a build without a server understands.
for (const path of ["app/shop/[slug]/page.tsx", "app/animations/[id]/page.tsx"]) {
  const before = readFileSync(path, "utf8");
  const after = before.replace('export const ensureStatic = "navigation";', "export const dynamicParams = false;");
  if (after === before) throw new Error(`${path} has changed. Check that scripts/files-only.mjs still fits.`);
  writeFileSync(path, after);
}
