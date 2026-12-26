import { useEffect, useState } from "react";
import { api, type Language, type Service } from "../api";
import { day, json, words, type Saved } from "./types";
import { useTask } from "./useTask";
import { Handoff } from "../Handoff";

const tamil: Record<string, string> = {
  draft: "வரைவு",
  gathering: "விவரங்கள் சேகரிப்பு",
  waiting_documents: "ஆவணங்களுக்காகக் காத்திருக்கிறது",
  review_required: "சரிபார்க்க வேண்டும்",
  ready: "சரிபார்க்கத் தயார்",
  submitted: "சமர்ப்பிக்கப்பட்டது",
  completed: "முடிந்தது",
  cancelled: "ரத்து செய்யப்பட்டது",
  archived: "காப்பகத்தில்",
  prepared: "தயாரிக்கப்பட்டது",
  operator_confirmed: "சரிபார்க்கப்பட்டது",
  missing: "இல்லை",
  available: "கிடைக்கிறது",
  requires_review: "மீண்டும் சரிபார்க்கவும்",
  expired: "காலாவதி",
  quality_issue: "தரத்தைச் சரிபார்க்கவும்",
  consent_required: "ஒப்புதல் தேவை",
};
const statusLabel = (code: string, lang: Language) =>
  lang === "ta" ? (tamil[code] ?? words(code)) : words(code);

export function ApplicationList({
  lang,
  items,
  onOpen,
}: {
  lang: Language;
  items: Saved[];
  onOpen: (item: Saved) => void;
}) {
  if (!items.length)
    return <p>{lang === "ta" ? "இல்லை." : "No applications yet."}</p>;
  return (
    <ul className="records">
      <li aria-hidden="true" className="record-head">
        <span>{lang === "ta" ? "சேவை" : "Service"}</span>
        <span>ID</span>
        <span>{lang === "ta" ? "நிலை" : "Status"}</span>
        <span>{lang === "ta" ? "தேதி" : "Updated"}</span>
      </li>
      {items.map((a) => (
        <li key={a.id}>
          <button onClick={() => onOpen(a)}>
            <b>{a.name[lang]}</b>
            <small>
              {a.public_id} · {a.code}
            </small>
            <span className="state">{statusLabel(a.status, lang)}</span>
            <time>{day(a.updated_at)}</time>
          </button>
        </li>
      ))}
    </ul>
  );
}

type State = {
  version: number;
  status: string;
  service_id: string;
  reference: string;
  values: Record<string, string>;
};
type Ready = {
  documents: {
    requirement: string;
    label: Record<Language, string>;
    mandatory: boolean;
    status: string;
    document_id: string | null;
  }[];
  missing_fields: { where: string; label: Record<Language, string> }[];
  differs_from_profile: {
    key: string;
    application: string;
    profile: string;
  }[];
  note: Record<Language, string>;
  source: { url: string; title: string; edition: string };
};

export function Readiness({
  id,
  customerId,
  lang,
  services,
  onForm,
  onCustomer,
  onSignedOut,
}: {
  id: string;
  customerId: string;
  lang: Language;
  services: Service[];
  onForm: () => Promise<void>;
  onCustomer: () => void;
  onSignedOut: () => void;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const base = "v1/applications/" + id;
  const [state, setState] = useState<State>();
  const [ready, setReady] = useState<Ready>();
  const [name, setName] = useState("");
  const [reference, setReference] = useState("");
  const [saved, setSaved] = useState(false);
  const [reviewed, setReviewed] = useState<number>();
  const { busy, error, run } = useTask(onSignedOut);
  async function refresh() {
    setState(await api<State>(base + "/draft"));
    setReady(await api<Ready>(base + "/readiness"));
    const customer = await api<{ public_id: string; name: string }>(
      "v1/customers/" + customerId,
    );
    setName(`${customer.public_id} · ${customer.name}`);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void run(refresh), [id]);
  if (!state || !ready)
    return <p role="status">{error || t("ஏற்றுகிறது…", "Loading…")}</p>;
  const service = services.find((s) => s.id === state.service_id);
  const reusable = Object.keys(state.values).filter((key) =>
    [
      "name",
      "name_ta",
      "mobile",
      "email",
      "dob",
      "address",
      "permanent_address",
      "mother",
      "gender",
      "marital",
      "religion",
    ].includes(key),
  );
  const next: Record<string, [string, string]> = {
    ready: [
      "submitted",
      t("அரசுத் தளத்தில் சமர்ப்பித்தேன்", "I submitted this on the official portal"),
    ],
    submitted: [
      "completed",
      t(
        "சான்றிதழ் அல்லது முடிவு கிடைத்தது",
        "The certificate / result was received",
      ),
    ],
    completed: ["archived", t("காப்பகத்திற்கு மாற்று", "Archive")],
    cancelled: ["archived", t("காப்பகத்திற்கு மாற்று", "Archive")],
  };
  const open = !["submitted", "completed", "cancelled", "archived"].includes(
    state.status,
  );
  const move = (status: string) =>
    void run(async () => {
      await api(
        base + "/status",
        json("POST", {
          version: state.version,
          status,
          reference,
          confirmed: true,
        }),
      );
      await refresh();
    });

  return (
    <>
      <div className="who">
        <h1>{service?.name[lang]}</h1>
        <p>
          <button className="link" onClick={onCustomer}>
            {name}
          </button>{" "}
          · <b>{statusLabel(state.status, lang)}</b>
          {state.reference && ` · ref ${state.reference}`}
        </p>
      </div>
      {error && (
        <div className="warning" role="alert">
          {error}
        </div>
      )}
      <div className="tools">
        <button
          className="primary"
          disabled={busy}
          onClick={() => void onForm()}
        >
          {t("படிவம் & ஆவணங்கள்", "Form, documents and review")}
        </button>
        <button
          className="outline"
          disabled={busy || !open || !reusable.length}
          onClick={() =>
            void run(async () => {
              await api(base + "/remember", json("POST", { keys: reusable }));
              setSaved(true);
            })
          }
        >
          {saved
            ? t("சேமிக்கப்பட்டது", "Saved to customer")
            : t("விவரங்களைச் சேமி", "Save details to customer")}
        </button>
      </div>
      <div className="panel">
        <h2>{t("ஆவண நிலை", "Documents")}</h2>
        {ready.documents.map((d) => (
          <div className="fact" key={d.requirement}>
            <span>
              <small>
                {d.mandatory
                  ? t("தேவை", "Mandatory")
                  : t("விருப்பம்", "Optional")}
              </small>
              {d.label[lang]}
            </span>
            <span
              className={
                ["prepared", "operator_confirmed"].includes(d.status)
                  ? "pill ok"
                  : "pill"
              }
            >
              {statusLabel(d.status, lang)}
            </span>
            {d.status === "available" && open && (
              <button
                className="outline"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api(
                      base + "/reuse",
                      json("POST", {
                        version: state.version,
                        document_id: d.document_id,
                        requirement: d.requirement,
                      }),
                    );
                    await refresh();
                  })
                }
              >
                {t("பயன்படுத்து", "Use saved file")}
              </button>
            )}
          </div>
        ))}
        <p>
          {ready.missing_fields.length}{" "}
          {t("விவரங்கள் நிலுவை", "field(s) still needed")}
        </p>
        {ready.missing_fields.length > 0 && (
          <ul className="needed">
            {ready.missing_fields.map((field, i) => (
              <li key={i}>{field.label[lang]}</li>
            ))}
          </ul>
        )}
        {ready.differs_from_profile.map((d) => (
          <p className="bad" key={d.key}>
            {words(d.key)}: {d.application} ≠ {d.profile} (
            {t("பதிவில்", "customer record")})
          </p>
        ))}
        <p className="hint">
          {ready.note[lang]}{" "}
          <a href={ready.source.url} target="_blank" rel="noopener noreferrer">
            {ready.source.title} ({ready.source.edition})
          </a>
        </p>
      </div>
      {open &&
        [
          "tn-rev-103",
          "tnpsc",
          "tn-rev-201",
          "tn-rev-501",
          "tn-emp-503",
          "dge-sslc",
        ].includes(state.service_id) &&
        state.values.name?.toUpperCase() === "SAMPLE KAVIN" && (
          <section className="panel no-print">
            <label>
              <input
                type="checkbox"
                checked={reviewed === state.version}
                onChange={(e) =>
                  setReviewed(e.target.checked ? state.version : undefined)
                }
              />{" "}
              {t(
                "பயிற்சிப் படிவத்திற்கு பெயரைச் சரிபார்த்தேன்",
                "I reviewed the name for the training form",
              )}{" "}
              · SAMPLE KAVIN · {state.service_id}{" "}
              {state.values.dob === "2000-01-02" && " · 2000-01-02"}
            </label>
            <Handoff
              key={state.version}
              job={{ id, version: state.version }}
              lang={lang}
              source="centre"
              includeDob={state.values.dob === "2000-01-02"}
              confirmed={reviewed === state.version}
            />
          </section>
        )}
      <div className="panel">
        {next[state.status] && (
          <div className="tools">
            {state.status === "ready" && (
              <input
                aria-label={t("குறிப்பு எண்", "Official reference number")}
                placeholder={t("குறிப்பு எண்", "Portal reference, if any")}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            )}
            <button
              className="outline"
              disabled={busy}
              onClick={() => move(next[state.status]![0])}
            >
              {next[state.status]![1]}
            </button>
          </div>
        )}
        <p className="hint">
          {t(
            "நிலை ஆப்பரேட்டர் பதிவு செய்தது; அரசு தளத்தில் சரிபார்க்கப்படவில்லை.",
            "Status is what the operator records. It is not checked against any government portal.",
          )}
        </p>
        {open && (
          <button
            className="delete"
            disabled={busy}
            onClick={() => move("cancelled")}
          >
            {t("விண்ணப்பத்தை ரத்து செய்", "Cancel application")}
          </button>
        )}
      </div>
    </>
  );
}
