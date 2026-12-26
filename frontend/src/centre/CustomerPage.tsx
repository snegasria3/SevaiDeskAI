import { PdfDesk } from "./PdfDesk";
import { useEffect, useState } from "react";
import { api, type Language, type Service } from "../api";
import { ConsentInputs, PersonInputs, consentFrom } from "./Customers";
import { ApplicationList } from "./Readiness";
import {
  day,
  json,
  words,
  type Customer,
  type Doc,
  type Fact,
  type Saved,
} from "./types";
import { useTask } from "./useTask";

type Event = { action: string; at: number };
const TABS = [
  ["overview", "Overview", "மேலோட்டம்"],
  ["documents", "Documents", "ஆவணங்கள்"],
  ["fields", "Saved fields", "சேமித்த விவரங்கள்"],
  ["apps", "Applications", "விண்ணப்பங்கள்"],
  ["timeline", "Timeline", "வரலாறு"],
  ["privacy", "Privacy", "தனியுரிமை"],
] as const;

export function CustomerPage({
  id,
  lang,
  services,
  initialService,
  owner,
  onApplication,
  onGone,
  onSignedOut,
}: {
  id: string;
  lang: Language;
  services: Service[];
  initialService: string;
  owner: boolean;
  onApplication: (id: string) => void;
  onGone: () => void;
  onSignedOut: () => void;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const base = "v1/customers/" + id;
  const [customer, setCustomer] = useState<Customer>();
  const [tab, setTab] = useState<string>("overview");
  const [person, setPerson] = useState<Record<string, string>>({});
  const [docs, setDocs] = useState<Doc[]>([]);
  const [types, setTypes] = useState<Record<string, string>>({});
  const [facts, setFacts] = useState<Fact[]>([]);
  const [apps, setApps] = useState<Saved[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [kind, setKind] = useState("photo");
  const [service, setService] = useState(initialService);
  const [erase, setErase] = useState("");
  const { busy, error, run } = useTask(onSignedOut);

  function accept(next: Customer) {
    setCustomer(next);
    setPerson(next.person);
  }
  async function refresh() {
    accept(await api<Customer>(base));
    setDocs(await api<Doc[]>(base + "/documents"));
    setFacts(await api<Fact[]>(base + "/fields"));
    setApps(await api<Saved[]>(base + "/applications"));
    setEvents(await api<Event[]>(base + "/timeline"));
  }
  useEffect(() => {
    void run(async () => {
      setTypes(await api("v1/document-types"));
      await refresh();
    });
    // The page is remounted for every customer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const act = (task: () => Promise<unknown>) =>
    void run(async () => {
      await task();
      await refresh();
    });

  if (!customer)
    return <p role="status">{error || t("ஏற்றுகிறது…", "Loading…")}</p>;
  const consent =
    customer.status !== "active"
      ? undefined
      : customer.consents.filter((c) => c.active).at(-1);
  const send = (path: string, file: File) =>
    act(() =>
      api(path, {
        method: "POST",
        headers: { "X-File-Name": encodeURIComponent(file.name) },
        body: file,
        signal: AbortSignal.timeout(60000),
      }),
    );
  const picker = (label: string, onFile: (file: File) => void) => (
    <label className="pick">
      {label}
      <input
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png"
        aria-label={label}
        disabled={busy || !consent}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          files.forEach(onFile);
        }}
      />
    </label>
  );

  return (
    <>
      <div className="who">
        <h1>
          {customer.name} <span>{customer.name_ta}</span>
        </h1>
        <p>
          {customer.public_id} ·{" "}
          {customer.can ? "CAN " + customer.can : t("CAN இல்லை", "No CAN")} ·{" "}
          {customer.mobile || "—"}
          {customer.status === "archived" && " · archived"}
        </p>
      </div>
      <nav className="steps" aria-label={t("வாடிக்கையாளர்", "Customer")}>
        {TABS.map(([key, en, ta]) => (
          <button
            key={key}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => setTab(key)}
          >
            {lang === "ta" ? ta : en}
          </button>
        ))}
      </nav>
      {error && (
        <div className="warning" role="alert">
          {error}
        </div>
      )}

      {tab === "overview" && (
        <>
          <div className="panel">
            <h2>{t("புதிய விண்ணப்பம்", "New application")}</h2>
            <div className="tools">
              <select
                aria-label={t("சேவை", "Service")}
                value={service}
                onChange={(e) => setService(e.target.value)}
              >
                {[
                  {
                    label: t("வருவாய்ச் சான்றிதழ்கள்", "Revenue certificates"),
                    ids: [
                      "tn-rev-103",
                      "tn-rev-101",
                      "tn-rev-102",
                      "tn-rev-104",
                      "tn-rev-114",
                    ],
                  },
                  { label: t("போட்டித் தேர்வுகள்", "Recruitment"), ids: ["tnpsc"] },
                  {
                    label: t("சமூகப் பாதுகாப்பு", "Social security"),
                    ids: ["tn-rev-201"],
                  },
                  { label: t("நிலம்", "Land records"), ids: ["tn-rev-501"] },
                  { label: t("வேலைவாய்ப்பு", "Employment"), ids: ["tn-emp-503"] },
                  { label: t("கல்வி", "Education"), ids: ["dge-sslc"] },
                ].map((group) => (
                  <optgroup label={group.label} key={group.label}>
                    {services
                      .filter((s) => group.ids.includes(s.id))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name[lang]}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <button
                className="primary"
                disabled={busy || !consent}
                onClick={() =>
                  void run(async () => {
                    const created = await api<{ id: string }>(
                      base + "/applications",
                      json("POST", { service_id: service }),
                    );
                    onApplication(created.id);
                  })
                }
              >
                {t("தொடங்கு", "Start")}
              </button>
            </div>
            <p className="hint">
              {service === "tnpsc"
                ? t("படம் மற்றும் ஆவணத் தயாரிப்பு", "Photo and document preparation")
                : t("வரைவு தயாரிப்பு மட்டும்", "Draft preparation only")}{" "}
              ·{" "}
              {consent
                ? t("ஒப்புதல் உள்ளது", "Consent is current")
                : t("ஒப்புதல் தேவை", "Record consent under Privacy first")}
              {" · "}
              {docs.length} {t("ஆவணங்கள்", "saved document(s)")}
            </p>
          </div>
          <h2>{t("விண்ணப்பங்கள்", "Applications")}</h2>
          <ApplicationList
            lang={lang}
            items={apps}
            onOpen={(a) => onApplication(a.id)}
          />
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              act(() =>
                api(base, json("PUT", { version: customer.version, person })),
              );
            }}
          >
            <h2>{t("விவரங்களைத் திருத்து", "Edit profile")}</h2>
            <PersonInputs lang={lang} value={person} onChange={setPerson} />
            <button className="outline" disabled={busy}>
              {t("சேமி", "Save changes")}
            </button>
          </form>
        </>
      )}

      {tab === "documents" && (
        <>
          <div className="panel">
            <div className="tools">
              <select
                aria-label={t("ஆவண வகை", "Document type")}
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                {Object.entries(types).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              {picker(t("கோப்பு சேர்", "Add files"), (file) =>
                send(
                  `${base}/documents?type=${kind}&consent_id=${consent!.id}`,
                  file,
                ),
              )}
            </div>
            <p className="hint">
              {consent
                ? `${t("வகை", "Keeping")}: ${consent.mode}`
                : t("ஒப்புதல் தேவை", "Record consent under Privacy first")}
              {" · "}
              {t(
                "மாதிரி ஆவணங்கள் மட்டும். Aadhaar சேமிக்க வேண்டாம்.",
                "Sample documents only. Do not store Aadhaar.",
              )}
            </p>
          </div>
          <PdfDesk
            key={JSON.stringify(
              docs.map((d) => [d.id, d.version, d.expired, d.reviewed, d.type]),
            )}
            docs={docs}
            base={base}
            lang={lang}
            onSignedOut={onSignedOut}
          />
          {!docs.length && <p>{t("ஆவணங்கள் இல்லை.", "No documents yet.")}</p>}
          {docs.map((d) => (
            <article className="panel doc-card" key={d.id}>
              <strong>{d.label}</strong>
              <small>
                {d.name} · {d.info.type.toUpperCase()} ·{" "}
                {(d.info.bytes / 1024).toFixed(1)} KB · v{d.version} ·{" "}
                {d.retention} · {t("நீக்கம்", "deleted after")}{" "}
                {day(d.delete_after)}
              </small>
              <span className={d.reviewed && !d.expired ? "pill ok" : "pill"}>
                {d.expired
                  ? t("காலாவதி", "Expired")
                  : d.reviewed
                    ? t("சரிபார்த்தது", "Checked by operator")
                    : t("சரிபார்க்கவும்", "Needs review")}
              </span>
              {d.info.suggested_type && d.info.suggested_type !== d.type && (
                <p className="warning">
                  {t("வகையைச் சரிபார்க்கவும்", "Check possible type")} ·{" "}
                  {types[d.info.suggested_type]}
                </p>
              )}
              {d.info.warnings.map((w) => (
                <p className="bad" key={w}>
                  {w}
                </p>
              ))}
              {d.type === "photo" && d.stored && d.info.type !== "pdf" && (
                <img
                  src={`/api/v1/documents/${d.id}/file?inline=true`}
                  alt={d.label}
                />
              )}
              <form
                className="tools"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  act(() =>
                    api(
                      "v1/documents/" + d.id,
                      json("PATCH", {
                        type: data.get("type"),
                        expiry_date: data.get("expiry") || null,
                        issue_date: d.issue_date,
                        reviewed: true,
                      }),
                    ),
                  );
                }}
              >
                <select
                  name="type"
                  defaultValue={d.type}
                  aria-label={t("வகை", "Type")}
                >
                  {Object.entries(types).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <label>
                  {t("காலாவதி", "Expiry, if printed")}
                  <input
                    type="date"
                    name="expiry"
                    defaultValue={d.expiry_date ?? ""}
                  />
                </label>
                <button className="outline" disabled={busy}>
                  {t("பார்த்து உறுதி", "Mark as checked")}
                </button>
              </form>
              <div className="tools">
                {d.stored && (
                  <a href={`/api/v1/documents/${d.id}/file`} download>
                    {t("பதிவிறக்கு", "Download")}
                  </a>
                )}
                {picker(t("புதிய பதிப்பு", "Replace"), (file) =>
                  send(
                    `v1/documents/${d.id}/replace?consent_id=${consent!.id}`,
                    file,
                  ),
                )}
                {d.external_ai &&
                  d.stored &&
                  d.reviewed &&
                  d.info.suggested_type !== "marksheet" &&
                  ![
                    "marksheet",
                    "pan",
                    "signature",
                    "declaration",
                    "spouse_declaration",
                  ].includes(d.type) && (
                    <form
                      key={d.version}
                      className="tools"
                      onSubmit={(e) => {
                        e.preventDefault();
                        act(() =>
                          api(
                            `v1/documents/${d.id}/extract?synthetic=true&reviewed_version=${d.version}`,
                            {
                              method: "POST",
                              signal: AbortSignal.timeout(60000),
                            },
                          ),
                        );
                      }}
                    >
                      <label>
                        <input type="checkbox" required />
                        {t(
                          "ஆதார், PAN, மதிப்பெண் பட்டியல் இல்லாத மாதிரி ஆவணம் மட்டுமே",
                          "Synthetic only. No Aadhaar, PAN, marksheet or personal records.",
                        )}
                      </label>
                      <button className="outline" disabled={busy}>
                        {t("AI மூலம் படி", "Read with Sarvam")}
                      </button>
                    </form>
                  )}
                <button
                  className="delete"
                  disabled={busy}
                  onClick={() =>
                    act(() => api("v1/documents/" + d.id, { method: "DELETE" }))
                  }
                >
                  {t("நீக்கு", "Delete")}
                </button>
              </div>
            </article>
          ))}
        </>
      )}

      {tab === "fields" && (
        <div className="panel">
          {!facts.length && (
            <p>
              {t(
                "இன்னும் சேமிக்கவில்லை.",
                "Nothing saved yet. Use “Save details to customer” on an application.",
              )}
            </p>
          )}
          {facts.map((f) => (
            <div className="fact" key={f.id}>
              <span>
                <small>
                  {words(f.key)} · {f.source} · {f.status}
                </small>
                {f.value}
                {f.conflicts_with && (
                  <em className="bad">
                    {" "}
                    {t("வேறுபாடு", "differs from confirmed")}:{" "}
                    {f.conflicts_with}
                  </em>
                )}
              </span>
              {f.status === "proposed" && (
                <button
                  className="outline"
                  onClick={() =>
                    act(() =>
                      api(`${base}/fields/${f.id}/confirm`, { method: "POST" }),
                    )
                  }
                >
                  {t("உறுதிசெய்", "Confirm")}
                </button>
              )}
              <button
                className="delete"
                onClick={() =>
                  act(() =>
                    api(`${base}/fields/${f.id}/remove`, { method: "POST" }),
                  )
                }
              >
                {t("நீக்கு", "Remove")}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "apps" && (
        <ApplicationList
          lang={lang}
          items={apps}
          onOpen={(a) => onApplication(a.id)}
        />
      )}

      {tab === "timeline" && (
        <ul className="panel">
          {events.map((e, i) => (
            <li key={i}>
              {new Date(e.at * 1000).toLocaleString("en-GB")} ·{" "}
              {words(e.action)}
            </li>
          ))}
        </ul>
      )}

      {tab === "privacy" && (
        <>
          <div className="panel">
            {customer.consents.map((c) => (
              <div className="fact" key={c.id}>
                <span>
                  <small>
                    {day(c.granted_at)} – {day(c.expires_at)} ·{" "}
                    {c.active ? "active" : "ended"}
                  </small>
                  {c.mode}
                  {c.external_ai && " · AI reading allowed"}
                </span>
                {c.active && (
                  <button
                    className="delete"
                    onClick={() =>
                      act(() =>
                        api(`${base}/consents/${c.id}/withdraw`, {
                          method: "POST",
                        }),
                      )
                    }
                  >
                    {t("திரும்பப் பெறு", "Withdraw and delete its files")}
                  </button>
                )}
              </div>
            ))}
          </div>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              act(() =>
                api(
                  base + "/consents",
                  json("POST", consentFrom(new FormData(form))),
                ),
              );
            }}
          >
            <ConsentInputs lang={lang} />
            <button className="outline" disabled={busy}>
              {t("ஒப்புதலைப் பதிவு செய்", "Record consent")}
            </button>
          </form>
          <div className="panel">
            <button
              className="outline"
              onClick={() =>
                act(() =>
                  api(
                    `${base}/archive?restore=${customer.status === "archived"}`,
                    { method: "POST" },
                  ),
                )
              }
            >
              {customer.status === "archived"
                ? t("மீட்டெடு", "Restore customer")
                : t("காப்பகப்படுத்து", "Archive customer")}
            </button>
            {owner && (
              <>
                <p className="hint">
                  {t(
                    "நிரந்தர நீக்கத்தைத் திரும்பப் பெற முடியாது.",
                    `Permanent erasure cannot be undone. Type ${customer.public_id} to confirm. Backups you made yourself are not touched.`,
                  )}
                </p>
                <div className="tools">
                  <input
                    aria-label={t("ஐடி", "Customer ID to confirm")}
                    value={erase}
                    onChange={(e) => setErase(e.target.value)}
                  />
                  <button
                    className="delete"
                    disabled={erase !== customer.public_id}
                    onClick={() =>
                      void run(async () => {
                        await api(
                          base + "/erase",
                          json("POST", { confirm: erase }),
                        );
                        onGone();
                      })
                    }
                  >
                    {t("நிரந்தரமாக நீக்கு", "Erase permanently")}
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
