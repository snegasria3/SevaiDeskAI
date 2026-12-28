import { ArrowRight, ExternalLink } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { nextStep, nextText, type Next } from "../lib/nextStep";
import { missingDetails } from "../lib/formDetails";
import { decidingItem } from "../lib/rules";
import type { Service } from "../lib/types";
import { FIELD, ISSUE, QUALITY, ROLE } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Applicant } from "./Applicant";
import { Details } from "./Details";
import { FilePick } from "./FilePick";
import { Info } from "./Info";
import { Link } from "./Link";
import { Notes } from "./Notes";
import { RuleNote } from "./RuleNote";
import { ServiceChips } from "./ServiceChips";
import { ToPortal } from "./ToPortal";

type Of<T> = Extract<Next, { type: T }>;

/** What the agent needs from the operator now, with buttons that answer it. */
export function NextCard() {
  const { L, job, person, thinking } = useWorkspace();
  const next = nextStep(job, person);
  const box = useRef<HTMLElement>(null);
  const replied = useRef(false);
  const key =
    next?.type === "question"
      ? next.question.id
      : next?.type === "difference"
        ? next.conflict.id
        : next?.type;
  // The pressed button is gone, so the keyboard goes on to the next answer.
  useEffect(() => {
    if (replied.current)
      box.current
        ?.querySelector<HTMLElement>("button, a, input")
        ?.focus({ preventScroll: true });
    replied.current = false;
  }, [key]);
  if (thinking || !next) return null;
  let body: ReactNode;
  switch (next.type) {
    case "service":
      body = <WhichService next={next} />;
      break;
    case "question":
      body = <Question next={next} />;
      break;
    case "difference":
      body = <Difference next={next} />;
      break;
    case "details":
      body = <AskDetails next={next} service={job.service!} />;
      break;
    case "finish":
      body = job.service?.requirements.length ? (
        <Finish service={job.service} />
      ) : (
        <NoChecklist service={job.service!} />
      );
  }
  return (
    <section
      ref={box}
      key={key}
      className="next"
      aria-label={L("Next step", "அடுத்த படி")}
      onClickCapture={() => (replied.current = true)}
    >
      {body}
    </section>
  );
}

function WhichService({ next }: { next: Of<"service"> }) {
  const { lang } = useWorkspace();
  return (
    <>
      <Applicant service={null} />
      <p className="say ai">{nextText(next, lang)}</p>
      <ServiceChips />
    </>
  );
}

function Question({ next }: { next: Of<"question"> }) {
  const { L, lang, setAnswer, postpone, post } = useWorkspace();
  const { question: q } = next;
  const text = nextText(next, lang);
  const reply = (words: string) =>
    post({ who: "ai", text }, { who: "you", text: words });
  return (
    <>
      <p className="say ai">{text}</p>
      <div className="replies">
        {answersTo(q, lang).map((o) => (
          <button
            key={String(o.value)}
            className="btn"
            onClick={() => {
              setAnswer(q.id, o.value);
              reply(o.text);
            }}
          >
            {o.text}
          </button>
        ))}
        <button
          className="btn quiet"
          onClick={() => {
            postpone(q.id);
            reply(L("Not sure", "தெரியவில்லை"));
          }}
        >
          {L("Not sure", "தெரியவில்லை")}
        </button>
      </div>
    </>
  );
}

/** The answers a checklist question can have, in the language of the screen. */
export function answersTo(q: Service["questions"][number], lang: "ta" | "en") {
  if (q.answer_type !== "boolean")
    return q.options.map((o) => ({ value: o.value, text: o[lang] }));
  return lang === "ta"
    ? [
        { value: true, text: "ஆம்" },
        { value: false, text: "இல்லை" },
      ]
    : [
        { value: true, text: "Yes" },
        { value: false, text: "No" },
      ];
}

function Difference({ next }: { next: Of<"difference"> }) {
  const {
    L,
    lang,
    job,
    kindName,
    resolve,
    chooseReading,
    chooseValue,
    postpone,
    post,
  } = useWorkspace();
  const { conflict: c } = next;
  const text = nextText(next, lang);
  const hint = job.hints[c.id];
  // Only the applicant's own details go into the form.
  const own = c.role === "applicant";
  const decides = decidingItem(job.service, c, job.docs);
  /** The paper's place in the checklist, or else what it looks like. */
  const paper = (id: string) => {
    const doc = job.docs.find((d) => d.id === id);
    const place = job.service?.requirements.find(
      (r) => r.id === doc?.requirementId,
    );
    return place
      ? L(place.label_en, place.label_ta)
      : kindName(doc?.kind ?? null);
  };
  const reply = (words: string) =>
    post({ who: "ai", text }, { who: "you", text: words });
  const later = (
    <button
      className="btn quiet"
      onClick={() => {
        postpone(c.id);
        reply(L("Check later", "பிறகு பார்க்கிறேன்"));
      }}
    >
      {L("Check later", "பிறகு பார்க்கிறேன்")}
    </button>
  );
  if (c.reason === "two_readings")
    return (
      <>
        <p className="say ai">{text}</p>
        <div className="replies">
          {c.items.map((i, n) => (
            <button
              key={n}
              className="btn"
              onClick={() => {
                chooseReading(c, n);
                reply(i.value);
              }}
            >
              {i.value}
            </button>
          ))}
          {later}
        </div>
      </>
    );
  return (
    <>
      <p className="say ai">
        {text}
        <Info>
          {L(
            "The value you choose goes into the form. If a paper is wrong, the office that issued it must correct it. If it was read wrongly, correct it in the form.",
            "நீங்கள் தேர்வு செய்வதே படிவத்தில் வரும். ஆவணம் தவறாக இருந்தால், வழங்கிய அலுவலகமே திருத்த வேண்டும். தவறாகப் படிக்கப்பட்டிருந்தால், படிவத்தில் திருத்தவும்.",
          )}
        </Info>
      </p>
      <dl className="versus">
        {c.items.map((i, n) => (
          <div key={n} className={n === decides ? "counts" : ""}>
            <dt>{paper(i.docId)}</dt>
            <dd>{i.value}</dd>
            {n === decides && (
              <dd className="tag good">
                {L("Counts for this service", "இந்தச் சேவைக்கு இதுவே கணக்கு")}
              </dd>
            )}
          </div>
        ))}
      </dl>
      {own && <RuleNote conflict={c} />}
      {hint !== undefined && (hint >= 0.8 || hint <= 0.2) && (
        <p className="hint">
          {hint >= 0.8
            ? L("Probably the same person.", "அநேகமாக ஒரே நபர்.")
            : L("Probably different people.", "அநேகமாக வெவ்வேறு நபர்கள்.")}
        </p>
      )}
      <div className="replies">
        {own ? (
          c.items.map((i, n) => (
            <button
              key={n}
              className={"btn" + (n === decides ? " main" : "")}
              onClick={() => {
                chooseValue(c, n);
                reply(i.value);
              }}
            >
              {i.value}
            </button>
          ))
        ) : (
          <button
            className="btn"
            onClick={() => {
              resolve(c.id, true);
              reply(L("Checked, it is fine", "பார்த்தேன், சரிதான்"));
            }}
          >
            {L("Checked, it is fine", "பார்த்தேன், சரிதான்")}
          </button>
        )}
        {later}
      </div>
    </>
  );
}

function AskDetails({
  next,
  service,
}: {
  next: Of<"details">;
  service: Service;
}) {
  const { lang, postpone } = useWorkspace();
  return (
    <>
      <p className="say ai">{nextText(next, lang)}</p>
      <Details service={service} onDone={() => postpone("details")} />
    </>
  );
}

/** The end of the talk: what is ready, what is not, and the way to the form. */
function Finish({ service }: { service: Service }) {
  const {
    L,
    lang,
    job,
    evaluation,
    openConflicts,
    ignored,
    person,
    setCaseStep,
    take,
  } = useWorkspace();
  if (!evaluation) return null;
  const status = (id: string) =>
    evaluation.requirements.find((r) => r.id === id)?.status;
  const papers = service.requirements.filter(
    (r) => r.kind !== "manual_action" && r.kind !== "unknown",
  );
  const missing = papers.filter((r) =>
    ["missing", "fix"].includes(status(r.id)!),
  );
  /** What is wrong with the picture itself. */
  const whyUnclear = (id: string) =>
    job.docs
      .filter((d) => job.outputs[id]?.docIds.includes(d.id))
      .flatMap((d) => d.quality?.warnings.map((w) => QUALITY[w][lang]) ?? []);
  const started = job.docs.length > 0;
  const ready = started && !missing.length && !openConflicts.length;
  const form = (
    <Link
      className={"btn" + (started && !ready ? " main" : "")}
      to="/prepare"
      onFollow={() =>
        setCaseStep(openConflicts.length ? "check" : started ? "files" : "list")
      }
    >
      {L("Open the form", "படிவத்தைத் திற")}
      <ArrowRight aria-hidden size={16} />
    </Link>
  );
  const add = (
    <FilePick
      small
      main={!started}
      label={L("Add papers", "ஆவணங்களைச் சேர்")}
      onFiles={(f) => void take(f)}
    />
  );
  if (!started)
    return (
      <>
        <Notes service={service} />
        <div className="row">
          {add}
          {form}
        </div>
      </>
    );
  return (
    <>
      <Applicant service={service} />
      {ignored.map((c) => (
        <div key={c.id} className="ignored">
          <p>
            <strong>{FIELD[c.field][lang]}:</strong>{" "}
            {c.items.map((i) => i.value).join(" / ")}
          </p>
          <RuleNote conflict={c} />
        </div>
      ))}
      <p className="say ai">
        {ready
          ? missingDetails(service, person.fields).length
            ? L(
                "The papers are ready. Fill the empty details here, or on the portal.",
                "ஆவணங்கள் தயார். காலியான விவரங்களை இங்கே அல்லது தளத்தில் நிரப்பவும்.",
              )
            : L("Everything is ready. Is this right?", "எல்லாம் தயார். இவை சரியா?")
          : !missing.length
            ? L(
                "The papers are in. Some things still need a check.",
                "ஆவணங்கள் உள்ளன. சிலவற்றைச் சரிபார்க்க வேண்டும்.",
              )
            : L("These are still needed:", "இவை இன்னும் தேவை:")}
      </p>
      {missing.length > 0 && (
        <ul className="needs">
          {missing.map((r) => (
            <li key={r.id}>
              {L(r.label_en, r.label_ta)}
              {!["applicant", "applicant_or_family"].includes(
                r.subject_role,
              ) && <span className="tag">{ROLE[r.subject_role]?.[lang]}</span>}
              {status(r.id) === "fix" && (
                <p>
                  {evaluation.requirements
                    .find((x) => x.id === r.id)!
                    .issues.flatMap((i) =>
                      i === "quality" ? whyUnclear(r.id) : [ISSUE[i][lang]],
                    )
                    .join(" ")}
                </p>
              )}
              {status(r.id) !== "fix" && r.alternatives.length > 0 && (
                <p>
                  {L("Any one of these: ", "இவற்றில் ஏதேனும் ஒன்று: ")}
                  {r.alternatives.map((a) => a[lang]).join(", ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="handover">
        <div>
          <strong>{L(service.label_en, service.label_ta)}</strong>
          <span>
            {L(
              `${evaluation.done} of ${evaluation.total} ready`,
              `${evaluation.total}-இல் ${evaluation.done} தயார்`,
            )}
            {openConflicts.length > 0 &&
              L(
                ` · ${openConflicts.length} to check`,
                ` · சரிபார்க்க ${openConflicts.length}`,
              )}
          </span>
        </div>
        <div className="row">
          {ready && <ToPortal service={service} main />}
          {form}
          {!ready && add}
        </div>
      </div>
      <details className="sources-fold">
        <summary>
          {L("Notes for this application", "இந்த விண்ணப்பத்திற்கான குறிப்புகள்")}
        </summary>
        <Notes service={service} />
      </details>
    </>
  );
}

function NoChecklist({ service: s }: { service: Service }) {
  const { L } = useWorkspace();
  return (
    <>
      <p className="say ai">
        {L(
          `I have no verified paper list for ${s.label_en}. Please follow the official site.`,
          `${s.label_ta}: சரிபார்த்த ஆவணப் பட்டியல் என்னிடம் இல்லை. அதிகாரப்பூர்வ தளத்தைப் பார்க்கவும்.`,
        )}
      </p>
      <div className="replies">
        <a
          className="btn main"
          href={s.official_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {L("Official site", "அதிகாரப்பூர்வ தளம்")}
          <ExternalLink aria-hidden size={16} />
        </a>
        <Link className="btn" to="/tools">
          {L("Photo and PDF tools", "போட்டோ, PDF கருவிகள்")}
        </Link>
      </div>
    </>
  );
}
