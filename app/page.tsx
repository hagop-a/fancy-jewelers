import { GiftWrap } from "@/components/gift-wrap";
import { Home } from "@/components/home";
import { HOME_FILM } from "@/lib/films";

export default function HomePage() {
  return (
    <>
      {/* Temporary: the Christmas wrapping. Take it out to unwrap the site for good. */}
      <GiftWrap />
      <Home film={HOME_FILM} />
    </>
  );
}
