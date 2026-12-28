/**
 * What the extension keeps. Customers, files and the link to the web app stay in the browser's
 * memory and are gone when it closes. Forms, jobs and choices stay on the disk; they hold words
 * from forms, never a customer's details.
 */
import type { AiMode, Lang } from "../src/lib/types";
import type { FileData, Mark, BoxType } from "./shapes";
import type { Part } from "../src/lib/options";

/** The only pages that may hand customers to the extension. */
export const APP_ORIGINS = [
  "https://sevaidesk-ai.vercel.app",
  ...["localhost", "127.0.0.1"].flatMap((h) =>
    [5180, 8200, 8201].map((p) => `http://${h}:${p}`),
  ),
];

export interface Link {
  origin: string;
  operator: { id: string; name: string; centre: string };
  lang: Lang;
  ai: AiMode;
  apiKey: string;
}
export interface FileNote {
  id: string;
  name: string;
  kind: string;
  /** The line of the checklist it was prepared for, by id and in English. */
  need?: string;
  title?: string;
}
/** A customer without the files themselves. `dirty` means the web app has not saved it yet. */
export interface Person {
  id: string;
  at: number;
  fields: Record<string, string>;
  /** Details AI worked out and nobody confirmed yet. */
  guessed?: string[];
  files: FileNote[];
  dirty?: boolean;
}

/** What goes into one box of a known form. */
export interface Rule {
  mark: Mark;
  type: BoxType;
  key: string | null;
  part: Part | null;
  fixed: string | null;
}
export interface Form {
  id: string;
  origin: string;
  path: string;
  title: string;
  rules: Rule[];
}

export type Step =
  | { do: "open"; tab: number; url: string }
  | {
      do: "fill";
      tab: number;
      url: string;
      rules: (Rule & { warn?: boolean })[];
    }
  | { do: "press"; tab: number; url: string; mark: Mark }
  | {
      do: "yours";
      tab: number;
      url: string;
      what: string[];
      mark: Mark | null;
    };
export interface Job {
  id: string;
  name: string;
  steps: Step[];
}
export interface Prefs {
  typing: boolean;
  slow: boolean;
  next: boolean;
  /** Go on and submit after the operator typed the CAPTCHA or OTP. */
  submit: boolean;
  hide: boolean;
  /** Minutes without work before the chosen customer is put away. 0 means never. */
  forget: number;
}
export const PREFS: Prefs = {
  typing: false,
  slow: false,
  next: true,
  submit: true,
  hide: true,
  forget: 30,
};
/** A form a portal took. The web app writes it into its register and then says so. */
export interface Sent {
  id: string;
  /** The application of the web app, or "" when the operator opened the portal alone. */
  app: string;
  customer: string;
  person: string;
  title: string;
  number: string;
  at: number;
}
export interface Done {
  at: number;
  what: string;
  who: string;
  ok: boolean;
}

interface Memory {
  link: Link;
  people: Record<string, Person>;
  chosen: string;
  /** The tab the web app opened for a customer. It is filled without another press. */
  auto?: { person: string; tab: number; at: number };
  /** The application that is being filled in that tab. */
  applying?: { person: string; tab: number; app: string };
  sent?: Sent[];
  done: Done[];
}
interface Disk {
  forms: Form[];
  jobs: Job[];
  prefs: Prefs;
}
export async function recall<K extends keyof Memory>(k: K) {
  return (await chrome.storage.session.get(k))[k] as Memory[K] | undefined;
}
export const remember = (part: Partial<Memory>) =>
  chrome.storage.session.set(part);
export async function load<K extends keyof Disk>(k: K) {
  return (await chrome.storage.local.get(k))[k] as Disk[K] | undefined;
}
export const save = (part: Partial<Disk>) => chrome.storage.local.set(part);

const fileKey = (person: string, file: string) => `file/${person}/${file}`;
export async function fileOf(
  person: string,
  file: string,
): Promise<FileData | null> {
  const key = fileKey(person, file);
  return ((await chrome.storage.session.get(key))[key] as FileData) ?? null;
}
/** False when the browser's memory for extensions is full. */
export async function keepFile(person: string, file: string, data: FileData) {
  try {
    await chrome.storage.session.set({ [fileKey(person, file)]: data });
    return true;
  } catch {
    return false;
  }
}
export async function dropFiles(keep: (person: string) => boolean) {
  const all = Object.keys(await chrome.storage.session.get(null));
  const old = all.filter(
    (k) => k.startsWith("file/") && !keep(k.split("/")[1]),
  );
  await chrome.storage.session.remove(old);
}

/** Changes a customer. The background page does it, so changes happen one after the other. */
export const changePerson = (person: Person) =>
  chrome.runtime.sendMessage({ to: "background", type: "change", person });

/** Tells the web app that a portal took a form. */
export const tellSent = (sent: Omit<Sent, "id" | "at">) =>
  chrome.runtime.sendMessage({ to: "background", type: "sent", sent });

export type FromApp =
  | { op: "hello" }
  | {
      op: "sync";
      link: Omit<Link, "origin">;
      people: Person[];
      saved: string[];
    }
  | { op: "file"; person: string; file: string; data: FileData }
  | { op: "choose"; person: string }
  | { op: "open"; person: string; url: string; app: string }
  | { op: "out" };
