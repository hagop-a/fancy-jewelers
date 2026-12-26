"use client";

import Image from "next/image";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { orderMessage, setQuantity, useBag } from "@/lib/bag";
import { CATALOG_IS_SAMPLE, findProduct, picture } from "@/lib/catalog";
import { cents, describeItem, eachOf, keyOf, linkTo, MOST, totalsFor } from "@/lib/order";
import { directionsHref, shop } from "@/lib/shop";
import styles from "./bag.module.css";
import { SampleNote } from "./sample-note";
import { TextSam } from "./text-sam";

const never = () => () => {};
/** The bag lives in the browser, so hold off on calling it empty until it has been read. */
export const useBagReady = () => useSyncExternalStore(never, () => true, () => false);

export function EmptyBag() {
  return (
    <div className={`wrap ${styles.bag}`}>
      <h1>Your bag is empty.</h1>
      <p className={styles.empty}>Everything in the case can be picked up at the store in {shop.address.city}.</p>
      <Link href="/shop" className="button">
        Shop jewelry
      </Link>
    </div>
  );
}

export function Bag() {
  const items = useBag();
  const ready = useBagReady();

  if (!ready) return <div className={`wrap ${styles.bag}`} aria-busy="true" />;
  if (!items.length) return <EmptyBag />;

  return (
    <div className={`wrap ${styles.bag}`}>
      <h1>Your bag</h1>
      <SampleNote />
      <div className={styles.layout}>
        <ul className={styles.items}>
          {items.map((item) => {
            const product = findProduct(item.slug);
            if (!product) return null;
            const change = (quantity: number) => setQuantity(item, quantity);
            return (
              <li key={keyOf(item)}>
                <Link href={linkTo(item)} className={styles.picture} tabIndex={-1} aria-hidden="true">
                  <Image src={picture(product, item.metal, "front", item.band)} alt="" fill sizes="160px" />
                </Link>
                <div className={styles.words}>
                  <Link href={linkTo(item)}>{product.name}</Link>
                  <p>{describeItem(item)}</p>
                  <div className={styles.quantity}>
                    <button type="button" onClick={() => change(item.quantity - 1)} aria-label={`One fewer ${product.name}`}>
                      −
                    </button>
                    <span aria-live="polite">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => change(item.quantity + 1)}
                      disabled={item.quantity >= MOST}
                      aria-label={`One more ${product.name}`}
                    >
                      +
                    </button>
                    <button type="button" className={styles.remove} onClick={() => change(0)} aria-label={`Remove ${product.name}`}>
                      Remove
                    </button>
                  </div>
                </div>
                <p className={styles.price}>{cents(eachOf(item) * item.quantity)}</p>
              </li>
            );
          })}
        </ul>

        <aside className={styles.order} aria-label="Order">
          <p className={styles.total}>
            <span>Subtotal</span>
            <span>{cents(totalsFor(items).subtotal)}</span>
          </p>
          <p className={styles.fine}>
            {CATALOG_IS_SAMPLE ? "Sample prices. " : ""}Tax and shipping are worked out at checkout. Pickup in {shop.address.city} is free.
          </p>
          <Link href="/checkout" className="button">
            Check out
          </Link>
          <TextSam message={orderMessage(items)} className="button quiet">
            Text this order to Sam
          </TextSam>
          <dl>
            <div>
              <dt>Call</dt>
              <dd>
                <a href={shop.call.href}>{shop.call.label}</a>
              </dd>
            </div>
            <div>
              <dt>Pick up</dt>
              <dd>
                <a href={directionsHref}>
                  {shop.address.street}, {shop.address.city}
                </a>
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
