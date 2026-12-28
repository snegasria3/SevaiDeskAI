import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  LoaderCircle,
  Square,
  TriangleAlert,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Source } from "../lib/api";
import type { Message, Run } from "../lib/case";
import { ERROR, LANGUAGE, TOOL } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Brief } from "./Brief";
import { CustomerLine } from "./CustomerLine";
import { JobCard } from "./JobCard";
import { Kolam } from "./Kolam";
import { NextCard } from "./NextCard";
import { PaperCard } from "./Papers";
import { RegisterCard } from "./RegisterCard";

/** What the agent did for one message. Open while it works, one line when it is done. */
function RunCard({ run }: { run: Run }) {
  const { L, lang, job } = useWorkspace();
  const live = run.state === "working";
  const [open, setOpen] = useState<boolean | null>(null);
  const docs = run.steps.flatMap(
    (s) => job.docs.find((d) => d.id === s.docId) ?? [],
  );
  const lines = run.steps.filter((s) => !s.docId);
  if (!live && !run.steps.length) return null;
  // The papers are the result, so they stay in view. The steps fold away.
  const shown = open ?? (live || docs.length > 0);
  const seconds = Math.max(1, Math.round(run.ms / 1000));
  const title = {
    working: L("Working…", "செய்கிறது…"),
    done: docs.length
      ? L(
          `Checked ${docs.length} ${docs.length === 1 ? "paper" : "papers"} in ${seconds} s`,
          `${docs.length} ஆவணங்கள் ${seconds} விநாடியில் சரிபார்க்கப்பட்டன`,
        )
      : L(`Done in ${seconds} s`, `${seconds} விநாடியில் முடிந்தது`),
    stopped: L("Stopped", "நிறுத்தப்பட்டது"),
    failed: L("Could not finish", "முடிக்க இயலவில்லை"),
  }[run.state];
  return (
    <section className={"run " + run.state} aria-label={title}>
      <button
        className="run-head"
        aria-expanded={shown}
        disabled={!run.steps.length}
        onClick={() => setOpen(!shown)}
      >
        {live ? (
          <LoaderCircle aria-hidden size={16} className="spin" />
        ) : run.state === "done" ? (
          <Check aria-hidden size={16} />
        ) : (
          <TriangleAlert aria-hidden size={16} />
        )}
        <span>{title}</span>
        {run.steps.length > 0 && (
          <ChevronDown aria-hidden size={16} className="turn-arrow" />
        )}
      </button>
      {shown && run.steps.length > 0 && (
        <div className="run-body">
          {docs.length > 0 && (
            <div className="papers-grid">
              {docs.map((d) => (
                <PaperCard key={d.id} doc={d} />
              ))}
            </div>
          )}
          {lines.length > 0 && (
            <ol>
              {lines.map((s) => (
                <li key={s.id} className={s.status}>
                  {s.status === "running" ? (
                    <LoaderCircle aria-hidden size={14} className="spin" />
                  ) : s.status === "done" ? (
                    <Check aria-hidden size={14} />
                  ) : (
                    <TriangleAlert aria-hidden size={14} />
                  )}
                  <span>{s.text ?? TOOL[s.tool]?.[lang] ?? s.tool}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}

function CustomerNote({
  message: m,
}: {
  message: Extract<Message, { who: "note" }>;
}) {
  const { L, lang } = useWorkspace();
  const [copied, setCopied] = useState(false);
  return (
    <section className="note">
      <header>
        <strong>
          {L("For the customer", "வாடிக்கையாளருக்கு")} ·{" "}
          {LANGUAGE[m.language]?.[lang]}
        </strong>
        <button
          className="btn quiet small"
          onClick={() =>
            navigator.clipboard.writeText(m.text).then(
              () => setCopied(true),
              () => undefined,
            )
          }
        >
          <Copy aria-hidden size={15} />
          {copied ? L("Copied", "நகலெடுத்தது") : L("Copy", "நகலெடு")}
        </button>
      </header>
      <p lang={m.language}>{m.text}</p>
    </section>
  );
}

function Reply({
  text,
  sources = [],
  last,
}: {
  text: string;
  sources?: Source[];
  last: boolean;
}) {
  const { L, ai, voice, say, hush } = useWorkspace();
  const speaking = last && voice === "speaking";
  const [copied, setCopied] = useState(false);
  return (
    <div className="turn">
      <p className="say ai">{text}</p>
      {sources.length > 0 && (
        <div className="sources">
          <span>{L("Sources", "ஆதாரங்கள்")}</span>
          {sources.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
              {s.title}
              {s.checked && (
                <span>{s.checked.split("-").reverse().join("-")}</span>
              )}
              <ExternalLink aria-hidden size={13} />
            </a>
          ))}
        </div>
      )}
      <div className="turn-actions">
        <button
          className="btn quiet icon small"
          aria-label={copied ? L("Copied", "நகலெடுத்தது") : L("Copy", "நகலெடு")}
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => undefined,
            )
          }
        >
          {copied ? (
            <Check aria-hidden size={15} />
          ) : (
            <Copy aria-hidden size={15} />
          )}
        </button>
        {ai === "live" && last && (
          <button
            className="btn quiet icon small"
            aria-label={
              speaking
                ? L("Stop speaking", "பேசுவதை நிறுத்து")
                : L("Say it aloud", "சத்தமாகச் சொல்")
            }
            onClick={() => (speaking ? hush() : void say(text))}
          >
            {voice === "loading" ? (
              <LoaderCircle aria-hidden size={15} className="spin" />
            ) : speaking ? (
              <Square aria-hidden size={13} />
            ) : (
              <Volume2 aria-hidden size={15} />
            )}
          </button>
        )}
      </div>
    </div>
  );
}

/** Files as they were sent: a preview, the name, and what became of them. */
function Sent({
  docs = [],
  names = [],
  given = [],
}: {
  docs?: string[];
  names?: string[];
  /** Files that went to a photo or PDF job. */
  given?: string[];
}) {
  const { L, job, kindName } = useWorkspace();
  return (
    <span className="sent">
      {docs.map((id, i) => {
        const d = job.docs.find((x) => x.id === id);
        return (
          <span key={id} className="file">
            {d?.thumb ? (
              <img src={d.thumb} alt="" />
            ) : (
              <FileText aria-hidden size={20} />
            )}
            <span>
              <strong>{d?.name ?? names[i] ?? L("Paper", "ஆவணம்")}</strong>
              <span>
                {!d
                  ? job.service
                    ? L("Replaced or removed", "மாற்றப்பட்டது / நீக்கப்பட்டது")
                    : L("Given to the job", "வேலைக்குத் தரப்பட்டது")
                  : d.kind
                    ? kindName(d.kind)
                    : d.mime === "application/pdf"
                      ? "PDF"
                      : L("Picture", "படம்")}
              </span>
            </span>
          </span>
        );
      })}
      {given.map((name, i) => (
        <span key={"g" + i} className="file">
          <FileText aria-hidden size={20} />
          <span>
            <strong>{name}</strong>
          </span>
        </span>
      ))}
    </span>
  );
}

/** The conversation, ending with whatever the agent needs now. */
export function Thread({ children }: { children?: ReactNode }) {
  const { L, lang, messages, runs, job, openJob, voiceError, thinking } =
    useWorkspace();
  const end = useRef<HTMLDivElement>(null);
  const last = messages.findLastIndex((m) => m.who === "ai");
  const run = runs.at(-1);
  const newest = messages.at(-1)?.who;
  useEffect(() => {
    const box = end.current?.parentElement;
    if (!box) return;
    box.scrollTop = box.scrollHeight;
    // Long notes are read from their first line, not from their last.
    const start =
      newest === "brief"
        ? [...box.querySelectorAll(".brief")].at(-1)
        : newest === "job"
          ? [...box.querySelectorAll(".job")].at(-1)
          : box.querySelector(".next");
    if (!start) return;
    // A checklist is read together with the reply that opened it.
    const reply = start.previousElementSibling;
    const above =
      (reply?.matches(".turn") ? reply : start).getBoundingClientRect().top -
      box.getBoundingClientRect().top;
    if (above < 0) box.scrollTop += above - 16;
  }, [
    messages.length,
    newest,
    run?.steps.length,
    run?.state,
    thinking,
    job.later.length,
  ]);
  const show = (m: Message, i: number) => {
    switch (m.who) {
      case "you":
        return (
          <div key={i} className="you">
            {(m.docs || m.given?.length) && (
              <Sent docs={m.docs} names={m.names} given={m.given} />
            )}
            {m.text && <p className="say you">{m.text}</p>}
          </div>
        );
      case "run": {
        const r = runs.find((x) => x.id === m.run);
        return r && <RunCard key={i} run={r} />;
      }
      case "problem":
        return (
          <p key={i} className="problem">
            <TriangleAlert aria-hidden size={15} />
            <span>{m.text}</span>
          </p>
        );
      case "customer":
        return <CustomerLine key={i} message={m} />;
      case "job":
        return <JobCard key={m.id} message={m} />;
      case "register":
        return <RegisterCard key={i} shelf={m.shelf} />;
      case "note":
        return <CustomerNote key={i} message={m} />;
      case "brief":
        return (
          job.service?.id === m.service && (
            <Brief key={i} service={job.service} />
          )
        );
      case "ai":
        return (
          <Reply key={i} text={m.text} sources={m.sources} last={i === last} />
        );
    }
  };
  // Everything the agent does between two messages of the operator is one turn.
  const turns: { who: "you" | "ai"; from: number; to: number }[] = [];
  messages.forEach((m, i) => {
    const who = m.who === "you" ? "you" : "ai";
    const now = turns.at(-1);
    if (now?.who === who) now.to = i + 1;
    else turns.push({ who, from: i, to: i + 1 });
  });
  if (turns.at(-1)?.who !== "ai")
    turns.push({ who: "ai", from: messages.length, to: messages.length });
  return (
    <div className="log" role="log" aria-live="polite" tabIndex={0}>
      {turns.map(({ who, from, to }, n) => {
        const items = messages.slice(from, to).map((m, k) => show(m, from + k));
        if (who === "you") return items;
        return (
          <section key={"t" + from} className="agent-turn">
            <span
              className={
                "avatar" + (thinking && n === turns.length - 1 ? " busy" : "")
              }
              aria-hidden
            >
              <Kolam n={2} />
            </span>
            <div>
              <h2 className="by">SevaiDesk AI</h2>
              {items}
              {n === turns.length - 1 && (
                <>
                  {children}
                  {/* One thing at a time: a photo or PDF job comes before the application. */}
                  {!openJob && <NextCard />}
                </>
              )}
            </div>
          </section>
        );
      })}
      {voiceError && (
        <p className="error" role="alert">
          {voiceError === "server"
            ? L(
                "The reply could not be read aloud.",
                "பதிலைச் சத்தமாகப் படிக்க இயலவில்லை.",
              )
            : ERROR[voiceError][lang]}
        </p>
      )}
      <div ref={end} />
    </div>
  );
}
