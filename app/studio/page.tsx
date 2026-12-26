import { notFound } from "next/navigation";
import { StudioBench } from "./bench";

/** Development only: a blank set for photographing the 3D pieces. See scripts/render-pieces.mjs. */
export default function StudioPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <StudioBench />;
}
