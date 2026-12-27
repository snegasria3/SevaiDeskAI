import {
  Check,
  CircleDashed,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderArchive,
  Printer,
  SlidersHorizontal,
  TriangleAlert,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "../App";
import { AdjustPicture } from "../components/AdjustPicture";
import { PaperDialog } from "../components/Papers";
import { usePackage } from "../components/Package";
import { FilePick, PICTURES } from "../components/FilePick";
import { Kolam } from "../components/Kolam";
import { OfficialPanel } from "../components/Official";
import { api } from "../lib/api";
import {
  customerList,
  download,
  kb,
  outputName,
  reportHtml,
} from "../lib/export";
import { toBlob } from "../lib/image";
import type { Doc, Requirement, Service, Status } from "../lib/types";
import { errorCode, useWorkspace, type CaseStep } from "../lib/workspace";
import {
  ERROR,
  FIELD,
  ISSUE,
  NOTE,
  QUALITY,
  ROLE,
  STATUS_TEXT,
} from "../lib/words";

const STEPS = ["list", "files", "check", "download"] as const;

function StatusIcon({ status }: { status: Status }) {
  if (status === "done") return <Check aria-hidden size={17} />;
  if (status === "fix") return <TriangleAlert aria-hidden size={17} />;
  return <CircleDashed aria-hidden size={17} />;
}

function limitText(
  r: Requirement,
  L: (en: string, ta: string) => string,
): string {
  const s = r.file_spec;
  if (!s) return "";
  const parts = [];
  if (s.min_bytes && s.max_bytes)
    parts.push(`${Math.floor(s.min_bytes / 1024)}–${s.max_bytes / 1000} KB`);
  else if (s.max_bytes)
    parts.push(
      L(`up to ${s.max_bytes / 1000} KB`, `${s.max_bytes / 1000} KB வரை`),
    );
  if (s.width_px) parts.push(`${s.width_px}×${s.height_px} px`);
  else if (s.physical_dimensions) parts.push(s.physical_dimensions);
  parts.push(
    s.mime_types
      .map((m) => m.split("/")[1].replace("jpeg", "jpg").toUpperCase())
      .join(", "),
  );
  return parts.join(" · ");
}

/** Everything known about the open application, beside the agent. */
export function CaseFile({ service }: { service: Service }) {
  const {
    L,
    evaluation,
    evaluationError,
    retryEvaluation,
    openConflicts,
    lang,
    caseStep: step,
    setCaseStep,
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
            <strong>
              {evaluation.done === evaluation.total
                ? L("Every paper is ready", "எல்லா ஆவணங்களும் தயார்")
                : L(
                    `${evaluation.total - evaluation.done} still to go`,
                    `இன்னும் ${evaluation.total - evaluation.done} மீதம்`,
                  )}
            </strong>
            <span className="progress">
              {L(
                `${evaluation.done} of ${evaluation.total} ready`,
                `${evaluation.total}-இல் ${evaluation.done} தயார்`,
              )}
            </span>
          </p>
        </div>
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
        <h1>{L(s.label_en, s.label_ta)}</h1>
        <p>
          {[s.authority, s.official_code].filter(Boolean).join(" · ")}
          {s.summary_en && (
            <>
              <br />
              {L(s.summary_en, s.summary_ta)}
            </>
          )}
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

function Sources({ service: s }: { service: Service }) {
  const { L } = useWorkspace();
  return (
    <details className="sources">
      <summary>
        {L(
          "Sources and limits of this list",
          "இந்தப் பட்டியலின் ஆதாரமும் வரம்புகளும்",
        )}
      </summary>
      <ul>
        {L(s.open_issues.join("\n"), s.open_issues_ta.join("\n"))
          .split("\n")
          .map((i) => (
            <li key={i}>{i}</li>
          ))}
      </ul>
      <ul>
        {s.sources.map((x) => (
          <li key={x.id}>
            <a href={x.url} target="_blank" rel="noopener noreferrer">
              {x.issuer}: {x.anchor}
            </a>
            <br />
            {x.note} {L("Published", "வெளியீடு")}:{" "}
            {x.publication_date ?? L("not stated", "குறிப்பிடவில்லை")}.{" "}
            {L("Read on", "பார்த்த நாள்")}: {x.retrieved_date}.
          </li>
        ))}
      </ul>
    </details>
  );
}

function DirectoryOnly({ service: s }: { service: Service }) {
  const { L } = useWorkspace();
  return (
    <section className="notice warn stack">
      <p>
        <strong>
          {L(
            "We have not verified the documents for this service.",
            "இந்தச் சேவைக்கான ஆவணங்களை நாங்கள் சரிபார்க்கவில்லை.",
          )}
        </strong>{" "}
        {L(
          "Read the official notice first, then use the tools with the sizes it gives.",
          "முதலில் அதிகாரப்பூர்வ அறிவிப்பைப் படித்து, அதில் உள்ள அளவுகளுடன் கருவிகளைப் பயன்படுத்தவும்.",
        )}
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

function Checklist({ service }: { service: Service }) {
  const { L, lang, job, jobFacts, evaluation, setAnswer, toggleDone, ai } =
    useWorkspace();
  const [copied, setCopied] = useState("");
  const [voice, setVoice] = useState<{
    url?: string;
    busy?: boolean;
    error?: string;
  }>({});
  useEffect(() => setVoice({}), [jobFacts, lang]);
  useEffect(
    () => () => void (voice.url && URL.revokeObjectURL(voice.url)),
    [voice.url],
  );
  const status = (id: string) =>
    evaluation?.requirements.find((r) => r.id === id)?.status ?? "question";
  const group = (...kinds: Status[]) =>
    service.requirements.filter((r) => kinds.includes(status(r.id)));
  const groups: [string, Requirement[]][] = [
    [L("Bring these", "இவை தேவை"), group("missing", "fix", "done")],
    [L("Depends on your answers", "பதில்களைப் பொறுத்தது"), group("question")],
    [L("Confirm these yourself", "இவற்றை நீங்கள் உறுதி செய்யவும்"), group("confirm")],
    [L("Optional", "விருப்பத்திற்குரியவை"), group("optional")],
    [L("Needed later, not now", "பின்னர் தேவை, இப்போது அல்ல"), group("later")],
  ];
  return (
    <>
      {service.questions.length > 0 && (
        <div className="questions">
          {service.questions.map((q) => {
            const options =
              q.answer_type === "boolean"
                ? [
                    { value: true as const, text: L("Yes", "ஆம்") },
                    { value: false as const, text: L("No", "இல்லை") },
                  ]
                : q.options.map((o) => ({ value: o.value, text: o[lang] }));
            return (
              <fieldset key={q.id}>
                <legend>{L(q.label_en, q.label_ta)}</legend>
                <div className="choices">
                  {[
                    ...options,
                    { value: undefined, text: L("Not sure", "தெரியவில்லை") },
                  ].map((o) => (
                    <label key={String(o.value)}>
                      <input
                        type="radio"
                        name={q.id}
                        checked={job.answers[q.id] === o.value}
                        onChange={() => setAnswer(q.id, o.value)}
                      />
                      <span>{o.text}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
      )}
      {evaluation &&
        groups.map(
          ([title, items]) =>
            items.length > 0 && (
              <section key={title} className="req-group">
                <h3>{title}</h3>
                <ul className="reqs">
                  {items.map((r) => (
                    <li key={r.id} className={"req " + status(r.id)}>
                      <span className={"dot " + status(r.id)}>
                        <StatusIcon status={status(r.id)} />
                      </span>
                      <div>
                        <strong>{L(r.label_en, r.label_ta)}</strong>
                        {!["applicant", "applicant_or_family"].includes(
                          r.subject_role,
                        ) && (
                          <span className="tag">
                            {ROLE[r.subject_role]?.[lang]}
                          </span>
                        )}
                        {r.alternatives.length > 0 && (
                          <p>
                            {L("Any one: ", "ஏதேனும் ஒன்று: ")}
                            {r.alternatives.map((a) => a[lang]).join(", ")}
                          </p>
                        )}
                        {r.notes_en && <p>{L(r.notes_en, r.notes_ta)}</p>}
                        {r.file_spec && (
                          <p className="spec">{limitText(r, L)}</p>
                        )}
                        {(r.kind === "manual_action" ||
                          r.kind === "unknown") && (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={job.done.includes(r.id)}
                              onChange={() => toggleDone(r.id)}
                            />
                            {r.kind === "unknown"
                              ? L(
                                  "I checked the portal for this",
                                  "இதைத் தளத்தில் சரிபார்த்தேன்",
                                )
                              : L("Done", "முடிந்தது")}
                          </label>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )}
      {evaluation && (
        <div className="row">
          <button
            className="btn"
            onClick={() =>
              navigator.clipboard
                .writeText(customerList(service, evaluation, lang))
                .then(
                  () =>
                    setCopied(
                      L(
                        "Copied. Paste it into WhatsApp.",
                        "நகலெடுக்கப்பட்டது. WhatsApp-இல் ஒட்டவும்.",
                      ),
                    ),
                  () => setCopied(L("Could not copy.", "நகலெடுக்க இயலவில்லை.")),
                )
            }
          >
            <Copy aria-hidden size={16} />
            {L("Copy list for the customer", "வாடிக்கையாளருக்கான பட்டியலை நகலெடு")}
          </button>
          {ai === "live" && jobFacts && (
            <button
              className="btn"
              disabled={voice.busy}
              onClick={async () => {
                setVoice({ busy: true });
                try {
                  setVoice({
                    url: URL.createObjectURL(await api.speak(jobFacts, lang)),
                  });
                } catch (e) {
                  setVoice({ error: errorCode(e) });
                }
              }}
            >
              <Volume2 aria-hidden size={16} />
              {voice.busy
                ? L("Preparing voice…", "குரல் தயாராகிறது…")
                : L("Read it aloud", "வாசித்துக் காட்டு")}
            </button>
          )}
          <span role="status">{copied}</span>
          {voice.url && <audio controls autoPlay src={voice.url} />}
          {voice.error && <p className="error">{ERROR[voice.error][lang]}</p>}
        </div>
      )}
      <Sources service={service} />
    </>
  );
}

function Files({ service }: { service: Service }) {
  const {
    L,
    lang,
    job,
    evaluation,
    addFiles,
    ai,
    thinking,
    readAgain,
    assign,
    removeDoc,
    preparing,
    patchDoc,
    adjust,
  } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ name: string; code: string }[]>([]);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  async function add(load: Promise<File[]> | File[], requirement?: string) {
    setBusy(true);
    setFailed([]);
    try {
      setFailed(await addFiles(await load, requirement));
      if (ai === "live" && !thinking) void readAgain();
    } finally {
      setBusy(false);
    }
  }
  const status = (id: string) =>
    evaluation?.requirements.find((r) => r.id === id);
  const slots = service.requirements.filter(
    (r) =>
      r.kind !== "manual_action" &&
      (status(r.id)?.status !== "not_needed" ||
        job.docs.some((d) => d.requirementId === r.id)),
  );
  const loose = job.docs.filter(
    (d) => !slots.some((r) => r.id === d.requirementId),
  );
  const choose = (d: Doc) => (
    <label className="inline">
      {L("This is", "இது")}
      <select
        value={d.requirementId ?? ""}
        onChange={(e) => void assign(d.id, e.target.value || null)}
      >
        <option value="">{L("Choose…", "தேர்வு செய்…")}</option>
        {slots.map((r) => (
          <option key={r.id} value={r.id}>
            {L(r.label_en, r.label_ta)}
          </option>
        ))}
      </select>
    </label>
  );
  const remove = (d: Doc) => (
    <button
      className="btn icon"
      aria-label={L(`Remove ${d.name}`, `${d.name} நீக்கு`)}
      onClick={() => void removeDoc(d.id)}
    >
      <X aria-hidden size={17} />
    </button>
  );
  const adjustReq = service.requirements.find((r) => r.id === adjusting);
  const adjustDoc = job.docs.find((d) => d.requirementId === adjusting);
  return (
    <>
      <FilePick
        label={L("Add documents", "ஆவணங்களைச் சேர்")}
        disabled={busy}
        onFiles={(f) => void add(f)}
      />
      <div className="row">
        <p className="hint grow">
          {L(
            "Drop photos or PDFs as they are. Pages are straightened, brightened and sized for you, inside this tab.",
            "போட்டோ, PDF எதுவாக இருந்தாலும் சேர்க்கவும். நேராக்கி, வெளிச்சம் கூட்டி, சரியான அளவில் இந்தப் பக்கத்திலேயே தயாராகும்.",
          )}
        </p>
        {["income", "tnpsc-group4"].includes(service.id) &&
          !job.docs.length && (
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                void add(
                  import("../lib/samples").then((m) =>
                    m.samplePack(service.id),
                  ),
                )
              }
            >
              {L("Try with sample papers", "மாதிரி ஆவணங்களுடன் முயல்க")}
            </button>
          )}
      </div>
      <p role="status" className="busy">
        {busy &&
          L("Opening and preparing files…", "கோப்புகள் திறக்கப்பட்டுத் தயாராகின்றன…")}
      </p>
      {failed.map((f) => (
        <p key={f.name} className="error" role="alert">
          {f.name}: {ERROR[f.code][lang]}
        </p>
      ))}
      {loose.length > 0 && (
        <section className="loose">
          <h3>{L("What are these files?", "இந்தக் கோப்புகள் எவை?")}</h3>
          <ul>
            {loose.map((d) => (
              <li key={d.id}>
                {d.thumb && <img src={d.thumb} alt="" />}
                <span className="fname">{d.name}</span>
                {choose(d)}
                {remove(d)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="slots">
        {slots.map((r) => {
          const state = status(r.id);
          const docs = job.docs.filter((d) => d.requirementId === r.id);
          const out = job.outputs[r.id];
          const working = preparing.includes(r.id);
          return (
            <li key={r.id} className="slot">
              <div className="slot-head">
                <span className={"dot " + (state?.status ?? "question")}>
                  <StatusIcon status={state?.status ?? "question"} />
                </span>
                <div className="grow">
                  <strong>{L(r.label_en, r.label_ta)}</strong>
                  <p className="spec">
                    {state && STATUS_TEXT[state.status][lang]}
                    {r.file_spec && ` · ${limitText(r, L)}`}
                  </p>
                </div>
                <FilePick
                  small
                  multiple={r.media === "document"}
                  accept={r.media === "document" ? undefined : PICTURES}
                  disabled={busy}
                  label={
                    !docs.length
                      ? L("Upload", "பதிவேற்று")
                      : r.media === "document"
                        ? L("Add page", "பக்கம் சேர்")
                        : L("Replace", "மாற்று")
                  }
                  onFiles={(f) => void add(f, r.id)}
                />
              </div>
              {docs.length > 0 && (
                <div className="slot-body">
                  <ul className="pages">
                    {docs.map((d) => (
                      <li key={d.id}>
                        {d.thumb && (
                          <img
                            src={d.cleanThumb ?? d.thumb}
                            alt={L("Original file", "மூலக் கோப்பு")}
                          />
                        )}
                        <div className="grow">
                          <span className="fname">{d.name}</span>
                          <p className="spec">
                            {L("Original", "மூலம்")}: {kb(d.file.size)}
                            {d.width
                              ? `, ${d.width}×${d.height} px`
                              : `, ${d.pages} ${L("page(s)", "பக்கம்")}`}
                          </p>
                          {choose(d)}
                          {d.suggested && (
                            <span className="hint">
                              {" "}
                              {L(
                                "Our guess. Please check.",
                                "எங்கள் ஊகம். சரிபார்க்கவும்.",
                              )}
                            </span>
                          )}
                          {d.signed && (
                            <p className="hint">
                              {L(
                                "This PDF is digitally signed. Keep the original.",
                                "இந்த PDF டிஜிட்டல் கையொப்பமிட்டது. மூலக் கோப்பை வைத்திருக்கவும்.",
                              )}
                            </p>
                          )}
                          {d.quality && d.quality.warnings.length > 0 && (
                            <div className="warnline">
                              {d.quality.warnings.map((w) => (
                                <p key={w}>{QUALITY[w][lang]}</p>
                              ))}
                              <label className="check">
                                <input
                                  type="checkbox"
                                  checked={d.quality.accepted}
                                  onChange={(e) =>
                                    patchDoc(d.id, {
                                      quality: {
                                        ...d.quality!,
                                        accepted: e.target.checked,
                                      },
                                    })
                                  }
                                />
                                {L(
                                  "I looked, and it is readable",
                                  "பார்த்தேன், தெளிவாகப் படிக்க முடிகிறது",
                                )}
                              </label>
                            </div>
                          )}
                        </div>
                        {remove(d)}
                      </li>
                    ))}
                  </ul>
                  <div className="made" aria-live="polite">
                    {working ? (
                      <p>{L("Preparing…", "தயாராகிறது…")}</p>
                    ) : out ? (
                      <>
                        {out.mime !== "application/pdf" && (
                          <img
                            src={out.url}
                            alt={L("Prepared copy", "தயாரித்த நகல்")}
                          />
                        )}
                        <p className="result">
                          {L("Prepared", "தயார்")}:{" "}
                          <strong>{kb(out.blob.size)}</strong>
                          {out.width ? `, ${out.width}×${out.height} px` : ""}
                        </p>
                        {out.notes.map((n) => (
                          <p key={n} className="spec">
                            {NOTE[n][lang]}
                          </p>
                        ))}
                        {(job.options[r.id]?.plain ||
                          out.notes.includes("straightened") ||
                          out.notes.includes("brightened")) && (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={!job.options[r.id]?.plain}
                              onChange={(e) =>
                                void adjust(r.id, { plain: !e.target.checked })
                              }
                            />
                            {L("Clean this scan", "ஸ்கேனைச் சீராக்கு")}
                          </label>
                        )}
                        {state?.issues
                          .filter(
                            (i) =>
                              i !== "quality" ||
                              !out.notes.includes("strip_empty"),
                          )
                          .map((i) => (
                            <p key={i} className="error">
                              {ISSUE[i][lang]}
                            </p>
                          ))}
                        <div className="row">
                          {docs.length === 1 &&
                            docs[0].mime !== "application/pdf" && (
                              <button
                                className="btn"
                                onClick={() => setAdjusting(r.id)}
                              >
                                <SlidersHorizontal aria-hidden size={16} />
                                {L("Adjust", "சரிசெய்")}
                              </button>
                            )}
                          <a
                            className="btn"
                            href={out.url}
                            download={outputName(out, service)}
                          >
                            <Download aria-hidden size={16} />
                            {L("Save", "சேமி")}
                          </a>
                        </div>
                      </>
                    ) : (
                      job.errors[r.id] && (
                        <p className="error" role="alert">
                          {ERROR[job.errors[r.id]][lang]}
                        </p>
                      )
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {adjustReq?.media === "document" && adjustDoc && (
        <PaperDialog doc={adjustDoc} onClose={() => setAdjusting(null)} />
      )}
      {adjustReq && adjustReq.media !== "document" && adjustDoc && (
        <AdjustPicture
          requirement={adjustReq}
          doc={adjustDoc}
          onClose={() => setAdjusting(null)}
        />
      )}
    </>
  );
}

const FIELDS = Object.keys(FIELD) as (keyof typeof FIELD)[];

const REASON = {
  two_readings: [
    "Two AI models read this page differently. Choose what the paper really says.",
    "இரண்டு AI மாதிரிகள் இதை வேறுவிதமாகப் படித்தன. ஆவணத்தில் உண்மையில் உள்ளதைத் தேர்ந்தெடுக்கவும்.",
  ],
  value: [
    "These do not match. Check the original papers.",
    "இவை பொருந்தவில்லை. அசல் ஆவணங்களைச் சரிபார்க்கவும்.",
  ],
  initials: [
    "Initials are written differently.",
    "முதலெழுத்துகள் வேறுவிதமாக உள்ளன.",
  ],
  spelling: [
    "The spelling is slightly different.",
    "எழுத்துக்கூட்டல் சற்று வேறுபடுகிறது.",
  ],
  script: [
    "One is in Tamil and one in English. Compare them yourself.",
    "ஒன்று தமிழிலும் மற்றொன்று ஆங்கிலத்திலும் உள்ளது. நீங்களே ஒப்பிடவும்.",
  ],
  date_order: [
    "The day and month may be swapped.",
    "நாளும் மாதமும் மாறியிருக்கலாம்.",
  ],
} as const;

function Review() {
  const {
    L,
    lang,
    job,
    ai,
    conflicts,
    patchDoc,
    resolve,
    readAgain,
    thinking,
  } = useWorkspace();
  const papers = job.docs.filter(
    (d) =>
      job.service?.requirements.find((r) => r.id === d.requirementId)?.media ===
      "document",
  );
  if (!papers.length)
    return (
      <p className="notice">
        {L(
          "Add documents first. Their names and dates are compared here.",
          "முதலில் ஆவணங்களைச் சேர்க்கவும். பெயர், தேதிகள் இங்கே ஒப்பிடப்படும்.",
        )}
      </p>
    );
  const title = (id: string) => {
    const d = job.docs.find((x) => x.id === id);
    const r = job.service?.requirements.find((x) => x.id === d?.requirementId);
    return r ? L(r.label_en, r.label_ta) : (d?.name ?? "");
  };
  const origin = {
    none: L("Not read yet", "இன்னும் படிக்கவில்லை"),
    pdf_text: L(
      "Read from the PDF text on this computer",
      "இந்தக் கணினியில் PDF எழுத்திலிருந்து படிக்கப்பட்டது",
    ),
    sarvam: L(
      "Read by Sarvam AI. Check it against the paper",
      "Sarvam AI படித்தது. ஆவணத்துடன் சரிபார்க்கவும்",
    ),
    typed: L("Typed by you", "நீங்கள் தட்டச்சு செய்தது"),
  };
  return (
    <>
      {conflicts.length > 0 ? (
        <ul className="conflicts">
          {conflicts.map((c) => {
            const ok = job.resolved.includes(c.id);
            return (
              <li key={c.id} className={ok ? "ok" : c.level}>
                <h3>
                  {FIELD[c.field][lang]}
                  <span className="tag">{ROLE[c.role]?.[lang]}</span>
                </h3>
                <dl>
                  {c.items.map((i, n) => (
                    <div key={n}>
                      <dt>{title(i.docId)}</dt>
                      <dd>{i.value}</dd>
                    </div>
                  ))}
                </dl>
                <p>{L(REASON[c.reason][0], REASON[c.reason][1])}</p>
                {c.id in job.hints && (
                  <p className="judged">
                    {job.hints[c.id] >= 0.8
                      ? L(
                          "AI opinion: probably the same person.",
                          "AI கருத்து: அநேகமாக ஒரே நபர்.",
                        )
                      : job.hints[c.id] <= 0.2
                        ? L(
                            "AI opinion: probably different people.",
                            "AI கருத்து: அநேகமாக வெவ்வேறு நபர்கள்.",
                          )
                        : L(
                            "AI opinion: not sure.",
                            "AI கருத்து: உறுதியில்லை.",
                          )}{" "}
                    {L("You decide.", "முடிவு உங்களுடையது.")}
                  </p>
                )}
                {c.reason === "two_readings" && !ok && (
                  <div className="row">
                    {c.items.map((i, n) => (
                      <button
                        key={n}
                        className="btn"
                        onClick={() => {
                          const d = job.docs.find((x) => x.id === i.docId)!;
                          if (n === 0) resolve(c.id, true);
                          else
                            patchDoc(d.id, {
                              fields: { ...d.fields, [c.field]: i.value },
                            });
                        }}
                      >
                        {L(`It says ${i.value}`, `“${i.value}” என்று உள்ளது`)}
                      </button>
                    ))}
                  </div>
                )}
                {!ok && c.reason !== "two_readings" && (
                  <p className="hint">
                    {L(
                      "If a paper is wrong, the customer must get it corrected by the office that issued it. If it was read wrongly, fix it below.",
                      "ஆவணம் தவறாக இருந்தால், வழங்கிய அலுவலகத்தில் வாடிக்கையாளர் திருத்த வேண்டும். தவறாகப் படிக்கப்பட்டிருந்தால் கீழே திருத்தவும்.",
                    )}
                  </p>
                )}
                <label className="check">
                  <input
                    type="checkbox"
                    checked={ok}
                    onChange={(e) => resolve(c.id, e.target.checked)}
                  />
                  {L(
                    "I checked the originals and this difference is acceptable",
                    "அசலைப் பார்த்தேன்; இந்த வேறுபாடு சரியானது",
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="notice">
          {papers.some((d) => d.fields.name || d.fields.date_of_birth)
            ? L(
                "No differences found in the details entered so far.",
                "இதுவரை உள்ள விவரங்களில் வேறுபாடு இல்லை.",
              )
            : L(
                "Read or type the names and dates to compare them.",
                "ஒப்பிட, பெயர் மற்றும் தேதிகளைப் படிக்கச் செய்யவும் அல்லது தட்டச்சு செய்யவும்.",
              )}
        </p>
      )}
      {ai === "live" && papers.some((d) => d.stage !== "read") && (
        <div>
          <button
            className="btn main"
            disabled={thinking}
            onClick={() =>
              void readAgain(
                papers.filter((d) => d.stage !== "read").map((d) => d.id),
              )
            }
          >
            <FileText aria-hidden size={17} />
            {L("Read these papers with AI", "இந்த ஆவணங்களை AI மூலம் படி")}
          </button>
        </div>
      )}
      <ul className="papers">
        {papers.map((d) => (
          <li key={d.id}>
            {d.thumb && <img src={d.cleanThumb ?? d.thumb} alt="" />}
            <div className="grow">
              <h3>{title(d.id)}</h3>
              <p className="spec">{origin[d.fieldSource]}</p>
              <div className="fields">
                <label>
                  {L("Whose document", "யாருடைய ஆவணம்")}
                  <select
                    value={d.role}
                    onChange={(e) => patchDoc(d.id, { role: e.target.value })}
                  >
                    {Object.entries(ROLE).map(([id, text]) => (
                      <option key={id} value={id}>
                        {text[lang]}
                      </option>
                    ))}
                  </select>
                </label>
                {FIELDS.map((key) => (
                  <label key={key}>
                    {FIELD[key][lang]}
                    <input
                      value={d.fields[key] ?? ""}
                      maxLength={120}
                      autoComplete="off"
                      onChange={(e) =>
                        patchDoc(d.id, {
                          fields: { ...d.fields, [key]: e.target.value },
                          fieldSource: "typed",
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Finish({ service }: { service: Service }) {
  const { L, lang, evaluation, openConflicts, newCase } = useWorkspace();
  const { pack, outputs, save, busy } = usePackage();
  if (!evaluation || !pack) return null;
  const left = service.requirements.flatMap((r) => {
    const s = evaluation.requirements.find((x) => x.id === r.id)!;
    return ["missing", "fix", "question", "confirm"].includes(s.status)
      ? [{ r, s }]
      : [];
  });
  const ready =
    evaluation.state === "ready" || evaluation.state === "ready_historical";
  return (
    <>
      <div
        className={"notice stack " + (ready ? "good" : "warn")}
        role="status"
      >
        <strong>
          {evaluation.state === "ready"
            ? L(
                "Everything on the list is prepared.",
                "பட்டியலில் உள்ள அனைத்தும் தயார்.",
              )
            : evaluation.state === "ready_historical"
              ? L(
                  "Prepared for practice. This application is closed.",
                  "பயிற்சிக்குத் தயார். இந்த விண்ணப்பம் முடிந்துவிட்டது.",
                )
              : L(
                  "Not complete yet. You can still download what is ready.",
                  "இன்னும் முழுமையாகவில்லை. தயாரானவற்றைப் பதிவிறக்கலாம்.",
                )}
        </strong>
        {(left.length > 0 || openConflicts.length > 0) && (
          <ul>
            {left.map(({ r, s }) => (
              <li key={r.id}>
                {L(r.label_en, r.label_ta)}: {STATUS_TEXT[s.status][lang]}
              </li>
            ))}
            {openConflicts.length > 0 && (
              <li>
                {L(
                  `Differences to check: ${openConflicts.length}`,
                  `சரிபார்க்க வேண்டிய வேறுபாடுகள்: ${openConflicts.length}`,
                )}
              </li>
            )}
          </ul>
        )}
        <span>
          {L(
            "This does not guarantee acceptance. The issuing office decides.",
            "இது ஏற்கப்படும் என்ற உத்தரவாதம் அல்ல. வழங்கும் அலுவலகமே முடிவு செய்யும்.",
          )}
        </span>
      </div>
      {outputs.length > 0 && (
        <ul className="artifacts">
          {outputs.map((o) => (
            <li key={o.requirementId}>
              <span className="grow">
                <strong>{outputName(o, service)}</strong>
                <span className="spec">
                  {kb(o.blob.size)}
                  {o.width
                    ? ` · ${o.width}×${o.height} px`
                    : ` · ${o.pages} ${L("page(s)", "பக்கம்")}`}
                </span>
              </span>
              <a className="btn" href={o.url} download={outputName(o, service)}>
                <Download aria-hidden size={16} />
                {L("Save", "சேமி")}
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button
          className="btn main"
          disabled={!outputs.length || busy}
          onClick={() => void save()}
        >
          <FolderArchive aria-hidden size={18} />
          {L("Download all (ZIP)", "அனைத்தையும் பதிவிறக்கு (ZIP)")}
        </button>
        <button
          className="btn"
          onClick={() =>
            download(
              toBlob(
                new TextEncoder().encode(reportHtml(pack)),
                "text/html" as never,
              ),
              `sevaidesk-${service.id}-report.html`,
            )
          }
        >
          <Printer aria-hidden size={16} />
          {L("Save report to print", "அச்சிட அறிக்கையைச் சேமி")}
        </button>
        <a
          className="btn"
          href={service.official_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {L("Apply on the official site", "அதிகாரப்பூர்வ தளத்தில் விண்ணப்பி")}
          <ExternalLink aria-hidden size={16} />
        </a>
      </div>
      <p className="step-next">
        <button className="btn quiet" onClick={() => void newCase()}>
          {L(
            "Finished? Start the next customer",
            "முடிந்ததா? அடுத்த வாடிக்கையாளரைத் தொடங்கு",
          )}
        </button>
      </p>
    </>
  );
}
