import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CircleAlert,
  Copy,
  Download,
  Plus,
  Printer,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ApiError,
  api,
  csrf,
  type Job,
  type Language,
  type Service,
} from "./api";
import "./workspace.css";

type Text = Record<Language, string>;
type When = { field: string; equals: string };
type Field = {
  key: string;
  label: Text;
  type: string;
  required: boolean;
  verification?: string;
  options?: string[];
  when?: When;
};
type Section = { key: string; title: Text; repeat: boolean; fields: Field[] };
type Requirement = {
  key: string;
  label: Text;
  mandatory: boolean;
  kind: string;
  max_kb: number | null;
  min_kb?: number;
  when?: When;
};
type Form = {
  paper?: { url: string; title: string };
  archive?: { number: string; label: Text; url: string; pages: string };
  note: Text;
  fee: Text | null;
  portal: { label: Text; url: string };
  portal_only: Text[];
  source: {
    url: string;
    title: string;
    pages: string;
    edition: string;
    checked: string;
  };
  sections: Section[];
  documents: Requirement[];
};
type Values = Record<string, string>;
type Rows = Record<string, Values[]>;
type Draft = {
  version: number;
  values: Values;
  rows: Rows;
  uploads_allowed: boolean;
  annual_income: number;
  ready: boolean;
  issues: {
    where: string;
    label: Text;
    message: string;
    blocking: boolean;
  }[];
  documents: {
    id: string;
    requirement: string;
    info: { bytes: number; type: string; width?: number; height?: number };
    prepared_bytes: number | null;
    notes: string[];
    problem: string;
  }[];
};

const kb = (bytes: number) => (bytes / 1024).toFixed(1) + " KB";
const shown = (field: Field, value: string) =>
  field.type === "date" ? value.split("-").reverse().join("/") : value;

export function Workspace({
  job,
  service,
  lang,
  onVersion,
  onClose,
  path,
}: {
  job: Job;
  service: Service;
  lang: Language;
  onVersion: (version: number) => void;
  onClose: () => void;
  /** Set for a saved application; otherwise this is a temporary job. */
  path?: string;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [form, setForm] = useState<Form | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [values, setValues] = useState<Values>({});
  const [rows, setRows] = useState<Rows>({});
  const [dirty, setDirty] = useState(false);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [copied, setCopied] = useState("");
  const base = path ?? "jobs/" + job.id;

  function accept(next: Draft) {
    setDraft(next);
    setValues(next.values);
    setRows(next.rows);
    setDirty(false);
    onVersion(next.version);
  }
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError(
        status === 404
          ? t("பணி காலாவதியானது.", "This job has expired.")
          : (e instanceof ApiError && e.detail) ||
              t("செயல் முடியவில்லை.", "That did not work. Try again."),
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(async () => {
      setForm(await api<Form>("forms/" + service.id));
      accept(await api<Draft>(base + "/draft"));
    });
    // Load once per job; later updates come from each response.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  /** Save pending edits first so every later action uses the current version. */
  async function commit(): Promise<Draft> {
    if (!dirty) return draft!;
    const next = await api<Draft>(base + "/draft", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: draft!.version, values, rows }),
    });
    accept(next);
    return next;
  }
  function go(next: number) {
    void run(async () => {
      await commit();
      setReviewed(false);
      setStep(next);
    });
  }
  function upload(requirement: string, file: File) {
    void run(async () => {
      const current = await commit();
      accept(
        await api<Draft>(
          `${base}/documents?version=${current.version}&requirement=${requirement}&consent=${consent}`,
          {
            method: "POST",
            headers: {
              "Content-Type": file.type || "application/octet-stream",
            },
            body: file,
            signal: AbortSignal.timeout(60000),
          },
        ),
      );
    });
  }
  function act(path: string, method: string) {
    void run(async () => {
      const current = await commit();
      accept(
        await api<Draft>(`${base}/${path}?version=${current.version}`, {
          method,
        }),
      );
    });
  }
  function download() {
    void run(async () => {
      const current = await commit();
      const result = await fetch(`/api/${base}/package`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrf,
        },
        body: JSON.stringify({ version: current.version, confirmed: reviewed }),
      });
      if (!result.ok) throw new ApiError(result.status);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await result.blob());
      link.download = service.id + "-draft.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
  }

  if (!form || !draft)
    return (
      <section className="ws">
        <p role="status">{error || t("ஏற்றுகிறது…", "Loading…")}</p>
        <button onClick={onClose}>{t("பின்செல்", "Back")}</button>
      </section>
    );

  const hasAgri = (rows.family ?? []).some((r) => Number(r.agri) > 0);
  const context: Values = { ...values, has_agri: hasAgri ? "Yes" : "No" };
  const applies = (item: { when?: When }, row: Values = {}) =>
    !item.when || { ...row, ...context }[item.when.field] === item.when.equals;
  const problem = (where: string) =>
    draft.issues.find((i) => i.where === where && i.blocking);
  const blocking = draft.issues.filter((i) => i.blocking);
  const message = (text: string) =>
    text === "Required."
      ? t("தேவை.", text)
      : text === "Mandatory document is missing."
        ? t("கட்டாய ஆவணம் இல்லை.", text)
        : text;

  function input(
    field: Field,
    value: string,
    set: (v: string) => void,
    where: string,
  ) {
    const issue = !dirty && problem(where);
    const id = "f-" + where;
    const common = {
      id,
      value,
      required: field.required,
      "aria-invalid": Boolean(issue && value),
      onChange: (e: { target: { value: string } }) => {
        set(e.target.value);
        setDirty(true);
      },
    };
    return (
      <div className="field" key={where}>
        <label htmlFor={id}>
          {field.label[lang]}
          {field.required && <b aria-hidden="true"> *</b>}
          {field.verification === "mandatory_status_unknown" && (
            <small>{t("தளத்தில் சரிபார்", "Verify on portal")}</small>
          )}
        </label>
        {field.type === "select" ? (
          <select {...common}>
            <option value="">{t("தேர்வு செய்க", "Select")}</option>
            {field.options!.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input
            {...common}
            autoComplete="off"
            maxLength={300}
            type={
              field.type === "date"
                ? "date"
                : field.type === "email"
                  ? "email"
                  : "text"
            }
            inputMode={
              ["number", "money", "mobile", "pincode"].includes(field.type)
                ? "numeric"
                : undefined
            }
          />
        )}
        {issue && value && <small className="bad">{issue.message}</small>}
      </div>
    );
  }

  const steps = [
    t("விவரங்கள்", "1. Details"),
    t("ஆவணங்கள்", "2. Documents"),
    t("சரிபார்ப்பு", "3. Review"),
    t("தளத்தில் நிரப்பு", "4. Fill on portal"),
  ];
  const copyList: { id: string; label: string; value: string }[] = [];
  for (const section of form.sections) {
    const groups = section.repeat ? (rows[section.key] ?? []) : [values];
    groups.forEach((row, i) =>
      section.fields.forEach((f) => {
        if (row[f.key] && applies(f, row))
          copyList.push({
            id: `${section.key}.${f.key}.${i}`,
            label: f.label[lang] + (section.repeat ? ` (${i + 1})` : ""),
            value: shown(f, row[f.key]!),
          });
      }),
    );
  }

  return (
    <section className="ws" aria-labelledby="ws-title">
      <div className="ws-head no-print">
        <button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await commit();
              onClose();
            })
          }
        >
          <ArrowLeft size={18} />
          {t("பின்செல்", "Back")}
        </button>
        <div>
          <h1 id="ws-title">{service.name[lang]}</h1>
          <small>
            {service.code} · #{job.id.slice(0, 6)}
            {path
              ? ""
              : ` · ${t("முடிவடையும் நேரம்", "expires")} ${new Date(job.expires_at * 1000).toLocaleTimeString()}`}
          </small>
        </div>
        <span className={draft.ready && !dirty ? "pill ok" : "pill"}>
          {draft.ready && !dirty
            ? t("தயார்", "Ready to review")
            : `${blocking.length} ${t("நிலுவை", "open")}`}
        </span>
      </div>
      <nav className="steps no-print" aria-label={t("படிகள்", "Steps")}>
        {steps.map((name, i) => (
          <button
            key={i}
            aria-current={step === i ? "step" : undefined}
            disabled={busy}
            onClick={() => go(i)}
          >
            {name}
          </button>
        ))}
      </nav>
      {error && (
        <div className="warning" role="alert">
          <CircleAlert />
          {error}
        </div>
      )}
      <p className="note no-print">
        {form.note[lang]}{" "}
        <a href={form.source.url} target="_blank" rel="noopener noreferrer">
          {form.source.title}, p. {form.source.pages}
          <ArrowUpRight size={15} />
        </a>
      </p>

      {form.paper && (
        <aside className="note">
          <a href={form.paper.url} target="_blank" rel="noreferrer">
            {form.paper.title} ↗
          </a>{" "}
          {t(
            "SSLC இரண்டாம்படிக்கு மட்டும். உள்ளூர் B3 படிவம் இருந்தால் ZIP கோப்பில் பகுதி வரைவு கிடைக்கும். தமிழ் பெயர் மற்றும் மீதமுள்ள விவரங்களை நேரில் சரிபார்த்து நிரப்பவும்.",
            "Duplicate SSLC only. With the verified local template, the ZIP can include a partial B3 draft. Check the manifest for fields filled. Complete Tamil spelling and remaining fields by hand.",
          )}
        </aside>
      )}
      {form.archive && step === 0 && (
        <aside className="note">
          {form.archive.label[lang]}{" "}
          <a href={form.archive.url} target="_blank" rel="noreferrer">
            TNPSC · {form.archive.pages} ↗
          </a>
          {!values.notification && (
            <button
              className="outline"
              disabled={busy}
              onClick={() => {
                setValues({ ...values, notification: form.archive!.number });
                setDirty(true);
              }}
            >
              {t("பயிற்சியைத் தேர்வு செய்", "Use archived example")}
            </button>
          )}
        </aside>
      )}
      {step === 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(1);
          }}
          noValidate
        >
          {form.sections.map((section) => (
            <fieldset key={section.key}>
              <legend>{section.title[lang]}</legend>
              {!section.repeat ? (
                <div className="fields">
                  {section.fields
                    .filter((f) => applies(f, values))
                    .map((f) =>
                      input(
                        f,
                        values[f.key] ?? "",
                        (v) => setValues({ ...values, [f.key]: v }),
                        `${section.key}.${f.key}`,
                      ),
                    )}
                </div>
              ) : (
                <>
                  {(rows[section.key] ?? []).map((row, i) => (
                    <div className="row-card" key={i}>
                      <div className="fields">
                        {section.fields
                          .filter((f) => applies(f, row))
                          .map((f) =>
                            input(
                              f,
                              row[f.key] ?? "",
                              (v) =>
                                setRows({
                                  ...rows,
                                  [section.key]: rows[section.key]!.map(
                                    (r, n) =>
                                      n === i ? { ...r, [f.key]: v } : r,
                                  ),
                                }),
                              `${section.key}.${f.key}.${i + 1}`,
                            ),
                          )}
                      </div>
                      <button
                        type="button"
                        className="delete"
                        onClick={() => {
                          setRows({
                            ...rows,
                            [section.key]: rows[section.key]!.filter(
                              (_, n) => n !== i,
                            ),
                          });
                          setDirty(true);
                        }}
                      >
                        <Trash2 size={16} />
                        {t("நீக்கு", "Remove")} {i + 1}
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="outline"
                    disabled={(rows[section.key]?.length ?? 0) >= 20}
                    onClick={() => {
                      setRows({
                        ...rows,
                        [section.key]: [...(rows[section.key] ?? []), {}],
                      });
                      setDirty(true);
                    }}
                  >
                    <Plus size={17} />
                    {t("ஒருவரைச் சேர்", "Add entry")}
                  </button>
                </>
              )}
            </fieldset>
          ))}
          {service.id === "tn-rev-103" && !dirty && (
            <p>
              {t("ஆண்டு வருமானம்", "Annual income from entries")}: ₹
              {draft.annual_income.toLocaleString("en-IN")}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {t("சேமித்து தொடர்", "Save and continue")}
          </button>
        </form>
      )}

      {step === 1 && (
        <>
          {draft.uploads_allowed ? (
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              {t(
                "வாடிக்கையாளர் ஒப்புதல் அளித்தார். கோப்புகள் இந்தக் கணினியின் நினைவகத்தில் மட்டும் இருக்கும்.",
                path
                  ? "The customer consents. Files are saved encrypted on this computer for the period recorded under Privacy."
                  : "The customer consents. Files stay in this computer's memory, are not sent to any AI service, and are removed when the job is deleted or expires.",
              )}
            </label>
          ) : (
            <div className="warning">
              <CircleAlert />
              {t(
                "இந்த நிறுவலில் பதிவேற்றம் முடக்கப்பட்டுள்ளது.",
                "Uploads are off here. They work only when the app runs on the operator's own computer (python -m scripts.run_local).",
              )}
            </div>
          )}
          {form.documents
            .filter((d) => applies(d))
            .map((requirement) => (
              <article className="doc" key={requirement.key}>
                <div>
                  <strong>{requirement.label[lang]}</strong>
                  <small>
                    {requirement.mandatory
                      ? t("கட்டாயம்", "Mandatory")
                      : t("விருப்பம்", "Optional")}
                    {requirement.max_kb
                      ? ` · ${requirement.min_kb ? requirement.min_kb + "–" : "≤ "}${requirement.max_kb} KB`
                      : ""}
                  </small>
                </div>
                {draft.documents
                  .filter((d) => d.requirement === requirement.key)
                  .map((d) => (
                    <div className="file" key={d.id}>
                      <span>
                        {d.info.type.toUpperCase()} · {kb(d.info.bytes)}
                        {d.prepared_bytes !== null && (
                          <> → {kb(d.prepared_bytes)}</>
                        )}
                        <small className={d.problem ? "bad" : ""}>
                          {d.problem || d.notes.join(" ")}
                        </small>
                      </span>
                      {d.prepared_bytes !== null ? (
                        <a
                          href={`/api/${base}/documents/${d.id}/file`}
                          download
                        >
                          <Download size={16} />
                          {t("பதிவிறக்கு", "Download")}
                        </a>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() =>
                            act(`documents/${d.id}/prepare`, "POST")
                          }
                        >
                          {t("மீண்டும் தயாரி", "Prepare again")}
                        </button>
                      )}
                      <button
                        className="delete"
                        disabled={busy}
                        aria-label={t("கோப்பை நீக்கு", "Remove file")}
                        onClick={() => act(`documents/${d.id}`, "DELETE")}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                {draft.uploads_allowed && (
                  <label className="pick">
                    <Upload size={17} />
                    {t("கோப்பைத் தேர்வு செய்", "Choose file")}
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      disabled={busy || !consent}
                      aria-label={requirement.label[lang]}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) upload(requirement.key, file);
                      }}
                    />
                  </label>
                )}
              </article>
            ))}
          <button className="primary" disabled={busy} onClick={() => go(2)}>
            {t("சரிபார்ப்புக்குச் செல்", "Continue to review")}
          </button>
        </>
      )}

      {step === 2 && (
        <>
          {blocking.length ? (
            <div className="open-items">
              <h2>
                {blocking.length} {t("நிலுவை", "open item(s)")}
              </h2>
              <ul>
                {blocking.map((i) => (
                  <li key={i.where}>
                    <b>{i.label[lang]}</b>: {message(i.message)}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="pill ok">
              <Check size={16} />
              {t("கட்டாய விவரங்கள் நிறைவு", "All mandatory items are present")}
            </p>
          )}
          {draft.issues
            .filter((i) => !i.blocking)
            .map((i) => (
              <p className="bad" key={i.where + i.message}>
                {i.label[lang]}: {i.message}
              </p>
            ))}
          <h2>{t("உள்ளிட்ட விவரங்கள்", "Entered details")}</h2>
          <dl>
            {copyList.map((c) => (
              <div key={c.id}>
                <dt>{c.label}</dt>
                <dd>{c.value}</dd>
              </div>
            ))}
          </dl>
          {service.id === "tn-rev-103" && (
            <p>
              {t("ஆண்டு வருமானம்", "Annual income from entries")}: ₹
              {draft.annual_income.toLocaleString("en-IN")}
            </p>
          )}
          {form.fee && <p>{form.fee[lang]}</p>}
          <label className="no-print">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
            />
            {t(
              "வாடிக்கையாளருடன் சரிபார்த்தேன்.",
              "I checked these details with the customer.",
            )}
          </label>
          <div className="tools no-print">
            <button
              className="primary"
              disabled={busy || !reviewed}
              onClick={download}
            >
              <Download size={18} />
              {draft.ready
                ? t("தொகுப்பு ZIP", "Download package (ZIP)")
                : t("வரைவு ZIP", "Download incomplete draft (ZIP)")}
            </button>
            <button
              className="outline"
              disabled={!reviewed}
              onClick={() => window.print()}
            >
              <Printer size={17} />
              {t("அச்சிடு / PDF", "Print / save as PDF")}
            </button>
          </div>
          <small>
            {t(
              "தயாரிப்பு வரைவு — சமர்ப்பிக்கப்படவில்லை.",
              "Preparation draft. Nothing has been submitted.",
            )}
          </small>
        </>
      )}

      {step === 3 && (
        <>
          <a
            className="primary"
            href={form.portal.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {form.portal.label[lang]}
            <ArrowUpRight size={18} />
          </a>
          <p>
            {t(
              "உள்நுழைந்த பிறகு, ஒவ்வொரு விவரத்தையும் நகலெடுத்து ஒட்டவும்.",
              "Sign in yourself, then copy each value into the matching box. Attach the prepared files from the ZIP.",
            )}
          </p>
          <ul className="copy">
            {copyList.map((c) => (
              <li key={c.id}>
                <span>
                  <small>{c.label}</small>
                  {c.value}
                </span>
                <button
                  aria-label={t("நகலெடு", "Copy") + " " + c.label}
                  onClick={() =>
                    void run(async () => {
                      await navigator.clipboard.writeText(c.value);
                      setCopied(c.id);
                    })
                  }
                >
                  {copied === c.id ? <Check size={17} /> : <Copy size={17} />}
                </button>
              </li>
            ))}
          </ul>
          <h2>{t("தளத்தில் நேரடியாக", "Enter only on the portal")}</h2>
          <ul>
            {form.portal_only.map((p) => (
              <li key={p.en}>{p[lang]}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
