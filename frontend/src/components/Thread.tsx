import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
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
import { NextCard } from "./NextCard";
import { PaperCard } from "./Papers";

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
  const shown = open ?? live;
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
  return (
    <div className="turn">
      <div>
        <p className="say ai">{text}</p>
        {sources.length > 0 && (
          <p className="sources">
            {L("Source:", "ஆதாரம்:")}{" "}
            {sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
                {s.title}
                <ExternalLink aria-hidden size={13} />
              </a>
            ))}
          </p>
        )}
      </div>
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
  );
}

/** The conversation, ending with whatever the agent needs now. */
export function Thread({ children }: { children?: ReactNode }) {
  const { lang, messages, runs, job, voiceError, thinking } = useWorkspace();
  const end = useRef<HTMLDivElement>(null);
  const last = messages.findLastIndex((m) => m.who === "ai");
  const run = runs.at(-1);
  useEffect(() => {
    const box = end.current?.parentElement;
    if (!box) return;
    box.scrollTop = box.scrollHeight;
    // Long notes are read from their first line, not from their last.
    const next = box.querySelector(".next");
    if (next && next.clientHeight > box.clientHeight)
      box.scrollTop +=
        next.getBoundingClientRect().top - box.getBoundingClientRect().top;
  }, [
    messages.length,
    run?.steps.length,
    run?.state,
    thinking,
    job.later.length,
  ]);
  const show = (m: Message, i: number) => {
    switch (m.who) {
      case "you":
        return (
          <div key={i} className="say you">
            {m.text}
            {m.docs && (
              <span className="sent">
                {m.docs.map((id) => {
                  const d = job.docs.find((x) => x.id === id);
                  return (
                    d?.thumb && <img key={id} src={d.thumb} alt={d.name} />
                  );
                })}
              </span>
            )}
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
      case "note":
        return <CustomerNote key={i} message={m} />;
      case "ai":
        return (
          <Reply key={i} text={m.text} sources={m.sources} last={i === last} />
        );
    }
  };
  return (
    <div className="log" role="log" aria-live="polite" tabIndex={0}>
      {messages.map(show)}
      {children}
      <NextCard />
      {voiceError && (
        <p className="error" role="alert">
          {ERROR[voiceError][lang]}
        </p>
      )}
      <div ref={end} />
    </div>
  );
}
