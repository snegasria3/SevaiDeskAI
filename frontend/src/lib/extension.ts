import type { Customer, CustomerFile } from "./details";
import type { Both } from "./lang";
import type { AiMode, Lang } from "./types";

/**
 * The web page's side of the SevaiDesk extension. The extension keeps what it gets in memory
 * only. This page's vault stays the one place where customers are stored.
 */
interface Person {
  id: string;
  at: number;
  fields: Record<string, string>;
  guessed?: string[];
  files: Omit<CustomerFile, "blob">[];
}
export interface LinkFacts {
  operator: { id: string; name: string; centre: string; phone: string };
  lang: Lang;
  /** What customers speak, and the state of the centre. */
  spoken: Lang;
  state: string;
  ai: AiMode;
  apiKey: string;
}
/** A form that a portal took while the assistant was beside it. */
export interface SentForm {
  id: string;
  /** The application it belongs to, or "" when the operator opened the portal alone. */
  app: string;
  customer: string;
  person: string;
  title: string;
  number: string;
  at: number;
  /** Missing in an extension from before 1.1. */
  service?: string;
  trial?: true;
  /** What the office decided, read from a portal's status page. */
  status?: "approved" | "returned";
  /** What was paid for a form that was told before, in rupees. */
  money?: { paid: number; fee: number };
}
/** A submitted application whose number the extension looks for on status pages. */
export interface Waiting {
  app: string;
  customer: string;
  person: string;
  title: string;
  number: string;
}

/** The extension that belongs to this version of the web app. An older one fills less. */
const NEEDED = "1.2.0";
export const isOld = (version: string) => {
  const [a, b] = [version, NEEDED].map((v) => v.split(".").map(Number));
  const at = a.findIndex((n, i) => n !== b[i]);
  return at >= 0 && a[at] < b[at];
};

const waiting = new Map<string, (reply: unknown) => void>();
const listeners = new Set<(type: "ready" | "changed") => void>();
addEventListener("message", (e) => {
  if (e.source !== window || e.data?.from !== "sevaidesk-extension") return;
  const { id, type, reply } = e.data as {
    id?: string;
    type?: "ready" | "changed";
    reply?: unknown;
  };
  if (id) {
    waiting.get(id)?.(reply);
    waiting.delete(id);
  } else if (type) listeners.forEach((l) => l(type));
});

/** null when the extension is not there or did not answer in time. */
function tell<T>(body: object, ms = 2_000): Promise<T | null> {
  return new Promise((done) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      waiting.delete(id);
      done(null);
    }, ms);
    waiting.set(id, (reply) => {
      clearTimeout(timer);
      done(reply as T | null);
    });
    postMessage({ from: "sevaidesk-app", id, body }, location.origin);
  });
}

export function onExtension(listener: (type: "ready" | "changed") => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const findExtension = () =>
  tell<{ version: string }>({ op: "hello" }, 700);
export const forgetExtension = () => tell({ op: "out" });
export const chooseInExtension = (person: string) =>
  tell({ op: "choose", person });

export const openPanel = () => void tell({ op: "panel" });
/** Chooses a customer and opens a portal in a new tab. */
export const openInExtension = (
  person: string,
  url: string,
  app: string,
  about: { service: string; label?: Both; fees?: number[] },
) => tell({ op: "open", person, url, app, ...about });

const asPerson = (c: Customer): Person => ({
  ...c,
  files: c.files.map(({ id, name, kind, need, title }) => ({
    id,
    name,
    kind,
    need,
    title,
  })),
});
const encode = (blob: Blob) =>
  new Promise<string>((done, failed) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).split(",")[1] ?? "");
    r.onerror = () => failed(r.error);
    r.readAsDataURL(blob);
  });

/**
 * Gives the extension the customers, and brings back what the operator changed there.
 * null means there is no extension.
 */
export async function syncExtension(
  link: LinkFacts,
  customers: Customer[],
  saved: string[],
  waiting: Waiting[],
): Promise<{ changed: Person[]; sent: SentForm[] } | null> {
  const reply = await tell<{
    changed: Person[];
    files: string[];
    /** Missing in an extension from before the register. */
    sent?: SentForm[];
  }>({
    op: "sync",
    link,
    people: customers.map(asPerson),
    saved,
    waiting,
  });
  if (!reply) return null;
  const back = { changed: reply.changed, sent: reply.sent ?? [] };
  const newest = [...customers].sort((a, b) => b.at - a.at);
  for (const c of newest)
    for (const f of c.files) {
      if (reply.files.includes(`${c.id}/${f.id}`)) continue;
      const data = {
        name: f.name,
        mime: f.blob.type,
        data: await encode(f.blob),
      };
      const kept = await tell<{ kept: boolean }>(
        { op: "file", person: c.id, file: f.id, data },
        10_000,
      );
      // The browser's memory for extensions is full. Older customers go without files.
      if (!kept?.kept) return back;
    }
  return back;
}
