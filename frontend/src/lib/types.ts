import type { Lang } from "./lang";

export type { Lang };
export type Mime =
  "application/pdf" | "image/jpeg" | "image/png" | "image/webp";
export type Answer = boolean | string;
export type AiMode = "off" | "live" | "budget";

/** A state or union territory, with the official portal for its services. */
export interface State {
  id: string;
  en: string;
  ta: string;
  /** What is spoken most at a counter there. */
  lang: Lang;
  portal: { name: string; url: string } | null;
  checked: string;
}

export interface ServiceSummary {
  id: string;
  category: string;
  /** Offered by one state only, such as "TN". null means all of India. */
  state: string | null;
  label_en: string;
  label_ta: string;
  official_code: string | null;
  coverage:
    | "directory_only"
    | "research_pending"
    | "checklist_verified"
    | "preparation_supported"
    | "historical_test";
  authority: string;
  window_status: "open" | "closed" | "not_cycle_based" | "unknown";
  official_url: string;
  /** The form itself, or "" when the official page is where it starts. */
  apply_url?: string;
  last_checked: string;
  summary_en: string;
  summary_ta: string;
  aliases: string[];
}

export interface FileSpec {
  mime_types: Mime[];
  min_bytes: number | null;
  max_bytes: number | null;
  width_px: number | null;
  height_px: number | null;
  aspect_ratio: string | null;
  physical_dimensions: string | null;
  name_strip_px: number | null;
  dpi: number | null;
}

export type Condition =
  | { q: string; eq: Answer }
  | { q: string; in: Answer[] }
  | { all: Condition[] }
  | { any: Condition[] };

export interface Requirement {
  id: string;
  label_en: string;
  label_ta: string;
  kind:
    | "required"
    | "optional"
    | "conditional"
    | "one_of"
    | "manual_action"
    | "unknown";
  stage: string;
  subject_role: string;
  media: "photo" | "signature" | "document";
  verification: string;
  source_ids: string[];
  accepted_types: Mime[];
  condition: Condition | null;
  file_spec: FileSpec | null;
  alternatives: { en: string; ta: string }[];
  notes_en: string;
  notes_ta: string;
}

export interface Source {
  id: string;
  url: string;
  issuer: string;
  anchor: string;
  publication_date: string | null;
  retrieved_date: string;
  note: string;
}

export interface AnswerNote {
  value: Answer;
  en: string;
  ta: string;
  /** This application is then the wrong one. */
  stop: boolean;
  /** The service or the official page that fits instead. */
  service: string | null;
  url: string | null;
  source_ids: string[];
}

export interface Service extends ServiceSummary {
  version: string;
  closes_at: string | null;
  sources: Source[];
  questions: {
    id: string;
    label_en: string;
    label_ta: string;
    answer_type: "boolean" | "choice";
    /** Asked only when an earlier answer has this value. */
    ask_if: { q: string; eq: Answer } | null;
    options: { value: string; en: string; ta: string }[];
    /**
     * A birth date on the papers answers it: younger than `under`, aged from one to the other of
     * `between`, or born on or after `since`.
     */
    known_by?: {
      detail: "date_of_birth";
      under: number | null;
      between?: [number, number] | null;
      since: string | null;
    } | null;
    /** What an official page says about an answer. */
    notes?: AnswerNote[];
  }[];
  requirements: Requirement[];
  /** What the official pages say about a detail that differs between two papers. */
  matching: {
    field: "name" | "date_of_birth" | "father_name";
    rule: "aadhaar" | "proof" | "record" | "free";
    requirement_ids: string[];
    note_en: string;
    note_ta: string;
    source_ids: string[];
  }[];
  fees: {
    label_en: string;
    label_ta: string;
    inr: number;
    source_ids: string[];
  }[];
  open_issues: string[];
  open_issues_ta: string[];
}

export type Status =
  | "done"
  | "missing"
  | "fix"
  | "question"
  | "confirm"
  | "optional"
  | "later"
  | "not_needed";

export interface Evaluation {
  service_id: string;
  unanswered: string[];
  requirements: { id: string; status: Status; issues: string[] }[];
  state:
    "ready" | "ready_historical" | "partial" | "not_started" | "unsupported";
  done: number;
  total: number;
  open_conflicts: number;
}

export interface Fields {
  document_type?: string;
  name?: string;
  date_of_birth?: string;
  father_name?: string;
  address?: string;
  monthly_income?: string;
  /** Read once, for filling forms. Only the details above are compared between papers. */
  mother_name?: string;
  spouse_name?: string;
  gender?: string;
  house?: string;
  street?: string;
  village?: string;
  taluk?: string;
  district?: string;
  state?: string;
  pincode?: string;
  community?: string;
  religion?: string;
  birth_place?: string;
  /** Numbers and contacts. They stay on this device and never go to the planning model. */
  income?: string;
  mobile?: string;
  email?: string;
  aadhaar?: string;
  pan?: string;
  bank_account?: string;
  ifsc?: string;
}

export interface Quality {
  warnings: ("low_resolution" | "blurry" | "dark" | "overexposed")[];
  sharpness: number;
  accepted: boolean;
}

export interface Corner {
  x: number;
  y: number;
}

/** Where a portrait is in its picture: the photo itself, and the head from hair to chin. */
export interface Portrait {
  photo: Crop | null;
  head: Crop | null;
}

/** Where the paper is in the picture and how to turn it upright. */
export interface PageShape {
  corners: Corner[] | null;
  /** Other papers in the same picture, such as the back of a card. They are kept together. */
  more?: Corner[][];
  /** Quarter turns clockwise, after straightening. */
  turns: number;
  by: "ai" | "device" | "you";
}

/** One uploaded original. It stays unchanged in this browser tab. */
export interface Doc {
  id: string;
  name: string;
  file: Blob;
  mime: Mime;
  width: number | null;
  height: number | null;
  pages: number;
  thumb: string | null;
  quality: Quality | null;
  signed: boolean;
  requirementId: string | null;
  suggested: boolean;
  role: string;
  fields: Fields;
  fieldSource: "none" | "pdf_text" | "sarvam" | "typed";
  /** null until the page has been found. Then every copy is made from this shape. */
  page: PageShape | null;
  /** Of a photo of a person: what to cut. */
  portrait?: Portrait;
  /** The straightened page, small, for the screen. */
  cleanThumb: string | null;
  kind: string | null;
  side?: "one" | "front" | "back" | "both";
  stage: "new" | "looking" | "reading" | "read" | "failed";
  problem: string | null;
  legible: boolean;
  cutOff: boolean;
  /** What each model read, kept so differences can be shown. A third one reads only to settle. */
  readings: { eye?: Fields; reader?: Fields; third?: Fields };
}

/** A prepared copy for one requirement, with measured facts. */
export interface Output {
  requirementId: string;
  docIds: string[];
  blob: Blob;
  mime: Mime;
  width: number | null;
  height: number | null;
  pages: number;
  notes: string[];
  url: string;
}

export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}
