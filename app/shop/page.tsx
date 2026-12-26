import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopGrid, ShopGridFromUrl } from "@/components/shop-grid";
import { CATALOG_IS_SAMPLE } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Shop",
  description: "Rings, name pendants, chains, bracelets and earrings. Choose here, pick up in Westland, Michigan.",
  // Keep placeholder prices out of search results.
  robots: CATALOG_IS_SAMPLE ? { index: false } : undefined,
};

export default function ShopPage() {
  return (
    <main id="main">
      <Suspense fallback={<ShopGrid kind={null} metal="yellow" />}>
        <ShopGridFromUrl />
      </Suspense>
    </main>
  );
}
