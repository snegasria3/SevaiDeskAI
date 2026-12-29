import {
  cloneElement,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { CallSettings } from "../components/CallSettings";
import { CentreFields, goodPhone } from "../components/CentreFields";
import { Info } from "../components/Info";
import { Page } from "../components/Page";
import { api } from "../lib/api";
import { errorCode } from "../lib/case";
import { mobileOf } from "../lib/calls";
import { toCsv } from "../lib/customers";
import { detailName } from "../lib/details";
import { download } from "../lib/export";
import { daysText } from "../lib/limits";
import { CENTRE, MODELS, type AgentModel } from "../lib/settings";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { inLang } from "../lib/lang";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="setting-group">
      <h2>{title}</h2>
      <div className="panel">{children}</div>
    </section>
  );
}
function Toggle({
  on,
  set,
  title,
  note,
}: {
  on: boolean;
  set: (v: boolean) => void;
  title: string;
  note: string;
}) {
  const id = useId();
  return (
    <div className="toggle">
      <span>
        <strong id={id}>{title}</strong>
        <Info>{note}</Info>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-labelledby={id}
        checked={on}
        onChange={(e) => set(e.target.checked)}
      />
    </div>
  );
}

/** A labelled choice. The label text sits apart so the (i) is not part of it. */
function Field({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactElement<{ "aria-labelledby"?: string }>;
}) {
  const id = useId();
  return (
    <div className="field">
      <span>
        <strong id={id}>{title}</strong>
        {note && <Info>{note}</Info>}
      </span>
      {cloneElement(children, { "aria-labelledby": id })}
    </div>
  );
}

/** Customers see the name and the number on messages and receipts. The state decides the services. */
function CentreForm() {
  const { L, lang, settings, change } = useWorkspace();
  const saved = {
    centre: settings.centre,
    phone: settings.phone,
    state: settings.state,
  };
  const [draft, setDraft] = useState(saved);
  const [done, setDone] = useState(false);
  const same = JSON.stringify(draft) === JSON.stringify(saved);
  const wrong = !goodPhone(draft.phone);
  return (
    <form
      className="centre-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (wrong) return;
        const next = {
          ...draft,
          centre: draft.centre.trim(),
          phone: mobileOf(draft.phone),
        };
        change(next);
        setDraft(next);
        setDone(true);
      }}
    >
      <CentreFields
        value={draft}
        onChange={(part) => {
          setDraft({ ...draft, ...part });
          setDone(false);
        }}
      />
      <div className="row">
        <button className="btn main" disabled={same || wrong}>
          {L("Save", "சேமி")}
        </button>
        <Info>
          {L(
            "Customers see the name and number on your messages and receipts. The state decides which services you see.",
            "உங்கள் செய்திகளிலும் ரசீதுகளிலும் வாடிக்கையாளர்கள் பெயரையும் எண்ணையும் பார்ப்பார்கள். மாநிலத்தைப் பொறுத்து சேவைகள் மாறும்.",
          )}
        </Info>
        {wrong && (
          <span className="error" role="alert">
            {inLang(lang, ERROR.phone)}
          </span>
        )}
        {done && same && (
          <span className="good-text" role="status">
            {L("Saved.", "சேமித்தாயிற்று.")}
          </span>
        )}
      </div>
    </form>
  );
}

export function SettingsPage() {
  const {
    L,
    lang,
    ai,
    settings: s,
    change,
    session,
    customers,
    door,
    lock,
    removeAccount,
  } = useWorkspace();
  const [key, setKey] = useState("");
  const [state, setState] = useState<"" | "busy" | "good" | string>("");
  const [sure, setSure] = useState(false);
  const [gone, setGone] = useState("");
  const mode = {
    live: s.apiKey
      ? L("On, your key", "இயக்கத்தில், உங்கள் விசை")
      : L("On, this computer's key", "இயக்கத்தில், இந்தக் கணினியின் விசை"),
    off: L("Add your key", "விசையைச் சேர்க்கவும்"),
    budget: L("Spending limit reached", "செலவு வரம்பு முடிந்தது"),
  }[ai];
  async function save() {
    const before = s.apiKey;
    setState("busy");
    change({ apiKey: key.trim() });
    try {
      await api.checkKey();
      setKey("");
      setState("good");
    } catch (e) {
      change({ apiKey: before });
      setState(errorCode(e));
    }
  }
  return (
    <Page title={L("Settings", "அமைப்புகள்")}>
      <Group title={L("Your centre", "உங்கள் மையம்")}>
        <CentreForm />
      </Group>
      <Group title={L("Appearance", "தோற்றம்")}>
        <Field
          title={L("Colour mode", "வண்ண முறை")}
          note={L("Choose the workspace appearance for this operator.", "இந்த ஆபரேட்டருக்கான பணியிடத் தோற்றத்தைத் தேர்வு செய்யுங்கள்.")}
        >
          <select
            value={s.theme}
            onChange={(e) => change({ theme: e.target.value as "light" | "dark" })}
          >
            <option value="light">{L("Light", "வெளிச்சம்")}</option>
            <option value="dark">{L("Dark", "இருள்")}</option>
          </select>
        </Field>
      </Group>
      <Group title={L("AI connection", "AI இணைப்பு")}>
        <div className="field">
          <strong>Sarvam AI</strong>
          <span
            role="status"
            className={"tag" + (ai === "live" ? " good" : "")}
          >
            {mode}
          </span>
        </div>
        <div className="key-box">
          {s.apiKey ? (
            <div className="row">
              <code>{"•".repeat(12) + s.apiKey.slice(-4)}</code>
              <button
                className="btn"
                onClick={() => {
                  change({ apiKey: "" });
                  setState("");
                }}
              >
                {L("Remove key", "விசையை அகற்று")}
              </button>
            </div>
          ) : (
            <form
              className="key-form"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <label>
                {L("Your Sarvam API key", "உங்கள் Sarvam API விசை")}
                <input
                  type="password"
                  value={key}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => {
                    setKey(e.target.value);
                    setState("");
                  }}
                />
              </label>
              <button
                className="btn main"
                disabled={state === "busy" || key.trim().length < 12}
              >
                {state === "busy"
                  ? L("Checking…", "சரிபார்க்கிறது…")
                  : L("Save key", "விசையைச் சேமி")}
              </button>
            </form>
          )}
          {state === "good" && s.apiKey && (
            <p className="good-text" role="status">
              {L("The key works.", "விசை வேலை செய்கிறது.")}
            </p>
          )}
          {state && !["busy", "good"].includes(state) && (
            <p className="error" role="alert">
              {state === "provider_key"
                ? L(
                    "Sarvam did not accept this key.",
                    "Sarvam இந்த விசையை ஏற்கவில்லை.",
                  )
                : inLang(lang, ERROR[state])}
            </p>
          )}
          <p className="hint">
            {L("Get a key at ", "விசை பெற: ")}
            <a
              href="https://indus.sarvam.ai/key-management"
              target="_blank"
              rel="noopener noreferrer"
            >
              indus.sarvam.ai
            </a>
            <Info>
              {L(
                "With a key, the first page of every paper you add goes to Sarvam to be read. Calls are paid from your Sarvam credits. The key passes through this app's server for each call and is not stored there.",
                "விசை சேர்த்தால், நீங்கள் சேர்க்கும் ஒவ்வொரு ஆவணத்தின் முதல் பக்கம் படிக்க Sarvam-க்குச் செல்லும். அழைப்புகளுக்கு உங்கள் Sarvam கிரெடிட் பயன்படும். ஒவ்வொரு அழைப்பிலும் விசை இந்தச் செயலியின் சேவையகம் வழியாகச் செல்லும்; அங்கு சேமிக்கப்படாது.",
              )}
            </Info>
          </p>
        </div>
      </Group>
      <Group title={L("Agent", "முகவர்")}>
        <Field
          title={L("Planning model", "திட்டமிடும் மாதிரி")}
          note={L(
            "Chooses the steps and writes replies. Price per million tokens, in / out.",
            "படிகளைத் தேர்ந்து பதில் எழுதும். பத்து லட்சம் டோக்கனுக்கு விலை, உள் / வெளி.",
          )}
        >
          <select
            value={s.agentModel}
            onChange={(e) =>
              change({ agentModel: e.target.value as AgentModel })
            }
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.price})
              </option>
            ))}
          </select>
        </Field>
        <Field
          title={L("Reading papers", "ஆவணங்களைப் படித்தல்")}
          note={L(
            "Two models catch each other's mistakes. One is faster and cheaper.",
            "இரண்டு மாதிரிகள் ஒன்றின் தவறை மற்றொன்று கண்டுபிடிக்கும். ஒன்று வேகமானது, மலிவானது.",
          )}
        >
          <select
            value={s.reading}
            onChange={(e) =>
              change({ reading: e.target.value as "careful" | "quick" })
            }
          >
            <option value="careful">
              {L(
                "Two models, about ₹1.10 a page",
                "இரண்டு மாதிரிகள், பக்கத்திற்கு சுமார் ₹1.10",
              )}
            </option>
            <option value="quick">
              {L(
                "One model, about ₹0.10 a page",
                "ஒரு மாதிரி, பக்கத்திற்கு சுமார் ₹0.10",
              )}
            </option>
          </select>
        </Field>
        <Field
          title={L("Limit for each application", "ஒவ்வொரு விண்ணப்பத்திற்கும் வரம்பு")}
          note={L(
            "The agent stops at this estimate.",
            "இந்த மதிப்பீட்டில் முகவர் நின்றுவிடும்.",
          )}
        >
          <select
            value={s.caseLimit}
            onChange={(e) => change({ caseLimit: +e.target.value })}
          >
            {[5, 10, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                ₹{n}
              </option>
            ))}
          </select>
        </Field>
        <Toggle
          on={s.readPapers}
          set={(readPapers) => change({ readPapers })}
          title={L("Read papers with AI", "ஆவணங்களை AI மூலம் படி")}
          note={L(
            "The first page of every paper you add goes to Sarvam AI at once. Tell your customers. Turn this off to keep papers on this computer.",
            "நீங்கள் சேர்க்கும் ஒவ்வொரு ஆவணத்தின் முதல் பக்கம் உடனே Sarvam AI-க்குச் செல்லும். வாடிக்கையாளர்களிடம் சொல்லவும். ஆவணங்கள் இந்தக் கணினியிலேயே இருக்க, இதை அணைக்கவும்.",
          )}
        />
        <Toggle
          on={s.speak}
          set={(speak) => change({ speak })}
          title={L("Speak replies", "பதில்களைப் பேசு")}
          note={L("In the language of the screen.", "திரையில் உள்ள மொழியில்.")}
        />
      </Group>
      <Group title={L("Calls to customers", "வாடிக்கையாளர் அழைப்புகள்")}>
        <CallSettings />
        <Toggle
          on={s.calls.auto}
          set={(auto) => change({ calls: { ...s.calls, auto } })}
          title={L("Call by itself", "தானாக அழை")}
          note={L(
            "Between 9 am and 7 pm, ten seconds after the news. You can stop each call. Practice customers are never called.",
            "காலை 9 முதல் மாலை 7 வரை, செய்தி வந்த பத்து விநாடியில். ஒவ்வொரு அழைப்பையும் நிறுத்தலாம். பயிற்சி வாடிக்கையாளர்களுக்கு அழைப்பு போகாது.",
          )}
        />
      </Group>
      {session && (
        <Group title={L("Account and data", "கணக்கும் தரவும்")}>
          <div className="field">
            <span className="two-line">
              <strong>{session.account.name}</strong>
              <span>{s.centre || CENTRE}</span>
            </span>
            <button className="btn" onClick={lock}>
              {door === "cloud"
                ? L("Sign out", "வெளியேறு")
                : L("Lock now", "இப்போது பூட்டு")}
            </button>
          </div>
          <Toggle
            on={s.keepWork}
            set={(keepWork) => change({ keepWork })}
            title={L(
              "Save customers and applications",
              "வாடிக்கையாளர், விண்ணப்பங்களைச் சேமி",
            )}
            note={L(
              "Encrypted, on this computer only. A customer is added once the papers show who it is.",
              "மறையாக்கத்துடன் இந்தக் கணினியில் மட்டும். ஆவணங்கள் யாருடையவை எனத் தெரிந்ததும் வாடிக்கையாளர் சேர்க்கப்படுவார்.",
            )}
          />
          <div className="field">
            <span>
              <strong>{L("List of customers", "வாடிக்கையாளர் பட்டியல்")}</strong>
              <Info>
                {L(
                  "Saves a sheet with their details. It is not encrypted, so keep it safe.",
                  "விவரங்களை ஒரு தாளாகச் சேமிக்கும். மறையாக்கம் இல்லை, பாதுகாப்பாக வைக்கவும்.",
                )}
              </Info>
            </span>
            <button
              className="btn"
              disabled={!customers.length}
              onClick={() =>
                download(
                  new Blob([toCsv(customers, (k) => detailName(k, lang))], {
                    type: "text/csv",
                  }),
                  "sevaidesk-customers.csv",
                )
              }
            >
              {L("Download", "பதிவிறக்கு")}
            </button>
          </div>
          <Field
            title={L(
              "Delete papers of applications after",
              "விண்ணப்ப ஆவணங்களை நீக்கும் காலம்",
            )}
          >
            <select
              value={s.keepDays}
              onChange={(e) => change({ keepDays: +e.target.value })}
            >
              {[1, 7, 30].map((n) => (
                <option key={n} value={n}>
                  {daysText(n, L)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            title={
              door === "cloud"
                ? L("Sign out when idle", "பயன்படுத்தாதபோது வெளியேறு")
                : L("Lock when idle", "பயன்படுத்தாதபோது பூட்டு")
            }
          >
            <select
              value={s.lockMinutes}
              onChange={(e) => change({ lockMinutes: +e.target.value })}
            >
              {[5, 15, 30].map((n) => (
                <option key={n} value={n}>
                  {L(`${n} minutes`, `${n} நிமிடங்கள்`)}
                </option>
              ))}
              <option value={0}>{L("Never", "வேண்டாம்")}</option>
            </select>
          </Field>
          <div className="field">
            <strong>{L("Delete account", "கணக்கை நீக்கு")}</strong>
            {sure ? (
              <button
                className="btn danger"
                onClick={() =>
                  void removeAccount().catch((e) => setGone(errorCode(e)))
                }
              >
                {L(
                  "Yes, delete account, key and all customers",
                  "ஆம், கணக்கு, விசை, எல்லா வாடிக்கையாளர்களையும் நீக்கு",
                )}
              </button>
            ) : (
              <button className="btn" onClick={() => setSure(true)}>
                {L("Delete this account", "இந்தக் கணக்கை நீக்கு")}
              </button>
            )}
            {gone && (
              <p className="error" role="alert">
                {inLang(lang, ERROR[gone])}
              </p>
            )}
          </div>
        </Group>
      )}
    </Page>
  );
}
