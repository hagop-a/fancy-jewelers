import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FilmPreview } from "@/components/film-preview";
import { FILM_IDS, films, HOME_FILM, type FilmId } from "@/lib/films";
import styles from "./animations.module.css";

export const metadata: Metadata = { title: "Pick an animation", robots: { index: false } };

type Some<T> = Partial<Record<FilmId, T>>;
type Told = { gold: string; melts: string; becomes: string; end: string };

/** The newest, made from what was liked in all of the others. */
const NEWEST = Object.entries({
  dream: {
    gold: "An old chain, a ring, an earring and a heart. Press any of them",
    melts: "The words part, and it all falls through into a bowl and melts there",
    becomes: "A tennis necklace, a flower, “Fancy,” a butterfly and a ring, each one turning into the next",
    end: "“Now it’s your turn,” with a way to design your own",
  },
} satisfies Some<Told>);

/** The four made from what was liked in the first eight, and how each one puts that together. */
const MIXED = Object.entries({
  pour: {
    gold: "A gold chain",
    melts: "It slides off the words into a bowl and melts under a torch",
    becomes: "Sam’s shop, drawn in one poured line, with “Fancy” on the roof",
    end: "Draw your own",
  },
  letters: {
    gold: "A gold chain",
    melts: "In a bowl, under a torch, by starlight",
    becomes: "“Fancy,” poured into a mold, with the stars for diamonds",
    end: "Type a name, and it pours that",
  },
  liquid: {
    gold: "A gold bar",
    melts: "It goes soft and runs down the page",
    becomes: "“Fancy,” then a butterfly, a crown and a heart",
    end: "Pick one of 14 shapes, and it pours that",
  },
  orbit: {
    gold: "A gold bar",
    melts: "It rolls itself up into a floating ball",
    becomes: "A ring with “Fancy” written all the way around",
    end: "Design your own",
  },
} satisfies Some<Told>);

/** The first eight, and what happens in each. */
const FIRST = Object.entries({
  bench: "A straight bar of gold is bent, soldered and polished into a ring while its diamond is cut from the rough.",
  swarm: "A swirl of small diamonds gathers into one piece after another: a necklace, a name, a crown, then a ring.",
  light: "The lights go down and one ray of light goes into a diamond. You follow it in, watch it bounce, and come out with the colors.",
  line: "A diamond draws Sam’s life in a single gold wire, from Lebanon to Westland. Then the wire winds itself up into a ring.",
  bloom: "A gold bud opens petal by petal and fills with diamonds. Then its stem curls round, and the flower is a ring.",
  skyline: "Detroit in gold. Night falls, diamonds light the windows and the moon comes down to be set. Then the whole riverfront bends into a ring.",
  molten: "A broken chain, one earring and an old ring are melted in the dark, poured glowing into a mold, and come out as a new ring.",
  parts: "About 400 tiny parts lie in neat rows. They lift off the page, hang in the air around the ring, and go together one by one.",
} satisfies Some<string>);

/** For choosing what plays at the top of the home page. Nothing links here, and it can go once one is picked. */
export default function AnimationsPage() {
  return (
    <main id="main" className={`wrap ${styles.page}`}>
      <h1>Pick an animation</h1>
      <p className={styles.lede}>
        Each of these plays as you scroll down the home page. Open one to try it on the whole page. When you’ve picked, just say its number.
      </p>

      <section className={styles.group}>
        <h2>The newest</h2>
        <p>
          It starts the way 7 does and goes from design to design the way 2 does. The animation from 4, which ends the way 6 does, now has a page of its own: <Link href="/story">Our story</Link>.
        </p>
        <ol className={`${styles.list} ${styles.big}`}>
          {NEWEST.map(([id, told]) => (
            <Choice key={id} id={id as FilmId}>
              <How {...told} title="Over the title" />
            </Choice>
          ))}
        </ol>
      </section>

      <section className={styles.group}>
        <h2>Four mixes</h2>
        <p>
          Each one starts with the diamond swirl from 2 over a line of gold. The gold melts, like in 7, and turns into “Fancy,” like in 4. Then the diamonds come back to it, and people are invited to make their own, like the flower in 5.
        </p>
        <ol className={styles.list}>
          {MIXED.map(([id, told]) => (
            <Choice key={id} id={id as FilmId}>
              <How {...told} title="Under the title" />
            </Choice>
          ))}
        </ol>
      </section>

      <section className={styles.group}>
        <h2>The first eight</h2>
        <ol className={styles.list}>
          {FIRST.map(([id, idea]) => (
            <Choice key={id} id={id as FilmId}>
              <p>{idea}</p>
            </Choice>
          ))}
        </ol>
      </section>
    </main>
  );
}

function How({ title, gold, melts, becomes, end }: Told & { title: string }) {
  return (
    <dl className={styles.how}>
      <dt>{title}</dt>
      <dd>{gold}</dd>
      <dt>How it melts</dt>
      <dd>{melts}</dd>
      <dt>What it becomes</dt>
      <dd>{becomes}</dd>
      <dt>At the end</dt>
      <dd>{end}</dd>
    </dl>
  );
}

function Choice({ id, children }: { id: FilmId; children: ReactNode }) {
  return (
    <li className={styles.film}>
      <div className={styles.picture}>
        <FilmPreview id={id} />
      </div>
      <h3>
        <Link href={`/animations/${id}`}>
          <span className={styles.number}>{FILM_IDS.indexOf(id) + 1}</span> <span className={styles.name}>{films[id].name}</span>
        </Link>
      </h3>
      {children}
      {id === HOME_FILM && <p className={styles.now}>On the home page now</p>}
    </li>
  );
}
