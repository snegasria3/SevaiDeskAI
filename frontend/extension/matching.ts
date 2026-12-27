/** Decides which detail goes into which box. Words first, then AI for what is left. */
import { api } from "../src/lib/api";
import {
  CUSTOM,
  customKeys,
  detailFor,
  detailName,
  DETAILS,
  plain,
  valueOf,
} from "../src/lib/details";
import { readLimits } from "../src/lib/fileLimits";
import { datePart, type Part } from "../src/lib/options";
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
  /** Who decided: words on the form, an earlier visit, AI, or the operator. */
  how: "words" | "learned" | "ai" | "you" | null;
  state: FillState | "unknown" | "yours" | "waiting" | "too_big";
  /** AI was not certain of the box or worked out the value, so the operator looks first. */
  unsure?: boolean;
  /** The size of the copy that was made for this box. */
  made?: string;
}

const FILES: [string, RegExp][] = [
  ["signature", /signature|\bsign\b|கையொப்ப|கையெழுத்/i],
  ["photo", /photo|passport size|picture of|புகைப்பட/i],
  ["aadhaar", /aadh?aar|ஆதார்/i],
  ["pan", /\bpan\b/i],
  ["ration_card", /ration|family card|குடும்ப அட்டை/i],
  ["voter_id", /voter|\bepic\b|வாக்காளர்/i],
  ["community_certificate", /community|caste|சாதி/i],
  ["income_certificate", /income cert|வருமானச் சான்/i],
  ["salary_certificate", /salary|pay ?slip|சம்பள/i],
  ["birth_certificate", /birth cert|பிறப்புச் சான்/i],
  ["mark_sheet", /mark ?(sheet|list)|மதிப்பெண்/i],
  ["transfer_certificate", /transfer cert|மாற்றுச் சான்/i],
  ["bank_passbook", /passbook|bank|வங்கி/i],
  ["declaration", /declaration|உறுதிமொழி/i],
  ["address_proof", /address|residence|முகவரி/i],
];

function fileFor(label: string, person: Person | null): string | null {
  const own = person?.files.find((f) => plain(label).includes(plain(f.kind)));
  const kind = own?.kind ?? FILES.find(([, words]) => words.test(label))?.[0];
  return kind ? "file:" + kind : null;
}

/** "candidateName" and "candidate_name" as words. */
const asWords = (hint: string) =>
  hint.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-.[\]]+/g, " ");

const partOfName = (label: string): Part | null =>
  /first name|given name/i.test(label)
    ? "first"
    : /middle name/i.test(label)
      ? "middle"
      : /last name|surname/i.test(label)
        ? "last"
        : null;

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
): Row[] {
  const custom = customKeys(person?.fields ?? {});
  let date: string | null = null;
  return page.boxes.map((box): Row => {
    const row: Row = {
      box,
      key: null,
      part: null,
      fixed: null,
      how: null,
      state: "waiting",
    };
    if (box.yours) return { ...row, state: "yours" };
    const known = form?.rules.find((r) => sameMark(r.mark, box.mark));
    if (known)
      return {
        ...row,
        key: known.key,
        part: known.part,
        fixed: known.fixed,
        how: "learned",
      };
    const { label, hint } = box.mark;
    if (box.type === "file") row.key = fileFor(label || asWords(hint), person);
    else {
      row.part = datePart(box.options);
      row.key = detailFor(label, custom) ?? detailFor(asWords(hint), custom);
      // Day, month and year often share one label, or have none of their own.
      if (row.part) row.key = row.key === "date_of_birth" ? row.key : date;
      else row.part = row.key?.endsWith("name") ? partOfName(label) : null;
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
  if (r.key.startsWith("file:"))
    return person.files.find((f) => f.kind === r.key!.slice(5))?.name ?? "";
  return valueOf(person.fields, r.key);
};

/** The value, and the file itself when the box wants one. */
export async function toFill(
  row: Row,
  person: Person | null,
  /** What the portal complained about after the first try. */
  complaint = "",
): Promise<Fill & { made?: string }> {
  const note = person?.files.find((f) => "file:" + f.kind === row.key);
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
    part: row.once ? null : row.part,
    file: null,
  };
}

/** What to remember about a form, so the next visit needs no thinking. */
export const learn = (rows: Row[]): Rule[] =>
  rows
    .filter((r) => (r.key || r.fixed !== null) && !r.unsure)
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

export const isCustom = (key: string) => key.startsWith(CUSTOM);
