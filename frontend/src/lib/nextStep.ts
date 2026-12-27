import type { Job } from "./case";
import { findConflicts, type Conflict } from "./compare";
import type { Lang, Service } from "./types";
import { FIELD, ROLE } from "./words";

/**
 * What the agent asks next. Rules decide this, not a model, so nothing is skipped, the buttons
 * always fit the question, and it works with AI off.
 */
export type Next =
  | { type: "service" }
  | { type: "question"; question: Service["questions"][number] }
  | { type: "difference"; conflict: Conflict }
  | { type: "finish" }
  | null;

/** Questions that matter so far. An adult is not asked about a child's birth date. */
export const questionsFor = (job: Pick<Job, "service" | "answers">) =>
  (job.service?.questions ?? []).filter(
    (q) => !q.ask_if || job.answers[q.ask_if.q] === q.ask_if.eq,
  );

export function nextStep(job: Job): Next {
  if (!job.service) return job.docs.length ? { type: "service" } : null;
  const question = questionsFor(job).find(
    (q) => !(q.id in job.answers) && !job.later.includes(q.id),
  );
  if (question) return { type: "question", question };
  const conflict = findConflicts(job.docs).find(
    (c) => !job.resolved.includes(c.id) && !job.later.includes(c.id),
  );
  if (conflict) return { type: "difference", conflict };
  return { type: "finish" };
}

/** Everything still open, for when the operator wants to finish now. */
export const openItems = (job: Job): string[] => [
  ...(job.service?.questions.map((q) => q.id) ?? []),
  ...findConflicts(job.docs).map((c) => c.id),
];

export function nextText(next: Next, lang: Lang): string {
  const L = (en: string, ta: string) => (lang === "ta" ? ta : en);
  switch (next?.type) {
    case "service":
      return L("Which application are these for?", "இவை எந்த விண்ணப்பத்திற்கு?");
    case "question":
      return L(next.question.label_en, next.question.label_ta);
    case "difference": {
      const { conflict: c } = next;
      const field = FIELD[c.field][lang];
      const role = ROLE[c.role]?.[lang] ?? "";
      return c.reason === "two_readings"
        ? L(
            `I read this ${field.toLowerCase()} in two ways. What does the paper say?`,
            `${field}: இரண்டு விதமாகப் படித்தேன். ஆவணத்தில் எது உள்ளது?`,
          )
        : L(
            `${field} does not match (${role.toLowerCase()}). Please check the original papers.`,
            `${field} பொருந்தவில்லை (${role}). அசல் ஆவணங்களைச் சரிபார்க்கவும்.`,
          );
    }
    default:
      return "";
  }
}
