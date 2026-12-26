/**
 * For the copy on GitHub Pages, which is only files: nothing there can take payments or send email,
 * and it lives in a folder of somebody else's address. Both are set in .github/workflows/pages.yml,
 * and neither is set anywhere else.
 */
export const FILES_ONLY = process.env.NEXT_PUBLIC_FILES_ONLY === "1";
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** The address of a file in public/. Next.js adds the folder to links by itself, but not to these. */
export const asset = (path: string) => (path.startsWith("/") ? `${BASE}${path}` : path);
