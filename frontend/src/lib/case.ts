import type { FileFacts, Source, Used } from "./api";
import { ApiError } from "./api";
import { FileProblem } from "./image";
import type { PrepareOptions } from "./prepare";
import type { Answer, Doc, Output, Service } from "./types";
import { ERROR } from "./words";

export function errorCode(error: unknown): string {
  if (error instanceof ApiError || error instanceof FileProblem)
    return error.code in ERROR ? error.code : "server";
  return "server";
}

export type CaseStep = "list" | "files" | "check" | "download";

/** One line in the agent's record of work. */
export interface Step {
  id: string;
  tool: string;
  status: "running" | "done" | "failed";
  text?: string;
  docId?: string;
  ms?: number;
}
export interface Run {
  id: string;
  at: number;
  steps: Step[];
  calls: Used[];
  state: "working" | "done" | "stopped" | "failed";
  ms: number;
}
/** `said` marks what was really typed or answered by the model, not a pressed button. */
export type Message =
  | {
      who: "you";
      text: string;
      docs?: string[];
      /** Names of the files that were sent, for when one is replaced later. */
      names?: string[];
      said?: true;
      /** What AI got, when numbers were left out. */
      sent?: string;
    }
  | { who: "ai"; text: string; sources?: Source[]; said?: true }
  | { who: "problem"; text: string }
  /** The checklist of the service that was opened here. */
  | { who: "brief"; service: string }
  | { who: "run"; run: string }
  | { who: "note"; text: string; language: string };

/** Everything known about the customer being served. */
export interface Job {
  service: Service | null;
  answers: Record<string, Answer>;
  /** Questions that the papers answered, by id. */
  fromPapers?: string[];
  docs: Doc[];
  outputs: Record<string, Output>;
  options: Record<string, PrepareOptions>;
  errors: Record<string, string>;
  done: string[];
  resolved: string[];
  /** Questions and differences the operator chose to come back to, by id. */
  later: string[];
  /** How likely the judge model finds two written names to be one person, by difference id. */
  hints: Record<string, number>;
  /** Details of the applicant that the operator typed or chose. They win over what was read. */
  details: Record<string, string>;
  /** An invented customer. A real portal is never offered for them. */
  trial?: boolean;
}

export const EMPTY: Job = {
  service: null,
  answers: {},
  docs: [],
  outputs: {},
  options: {},
  errors: {},
  done: [],
  resolved: [],
  later: [],
  hints: {},
  details: {},
};

/** Measured facts about the prepared files. No names and no contents. */
export function facts(
  outputs: Record<string, Output>,
  docs: Doc[],
): FileFacts[] {
  return Object.values(outputs).map((o) => ({
    requirement_id: o.requirementId,
    mime: o.mime,
    bytes: o.blob.size,
    width: o.width,
    height: o.height,
    pages: o.pages,
    quality_ok:
      !o.notes.includes("strip_empty") &&
      docs
        .filter((d) => o.docIds.includes(d.id))
        .every((d) => !d.quality?.warnings.length || d.quality.accepted),
  }));
}

/** What the server needs to judge readiness. */
export const jobFacts = (j: Job) =>
  j.service && {
    service_id: j.service.id,
    answers: j.answers,
    files: facts(j.outputs, j.docs),
    done: j.done,
  };
