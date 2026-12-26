import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PracticePayment } from "@/components/order-done";
import { cardMode } from "@/lib/server/payments";

export const metadata: Metadata = { title: "Practice payment", robots: { index: false } };

/** Stands in for Stripe's payment page until there is an account to connect. */
export default function PracticePage() {
  return (
    <main id="main">
      <Suspense fallback={<div style={{ minHeight: "100svh" }} aria-busy="true" />}>
        <Ready />
      </Suspense>
    </main>
  );
}

async function Ready() {
  await connection();
  if (cardMode().mode !== "practice") redirect("/checkout");
  return <PracticePayment />;
}
