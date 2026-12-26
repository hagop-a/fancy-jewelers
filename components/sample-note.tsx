import { CATALOG_IS_SAMPLE } from "@/lib/catalog";

/** Shown until lib/catalog.ts holds real stock, so nobody mistakes a placeholder for an offer. */
export function SampleNote({ className }: { className?: string }) {
  if (!CATALOG_IS_SAMPLE) return null;
  return (
    <p className={className} style={{ marginTop: 18, color: "var(--soft)" }}>
      These are sample pieces and prices until the shop adds its own.
    </p>
  );
}
