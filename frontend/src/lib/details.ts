import type { Fields, Lang } from "./types";
import { inLang } from "./lang";

/** What is known about one customer. Values are plain text; dates are kept as 1998-04-12. */
export interface CustomerFile {
  id: string;
  name: string;
  /** What the paper is, such as "photo". The same words as a paper read by the agent. */
  kind: string;
  /** The line of the checklist it was prepared for, by id and in English. */
  need?: string;
  title?: string;
  /** The service it was prepared for, and whose paper it is. */
  service?: string;
  role?: string;
  /** What was read on it, so it need not be read again. */
  read?: Fields;
  /** A photo or signature before it was cut to the size of one portal. */
  master?: Blob;
  blob: Blob;
}
export interface Customer {
  id: string;
  at: number;
  fields: Record<string, string>;
  files: CustomerFile[];
  /** Details AI worked out. The operator confirms each one before it goes into a form. */
  guessed?: string[];
  /** An invented customer, for practice. */
  trial?: true;
  /** The service they came for last, by id. A form may ask what kind of application it is. */
  wants?: string;
}

interface Detail {
  key: string;
  /** Its words are enough, even next to a word such as "bank" or "college". */
  sure?: true;
  en: string;
  ta: string;
  /** Words on a form or a sheet that ask for this detail. */
  words: RegExp;
  /** Shown as dots until asked for. */
  hidden?: boolean;
  type?: "date" | "tel" | "email" | "number";
}

/** The first match wins, so narrow words come before wide ones. */
export const DETAILS: Detail[] = [
  {
    key: "bank_account",
    en: "Bank account number",
    ta: "வங்கிக் கணக்கு எண்",
    words: /account (no|num)|a\/c (no|num)|கணக்கு எண்/i,
    hidden: true,
    sure: true,
  },
  {
    key: "ifsc",
    en: "IFSC code",
    ta: "IFSC குறியீடு",
    words: /\bifsc?\b/i,
    sure: true,
  },
  {
    key: "business_name",
    en: "Business name",
    ta: "தொழில் நிறுவனத்தின் பெயர்",
    words:
      /name of (the |your )?(business|enterprise|firm)|(business|enterprise|firm) name|நிறுவனத்தின் பெயர்/i,
    sure: true,
  },
  {
    key: "college",
    en: "College",
    ta: "கல்லூரி",
    words: /name of (the |your )?college|college name|^college$|^கல்லூரி$/i,
    sure: true,
  },
  {
    key: "course",
    en: "Course",
    ta: "படிப்பு",
    words: /\bcourse\b|பாடப்பிரிவு|^படிப்பு$/i,
    sure: true,
  },
  {
    key: "activity",
    en: "Main activity of the business",
    ta: "தொழிலின் முதன்மைச் செயல்பாடு",
    words: /main activity|major activity|முதன்மைச் செயல்/i,
    sure: true,
  },
  {
    key: "citizen",
    en: "Citizen of",
    ta: "குடியுரிமை",
    words: /(?<!senior )citizen|nationality|குடியுரிமை|குடிமக/i,
    sure: true,
  },
  {
    key: "survey_number",
    en: "Survey number",
    ta: "புல எண்",
    words: /survey (no|num)|khasra|புல எண்|சர்வே/i,
  },
  {
    key: "land_area",
    en: "Land area (hectares)",
    ta: "நிலப் பரப்பு (ஹெக்டேர்)",
    words: /land area|area.*(hectare|acre)|நிலப் ?பரப்பு/i,
  },
  {
    key: "birth_place",
    en: "Place of birth",
    ta: "பிறந்த ஊர்",
    words: /place of birth|birth ?place|பிறந்த (ஊர்|இடம்)/i,
  },
  {
    key: "father_name",
    en: "Father's name",
    ta: "தந்தை பெயர்",
    words: /father|\bs\/o\b|\bd\/o\b|தந்தை|அப்பா/i,
  },
  {
    key: "mother_name",
    en: "Mother's name",
    ta: "தாய் பெயர்",
    words: /mother|தாய்|தாயார்|அம்மா/i,
  },
  {
    key: "spouse_name",
    en: "Husband or wife's name",
    ta: "கணவர் / மனைவி பெயர்",
    words: /husband|spouse|wife|கணவ|மனைவி/i,
  },
  {
    key: "mobile",
    en: "Mobile number",
    ta: "கைபேசி எண்",
    words: /mobile|phone|contact n|whatsapp|கைபேசி|அலைபேசி|தொலைபேசி/i,
    type: "tel",
  },
  {
    key: "email",
    en: "Email",
    ta: "மின்னஞ்சல்",
    words: /e-?mail|மின்னஞ்சல்/i,
    type: "email",
  },
  {
    key: "date_of_birth",
    en: "Date of birth",
    ta: "பிறந்த தேதி",
    words: /date of birth|birth ?date|\bd\.?o\.?b\b|பிறந்த ?(தேதி|நாள்)/i,
    type: "date",
  },
  {
    key: "gender",
    en: "Gender",
    ta: "பாலினம்",
    words: /gender|\bsex\b|பாலின/i,
  },
  {
    key: "marital",
    en: "Marital status",
    ta: "திருமண நிலை",
    words: /marital|திருமண/i,
  },
  {
    key: "aadhaar",
    en: "Aadhaar number",
    ta: "ஆதார் எண்",
    words: /aadh?aar|aadhar|\buid\b|ஆதார்/i,
    hidden: true,
  },
  {
    key: "pan",
    en: "PAN",
    ta: "பான் எண்",
    words: /\bpan\b(?!.*card copy)|பான் எண்|பான் கார்/i,
    hidden: true,
  },
  {
    key: "pincode",
    en: "PIN code",
    ta: "அஞ்சல் குறியீடு",
    words: /pin ?-?code|postal|\bpin\b|\bzip\b|அஞ்சல் குறி|பின்கோடு/i,
    type: "number",
  },
  { key: "district", en: "District", ta: "மாவட்டம்", words: /district|மாவட்ட/i },
  {
    key: "taluk",
    en: "Taluk",
    ta: "வட்டம்",
    words: /taluk|tehsil|tahsil|வட்டம்|தாலுகா/i,
  },
  { key: "state", en: "State", ta: "மாநிலம்", words: /\bstate\b|மாநில/i },
  {
    key: "house",
    en: "House number",
    ta: "வீட்டு எண்",
    words: /house|door ?(no|num)|flat|கதவு எண்|வீட்டு எண்/i,
  },
  {
    key: "street",
    en: "Street",
    ta: "தெரு",
    words: /street|road|\barea\b(?!.*(sq|feet))|தெரு|சாலை/i,
  },
  {
    key: "village",
    en: "Village or town",
    ta: "ஊர்",
    words: /village|town|\bcity\b|locality|கிராம|ஊர்|நகர/i,
  },
  {
    key: "address",
    en: "Full address",
    ta: "முழு முகவரி",
    words: /address|முகவரி/i,
  },
  {
    key: "community",
    en: "Community",
    ta: "வகுப்பு",
    words: /community|\bcategory\b|social status|வகுப்பு|சமூக/i,
  },
  { key: "religion", en: "Religion", ta: "மதம்", words: /religion|மதம்|சமயம்/i },
  {
    key: "occupation",
    en: "Occupation",
    ta: "தொழில்",
    words: /occupation|profession|தொழில்/i,
  },
  {
    key: "income",
    en: "Yearly income",
    ta: "ஆண்டு வருமானம்",
    words: /income|வருமான/i,
    type: "number",
  },
  {
    key: "qualification",
    en: "Education",
    ta: "கல்வித் தகுதி",
    words: /qualification|education|கல்வி/i,
  },
  {
    key: "name_ta",
    en: "Name in Tamil",
    ta: "தமிழில் பெயர்",
    words: /name.*(in tamil|\(tamil\))|தமிழில் பெயர்|பெயர்.*தமிழில்/i,
  },
  { key: "name", en: "Name", ta: "பெயர்", words: /\bname\b|பெயர்/i },
  {
    // A box for it is found as the last part of the name. This is only kept for a name with an
    // initial, once the operator has confirmed how it is written out.
    key: "surname",
    en: "Surname in full",
    ta: "முழுக் குடும்பப் பெயர்",
    words: /(?!)/,
  },
];

/** Boxes only the operator may fill. Never read, matched, recorded or stored. */
export const PRIVATE_BOX =
  /captcha|security code|verification code|\botp\b|one.?time|pass ?word|passcode|\bmpin\b|\bcvv\b|card number|கடவுச்சொல்|ஒருமுறை|கேப்ட்சா/i;
/** These words mean the box is about something other than the customer. */
const SOMEONE_ELSE =
  /\b(shop|business|company|firm|bank|branch|account|school|college|institut|employer|nominee|witness|guarantor|user ?name|login|file)|கடை|வங்கி|பள்ளி|நிறுவன/i;
/** The bank account of a parent is not the customer's own. */
const RELATIVE = /father|mother|guardian|spouse|husband|wife|parent|nominee/i;
/** "Name as per Aadhaar" asks for a name. The card is only where it is printed. */
const PRINTED_ON =
  /\b(as per|as in|as on|(as )?(printed|given|mentioned) (in|on)|per|in|on) (the |your )?(aadh?aar|pan)\b( card)?|(ஆதார்|பான்)( அட்டை)?(யில்|படி|இல்)( உள்ளபடி| உள்ள)?|ஆதாரில்( உள்ளபடி| உள்ள)?/gi;
/** "Type of application" and "applicant category" ask about the form, not about the customer. */
const ABOUT_FORM =
  /application type|(type|kind|mode|purpose) of (the )?application|applicant('s)? (category|type|status)|(category|type|status) of (the )?applicant|விண்ணப்ப வகை|விண்ணப்பதாரர் வகை/i;
/** A custom detail is kept as "x:" with the words the operator gave it. */
export const CUSTOM = "x:";

export const plain = (text: string) =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();

/** Which detail a label asks for, or null when the words do not say. */
export function detailFor(
  label: string,
  custom: Iterable<string> = [],
): string | null {
  if (!label.trim() || PRIVATE_BOX.test(label) || ABOUT_FORM.test(label))
    return null;
  const wanted = plain(label);
  for (const key of custom)
    if (key.startsWith(CUSTOM) && plain(key.slice(CUSTOM.length)) === wanted)
      return key;
  const own = DETAILS.find((d) => d.sure && d.words.test(label));
  if (own && !RELATIVE.test(label)) return own.key;
  if (SOMEONE_ELSE.test(label)) return null;
  const words = label.replace(PRINTED_ON, " ");
  return DETAILS.find((d) => d.words.test(words))?.key ?? null;
}

export function detailName(key: string, lang: Lang): string {
  if (key.startsWith(CUSTOM)) return key.slice(CUSTOM.length);
  return (
    inLang(
      lang,
      DETAILS.find((d) => d.key === key),
    ) || key
  );
}
export const isHidden = (key: string) =>
  Boolean(DETAILS.find((d) => d.key === key)?.hidden);

/** •••• 1234 */
export const masked = (value: string) =>
  value.length > 4 ? "•••• " + value.slice(-4) : "••••";

const WHOLE_ADDRESS = [
  "house",
  "street",
  "village",
  "taluk",
  "district",
  "state",
  "pincode",
];

/** The value of a detail. A full address is put together from its parts when none was given. */
export function valueOf(fields: Record<string, string>, key: string): string {
  const own = fields[key]?.trim();
  if (own) return own;
  if (key !== "address") return "";
  return WHOLE_ADDRESS.map((k) => fields[k]?.trim())
    .filter(Boolean)
    .join(", ");
}

export const customKeys = (fields: Record<string, string>) =>
  Object.keys(fields).filter((k) => k.startsWith(CUSTOM));
