import { ageOn } from "./age";
import type { Job } from "./case";
import { isoDate } from "./customers";
import type { Answer, Service } from "./types";

const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
};

/** Birth dates known for the applicant: the chosen one, or what each paper says. */
export function birthDates(job: Pick<Job, "docs" | "details">): string[] {
  const chosen = job.details.date_of_birth;
  const all = chosen
    ? [chosen]
    : job.docs
        .filter((d) => d.role === "applicant")
        .map((d) => isoDate(d.fields.date_of_birth ?? ""));
  return [...new Set(all.filter((d) => ageOn(d, today())))];
}

const answerFor = (
  rule: NonNullable<Service["questions"][number]["known_by"]>,
  born: string,
): boolean =>
  rule.since ? born >= rule.since : ageOn(born, today())!.years < rule.under!;

/**
 * Answers that the papers already give, so nobody asks for them. Papers that would give
 * different answers give none, and an answer from the operator always stays.
 */
export function withFacts(job: Job): Job {
  if (!job.service) return job;
  const dates = birthDates(job);
  const answers: Record<string, Answer> = { ...job.answers };
  const before = job.fromPapers ?? [];
  const now: string[] = [];
  for (const q of job.service.questions) {
    if (!q.known_by || (q.id in answers && !before.includes(q.id))) continue;
    delete answers[q.id];
    if (q.ask_if && answers[q.ask_if.q] !== q.ask_if.eq) continue;
    const said = new Set(dates.map((d) => answerFor(q.known_by!, d)));
    if (said.size !== 1) continue;
    answers[q.id] = [...said][0];
    now.push(q.id);
  }
  const same =
    now.join() === before.join() &&
    JSON.stringify(answers) === JSON.stringify(job.answers);
  return same ? job : { ...job, answers, fromPapers: now };
}

/** Full years of the applicant, when the papers agree. */
export function ageOf(job: Pick<Job, "docs" | "details">): number | null {
  const ages = new Set(birthDates(job).map((d) => ageOn(d, today())!.years));
  return ages.size === 1 ? [...ages][0] : null;
}
