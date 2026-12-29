import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FilmBar } from "@/components/film-bar";
import { Home } from "@/components/home";
import { FILM_IDS, films, type FilmId } from "@/lib/films";

/** Every animation is built ahead of time. Anything else gets a real 404. */
export const ensureStatic = "navigation";
export const generateStaticParams = () => FILM_IDS.map((id) => ({ id }));

type Props = PageProps<"/animations/[id]">;

const find = async (params: Props["params"]) => {
  const { id } = await params;
  return FILM_IDS.find((known) => known === id) as FilmId | undefined;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await find(params);
  return { title: id ? films[id].name : "Not found", robots: { index: false } };
}

/** The whole home page as it would be with this animation at the top. */
export default function AnimationPage({ params }: Props) {
  return (
    <Suspense fallback={<main id="main" style={{ minHeight: "100svh" }} aria-busy="true" />}>
      <Animation params={params} />
    </Suspense>
  );
}

async function Animation({ params }: Pick<Props, "params">) {
  const id = await find(params);
  if (!id) notFound();
  return (
    <div data-compare>
      <Home film={id} />
      <FilmBar id={id} />
    </div>
  );
}
