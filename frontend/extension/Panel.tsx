import {
  Check,
  CircleAlert,
  CircleCheck,
  CircleStop,
  ExternalLink,
  LoaderCircle,
  Mic,
  Pause,
  RefreshCw,
  SendHorizontal,
  Settings2,
  SquarePen,
  X,
} from "lucide-react";
import { useState } from "react";
import { InfoBox } from "../src/components/InfoBox";
import { matchesText } from "../src/lib/customers";
import { detailName, isHidden, masked } from "../src/lib/details";
import { useMic } from "../src/lib/useMic";
import { ERROR } from "../src/lib/words";
import { FormRows } from "./FormRows";
import { Jobs } from "./JobsTab";
import { Preferences } from "./Preferences";
import { useDesk, type Desk } from "./useDesk";

export function Panel() {
  const d = useDesk();
  const { L } = d;
  const [tab, setTab] = useState<"fill" | "jobs" | "settings">("fill");
  if (!d.ready) return null;
  if (!d.link)
    return (
      <main className="empty-panel">
        <h1>SevaiDesk</h1>
        <p>
          {L(
            "Sign in on the web app first.",
            "முதலில் வலைச் செயலியில் உள்நுழையவும்.",
          )}
        </p>
        <button className="btn main" onClick={() => void d.openApp()}>
          <ExternalLink aria-hidden size={16} />
          {L("Open SevaiDesk", "SevaiDesk திற")}
        </button>
      </main>
    );
  const working = Boolean(d.run) || Boolean(d.recording);
  return (
    <div className="desk">
      <header>
        <Customer d={d} locked={working} />
        <nav aria-label={L("Parts", "பகுதிகள்")}>
          {(
            [
              ["fill", L("Fill", "நிரப்பு")],
              ["jobs", L("Jobs", "பணிகள்")],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
            >
              {name}
            </button>
          ))}
          <button
            className="gear"
            aria-current={tab === "settings" ? "page" : undefined}
            aria-label={L("Settings", "அமைப்புகள்")}
            onClick={() => setTab("settings")}
          >
            <Settings2 aria-hidden size={17} />
          </button>
        </nav>
      </header>
      <main>
        {d.words && (
          <p
            className={"notice " + (d.words.tone || "good")}
            role={d.words.tone ? "alert" : "status"}
          >
            <span className="grow">{d.words.text[d.lang]}</span>
            <button
              className="plain"
              aria-label={L("Close", "மூடு")}
              onClick={() => d.setWords(null)}
            >
              <X aria-hidden size={16} />
            </button>
          </p>
        )}
        {tab === "fill" && <FillTab d={d} />}
        {tab === "jobs" && <Jobs d={d} />}
        {tab === "settings" && <Preferences d={d} />}
      </main>
      <Ask d={d} />
    </div>
  );
}

function Customer({ d, locked }: { d: Desk; locked: boolean }) {
  const { L, person } = d;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const found = d.people
    .filter((p) => matchesText(p as never, query))
    .slice(0, 8);
  if (person && !open)
    return (
      <div className="who">
        <span className="two">
          <strong>{person.fields.name}</strong>
          <span>
            {d.prefs.hide && person.fields.mobile
              ? masked(person.fields.mobile)
              : person.fields.mobile}
          </span>
        </span>
        <button
          className="btn small"
          disabled={locked || Boolean(d.busy && d.busy !== "waiting")}
          onClick={() => {
            setQuery("");
            setOpen(true);
          }}
        >
          {L("Change", "மாற்று")}
        </button>
      </div>
    );
  return (
    <div className="picker">
      <input
        type="search"
        autoFocus={open}
        aria-label={L("Search customers", "வாடிக்கையாளரைத் தேடு")}
        placeholder={L(
          "Customer's name or mobile",
          "வாடிக்கையாளர் பெயர் அல்லது கைபேசி",
        )}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {found.length ? (
        <ul>
          {found.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => {
                  setOpen(false);
                  void d.pick(p.id);
                }}
              >
                <strong>{p.fields.name}</strong>
                <span>{p.fields.village || p.fields.district}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button className="btn" onClick={() => void d.openApp()}>
          <ExternalLink aria-hidden size={16} />
          {L("Add a customer", "வாடிக்கையாளரைச் சேர்")}
        </button>
      )}
    </div>
  );
}

const BUSY = {
  looking: ["Looking at the form", "படிவத்தைப் பார்க்கிறது"],
  matching: ["Matching the boxes", "கட்டங்களைப் பொருத்துகிறது"],
  filling: ["Filling", "நிரப்புகிறது"],
  checking: ["Checking", "சரிபார்க்கிறது"],
  moving: ["Going to the next page", "அடுத்த பக்கம் செல்கிறது"],
  waiting: ["Waiting for you", "உங்களுக்காகக் காத்திருக்கிறது"],
} as const;
const YOURS = {
  captcha: ["Type the CAPTCHA", "CAPTCHA எழுதவும்"],
  password: ["Type the password", "கடவுச்சொல்லை எழுதவும்"],
  otp: ["Type the OTP", "OTP எழுதவும்"],
  declaration: [
    "Read and tick the declaration",
    "உறுதிமொழியைப் படித்து டிக் செய்யவும்",
  ],
} as const;

function FillTab({ d }: { d: Desk }) {
  const { L, busy, page, result, rows } = d;
  if (d.leave)
    return (
      <section className="card">
        <h2>{L("Allow this site?", "இந்தத் தளத்தை அனுமதிக்கவா?")}</h2>
        <p className="hint">{d.leave.replace("/*", "")}</p>
        <button className="btn main" onClick={() => void d.allow()}>
          {L("Allow and look", "அனுமதி")}
        </button>
      </section>
    );
  const active = busy && busy !== "waiting";
  const yours = rows.filter((r) => r.state === "yours" && r.box.empty);
  const boxes = page?.boxes.filter((b) => !b.yours).length ?? 0;
  const submit = page?.buttons.find((b) => b.role === "yours");
  const pick = (t: readonly [string, string] | readonly string[]) =>
    L(t[0], t[1]);
  return (
    <>
      <section className="card">
        <div className="title">
          <h2>{page?.title || L("No form here", "இங்கு படிவம் இல்லை")}</h2>
          <button
            className="plain"
            aria-label={L("Look again", "மீண்டும் பார்")}
            disabled={Boolean(active)}
            onClick={() => void d.peek()}
          >
            <RefreshCw aria-hidden size={16} />
          </button>
        </div>
        {active ? (
          <div className="working" role="status">
            <LoaderCircle aria-hidden size={18} className="spin" />
            <span className="grow">{pick(BUSY[busy])}</span>
            <button className="btn small" onClick={d.stop}>
              <CircleStop aria-hidden size={15} />
              {L("Stop", "நிறுத்து")}
            </button>
          </div>
        ) : result?.stop === "done" ? (
          <p className="finished" role="status">
            <CircleCheck aria-hidden size={18} />
            {L("Finished", "முடிந்தது")}
          </p>
        ) : (
          boxes > 0 && (
            <button
              className={"btn wide" + (result ? "" : " main")}
              disabled={!d.person}
              onClick={() => void d.fillAll()}
            >
              <SquarePen aria-hidden size={17} />
              {d.person
                ? result
                  ? L("Fill again", "மீண்டும் நிரப்பு")
                  : L("Fill this form", "இந்தப் படிவத்தை நிரப்பு")
                : L(
                    "Choose a customer first",
                    "முதலில் வாடிக்கையாளரைத் தேர்வு செய்யவும்",
                  )}
            </button>
          )
        )}
      </section>
      {result && !active && result.stop !== "done" && (
        <>
          {result.stop === "stuck" && (
            <div className="notice bad" role="alert">
              <CircleAlert aria-hidden size={18} />
              <p className="grow">
                {L("The portal did not go on.", "போர்டல் அடுத்த பக்கம் செல்லவில்லை.")}
                {page?.problems.map((p) => (
                  <span key={p} className="quote">
                    {p}
                  </span>
                ))}
              </p>
            </div>
          )}
          {(yours.length > 0 || result.stop === "submit") && (
            <section className="card turn">
              <h2>{L("Your turn", "உங்கள் முறை")}</h2>
              <ul>
                {yours.map((r) => (
                  <li key={r.box.id}>
                    <button onClick={() => void d.showBox(r.box.id)}>
                      {pick(YOURS[r.box.yours!])}
                    </button>
                  </li>
                ))}
                {submit && (
                  <li>
                    <button onClick={() => void d.showBox(submit.id)}>
                      {L(
                        `Check the form, then press “${submit.mark.label}”`,
                        `படிவத்தைச் சரிபார்த்து “${submit.mark.label}” அழுத்தவும்`,
                      )}
                    </button>
                  </li>
                )}
              </ul>
            </section>
          )}
        </>
      )}
      <FormRows d={d} />
      {d.person && boxes > 0 && !active && <PutHere d={d} />}
    </>
  );
}

/** For portals nobody can match: click a box there, then a detail here. */
function PutHere({ d }: { d: Desk }) {
  const { L, person, lang } = d;
  const list = Object.entries(person!.fields).filter(([, v]) => v);
  return (
    <details className="card">
      <summary>
        {L("Put one detail in a box", "ஒரு விவரத்தை மட்டும் எழுது")}{" "}
        <InfoBox label={L("More information", "மேலும் விவரம்")}>
          {L(
            "Click a box on the portal, then choose the detail here.",
            "போர்டலில் ஒரு கட்டத்தைச் சொடுக்கி, இங்கே விவரத்தைத் தேர்வு செய்யவும்.",
          )}
        </InfoBox>
      </summary>
      <ul className="details-list">
        {list.map(([key, value]) => (
          <li key={key}>
            <button onClick={() => void d.putHere(key)}>
              <span>{detailName(key, lang)}</span>
              <strong>
                {d.prefs.hide && isHidden(key) ? masked(value) : value}
              </strong>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Ask({ d }: { d: Desk }) {
  const { L } = d;
  const [text, setText] = useState("");
  const mic = useMic(
    (t) => void d.ask(t, true),
    (code) => {
      if (code === "mic")
        void chrome.tabs.create({
          url: chrome.runtime.getURL("panel.html?mic=1"),
        });
      else d.setWords({ text: ERROR[code] ?? ERROR.unavailable, tone: "bad" });
    },
  );
  const send = () => {
    const said = text.trim();
    if (!said || d.asking) return;
    setText("");
    void d.ask(said, false);
  };
  if (d.run)
    return (
      <footer>
        <div className="row tight">
          <button className="btn grow" onClick={d.pauseRun}>
            <Pause aria-hidden size={16} />
            {L("Pause", "இடைநிறுத்து")}
          </button>
          <button className="btn danger grow" onClick={d.stop}>
            <CircleStop aria-hidden size={16} />
            {L("Stop", "நிறுத்து")}
          </button>
        </div>
      </footer>
    );
  return (
    <footer>
      {(d.asking || d.heard) && (
        <p className="heard">
          {d.asking && <LoaderCircle aria-hidden size={14} className="spin" />}
          {d.heard}
        </p>
      )}
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          aria-label={L(
            "Tell the agent what to do",
            "என்ன செய்ய வேண்டும் எனச் சொல்லவும்",
          )}
          placeholder={L("Fill this for Lakshmi", "லட்சுமிக்கு இதை நிரப்பு")}
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {d.ai && !text && (
          <button
            type="button"
            className={
              "btn icon" + (mic.state === "recording" ? " recording" : "")
            }
            disabled={mic.state === "sending"}
            aria-label={
              mic.state === "recording"
                ? L("Stop and send", "நிறுத்தி அனுப்பு")
                : L("Speak", "பேசவும்")
            }
            onClick={() =>
              mic.state === "recording" ? mic.stop() : void mic.start()
            }
          >
            {mic.state === "sending" ? (
              <LoaderCircle aria-hidden size={18} className="spin" />
            ) : mic.state === "recording" ? (
              <Check aria-hidden size={18} />
            ) : (
              <Mic aria-hidden size={18} />
            )}
          </button>
        )}
        {(text || !d.ai) && (
          <button
            className="btn main icon"
            aria-label={L("Send", "அனுப்பு")}
            disabled={!text.trim() || d.asking}
          >
            <SendHorizontal aria-hidden size={18} />
          </button>
        )}
      </form>
    </footer>
  );
}
