import { valueOf } from "./details";
import type { Service } from "./types";

/**
 * Details that application forms usually ask for, so the customer is asked once, before the
 * portal is open. These are not requirements: a form may ask for more, or for less.
 */
const BASE = ["name", "father_name", "date_of_birth", "gender", "mobile"];
export const ADDRESS = [
  "house",
  "street",
  "village",
  "taluk",
  "district",
  "state",
  "pincode",
];
const MORE: Record<string, string[]> = {
  certificates: ["mother_name", "community", "occupation", "income"],
  exams: ["mother_name", "email", "community", "qualification"],
  welfare: ["marital", "community", "income", "aadhaar"],
  education: ["mother_name", "email", "community", "income", "aadhaar"],
  // Form 93 for a PAN makes the mother's name, email and Aadhaar number compulsory.
  identity: ["mother_name", "email", "aadhaar"],
  family: ["mother_name", "aadhaar"],
  employment: ["community", "qualification", "aadhaar"],
  business: ["email", "aadhaar", "pan"],
  agriculture: ["community", "aadhaar"],
};

/** What one form asks beyond the usual. */
const BANK = ["bank_account", "ifsc"];
const ONLY: Record<string, string[]> = {
  nativity: ["birth_place"],
  "first-graduate": ["course", "college", "email"],
  "old-age": BANK,
  "widow-pension": BANK,
  "deserted-pension": BANK,
  "disability-pension": BANK,
  "unmarried-pension": BANK,
  "pan-correction": ["pan"],
  pmkisan: ["survey_number", "land_area", ...BANK],
  udyam: ["business_name", "activity", "community", ...BANK],
};

export const detailsFor = (s: Service): string[] => [
  ...new Set([
    ...BASE,
    ...(MORE[s.category] ?? []),
    ...(ONLY[s.id] ?? []),
    ...ADDRESS,
  ]),
];

export const missingDetails = (s: Service, fields: Record<string, string>) =>
  detailsFor(s).filter((k) => !valueOf(fields, k));

/** Answers that lists on portals use. The extension also knows their other spellings. */
export const CHOICES: Record<string, { value: string; ta: string }[]> = {
  activity: [
    { value: "Manufacturing", ta: "உற்பத்தி" },
    { value: "Services", ta: "சேவை" },
    { value: "Trading", ta: "வணிகம்" },
  ],
  gender: [
    { value: "Male", ta: "ஆண்" },
    { value: "Female", ta: "பெண்" },
    { value: "Transgender", ta: "மூன்றாம் பாலினம்" },
  ],
  marital: [
    { value: "Unmarried", ta: "திருமணமாகாதவர்" },
    { value: "Married", ta: "திருமணமானவர்" },
    { value: "Widowed", ta: "கணவரை / மனைவியை இழந்தவர்" },
    { value: "Divorced", ta: "விவாகரத்தானவர்" },
  ],
  community: [
    { value: "BC", ta: "பிற்படுத்தப்பட்டோர் (BC)" },
    { value: "BC (Muslim)", ta: "பிற்படுத்தப்பட்ட முஸ்லிம் (BCM)" },
    { value: "MBC", ta: "மிகவும் பிற்படுத்தப்பட்டோர் (MBC / DNC)" },
    { value: "SC", ta: "ஆதிதிராவிடர் (SC)" },
    { value: "SC (Arunthathiyar)", ta: "அருந்ததியர் (SCA)" },
    { value: "ST", ta: "பழங்குடியினர் (ST)" },
    { value: "General", ta: "பொது (OC)" },
  ],
};

/** What a value must look like, so a slip is noticed here and not on the portal. */
export const SHAPE: Record<string, { test: RegExp; en: string; ta: string }> = {
  mobile: {
    test: /^[6-9]\d{9}$/,
    en: "10 digits, starting with 6 to 9",
    ta: "10 இலக்கங்கள், 6 முதல் 9-இல் தொடங்க வேண்டும்",
  },
  pincode: { test: /^[1-9]\d{5}$/, en: "6 digits", ta: "6 இலக்கங்கள்" },
  aadhaar: { test: /^\d{12}$/, en: "12 digits", ta: "12 இலக்கங்கள்" },
  pan: {
    test: /^[A-Z]{5}\d{4}[A-Z]$/i,
    en: "5 letters, 4 digits, 1 letter",
    ta: "5 எழுத்து, 4 இலக்கம், 1 எழுத்து",
  },
  email: {
    test: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    en: "An email address",
    ta: "மின்னஞ்சல் முகவரி",
  },
  bank_account: {
    test: /^\d{9,18}$/,
    en: "9 to 18 digits",
    ta: "9 முதல் 18 இலக்கங்கள்",
  },
  ifsc: {
    test: /^[A-Z]{4}0[A-Z0-9]{6}$/i,
    en: "4 letters, a zero, 6 more signs",
    ta: "4 எழுத்து, ஒரு 0, மேலும் 6 குறிகள்",
  },
  income: { test: /^\d{1,9}$/, en: "Digits only", ta: "எண்கள் மட்டும்" },
};
/** Spaces people type inside numbers, and commas in amounts. */
export const tidyValue = (key: string, value: string) =>
  [
    "mobile",
    "pincode",
    "aadhaar",
    "pan",
    "income",
    "bank_account",
    "ifsc",
  ].includes(key)
    ? value
        .replace(/[\s,-]/g, "")
        .replace(key === "mobile" ? /^\+?91(?=\d{10}$)/ : /^$/, "")
    : value.trim();
