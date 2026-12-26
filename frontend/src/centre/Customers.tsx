import { useEffect, useState } from "react";
import { api, type Language } from "../api";
import { json, type Summary } from "./types";
import { useTask } from "./useTask";

export const PERSON_FIELDS = [
  ["name", "Name (English)", "பெயர் (ஆங்கிலம்)", "text"],
  ["name_ta", "Name (Tamil)", "பெயர் (தமிழ்)", "text"],
  ["can", "Official CAN, if already issued", "CAN எண் (இருந்தால்)", "text"],
  ["mobile", "Mobile", "கைபேசி", "text"],
  ["email", "Email", "மின்னஞ்சல்", "email"],
  ["dob", "Date of birth", "பிறந்த தேதி", "date"],
  ["address", "Current address", "தற்போதைய முகவரி", "text"],
  ["permanent_address", "Permanent address", "நிரந்தர முகவரி", "text"],
] as const;

export function PersonInputs({
  lang,
  value,
  onChange,
}: {
  lang: Language;
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
}) {
  return (
    <div className="fields">
      {PERSON_FIELDS.map(([key, en, ta, type]) => (
        <label className="stack" key={key}>
          {lang === "ta" ? ta : en}
          {key === "name" && " *"}
          <input
            type={type}
            autoComplete="off"
            required={key === "name"}
            value={value[key] ?? ""}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

export function ConsentInputs({ lang }: { lang: Language }) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [notice, setNotice] = useState<Record<string, string>>();
  useEffect(() => {
    api<Record<string, string>>("v1/notice")
      .then(setNotice)
      .catch(() => {});
  }, []);
  return (
    <fieldset>
      <legend>{t("ஒப்புதல்", "Consent")}</legend>
      <p className="hint">
        {notice?.[lang] ??
          t("ஒப்புதல் அறிவிப்பை ஏற்றுகிறது…", "Loading consent notice…")}
      </p>
      <label className="stack">
        {t("ஆவணங்களை வைத்திருத்தல்", "Keeping documents")}
        <select name="mode" defaultValue="temporary">
          <option value="temporary">
            {t("இந்தப் பணிக்கு மட்டும் (24 மணி)", "This visit only (24 hours)")}
          </option>
          <option value="retain">
            {t("ஒரு ஆண்டு சேமி", "Keep encrypted for one year")}
          </option>
          <option value="metadata">
            {t("விவரம் மட்டும்", "Details only, do not save files")}
          </option>
        </select>
      </label>
      <label className="stack">
        {t("ஒப்புதல் முறை", "How consent was given")}
        <select name="method">
          <option value="in_person">{t("நேரில்", "In person")}</option>
          <option value="signed_form">
            {t("கையொப்பப் படிவம்", "Signed form")}
          </option>
        </select>
      </label>
      <label>
        <input type="checkbox" name="external_ai" />
        {t(
          "ஆவணத்தை Sarvam AI படிக்கலாம் (விருப்பம்)",
          "The customer allows Sarvam AI to read documents (optional)",
        )}
      </label>
      <p className="hint">
        {t(
          "Sarvam Document AI இயல்பாக 45 நாட்கள் தரவை வைத்திருக்கும். இங்கே நீக்கினாலும் அங்குள்ள நகல் நீங்காது.",
          "Sarvam Document AI defaults to 45 days of retention. Local deletion does not remove the provider copy.",
        )}{" "}
        <a
          href="https://docs.sarvam.ai/doc-ai/resources/data-retention"
          target="_blank"
          rel="noreferrer"
        >
          Sarvam ↗
        </a>
      </p>
      <label>
        <input type="checkbox" name="agreed" required disabled={!notice} />
        {t("வாடிக்கையாளர் ஒப்புக்கொண்டார்", "The customer agreed to this notice")}
      </label>
    </fieldset>
  );
}

export const consentFrom = (data: FormData) => ({
  mode: data.get("mode"),
  method: data.get("method"),
  external_ai: data.get("external_ai") === "on",
  agreed: data.get("agreed") === "on",
});

export function Customers({
  lang,
  register,
  onOpen,
  onSignedOut,
}: {
  lang: Language;
  register?: boolean;
  onOpen: (id: string) => void;
  onSignedOut: () => void;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [found, setFound] = useState<{ total: number; items: Summary[] }>();
  const [adding, setAdding] = useState(!!register);
  const [person, setPerson] = useState<Record<string, string>>({});
  const [matches, setMatches] = useState<Summary[]>([]);
  const [separate, setSeparate] = useState(false);
  const { busy, error, run } = useTask(onSignedOut);
  function load(next = page, old = archived) {
    void run(async () =>
      setFound(
        await api(
          "v1/customers/search",
          json("POST", { q: query, page: next, archived: old }),
        ),
      ),
    );
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => load(), [page, archived]);
  useEffect(() => setAdding(!!register), [register]);

  if (adding)
    return (
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void run(async () => {
            const similar = await api<Summary[]>(
              "v1/customers/duplicates",
              json("POST", person),
            );
            setMatches(similar);
            if (similar.length && !separate) return;
            const made = await api<{ id: string }>(
              "v1/customers",
              json("POST", {
                person,
                consent: consentFrom(data),
                synthetic: data.get("synthetic") === "on",
                not_duplicate: separate,
              }),
            );
            onOpen(made.id);
          });
        }}
      >
        <h2>{t("புதிய வாடிக்கையாளர்", "Register a customer")}</h2>
        <PersonInputs lang={lang} value={person} onChange={setPerson} />
        <p className="hint">
          {t(
            "CAN இல்லையெனில் அதிகாரப்பூர்வ e-Sevai தளத்தில் பதிவு செய்து பின்னர் சேர்க்கவும்.",
            "No CAN yet? Register through the official e-Sevai portal and add the number later.",
          )}{" "}
          <a
            href="https://www.tnesevai.tn.gov.in/citizen/Pages/FAQ.aspx"
            target="_blank"
            rel="noopener noreferrer"
          >
            e-Sevai · CAN FAQ ↗
          </a>
        </p>
        <ConsentInputs lang={lang} />
        <label>
          <input type="checkbox" name="synthetic" required />
          {t(
            "இது கற்பனை மாதிரித் தரவு.",
            "These are made-up sample details, not a real person's.",
          )}
        </label>
        {!!matches.length && (
          <div className="warning" role="alert">
            <div>
              <b>{t("ஏற்கனவே இருக்கலாம்", "Possible duplicate")}</b>
              {matches.map((m) => (
                <p key={m.id}>
                  <button type="button" onClick={() => onOpen(m.id)}>
                    {m.public_id} · {m.name}
                  </button>{" "}
                  {m.reasons?.join(", ")}
                </p>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={separate}
                  onChange={(e) => setSeparate(e.target.checked)}
                />
                {t("இது வேறு நபர்", "This is a different person")}
              </label>
            </div>
          </div>
        )}
        {error && <p className="bad">{error}</p>}
        <button className="primary" disabled={busy}>
          {t("பதிவு செய்", "Save customer")}
        </button>
        <button
          type="button"
          className="outline"
          onClick={() => setAdding(false)}
        >
          {t("ரத்து", "Cancel")}
        </button>
      </form>
    );

  return (
    <>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          load(1);
        }}
      >
        <input
          aria-label={t("தேடல்", "Search customers")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="SD-000001 · CAN · mobile · name"
        />
        <button className="outline">{t("தேடு", "Search")}</button>
        <button
          type="button"
          className="primary"
          onClick={() => setAdding(true)}
        >
          {t("புதிய பதிவு", "New customer")}
        </button>
        <label>
          <input
            type="checkbox"
            checked={archived}
            onChange={(e) => {
              setArchived(e.target.checked);
              setPage(1);
            }}
          />
          {t("காப்பகம்", "Archived")}
        </label>
      </form>
      {error && <p className="bad">{error}</p>}
      {found && !found.total && (
        <p>{t("பதிவுகள் இல்லை.", "No customers found.")}</p>
      )}
      {busy && <p role="status">{t("தேடுகிறது…", "Searching…")}</p>}
      {!!found?.total && (
        <div className="tablebox">
          <table>
            <thead>
              <tr>
                <th>{t("வாடிக்கையாளர்", "Customer")}</th>
                <th>{t("பதிவு எண்", "Customer ID")}</th>
                <th>CAN</th>
                <th>{t("கைபேசி", "Mobile")}</th>
              </tr>
            </thead>
            <tbody>
              {found.items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <button className="link" onClick={() => onOpen(c.id)}>
                      {c.name} {c.name_ta}
                    </button>
                  </td>
                  <td>{c.public_id}</td>
                  <td>{c.can || "—"}</td>
                  <td>{c.mobile || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {found && found.total > 20 && (
        <div className="tools">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            {t("முந்தைய", "Previous")}
          </button>
          <button
            disabled={page * 20 >= found.total}
            onClick={() => setPage(page + 1)}
          >
            {t("அடுத்த", "Next")}
          </button>
        </div>
      )}
    </>
  );
}
