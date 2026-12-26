import "server-only";
import { siteUrl } from "./links";

/** A reason to turn a request away that is safe to show whoever sent it. */
export class Refused extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const WINDOW = 10 * 60_000;
const recent = new Map<string, number[]>();

/**
 * Counts one more use of `key` and says whether that is still within `most` for the
 * last ten minutes. Each running copy of the server keeps its own count, which is
 * plenty to stop someone hammering a form.
 */
export function within(key: string, most: number): boolean {
  const now = Date.now();
  const times = (recent.get(key) ?? []).filter((t) => now - t < WINDOW);
  const allowed = times.length < most;
  if (allowed) times.push(now);
  recent.set(key, times);
  if (recent.size > 5000) {
    for (const [other, last] of recent) if (now - (last[last.length - 1] ?? 0) >= WINDOW) recent.delete(other);
  }
  return allowed;
}

/** Browsers always say which site a form was sent from. Only this one's own pages may use its forms. */
function fromHere(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return Boolean(origin && host) && new URL(origin!).host === host;
  } catch {
    return false;
  }
}

async function contents(request: Request, most: number): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("content-length")) > most) throw new Refused(413, "That is too large to send.");
  const reader = request.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) {
      await reader.cancel();
      throw new Refused(413, "That is too large to send.");
    }
    parts.push(value);
  }
  try {
    const body: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // Handled the same as anything else that isn't a form.
  }
  throw new Refused(400, "That didn’t arrive in one piece. Try again.");
}

type Limits = {
  name: string;
  /** Most bytes it may hold. */
  size: number;
  /** How many one visitor may send in ten minutes, and how many everyone may together. */
  each: number;
  all: number;
};

/**
 * Wraps what a form does with the checks every form needs. `origin` is the address
 * to use in links: the configured one, or the one the visitor is on.
 */
export const form =
  (limits: Limits, run: (body: Record<string, unknown>, origin: string) => Promise<object>) =>
  async (request: Request): Promise<Response> => {
    try {
      if (!fromHere(request)) throw new Refused(403, "This form only works from the shop’s own site.");
      const visitor = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
      if (!within(`${limits.name} ${visitor}`, limits.each) || !within(limits.name, limits.all)) {
        throw new Refused(429, "That’s a lot in a short time. Wait a few minutes, then try again.");
      }
      const body = await contents(request, limits.size);
      return Response.json(await run(body, siteUrl() ?? request.headers.get("origin")!));
    } catch (error) {
      if (error instanceof Refused) return Response.json({ error: error.message }, { status: error.status });
      console.error(`${limits.name} failed:`, error);
      return Response.json({ error: "Something went wrong on our side." }, { status: 500 });
    }
  };

/** A plain object from inside a form, or an empty one if it isn't there. */
export const inside = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
