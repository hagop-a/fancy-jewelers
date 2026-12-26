"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useId, useRef, useState, ViewTransition } from "react";
import { addToBag } from "@/lib/bag";
import { CATALOG_IS_SAMPLE, isMetal, METAL_LABEL, money, picture, priceOf, RING_SIZE, type Metal, type Product } from "@/lib/catalog";
import { flyToBag } from "@/lib/fly";
import { cleanName, SAMPLE_LETTER, SAMPLE_NAME, type Band } from "@/lib/jewel/names";
import { checkItem, describeItem } from "@/lib/order";
import { selling, shop } from "@/lib/shop";
import { DesignChoices, Entry, type NameDesign } from "./name-fields";
import { MetalPicker } from "./pickers";
import { PieceViewer, type PieceHandle } from "./piece-viewer";
import styles from "./product-detail.module.css";
import { RingSizer } from "./ring-sizer";
import { SampleNote } from "./sample-note";
import { Segments } from "./segments";
import { TextSam } from "./text-sam";

type Start = { metal: Metal; band: Band; design: NameDesign; choice?: string };
const PLAIN: Start = { metal: "yellow", band: "plain", design: { name: "", lettering: "script", finish: "diamonds" } };

/** Opens the product the way a link described it: ?metal=rose&band=diamond and so on. */
export function ProductDetailFromUrl({ product }: { product: Product }) {
  const query = useSearchParams();
  const [start] = useState<Start>(() => {
    const metal = query.get("metal");
    return {
      metal: isMetal(metal) ? metal : "yellow",
      band: query.get("band") === "diamond" && product.diamondBand ? "diamond" : "plain",
      choice: product.choice?.values.find((value) => value === query.get("size")),
      design: {
        name: cleanName(query.get("name") ?? ""),
        lettering: query.get("lettering") === "block" ? "block" : "script",
        finish: query.get("finish") === "polished" ? "polished" : "diamonds",
      },
    };
  });
  return <ProductDetail product={product} start={start} />;
}

export function ProductDetail({ product, start = PLAIN }: { product: Product; start?: Start }) {
  const id = useId();
  const [metal, setMetal] = useState(start.metal);
  const [band, setBand] = useState(start.band);
  const [design, setDesign] = useState(start.design);
  const [choice, setChoice] = useState(start.choice ?? product.choice?.initial);
  const [closeUp, setCloseUp] = useState(false);
  const [flat, setFlat] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState("");
  const entry = useRef<HTMLInputElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const viewer = useRef<PieceHandle>(null);
  const buy = useRef<HTMLButtonElement>(null);
  const [buyInView, setBuyInView] = useState(true);

  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setBuyInView(entry.isIntersecting));
    watcher.observe(buy.current!);
    return () => watcher.disconnect();
  }, []);

  const letter = product.personal === "letter";
  const typed = design.name.trim();
  const text = useDeferredValue(product.personal ? typed || (letter ? SAMPLE_LETTER : SAMPLE_NAME) : undefined);
  const gold = METAL_LABEL[metal].toLowerCase();
  const { lettering, finish } = design;

  /** The piece as it would go in the bag. Null while its name is still missing. */
  const item = checkItem({ slug: product.slug, metal, choice, band, text: typed, lettering, finish, quantity: 1 });
  const summary = item ? describeItem(item) : gold;
  const price = priceOf(product, { band, text: typed, finish: product.personal === "name" ? finish : undefined });

  const cost = `${product.personal === "name" && !typed ? "From " : ""}${money(price)}`;

  /** Any change means the last "added" message no longer describes what is on screen. */
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setAdded(false);
    setError("");
  };

  /** Keeps the address in step, so a link to this page opens on what is showing. */
  const inAddress = (key: string, value: string | null) => {
    const query = new URLSearchParams(window.location.search);
    if (value) query.set(key, value);
    else query.delete(key);
    const search = query.toString();
    window.history.replaceState(null, "", search ? `?${search}` : window.location.pathname);
  };

  const add = (event: React.MouseEvent) => {
    if (!item) {
      setError(letter ? "Type a letter first." : "Type a name first.");
      entry.current?.focus();
      return;
    }
    addToBag(item);
    setAdded(true);
    flyToBag(viewer.current?.snapshot({ cutout: true }) ?? picture(product, metal, "front", band), stage.current, event.currentTarget);
  };

  return (
    <div className={styles.product}>
      <ViewTransition name={`piece-${product.slug}`} share="piece" default="none">
        <div ref={stage} className={styles.stage}>
          {product.photo ? (
            <Image src={product.photo} alt={product.name} fill sizes="(max-width: 860px) 100vw, 60vw" loading="eager" className={styles.photo} />
          ) : (
            <>
              <PieceViewer
                className={styles.viewer}
                handle={viewer}
                closeUp={closeUp}
                look={{ slug: product.slug, metal, text, style: lettering, iced: finish === "diamonds", band }}
                label={`${product.name}, ${summary}`}
                words={`${product.name}, ${summary}`}
                onFlat={setFlat}
              >
                {/* The picture has the sample name on it, so without 3D it can't stand in for somebody's own. */}
                {!(flat && typed) && (
                  <Image src={picture(product, metal, flat && closeUp ? "side" : "front", band)} alt="" fill sizes="(max-width: 860px) 100vw, 60vw" loading="eager" />
                )}
              </PieceViewer>
              <div className={styles.views}>
                <button type="button" className="rule" onClick={() => setCloseUp(false)} aria-pressed={!closeUp}>
                  Whole piece
                </button>
                <button type="button" className="rule" onClick={() => setCloseUp(true)} aria-pressed={closeUp}>
                  Close up
                </button>
                {!flat && <span>Drag to turn</span>}
              </div>
            </>
          )}
        </div>
      </ViewTransition>

      <div className={styles.info}>
        <h1>{product.name}</h1>
        <p className={styles.price} aria-live="polite">
          {cost}
          {CATALOG_IS_SAMPLE && " sample price"}
        </p>
        <p className={styles.description}>{product.description}</p>

        <div className={styles.options}>
          {product.personal && (
            <Entry
              ref={entry}
              label={letter ? "Type a letter" : "Type a name"}
              value={design.name}
              onChange={change((name: string) => setDesign({ ...design, name }))}
              placeholder={letter ? SAMPLE_LETTER : SAMPLE_NAME}
              limit={letter ? 1 : undefined}
              error={error}
            />
          )}
          {product.personal === "name" && <DesignChoices design={design} onChange={change(setDesign)} />}
          {product.diamondBand && (
            <Segments
              legend="Band"
              value={band}
              onChange={change((next: Band) => {
                setBand(next);
                inAddress("band", next === "diamond" ? next : null);
              })}
              options={[
                { value: "plain", label: "Plain" },
                { value: "diamond", label: "Set with diamonds" },
              ]}
            />
          )}
          <MetalPicker
            className={styles.metal}
            value={metal}
            onChange={change((next: Metal) => {
              setMetal(next);
              inAddress("metal", next === "yellow" ? null : next);
            })}
          />
          {product.choice && (
            <div className={styles.choice}>
              <label htmlFor={`${id}-choice`}>{product.choice.label}</label>
              <select id={`${id}-choice`} value={choice} onChange={(e) => change(setChoice)(e.target.value)}>
                {product.choice.values.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              {product.choice.label === RING_SIZE.label && <RingSizer values={RING_SIZE.values} onPick={change(setChoice)} />}
            </div>
          )}
        </div>

        <div className={styles.actions}>
          <button ref={buy} type="button" className="button" onClick={add}>
            Add to bag
          </button>
          <TextSam message={`Hi Sam, I have a question about the ${product.name.toLowerCase()} (${summary}).`} className="button quiet">
            Text Sam about it
          </TextSam>
        </div>
        <p className={styles.added} aria-live="polite">
          {added && (
            <>
              Added to your bag. <Link href="/bag">View bag</Link> or <Link href="/checkout">check out</Link>
            </>
          )}
        </p>

        <ul className={styles.details}>
          {product.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
          <li>
            Pick up free at {shop.address.street}, {shop.address.city}
            {selling.shipping !== null && `, or have it shipped insured for ${money(selling.shipping)}`}
          </li>
        </ul>
        <SampleNote />
      </div>

      {/* On a phone the button is a long way down, so it also comes along at the bottom until it is in view. */}
      <div className={styles.quick} data-shown={!buyInView || undefined} inert={buyInView}>
        <p>
          {product.name}
          <span>{added ? "In your bag" : cost}</span>
        </p>
        <button type="button" className="button" onClick={add}>
          {added ? "Add another" : "Add to bag"}
        </button>
      </div>
    </div>
  );
}
