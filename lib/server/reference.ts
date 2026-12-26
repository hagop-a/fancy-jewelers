import "server-only";
import { randomInt } from "node:crypto";

/** Leaves out letters and digits that sound or look alike over the phone. */
const CLEAR = "234679ACDEFHJKMNPQRTVWXY";

/** A short number to quote back, such as D-7K3Q9. */
export const reference = (kind: "D" | "FJ") =>
  `${kind}-${Array.from({ length: kind === "FJ" ? 6 : 5 }, () => CLEAR[randomInt(CLEAR.length)]).join("")}`;
