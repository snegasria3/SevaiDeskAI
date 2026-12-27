import type { Doc, Fields } from "./types";

export interface Conflict {
  id: string;
  field: "name" | "date_of_birth" | "father_name";
  role: string;
  /** "different" values disagree. "review" values may be the same person written another way. */
  level: "different" | "review";
  reason:
    | "value"
    | "initials"
    | "spelling"
    | "script"
    | "date_order"
    | "two_readings";
  items: { docId: string; value: string }[];
}

const TITLES =
  /^(mr|mrs|ms|miss|selvi|thiru|tmt|smt|shri|sri|dr|திரு|திருமதி|செல்வி)\.?\s+/i;

function words(name: string): string[] {
  return name
    .normalize("NFC")
    .toLowerCase()
    .replace(TITLES, "")
    .replace(/[^\p{L}\p{M}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        next[j - 1] + 1,
        row[j] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length];
}

const tamil = (s: string) => /[\u0b80-\u0bff]/.test(s);

/** null means the names match. Otherwise says why a person should look. */
export function compareNames(a: string, b: string): Conflict["reason"] | null {
  const x = words(a);
  const y = words(b);
  if (
    x.join("") === y.join("") ||
    [...x].sort().join(" ") === [...y].sort().join(" ")
  )
    return null;
  if (tamil(a) !== tamil(b)) return "script";
  const full = (w: string[]) => w.filter((t) => t.length > 1).sort();
  const initials = (w: string[]) => w.filter((t) => t.length === 1);
  if (initials(x).length || initials(y).length) {
    const [short, long] = full(x).length <= full(y).length ? [x, y] : [y, x];
    const rest = full(long).filter((t) => !full(short).includes(t));
    const covered = full(short).every((t) => full(long).includes(t));
    if (
      covered &&
      initials(short).every(
        (i) => rest.some((t) => t[0] === i) || initials(long).includes(i),
      )
    )
      return "initials";
    if (covered && !rest.length) return "initials";
  }
  const [p, q] = [x.join(""), y.join("")];
  return distance(p, q) <=
    Math.max(1, Math.floor(Math.max(p.length, q.length) * 0.2))
    ? "spelling"
    : "value";
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

/** Every calendar date a printed value could mean. Indian documents put the day first. */
export function readDate(
  text: string,
): { day: number; month: number; year: number; swap: boolean } | null {
  const named = text
    .toLowerCase()
    .match(/(\d{1,2})[\s./-]*([a-z]{3})[a-z]*[\s.,/-]*(\d{4})/);
  if (named) {
    const month = MONTHS.indexOf(named[2]) + 1;
    return month
      ? { day: +named[1], month, year: +named[3], swap: false }
      : null;
  }
  const iso = text.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  const [day, month, year] = iso
    ? [+iso[3], +iso[2], +iso[1]]
    : (text.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})/) ?? [])
        .slice(1)
        .map(Number);
  if (!day || !month || !year) return null;
  if (month > 12 && day <= 12)
    return { day: month, month: day, year, swap: true };
  return month <= 12 && day <= 31 ? { day, month, year, swap: false } : null;
}

export function compareDates(a: string, b: string): Conflict["reason"] | null {
  const x = readDate(a);
  const y = readDate(b);
  if (!x || !y)
    return a.replace(/\s/g, "") === b.replace(/\s/g, "") ? null : "value";
  if (x.year === y.year && x.month === y.month && x.day === y.day)
    return x.swap || y.swap ? "date_order" : null;
  if (x.year === y.year && x.day === y.month && x.month === y.day)
    return "date_order";
  return "value";
}

const LABELS: [keyof Fields, RegExp][] = [
  [
    "father_name",
    /^\s*(?:father(?:'s)?(?:\s+name)?|s\/o|d\/o|தந்தை(?:\s*பெயர்|யின் பெயர்)?)\s*[:-]\s*(.+)$/i,
  ],
  [
    "name",
    /^\s*(?:name(?:\s+of\s+[a-z ]+)?|applicant name|பெயர்|விண்ணப்பதாரர் பெயர்)\s*[:-]\s*(.+)$/i,
  ],
  [
    "date_of_birth",
    /^\s*(?:date of birth|dob|birth date|பிறந்த தேதி)\s*[:-]\s*(.+)$/i,
  ],
  ["address", /^\s*(?:address|முகவரி)\s*[:-]\s*(.+)$/i],
  [
    "monthly_income",
    /^\s*(?:monthly (?:income|salary)|gross salary|மாத வருமானம்)\s*[:-]\s*(.+)$/i,
  ],
];

/** Reads labelled lines from text already in a digital PDF. No AI is involved. */
export function fieldsFromText(text: string): Fields {
  const fields: Fields = {};
  for (const line of text.split("\n"))
    for (const [key, pattern] of LABELS) {
      const value = line.match(pattern)?.[1].trim();
      if (value && !fields[key]) {
        fields[key] = value.slice(0, 200);
        break;
      }
    }
  return fields;
}

/** The one of two readings that a third reader also saw, or null when it helps neither. */
function agreed(
  a: string,
  b: string,
  third: string | undefined,
  compare: typeof compareNames,
): string | null {
  const same = third?.trim()
    ? [a, b].filter((v) => !compare(v, third.trim()))
    : [];
  return same.length === 1 ? same[0] : null;
}

/** What two of the three readers of one page agree on. Papers that differ are never settled here. */
export function settle(doc: Doc, third: Fields): Partial<Doc> {
  const fields = { ...doc.fields };
  for (const { field, items } of findConflicts([doc])) {
    const compare = field === "date_of_birth" ? compareDates : compareNames;
    const right = agreed(items[0].value, items[1].value, third[field], compare);
    if (right) fields[field] = right;
  }
  return { fields, readings: { ...doc.readings, third } };
}

/** Compares documents only within the same person's role. */
export function findConflicts(docs: Doc[]): Conflict[] {
  const conflicts: Conflict[] = [];
  // Two models read the same page. Where they differ, one of them misread it.
  for (const d of docs) {
    const { eye, reader, third } = d.readings;
    if (!eye || !reader || d.fieldSource !== "sarvam") continue;
    for (const field of ["name", "date_of_birth", "father_name"] as const) {
      const [a, b] = [eye[field]?.trim(), reader[field]?.trim()];
      if (!a || !b || d.fields[field] !== reader[field]) continue;
      const compare = field === "date_of_birth" ? compareDates : compareNames;
      if (!compare(a, b)) continue;
      if (agreed(a, b, third?.[field], compare)) continue;
      conflicts.push({
        id: ["read", field, d.id, a, b].join("|"),
        field,
        role: d.role,
        reason: "two_readings",
        level: "review",
        items: [
          { docId: d.id, value: b },
          { docId: d.id, value: a },
        ],
      });
    }
  }
  const check = (
    field: Conflict["field"],
    role: string,
    entries: { docId: string; value: string }[],
    compare: (a: string, b: string) => Conflict["reason"] | null,
  ) => {
    for (let i = 0; i < entries.length; i++)
      for (let j = i + 1; j < entries.length; j++) {
        const reason = compare(entries[i].value, entries[j].value);
        if (!reason) continue;
        const items = [entries[i], entries[j]];
        conflicts.push({
          // Values are part of the id, so editing one reopens the question.
          id: [field, role, ...items.flatMap((x) => [x.docId, x.value])].join(
            "|",
          ),
          field,
          role,
          reason,
          level: reason === "value" ? "different" : "review",
          items,
        });
      }
  };
  for (const role of new Set(docs.map((d) => d.role))) {
    const group = docs.filter((d) => d.role === role);
    const values = (key: keyof Fields) =>
      group.flatMap((d) =>
        d.fields[key]?.trim()
          ? [{ docId: d.id, value: d.fields[key]!.trim() }]
          : [],
      );
    check("name", role, values("name"), compareNames);
    check("date_of_birth", role, values("date_of_birth"), compareDates);
    const fathers = values("father_name");
    // The father's own document should agree with the father named on the applicant's.
    if (role === "applicant")
      fathers.push(
        ...docs.flatMap((d) =>
          d.role === "father" && d.fields.name
            ? [{ docId: d.id, value: d.fields.name }]
            : [],
        ),
      );
    check("father_name", role, fathers, compareNames);
  }
  return conflicts;
}
