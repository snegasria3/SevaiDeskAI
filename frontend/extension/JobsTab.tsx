import {
  Circle,
  Pencil,
  Play,
  Square,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { InfoBox } from "../src/components/InfoBox";
import { matchesText } from "../src/lib/customers";
import { customKeys, detailName, DETAILS } from "../src/lib/details";
import { GoOn } from "./Turn";
import type { Job, Rule, Step } from "./store";
import type { Desk } from "./useDesk";

const WHAT: Record<string, readonly [string, string]> = {
  captcha: ["CAPTCHA", "CAPTCHA"],
  password: ["password", "கடவுச்சொல்"],
  payment: ["payment", "கட்டணம்"],
  otp: ["OTP", "OTP"],
  declaration: ["declaration", "உறுதிமொழி"],
};
const warnings = (steps: Step[]) =>
  steps.flatMap((s) => (s.do === "fill" ? s.rules.filter((r) => r.warn) : []));

function stepName(d: Desk, s: Step): string {
  const { L } = d;
  switch (s.do) {
    case "open":
      return (
        L("Open ", "திற: ") + new URL(s.url).hostname + new URL(s.url).pathname
      );
    case "fill":
      return L(
        `Fill ${s.rules.length} boxes`,
        `${s.rules.length} கட்டங்களை நிரப்பு`,
      );
    case "press":
      return L(`Press “${s.mark.label}”`, `“${s.mark.label}” அழுத்து`);
    case "yours": {
      const what = [
        ...s.what.map((w) =>
          WHAT[w] ? L(...(WHAT[w] as [string, string])) : w,
        ),
        ...(s.mark ? [`“${s.mark.label}”`] : []),
      ].join(", ");
      return L(`Your turn: ${what}`, `உங்கள் முறை: ${what}`);
    }
  }
}

export function Jobs({ d }: { d: Desk }) {
  const { L, jobs, recording, run } = d;
  const [draft, setDraft] = useState<Job | null>(null);
  const [starting, setStarting] = useState<Job | null>(null);
  if (run) return <Running d={d} />;
  if (recording)
    return (
      <section className="card">
        <h2 className="live">
          <Circle aria-hidden size={13} fill="currentColor" />
          {L("Recording", "பதிவாகிறது")}
        </h2>
        <p className="hint">
          {L(
            "Do the work once on the portal.",
            "போர்டலில் ஒருமுறை வேலையைச் செய்யவும்.",
          )}
        </p>
        <Steps d={d} steps={recording.steps} />
        <button
          className="btn danger wide"
          onClick={() =>
            void d.stopRecording().then((steps) => {
              if (steps.length > 1)
                setDraft({
                  id: crypto.randomUUID(),
                  name: d.page?.title ?? "",
                  steps,
                  service: d.person?.wants || undefined,
                });
            })
          }
        >
          <Square aria-hidden size={15} />
          {L("Finish recording", "பதிவை முடி")}
        </button>
      </section>
    );
  if (draft)
    return (
      <Editor
        d={d}
        job={draft}
        onDone={(job) => {
          setDraft(null);
          if (job)
            void d.saveJobs([job, ...jobs.filter((j) => j.id !== job.id)]);
        }}
      />
    );
  if (starting)
    return <Start d={d} job={starting} onClose={() => setStarting(null)} />;
  return (
    <>
      <section className="card">
        <h2>
          {L("Record a job", "பணியைப் பதிவு செய்")}{" "}
          <InfoBox label={L("More information", "மேலும் விவரம்")}>
            {L(
              "Do the whole work once for the chosen customer. Later it runs for any customer. Passwords are never recorded.",
              "தேர்ந்த வாடிக்கையாளருக்கு முழு வேலையையும் ஒருமுறை செய்யவும். பின்னர் யாருக்கும் இயக்கலாம். கடவுச்சொற்கள் பதிவாகாது.",
            )}
          </InfoBox>
        </h2>
        <button
          className="btn wide"
          disabled={!d.person || !d.page}
          onClick={() => void d.record()}
        >
          <Circle aria-hidden size={14} fill="var(--red)" stroke="var(--red)" />
          {d.person
            ? L("Start recording here", "இங்கிருந்து பதிவு செய்")
            : L(
                "Choose a customer first",
                "முதலில் வாடிக்கையாளரைத் தேர்வு செய்யவும்",
              )}
        </button>
      </section>
      {jobs.length > 0 && (
        <ul className="card jobs">
          {jobs.map((j) => (
            <li key={j.id}>
              <span className="two">
                <strong>{j.name}</strong>
                <span>
                  {L(`${j.steps.length} steps`, `${j.steps.length} படிகள்`)}
                </span>
              </span>
              <button
                className="btn icon quiet"
                aria-label={L(`Edit ${j.name}`, `${j.name} திருத்து`)}
                onClick={() => setDraft(j)}
              >
                <Pencil aria-hidden size={16} />
              </button>
              <button
                className="btn main small"
                aria-label={L(`Run ${j.name}`, `${j.name} இயக்கு`)}
                onClick={() => setStarting(j)}
              >
                <Play aria-hidden size={15} />
                {L("Run", "இயக்கு")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {d.done.length > 0 && (
        <details className="card">
          <summary>{L("Done today", "இன்று முடித்தவை")}</summary>
          <ul className="details-list">
            {d.done.slice(0, 20).map((x) => (
              <li key={x.at + x.who} className={x.ok ? "" : "failed"}>
                <span>{x.what}</span>
                <strong>
                  {x.who}
                  {!x.ok && L(" (stopped)", " (நின்றது)")}
                </strong>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function Steps({ d, steps, at }: { d: Desk; steps: Step[]; at?: number }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li
          key={i}
          className={
            (s.do === "yours" ? "mine " : "") +
            (at === undefined ? "" : i < at ? "past" : i === at ? "now" : "")
          }
          aria-current={i === at ? "step" : undefined}
        >
          {stepName(d, s)}
        </li>
      ))}
    </ol>
  );
}

function Editor({
  d,
  job,
  onDone,
}: {
  d: Desk;
  job: Job;
  onDone: (job: Job | null) => void;
}) {
  const { L, lang } = d;
  const [name, setName] = useState(job.name);
  const [steps, setSteps] = useState(job.steps);
  const wants = job.service || d.person?.wants;
  const [auto, setAuto] = useState(Boolean(job.service));
  const saved = d.jobs.some((j) => j.id === job.id);
  const warned = warnings(steps).length;
  const keys = [
    ...DETAILS.map((x) => x.key),
    ...customKeys(d.person?.fields ?? {}),
  ];
  const setRule = (s: number, r: number, part: Partial<Rule>) =>
    setSteps((all) =>
      all.map((step, i) =>
        i === s && step.do === "fill"
          ? {
              ...step,
              rules: step.rules.map((x, k) =>
                k === r ? { ...x, ...part, warn: false } : x,
              ),
            }
          : step,
      ),
    );
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        onDone({
          ...job,
          name: name.trim().slice(0, 80),
          steps,
          service: auto ? wants : undefined,
        });
      }}
    >
      <label className="field">
        {L("Name of the job", "பணியின் பெயர்")}
        <input
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {wants && (
        <label className="check">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
          />
          {L("Start by itself for this service", "இந்தச் சேவைக்குத் தானாகத் தொடங்கு")}
          <InfoBox label={L("More information", "மேலும் விவரம்")}>
            {L(
              "When you press Fill on the portal for this service, these steps run at once.",
              "இந்தச் சேவைக்குப் போர்டலில் நிரப்பு என்று அழுத்தியதும் இந்தப் படிகள் இயங்கும்.",
            )}
          </InfoBox>
        </label>
      )}
      {warned > 0 && (
        <p className="notice warn" role="status">
          <TriangleAlert aria-hidden size={17} />
          {L(
            `Boxes to check: ${warned}. A fixed value is the same for every customer.`,
            `${warned} கட்டங்களைச் சரிபார்க்கவும். நிலையான மதிப்பு எல்லோருக்கும் ஒன்றே.`,
          )}
        </p>
      )}
      <ol className="steps edit">
        {steps.map((s, i) => (
          <li key={i} className={s.do === "yours" ? "mine" : ""}>
            <div className="title">
              <span className="grow">{stepName(d, s)}</span>
              {i > 0 && (
                <button
                  type="button"
                  className="plain"
                  aria-label={L(`Remove step ${i + 1}`, `படி ${i + 1} நீக்கு`)}
                  onClick={() =>
                    setSteps((all) => all.filter((_, k) => k !== i))
                  }
                >
                  <Trash2 aria-hidden size={15} />
                </button>
              )}
            </div>
            {s.do === "fill" && (
              <ul>
                {s.rules.map((r, k) => {
                  const file = r.type === "file" ? r.key : null;
                  return (
                    <li key={k} className={r.warn ? "warn" : ""}>
                      <span>{r.mark.label || r.mark.hint}</span>
                      <select
                        aria-label={r.mark.label || r.mark.hint}
                        value={r.fixed === null ? (r.key ?? "") : "fixed"}
                        onChange={(e) =>
                          setRule(
                            i,
                            k,
                            e.target.value === "fixed"
                              ? { key: null, fixed: r.fixed ?? "" }
                              : { key: e.target.value, fixed: null },
                          )
                        }
                      >
                        {file ? (
                          <option value={file}>{file.slice(5)}</option>
                        ) : (
                          keys.map((key) => (
                            <option key={key} value={key}>
                              {detailName(key, lang)}
                            </option>
                          ))
                        )}
                        {!file && (
                          <option value="fixed">
                            {L("Always the same", "எப்போதும் ஒன்றே")}
                          </option>
                        )}
                      </select>
                      {r.fixed !== null && (
                        <input
                          aria-label={L("Fixed value", "நிலையான மதிப்பு")}
                          value={r.fixed}
                          maxLength={200}
                          onChange={(e) =>
                            setRule(i, k, { fixed: e.target.value })
                          }
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <div className="row">
        <button className="btn main" disabled={!name.trim()}>
          {L("Save job", "பணியைச் சேமி")}
        </button>
        <button type="button" className="btn" onClick={() => onDone(null)}>
          {L("Cancel", "ரத்து")}
        </button>
        {saved && (
          <button
            type="button"
            className="btn quiet"
            onClick={() => {
              void d.saveJobs(d.jobs.filter((j) => j.id !== job.id));
              onDone(null);
            }}
          >
            {L("Delete", "நீக்கு")}
          </button>
        )}
      </div>
    </form>
  );
}

function Start({
  d,
  job,
  onClose,
}: {
  d: Desk;
  job: Job;
  onClose: () => void;
}) {
  const { L } = d;
  const [chosen, setChosen] = useState<string[]>(d.person ? [d.person.id] : []);
  const [query, setQuery] = useState("");
  const [stepwise, setStepwise] = useState(false);
  const shown = d.people
    .filter((p) => matchesText(p as never, query))
    .slice(0, 30);
  return (
    <section className="card">
      <h2>{job.name}</h2>
      <input
        type="search"
        aria-label={L("Search customers", "வாடிக்கையாளரைத் தேடு")}
        placeholder={L("Who is it for?", "யாருக்கு?")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="choose">
        {shown.map((p) => (
          <li key={p.id}>
            <label className="check">
              <input
                type="checkbox"
                checked={chosen.includes(p.id)}
                onChange={(e) =>
                  setChosen((c) =>
                    e.target.checked
                      ? [...c, p.id]
                      : c.filter((x) => x !== p.id),
                  )
                }
              />
              {p.fields.name}
            </label>
          </li>
        ))}
      </ul>
      <label className="check">
        <input
          type="checkbox"
          checked={stepwise}
          onChange={(e) => setStepwise(e.target.checked)}
        />
        {L("Ask before each step", "ஒவ்வொரு படிக்கும் முன் கேள்")}
      </label>
      <div className="row">
        <button
          className="btn main"
          disabled={!chosen.length}
          onClick={() => {
            onClose();
            void d.start(job, chosen, stepwise);
          }}
        >
          <Play aria-hidden size={15} />
          {L(`Run for ${chosen.length}`, `${chosen.length} பேருக்கு இயக்கு`)}
        </button>
        <button className="btn" onClick={onClose}>
          {L("Cancel", "ரத்து")}
        </button>
      </div>
    </section>
  );
}

function Running({ d }: { d: Desk }) {
  const { L } = d;
  const run = d.run!;
  const bad = run.rows.filter((r) => r.state !== "filled");
  const text = {
    "": "",
    yours: L(
      "Your turn on the portal. I go on by myself after that.",
      "போர்டலில் உங்கள் முறை. பிறகு நானே தொடர்வேன்.",
    ),
    pick: L(
      "I cannot find this button. Click it on the portal.",
      "இந்தப் பொத்தான் கிடைக்கவில்லை. போர்டலில் அதைச் சொடுக்கவும்.",
    ),
    check: L(
      "Some boxes did not go in. Fix them on the portal.",
      "சில கட்டங்கள் நிரம்பவில்லை. போர்டலில் சரிசெய்யவும்.",
    ),
    paused: L("Paused.", "இடைநிறுத்தப்பட்டது."),
    ask: L("Do this step?", "இந்தப் படியைச் செய்யவா?"),
  }[run.note];
  return (
    <section className="card">
      <h2>{run.job.name}</h2>
      <p className="hint">
        {run.who}
        {run.left > 0 &&
          L(`, ${run.left} more after this`, `, இதற்குப் பின் ${run.left} பேர்`)}
      </p>
      {text && (
        <div
          className={"notice " + (run.note === "ask" ? "" : "warn")}
          role="status"
        >
          <p className="grow">
            {text}
            {run.note === "check" &&
              bad.map((r) => (
                <span key={r.box.id} className="quote">
                  {r.box.mark.label}
                </span>
              ))}
          </p>
          {["check", "paused", "ask"].includes(run.note) && (
            <button className="btn main small" onClick={() => d.reply(true)}>
              {L("Carry on", "தொடரவும்")}
            </button>
          )}
        </div>
      )}
      {run.note === "yours" && <GoOn d={d} />}
      <Steps d={d} steps={run.job.steps} at={run.index} />
    </section>
  );
}
