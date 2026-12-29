import type { Metadata } from "next";
import Link from "next/link";
import { IdeaDrawing, RepairDrawing, SizeDrawing } from "@/components/bench-drawings";
import { TextSam } from "@/components/text-sam";
import { directionsHref, shop } from "@/lib/shop";
import styles from "./repairs.module.css";

export const metadata: Metadata = {
  title: "Repairs",
  description:
    "Sam Alajajian does all types of jewelry repairs in-house in Westland, Michigan. Most take 10 to 20 minutes. Text him a photo, or bring the piece by.",
};

export default function RepairsPage() {
  return (
    <main id="main" className={`wrap ${styles.bench}`}>
      <h1>Everything happens at Sam’s bench.</h1>
      <div className={styles.jobs}>
        <section>
          <RepairDrawing />
          <h2>Bring in something broken</h2>
          <p>
            Sam does all types of repairs, in-house. Bring the piece by and he’ll look at it with you and tell you what it
            needs. Most repairs take Sam 10–20 minutes, since all his services are in-house and not outsourced.
          </p>
          <p className={styles.ways}>
            <TextSam message="Hi Sam, can you fix this? I’m attaching a photo." className="link">
              Text Sam a photo
            </TextSam>
            <a href={shop.call.href} className="link">
              Call {shop.call.label}
            </a>
          </p>
        </section>
        <section>
          <IdeaDrawing />
          <h2>Bring in an idea</h2>
          <p>
            A sketch, a screenshot or a sentence is enough to start. He designs it, laser cuts it, builds it and polishes it
            himself.
          </p>
          <p className={styles.ways}>
            <Link href="/custom" className="link">
              Try it out here
            </Link>
          </p>
        </section>
        <section>
          <SizeDrawing />
          <h2>Pick it up in person</h2>
          <p>
            Order here and collect it at the store, where you can try it on and check the size before you
            take it home.
          </p>
          <p className={styles.ways}>
            <a href={directionsHref} className="link">
              Get directions
            </a>
          </p>
        </section>
      </div>
    </main>
  );
}
