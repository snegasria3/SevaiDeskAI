import { inLang, textIn, type Lang } from "./lang";
import type { Service } from "./types";

/** The answers a checklist question can have, in the language of the screen. */
export function answersTo(q: Service["questions"][number], lang: Lang) {
  if (q.answer_type !== "boolean")
    return q.options.map((o) => ({ value: o.value, text: inLang(lang, o) }));
  return [
    { value: true, text: textIn(lang, "Yes", "ஆம்") },
    { value: false, text: textIn(lang, "No", "இல்லை") },
  ];
}
