import { ArrowRight, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { answersTo } from "../lib/answers";
import { detailName } from "../lib/details";
import { nextStep, nextText, questionsFor, type Next } from "../lib/nextStep";
import { missingDetails } from "../lib/formDetails";
import { asksPapers, decidingItem } from "../lib/rules";
import type { Evaluation, Service } from "../lib/types";
import { FIELD, ISSUE, QUALITY, ROLE } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Applicant } from "./Applicant";
import { ShortNote } from "./Brief";
import { Details } from "./Details";
import { FilePick } from "./FilePick";
import { Info } from "./Info";
import { Link } from "./Link";
import { RuleNote } from "./RuleNote";
import { ServiceChips } from "./ServiceChips";
import { ToPortal } from "./ToPortal";
import { inLang } from "../lib/lang";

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
      : next?.type === "stop"
        ? "stop-" + next.question.id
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
    case "stop":
      body = <Stop next={next} />;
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

/** An answer that ends this application: the official reason, and the way that fits. */
function Stop({ next }: { next: Of<"stop"> }) {
  const { L, lang, job, catalogue, setAnswer, postpone, post, openService } =
    useWorkspace();
  const { question: q, note } = next;
  const text = nextText(next, lang);
  const reply = (words: string) =>
    post({ who: "ai", text }, { who: "you", text: words });
  const source = job.service?.sources.find((s) =>
    note.source_ids.includes(s.id),
  );
  const other = catalogue.find((s) => s.id === note.service);
  return (
    <>
      <p className="say ai">{text}</p>
      {source && (
        <a
          className="source-line"
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {source.issuer.split(" (")[0]}
          <ExternalLink aria-hidden size={13} />
        </a>
      )}
      <div className="replies">
        {other && (
          <button
            className="btn main"
            onClick={() => {
              const label = L(other.label_en, other.label_ta);
              reply(label);
              void openService(other.id, true);
            }}
          >
            {L("Open ", "திற: ")}
            {L(other.label_en, other.label_ta)}
          </button>
        )}
        {note.url && (
          <a
            className="btn main"
            href={note.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {L("Open the official site", "அதிகாரப்பூர்வ தளத்தைத் திற")}
            <ExternalLink aria-hidden size={16} />
          </a>
        )}
        <button className="btn" onClick={() => setAnswer(q.id, undefined)}>
          {L("Change the answer", "பதிலை மாற்று")}
        </button>
        <button
          className="btn quiet"
          onClick={() => {
            postpone("stop-" + q.id);
            reply(L("Show the list anyway", "இருந்தாலும் பட்டியலைக் காட்டு"));
          }}
        >
          {L("Show the list anyway", "இருந்தாலும் பட்டியலைக் காட்டு")}
        </button>
      </div>
    </>
  );
}

function Question({ next }: { next: Of<"question"> }) {
  const { L, lang, job, setAnswer, postpone, post } = useWorkspace();
  const { question: q } = next;
  const all = questionsFor(job);
  const text = nextText(next, lang);
  const reply = (words: string) =>
    post({ who: "ai", text }, { who: "you", text: words });
  return (
    <>
      <p className="say ai">
        {text}
        {all.length > 1 && (
          <span
            className="count"
            aria-label={L(
              `Question ${all.indexOf(q) + 1} of ${all.length}`,
              `கேள்வி ${all.indexOf(q) + 1}, மொத்தம் ${all.length}`,
            )}
          >
            {all.indexOf(q) + 1}/{all.length}
          </span>
        )}
      </p>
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

/** Values for the example under the question. They are invented. */
const EXAMPLE: Record<string, string> = {
  mobile: "9000000001",
  email: "name@example.com",
  pincode: "636455",
  district: "Salem",
  village: "Omalur",
};

/** Everything still missing, in one place. It can be typed in the chat or into a form. */
function AskDetails({
  next,
  service,
}: {
  next: Of<"details">;
  service: Service;
}) {
  const { L, lang, person, postpone, evaluation } = useWorkspace();
  const [form, setForm] = useState(false);
  const open = missingDetails(service, person.fields);
  if (form)
    return (
      <>
        <p className="say ai">{nextText(next, lang)}</p>
        <Details service={service} onDone={() => postpone("details")} />
      </>
    );
  const papers = evaluation ? missingPapers(service, evaluation) : [];
  const example = open
    .filter((k) => EXAMPLE[k])
    .slice(0, 2)
    .map((k) => `${detailName(k, lang)} ${EXAMPLE[k]}`)
    .join(", ");
  return (
    <>
      <p className="say ai">{nextText(next, lang)}</p>
      <div className="card asks">
        <ul className="wanted">
          {open.map((k) => (
            <li key={k}>{detailName(k, lang)}</li>
          ))}
        </ul>
        {example && (
          <p className="hint">
            {L("For example: ", "உதாரணம்: ")}
            {example}
          </p>
        )}
        <div className="row">
          <button className="btn main" onClick={() => setForm(true)}>
            {L("Fill a form", "படிவத்தில் நிரப்பு")}
          </button>
          <button className="btn quiet" onClick={() => postpone("details")}>
            {L("Skip for now", "இப்போது வேண்டாம்")}
          </button>
        </div>
      </div>
      {papers.length > 0 && (
        <p className="say ai">
          {L("Also attach: ", "இவற்றையும் இணைக்கவும்: ")}
          <strong>
            {papers.map(({ need: r }) => L(r.label_en, r.label_ta)).join(", ")}
          </strong>
        </p>
      )}
    </>
  );
}

/** Papers that are not here yet or need another try, each with its short note. */
function Missing({ service }: { service: Service }) {
  const { L, lang, job, evaluation } = useWorkspace();
  if (!evaluation) return null;
  const missing = missingPapers(service, evaluation);
  if (!missing.length) return null;
  /** What is wrong with the picture itself. */
  const whyUnclear = (id: string) =>
    job.docs
      .filter((d) => job.outputs[id]?.docIds.includes(d.id))
      .flatMap(
        (d) => d.quality?.warnings.map((w) => inLang(lang, QUALITY[w])) ?? [],
      );
  return (
    <>
      <p className="say ai">
        {L(
          "These papers are still needed. Attach them below.",
          "இந்த ஆவணங்கள் இன்னும் தேவை. கீழே இணைக்கவும்.",
        )}
      </p>
      <ul className="needs">
        {missing.map(({ need: r, state }) => (
          <li key={r.id}>
            <strong>{L(r.label_en, r.label_ta)}</strong>
            {!["applicant", "applicant_or_family"].includes(r.subject_role) && (
              <span className="tag">{inLang(lang, ROLE[r.subject_role])}</span>
            )}
            {state.status === "fix" ? (
              <p>
                {state.issues
                  .flatMap((i) =>
                    i === "quality"
                      ? whyUnclear(r.id)
                      : [inLang(lang, ISSUE[i])],
                  )
                  .join(" ")}
              </p>
            ) : (
              <ShortNote requirement={r} />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function missingPapers(service: Service, evaluation: Evaluation) {
  return service.requirements.flatMap((need) => {
    const state = evaluation.requirements.find((r) => r.id === need.id);
    return state &&
      !["manual_action", "unknown"].includes(need.kind) &&
      ["missing", "fix"].includes(state.status)
      ? [{ need, state }]
      : [];
  });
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
    attach,
  } = useWorkspace();
  if (!evaluation) return null;
  const missing = missingPapers(service, evaluation);
  const started = job.docs.length > 0 || !asksPapers(service);
  const ready = started && !missing.length && !openConflicts.length;
  const form = (
    <Link
      className={"btn" + (started && !ready && !missing.length ? " main" : "")}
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
      main={!started || missing.length > 0}
      label={L("Add papers", "ஆவணங்களைச் சேர்")}
      onFiles={attach}
    />
  );
  if (!started)
    return (
      <>
        <p className="say ai">
          {L(
            "Attach the papers you have, in any order. I read and sort them.",
            "உள்ள ஆவணங்களை எந்த வரிசையிலும் இணைக்கவும். நான் படித்து வகைப்படுத்துகிறேன்.",
          )}
        </p>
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
            <strong>{inLang(lang, FIELD[c.field])}:</strong>{" "}
            {c.items.map((i) => i.value).join(" / ")}
          </p>
          <RuleNote conflict={c} />
        </div>
      ))}
      {missing.length ? (
        <Missing service={service} />
      ) : (
        <p className="say ai">
          {!ready
            ? L(
                "The papers are in. Some things still need a check.",
                "ஆவணங்கள் உள்ளன. சிலவற்றைச் சரிபார்க்க வேண்டும்.",
              )
            : missingDetails(service, person.fields).length
              ? L(
                  "The papers are ready. Tell me the empty details, or fill them on the portal.",
                  "ஆவணங்கள் தயார். காலியான விவரங்களைச் சொல்லவும், அல்லது தளத்தில் நிரப்பவும்.",
                )
              : L(
                  "Everything is ready. Is this right?",
                  "எல்லாம் தயார். இவை சரியா?",
                )}
        </p>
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
