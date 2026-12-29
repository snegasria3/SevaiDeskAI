import { escapeHtml } from "./export";
import type { Lang } from "./types";
import { inLang, textIn, type Both } from "./lang";

/** Where one application stands. Only the operator, or a number read off the portal, moves it. */
export type AppStatus = "open" | "sent" | "returned" | "approved" | "given";

/** One line of the register. It stays after the papers of the case were deleted. */
export interface Application {
  id: string;
  /** The last change of the case itself. */
  at: number;
  /** The customer in this computer's list, by id. */
  customer?: string;
  person: string;
  service: string;
  label_en: string;
  label_ta: string;
  papers: number;
  done: number;
  total: number;
  status: AppStatus;
  /** The number the portal gave. */
  number?: string;
  sent?: number;
  /** When to look at it again, as 2026-12-30. */
  due?: string;
  /** What the customer pays in all, in rupees, and when it was paid. */
  charge?: number;
  paid?: number;
  /** How much of it is the official fee, which the centre passes on. */
  fee?: number;
  /** The papers were deleted. Only this line is left. */
  gone?: true;
  /** The last news the customer was told by phone, and when. */
  told?: { status: AppStatus; at: number };
  /** An invented customer. It is counted apart. */
  trial?: true;
}

const t = (en: string, ta: string) => ({ en, ta });
export const APP_STATUS: Record<AppStatus, Both> = {
  open: t("In progress", "நடைபெறுகிறது"),
  sent: t("Submitted", "சமர்ப்பிக்கப்பட்டது"),
  returned: t("Sent back", "திருப்பி அனுப்பப்பட்டது"),
  approved: t("Approved", "ஒப்புதல் கிடைத்தது"),
  given: t("Handed over", "வழங்கப்பட்டது"),
};
/** The colour of a status: open work, waiting for the office, or good news. */
export const tone = (s: AppStatus) =>
  ({
    open: "",
    sent: " info",
    returned: " warn",
    approved: " good",
    given: "",
  })[s];
export const STATUSES = Object.keys(APP_STATUS) as AppStatus[];

/** A day of this computer's clock, as 2026-12-30. */
export function dayOf(at: number): string {
  const d = new Date(at);
  return new Date(at - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}
export const addDays = (at: number, days: number) =>
  dayOf(at + days * 86_400_000);

/** Something the operator has to do now: finish it, correct it, hand it over or ask about it. */
export function waitsForYou(a: Application, today: string): boolean {
  if (a.status === "open" || a.status === "returned") return true;
  if (a.status === "approved") return true;
  return a.status === "sent" && Boolean(a.due && a.due <= today);
}

export type Shelf = "todo" | "sent" | "finished" | "all";
export const onShelf = (a: Application, shelf: Shelf, today: string) =>
  shelf === "all" ||
  (shelf === "todo" && waitsForYou(a, today)) ||
  (shelf === "sent" && a.status === "sent") ||
  (shelf === "finished" && a.status === "given");

/** What stays with the centre after the official fee. */
export const earned = (a: Application) => (a.charge ?? 0) - (a.fee ?? 0);
const total = (list: Application[], of: (a: Application) => number) =>
  list.reduce((n, a) => n + of(a), 0);

/** What a centre wants to know in the evening. Practice customers are not counted. */
export function daySums(all: Application[], today: string) {
  const real = all.filter((a) => !a.trial);
  return {
    sent: real.filter((a) => a.sent && dayOf(a.sent) === today).length,
    earned: total(
      real.filter((a) => a.paid && dayOf(a.paid) === today),
      earned,
    ),
    todo: real.filter((a) => waitsForYou(a, today)).length,
  };
}

/** The money and the applications of one stretch of time. */
export interface Sums {
  sent: number;
  paid: number;
  fees: number;
  earned: number;
}
function sums(all: Application[], within: (day: string) => boolean): Sums {
  const paid = all.filter((a) => a.paid && within(dayOf(a.paid)));
  return {
    sent: all.filter((a) => a.sent && within(dayOf(a.sent))).length,
    paid: total(paid, (a) => a.charge ?? 0),
    fees: total(paid, (a) => a.fee ?? 0),
    earned: total(paid, earned),
  };
}
/** One month, written 2026-12: in all, day by day, and by service with the best first. */
export function monthSums(all: Application[], month: string) {
  const [year, m] = month.split("-").map(Number);
  const days = Array.from(
    { length: new Date(year, m, 0).getDate() },
    (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
  );
  const inMonth = (day: string) => day.startsWith(month);
  const kinds = new Map<string, Application[]>();
  for (const a of all) {
    const key = a.service || a.label_en;
    kinds.set(key, [...(kinds.get(key) ?? []), a]);
  }
  return {
    ...sums(all, inMonth),
    days: days.map((day) => ({ day, ...sums(all, (d) => d === day) })),
    services: [...kinds.values()]
      .map((list) => ({
        id: list[0].id,
        en: list[0].label_en,
        ta: list[0].label_ta,
        ...sums(list, inMonth),
      }))
      .filter((s) => s.sent || s.paid)
      .sort((a, b) => b.earned - a.earned || b.sent - a.sent),
  };
}
/** What customers still have to pay, whatever the month. */
export const owed = (all: Application[]) =>
  total(
    all.filter((a) => a.charge && !a.paid),
    (a) => a.charge ?? 0,
  );

/** Changes a line and keeps what follows from the change: dates of sending and paying. */
export function withChange(
  a: Application,
  part: Partial<Application>,
  now: number,
): Application {
  const next = { ...a, ...part };
  if (next.status !== "open" && !next.sent) next.sent = now;
  if (next.status === "open") {
    delete next.sent;
    delete next.due;
  }
  // Most certificates take about two weeks, so the first look is then.
  if (part.status === "sent" && a.status !== "sent" && !part.due)
    next.due = addDays(now, 14);
  if (!next.charge) {
    delete next.paid;
    delete next.fee;
  }
  return next;
}

/** The register as a sheet. A cell must never start a formula. */
export function registerCsv(all: Application[], lang: Lang): string {
  const L = (en: string, ta: string) => textIn(lang, en, ta);
  const day = (at?: number) => (at ? dayOf(at) : "");
  const safe = (v: string | number) => {
    const s = String(v);
    return `"${(/^[=+\-@\t]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`;
  };
  return (
    "\ufeff" +
    [
      [
        L("Customer", "வாடிக்கையாளர்"),
        L("Application", "விண்ணப்பம்"),
        L("Status", "நிலை"),
        L("Application number", "விண்ணப்ப எண்"),
        L("Submitted on", "சமர்ப்பித்த நாள்"),
        L("Ask again on", "மீண்டும் கேட்க"),
        L("Customer pays (₹)", "வாடிக்கையாளர் தருவது (₹)"),
        L("Official fee (₹)", "அரசுக் கட்டணம் (₹)"),
        L("Earned (₹)", "வருமானம் (₹)"),
        L("Paid on", "செலுத்திய நாள்"),
      ],
      ...all.map((a) => [
        a.person,
        L(a.label_en, a.label_ta),
        inLang(lang, APP_STATUS[a.status]),
        a.number ?? "",
        day(a.sent),
        a.due ?? "",
        a.charge ?? "",
        a.fee ?? "",
        a.charge ? earned(a) : "",
        day(a.paid),
      ]),
    ]
      .map((r) => r.map(safe).join(","))
      .join("\r\n")
  );
}

/** A short message about one application. The operator reads it before sending. */
export function statusMessage(
  a: Pick<Application, "label_en" | "label_ta" | "status" | "number" | "sent">,
  shop: string,
  lang: Lang,
  phone = "",
) {
  const L = (en: string, ta: string) => textIn(lang, en, ta);
  const what = L(a.label_en, a.label_ta);
  const day = (iso: string) => iso.split("-").reverse().join("-");
  const lines = {
    open: L(`Your ${what} is being prepared.`, `உங்கள் ${what} தயாராகிறது.`),
    sent: a.sent
      ? L(
          `Your ${what} was submitted on ${day(dayOf(a.sent))}.`,
          `உங்கள் ${what} ${day(dayOf(a.sent))} அன்று சமர்ப்பிக்கப்பட்டது.`,
        )
      : L(`Your ${what} was submitted.`, `உங்கள் ${what} சமர்ப்பிக்கப்பட்டது.`),
    returned: L(
      `Your ${what} was sent back by the office. Please come to the centre.`,
      `உங்கள் ${what} அலுவலகத்திலிருந்து திருப்பி அனுப்பப்பட்டுள்ளது. மையத்திற்கு வரவும்.`,
    ),
    approved: L(
      `Your ${what} is approved. Please collect it at the centre.`,
      `உங்கள் ${what} ஒப்புதல் பெற்றது. மையத்தில் பெற்றுக்கொள்ளவும்.`,
    ),
    given: L(
      `Your ${what} was handed over. Thank you.`,
      `உங்கள் ${what} வழங்கப்பட்டது. நன்றி.`,
    ),
  }[a.status];
  return [
    lines,
    a.number && L(`Application number: ${a.number}`, `விண்ணப்ப எண்: ${a.number}`),
    [shop, phone].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join("\n");
}

/** WhatsApp opens with the text. The operator chooses who gets it, or the saved number is used. */
export function whatsAppLink(text: string, mobile = "") {
  const digits = mobile.replace(/\D/g, "").slice(-10);
  return `https://wa.me/${digits.length === 10 ? "91" + digits : ""}?text=${encodeURIComponent(text)}`;
}

/** A slip for the customer: what was applied for, its number, and what was paid to the shop. */
export function receiptHtml(
  a: Application,
  shop: string,
  lang: Lang,
  phone = "",
): string {
  const L = (en: string, ta: string) => textIn(lang, en, ta);
  const day = (at: number) => dayOf(at).split("-").reverse().join("-");
  const rows: [string, string][] = [
    [L("Customer", "வாடிக்கையாளர்"), a.person],
    [L("Application", "விண்ணப்பம்"), L(a.label_en, a.label_ta)],
    [L("Status", "நிலை"), inLang(lang, APP_STATUS[a.status])],
    [L("Application number", "விண்ணப்ப எண்"), a.number ?? ""],
    [L("Submitted on", "சமர்ப்பித்த நாள்"), a.sent ? day(a.sent) : ""],
    [L("Official fee", "அரசுக் கட்டணம்"), a.charge && a.fee ? `₹${a.fee}` : ""],
    [
      L("Service charge", "சேவைக் கட்டணம்"),
      a.charge && a.fee && earned(a) ? `₹${earned(a)}` : "",
    ],
    [
      L("Total", "மொத்தம்"),
      a.charge
        ? `₹${a.charge} ${a.paid ? L("(paid)", "(செலுத்தப்பட்டது)") : L("(not paid yet)", "(இன்னும் செலுத்தவில்லை)")}`
        : "",
    ],
  ];
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>${escapeHtml(shop)}</title>
<style>@page{size:A5;margin:12mm}body{font:14px/1.6 "Noto Sans Tamil","Nirmala UI",system-ui,sans-serif;color:#14211e;max-width:120mm;margin:24px auto}h1{font-size:19px;margin:0}table{border-collapse:collapse;width:100%;margin:16px 0}td{border-bottom:1px solid #dfe6e4;padding:8px 0;vertical-align:top}td:last-child{text-align:right;font-weight:600}small{color:#52615d}</style>
<h1>${escapeHtml(shop)}</h1>${phone ? `<p>${escapeHtml(phone)}</p>` : ""}<p>${L("Receipt from this centre", "இந்த மையத்தின் ரசீது")} · ${day(Date.now())}</p>
<table>${rows.flatMap(([k, v]) => (v ? [`<tr><td>${k}</td><td>${escapeHtml(v)}</td></tr>`] : [])).join("")}</table>
<small>${L("This slip is from the centre. It is not a government receipt.", "இது மையம் தரும் சீட்டு. அரசு ரசீது அல்ல.")}</small></html>`;
}
