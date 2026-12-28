import type { Service } from "./types";

/** Applications that can be practised from the papers to the application number. */
export const TEN = [
  "income",
  "community",
  "nativity",
  "first-graduate",
  "old-age",
  "pan-new",
  "pan-correction",
  "voter-registration",
  "pmkisan",
  "udyam",
];

/** More invented portals, for jobs with a sign-in and for forms over several pages. */
export const PRACTICE = [
  {
    to: "/practice/certificate.html",
    en: "One long certificate form",
    ta: "நீளமான சான்றிதழ் படிவம்",
  },
  {
    to: "/practice/scholarship.html",
    en: "Scholarship, three pages",
    ta: "கல்வி உதவித்தொகை, மூன்று பக்கங்கள்",
  },
  {
    to: "/practice/licence.html",
    en: "Shop licence, with sign-in and CAPTCHA",
    ta: "கடை உரிமம், உள்நுழைவு மற்றும் CAPTCHA",
  },
];

/** The practice portal of a service, or the one closest to it. */
const CLOSEST: Record<string, string> = {
  welfare: "old-age",
  education: "first-graduate",
  identity: "pan-new",
  business: "udyam",
  agriculture: "pmkisan",
};
export const practiceFor = (s: Service) => {
  const form = TEN.includes(s.id) ? s.id : (CLOSEST[s.category] ?? "income");
  return new URL("/practice/apply.html?f=" + form, location.origin).href;
};
