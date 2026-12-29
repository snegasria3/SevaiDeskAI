import {
  ArrowLeft,
  Check,
  ChevronsUpDown,
  CircleStop,
  ExternalLink,
  LayoutList,
  ListVideo,
  LoaderCircle,
  Mic,
  Pause,
  SendHorizontal,
  Settings2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { matchesText } from "../src/lib/customers";
import { masked } from "../src/lib/details";
import { useMic } from "../src/lib/useMic";
import { ERROR } from "../src/lib/words";
import { AllBoxes, NeedsYou } from "./FormRows";
import { Jobs } from "./JobsTab";
import { Preferences } from "./Preferences";
import { Talk } from "./Talk";
import { useDesk, type Desk } from "./useDesk";

export function Panel() {
  const d = useDesk();
  const { L } = d;
  const [tab, setTab] = useState<"talk" | "boxes" | "jobs" | "settings">(
    "talk",
  );
  const running = Boolean(d.run);
  // A running job shows in the talk, and what came of it is said there.
  useEffect(() => {
    if (running) setTab("talk");
  }, [running]);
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
  const working = running || Boolean(d.recording);
  const views = [
    ["boxes", LayoutList, L("Boxes of this form", "படிவத்தின் கட்டங்கள்")],
    ["jobs", ListVideo, L("Jobs", "பணிகள்")],
    ["settings", Settings2, L("Settings", "அமைப்புகள்")],
  ] as const;
  return (
    <div className="desk">
      <header>
        {tab === "talk" ? (
          <>
            <Customer d={d} locked={working} />
            {views.map(([id, Icon, name]) => (
              <button
                key={id}
                className="btn icon quiet"
                aria-label={name}
                title={name}
                disabled={id === "boxes" && !(d.person && d.rows.length)}
                onClick={() => setTab(id)}
              >
                <Icon aria-hidden size={19} />
              </button>
            ))}
          </>
        ) : (
          <>
            <button
              className="btn icon quiet"
              aria-label={L("Back", "பின்")}
              onClick={() => setTab("talk")}
            >
              <ArrowLeft aria-hidden size={19} />
            </button>
            <h1 className="grow">{views.find(([id]) => id === tab)![2]}</h1>
          </>
        )}
      </header>
      <main>
        {tab === "talk" && (running ? <Jobs d={d} /> : <Talk d={d} />)}
        {tab === "boxes" && <Boxes d={d} />}
        {tab === "jobs" && <Jobs d={d} />}
        {tab === "settings" && <Preferences d={d} />}
      </main>
      <Ask d={d} onSend={() => setTab("talk")} />
    </div>
  );
}

/** The form as a list, for whoever wants to fill or correct it by hand. */
function Boxes({ d }: { d: Desk }) {
  const { L } = d;
  if (!d.person || !d.rows.length)
    return <p className="hint">{L("No form here", "இங்கு படிவம் இல்லை")}</p>;
  return (
    <>
      <NeedsYou d={d} />
      <AllBoxes d={d} />
    </>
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

function Ask({ d, onSend }: { d: Desk; onSend: () => void }) {
  const { L } = d;
  const [text, setText] = useState("");
  const mic = useMic(
    (t) => {
      onSend();
      void d.ask(t, true);
    },
    (code) => {
      if (code === "mic")
        void chrome.tabs.create({
          url: chrome.runtime.getURL("panel.html?mic=1"),
        });
      else {
        const { en, ta } = ERROR[code] ?? ERROR.unavailable;
        d.say(en, ta, "bad");
      }
    },
    d.link?.spoken ?? "ta",
  );
  const send = () => {
    const said = text.trim();
    if (!said || d.asking) return;
    setText("");
    onSend();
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
            d.wanted?.box.mark.label ||
            (d.money ? "₹" : L("Tell me what to do", "என்ன செய்யட்டும்?"))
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
