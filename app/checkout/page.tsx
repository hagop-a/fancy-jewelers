import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Checkout } from "@/components/checkout";
import { FILES_ONLY } from "@/lib/base";
import { cardMode } from "@/lib/server/payments";

export const metadata: Metadata = { title: "Check out", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <main id="main">
      <Suspense fallback={<div style={{ minHeight: "100svh" }} aria-busy="true" />}>
        <Ready />
      </Suspense>
    </main>
  );
}

/** How cards can be taken is looked up on each visit, so adding a key needs no rebuild. */
async function Ready() {
  if (FILES_ONLY) return <Checkout card={null} />;
  await connection();
  return <Checkout card={cardMode().mode} />;
}
