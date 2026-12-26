/**
 * Photographs every catalog piece in every metal, into public/pieces, and makes the
 * picture that shows when a link to the piece is shared, into public/share.
 *
 *   npm run dev            in one terminal
 *   npm run pieces         in another; add slugs to redo only those
 *
 * Needs Google Chrome. Set CHROME to its path if it is somewhere unusual, and
 * STUDIO to the dev server's address if it is not http://localhost:3000.
 */
import { mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import sharp from "sharp";

const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const studio = process.env.STUDIO ?? "http://localhost:3000";
const only = process.argv.slice(2);
const out = new URL("../public/pieces/", import.meta.url);
const share = new URL("../public/share/", import.meta.url);

await mkdir(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: chrome,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])],
});
const openStudio = async () => {
  const page = await browser.newPage();
  await page.setViewport({ width: 900, height: 900, deviceScaleFactor: 2 });
  await page.goto(`${studio}/studio`);
  await page.waitForFunction("window.photograph && window.benchPieces", { timeout: 30_000, polling: 200 });
  return page;
};
try {
  const first = await openStudio();
  const pieces = (await first.evaluate("window.benchPieces")).filter(({ piece }) => !only.length || only.includes(piece));
  const queue = pieces.flatMap((piece) =>
    ["yellow", "white", "rose"].flatMap((metal) => ["front", "side"].map((view) => ({ ...piece, metal, view }))),
  );
  const total = queue.length;
  // A few tabs share the work; more than that and they only fight over the graphics card.
  const pages = [first, ...(await Promise.all([openStudio(), openStudio()]))];
  await Promise.all(
    pages.map(async (page) => {
      for (let shot = queue.shift(); shot; shot = queue.shift()) {
        const url = await page.evaluate((s) => window.photograph(s), shot);
        await sharp(Buffer.from(url.split(",")[1], "base64"))
          .resize(1000, 1000)
          .webp({ quality: 82, alphaQuality: 90, effort: 4 })
          .toFile(fileURLToPath(new URL(`${shot.file}-${shot.metal}-${shot.view}.webp`, out)));
      }
    }),
  );
  console.log(`${total} pictures in public/pieces`);

  // Messages and social apps want a wide JPEG with a background of its own.
  await mkdir(share, { recursive: true });
  const fronts = (await readdir(out)).filter((file) => /^(?!.*-diamond-yellow).*-yellow-front\.webp$/.test(file));
  for (const file of fronts) {
    const slug = file.replace("-yellow-front.webp", "");
    if (only.length && !only.includes(slug)) continue;
    const piece = await sharp(fileURLToPath(new URL(file, out))).resize(630, 630).toBuffer();
    await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#ebeded" } })
      .composite([{ input: piece, left: 285, top: 0 }])
      .jpeg({ quality: 86, mozjpeg: true })
      .toFile(fileURLToPath(new URL(`${slug}.jpg`, share)));
  }
  console.log(`${fronts.length} sharing pictures in public/share`);
} finally {
  await browser.close();
}
