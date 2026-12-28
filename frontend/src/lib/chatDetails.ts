/**
 * Details of the customer typed or spoken in the chat, such as "mobile 9000000001, email
 * a@example.com". They are understood on this computer and kept out of what AI gets.
 */
import { splitAddress } from "./customers";
import { detailFor, DETAILS, plain, PRIVATE_BOX } from "./details";
import { CHOICES } from "./formDetails";
import { pickOption } from "./options";
import { bare, clauses, hideNumbers, readClause, type Spoken } from "./spoken";

const NAMES = ["name", "father_name", "mother_name", "spouse_name", "name_ta"];
/** Words of a remark about a detail, not of its value. */
const REMARK =
  /\b(not|does|do|did|has|have|gets?|works?|different|differs?|match(es)?|mismatch|same|as|per|on|aadhaar|pan|card|certificate|proof|needed|required|spelling|should|must|can|need|give|want|ready|available|later)\b|பொருந்த|வேண்டும்|வேணும்|இல்லை|சான்ற|சான்று|அட்டை/i;
const LINKED = /[:=]|\s(is|என்பது)\s/i;
const SMALL_TALK =
  /^(hi|hello|hey|thanks?|thank you|ok(ay)?|yes|no|done|skip|later|வணக்கம்|நன்றி|சரி|ஆம்|இல்லை)\b/i;

export interface ChatDetails {
  values: Record<string, string>;
  /** Details whose value has the wrong shape, with what it should look like. */
  wrong: Spoken[];
  /** The part of the message that gave no detail. */
  rest: string;
}

/** "Mobile number" on one line and the number on the next belong together. */
function joinLines(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const isLabel = (l: string) =>
    DETAILS.some((d) => [d.en, d.ta].some((n) => plain(n) === plain(l)));
  return lines
    .map((l, i) => l + (isLabel(l) && lines[i + 1] ? ": " : "\n"))
    .join("")
    .trim();
}

function sure(one: Spoken, clause: string, missing: string[]): Spoken | null {
  const { key, value } = one;
  if (!key) return null;
  if (one.wrong) return /[\d@]/.test(value) ? one : null;
  if (CHOICES[key]) {
    const n = pickOption(
      CHOICES[key].map((c) => c.value),
      value,
    );
    return n < 0 ? null : { ...one, value: CHOICES[key][n].value };
  }
  if (/[\d@]/.test(value)) return NAMES.includes(key) ? null : one;
  if (REMARK.test(value) || value.split(/\s+/).length > 5) return null;
  if (NAMES.includes(key) && !/name|பெயர்/i.test(clause)) return null;
  const short = value.split(/\s+/).length <= 3;
  return LINKED.test(clause) || (missing.includes(key) && short) ? one : null;
}

export function detailsIn(text: string, missing: string[]): ChatDetails {
  const values: Record<string, string> = {};
  const wrong: Spoken[] = [];
  const rest: string[] = [];
  const all = joinLines(text);
  if (PRIVATE_BOX.test(all)) return { values, wrong, rest: text };
  const address = all.match(
    /^(?:the )?(?:full |home )?(?:address|முகவரி)\s*(?:is|:|=|-)?\s+(.*\d.*,.*)$/is,
  );
  if (address) return { values: splitAddress(address[1]), wrong, rest: "" };
  for (const clause of clauses(all)) {
    const asked = /\?\s*$/.test(clause);
    const read = asked ? null : (readClause(clause, []) ?? bare(clause, []));
    const one = read && sure(read, clause, missing);
    if (!one) rest.push(clause);
    else if (one.wrong) wrong.push(one);
    else values[one.key!] = one.value;
  }
  // Only one detail is open, so a word or two is its value.
  const [only] = missing;
  if (
    missing.length === 1 &&
    rest.length === 1 &&
    !Object.keys(values).length &&
    !wrong.length &&
    rest[0].split(/\s+/).length <= 3 &&
    !/[?\d]/.test(rest[0]) &&
    !SMALL_TALK.test(rest[0]) &&
    !REMARK.test(rest[0]) &&
    !detailFor(rest[0])
  ) {
    const one = sure(
      { key: only, row: null, value: rest[0] },
      `${only.replaceAll("_", " ")}: ${rest[0]}`,
      missing,
    );
    if (one) return { values: { [only]: one.value }, wrong, rest: "" };
  }
  return { values, wrong, rest: rest.join(", ") };
}

/** The words AI may see: long numbers and email addresses are left out. */
export const forAi = (text: string) =>
  hideNumbers(text.replace(/\S+@\S+/g, "(email)")).text;
