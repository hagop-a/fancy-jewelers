import { CustomStudio } from "@/components/custom/custom-studio";
import { Bench, FancyCuts, InTheCase, Story, Visit } from "@/components/home-sections";
import { films, type FilmId } from "@/lib/films";
import { Film } from "./film";
import { LightFlecks } from "./light-flecks";
import { NameMaker } from "./name-maker";

/** The home page, with one of the animations from lib/films at the top. */
export function Home({ film }: { film: FilmId }) {
  return (
    <main id="main">
      <Film film={films[film]} />
      <InTheCase />
      <NameMaker />
      <FancyCuts />
      <Story />
      <Bench />
      <CustomStudio />
      <Visit />
      <LightFlecks />
    </main>
  );
}
