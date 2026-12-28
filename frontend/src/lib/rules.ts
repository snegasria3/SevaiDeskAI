import type { Job } from "./case";
import type { Conflict } from "./compare";
import type { Answer, Condition, Doc, Requirement, Service } from "./types";

type Answers = Record<string, Answer>;

/** An unanswered question gives null, never false. The server judges readiness the same way. */
export function holds(
  node: Condition | null,
  answers: Answers,
): boolean | null {
  if (!node) return true;
  if ("q" in node) {
    if (!(node.q in answers)) return null;
    const value = answers[node.q];
    return "eq" in node ? value === node.eq : node.in.includes(value);
  }
  const all = "all" in node;
  const parts = (all ? node.all : node.any).map((n) => holds(n, answers));
  if (parts.includes(!all)) return !all;
  return parts.includes(null) ? null : all;
}

/** A question that cannot apply is answered "no". An adult was not born after 2023. */
export function answersOf(service: Service, answers: Answers): Answers {
  const out: Answers = {};
  for (const q of service.questions) {
    const asked = holds(q.ask_if, out);
    if (asked === false) out[q.id] = false;
    else if (asked && q.id in answers) out[q.id] = answers[q.id];
  }
  return out;
}

/** Everything on the checklist that these answers do not rule out. */
export function neededFor(service: Service, answers: Answers): Requirement[] {
  const known = answersOf(service, answers);
  return service.requirements.filter(
    (r) => holds(r.condition, known) !== false,
  );
}

/** How the official lists name each kind of paper. */
const NAMES: Record<string, RegExp> = {
  aadhaar: /aadhaar/i,
  pan: /\bpan\b/i,
  voter_id: /voter|\bepic\b/i,
  ration_card: /ration|smart card/i,
  driving_licence: /driving/i,
  passport: /passport(?!.?size)/i,
  birth_certificate: /birth certificate/i,
  mark_sheet: /mark ?(sheet|list)|matriculation|10th/i,
  transfer_certificate: /transfer certificate/i,
  community_certificate: /community certificate/i,
  income_certificate: /income certificate/i,
  salary_certificate: /salary/i,
  death_certificate: /death certificate/i,
  bank_passbook: /passbook/i,
  bill: /\bbill\b/i,
  address_proof: /proof of address|address proof/i,
};
/** Some services are filled from details alone, such as a business registration. */
export const asksPapers = (s: Service) =>
  s.requirements.some((r) => !["manual_action", "unknown"].includes(r.kind));

export const isOwn = (r: Requirement) =>
  ["applicant", "applicant_or_family"].includes(r.subject_role);

/** Whether the official list takes this kind of paper for this requirement of the applicant. */
export const fits = (kind: string | null, r: Requirement) =>
  Boolean(kind && NAMES[kind]) &&
  r.media === "document" &&
  r.kind !== "manual_action" &&
  isOwn(r) &&
  [r.label_en, ...r.alternatives.map((a) => a.en)].some((n) =>
    NAMES[kind!].test(n),
  );

const back = (d: Doc) => Number(d.side === "back");
/**
 * The papers behind one requirement. Where nothing was added for it, a paper that already serves
 * another one is used again: one Aadhaar can prove both identity and address.
 */
export function papersFor(
  job: Pick<Job, "service" | "answers" | "docs">,
  id: string,
): Doc[] {
  const order = (list: Doc[]) => list.sort((a, b) => back(a) - back(b));
  const own = job.docs.filter((d) => d.requirementId === id);
  if (own.length || !job.service) return order(own);
  const need = neededFor(job.service, job.answers).find((r) => r.id === id);
  const lender =
    need &&
    job.docs.find(
      (d) => d.requirementId && d.role === "applicant" && fits(d.kind, need),
    );
  return lender
    ? order(
        job.docs.filter(
          (d) =>
            d.requirementId === lender.requirementId && d.kind === lender.kind,
        ),
      )
    : [];
}

/** What the official pages of this service say about a detail that differs. */
export const matchRule = (service: Service | null, c: Conflict) =>
  (c.role === "applicant" &&
    c.reason !== "two_readings" &&
    service?.matching.find((m) => m.field === c.field)) ||
  null;

/** Which of the two papers decides, going by that rule, or -1. */
export function decidingItem(
  service: Service | null,
  c: Conflict,
  docs: Doc[],
) {
  const rule = matchRule(service, c);
  const decides = c.items.map(({ docId }) => {
    const d = docs.find((x) => x.id === docId);
    return rule?.rule === "aadhaar"
      ? d?.kind === "aadhaar"
      : rule?.rule === "proof"
        ? rule.requirement_ids.includes(d?.requirementId ?? "")
        : false;
  });
  return decides[0] === decides[1] ? -1 : decides.indexOf(true);
}

/** The service takes no proof of this detail, so a difference does not stop the application. */
export const isFree = (service: Service | null, c: Conflict) =>
  matchRule(service, c)?.rule === "free";
