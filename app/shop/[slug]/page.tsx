import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductCard } from "@/components/product-card";
import { ProductDetail, ProductDetailFromUrl } from "@/components/product-detail";
import styles from "@/components/product-detail.module.css";
import { asset } from "@/lib/base";
import { catalog, CATALOG_IS_SAMPLE, findProduct, KIND_LABEL } from "@/lib/catalog";
import { siteUrl } from "@/lib/server/links";
import { shop } from "@/lib/shop";

/** Every product is built ahead of time. An address that is not a product gets a real 404. */
export const ensureStatic = "navigation";
export const generateStaticParams = () => catalog.map(({ slug }) => ({ slug }));

type Props = PageProps<"/shop/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = findProduct((await params).slug);
  if (!product) return { title: "Not found" };
  return {
    title: product.name,
    description: product.description,
    // What shows when the link is sent to somebody.
    openGraph: {
      title: product.name,
      description: product.description,
      images: [{ url: asset(`/share/${product.slug}.jpg`), width: 1200, height: 630, alt: `${product.name} in yellow gold` }],
    },
    twitter: { card: "summary_large_image" },
    // Keep placeholder prices out of search results.
    robots: CATALOG_IS_SAMPLE ? { index: false } : undefined,
  };
}

export default function ProductPage({ params }: Props) {
  return (
    <main id="main">
      <Suspense
        fallback={
          <div className={styles.product} aria-busy="true">
            <div className={styles.stage} />
          </div>
        }
      >
        <Product params={params} />
      </Suspense>
    </main>
  );
}

async function Product({ params }: Pick<Props, "params">) {
  const product = findProduct((await params).slug);
  if (!product) notFound();

  const sameKind = catalog.filter((p) => p.kind === product.kind && p.slug !== product.slug);
  const others = catalog.filter((p) => p.kind !== product.kind);
  const more = [...sameKind, ...others].slice(0, 4);

  const site = siteUrl();
  // Lets search engines show the price and that it can be picked up. Left out while the prices are placeholders.
  const listing = !CATALOG_IS_SAMPLE && {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: site ? `${site}/share/${product.slug}.jpg` : undefined,
    brand: { "@type": "Brand", name: shop.name },
    offers: {
      "@type": "Offer",
      price: product.price,
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: site ? `${site}/shop/${product.slug}` : undefined,
    },
  };

  return (
    <>
      {listing && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listing).replace(/</g, "\\u003c") }} />}
      <Suspense fallback={<ProductDetail product={product} />}>
        <ProductDetailFromUrl product={product} />
      </Suspense>
      <section className={`wrap ${styles.more}`} aria-labelledby="more-title">
        <h2 id="more-title">{sameKind.length >= 3 ? `More ${KIND_LABEL[product.kind].toLowerCase()}` : "More from the case"}</h2>
        <ul>
          {more.map((p) => (
            <li key={p.slug}>
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
