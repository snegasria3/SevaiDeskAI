import {
  cloneElement,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { AccessCode } from "../components/AccessCode";
import { Info } from "../components/Info";
import { Link } from "../components/Link";
import { api } from "../lib/api";
import { errorCode } from "../lib/case";
import { MODELS, type AgentModel } from "../lib/settings";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="setting-group">
      <h2>{title}</h2>
      <div>{children}</div>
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

export function SettingsPage() {
  const {
    L,
    lang,
    ai,
    settings: s,
    change,
    session,
    lock,
    removeAccount,
  } = useWorkspace();
  const [key, setKey] = useState("");
  const [state, setState] = useState<"" | "busy" | "good" | string>("");
  const [sure, setSure] = useState(false);
  const mode = {
    live: s.apiKey
      ? L("On, with your own key", "இயக்கத்தில், உங்கள் விசையுடன்")
      : L("On, with this server's key", "இயக்கத்தில், சேவையகத்தின் விசையுடன்"),
    locked: L(
      "Needs an access code or your own key",
      "அணுகல் குறியீடு அல்லது உங்கள் விசை தேவை",
    ),
    off: L("Off. Add a key to turn it on", "நிறுத்தத்தில். இயக்க விசையைச் சேர்க்கவும்"),
    budget: L(
      "This server's limit is used up. Add your own key",
      "சேவையக வரம்பு முடிந்தது. உங்கள் விசையைச் சேர்க்கவும்",
    ),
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
    <>
      <h1>{L("Settings", "அமைப்புகள்")}</h1>
      {!session && (
        <p className="notice">
          {L(
            "These last until this tab closes. ",
            "இவை இந்தப் பக்கத்தை மூடும் வரை மட்டுமே இருக்கும். ",
          )}
          <Link to="/signin">
            {L("Sign in to keep them", "வைத்திருக்க உள்நுழையவும்")}
          </Link>
        </p>
      )}
      <Group title={L("AI connection", "AI இணைப்பு")}>
        <p>
          <strong>{L("Sarvam AI", "Sarvam AI")}:</strong>{" "}
          <span role="status">{mode}</span>
        </p>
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
                : L("Check and use", "சரிபார்த்துப் பயன்படுத்து")}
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
              : ERROR[state][lang]}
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
              "Calls are paid from your Sarvam credits. The key passes through this app's server for each call and is not stored there.",
              "அழைப்புகளுக்கு உங்கள் Sarvam கிரெடிட் பயன்படும். ஒவ்வொரு அழைப்பிலும் விசை இந்தச் செயலியின் சேவையகம் வழியாகச் செல்லும்; அங்கு சேமிக்கப்படாது.",
            )}
          </Info>
        </p>
        <AccessCode />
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
          title={L("Limit for each case", "ஒவ்வொரு பணிக்கும் வரம்பு")}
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
          on={s.autoRead}
          set={(autoRead) => change({ autoRead })}
          title={L("Read papers without asking", "கேட்காமல் ஆவணங்களைப் படி")}
          note={L(
            "Only if you always get the customer's consent before scanning.",
            "ஸ்கேன் செய்யும் முன் எப்போதும் வாடிக்கையாளரின் சம்மதம் பெறுவீர்கள் என்றால் மட்டும்.",
          )}
        />
        <Toggle
          on={s.speak}
          set={(speak) => change({ speak })}
          title={L("Speak replies", "பதில்களைப் பேசு")}
          note={L("In the language of the screen.", "திரையில் உள்ள மொழியில்.")}
        />
      </Group>
      {session && (
        <Group title={L("Account and data", "கணக்கும் தரவும்")}>
          <p>
            <strong>{session.account.name}</strong>
            {session.account.centre && ` · ${session.account.centre}`}
          </p>
          <Toggle
            on={s.saveCases}
            set={(saveCases) => change({ saveCases })}
            title={L("Keep cases on this computer", "பணிகளை இந்தக் கணினியில் வை")}
            note={L(
              "Encrypted with your password. Never sent anywhere.",
              "உங்கள் கடவுச்சொல்லால் குறியாக்கப்படும். எங்கும் அனுப்பப்படாது.",
            )}
          />
          <Field title={L("Delete cases after", "பணிகளை நீக்கும் காலம்")}>
            <select
              value={s.keepDays}
              onChange={(e) => change({ keepDays: +e.target.value })}
            >
              {[1, 7, 30].map((n) => (
                <option key={n} value={n}>
                  {L(`${n} day(s)`, `${n} நாட்கள்`)}
                </option>
              ))}
            </select>
          </Field>
          <Field title={L("Lock when idle", "பயன்படுத்தாதபோது பூட்டு")}>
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
          <div className="row">
            <button className="btn" onClick={lock}>
              {L("Lock now", "இப்போது பூட்டு")}
            </button>
            {sure ? (
              <button
                className="btn danger"
                onClick={() => void removeAccount()}
              >
                {L(
                  "Yes, delete account, key and all cases",
                  "ஆம், கணக்கு, விசை, எல்லாப் பணிகளையும் நீக்கு",
                )}
              </button>
            ) : (
              <button className="btn" onClick={() => setSure(true)}>
                {L("Delete this account", "இந்தக் கணக்கை நீக்கு")}
              </button>
            )}
          </div>
        </Group>
      )}
    </>
  );
}
