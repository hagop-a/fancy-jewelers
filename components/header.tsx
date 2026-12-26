"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bagCount, useBag } from "@/lib/bag";
import { shop, textHref } from "@/lib/shop";
import styles from "./header.module.css";
import { Wordmark } from "./wordmark";

const LINKS = [
  { href: "/shop", label: "Shop" },
  { href: "/custom", label: "Customize" },
  { href: "/#bench", label: "Repairs" },
  { href: "/#story", label: "Our story" },
  { href: "/#visit", label: "Visit" },
];

export function Header() {
  const count = bagCount(useBag());
  const path = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const [clear, setClear] = useState(false);

  // Stay see-through while the animation plays underneath. Where it stands still the words
  // scroll instead, so there it is only clear at the very top.
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const stage = document.querySelector<HTMLElement>("[data-stage]");
      const box = stage?.getBoundingClientRect();
      setClear(Boolean(box && box.height > 0 && box.bottom > 80 && (stage?.dataset.stage !== "still" || window.scrollY < 8)));
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    queue();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [path]);

  const close = () => menu.current?.close();

  return (
    <header className={`${styles.header} ${clear ? styles.clear : ""}`}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <Link href="/" className={styles.home} aria-label={`${shop.name}, home`}>
        <Wordmark />
      </Link>
      <nav className={styles.nav} aria-label="Main">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className="rule" aria-current={path === link.href ? "page" : undefined}>
            {link.label}
          </Link>
        ))}
      </nav>
      <div className={styles.tools}>
        <Link href="/bag" className={styles.bag}>
          Bag{" "}
          <span key={count} className={styles.count} data-bag data-empty={count === 0 || undefined}>
            {count}
          </span>{" "}
          <span className="visually-hidden">{count === 1 ? "item" : "items"}</span>
        </Link>
        <button type="button" className={styles.open} onClick={() => menu.current?.showModal()} aria-haspopup="dialog">
          Menu
        </button>
      </div>

      <dialog ref={menu} className={styles.menu} aria-label="Menu" onClick={(e) => e.target === e.currentTarget && close()}>
        <div className={styles.sheet}>
          <div className={styles.top}>
            <Wordmark />
            <button type="button" onClick={close}>
              Close
            </button>
          </div>
          <nav aria-label="Menu">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} onClick={close}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div className={styles.reach}>
            <a href={textHref()} className="button">
              Text Sam
            </a>
            <a href={shop.call.href} className="button quiet">
              Call the shop
            </a>
          </div>
        </div>
      </dialog>
    </header>
  );
}
