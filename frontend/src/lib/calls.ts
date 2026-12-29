import { dayOf, type Application, type AppStatus } from "./applications";
import { textIn } from "./lang";
import type { Lang } from "./types";

/**
 * A spoken message to a customer about their application, and the operator's own calling agent.
 * The details of that agent stay sealed on this computer and go out with each call.
 */
export interface CallAccount {
  org: string;
  workspace: string;
  agent: string;
  version: string;
  connection: string;
  /** The number that rings the customer. */
  caller: string;
  key: string;
  /** Ring by itself when an application is submitted, approved or sent back. */
  auto: boolean;
}
export const NO_CALLS: CallAccount = {
  org: "",
  workspace: "",
  agent: "",
  version: "1",
  connection: "",
  caller: "",
  key: "",
  auto: true,
};
export const canCall = (c: CallAccount) =>
  [c.org, c.workspace, c.agent, c.connection, c.caller, c.key].every((v) =>
    v.trim(),
  ) && +c.version > 0;

/** News that a customer waits for. */
export const NEWS: AppStatus[] = ["sent", "approved", "returned"];

/** By itself only when people expect a call. The server refuses before 9 and after 21 anyway. */
export const goodHour = (at: Date) => at.getHours() >= 9 && at.getHours() < 19;

/**
 * What the voice says. It says that it is AI, and holds no name, number or amount, because
 * somebody else may answer the phone.
 */
export function callWords(
  a: Pick<Application, "label_en" | "label_ta" | "status" | "sent">,
  shop: string,
  lang: Lang,
): string {
  const L = (en: string, ta: string) => textIn(lang, en, ta);
  const what = L(a.label_en, a.label_ta);
  const [, month, day] = a.sent ? dayOf(a.sent).split("-") : [];
  const on = day ? `${+day}/${+month}` : "";
  const later = L(
    "We will call you again when there is news.",
    "முடிவு வந்ததும் மீண்டும் அழைப்போம்.",
  );
  const lines: Record<AppStatus, string> = {
    open: L(
      `Your ${what} is being prepared.`,
      `உங்கள் ${what} விண்ணப்பம் தயாராகிறது.`,
    ),
    sent: `${
      on
        ? L(
            `Your ${what} application was submitted on ${on}.`,
            `உங்கள் ${what} விண்ணப்பம் ${on} அன்று சமர்ப்பிக்கப்பட்டது.`,
          )
        : L(
            `Your ${what} application was submitted.`,
            `உங்கள் ${what} விண்ணப்பம் சமர்ப்பிக்கப்பட்டது.`,
          )
    } ${later}`,
    returned: L(
      `The office has sent back your ${what} application. Please come to the centre with your papers. We will correct it together.`,
      `உங்கள் ${what} விண்ணப்பத்தை அலுவலகம் திருப்பி அனுப்பியுள்ளது. ஆவணங்களுடன் மையத்திற்கு வரவும். சேர்ந்து சரிசெய்யலாம்.`,
    ),
    approved: L(
      `Good news. Your ${what} is approved. Please come to the centre and collect it.`,
      `நல்ல செய்தி. உங்கள் ${what} ஒப்புதல் பெற்றது. மையத்திற்கு வந்து பெற்றுக்கொள்ளவும்.`,
    ),
    given: L(
      `Your ${what} was handed over. Thank you.`,
      `உங்கள் ${what} வழங்கப்பட்டது. நன்றி.`,
    ),
  };
  const hello = L(
    `Hello. This is an AI voice calling from ${shop}.`,
    `வணக்கம். ${shop} மையத்திலிருந்து AI குரல் பேசுகிறது.`,
  );
  return `${hello} ${lines[a.status]}`;
}
/** For the instruction box of the calling agent. It has to hold back what it cannot know. */
export const AGENT_WORDS = `You call customers of a service centre in India, a CSC or e-Sevai centre, about an application they made there. You are an AI voice and say so when asked.
- Your first message is given to you with each call. After it, answer in one or two short sentences, in the language the customer speaks.
- You know only what the first message says. For anything else, such as fees, dates or reasons, say: "Please ask at the centre."
- Never ask for an OTP, password, Aadhaar number, bank details or money.
- If the customer does not want calls, say that you will tell the centre, and end the call.
- When the customer has understood, thank them and end the call.`;

export const feelingOf = (s: AppStatus) =>
  s === "approved" ? "happy" : "warm";

/** The ten digits to ring, or "" when the number is no Indian mobile number. */
export function mobileOf(text = ""): string {
  const digits = text.replace(/\D/g, "").replace(/^(0|91)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}

/** "Meena's certificate is approved", said in the chat. A question says nothing new. */
export function statusIn(text: string): AppStatus | null {
  if (
    /\?|\b(when|if|how|will|which|what|who|why|can|should)\b|எப்போது|எப்படி|எது|எந்த|என்ன/i.test(
      text,
    )
  )
    return null;
  if (/\b(not|yet to)\b|இன்னும்|இல்லை|வில்லை/i.test(text)) return null;
  const words: [AppStatus, RegExp][] = [
    [
      "returned",
      /\b(rejected|returned|sent back|refused)\b|நிராகரி|திருப்பி அனுப்ப|திரும்பி வந்த/i,
    ],
    [
      "given",
      /\b(handed over|collected|delivered)\b|பெற்றுக்கொண்ட|வழங்கிவிட்ட|வழங்கப்பட்ட/i,
    ],
    [
      "approved",
      // "Meena has come" is about Meena. "The certificate has come" is news.
      /\b(approved|accepted|issued)\b|\b(certificate|card)\b.*\b(has come|came|is ready|arrived)\b|ஒப்புதல்|அங்கீகரிக்க|(சான்றிதழ்|அட்டை).*(வந்துவிட்ட|வந்து விட்ட|தயார்)/i,
    ],
    [
      "sent",
      /\b(is|was|have|has|been) submitted\b|^submitted\b|சமர்ப்பித்துவிட்ட|சமர்ப்பித்தேன்|சமர்ப்பிக்கப்பட்ட/i,
    ],
  ];
  return words.find(([, w]) => w.test(text))?.[0] ?? null;
}
