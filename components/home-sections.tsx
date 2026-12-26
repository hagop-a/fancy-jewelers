import Link from "next/link";
import { CATALOG_IS_SAMPLE, CUT_LABEL, findProduct, KIND_LABEL, KINDS, type Product } from "@/lib/catalog";
import type { Cut } from "@/lib/jewel/cuts";
import { directionsHref, reviewsHref, shop } from "@/lib/shop";
import { IdeaDrawing, RepairDrawing, SizeDrawing } from "./bench-drawings";
import { Facets } from "./facets";
import styles from "./home-sections.module.css";
import { ProductCard } from "./product-card";
import { Reviews } from "./reviews";
import { TextSam } from "./text-sam";

const IN_THE_CASE = [
  "tennis-necklace", "name-pendant", "oval-solitaire", "diamond-studs", "gold-bar", "crown-initial", "gold-hoops",
  "tennis-bracelet",
]
  .map(findProduct)
  .filter((p): p is Product => Boolean(p));

export function InTheCase() {
  return (
    <section className={`wrap ${styles.case}`} aria-labelledby="case-title">
      <div className={styles.caseTop}>
        <h2 id="case-title">In the case</h2>
        <nav aria-label="Kinds of jewelry">
          {KINDS.map((kind) => (
            <Link key={kind} href={`/shop?kind=${kind}`} className="link">
              {KIND_LABEL[kind]}
            </Link>
          ))}
        </nav>
      </div>
      {CATALOG_IS_SAMPLE && (
        <p className={styles.sample}>These are sample pieces and prices until the shop adds its own.</p>
      )}
      <div className={styles.grid}>
        {IN_THE_CASE.map((product, i) => (
          <ProductCard
            key={product.slug}
            product={product}
            className={i === 0 ? styles.big : ""}
            sizes={i === 0 ? "(max-width: 860px) 100vw, 50vw" : "(max-width: 860px) 50vw, 25vw"}
          />
        ))}
        <Link href="/shop" className="facet-tile">
          <span>See everything</span>
        </Link>
      </div>
    </section>
  );
}

const FANCY: Cut[] = ["oval", "cushion", "pear", "marquise", "emerald"];

export function FancyCuts() {
  return (
    <section className={`wrap ${styles.cuts}`} aria-labelledby="cuts-title">
      <h2 id="cuts-title">To a jeweler, a “fancy” diamond is any shape that isn’t round.</h2>
      <ul>
        {FANCY.map((cut) => (
          <li key={cut}>
            <Link href={`/shop/${cut}-solitaire`}>
              <Facets cut={cut} size={150} className={styles.facets} />
              <span>{CUT_LABEL[cut]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PLACES = [
  {
    name: "Lebanon",
    text: "In Lebanon, Sam had to start working at a young age to support his family. At 12, he was walking two miles to work every day as a jewelry apprentice. He left his family behind when he became a refugee of the war, hoping to eventually achieve the American dream.",
  },
  {
    name: "Toronto",
    text: "He first settled in Canada, where he spent ten years gaining experience as a jeweler at a local shop. Eventually, he became so proficient in the craft that he was able to make thousands of his own custom pieces.",
  },
  {
    name: "Metro Detroit",
    text: "After meeting the love of his life, Sam moved here and started a family. Amazingly, his father-in-law had spent a long career in jewelry, and the two of them ran the family store together until Sam eventually took it over.",
  },
  {
    name: "The fire",
    text: "The shop had been in the Advance Building for 33 years when a fire in March took it, forcing Sam to relocate and rebuild.",
    fire: true,
  },
  {
    name: "Westland",
    text: "This wasn’t the first time Sam had to rebuild from scratch. He renovated a new place on North Wayne Road, set up his bench again and opened the doors to the amazing Westland community.",
  },
];

export function Story() {
  return (
    <section id="story" className={`wrap ${styles.story}`} aria-labelledby="story-title">
      <div className={styles.storyLead}>
        <h2 id="story-title">Sam has started over before.</h2>
      </div>
      <ol className={styles.path}>
        {PLACES.map((place) => (
          <li key={place.name} className={place.fire ? styles.fire : undefined}>
            <h3>{place.name}</h3>
            <p>{place.text}</p>
          </li>
        ))}
      </ol>
      <Reviews />
    </section>
  );
}

export function Bench() {
  return (
    <section id="bench" className={`wrap ${styles.bench}`} aria-labelledby="bench-title">
      <h2 id="bench-title">Everything happens at Sam’s bench.</h2>
      <div className={styles.jobs}>
        <div>
          <RepairDrawing />
          <h3>Bring in something broken</h3>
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
        </div>
        <div>
          <IdeaDrawing />
          <h3>Bring in an idea</h3>
          <p>
            A sketch, a screenshot or a sentence is enough to start. He designs it, laser cuts it, builds it and polishes it
            himself.
          </p>
          <p className={styles.ways}>
            <a href="#custom" className="link">
              Try it out below
            </a>
          </p>
        </div>
        <div>
          <SizeDrawing />
          <h3>Pick it up in person</h3>
          <p>
            Order here and collect it at the store, where you can try it on and check the size before you
            take it home.
          </p>
          <p className={styles.ways}>
            <a href={directionsHref} className="link">
              Get directions
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}

export function Visit() {
  const { street, city, state, zip } = shop.address;
  return (
    <section id="visit" className={`wrap ${styles.visit}`} aria-labelledby="visit-title">
      <h2 id="visit-title">Come see Sam.</h2>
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
          <div>
            <dt>Hours</dt>
            <dd>Call or text before you come</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
