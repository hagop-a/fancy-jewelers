import { films, type FilmId } from "@/lib/films";
import { Film } from "./film";
import { LightFlecks } from "./light-flecks";
import { NameMaker } from "./name-maker";
import { YouMightLike } from "./you-might-like";

/**
 * The home page, with one of the animations from lib/films at the top. What comes after it is a short look at the customization page
 * and the shop, each with a link to the whole thing. Everything else has a page of its own.
 */
export function Home({ film }: { film: FilmId }) {
  return (
    <main id="main">
      <Film film={films[film]} />
      <NameMaker />
      <YouMightLike />
      <LightFlecks />
    </main>
  );
}
