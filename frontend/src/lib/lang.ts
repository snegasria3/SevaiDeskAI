/**
 * The languages of the screen. English and Tamil stand side by side in the code. The others are
 * lists in `public/lang`, by their English text. `scripts/translate.py` makes them.
 */
export const LANGS = [
  { id: "ta", name: "தமிழ்", english: "Tamil" },
  { id: "en", name: "English", english: "English" },
  { id: "hi", name: "हिन्दी", english: "Hindi" },
  { id: "te", name: "తెలుగు", english: "Telugu" },
  { id: "kn", name: "ಕನ್ನಡ", english: "Kannada" },
  { id: "ml", name: "മലയാളം", english: "Malayalam" },
  { id: "mr", name: "मराठी", english: "Marathi" },
  { id: "bn", name: "বাংলা", english: "Bengali" },
  { id: "gu", name: "ગુજરાતી", english: "Gujarati" },
  { id: "pa", name: "ਪੰਜਾਬੀ", english: "Punjabi" },
] as const;
export type Lang = (typeof LANGS)[number]["id"];
export interface Both {
  en: string;
  ta: string;
}

/** Sentences with gaps, such as "{0} of {1} ready", become a pattern. */
interface Pattern {
  test: RegExp;
  text: string;
}
interface Book {
  exact: Map<string, string>;
  patterns: Pattern[];
  /** Sentences whose gaps were filled before. */
  seen: Map<string, string>;
}
const books: Partial<Record<Lang, Book>> = {};
/** Both stand in the code, so nothing has to be fetched. */
export const inCode = (lang: Lang) => lang === "ta" || lang === "en";

export function makeBook(words: Record<string, string>): Book {
  const exact = new Map<string, string>();
  const patterns: (Pattern & { size: number })[] = [];
  for (const [en, text] of Object.entries(words)) {
    exact.set(en, text);
    if (!/\{\d\}/.test(en)) continue;
    const bones = en.replace(/\{\d\}/g, "").replace(/[^\p{L}]/gu, "");
    // "{0}: {1}" would fit almost every line.
    if (bones.length < 3) continue;
    const order: number[] = [];
    const test = en
      .split(/(\{\d\})/)
      .map((p) => {
        const gap = p.match(/^\{(\d)\}$/);
        if (!gap) return p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        order.push(+gap[1]);
        return "(.*?)";
      })
      .join("");
    patterns.push({
      test: new RegExp(`^${test}$`, "s"),
      // Gap 1 of the text is whatever stood in gap 1 of the English line.
      text: text.replace(
        /\{(\d)\}/g,
        (_, n: string) => `{${order.indexOf(+n)}}`,
      ),
      size: bones.length,
    });
  }
  patterns.sort((a, b) => b.size - a.size);
  return { exact, patterns, seen: new Map() };
}
export function lookUp(book: Book, en: string): string {
  const known = book.exact.get(en) ?? book.seen.get(en);
  if (known !== undefined) return known;
  let out = en;
  for (const { test, text } of book.patterns) {
    const found = en.match(test);
    if (!found) continue;
    out = text.replace(/\{(\d)\}/g, (_, n: string) => found[+n + 1] ?? "");
    break;
  }
  if (book.seen.size > 2_000) book.seen.clear();
  book.seen.set(en, out);
  return out;
}

/** Fetches the list of a language once. Without it the screen stays in English. */
export async function loadLang(lang: Lang, from = "/lang/"): Promise<void> {
  if (inCode(lang) || books[lang]) return;
  const r = await fetch(`${from}${lang}.json`).catch(() => null);
  if (r?.ok) books[lang] = makeBook((await r.json()) as Record<string, string>);
}

export function textIn(lang: Lang, en: string, ta: string): string {
  if (lang === "ta") return ta;
  const book = books[lang];
  return book ? lookUp(book, en) : en;
}
export const inLang = (lang: Lang, text: Both | undefined): string =>
  text ? textIn(lang, text.en, text.ta) : "";

/** The language of this browser, when the app speaks it. Tamil is the default. */
export const ownLang = (tag = navigator.language): Lang =>
  LANGS.find((l) => l.id !== "en" && tag.toLowerCase().startsWith(l.id))?.id ??
  "ta";
