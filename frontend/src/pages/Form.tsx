import { Consent } from "../components/Consent";
import { ArrowLeft, ExternalLink, TriangleAlert } from "lucide-react";
import { useRef } from "react";
import { Info } from "../components/Info";
import { Kolam } from "../components/Kolam";
import { Link } from "../components/Link";
import { OfficialPanel } from "../components/Official";
import { type CaseStep } from "../lib/case";
import type { Service } from "../lib/types";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";

import { Checklist } from "../components/form/Checklist";
import { Files } from "../components/form/Files";
import { Finish } from "../components/form/Finish";
import { Review } from "../components/form/Review";

const STEPS = ["list", "files", "check", "download"] as const;

/** The form of one service: everything about the case, for one last check. */
export function Form() {
  const { L, job } = useWorkspace();
  return (
    <div className="case">
      <Link to="/" className="back">
        <ArrowLeft aria-hidden size={16} />
        {L("Back to the agent", "முகவரிடம் திரும்பு")}
      </Link>
      {job.service ? (
        <CaseForm service={job.service} />
      ) : (
        <>
          <h1>{L("No case is open", "பணி எதுவும் திறக்கப்படவில்லை")}</h1>
          <div>
            <Link to="/services" className="btn main">
              {L("Choose a service", "சேவையைத் தேர்வு செய்")}
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

function CaseForm({ service }: { service: Service }) {
  const {
    L,
    evaluation,
    evaluationError,
    retryEvaluation,
    openConflicts,
    lang,
    caseStep: step,
    setCaseStep,
    asking,
    thinking,
  } = useWorkspace();
  const heading = useRef<HTMLHeadingElement>(null);
  if (!service.requirements.length)
    return (
      <>
        <ServiceHeader service={service} />
        <DirectoryOnly service={service} />
        <OfficialPanel service={service} />
      </>
    );
  const names: Record<CaseStep, string> = {
    list: L("Checklist", "பட்டியல்"),
    files: L("Documents", "ஆவணங்கள்"),
    check: L("Review", "சரிபார்ப்பு"),
    download: L("Download", "பதிவிறக்கம்"),
  };
  const move = (to: CaseStep) => {
    setCaseStep(to);
    requestAnimationFrame(() => heading.current?.focus());
  };
  const next = STEPS[STEPS.indexOf(step) + 1];
  const nextText = {
    files: L("Add documents", "ஆவணங்களைச் சேர்"),
    check: L("Check details", "விவரங்களைச் சரிபார்"),
    download: L("Go to download", "பதிவிறக்கத்திற்குச் செல்"),
    list: "",
  };
  return (
    <>
      <ServiceHeader service={service} />
      {evaluation && evaluation.total > 0 && (
        <div className="whole">
          <Kolam progress={evaluation.done / evaluation.total} />
          <p>
            <span className="progress">
              {L(
                `${evaluation.done} of ${evaluation.total} ready`,
                `${evaluation.total}-இல் ${evaluation.done} தயார்`,
              )}
            </span>
          </p>
        </div>
      )}
      {asking > 0 ? (
        <Consent count={asking} />
      ) : (
        thinking && (
          <p className="hint" role="status">
            {L("Reading the papers…", "ஆவணங்களைப் படிக்கிறது…")}
          </p>
        )
      )}
      <ol className="steps">
        {STEPS.map((s) => (
          <li key={s}>
            <button
              aria-current={s === step ? "step" : undefined}
              onClick={() => move(s)}
            >
              {names[s]}
              {s === "check" && openConflicts.length > 0 && (
                <span className="count">{openConflicts.length}</span>
              )}
            </button>
          </li>
        ))}
      </ol>
      <h2 ref={heading} tabIndex={-1} className="step-title">
        {names[step]}
      </h2>
      {evaluationError && (
        <div className="notice bad" role="alert">
          <p>{ERROR[evaluationError][lang]}</p>
          <button className="btn" onClick={retryEvaluation}>
            {L("Try again", "மீண்டும் முயல்க")}
          </button>
        </div>
      )}
      <div key={step} className="step-body">
        {step === "list" && <Checklist service={service} />}
        {step === "files" && <Files service={service} />}
        {step === "check" && <Review />}
        {step === "download" && <Finish service={service} />}
      </div>
      {next && (
        <div className="row end step-next">
          <button className="btn main" onClick={() => move(next)}>
            {nextText[next]}
          </button>
        </div>
      )}
      {step === "list" && <OfficialPanel service={service} />}
    </>
  );
}

function ServiceHeader({ service: s }: { service: Service }) {
  const { L } = useWorkspace();
  return (
    <header className="service-head">
      <div>
        <h1>
          {L(s.label_en, s.label_ta)}
          {s.summary_en && <Info>{L(s.summary_en, s.summary_ta)}</Info>}
        </h1>
        <p className="spec">
          {[s.authority, s.official_code].filter(Boolean).join(" · ")}
        </p>
      </div>
      <a
        className="btn"
        href={s.official_url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {L("Official site", "அதிகாரப்பூர்வ தளம்")}
        <ExternalLink aria-hidden size={16} />
      </a>
      {s.window_status === "closed" && (
        <p className="notice warn full">
          <TriangleAlert aria-hidden size={18} />
          {L(
            `Applications closed on ${s.closes_at?.slice(0, 10)}. This list is for practice only.`,
            `விண்ணப்பம் ${s.closes_at?.slice(0, 10)} அன்று முடிந்தது. இந்தப் பட்டியல் பயிற்சிக்கு மட்டும்.`,
          )}
        </p>
      )}
    </header>
  );
}

function DirectoryOnly({ service: s }: { service: Service }) {
  const { L } = useWorkspace();
  return (
    <section className="notice warn stack">
      <p>
        <strong>
          {L(
            "No verified document list yet.",
            "சரிபார்த்த ஆவணப் பட்டியல் இன்னும் இல்லை.",
          )}
        </strong>
      </p>
      {s.open_issues.length > 1 && (
        <p>{L(s.open_issues[1], s.open_issues_ta[1])}</p>
      )}
      <div className="row">
        <a
          className="btn main"
          href={s.official_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {L("Open the official site", "அதிகாரப்பூர்வ தளத்தைத் திற")}
          <ExternalLink aria-hidden size={16} />
        </a>
        <Link className="btn" to="/tools">
          {L("Photo and PDF tools", "போட்டோ, PDF கருவிகள்")}
        </Link>
      </div>
    </section>
  );
}
