import Link from "next/link";
import { KIND_LABEL, KINDS } from "@/lib/catalog";
import { directionsHref, shop } from "@/lib/shop";
import styles from "./footer.module.css";
import { MotionSwitch } from "./motion-switch";
import { TextSam } from "./text-sam";
import { Wordmark } from "./wordmark";

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.lead}>
        <Wordmark large />
        <p>{shop.motto}</p>
        <MotionSwitch className={styles.motion} />
      </div>
      <nav aria-labelledby="footer-shop">
        <h2 id="footer-shop">Shop</h2>
        {KINDS.map((kind) => (
          <Link key={kind} href={`/shop?kind=${kind}`}>
            {KIND_LABEL[kind]}
          </Link>
        ))}
      </nav>
      <nav aria-labelledby="footer-about">
        <h2 id="footer-about">The shop</h2>
        <Link href="/shop/name-pendant">Name pendants</Link>
        <Link href="/custom">Customize a piece</Link>
        <Link href="/repairs">Repairs</Link>
        <Link href="/story">Our story</Link>
        <Link href="/visit">Visit</Link>
        <a href={shop.instagram.href}>Instagram</a>
      </nav>
      <address>
        <h2>Find us</h2>
        <a href={directionsHref}>
          {shop.address.street}
          <br />
          {shop.address.city}, {shop.address.state} {shop.address.zip}
        </a>
        <TextSam>Text {shop.text.label}</TextSam>
        <a href={shop.call.href}>Call {shop.call.label}</a>
      </address>
    </footer>
  );
}
