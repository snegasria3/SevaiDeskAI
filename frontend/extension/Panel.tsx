import {
  ArrowLeft,
  Check,
  ChevronsUpDown,
  CircleAlert,
  CircleCheck,
  CircleStop,
  ExternalLink,
  ListVideo,
  LoaderCircle,
  Mic,
  Pause,
  RefreshCw,
  SendHorizontal,
  Settings2,
  SquarePen,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { matchesText } from "../src/lib/customers";
import { masked } from "../src/lib/details";
import { useMic } from "../src/lib/useMic";
import { ERROR } from "../src/lib/words";
import { rowValue } from "./matching";
import { AllBoxes, NeedsYou } from "./FormRows";
import { Jobs } from "./JobsTab";
import { Preferences } from "./Preferences";
import { YourTurn } from "./Turn";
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
        {tab === "fill" ? (
          <>
            <Customer d={d} locked={working} />
            <button
              className="btn icon quiet"
              aria-label={L("Jobs", "பணிகள்")}
              title={L("Jobs", "பணிகள்")}
              onClick={() => setTab("jobs")}
            >
              <ListVideo aria-hidden size={19} />
            </button>
            <button
              className="btn icon quiet"
              aria-label={L("Settings", "அமைப்புகள்")}
              title={L("Settings", "அமைப்புகள்")}
              onClick={() => setTab("settings")}
            >
              <Settings2 aria-hidden size={19} />
            </button>
          </>
        ) : (
          <>
            <button
              className="btn icon quiet"
              aria-label={L("Back", "பின்")}
              onClick={() => setTab("fill")}
            >
              <ArrowLeft aria-hidden size={19} />
            </button>
            <h1 className="grow">
              {tab === "jobs" ? L("Jobs", "பணிகள்") : L("Settings", "அமைப்புகள்")}
            </h1>
          </>
        )}
      </header>
      <main>
        {tab === "fill" && !d.run && <FillTab d={d} />}
        {(tab === "jobs" || (tab === "fill" && d.run)) && <Jobs d={d} />}
        {tab === "settings" && <Preferences d={d} />}
        <Talk d={d} />
      </main>
      <Ask d={d} />
    </div>
  );
}

/** The last request and the answer to it. */
function Talk({ d }: { d: Desk }) {
  const { L } = d;
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (d.heard || d.words) end.current?.scrollIntoView({ block: "nearest" });
  }, [d.heard, d.words]);
  const asks = d.asking ? null : d.wanted;
  if (!d.heard && !d.words && !d.asking && !asks) return null;
  return (
    <div className="talk" ref={end}>
      {d.heard && <p className="bubble mine">{d.heard}</p>}
      {d.words ? (
        <div
          className={"bubble " + d.words.tone}
          role={d.words.tone ? "alert" : "status"}
        >
          <p className="grow">{d.words.text[d.lang]}</p>
          <button
            className="plain"
            aria-label={L("Close", "மூடு")}
            onClick={d.clearTalk}
          >
            <X aria-hidden size={15} />
          </button>
        </div>
      ) : (
        d.asking && (
          <p className="bubble" role="status">
            <LoaderCircle aria-hidden size={16} className="spin" />
            {L("Working on it", "செய்கிறேன்")}
          </p>
        )
      )}
      {asks && (
        <p className="bubble" role="status">
          {L(
            `What shall I write for “${asks.box.mark.label || asks.box.mark.hint}”? Say it or type it.`,
            `“${asks.box.mark.label || asks.box.mark.hint}” கட்டத்தில் என்ன எழுத வேண்டும்? சொல்லவும் அல்லது எழுதவும்.`,
          )}
        </p>
      )}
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
      <button
        className="who"
        aria-label={L("Change customer", "வாடிக்கையாளரை மாற்று")}
        disabled={locked || Boolean(d.busy && d.busy !== "waiting")}
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        <span className="face" aria-hidden>
          {[...(person.fields.name ?? "")][0]}
        </span>
        <span className="two">
          <strong>{person.fields.name}</strong>
          <span>
            {d.prefs.hide && person.fields.mobile
              ? masked(person.fields.mobile)
              : person.fields.mobile || person.fields.village}
          </span>
        </span>
        <ChevronsUpDown aria-hidden size={16} />
      </button>
    );
  return (
    <div className="picker">
      <input
        type="search"
        autoFocus={open}
        aria-label={L("Search customers", "வாடிக்கையாளரைத் தேடு")}
        placeholder={L("Name or mobile", "பெயர் அல்லது கைபேசி")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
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
function FillTab({ d }: { d: Desk }) {
  const { L, busy, page, result, rows, person } = d;
  if (d.leave)
    return (
      <section className="card">
        <h2>{L("Allow this site?", "இந்தத் தளத்தை அனுமதிக்கவா?")}</h2>
        <p className="hint">{new URL(d.leave.replace("/*", "")).hostname}</p>
        <button className="btn main wide" onClick={() => void d.allow()}>
          {L("Allow", "அனுமதி")}
        </button>
      </section>
    );
  const active = busy && busy !== "waiting";
  const boxes = rows.filter((r) => r.state !== "yours");
  const filled = rows.filter((r) => r.state === "filled").length;
  const known = boxes.filter((r) => rowValue(r, person)).length;
  const first = person?.fields.name?.split(" ")[0] ?? "";
  return (
    <>
      <section className="card">
        <div className="title">
          <h2>{page?.title || L("No form here", "இங்கு படிவம் இல்லை")}</h2>
          <button
            className="plain"
            aria-label={L("Look again", "மீண்டும் பார்")}
            disabled={Boolean(active)}
            onClick={() => void d.peek(true)}
          >
            <RefreshCw aria-hidden size={16} />
          </button>
        </div>
        {active ? (
          <div className="working" role="status">
            <LoaderCircle aria-hidden size={18} className="spin" />
            <span className="grow">{L(BUSY[busy][0], BUSY[busy][1])}</span>
            <button className="btn small" onClick={d.stop}>
              <CircleStop aria-hidden size={15} />
              {L("Stop", "நிறுத்து")}
            </button>
          </div>
        ) : result?.stop === "done" ? (
          <p className="finished" role="status">
            <CircleCheck aria-hidden size={18} />
            {d.receipt
              ? L(`Accepted. Number ${d.receipt}`, `ஏற்கப்பட்டது. எண் ${d.receipt}`)
              : L("Finished", "முடிந்தது")}
          </p>
        ) : !boxes.length ? (
          !result && (
            <p className="hint">
              {L(
                "Open the application on the portal.",
                "போர்டலில் விண்ணப்பத்தைத் திறக்கவும்.",
              )}
            </p>
          )
        ) : result ? (
          <>
            <progress
              value={filled}
              max={boxes.length}
              aria-label={L("Filled", "நிரம்பியவை")}
            />
            <div className="title">
              <span className="hint">
                {L(
                  `${filled} of ${boxes.length} boxes filled and checked`,
                  `${boxes.length} கட்டங்களில் ${filled} நிரப்பிச் சரிபார்த்தேன்`,
                )}
              </span>
              <button
                className="btn small quiet"
                onClick={() => void d.fillAll()}
              >
                {L("Fill again", "மீண்டும் நிரப்பு")}
              </button>
            </div>
          </>
        ) : person ? (
          <>
            <p className="hint">
              {L(
                `I have ${known} of ${boxes.length} details for ${first}.`,
                `${first}: ${boxes.length} விவரங்களில் ${known} உள்ளன.`,
              )}
            </p>
            <button className="btn main wide" onClick={() => void d.fillAll()}>
              <SquarePen aria-hidden size={17} />
              {L("Fill this form", "இந்தப் படிவத்தை நிரப்பு")}
            </button>
          </>
        ) : (
          <p className="hint">
            {L(
              "Choose a customer first.",
              "முதலில் வாடிக்கையாளரைத் தேர்வு செய்யவும்.",
            )}
          </p>
        )}
      </section>
      {result?.stop === "stuck" && !active && (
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
      <NeedsYou d={d} />
      {!active && <YourTurn d={d} />}
      {person && boxes.length > 0 && !active && <AllBoxes d={d} />}
    </>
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
          placeholder={
            d.wanted
              ? d.wanted.box.mark.label
              : L("Change mobile to 90…", "கைபேசி எண் 90…")
          }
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
