import { plain } from "../src/lib/details";
import { hideNumbers } from "../src/lib/spoken";

/** Whole rupees in a sentence: "150 paid, 107 fee" gives both. A phone number is no amount. */
export function amountsIn(text: string): number[] {
  const { text: safe } = hideNumbers(text);
  if (safe !== text) return [];
  return [...text.replace(/(\d),(?=\d{2,3}\b)/g, "$1").matchAll(/\d+(\.\d+)?/g)]
    .map((m) => Math.round(+m[0]))
    .filter((n) => n <= 1_00_000);
}

const pairs = (text: string) => {
  const s = [...plain(text).replaceAll(" ", "")];
  return new Set(s.slice(1).map((c, i) => s[i] + c));
};
/** The options that share most letters with a value, best first. All of them when they are few. */
export function closest(options: string[], value: string, most = 4): string[] {
  if (options.length <= most + 2) return options;
  const own = pairs(value);
  if (!own.size) return [];
  return options
    .map((o) => {
      const its = pairs(o);
      const both = [...its].filter((p) => own.has(p)).length;
      return { o, near: (2 * both) / (own.size + its.size || 1) };
    })
    .filter((x) => x.near > 0.3)
    .sort((a, b) => b.near - a.near)
    .slice(0, most)
    .map((x) => x.o);
}
