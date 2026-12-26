import type { Metadata } from "next";
import { CustomStudio } from "@/components/custom/custom-studio";

export const metadata: Metadata = {
  title: "Customize your own piece",
  description:
    "Describe a ring, a pendant or a pair of earrings, draw it, or upload a picture. See it in gold, then send it to Sam in Westland for a price.",
};

export default function CustomPage() {
  return (
    <main id="main">
      <CustomStudio heading="h1" fromLink />
    </main>
  );
}
