/**
 * Values the operator says or types, in the chat or beside a form, such as "mobile is 9000000001" or
 * "மாவட்டம் சேலம்". They are understood here, without AI, so numbers never leave the computer.
 */
import { isoDate } from "./customers";
import { detailFor, PRIVATE_BOX, plain } from "./details";
import { SHAPE, tidyValue } from "./formDetails";
import { pickOption } from "./options";
import type { Row } from "../../extension/matching";

export interface Spoken {
  /** The detail it belongs to, or null when only the box is known. */
  key: string | null;
  row: Row | null;
  value: string;
  /** What the value should have looked like, when it does not. */
  wrong?: { en: string; ta: string };
}

/** Boxes that words can fill. The operator's own boxes and files are never among them. */
export const canWrite = (r: Row) =>
  r.state !== "yours" &&
  !r.box.yours &&
  !["file", "checkbox"].includes(r.box.type);

const DIGITS: Record<string, string> = Object.fromEntries(
  [
    ["zero", "oh", "பூஜ்ஜியம்", "பூஜ்யம்", "சைபர்"],
    ["one", "ஒன்று", "ஒன்னு"],
    ["two", "இரண்டு", "ரெண்டு"],
    ["three", "மூன்று", "மூணு"],
    ["four", "நான்கு", "நாலு"],
    ["five", "ஐந்து", "அஞ்சு"],
    ["six", "ஆறு"],
    ["seven", "ஏழு"],
    ["eight", "எட்டு"],
    ["nine", "ஒன்பது", "ஒம்பது"],
  ].flatMap((words, n) => words.map((w) => [w, String(n)])),
);
/** "nine double zero" as 900. Anything else stays as it is. */
function asDigits(text: string): string {
  const out: string[] = [];
  let times = 1;
  for (const w of text
    .toLowerCase()
    .split(/[\s,.-]+/)
    .filter(Boolean)) {
    if (w === "double" || w === "triple") {
      times = w === "double" ? 2 : 3;
      continue;
    }
    const digit = DIGITS[w] ?? (/^\d+$/.test(w) ? w : null);
    if (digit === null) return text;
    out.push(digit.repeat(times));
    times = 1;
  }
  return out.join("");
}
const NUMBERS = ["mobile", "aadhaar", "pincode", "income"];

/** A value written the way the record keeps it. */
export function tidy(key: string | null, value: string): Omit<Spoken, "row"> {
  if (!key) return { key, value };
  let v = NUMBERS.includes(key) ? asDigits(value) : value;
  v = key === "date_of_birth" ? isoDate(v) : tidyValue(key, v);
  if (key === "pan") v = v.toUpperCase();
  const wrong =
    key === "date_of_birth"
      ? /^\d{4}-\d\d-\d\d$/.test(v)
        ? undefined
        : { en: "A date, such as 12/04/1998", ta: "தேதி, உதாரணம் 12/04/1998" }
      : SHAPE[key] && !SHAPE[key].test.test(v)
        ? SHAPE[key]
        : undefined;
  return { key, value: v, wrong };
}

/** The box or detail that some words name. */
function target(
  words: string,
  rows: Row[],
): Pick<Spoken, "key" | "row"> | null {
  if (PRIVATE_BOX.test(words)) return null;
  const said = ` ${plain(words)} `;
  let best: { row: Row; part: string } | null = null;
  for (const row of rows)
    for (const one of row.box.mark.label.split(/[/|(]/)) {
      const part = plain(one);
      if (
        part.length > 2 &&
        said.includes(` ${part} `) &&
        part.length > (best?.part.length ?? 0)
      )
        best = { row, part };
    }
  const key = detailFor(words);
  if (best && (!key || best.row.key === key || detailFor(best.part) === key))
    return { key: best.row.key, row: best.row };
  return key ? { key, row: rows.find((r) => r.key === key) ?? null } : null;
}

const REQUEST =
  /\b(fill|submit|next|stop|check|open|start|run|choose|change|help|skip)\b|\?|நிரப்ப|சமர்ப்பி|சமர்பி|சப்மிட்|நிறுத்த|திற|சரிபார்|தேர்வு/i;

/** Words that say something about a box instead of giving its value. */
const NOT_A_VALUE =
  /^(not|no|wrong|incorrect|correct|right|missing|empty|blank|ok(ay)?|good|what|why|how|proof|copy|upload|file|photo|box|field|same|certificate|சான்றிதழ்|தவறு|சரி|இல்லை|காலி|என்ன|ஏன்)(\s|$)/i;
const FILLER =
  /^(name |பெயர் |the |is |are |was |should be |number |no\.? |code |date |எண் |என்பது |ஆக |-|:|=)+/i;
const clean = (value: string) =>
  value
    .replace(/[\s.!]+$/, "")
    .replace(/\s+(please|now)$/i, "")
    .replace(
      /\s*(என்று|என|னு|ஆக)?\s*(மாற்றவும்|மாற்று|மாத்து|எழுதவும்|எழுது|நிரப்பவும்|நிரப்பு|போடவும்|போடு|வை)$/,
      "",
    )
    .replace(FILLER, "")
    .replace(/^["'“‘]|["'”’]$/g, "")
    .trim();

export function readClause(clause: string, rows: Row[]): Spoken | null {
  const make = (words: string, raw: string): Spoken | null => {
    const value = clean(raw);
    if (!value || NOT_A_VALUE.test(value)) return null;
    const to = target(words, rows);
    return to && { row: to.row, ...tidy(to.key, value) };
  };
  const into = clause.match(
    /^(?:please )?(?:put|type|write|enter|fill)\s+(.+?)\s+(?:in|into|for)\s+(?:the )?(.+)$/i,
  );
  const first = into && make(into[2], into[1]);
  if (first) return first;
  const linked = clause.match(
    /^(.+?)\s*(?:[=:]|\s(?:is|to|as|என்பது)\s)\s*(.+)$/i,
  );
  const second = linked && make(linked[1], linked[2]);
  if (second) return second;
  // "district Salem": the longest beginning that names a box, and the words after it.
  const words = clause
    .replace(/^((please|change|set|make|update|correct|the|his|her) )+/i, "")
    .split(/\s+/);
  for (let n = Math.min(words.length - 1, 6); n > 0; n--) {
    const before = words.slice(0, n).join(" ");
    const to = target(before, rows);
    if (!to) continue;
    // A name of a box that ends earlier leaves its last words in the value.
    let end = n;
    while (end > 1) {
      const less = target(words.slice(0, end - 1).join(" "), rows);
      if (!less || less.key !== to.key || less.row !== to.row) break;
      end--;
    }
    const found = make(before, words.slice(end).join(" "));
    if (!found || /[\d@]/.test(found.value)) return found;
    // Without a number it is only clear when the box is named first: "district Salem", but not
    // "for Lakshmi an income certificate".
    const name = plain(words.slice(0, end).join(" "));
    const first =
      (detailFor(words[0]) && detailFor(words[0]) === to.key) ||
      (to.row?.box.mark.label ?? "")
        .split(/[/|(]/)
        .some((part) => plain(part).startsWith(name.split(" ")[0]));
    return first && words.length < 7 && !REQUEST.test(found.value)
      ? found
      : null;
  }
  return null;
}

/** A message cut where one statement ends and the next begins. */
export const clauses = (text: string) =>
  text
    .split(/[,;\n]+|\s+(?:and|also|மற்றும்)\s+/i)
    .map((c) => c.trim())
    .filter(Boolean);

/** Everything the words give a value for. Nothing when they are a question or a request. */
export function spokenValues(text: string, rows: Row[]): Spoken[] {
  if (/\?\s*$/.test(text)) return [];
  const open = rows.filter(canWrite);
  const found: Spoken[] = [];
  for (const clause of clauses(text)) {
    const one = readClause(clause, open) ?? bare(clause, open);
    if (one) found.push(one);
  }
  // The last word on a detail counts.
  return found.filter(
    (f, i) =>
      !found
        .slice(i + 1)
        .some((g) => (f.key ? g.key === f.key : g.row === f.row)),
  );
}

/** A number or address that can only be one thing. */
export function bare(text: string, rows: Row[]): Spoken | null {
  const value = clean(text);
  const digits = asDigits(value).replace(/[\s-]/g, "");
  const key = SHAPE.email.test.test(value)
    ? "email"
    : ["mobile", "aadhaar", "pincode"].find((k) => SHAPE[k].test.test(digits));
  return key
    ? {
        key,
        row: rows.find((r) => r.key === key) ?? null,
        value: key === "email" ? value : digits,
      }
    : null;
}

/** The words as the answer to the question about one box, if they can be one. */
export function asAnswer(text: string, row: Row): Spoken | null {
  const value = clean(text);
  if (!value || PRIVATE_BOX.test(value)) return null;
  if (row.box.options.length) {
    const n = pickOption(row.box.options, value);
    return n < 0 ? null : { key: row.key, row, value: row.box.options[n] };
  }
  const fits = tidy(row.key, value);
  if (row.key && (SHAPE[row.key] || row.key === "date_of_birth"))
    return /\d|@/.test(fits.value) ? { row, ...fits } : null;
  if (REQUEST.test(value) || value.split(/\s+/).length > 8) return null;
  return { row, ...fits };
}

/** Long numbers are swapped for marks before the words go to AI, and put back in its answer. */
export function hideNumbers(text: string) {
  const kept: string[] = [];
  const hidden = text.replace(/\d(?:[\s-]?\d){5,}/g, (n) => {
    kept.push(n);
    return `#${kept.length}`;
  });
  return {
    text: hidden,
    back: (s: string) =>
      s.replace(/#(\d+)/g, (all, n: string) => kept[+n - 1] ?? all),
  };
}
