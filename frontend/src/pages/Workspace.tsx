import {
  FileUp,
  GraduationCap,
  HandCoins,
  IdCard,
  IndianRupee,
  Landmark,
  ScrollText,
  Users,
  Vote,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type DragEvent, type ReactNode } from "react";
import { Link } from "../App";
import { AccessCode } from "../components/Ask";
import { Composer } from "../components/Composer";
import { PaperCard } from "../components/Papers";
import { coverageText, ServiceRow } from "../components/ServiceRow";
import { Thread } from "../components/Thread";
import { api } from "../lib/api";
import type { ServiceSummary } from "../lib/types";
import { errorCode, go, useWorkspace } from "../lib/workspace";
import { ERROR } from "../lib/words";
import { CaseFile } from "./Prepare";

const COMMON: [string, LucideIcon][] = [
  ["income", IndianRupee],
  ["community", Users],
  ["nativity", Landmark],
  ["first-graduate", GraduationCap],
  ["old-age", HandCoins],
  ["duplicate-sslc", ScrollText],
  ["pan-new", IdCard],
  ["voter-registration", Vote],
];

/** Papers can be dropped anywhere on the workspace. */
function DropArea({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const { L, take, thinking } = useWorkspace();
  const [over, setOver] = useState(false);
  const files = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  return (
    <div
      className={className}
      onDragOver={(e) => {
        if (!files(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        if (!files(e)) return;
        e.preventDefault();
        setOver(false);
        if (!thinking) void take([...e.dataTransfer.files]);
      }}
    >
      {children}
      {over && (
        <div className="drop-over" aria-hidden>
          <FileUp size={34} />
          <strong>{L("Drop the papers here", "ஆவணங்களை இங்கே விடவும்")}</strong>
        </div>
      )}
    </div>
  );
}

function AiState() {
  const { L, lang, ai } = useWorkspace();
  if (ai === "live") return null;
  if (ai === "locked") return <AccessCode />;
  return (
    <p className="hint ai-state">
      {ERROR[ai === "budget" ? "ai_budget" : "ai_off"][lang]}{" "}
      <Link to="/settings">
        {L("Add a Sarvam API key", "Sarvam API விசையைச் சேர்")}
      </Link>
    </p>
  );
}

export function Workspace() {
  const {
    L,
    lang,
    ai,
    job,
    ask,
    take,
    thinking,
    messages,
    catalogue,
    openService,
    setToolTarget,
    openConflicts,
    pane,
    setPane,
  } = useWorkspace();
  const [found, setFound] = useState<ServiceSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { service, docs } = job;
  useEffect(() => setFound(null), [service?.id]);

  async function keywords(text: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await api.search(text);
      if (result.services.length === 1 && !result.tool)
        await openService(result.services[0].id);
      else if (result.tool && !result.services.length) {
        setToolTarget(result.tool.target_kb ?? null);
        go("/tools/" + result.tool.tool);
      } else setFound(result.services);
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  }
  async function send(text: string, files: File[]) {
    setFound(null);
    if (files.length) return take(files, text);
    // If AI cannot answer, plain search still gives the operator a way forward.
    if (ai !== "live" || (await ask(text))) await keywords(text);
  }
  async function sample() {
    setBusy(true);
    try {
      const { sampleCase } = await import("../lib/samples");
      const files = await sampleCase(ai === "live");
      await openService("income");
      setBusy(false);
      await take(
        files,
        L(
          "Income certificate. Father gets a salary, no land, no business.",
          "வருமானச் சான்றிதழ். அப்பா சம்பளம் வாங்குறார், நிலம் இல்லை, தொழில் இல்லை.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  const results = found && (
    <div className="results" role="status">
      {found.length ? (
        <>
          <h2>{L("Which one do you mean?", "இவற்றில் எது?")}</h2>
          <ul className="service-list">
            {found.map((s) => (
              <ServiceRow key={s.id} s={s} />
            ))}
          </ul>
        </>
      ) : (
        <p>
          {L("Nothing matched. ", "பொருத்தமான சேவை இல்லை. ")}
          <Link to="/services/official">
            {L(
              "Search the full official e-Sevai list",
              "முழு அதிகாரப்பூர்வ இ-சேவை பட்டியலில் தேடவும்",
            )}
          </Link>
        </p>
      )}
    </div>
  );
  const failure = error && (
    <p className="error" role="alert">
      {ERROR[error][lang]}
    </p>
  );

  if (!service && !docs.length && !messages.length)
    return (
      <DropArea className="start">
        <h1>
          {L("What does the customer need?", "வாடிக்கையாளருக்கு என்ன வேண்டும்?")}
        </h1>
        <p className="lead">
          {L(
            "Say it, type it, or drop photos of the papers. The agent crops, reads and checks them.",
            "சொல்லுங்கள், எழுதுங்கள், அல்லது ஆவணப் படங்களை விடுங்கள். முகவர் வெட்டி, படித்து, சரிபார்க்கும்.",
          )}
        </p>
        <Composer
          busy={busy || thinking}
          onSend={(t, f) => void send(t, f)}
          placeholder={L(
            "Income certificate, father gets a salary",
            "வருமானச் சான்றிதழ், அப்பா சம்பளம் வாங்குறார்",
          )}
        />
        <AiState />
        {failure}
        {results}
        <section aria-labelledby="common">
          <div className="section-head">
            <h2 id="common">{L("Often needed", "அடிக்கடி தேவைப்படுபவை")}</h2>
            <button
              className="btn"
              disabled={busy}
              onClick={() => void sample()}
            >
              {L("Try a sample case", "மாதிரிப் பணியை முயல்க")}
            </button>
          </div>
          <ul className="cards">
            {COMMON.flatMap(([id, Icon]) => {
              const s = catalogue.find((x) => x.id === id);
              return s ? (
                <li key={id}>
                  <button
                    className="card service"
                    onClick={() =>
                      openService(s.id).catch((e) => setError(errorCode(e)))
                    }
                  >
                    <Icon aria-hidden size={22} />
                    <strong>{L(s.label_en, s.label_ta)}</strong>
                    <span>{s.official_code ?? coverageText(s, L)}</span>
                  </button>
                </li>
              ) : (
                []
              );
            })}
          </ul>
        </section>
      </DropArea>
    );

  const file = Boolean(service || docs.length);
  return (
    <DropArea className={"desk" + (file ? " split" : "")}>
      {file && (
        <div className="panes" role="group" aria-label={L("View", "காட்சி")}>
          <button
            aria-pressed={pane === "agent"}
            onClick={() => setPane("agent")}
          >
            {L("Agent", "முகவர்")}
          </button>
          <button
            aria-pressed={pane === "case"}
            onClick={() => setPane("case")}
          >
            {L("Case file", "பணிக் கோப்பு")}
            {openConflicts.length > 0 && (
              <span className="count">{openConflicts.length}</span>
            )}
          </button>
        </div>
      )}
      <section
        className={"thread" + (file && pane !== "agent" ? " away" : "")}
        aria-label={L("Agent", "முகவர்")}
      >
        {messages.length ? (
          <Thread />
        ) : (
          <div className="log empty-log">
            <p>
              {ai === "live"
                ? L(
                    "Drop all the papers together. I will sort, crop and check them, and tell you what is missing.",
                    "எல்லா ஆவணங்களையும் ஒன்றாக விடுங்கள். வகைப்படுத்தி, வெட்டி, சரிபார்த்து, எது இல்லை என்று சொல்வேன்.",
                  )
                : L(
                    "Drop the papers here. They are cleaned on this computer. Turn on AI to have them read and compared.",
                    "ஆவணங்களை இங்கே விடுங்கள். இந்தக் கணினியிலேயே சீராக்கப்படும். படித்து ஒப்பிட AI-ஐ இயக்கவும்.",
                  )}
            </p>
          </div>
        )}
        {failure}
        {results}
        <AiState />
        <Composer
          busy={busy || thinking}
          onSend={(t, f) => void send(t, f)}
          placeholder={L("What is still missing?", "இன்னும் என்ன தேவை?")}
        />
      </section>
      {file && (
        <section
          className={"case" + (pane !== "case" ? " away" : "")}
          aria-label={L("Case file", "பணிக் கோப்பு")}
        >
          {service ? (
            <CaseFile service={service} />
          ) : (
            <div className="stack">
              <h1>{L("Papers", "ஆவணங்கள்")}</h1>
              <p className="lead">
                {L(
                  "Tell the agent which application these are for.",
                  "இவை எந்த விண்ணப்பத்திற்கு என்று முகவரிடம் சொல்லுங்கள்.",
                )}{" "}
                <Link to="/services">
                  {L("Or choose a service", "அல்லது சேவையைத் தேர்வு செய்")}
                </Link>
              </p>
              <div className="papers-grid">
                {docs.map((d) => (
                  <PaperCard key={d.id} doc={d} />
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </DropArea>
  );
}
