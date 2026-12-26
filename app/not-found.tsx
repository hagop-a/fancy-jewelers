import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main
      id="main"
      className="wrap"
      style={{ minHeight: "82svh", display: "grid", alignContent: "center", justifyItems: "start", gap: 24, paddingTop: "var(--header)" }}
    >
      <h1 style={{ fontSize: "clamp(40px, 6vw, 92px)" }}>That page isn’t in the case.</h1>
      <p style={{ fontSize: 19 }}>The link may be old, or the piece may have been sold.</p>
      <Link href="/shop" className="button">
        See everything
      </Link>
    </main>
  );
}
