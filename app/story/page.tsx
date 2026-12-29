import type { Metadata } from "next";
import { Film } from "@/components/film";
import { LightFlecks } from "@/components/light-flecks";
import { Reviews } from "@/components/reviews";
import { story } from "@/lib/films";

export const metadata: Metadata = {
  title: "Our story",
  description:
    "Sam Alajajian started working as a jewelry apprentice in Lebanon at twelve. Toronto, Detroit and 33 years in Southfield came next. Now he’s in Westland.",
};

export default function StoryPage() {
  return (
    <main id="main">
      <Film film={story} />
      <Reviews />
      <LightFlecks />
    </main>
  );
}
