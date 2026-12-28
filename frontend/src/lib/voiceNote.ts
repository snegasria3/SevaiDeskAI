import { APP_STATUS, dayOf, type Application } from "./applications";

/** Languages that a customer may prefer to hear. */
export const NOTE_LANGS: [string, string][] = [
  ["ta", "தமிழ்"],
  ["en", "English"],
];

/**
 * What the voice note says. The words go to Sarvam to be spoken, so they hold no name, number or
 * amount.
 */
export function noteWords(a: Application, lang: string): string {
  const ta = lang === "ta";
  const what = ta ? a.label_ta : a.label_en;
  const [, month, day] = a.sent ? dayOf(a.sent).split("-") : [];
  const on = day && (ta ? `${+day}/${+month} அன்று ` : ` on ${+day}/${+month}`);
  const lines: Record<keyof typeof APP_STATUS, [string, string]> = {
    open: [
      `Hello. Your ${what} is being prepared.`,
      `வணக்கம். உங்கள் ${what} தயாராகிறது.`,
    ],
    sent: [
      `Hello. Your ${what} was submitted${on ?? ""}. Please wait for news from us.`,
      `வணக்கம். உங்கள் ${what} ${on ?? ""}சமர்ப்பிக்கப்பட்டது. நாங்கள் தகவல் சொல்லும் வரை காத்திருக்கவும்.`,
    ],
    returned: [
      `Hello. The office has sent back your ${what}. Please come to the centre with your papers.`,
      `வணக்கம். உங்கள் ${what} திருப்பி அனுப்பப்பட்டுள்ளது. ஆவணங்களுடன் மையத்திற்கு வரவும்.`,
    ],
    approved: [
      `Hello. Your ${what} is ready. Please collect it at the centre.`,
      `வணக்கம். உங்கள் ${what} தயார். மையத்தில் பெற்றுக்கொள்ளவும்.`,
    ],
    given: [
      `Hello. Your ${what} was handed over. Thank you.`,
      `வணக்கம். உங்கள் ${what} வழங்கப்பட்டது. நன்றி.`,
    ],
  };
  return lines[a.status][ta ? 1 : 0];
}
