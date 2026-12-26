import Link from "next/link";
import { FILM_IDS, films, type FilmId } from "@/lib/films";
import styles from "./film-bar.module.css";

/** Steps between the animations while they are being compared. Not part of the site itself. */
export function FilmBar({ id }: { id: FilmId }) {
  const at = FILM_IDS.indexOf(id);
  const before = FILM_IDS[(at + FILM_IDS.length - 1) % FILM_IDS.length];
  const after = FILM_IDS[(at + 1) % FILM_IDS.length];
  return (
    <nav className={styles.bar} aria-label="Compare the animations">
      <Link href={`/animations/${before}`}>Back</Link>
      <Link href="/animations" className={styles.here}>
        <strong>{at + 1}</strong> {films[id].name}
        <span> of {FILM_IDS.length}</span>
      </Link>
      <Link href={`/animations/${after}`}>Next</Link>
    </nav>
  );
}
