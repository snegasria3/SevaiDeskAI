import { plain } from "./details";
import { splitName, type NamePart } from "./names";

/** Words that official lists use for the same thing. */
const SAME: string[][] = [
  ["male", "m", "ஆண்"],
  ["female", "f", "பெண்"],
  ["transgender", "third gender", "other", "திருநங்கை", "மூன்றாம் பாலினம்"],
  ["single", "unmarried", "never married", "திருமணமாகாதவர்"],
  ["married", "திருமணமானவர்"],
  ["sc", "scheduled caste", "adi dravidar", "ஆதிதிராவிடர்"],
  ["st", "scheduled tribe", "பழங்குடியினர்"],
  ["mbc", "most backward class", "mbc dnc", "மிகவும் பிற்படுத்தப்பட்டோர்"],
  ["bc", "backward class", "பிற்படுத்தப்பட்டோர்"],
  ["oc", "general", "ur", "unreserved", "other communities", "பொது"],
  ["obc", "other backward class", "other backward classes"],
  ["tamil nadu", "tamilnadu", "tn", "தமிழ்நாடு"],
  ["yes", "y", "ஆம்"],
  // "Citizen of India?" is answered by a box with yes and no, or by a list of countries.
  ["indian", "india", "indian citizen", "இந்தியர்", "இந்தியா", "yes"],
  ["no", "n", "இல்லை"],
];
const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function forms(value: string): Set<string> {
  const p = plain(value);
  const all = new Set([p, p.replace(/ /g, "")]);
  for (const group of SAME)
    if (group.some((w) => w === p)) group.forEach((w) => all.add(w));
  if (/^\d+$/.test(p)) all.add(String(+p));
  return all;
}

/** The option that means `value`, or -1. Two equally good options count as none. */
export function pickOption(options: string[], value: string): number {
  const wanted = forms(value);
  const only = (found: number[]) => (found.length === 1 ? found[0] : -1);
  const seen = options.map((o) => ({
    text: plain(o),
    all: forms(o),
  }));
  const exact = seen.flatMap((o, i) => (o.text === plain(value) ? [i] : []));
  if (exact.length) return exact[0];
  const same = seen.flatMap((o, i) =>
    [...o.all].some((w) => w && wanted.has(w)) ? [i] : [],
  );
  if (same.length) return only(same);
  // "MBC (Most Backward Class)" or "33 - Tamil Nadu".
  const part = seen.flatMap((o, i) =>
    [...wanted].some(
      (w) =>
        w.length > 1 &&
        !/^\d+$/.test(w) &&
        (` ${o.text} `.includes(` ${w} `) ||
          (o.text.length > 3 && ` ${w} `.includes(` ${o.text} `))),
    )
      ? [i]
      : [],
  );
  return only(part);
}

export type Part = "day" | "month" | "year" | NamePart;

/** Which part of a date a list of options holds, going by the options themselves. */
export function datePart(options: string[]): "day" | "month" | "year" | null {
  const real = options
    .map(plain)
    .filter((o) => o && !/^(select|dd|mm|yy|--)/.test(o));
  if (real.length < 10) return null;
  if (real.every((o) => /^(19|20)\d\d$/.test(o))) return "year";
  if (real.length === 12 && real.every((o) => monthOf(o) > 0)) return "month";
  if (
    real.length >= 28 &&
    real.length <= 31 &&
    real.every((o) => +o >= 1 && +o <= 31)
  )
    return "day";
  return null;
}
function monthOf(text: string): number {
  if (/^\d{1,2}$/.test(text)) return +text >= 1 && +text <= 12 ? +text : 0;
  return text.length < 3
    ? 0
    : MONTHS.findIndex((m) => m.startsWith(text.slice(0, 3))) + 1;
}

/** One part of a name or of a date kept as 1998-04-12. */
export function partOf(value: string, part: Part): string {
  const date = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (part === "day") return date?.[3] ?? "";
  if (part === "month") return date?.[2] ?? "";
  if (part === "year") return date?.[1] ?? "";
  return splitName(value)[part];
}

/** Picks a date part, where lists may say 4, 04, Apr or April. */
export function pickPart(options: string[], value: string, part: Part): number {
  if (part !== "month") return pickOption(options, value);
  return options.findIndex((o) => monthOf(plain(o)) === +value);
}

/** Writes 1998-04-12 the way a box asks for it, going by its hint. */
export function writeDate(iso: string, hint: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const [, y, mm, d] = m;
  const asks = hint
    .toLowerCase()
    .match(/(d{1,2}|m{1,2}|y{2,4})([-/. ])(d{1,2}|m{1,2})\2(d{1,2}|y{2,4})/);
  if (!asks) return `${d}/${mm}/${y}`;
  const one = (w: string) =>
    w[0] === "d" ? d : w[0] === "m" ? mm : w.length < 3 ? y.slice(2) : y;
  return [asks[1], asks[3], asks[4]].map(one).join(asks[2]);
}
