import type { Metadata } from "next";
import { Bag } from "@/components/bag";

export const metadata: Metadata = { title: "Your bag" };

export default function BagPage() {
  return (
    <main id="main">
      <Bag />
    </main>
  );
}
