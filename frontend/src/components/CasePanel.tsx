import {
  ArrowRight,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleHelp,
} from "lucide-react";
import { missingDetails } from "../lib/formDetails";
import {
  isListed,
  nextStep,
  notesFor,
  openDifferences,
  questionsFor,
  type Next,
} from "../lib/nextStep";
import { neededFor } from "../lib/rules";
import type { Service } from "../lib/types";
import { useWorkspace } from "../lib/workspace";
import { Kolam } from "./Kolam";

type State = "done" | "fix" | "question" | "open";
const ICON = {
  done: CircleCheck,
  fix: CircleAlert,
  question: CircleHelp,
  open: Circle,
};

function Line({ state, children }: { state: State; children: string }) {
  const Icon = ICON[state];
  return (
    <li className={state}>
      <Icon aria-hidden size={17} />
      <span>{children}</span>
    </li>
  );
}

/** Where this application stands, beside the talk. Everything here is counted, not written by AI. */
export function CasePanel({ service }: { service: Service }) {
  const { L, job, person, evaluation, thinking } = useWorkspace();
  const next = nextStep(job, person);
  const listed = isListed(job);
  const questions = questionsFor(job);
  const answered = questions.filter((q) => q.id in job.answers).length;
  const stopped = notesFor(job).some((n) => n.note.stop);
  const papers = neededFor(service, job.answers).filter(
    (r) => r.kind !== "unknown",
  );
  const state = (id: string): State => {
    const s = evaluation?.requirements.find((r) => r.id === id)?.status;
    return s === "done" || s === "fix" || s === "question" ? s : "open";
  };
  const differences = openDifferences(job).length;
  const missing = missingDetails(service, person.fields).length;
  const { done, total } = evaluation ?? { done: 0, total: 0 };
  return (
    <aside
      className="case-panel"
      aria-label={L("Context and checklist", "விவரமும் பட்டியலும்")}
    >
      <section>
        <header>
          <h2>{L("Checklist", "பட்டியல்")}</h2>
          {listed && total > 0 && (
            <span className="num">
              {done}/{total}
            </span>
          )}
          <Kolam n={2} progress={listed && total ? done / total : 0} />
        </header>
        <ul>
          {questions.length > 0 && (
            <Line
              state={
                stopped
                  ? "fix"
                  : answered === questions.length
                    ? "done"
                    : "open"
              }
            >
              {L(
                `Questions, ${answered} of ${questions.length}`,
                `கேள்விகள், ${questions.length}-இல் ${answered}`,
              )}
            </Line>
          )}
          {listed ? (
            <>
              {papers.map((r) => (
                <Line key={r.id} state={state(r.id)}>
                  {L(r.label_en, r.label_ta)}
                </Line>
              ))}
              {job.docs.length > 0 && (
                <>
                  <Line state={differences ? "fix" : "done"}>
                    {differences
                      ? L("Papers that differ", "பொருந்தாத ஆவணங்கள்")
                      : L("Papers agree", "ஆவணங்கள் பொருந்துகின்றன")}
                  </Line>
                  <Line state={missing ? "open" : "done"}>
                    {missing
                      ? L(
                          `Details for the form, ${missing} missing`,
                          `படிவ விவரங்கள், ${missing} இல்லை`,
                        )
                      : L("Details for the form", "படிவ விவரங்கள்")}
                  </Line>
                </>
              )}
            </>
          ) : (
            <li className="wait">
              {L(
                "The papers appear after the questions.",
                "கேள்விகளுக்குப் பிறகு ஆவணங்கள் தெரியும்.",
              )}
            </li>
          )}
        </ul>
      </section>
      {next && !thinking && (
        <button
          type="button"
          className="next-now"
          onClick={() => {
            const card = document.querySelector<HTMLElement>(".log .next");
            card?.scrollIntoView({ block: "center", behavior: "smooth" });
            card
              ?.querySelector<HTMLElement>("button, a, input")
              ?.focus({ preventScroll: true });
          }}
        >
          <span>{L("Next step", "அடுத்த படி")}</span>
          <strong>{nextName(next, done === total && total > 0, L)}</strong>
          <ArrowRight aria-hidden size={17} />
        </button>
      )}
    </aside>
  );
}

/** The next step in a few words. The talk says the rest. */
function nextName(
  next: NonNullable<Next>,
  ready: boolean,
  L: (en: string, ta: string) => string,
) {
  switch (next.type) {
    case "service":
      return L("Choose the application", "விண்ணப்பத்தைத் தேர்வு செய்யவும்");
    case "question":
      return L("Answer the question", "கேள்விக்குப் பதில் சொல்லவும்");
    case "stop":
      return L("Choose how to go on", "எப்படித் தொடர்வது என்று தேர்வு செய்யவும்");
    case "difference":
      return L("Check the difference", "வேறுபாட்டைச் சரிபார்க்கவும்");
    case "details":
      return L("Give the missing details", "இல்லாத விவரங்களைத் தரவும்");
    default:
      return ready
        ? L("Fill the portal", "போர்ட்டலை நிரப்பவும்")
        : L("Add the missing papers", "இல்லாத ஆவணங்களைச் சேர்க்கவும்");
  }
}
