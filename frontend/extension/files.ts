/** Decides which of the customer's papers goes into an upload box. */
import { plain } from "../src/lib/details";
import type { FileNote, Person } from "./store";

/** Boxes that take a proof of something, and the papers that prove it, best first. */
const PROOFS: Record<string, { box: RegExp; need: RegExp; kinds: string[] }> = {
  birth_proof: {
    box: /(proof|evidence).*(birth|\bage\b|\bdob\b)|(birth|\bage\b|\bdob\b).*(proof|evidence)|(பிறந்த தேதி|வயது).*சான்று/i,
    need: /^(dob|age)\b|birth/,
    // Aadhaar is left out: the PAN list does not take it as proof of a birth date.
    kinds: [
      "birth_certificate",
      "mark_sheet",
      "transfer_certificate",
      "passport",
      "driving_licence",
      "voter_id",
    ],
  },
  identity_proof: {
    box: /(proof|evidence).*(identity|\bid\b)|(identity|\bid\b|photo id).*(proof|evidence)|\bpoi\b|அடையாள.*சான்று/i,
    need: /^identity/,
    kinds: [
      "aadhaar",
      "voter_id",
      "passport",
      "driving_licence",
      "ration_card",
      "pan",
    ],
  },
  address_proof: {
    box: /(proof|evidence).*(address|residence)|(address|residence).*(proof|evidence)|\bpoa\b|முகவரி.*சான்று/i,
    need: /^(address|residence)/,
    kinds: [
      "address_proof",
      "ration_card",
      "aadhaar",
      "voter_id",
      "driving_licence",
      "passport",
      "bill",
      "bank_passbook",
    ],
  },
};

/** Boxes that name one paper. */
const PAPERS: [string, RegExp][] = [
  ["signature", /signature|\bsign\b|கையொப்ப|கையெழுத்/i],
  ["photo", /photo(?!.?(copy|id))|passport size|picture of|புகைப்பட/i],
  ["aadhaar", /aadh?aar|ஆதார்/i],
  ["pan", /\bpan\b/i],
  ["ration_card", /ration|family card|smart card|குடும்ப அட்டை/i],
  ["voter_id", /voter|\bepic\b|வாக்காளர்/i],
  ["driving_licence", /driving|ஓட்டுநர்/i],
  ["passport", /passport|பாஸ்போர்ட்/i],
  ["community_certificate", /community|caste|சாதி/i],
  ["income_certificate", /income cert|வருமானச் சான்/i],
  ["nativity_certificate", /nativity|பிறப்பிட/i],
  ["salary_certificate", /salary|pay ?slip|சம்பள/i],
  ["birth_certificate", /birth cert|பிறப்புச் சான்/i],
  ["death_certificate", /death|இறப்பு/i],
  ["mark_sheet", /mark ?(sheet|list|statement)|matriculation|மதிப்பெண்/i],
  ["transfer_certificate", /transfer cert|மாற்றுச் சான்/i],
  ["bank_passbook", /passbook|bank|வங்கி/i],
  ["land_record", /\bland\b|patta|chitta|நில/i],
  ["declaration", /declaration|உறுதிமொழி/i],
  ["address_proof", /address|residence|முகவரி/i],
];

/** Words that many papers share, so they say nothing about which one is meant. */
const COMMON = new Set(
  "upload attach copy file document documents certificate card proof details latest scanned self signed your applicant the and for of or a an".split(
    " ",
  ),
);
const wordsOf = (text: string) =>
  plain(text)
    .split(" ")
    .filter((w) => w.length > 2 && !COMMON.has(w));

/** The file behind a key such as "file:address_proof". Any other key is a detail, never a file. */
export function fileFrom(
  person: Person | null,
  key: string,
): FileNote | undefined {
  if (!key.startsWith("file:")) return undefined;
  const files = person?.files ?? [];
  const want = key.slice(5);
  const proof = PROOFS[want];
  const own = files.find((f) => f.need === want || f.kind === want);
  if (!proof) return own;
  // The paper prepared for this very line comes before any other that would do.
  return (
    files.find((f) => proof.need.test(f.need ?? "")) ??
    own ??
    proof.kinds
      .map((kind) => files.find((f) => f.kind === kind))
      .find((f) => f !== undefined)
  );
}

/** Which file a box asks for, or null when its words do not say. */
export function fileFor(label: string, person: Person | null): string | null {
  const files = person?.files ?? [];
  // A paper prepared under the very words of the box, the longest first. "Signed Aadhaar consent
  // form" is not the Aadhaar card.
  const said = plain(label);
  const [exact] = files
    .filter((f) => f.need && f.title && said.includes(plain(f.title)))
    .sort((a, b) => b.title!.length - a.title!.length);
  if (exact) return "file:" + exact.need;
  const proof = Object.keys(PROOFS).find((k) => PROOFS[k].box.test(label));
  if (proof) return "file:" + proof;
  const own = files.find((f) => plain(label).includes(plain(f.kind)));
  if (own) return "file:" + own.kind;
  const kind = PAPERS.find(([, words]) => words.test(label))?.[0];
  if (kind && fileFrom(person, "file:" + kind)) return "file:" + kind;
  // Lists of papers name them in the words of the checklist, such as "Trade and TIN details".
  const asked = new Set(wordsOf(label));
  const scored = files
    .filter((f) => f.need && f.title)
    .map((f) => {
      const title = wordsOf(f.title!);
      const same = title.filter((w) => asked.has(w)).length;
      return { need: f.need!, share: title.length ? same / title.length : 0 };
    })
    .sort((a, b) => b.share - a.share);
  if (scored[0]?.share >= 0.6 && scored[0].share > (scored[1]?.share ?? 0))
    return "file:" + scored[0].need;
  return kind ? "file:" + kind : null;
}
