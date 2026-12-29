import type { Metadata } from "next";
import { ShopDrawing } from "@/components/bench-drawings";
import { TextSam } from "@/components/text-sam";
import { directionsHref, reviewsHref, shop } from "@/lib/shop";
import styles from "./visit.module.css";

const { street, city, state, zip } = shop.address;

export const metadata: Metadata = {
  title: "Visit",
  description: `${shop.name} is at ${street} in ${city}, Michigan. Call ${shop.call.label} or text Sam before you come.`,
};

export default function VisitPage() {
  return (
    <main id="main" className={`wrap ${styles.visit}`}>
      <div className={styles.top}>
        <h1>Come see Sam.</h1>
        <ShopDrawing className={styles.shop} />
      </div>
      <div className={styles.details}>
        <div>
          <a href={directionsHref} className={styles.address}>
            {street}
            <br />
            {city}, {state} {zip}
          </a>
          <div className={styles.go}>
            <a href={directionsHref} className="button">
              Get directions
            </a>
            <a href={shop.call.href} className="button quiet">
              Call the shop
            </a>
          </div>
        </div>
        <dl>
          <div>
            <dt>Hours</dt>
            <dd>Call or text before you come</dd>
          </div>
          <div>
            <dt>Text</dt>
            <dd>
              <TextSam>{shop.text.label}</TextSam>
            </dd>
          </div>
          <div>
            <dt>Call</dt>
            <dd>
              <a href={shop.call.href}>{shop.call.label}</a>
            </dd>
          </div>
          <div>
            <dt>Instagram</dt>
            <dd>
              <a href={shop.instagram.href}>{shop.instagram.label}</a>
            </dd>
          </div>
          <div>
            <dt>Google</dt>
            <dd>
              <a href={reviewsHref}>
                {shop.google.rating} stars from {shop.google.reviews} reviews
              </a>
            </dd>
          </div>
        </dl>
      </div>
    </main>
  );
}
