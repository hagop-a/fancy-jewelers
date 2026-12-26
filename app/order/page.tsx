import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { NotFinished, OrderDone, OrderFromHere } from "@/components/order-done";
import { FILES_ONLY } from "@/lib/base";
import { links } from "@/lib/server/links";
import { settle } from "@/lib/server/payments";
import type { Placed } from "@/lib/order";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

export default function OrderPage({ searchParams }: PageProps<"/order">) {
  return (
    <main id="main">
      <Suspense fallback={<div style={{ minHeight: "100svh" }} aria-busy="true" />}>
        <Order searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Order({ searchParams }: Pick<PageProps<"/order">, "searchParams">) {
  if (FILES_ONLY) return <OrderFromHere />;
  const { session_id: id } = await searchParams;
  // Orders paid at the counter never went to Stripe; the browser that placed one remembers it.
  if (id === undefined) return <OrderFromHere />;
  if (typeof id !== "string" || !/^cs_[A-Za-z0-9_]{8,200}$/.test(id) || !links.stripe()) return <NotFinished />;
  await connection();
  let placed: Placed | null;
  try {
    placed = await settle(id);
  } catch (error) {
    console.error(`Couldn’t look up ${id}:`, error);
    return <NotFinished unsure />;
  }
  return placed ? <OrderDone placed={placed} /> : <NotFinished />;
}
