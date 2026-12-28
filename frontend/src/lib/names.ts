/** Cuts one full name into the boxes that forms have: first, middle and last name. */
export type NamePart = "first" | "middle" | "last";

export interface Names {
  first: string;
  middle: string;
  last: string;
  /**
   * The name has an initial. Forms such as the one for a PAN refuse initials, so the last name is
   * the father's name when it starts with that letter. The operator looks at it first.
   */
  initial: boolean;
}

const isInitial = (word: string) =>
  [...word.normalize("NFC").replace(/\p{M}/gu, "")].length === 1;
const starts = (word: string) => word.normalize("NFC")[0]?.toLowerCase();

export function splitName(name: string, father = ""): Names {
  const words = name.split(/[\s.]+/).filter(Boolean);
  const full = words.filter((w) => !isInitial(w));
  const initials = words.filter(isInitial);
  if (!initials.length || !full.length)
    return {
      first: words[0] ?? "",
      middle: words.slice(1, -1).join(" "),
      last: words.length > 1 ? words.at(-1)! : "",
      initial: false,
    };
  const long = father.split(/[\s.]+/).filter((w) => w && !isInitial(w));
  const known = initials.some((i) => starts(i) === starts(long[0] ?? ""));
  return {
    first: full[0],
    middle: full.slice(1).join(" "),
    last: known ? long.join(" ") : initials.join(" "),
    initial: true,
  };
}

/** The part a box asks for, going by its own words. */
export function namePartOf(words: string): NamePart | null {
  if (/middle ?name|\bm(id)? ?name\b/i.test(words)) return "middle";
  if (/(last|family) ?name|\bsur ?name\b|\bl(ast)? ?name\b/i.test(words))
    return "last";
  return /(first|given) ?name/i.test(words) ? "first" : null;
}
