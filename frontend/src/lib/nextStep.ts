import type { Job } from "./case";
import { compareNames, findConflicts, type Conflict } from "./compare";
import { fromCase, sameCustomer } from "./customers";
import type { Customer } from "./details";
import { missingDetails } from "./formDetails";
import { asksPapers, isFree } from "./rules";
import type { AnswerNote, Lang, Service } from "./types";
import { FIELD, ROLE } from "./words";
import { inLang, textIn } from "./lang";

/**
 * What the agent asks next. Rules decide this, not a model, so nothing is skipped, the buttons
 * always fit the question, and it works with AI off.
 */
export type Next =
  | { type: "service" }
  | { type: "question"; question: Service["questions"][number] }
  /** An official rule says that this is the wrong application. */
  | {
      type: "stop";
      question: Service["questions"][number];
      note: AnswerNote;
    }
  | { type: "difference"; conflict: Conflict }
  /** The papers do not say everything that a form asks. */
  | { type: "details" }
  | { type: "finish" }
  | null;

/** Questions that matter so far. An adult is not asked about a child's birth date. */
export const questionsFor = (job: Pick<Job, "service" | "answers">) =>
  (job.service?.questions ?? []).filter(
    (q) => !q.ask_if || job.answers[q.ask_if.q] === q.ask_if.eq,
  );

/** What the official pages say about the answers so far. */
export const notesFor = (job: Pick<Job, "service" | "answers">) =>
  questionsFor(job).flatMap((question) =>
    (question.notes ?? [])
      .filter((note) => note.value === job.answers[question.id])
      .map((note) => ({ question, note })),
  );

/** The first question that is open, or the answer that ends this application. */
function openQuestion(job: Pick<Job, "service" | "answers" | "later">): Next {
  for (const question of questionsFor(job)) {
    if (!(question.id in job.answers)) {
      if (!job.later.includes(question.id))
        return { type: "question", question };
      continue;
    }
    const stop = notesFor(job).find(
      (n) => n.question.id === question.id && n.note.stop,
    );
    if (stop && !job.later.includes("stop-" + question.id))
      return { type: "stop", ...stop };
  }
  return null;
}

/** The checklist is shown once every question is answered, because the papers depend on them. */
export const isListed = (job: Pick<Job, "service" | "answers" | "later">) =>
  Boolean(job.service?.requirements.length) && !openQuestion(job);

/** Differences that somebody has to look at. Where no proof is asked, a difference stops nothing. */
export const openDifferences = (job: Job): Conflict[] =>
  findConflicts(job.docs).filter(
    (c) => !job.resolved.includes(c.id) && !isFree(job.service, c),
  );

/** What is known about the applicant: read, typed, chosen, or saved from an earlier visit. */
export const personOf = (job: Job, known: Customer | null): Customer =>
  fromCase(job.docs, {}, job.service, known, [], job.details);

/** The saved customer of this case: the one it was started for, or the one its papers name. */
export function customerOf(job: Job, all: Customer[]): Customer | null {
  const read = personOf(job, null);
  const own = all.find((c) => c.id === job.customer);
  const { name } = read.fields;
  const other = name && compareNames(name, own?.fields.name ?? "") === "value";
  return own && !other ? own : sameCustomer(all, read);
}

export function nextStep(job: Job, known: Customer | null = null): Next {
  if (!job.service)
    return job.docs.length || job.customer ? { type: "service" } : null;
  const open = openQuestion(job);
  if (open) return open;
  const conflict = openDifferences(job).find((c) => !job.later.includes(c.id));
  if (conflict) return { type: "difference", conflict };
  if (
    job.service.requirements.length &&
    (job.docs.length || !asksPapers(job.service)) &&
    !job.later.includes("details") &&
    missingDetails(job.service, personOf(job, known).fields).length
  )
    return { type: "details" };
  return { type: "finish" };
}

/** Everything still open, for when the operator wants to finish now. */
export const openItems = (job: Job): string[] => [
  ...(job.service?.questions.map((q) => q.id) ?? []),
  ...findConflicts(job.docs).map((c) => c.id),
];

export function nextText(next: Next, lang: Lang): string {
  const L = (en: string, ta: string) => textIn(lang, en, ta);
  switch (next?.type) {
    case "service":
      return L("Which application are these for?", "இவை எந்த விண்ணப்பத்திற்கு?");
    case "question":
      return L(next.question.label_en, next.question.label_ta);
    case "stop":
      return inLang(lang, next.note);
    case "difference": {
      const { conflict: c } = next;
      const field = inLang(lang, FIELD[c.field]);
      const role = inLang(lang, ROLE[c.role]) || "";
      return c.reason === "two_readings"
        ? L(
            `I read this ${field.toLowerCase()} in two ways. What does the paper say?`,
            `${field}: இரண்டு விதமாகப் படித்தேன். ஆவணத்தில் எது உள்ளது?`,
          )
        : L(
            `${field} does not match (${role.toLowerCase()}). ${c.role === "applicant" ? "Which one goes in the form?" : "Please check the original papers."}`,
            `${field} பொருந்தவில்லை (${role}). ${c.role === "applicant" ? "படிவத்தில் எது வர வேண்டும்?" : "அசல் ஆவணங்களைச் சரிபார்க்கவும்."}`,
          );
    }
    case "details":
      return L(
        "The papers do not say these. Type them here in one message, or fill a form.",
        "இவை ஆவணங்களில் இல்லை. ஒரே செய்தியில் இங்கே எழுதவும், அல்லது படிவத்தில் நிரப்பவும்.",
      );
    default:
      return "";
  }
}
