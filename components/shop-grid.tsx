"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ViewTransition } from "react";
import { asset } from "@/lib/base";
import { catalog, isMetal, KIND_LABEL, KINDS, type Kind, type Metal } from "@/lib/catalog";
import { MetalPicker } from "./pickers";
import { ProductCard } from "./product-card";
import { SampleNote } from "./sample-note";
import styles from "./shop-grid.module.css";
import { TextSam } from "./text-sam";

/** Marks a change of kind, so the pieces only move about for that and not whenever the page changes. */
const SORT = "sort";
const during = (animation: string) => ({ [SORT]: animation, default: "none" });

const address = (kind: Kind | null, metal: Metal) => {
  const query = new URLSearchParams();
  if (kind) query.set("kind", kind);
  if (metal !== "yellow") query.set("metal", metal);
  const text = query.toString();
  return text ? `/shop?${text}` : "/shop";
};

export function ShopGridFromUrl() {
  const query = useSearchParams();
  const kind = KINDS.find((k) => k === query.get("kind")) ?? null;
  const metal = query.get("metal");
  return <ShopGrid kind={kind} metal={isMetal(metal) ? metal : "yellow"} />;
}

export function ShopGrid({ kind, metal }: { kind: Kind | null; metal: Metal }) {
  const shown = kind ? catalog.filter((p) => p.kind === kind) : catalog;
  return (
    <div className={`wrap ${styles.shop}`}>
      <h1>{kind ? KIND_LABEL[kind] : "Everything"}</h1>
      <div className={styles.bar}>
        <nav aria-label="Kinds of jewelry" className={styles.kinds}>
          <Link href={address(null, metal)} scroll={false} transitionTypes={[SORT]} className="rule" aria-current={kind === null ? "page" : undefined}>
            Everything
          </Link>
          {KINDS.map((k) => (
            <Link key={k} href={address(k, metal)} scroll={false} transitionTypes={[SORT]} className="rule" aria-current={kind === k ? "page" : undefined}>
              {KIND_LABEL[k]}
            </Link>
          ))}
        </nav>
        <MetalPicker
          className={styles.metal}
          value={metal}
          onChange={(m) => window.history.replaceState(null, "", asset(address(kind, m)))}
        />
      </div>
      <SampleNote />
      <ul className={styles.grid}>
        {shown.map((product, i) => (
          <ViewTransition key={product.slug} enter={during("arrive")} exit={during("leave")} update={during("shuffle")} default="none">
            <li>
              <ProductCard product={product} metal={metal} priority={i < 4} sizes="(max-width: 760px) 50vw, (max-width: 1200px) 33vw, 25vw" />
            </li>
          </ViewTransition>
        ))}
        <ViewTransition key="own" update={during("shuffle")} default="none">
          <li>
            <Link href="/custom" className="facet-tile">
              <span>Design your own</span>
            </Link>
          </li>
        </ViewTransition>
      </ul>
      <p className={styles.ask}>
        Don’t see it? <TextSam message="Hi Sam, I’m looking for something I didn’t see on the site.">Text Sam what you have in mind</TextSam>.
      </p>
    </div>
  );
}
