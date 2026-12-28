import { readDate } from "./compare";
import {
  CUSTOM,
  detailFor,
  plain,
  PRIVATE_BOX,
  type Customer,
  type CustomerFile,
} from "./details";
import type { Doc, Fields, Output, Service } from "./types";
import { KIND } from "./words";

const pad = (n: number) => String(n).padStart(2, "0");
/** A printed date as 1998-04-12. Text that is no date stays as it is. */
export function isoDate(text: string): string {
  const d = readDate(text);
  return d ? `${d.year}-${pad(d.month)}-${pad(d.day)}` : text.trim();
}

/** Cuts an address into the parts most forms ask for. What is not certain is left out. */
export function splitAddress(address: string): Record<string, string> {
  const out: Record<string, string> = { address: address.trim() };
  const pin = address.match(/\b(\d{3})\s?(\d{3})\b(?!.*\b\d{3}\s?\d{3}\b)/);
  if (pin) out.pincode = pin[1] + pin[2];
  // An Aadhaar names the parts: "VTC: Omalur, District: Salem, State: Tamil Nadu".
  const named = (label: string) =>
    address
      .match(new RegExp(`\\b${label}\\s*:\\s*([^,\\n]+)`, "i"))?.[1]
      .replace(/[-.\s]+$/, "")
      .trim() ?? "";
  const labels = {
    village: named("vtc"),
    taluk: named("sub ?-?district"),
    district: named("(?<!sub ?-?)district"),
    state: named("state"),
  };
  const parts = address
    .replace(pin?.[0] ?? "", "")
    .split(",")
    .map((p) => p.replace(/[-.\s]+$/, "").trim())
    .filter(Boolean);
  const take = (test: RegExp) => {
    const i = parts.findIndex((p) => test.test(p));
    return i < 0 ? "" : parts.splice(i, 1)[0];
  };
  take(/^(c|s|d|w)\/o\b/i);
  const state = take(/^tamil ?nadu$|^தமிழ்நாடு$/i);
  if (state) out.state = "Tamil Nadu";
  const district = take(/\b(district|dist|dt)\b|மாவட்டம்/i);
  if (district)
    out.district = district
      .replace(/\b(district|dist|dt)\b\.?|மாவட்டம்/i, "")
      .trim();
  const taluk = take(/\b(taluk|tk)\b|வட்டம்/i);
  if (taluk) out.taluk = taluk.replace(/\b(taluk|tk)\b\.?|வட்டம்/i, "").trim();
  const first = parts[0]?.match(
    /^(?:no\.?\s*)?(\d+[A-Za-z]?(?:[/-]\d+[A-Za-z]?)?)\s+(.+)$/i,
  );
  if (first) {
    out.house = first[1];
    if (/street|st\b|road|nagar|lane|தெரு|சாலை/i.test(first[2]))
      out.street = first[2];
    parts.shift();
  }
  // An Aadhaar puts the door number and the street between commas of their own.
  if (
    !out.house &&
    /^(no\.? ?)?\d+[a-z]?([/-]\d+[a-z]?)?$/i.test(parts[0] ?? "")
  ) {
    out.house = parts.shift()!.replace(/^no\.? ?/i, "");
    if (/street|\bst\b|road|nagar|lane|தெரு|சாலை/i.test(parts[0] ?? ""))
      out.street = parts.shift()!;
  }
  // What is left ends with the place, once the door and street before it are known.
  const last = parts.at(-1);
  if (last && (out.house || parts.length > 1) && (out.district || out.state))
    if (!/[\d:]/.test(last)) out.village = last;
  for (const [k, v] of Object.entries(labels)) if (v) out[k] = v;
  return out;
}

const PARTS = [
  "mother_name",
  "spouse_name",
  "gender",
  "house",
  "street",
  "village",
  "taluk",
  "district",
  "state",
  "pincode",
  "community",
  "religion",
  "birth_place",
  "income",
  "mobile",
  "email",
  "aadhaar",
  "pan",
  "bank_account",
  "ifsc",
] as const satisfies (keyof Fields)[];

/** Papers that an Indian office gives. With one of them a form's "Indian citizen" is suggested. */
const INDIAN = [
  "passport",
  "voter_id",
  "aadhaar",
  "birth_certificate",
  "community_certificate",
  "nativity_certificate",
];

/** What was read on the pages of one paper. */
const readOn = (docs: Doc[]): Fields =>
  Object.fromEntries(
    docs.flatMap((d) => Object.entries(d.fields).filter(([, v]) => v)),
  );

/**
 * Saved papers that this service can use again: the customer's own, one of each kind, and
 * papers of the family only when they were prepared for the same line of the same service.
 */
export function papersToReuse(c: Customer, service: Service | null) {
  const seen = new Set<string>();
  return c.files.filter((f) => {
    const same =
      service !== null && f.service === service.id && f.need !== undefined;
    const own =
      (f.role ?? "applicant") === "applicant" &&
      f.kind in KIND &&
      f.kind !== "other";
    const key = same ? f.need! : f.kind;
    if (!(same || own) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Saved customers whom a typed line names: by mobile number, by full name, or by first name. */
export function customersIn(text: string, all: Customer[]) {
  const line = ` ${plain(text)} `;
  const digits = text.replace(/[\s-]/g, "");
  const named = (part: string) => part.length > 3 && line.includes(` ${part} `);
  const names = (c: Customer) =>
    [c.fields.name, c.fields.name_ta].flatMap((n) => (n ? [plain(n)] : []));
  const sure = all.filter(
    (c) =>
      (c.fields.mobile?.length === 10 && digits.includes(c.fields.mobile)) ||
      names(c).some((n) => n.includes(" ") && named(n)),
  );
  const maybe = sure.length
    ? []
    : all.filter((c) => names(c).some((n) => named(n.split(" ")[0])));
  return { sure, maybe };
}

/** The same line without names and numbers of these customers. AI gets only this. */
export function withoutCustomers(text: string, all: Customer[]): string {
  const words = new Set(
    all.flatMap((c) =>
      [c.fields.name, c.fields.name_ta].flatMap((n) =>
        n ? plain(n).split(" ") : [],
      ),
    ),
  );
  return text
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g, " ")
    .split(/\s+/)
    .filter((w) => !words.has(plain(w)))
    .join(" ")
    .trim();
}

/** Makes a customer from papers the agent read and the operator checked. */
export function fromCase(
  docs: Doc[],
  outputs: Record<string, Output>,
  service: Service | null,
  known: Customer | null,
  /** Clean copies of papers that belong to no requirement, and of every photo and signature. */
  copies: { doc: Doc; blob: Blob }[] = [],
  /** What the operator typed or chose. It wins over what was read. */
  details: Record<string, string> = {},
): Customer {
  const own = docs.filter((d) => d.role === "applicant");
  const first = (key: keyof Fields) =>
    own.map((d) => d.fields[key]?.trim()).find(Boolean) ?? "";
  const address = first("address");
  const read: Record<string, string> = {
    name: first("name"),
    father_name: first("father_name"),
    date_of_birth: isoDate(first("date_of_birth")),
    ...(address ? splitAddress(address) : {}),
  };
  // The model sees where a printed address breaks, so its parts win over a cut at the commas.
  for (const key of PARTS) {
    const value = first(key);
    if (value)
      read[key] =
        key === "pincode" || key === "aadhaar"
          ? value.replace(/\s/g, "")
          : // Lists on portals say "Salem", not "Salem District".
            value.replace(/[\s,]+(district|taluk|dt|tk|மாவட்டம்|வட்டம்)\.?$/i, "");
  }
  if (own.some((d) => d.kind && INDIAN.includes(d.kind)))
    read.citizen = "Indian";
  const files: CustomerFile[] = Object.values(outputs).map((o) => {
    const need = service?.requirements.find((r) => r.id === o.requirementId);
    const doc = docs.find((d) => o.docIds.includes(d.id));
    const kind =
      need && need.media !== "document" ? need.media : (doc?.kind ?? "other");
    return {
      // The size is part of the id, so a changed file is sent to the extension again.
      id: `${o.requirementId}-${o.blob.size}`,
      name: `${o.requirementId}.${o.mime === "application/pdf" ? "pdf" : o.mime.split("/")[1].replace("jpeg", "jpg")}`,
      kind: kind === "other" ? o.requirementId : kind,
      need: o.requirementId,
      title: need?.label_en,
      service: service?.id,
      role: doc?.role ?? "applicant",
      read: readOn(docs.filter((d) => o.docIds.includes(d.id))),
      master: copies.find((c) => o.docIds.includes(c.doc.id))?.blob,
      blob: o.blob,
    };
  });
  const used = new Set(Object.values(outputs).flatMap((o) => o.docIds));
  for (const { doc, blob } of copies) {
    if (used.has(doc.id)) continue;
    const kind = doc.kind && doc.kind !== "other" ? doc.kind : "paper";
    const twins = files.filter((f) => f.kind === kind).length;
    const name = kind + (twins ? `_${twins + 1}` : "");
    files.push({
      id: `${name}-${blob.size}`,
      name: `${name}.${blob.type === "application/pdf" ? "pdf" : "jpg"}`,
      kind,
      role: doc.role,
      read: readOn([doc]),
      blob,
    });
  }
  const fields = { ...known?.fields };
  for (const [k, v] of Object.entries(read)) if (v) fields[k] = v;
  Object.assign(fields, details);
  return {
    ...known,
    id: known?.id ?? crypto.randomUUID(),
    at: Date.now(),
    fields,
    guessed: known?.guessed,
    files: [
      ...files,
      ...(known?.files ?? []).filter(
        (f) => !files.some((n) => n.name === f.name),
      ),
    ],
  };
}

/** Rows of a CSV file, or of cells copied from a sheet, which are separated by tabs. */
export function readRows(text: string): string[][] {
  const head = text.slice(0, text.search(/\r?\n|$/));
  const split = head.includes("\t")
    ? "\t"
    : head.includes(";") && !head.includes(",")
      ? ";"
      : ",";
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const end = () => {
    rows[rows.length - 1].push(cell.trim());
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === split) end();
    else if (c === "\n") {
      end();
      rows.push([]);
    } else if (c !== "\r" && c !== "\ufeff") cell += c;
  }
  end();
  return rows.filter((r) => r.some(Boolean));
}

const DAY = 86_400_000;
/** The first sheet of an Excel file. Dates are kept there as a count of days. */
export async function readExcel(bytes: Uint8Array): Promise<string[][]> {
  const { unzipSync, strFromU8 } = await import("fflate");
  let size = 0;
  const files = unzipSync(bytes, {
    filter: (f) =>
      /^xl\/(sharedStrings|styles|worksheets\/sheet1)\.xml$/.test(f.name) &&
      (size += f.originalSize) < 40_000_000,
  });
  const xml = (name: string) =>
    files[name] &&
    new DOMParser().parseFromString(strFromU8(files[name]), "text/xml");
  const sheet = xml("xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("sheet");
  const text = (e: Element) =>
    [...e.getElementsByTagName("t")].map((t) => t.textContent).join("");
  const shared = [
    ...(xml("xl/sharedStrings.xml")?.getElementsByTagName("si") ?? []),
  ].map(text);
  const styles = xml("xl/styles.xml");
  const own = new Set(
    [...(styles?.getElementsByTagName("numFmt") ?? [])]
      .filter((f) => /[dy]/i.test(f.getAttribute("formatCode") ?? ""))
      .map((f) => +f.getAttribute("numFmtId")!),
  );
  const isDate = [
    ...(styles?.getElementsByTagName("cellXfs")[0]?.children ?? []),
  ].map((x) => {
    const id = +(x.getAttribute("numFmtId") ?? 0);
    return (id >= 14 && id <= 17) || own.has(id);
  });
  return [...sheet.getElementsByTagName("row")]
    .map((row) => {
      const cells: string[] = [];
      for (const c of row.getElementsByTagName("c")) {
        const at = (c.getAttribute("r") ?? "").replace(/\d/g, "");
        const column =
          [...at].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
        const raw = c.getElementsByTagName("v")[0]?.textContent ?? "";
        const type = c.getAttribute("t");
        let value = raw;
        if (type === "s") value = shared[+raw] ?? "";
        else if (type === "inlineStr") value = text(c);
        else if (raw && isDate[+(c.getAttribute("s") ?? 0)])
          value = new Date(Date.UTC(1899, 11, 30) + +raw * DAY)
            .toISOString()
            .slice(0, 10);
        cells[column < 0 ? cells.length : column] = value.trim();
      }
      return Array.from(cells, (x) => x ?? "");
    })
    .filter((r) => r.some(Boolean));
}

/** One customer per row. The first row names the columns. Password columns are left out. */
export function fromRows(rows: string[][]): {
  customers: Customer[];
  columns: { title: string; key: string }[];
  refused: string[];
} {
  const [head = [], ...rest] = rows;
  const refused = head.filter((h) => PRIVATE_BOX.test(h));
  const used = new Set<string>();
  const columns = head.map((title) => {
    if (!title || PRIVATE_BOX.test(title)) return { title, key: "" };
    const found = /^(customer|client|applicant)('?s)?( full)?( name)?$/i.test(
      title,
    )
      ? "name"
      : detailFor(title);
    const key = found && !used.has(found) ? found : CUSTOM + title;
    used.add(key);
    return { title, key };
  });
  const customers = rest.flatMap((row) => {
    const fields: Record<string, string> = {};
    columns.forEach(({ key }, i) => {
      const value = row[i]?.trim();
      if (key && value)
        fields[key] = key === "date_of_birth" ? isoDate(value) : value;
    });
    return fields.name
      ? [{ id: crypto.randomUUID(), at: Date.now(), fields, files: [] }]
      : [];
  });
  return { customers, columns: columns.filter((c) => c.key), refused };
}

/** The saved customer this one repeats: the same name with the same mobile number or birth date. */
export function sameCustomer(all: Customer[], c: Customer): Customer | null {
  const name = plain(c.fields.name ?? "");
  return (
    all.find(
      (o) =>
        o.id !== c.id &&
        plain(o.fields.name ?? "") === name &&
        (["mobile", "date_of_birth"] as const).some(
          (k) => c.fields[k] && c.fields[k] === o.fields[k],
        ),
    ) ?? null
  );
}

/** A backup that opens in any sheet program. A cell must never start a formula. */
export function toCsv(all: Customer[], title: (key: string) => string): string {
  const keys = [...new Set(all.flatMap((c) => Object.keys(c.fields)))];
  const safe = (v: string) =>
    `"${(/^[=+\-@\t]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`;
  return (
    "\ufeff" +
    [keys.map(title), ...all.map((c) => keys.map((k) => c.fields[k] ?? ""))]
      .map((r) => r.map(safe).join(","))
      .join("\r\n")
  );
}

export const matchesText = (c: Customer, query: string) => {
  const q = plain(query);
  const digits = query.replace(/\D/g, "");
  return (
    !q ||
    ["name", "name_ta", "village", "father_name"].some((k) =>
      plain(c.fields[k] ?? "").includes(q),
    ) ||
    (digits.length > 2 &&
      (c.fields.mobile ?? "").replace(/\D/g, "").includes(digits))
  );
};
