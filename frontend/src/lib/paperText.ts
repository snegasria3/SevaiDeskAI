import type { Fields } from "./types";

/** Reads the text that a digital PDF already holds. Nothing is sent anywhere for it. */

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
  ["mobile", /\bmobile(?:\s*(?:no|number))?\.?\s*[:-]?\s*([6-9]\d{9})\b/i],
  ["pincode", /\bpin\s*code\s*[:-]\s*(\d{6})\b/i],
];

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
  if (kindFromText(text) === "aadhaar") {
    const numbers = text.match(/(?<!\d[ ]?)\d{4} ?\d{4} ?\d{4}(?![ ]?\d)/g);
    const own = numbers?.map((n) => n.replace(/ /g, "")).find(isAadhaar);
    if (own) fields.aadhaar = own;
  }
  return fields;
}

/** Words that only one kind of paper has. The first that fits wins. */
const KINDS: [string, RegExp][] = [
  ["aadhaar", /unique identification authority|your aadhaar no|\buidai\b/i],
  ["pan", /permanent account number/i],
  ["voter_id", /election commission of india/i],
  ["birth_certificate", /birth certificate|certificate of birth/i],
  ["community_certificate", /community certificate/i],
  ["income_certificate", /income certificate/i],
  ["nativity_certificate", /nativity certificate/i],
  ["death_certificate", /death certificate/i],
  ["mark_sheet", /statement of marks|mark (?:sheet|list)/i],
  ["transfer_certificate", /transfer certificate/i],
];
export const kindFromText = (text: string): string | null =>
  KINDS.find(([, words]) => words.test(text))?.[0] ?? null;

const TIMES =
  "0123456789 1234067895 2340178956 3401289567 4012395678 5987604321 6598710432 7659821043 8765932104 9876543210"
    .split(" ")
    .map((row) => [...row].map(Number));
const SWAP = [1, 5, 7, 6, 2, 8, 3, 0, 9, 4];
/** The last digit of an Aadhaar number checks the others, so a wrong digit is noticed. */
export function isAadhaar(digits: string): boolean {
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  let check = 0;
  [...digits].reverse().forEach((digit, place) => {
    let n = +digit;
    for (let i = 0; i < place % 8; i++) n = SWAP[n];
    check = TIMES[check][n];
  });
  return check === 0;
}
