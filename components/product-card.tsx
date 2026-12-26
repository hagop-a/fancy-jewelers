import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import { METAL_LABEL, money, picture, type Metal, type Product } from "@/lib/catalog";
import styles from "./product-card.module.css";

export function ProductCard({
  product,
  metal = "yellow",
  sizes = "(max-width: 760px) 50vw, 25vw",
  className = "",
  priority = false,
}: {
  product: Product;
  metal?: Metal;
  sizes?: string;
  className?: string;
  priority?: boolean;
}) {
  const href = metal === "yellow" ? `/shop/${product.slug}` : `/shop/${product.slug}?metal=${metal}`;
  return (
    // Fetched in full ahead of the click, so the picture can grow straight into the page.
    <Link href={href} prefetch className={`${styles.card} ${className}`}>
      <ViewTransition name={`piece-${product.slug}`} share="piece" default="none">
        <span className={styles.tile}>
          {/* The same element for every metal, so the last photo stays up until the next one has loaded. */}
          <Image
            src={picture(product, metal)}
            alt={`${product.name} in ${METAL_LABEL[metal].toLowerCase()}`}
            fill
            sizes={sizes}
            loading={priority ? "eager" : "lazy"}
          />
          {!product.photo && (
            <Image
              src={picture(product, metal, "side")}
              alt=""
              fill
              sizes={sizes}
              loading="lazy"
              className={styles.other}
            />
          )}
        </span>
      </ViewTransition>
      <span className={styles.name}>{product.name}</span>
      <span className={styles.price}>
        {product.personal === "name" ? "From " : ""}
        {money(product.price)}
      </span>
    </Link>
  );
}
