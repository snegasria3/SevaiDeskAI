/** Decides which detail goes into which box. Words first, then AI for what is left. */
import { api } from "../src/lib/api";
import { choiceFor } from "../src/lib/choices";
import {
  customKeys,
  detailFor,
  detailName,
  DETAILS,
  valueOf,
} from "../src/lib/details";
import { readLimits } from "../src/lib/fileLimits";
import { namePartOf, splitName } from "../src/lib/names";
import { datePart, type Part } from "../src/lib/options";
import { fileFor, fileFrom } from "./files";
import { fitFile } from "./fit";
import type { Box, FillState, Mark } from "./shapes";
import type { Fill, Page, Seen } from "./portal";
import { fileOf, type Form, type Person, type Rule } from "./store";

export interface Row {
  box: Seen<Box>;
  key: string | null;
  part: Part | null;
  fixed: string | null;
  /** The operator's choice for this customer only. It is not learned. */
  once?: string;
  /** Who decided: words on the form, the open application, an earlier visit, AI, the operator. */
  how: "words" | "service" | "learned" | "ai" | "you" | null;
  state: FillState | "unknown" | "yours" | "waiting" | "too_big";
  /** AI was not certain of the box or worked out the value, so the operator looks first. */
  unsure?: boolean;
  /** The size of the copy that was made for this box. */
  made?: string;
}

/** "candidateName" and "candidate_name" as words. */
const asWords = (hint: string) =>
  hint.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-.[\]]+/g, " ");

/** "Father's details: First name" asks for the father, not for the applicant. */
const SECTION_OF =
  /^(name of |details of )?(the )?(father|mother|spouse|husband)|^(father|mother|spouse|husband)('?s)? /i;
const whose = (key: string | null, section: string) =>
  key === "name" && SECTION_OF.test(section)
    ? (detailFor(section) ?? key)
    : key;

export const sameMark = (a: Mark, b: Mark) =>
  a.type === b.type &&
  a.label === b.label &&
  a.section === b.section &&
  a.hint === b.hint &&
  a.nth === b.nth;

/** Matches the boxes of a page without AI. */
export function matchPage(
  page: Page,
  person: Person | null,
  form: Form | null,
  /** The application that is being filled, when the web app opened this page for it. */
  service = "",
): Row[] {
  const custom = customKeys(person?.fields ?? {});
  let date: string | null = null;
  const rows = page.boxes.map((box): Row => {
    const row: Row = {
      box,
      key: null,
      part: null,
      fixed: null,
      how: null,
      state: "waiting",
    };
    if (box.yours) return { ...row, state: "yours" };
    const { label, hint } = box.mark;
    const namePart = namePartOf(label) ?? namePartOf(asWords(hint));
    // Not learned: the next application on this form may be of another kind.
    const set = choiceFor(service, box.options);
    if (set) return { ...row, fixed: set, how: "service" };
    const known = form?.rules.find((r) => sameMark(r.mark, box.mark));
    if (known)
      return {
        ...row,
        key: known.key,
        part: known.part ?? (known.key?.endsWith("name") ? namePart : null),
        fixed: known.fixed,
        how: "learned",
      };
    if (box.type === "file") row.key = fileFor(label || asWords(hint), person);
    else {
      row.part = datePart(box.options);
      row.key = whose(
        detailFor(label, custom) ?? detailFor(asWords(hint), custom),
        box.mark.section,
      );
      // Day, month and year often share one label, or have none of their own.
      if (row.part) row.key = row.key === "date_of_birth" ? row.key : date;
      else if (row.key?.endsWith("name")) row.part = namePart;
      if (
        box.type !== "text" &&
        box.type !== "date" &&
        !box.options.length &&
        box.type !== "select"
      )
        row.key = null;
    }
    date = row.key === "date_of_birth" ? row.key : date;
    return {
      ...row,
      how: row.key ? "words" : null,
      state: row.key ? "waiting" : "unknown",
    };
  });
  return rows.map((r) => {
    if (r.part !== "last" || !r.key || !person) return r;
    const value = person.fields[r.key] ?? "";
    // Portals refuse initials in a name, so the written out one is looked at first.
    if (splitName(value).initial)
      return { ...r, unsure: r.key !== "name" || !person.fields.surname };
    // Where only the last name is a must, a person with one name has it there.
    const first = rows.find((x) => x.part === "first" && x.key === r.key);
    const single = r.box.required && !first?.box.required;
    return single && !/\s/.test(value.trim()) ? { ...r, part: null } : r;
  });
}

/** Asks AI about boxes whose words are unclear. It sees the form's words and names of details. */
export async function matchWithAi(
  rows: Row[],
  person: Person | null,
  signal: AbortSignal,
): Promise<Row[]> {
  const unclear = rows
    .filter(
      (r) =>
        r.state === "unknown" && !["file", "checkbox"].includes(r.box.type),
    )
    .slice(0, 40);
  if (!unclear.length) return rows;
  const keys = [
    ...DETAILS.map((d) => d.key),
    ...customKeys(person?.fields ?? {}),
  ];
  const { matches } = await api.match(
    unclear.map((r, i) => ({
      id: i + 1,
      label: r.box.mark.label || asWords(r.box.mark.hint),
      section: r.box.mark.section,
      options: r.box.options.slice(0, 12).map((o) => o.slice(0, 60)),
    })),
    keys.map((key) => ({
      key: key.slice(0, 80),
      name: detailName(key, "en").slice(0, 80),
    })),
    signal,
  );
  const found = new Map(
    matches.flatMap((m) => {
      const r = unclear[m.id - 1];
      return r ? [[r.box.id, m] as const] : [];
    }),
  );
  return rows.map((r) => {
    const m = found.get(r.box.id);
    return m
      ? { ...r, key: m.key, unsure: !m.sure, how: "ai", state: "waiting" }
      : r;
  });
}

export const rowValue = (r: Row | Rule, person: Person | null): string => {
  if ("once" in r && r.once) return r.once;
  if (r.fixed !== null) return r.fixed;
  if (!r.key || !person) return "";
  if (r.key.startsWith("file:")) return fileFrom(person, r.key)?.name ?? "";
  const value = valueOf(person.fields, r.key);
  if (r.part !== "first" && r.part !== "middle" && r.part !== "last")
    return value;
  // Only the applicant's father is known, so only their initial can be written out.
  const own = r.key === "name" ? person.fields : {};
  const cut = splitName(value, own.father_name);
  return (cut.initial && r.part === "last" && own.surname) || cut[r.part];
};
/** The page itself cuts only a date. A name is cut here, where the father's name is known. */
export const partFor = (r: Row): Part | null =>
  r.once || ["first", "middle", "last"].includes(r.part ?? "") ? null : r.part;

/** The value, and the file itself when the box wants one. */
export async function toFill(
  row: Row,
  person: Person | null,
  /** What the portal complained about after the first try. */
  complaint = "",
): Promise<Fill & { made?: string }> {
  const note = row.key ? fileFrom(person, row.key) : undefined;
  const own = note && person ? await fileOf(person.id, note.id) : null;
  if (own && note) {
    const fit = await fitFile(
      own,
      note.kind,
      readLimits(complaint || row.box.note, row.box.accept),
    );
    return {
      id: row.box.id,
      value: fit.file.name,
      part: null,
      file: fit.file,
      made: `${Math.max(1, Math.round(fit.bytes / 1000))} KB`,
    };
  }
  return {
    id: row.box.id,
    value: rowValue(row, person),
    part: partFor(row),
    file: null,
  };
}

/** What to remember about a form, so the next visit needs no thinking. */
export const learn = (rows: Row[]): Rule[] =>
  rows
    .filter(
      (r) => (r.key || r.fixed !== null) && !r.unsure && r.how !== "service",
    )
    .map(({ box, key, part, fixed }) => ({
      mark: box.mark,
      type: box.type,
      key,
      part,
      fixed,
    }));

export const pathOf = (url: string) => {
  const u = new URL(url);
  // Long numbers in an address may belong to a customer.
  return u.pathname.replace(/\d{5,}/g, "#");
};
export const formFor = (forms: Form[], page: Page) => {
  const { origin } = new URL(page.url);
  const here = forms.filter(
    (f) => f.origin === origin && f.path === pathOf(page.url),
  );
  return (
    here.find((f) => f.title === page.title) ??
    here.find((f) =>
      f.rules.some((r) => page.boxes.some((b) => sameMark(b.mark, r.mark))),
    ) ??
    null
  );
};
