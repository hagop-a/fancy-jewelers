import Link from "next/link";
import { findProduct, type Product } from "@/lib/catalog";
import { ProductCard } from "./product-card";
import { SampleNote } from "./sample-note";
import styles from "./you-might-like.module.css";

/** Three pieces, so that with the last tile they fill a row on a computer and a square on a phone. */
const PICKS = ["oval-solitaire", "diamond-studs", "gold-bar"].map(findProduct).filter((p): p is Product => Boolean(p));

/** Home page section: a taste of the shop, and the way in. */
export function YouMightLike() {
  return (
    <section className={`wrap ${styles.picks}`} aria-labelledby="picks-title">
      <h2 id="picks-title">You might like</h2>
      <SampleNote />
      <div className={styles.grid}>
        {PICKS.map((product) => (
          <ProductCard key={product.slug} product={product} sizes="(max-width: 860px) 50vw, 25vw" />
        ))}
        <Link href="/shop" className="facet-tile">
          <span>See everything</span>
        </Link>
      </div>
    </section>
  );
}
