/** Checks for the few details people type in, shared by the forms and the server that receives them. */

export const isEmail = (value: string) => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) && value.length <= 200;

/** Ten digits, or eleven starting with a 1, however they are written. */
export const phoneDigits = (value: string) => value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
export const isPhone = (value: string) => /^[\d\s().+-]+$/.test(value.trim()) && phoneDigits(value).length === 10;

export const showPhone = (value: string) => {
  const d = phoneDigits(value);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : value.trim();
};

/** One line of plain text, with control characters and runs of spaces taken out. */
export const tidy = (value: unknown, most: number) =>
  typeof value === "string" ? value.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, most) : "";

/** The same, but keeping line breaks. */
export const tidyLines = (value: unknown, most: number) =>
  typeof value === "string"
    ? value.replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n]+/gu, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, most)
    : "";
