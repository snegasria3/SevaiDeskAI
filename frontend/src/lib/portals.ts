import type { Service } from "./types";

/** Invented portals to practise on. */
export const PRACTICE = [
  {
    to: "/practice/certificate.html",
    en: "Income certificate, one long page",
    ta: "வருமானச் சான்றிதழ், ஒரே பக்கம்",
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
  {
    to: "/practice/identity.html",
    en: "Identity number, with three proofs",
    ta: "அடையாள எண், மூன்று சான்றுகளுடன்",
  },
];

/** The practice portal closest to a service. */
export const practiceFor = (s: Service) =>
  new URL(
    PRACTICE[{ business: 2, education: 1, identity: 3 }[s.category] ?? 0].to,
    location.origin,
  ).href;
