import type { Language } from "../api";

export type Operator = {
  username: string;
  name: string;
  role: string;
  centre: string;
  csrf: string;
};
export type Summary = {
  id: string;
  public_id: string;
  name: string;
  name_ta: string;
  mobile: string;
  can: string;
  status: string;
  reasons?: string[];
};
export type Person = Record<string, string>;
export type Consent = {
  id: string;
  mode: string;
  external_ai: boolean;
  granted_at: number;
  expires_at: number;
  active: boolean;
};
export type Customer = Summary & {
  version: number;
  person: Person;
  consents: Consent[];
};
export type Doc = {
  id: string;
  type: string;
  label: string;
  name: string;
  version: number;
  info: {
    bytes: number;
    pages?: number;
    suggested_type?: string;
    type: string;
    warnings: string[];
  };
  retention: string;
  delete_after: number;
  stored: boolean;
  reviewed: boolean;
  expiry_date: string | null;
  issue_date: string | null;
  expired: boolean;
  external_ai: boolean;
};
export type Fact = {
  id: string;
  key: string;
  value: string;
  status: string;
  source: string;
  conflicts_with: string | null;
};
export type Saved = {
  id: string;
  customer_id: string;
  public_id: string;
  service_id: string;
  code: string;
  name: Record<Language, string>;
  status: string;
  version: number;
  updated_at: number;
};

export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});
export const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en-GB");
export const words = (code: string) => code.replaceAll("_", " ");
