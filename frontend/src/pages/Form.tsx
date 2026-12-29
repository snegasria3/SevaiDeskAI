import { ArrowLeft, ExternalLink, FileText, TriangleAlert } from "lucide-react";
import { useRef } from "react";
import { Empty } from "../components/Empty";
import { Kolam } from "../components/Kolam";
import { Link } from "../components/Link";
import { OfficialPanel } from "../components/Official";
import { Page } from "../components/Page";
import { type CaseStep } from "../lib/case";
import type { Service } from "../lib/types";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";

import { Checklist } from "../components/form/Checklist";
import { Files } from "../components/form/Files";
import { Finish } from "../components/form/Finish";
import { Review } from "../components/form/Review";
import { inLang } from "../lib/lang";

const STEPS = ["list", "files", "check", "download"] as const;

/** The form of one service: everything about the case, for one last check. */
export function Form() {
  const { L, job } = useWorkspace();
  const { service } = job;
  return (
    <Page
      title={
        service
          ? L(service.label_en, service.label_ta)
          : L("No application is open", "விண்ணப்பம் எதுவும் திறக்கப்படவில்லை")
      }
      info={
        service?.summary_en
          ? L(service.summary_en, service.summary_ta)
          : undefined
      }
      before={
        <Link
          to="/"
          className="btn quiet icon"
          label={L("Back to the agent", "முகவரிடம் திரும்பு")}
        >
          <ArrowLeft aria-hidden size={18} />
        </Link>
      }
      after={
        job.trial && <span className="tag info">{L("Practice", "பயிற்சி")}</span>
      }
      actions={
        service && (
          <a
            className="btn"
            href={service.official_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="roomy">
              {L("Official site", "அதிகாரப்பூர்வ தளம்")}
            </span>
            <ExternalLink aria-hidden size={16} />
          </a>
        )
      }
    >
      {service ? (
        <CaseForm service={service} />
      ) : (
        <Empty
          icon={FileText}
          title={L(
            "Choose a service to start.",
            "தொடங்க ஒரு சேவையைத் தேர்வு செய்யவும்.",
          )}
        >
          <Link to="/services" className="btn main">
            {L("Choose a service", "சேவையைத் தேர்வு செய்")}
          </Link>
        </Empty>
      )}
    </Page>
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
    thinking,
  } = useWorkspace();
  const heading = useRef<HTMLHeadingElement>(null);
  if (!service.requirements.length)
    return (
      <>
        <Closed service={service} />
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
    <div className="case">
      <div className="case-main">
        <Closed service={service} />
        {thinking && (
          <p className="hint" role="status">
            {L("Reading the papers…", "ஆவணங்களைப் படிக்கிறது…")}
          </p>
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
            <p>{inLang(lang, ERROR[evaluationError])}</p>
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
      </div>
      <aside className="case-side">
        {evaluation && evaluation.total > 0 && (
          <div className="panel whole">
            <Kolam progress={evaluation.done / evaluation.total} />
            <div className="two-line">
              <strong className="progress">
                {L(
                  `${evaluation.done} of ${evaluation.total} ready`,
                  `${evaluation.total}-இல் ${evaluation.done} தயார்`,
                )}
              </strong>
              <span>
                {[service.authority, service.official_code]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
          </div>
        )}
        <OfficialPanel service={service} />
      </aside>
    </div>
  );
}

function Closed({ service: s }: { service: Service }) {
  const { L } = useWorkspace();
  if (s.window_status !== "closed") return null;
  return (
    <p className="notice warn">
      <TriangleAlert aria-hidden size={18} />
      {L(
        `Applications closed on ${s.closes_at?.slice(0, 10)}. Use this list for practice only.`,
        `விண்ணப்பம் ${s.closes_at?.slice(0, 10)} அன்று முடிந்தது. பயிற்சிக்கு மட்டும் பயன்படுத்தவும்.`,
      )}
    </p>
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
