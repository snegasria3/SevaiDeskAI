import { valueOf, type Customer } from "./details";
import type { Lang } from "./types";
import { inLang, type Both } from "./lang";

export const transferLetter = (topic = "") =>
  /\b(?:t\.?c\.?|transfer certificate)\b|மாற்றுச்\s*சான்றிதழ்/i.test(topic);

const letterFields: Record<string, Both> = {
  student: { en: "What is the student’s name?", ta: "மாணவரின் பெயர் என்ன?" },
  school: { en: "What is the school’s name?", ta: "பள்ளியின் பெயர் என்ன?" },
  grade: {
    en: "Which class should I mention?",
    ta: "எந்த வகுப்பைக் குறிப்பிட வேண்டும்?",
  },
  sender: {
    en: "Who will sign the letter?",
    ta: "கடிதத்தில் கையொப்பமிடுபவர் யார்?",
  },
  recipient: {
    en: "Who should receive the letter?",
    ta: "கடிதம் யாருக்குச் செல்ல வேண்டும்?",
  },
};

export function missingLetter(v: Record<string, string>): string | undefined {
  if (!v.topic) return "topic";
  const keys = transferLetter(v.topic)
    ? ["student", "school", "grade", "sender"]
    : ["recipient", "sender"];
  return keys.find((key) => !Object.hasOwn(v, key));
}

export function letterQuestion(v: Record<string, string>, ask: Both) {
  const next = missingLetter(v);
  return next ? (next === "topic" ? ask : letterFields[next]) : null;
}

export function letterAnswer(v: Record<string, string>, answer: string) {
  const next = missingLetter(v);
  if (!next || !answer.trim()) return {};
  if (next === "topic") return { topic: answer.trim().slice(0, 400) };
  const text = answer.trim().replace(/\s+/g, " ").slice(0, 120);
  return {
    [next]: /^(?:skip|leave blank|தவிர்|தவிர்க்கவும்)[.!]?$/i.test(text)
      ? ""
      : text,
  };
}

export function chatLetter(v: Record<string, string>, lang: Lang, aiBody = "") {
  const tc = transferLetter(v.topic);
  const L = (en: string, ta: string) => inLang(lang, { en, ta });
  const subject = tc
    ? L("Request for a transfer certificate", "மாற்றுச் சான்றிதழ் கோருதல்")
    : v.topic;
  const student = v.student || L("[Student’s name]", "[மாணவர் பெயர்]");
  const introduction = tc
    ? L(
        "I am writing to request a transfer certificate for my child {student}{grade}.",
        "என் குழந்தை {student}{grade} அவர்களுக்கு மாற்றுச் சான்றிதழ் வழங்குமாறு பணிவுடன் கேட்டுக்கொள்கிறேன்.",
      )
        .replace("{student}", () => student)
        .replace("{grade}", () =>
          v.grade ? L(", who is in class ", ", வகுப்பு ") + v.grade : "",
        )
    : "";
  const body = tc
    ? aiBody ||
      L(
        "Please let me know when I may collect the certificate and if you need any further information.",
        "சான்றிதழை எப்போது பெற்றுக்கொள்ளலாம் என்பதையும், மேலும் தகவல் ஏதேனும் தேவையா என்பதையும் தெரிவிக்குமாறு கேட்டுக்கொள்கிறேன்.",
      )
    : aiBody ||
      L(
        "I respectfully request your assistance regarding the subject above. I would be grateful if you could consider my request and let me know what further information you need.",
        "மேற்கண்ட பொருள் தொடர்பாகத் தங்கள் உதவியைப் பணிவுடன் கோருகிறேன். எனது கோரிக்கையைப் பரிசீலித்து, மேலும் ஏதேனும் தகவல் தேவைப்பட்டால் தெரிவிக்குமாறு கேட்டுக்கொள்கிறேன்.",
      );
  const recipient = tc
    ? [L("The Principal", "பள்ளி முதல்வர்"), v.school].filter(Boolean).join("\n")
    : v.recipient;
  return [
    L("From", "அனுப்புநர்") + "\n" + (v.sender || L("[Sender]", "[அனுப்புநர்]")),
    L("To", "பெறுநர்") + "\n" + (recipient || L("[Recipient]", "[பெறுநர்]")),
    L("Date", "தேதி") +
      ": " +
      new Date().toLocaleDateString("en-GB").replaceAll("/", "-"),
    L("Subject", "பொருள்") + ": " + subject,
    L("Dear Sir or Madam,", "மதிப்பிற்குரிய ஐயா / அம்மா,"),
    introduction,
    body,
    L("Thank you for your consideration.", "என் கோரிக்கையைப் பரிசீலிப்பதற்கு நன்றி."),
    L("Yours faithfully,", "இப்படிக்கு,") +
      "\n" +
      (v.sender || L("[Sender]", "[அனுப்புநர்]")),
  ]
    .filter(Boolean)
    .join("\n\n");
}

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
      "I request a transfer certificate for my child __________, in class __________ at your school. Please let me know when I may collect it.",
      "உங்கள் பள்ளியில் __________ வகுப்பில் படிக்கும் என் குழந்தை __________ அவர்களுக்கு மாற்றுச் சான்றிதழ் வழங்குமாறு கேட்டுக்கொள்கிறேன். அதை எப்போது பெற்றுக்கொள்ளலாம் என்பதைத் தெரிவிக்கவும்.",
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
