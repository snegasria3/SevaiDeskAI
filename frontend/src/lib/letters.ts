import { valueOf, type Customer } from "./details";
import type { Lang } from "./types";

/** Letters that customers ask for every day. They work without AI. Blanks are filled by hand. */
export interface LetterKind {
  id: string;
  en: string;
  ta: string;
  body: { en: string; ta: string };
}
const kind = (
  id: string,
  en: string,
  ta: string,
  to: [string, string],
  subject: [string, string],
  text: [string, string],
): LetterKind => ({
  id,
  en,
  ta,
  body: {
    en: `From\n{name}\n{address}\nPhone: {mobile}\n\nTo\n${to[0]}\n__________\n\nSubject: ${subject[0]}\n\nRespected Sir or Madam,\n\n${text[0]}\n\nThank you.\n\nPlace: {village}\nDate: {today}\n\nYours faithfully,\n\n\n({name})`,
    ta: `அனுப்புநர்\n{name}\n{address}\nகைபேசி: {mobile}\n\nபெறுநர்\n${to[1]}\n__________\n\nபொருள்: ${subject[1]}\n\nமதிப்பிற்குரிய ஐயா / அம்மா,\n\n${text[1]}\n\nநன்றி.\n\nஇடம்: {village}\nதேதி: {today}\n\nஇப்படிக்கு,\n\n\n({name})`,
  },
});
export const LETTERS: LetterKind[] = [
  kind(
    "bank-address",
    "Bank: change of address",
    "வங்கி: முகவரி மாற்றம்",
    ["The Branch Manager", "கிளை மேலாளர் அவர்கள்"],
    [
      "Change of address in my savings account",
      "என் சேமிப்புக் கணக்கில் முகவரி மாற்றம்",
    ],
    [
      "I have a savings account at your branch. The account number is __________. I have moved, and my present address is given above. I request you to change the address in my account. A copy of my address proof is attached.",
      "உங்கள் கிளையில் எனக்குச் சேமிப்புக் கணக்கு உள்ளது. கணக்கு எண் __________. நான் வீடு மாறியுள்ளேன். என் தற்போதைய முகவரி மேலே உள்ளது. என் கணக்கில் முகவரியை மாற்றித் தருமாறு கேட்டுக்கொள்கிறேன். முகவரிச் சான்றின் நகலை இணைத்துள்ளேன்.",
    ],
  ),
  kind(
    "bank-mobile",
    "Bank: new mobile number",
    "வங்கி: கைபேசி எண் மாற்றம்",
    ["The Branch Manager", "கிளை மேலாளர் அவர்கள்"],
    ["Change of mobile number", "கைபேசி எண் மாற்றம்"],
    [
      "I have a savings account at your branch. The account number is __________. I no longer use my old mobile number. I request you to add the number {mobile} to my account.",
      "உங்கள் கிளையில் எனக்குச் சேமிப்புக் கணக்கு உள்ளது. கணக்கு எண் __________. என் பழைய கைபேசி எண்ணை இப்போது பயன்படுத்துவதில்லை. {mobile} என்ற எண்ணை என் கணக்கில் சேர்க்குமாறு கேட்டுக்கொள்கிறேன்.",
    ],
  ),
  kind(
    "school-tc",
    "School: transfer certificate",
    "பள்ளி: மாற்றுச் சான்றிதழ்",
    ["The Headmaster", "தலைமை ஆசிரியர் அவர்கள்"],
    ["Request for a transfer certificate", "மாற்றுச் சான்றிதழ் வேண்டி"],
    [
      "My son / daughter __________ studied in class __________ at your school. We are moving to another place because of __________. I request you to give the transfer certificate.",
      "என் மகன் / மகள் __________ உங்கள் பள்ளியில் __________ வகுப்பில் படித்தார். __________ காரணமாக நாங்கள் வேறு ஊருக்குச் செல்கிறோம். மாற்றுச் சான்றிதழ் வழங்குமாறு கேட்டுக்கொள்கிறேன்.",
    ],
  ),
  kind(
    "lost",
    "Lost document",
    "தொலைந்த ஆவணம்",
    ["The Inspector of Police", "காவல் ஆய்வாளர் அவர்கள்"],
    ["Loss of my __________", "என் __________ தொலைந்தது குறித்து"],
    [
      "I lost my __________ on __________ near __________. I searched for it and could not find it. I request you to register my complaint and give me a copy, so that I can apply for a new one.",
      "என் __________ , __________ அன்று __________ அருகில் தொலைந்துவிட்டது. தேடியும் கிடைக்கவில்லை. புதிய ஆவணத்திற்கு விண்ணப்பிக்க, என் புகாரைப் பதிவு செய்து நகல் தருமாறு கேட்டுக்கொள்கிறேன்.",
    ],
  ),
  kind(
    "general",
    "General request",
    "பொதுக் கோரிக்கை",
    ["The Officer", "அலுவலர் அவர்கள்"],
    ["__________", "__________"],
    ["__________", "__________"],
  ),
];

/** Puts the customer's details into the marks. What is not known stays a blank line. */
export function filled(body: string, c: Customer | null, lang: Lang): string {
  const value = (key: string) => {
    if (key === "today")
      return new Date().toLocaleDateString("en-GB").replaceAll("/", "-");
    if (key === "name" && lang === "ta" && c?.fields.name_ta)
      return c.fields.name_ta;
    return c ? valueOf(c.fields, key) : "";
  };
  return body.replace(/\{(\w+)\}/g, (_all, key: string) =>
    value(key).trim() ? value(key).trim() : "__________",
  );
}
