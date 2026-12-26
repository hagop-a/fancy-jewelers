/** Rules for name pendants, kept apart from the 3D code so forms can use them alone. */
export const NAME_LIMIT = 12;

/** What pendants say until someone types their own. S is for Sam. */
export const SAMPLE_NAME = "Fancy";
export const SAMPLE_LETTER = "S";

export type NameStyle = "script" | "block";
/** Covered in stones, or left as bare gold. */
export type Finish = "diamonds" | "polished";
/** What sits either side of a big stone. */
export type Band = "plain" | "diamond";

/** How a name is made, in words: “Mia” in script letters, set with diamonds. */
export const describeName = (text: string, lettering: NameStyle = "script", finish: Finish = "diamonds") =>
  `“${text.trim()}” in ${lettering} letters, ${finish === "diamonds" ? "set with diamonds" : "polished with no stones"}`;

/** Letters to be cut, leaving out spaces and accents. */
export const lettersIn = (text: string) => Array.from(text.replace(/[\s\p{M}]/gu, "")).length;

/** Trims to what can be made: letters from any alphabet, marks, digits, spaces and ' - . & */
export const cleanName = (value: string) =>
  Array.from(value.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} '’.&-]/gu, "").replace(/\s+/g, " ").trimStart())
    .slice(0, NAME_LIMIT)
    .join("");
