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
export type BoxType =
  | "text"
  | "date"
  | "select"
  | "radio"
  | "checkbox"
  | "file"
  /** Passwords, OTP, CAPTCHA and declarations. */
  | "yours";
export interface Box {
  id: number;
  mark: Mark;
  type: BoxType;
  /** "captcha", "password", "otp" or "declaration", when the box is the operator's. */
  yours: "captcha" | "password" | "otp" | "declaration" | null;
  options: string[];
  empty: boolean;
  required: boolean;
  accept: string;
}
export interface Button {
  id: number;
  mark: Mark;
  /** Only "next" may be pressed without a recorded job. "yours" is never pressed. */
  role: "next" | "yours" | "other";
}
export interface PageScan {
  url: string;
  title: string;
  boxes: Box[];
  buttons: Button[];
  /** Red messages the portal shows. */
  problems: string[];
}

export interface FileData {
  name: string;
  mime: string;
  data: string;
}
export interface FillItem {
  id: number;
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

/** Everything the page script can be told to do. */
export interface PageCommands {
  scan(): PageScan;
  fill(a: {
    items: FillItem[];
    typing: boolean;
    wait: number;
  }): Promise<FillResult[]>;
  check(a: { items: FillItem[] }): FillResult[];
  press(a: { id: number }): "pressed" | "yours" | "missing";
  find(a: { mark: Mark; button: boolean }): number | null;
  /** The box the operator clicked last. */
  focused(a: null): number | null;
  show(a: { id: number | null }): void;
  record(a: { on: boolean }): void;
  watch(a: { on: boolean }): void;
  pick(a: { on: boolean }): void;
}
