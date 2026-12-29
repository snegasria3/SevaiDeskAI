import type { Part } from "../src/lib/options";

/** How a box or button is found again on a later visit. Holds only words from the form. */
export interface Mark {
  label: string;
  section: string;
  hint: string;
  type: string;
  /** Which one it is, when several look the same. */
  nth: number;
}

export const sameMark = (a: Mark, b: Mark) =>
  a.type === b.type &&
  a.label === b.label &&
  a.section === b.section &&
  a.hint === b.hint &&
  a.nth === b.nth;
export type BoxType =
  | "text"
  | "date"
  | "select"
  | "radio"
  | "checkbox"
  | "file"
  /** Passwords, OTP, CAPTCHA, card details and declarations. */
  | "yours";
export interface Box {
  id: number;
  mark: Mark;
  type: BoxType;
  /** Why the box is the operator's own, or null. */
  yours: "captcha" | "password" | "otp" | "declaration" | "payment" | null;
  options: string[];
  empty: boolean;
  required: boolean;
  accept: string;
  /** Words beside a file box, which often hold its size limit. */
  note: string;
}
export interface Button {
  id: number;
  mark: Mark;
  /**
   * "next" is pressed by the autopilot. "submit" also covers signing in and verifying; it is
   * pressed only after the operator did their own part. "yours" is never pressed.
   */
  role: "next" | "submit" | "yours" | "other";
}
export interface PageScan {
  url: string;
  title: string;
  boxes: Box[];
  buttons: Button[];
  /** Red messages the portal shows. */
  problems: string[];
  /** The page asks for money. Nothing is pressed on it. */
  payment: boolean;
  /** How often the operator typed or clicked here, and the milliseconds since the last time. */
  touches: number;
  idle: number;
}

export interface FileData {
  name: string;
  mime: string;
  data: string;
}
export interface FillItem {
  id: number;
  mark?: Mark;
  value: string;
  part: Part | null;
  file: FileData | null;
}
export type FillState =
  | "filled"
  /** The portal shows something else than what was written. */
  | "changed"
  | "no_option"
  | "too_long"
  | "missing"
  | "refused";
export interface FillResult {
  id: number;
  state: FillState;
  options?: string[];
}

export type Recorded =
  | {
      do: "fill";
      mark: Mark;
      type: BoxType;
      url: string;
      value: string;
      options: string[];
    }
  | { do: "press"; mark: Mark; yours: boolean; url: string }
  | { do: "yours"; mark: Mark; what: string; url: string };

/** A page that says an application was taken. Some portals show no number on it. */
export interface Receipt {
  number: string;
  /** An error page. The application was not taken. */
  failed?: true;
}

/** An application number on a status page, and what the page says about it. */
export interface Decision {
  number: string;
  status: "approved" | "returned";
}

/** Everything the page script can be told to do. */
export interface PageCommands {
  scan(): PageScan;
  fill(a: {
    items: FillItem[];
    typing: boolean;
    wait: number;
  }): Promise<FillResult[]>;
  check(a: { items: FillItem[] }): FillResult[];
  press(a: { id: number; submit?: boolean }): "pressed" | "yours" | "missing";
  find(a: { mark: Mark; button: boolean }): number | null;
  /** The box the operator clicked last. */
  focused(a: null): number | null;
  show(a: { id: number | null; mark?: Mark }): void;
  record(a: { on: boolean }): void;
  watch(a: { on: boolean }): void;
  pick(a: { on: boolean }): void;
  /** What the page says after it took an application, or null while it shows a form. */
  received(a: { ended: boolean }): Receipt | null;
  /** What the page says about applications that wait for the office. */
  decided(a: { numbers: string[] }): Decision[];
}
