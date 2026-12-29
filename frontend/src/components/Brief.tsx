import {
  Circle,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  ExternalLink,
} from "lucide-react";
import { ageOf } from "../lib/facts";
import { limitText } from "../lib/limits";
import { answersTo } from "../lib/answers";
import { notesFor, questionsFor } from "../lib/nextStep";
import { asksPapers, neededFor, papersFor } from "../lib/rules";
import type { Requirement, Service } from "../lib/types";
import { ROLE } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Notes } from "./Notes";
import { inLang } from "../lib/lang";

/** The site where the form is. */
const host = (s: Service) =>
  new URL(s.apply_url || s.official_url).hostname.replace(/^www\./, "");
const day = (iso: string) => iso.split("-").reverse().join("-");

/** What a paper must be, in one line: which ones count, how it must look, how big it may be. */
export function ShortNote({ requirement: r }: { requirement: Requirement }) {
  const { L, lang } = useWorkspace();
  const any = r.alternatives.map((a) => inLang(lang, a)).join(", ");
  const rule = L(r.notes_en, r.notes_ta);
  return (
    <>
      {any && (
        <p>
          {L("Any one: ", "ஏதேனும் ஒன்று: ")}
          {any}
        </p>
      )}
      {rule && <p>{rule}</p>}
      {r.file_spec && <p className="spec">{limitText(r, L)}</p>}
    </>
  );
}

/** The checklist inside the talk. It ticks itself off while papers arrive. */
export function Brief({ service: s }: { service: Service }) {
  const { L, lang, job, evaluation, kindName, setAnswer } = useWorkspace();
  const papers = neededFor(s, job.answers).filter((r) => r.kind !== "unknown");
  const status = (id: string) =>
    evaluation?.requirements.find((r) => r.id === id)?.status;
  const used = s.sources.filter((x) =>
    papers.some((r) => r.source_ids.includes(x.id)),
  );
  const age = ageOf(job);
  const known = s.questions.filter((q) => job.fromPapers?.includes(q.id));
  const said = questionsFor(job).filter(
    (q) => q.id in job.answers && !known.includes(q),
  );
  /** Rules that go with an answer, such as a number the customer needs first. */
  const first = notesFor(job).map((n) => n.note);
  return (
    <article className="card brief" aria-labelledby={"brief-" + s.id}>
      <header>
        <h2 id={"brief-" + s.id}>
          {L(`What ${s.label_en} needs`, `${s.label_ta}: தேவையானவை`)}
        </h2>
        {evaluation && evaluation.total > 0 && (
          <span className="progress-count">
            {evaluation.done}/{evaluation.total}
          </span>
        )}
      </header>
      {first.map((n) => (
        <p key={n.en} className="fact first">
          <span>{inLang(lang, n)}</span>
        </p>
      ))}
      <ul>
        {papers.map((r) => {
          const state = status(r.id);
          const kinds = papersFor(job, r.id).map((d) => kindName(d.kind));
          const Icon =
            state === "done"
              ? CircleCheck
              : state === "fix"
                ? CircleAlert
                : state === "question"
                  ? CircleHelp
                  : Circle;
          return (
            <li key={r.id} className={state}>
              <Icon aria-hidden size={18} />
              <div>
                <strong>{L(r.label_en, r.label_ta)}</strong>
                {!["applicant", "applicant_or_family"].includes(
                  r.subject_role,
                ) && (
                  <span className="tag">
                    {L(
                      ROLE[r.subject_role]?.en ?? "",
                      ROLE[r.subject_role]?.ta ?? "",
                    )}
                  </span>
                )}
                {state === "question" && (
                  <span className="tag">
                    {L("Depends on an answer", "பதிலைப் பொறுத்தது")}
                  </span>
                )}
                {state === "done" ? (
                  <span className="have">
                    {r.media === "document" && kinds.length
                      ? kinds[0]
                      : L("Ready", "தயார்")}
                  </span>
                ) : (
                  <ShortNote requirement={r} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {known.map((q) => (
        <p key={q.id} className="fact">
          <span>
            {L(q.label_en, q.label_ta)}{" "}
            <strong>
              {job.answers[q.id] ? L("Yes", "ஆம்") : L("No", "இல்லை")}
            </strong>
            {age !== null &&
              L(
                `. Age ${age}, from the date of birth.`,
                `. வயது ${age}, பிறந்த தேதியின்படி.`,
              )}
          </span>
          <button
            type="button"
            className="link"
            onClick={() => setAnswer(q.id, !job.answers[q.id])}
          >
            {L("Change", "மாற்று")}
          </button>
        </p>
      ))}
      {s.fees.length > 0 && (
        <p className="fact plain">
          <span>
            <strong>{L("Cost", "செலவு")}</strong>{" "}
            {s.fees
              .map(
                (f) =>
                  `${L(f.label_en, f.label_ta).split(". ")[0]}: ${f.inr ? "₹" + f.inr : L("free", "இலவசம்")}`,
              )
              .join(" · ")}
          </span>
        </p>
      )}
      <ol className="how">
        {asksPapers(s) && (
          <li>
            {L(
              "Attach what you have, in any order.",
              "உள்ளவற்றை எந்த வரிசையிலும் இணைக்கவும்.",
            )}
          </li>
        )}
        <li>
          {L(
            "I read them, fit the sizes and ask only for what is missing.",
            "நான் படித்து, அளவைச் சரிசெய்து, இல்லாததை மட்டும் கேட்பேன்.",
          )}
        </li>
        <li>
          {L(
            `I fill the form on ${host(s)}. The customer gives the OTP. You check, pay and submit.`,
            `${host(s)} படிவத்தை நான் நிரப்புவேன். OTP வாடிக்கையாளர் தருவார். நீங்கள் சரிபார்த்து, கட்டணம் செலுத்தி, சமர்ப்பிக்கவும்.`,
          )}
        </li>
      </ol>
      {said.length > 0 && (
        <details className="more">
          <summary>{L("Your answers", "உங்கள் பதில்கள்")}</summary>
          <ul className="said">
            {said.map((q) => (
              <li key={q.id}>
                <span>{L(q.label_en, q.label_ta)}</span>
                <strong>
                  {
                    answersTo(q, lang).find(
                      (o) => o.value === job.answers[q.id],
                    )?.text
                  }
                </strong>
                <button
                  type="button"
                  className="link"
                  onClick={() => setAnswer(q.id, undefined)}
                >
                  {L("Change", "மாற்று")}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="more">
        <summary>
          {L(
            "Full notes: cost, time and rules",
            "முழுக் குறிப்புகள்: செலவு, காலம், விதிகள்",
          )}
        </summary>
        <Notes service={s} />
      </details>
      <footer className="sources">
        <span>{L("Sources", "ஆதாரங்கள்")}</span>
        {used.map((x) => (
          <a
            key={x.id}
            href={x.url}
            target="_blank"
            rel="noopener noreferrer"
            title={x.anchor}
          >
            {x.issuer.split(" (")[0]}: {x.anchor.split(/[:,]/)[0]}
            <span>{day(x.retrieved_date)}</span>
            <ExternalLink aria-hidden size={13} />
          </a>
        ))}
      </footer>
    </article>
  );
}
