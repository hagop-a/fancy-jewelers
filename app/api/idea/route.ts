import { tidy } from "@/lib/contact";
import { checkDesign } from "@/lib/custom/design";
import { form, inside, Refused } from "@/lib/server/guard";
import { reader } from "@/lib/server/readers";

/** Reads a customer's description of a piece and answers with a design. */
export const POST = form({ name: "idea", size: 24_000, each: 60, all: 1200 }, async (body) => {
  const words = tidy(body.words, 400);
  if (!words) throw new Refused(400, "Say what you’d like made.");
  return reader()(words, checkDesign(inside(body.design)));
});
