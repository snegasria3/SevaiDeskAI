import {
  Check,
  ChevronDown,
  Copy,
  LoaderCircle,
  PackageCheck,
  Square,
  TriangleAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useWorkspace, type Message, type Run } from "../lib/workspace";
import { ERROR, FIELD, LANGUAGE, ROLE, TOOL } from "../lib/words";
import { usePackage } from "./Package";
import { PaperCard } from "./Papers";

export const seconds = (ms: number) => (ms / 1000).toFixed(1);

function RunCard({ run }: { run: Run }) {
  const { L, lang, job } = useWorkspace();
  const live = run.state === "working" || run.state === "waiting";
  const docs = run.steps.flatMap((s) => {
    const d = s.docId && job.docs.find((x) => x.id === s.docId);
    return d ? [d] : [];
  });
  const cost = run.calls.reduce((n, c) => n + c.inr, 0);
  const lines = run.steps.filter((s) => !s.docId);
  const [open, setOpen] = useState(true);
  const title = {
    working: L("Working on it", "செய்து கொண்டிருக்கிறது"),
    waiting: L("Waiting for you", "உங்களுக்காகக் காத்திருக்கிறது"),
    done: L("Steps taken", "செய்த படிகள்"),
    stopped: L("Stopped", "நிறுத்தப்பட்டது"),
    failed: L("Could not finish", "முடிக்க இயலவில்லை"),
  }[run.state];
  if (!live && !run.steps.length) return null;
  return (
    <section className={"run " + run.state} aria-label={title}>
      <button
        className="run-head"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {live ? (
          <LoaderCircle aria-hidden size={17} className="spin" />
        ) : run.state === "done" ? (
          <Check aria-hidden size={17} />
        ) : (
          <TriangleAlert aria-hidden size={17} />
        )}
        <strong>{title}</strong>
        {!live && (
          <span>
            {seconds(run.ms)} {L("s", "வி")}
            {cost > 0 && ` · ₹${cost.toFixed(2)}`}
          </span>
        )}
        <ChevronDown aria-hidden size={17} className="turn-arrow" />
      </button>
      {open && (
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
                    <LoaderCircle aria-hidden size={15} className="spin" />
                  ) : s.status === "done" ? (
                    <Check aria-hidden size={15} />
                  ) : (
                    <TriangleAlert aria-hidden size={15} />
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

function Consent({
  message: m,
}: {
  message: Extract<Message, { who: "consent" }>;
}) {
  const { L, giveConsent } = useWorkspace();
  if (m.state !== "ask")
    return (
      <p className="act">
        <Check aria-hidden size={15} />
        <span>
          {m.state === "yes"
            ? L(
                "The customer agreed to AI reading",
                "AI வாசிப்பிற்கு வாடிக்கையாளர் சம்மதித்தார்",
              )
            : L(
                "Papers were kept on this computer",
                "ஆவணங்கள் இந்தக் கணினியிலேயே வைக்கப்பட்டன",
              )}
        </span>
      </p>
    );
  return (
    <section className="decide" aria-labelledby="consent-title">
      <h3 id="consent-title">
        {L(
          `Send ${m.count} ${m.count === 1 ? "paper" : "papers"} to Sarvam AI?`,
          `${m.count} ஆவணங்களை Sarvam AI-க்கு அனுப்பவா?`,
        )}
      </h3>
      <p>
        {L(
          "It finds the page, reads names and dates, and compares them. Ask the customer first. Sarvam keeps data as set in your Sarvam account.",
          "பக்கத்தைக் கண்டறிந்து, பெயர், தேதிகளைப் படித்து ஒப்பிடும். முதலில் வாடிக்கையாளரிடம் கேட்கவும். உங்கள் Sarvam கணக்கில் அமைத்தபடி தரவு வைக்கப்படும்.",
        )}
      </p>
      <div className="row">
        <button
          className="btn main"
          autoFocus
          onClick={() => giveConsent(true)}
        >
          {L("Customer agrees", "வாடிக்கையாளர் சம்மதிக்கிறார்")}
        </button>
        <button className="btn" onClick={() => giveConsent(false)}>
          {L("Keep them here", "இங்கேயே வைக்கவும்")}
        </button>
      </div>
    </section>
  );
}

function Differences() {
  const { L, lang, job, openConflicts, setCaseStep, setPane, kindName } =
    useWorkspace();
  if (!openConflicts.length)
    return (
      <p className="act">
        <Check aria-hidden size={15} />
        <span>{L("No open differences", "திறந்த வேறுபாடுகள் எதுவும் இல்லை")}</span>
      </p>
    );
  return (
    <section className="differ" aria-labelledby="differ-title">
      <h3 id="differ-title">
        <TriangleAlert aria-hidden size={18} />
        {L(
          openConflicts.length === 1
            ? "1 difference to check"
            : `${openConflicts.length} differences to check`,
          `சரிபார்க்க ${openConflicts.length} வேறுபாடு`,
        )}
      </h3>
      <ul>
        {openConflicts.slice(0, 4).map((c) => (
          <li key={c.id}>
            <span>
              {FIELD[c.field][lang]} · {ROLE[c.role]?.[lang]}
            </span>
            <dl>
              {c.items.map((i, n) => (
                <div key={n}>
                  <dt>
                    {c.reason === "two_readings"
                      ? n
                        ? L("First reading", "முதல் வாசிப்பு")
                        : L("Second reading", "இரண்டாம் வாசிப்பு")
                      : kindName(
                          job.docs.find((d) => d.id === i.docId)?.kind ?? null,
                        )}
                  </dt>
                  <dd>{i.value}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <button
        className="btn"
        onClick={() => {
          setCaseStep("check");
          setPane("case");
        }}
      >
        {L("Check them", "சரிபார்")}
      </button>
    </section>
  );
}

function PackageCard() {
  const { L, evaluation, openConflicts, setCaseStep, setPane } = useWorkspace();
  const { outputs, save, busy } = usePackage();
  const differences = openConflicts.length;
  return (
    <section className="decide" aria-labelledby="package-title">
      <h3 id="package-title">
        <PackageCheck aria-hidden size={19} />
        {L(
          `Package of ${outputs.length} files`,
          `${outputs.length} கோப்புகளின் தொகுப்பு`,
        )}
      </h3>
      <p>
        {differences > 0
          ? L(
              `${differences} difference(s) are still open. Check them before you apply.`,
              `${differences} வேறுபாடு(கள்) இன்னும் உள்ளன. விண்ணப்பிக்கும் முன் சரிபார்க்கவும்.`,
            )
          : evaluation && evaluation.done < evaluation.total
            ? L(
                `${evaluation.total - evaluation.done} item(s) are still missing.`,
                `இன்னும் ${evaluation.total - evaluation.done} மீதம் உள்ளன.`,
              )
            : L(
                "Everything on the checklist is prepared.",
                "பட்டியலில் உள்ள அனைத்தும் தயார்.",
              )}
      </p>
      <div className="row">
        {differences > 0 && (
          <button
            className="btn main"
            onClick={() => {
              setCaseStep("check");
              setPane("case");
            }}
          >
            {L("Check differences", "வேறுபாடுகளைச் சரிபார்")}
          </button>
        )}
        <button
          className={"btn" + (differences ? "" : " main")}
          disabled={!outputs.length || busy}
          onClick={() => void save()}
        >
          {L("Approve and download", "ஒப்புதல் அளித்துப் பதிவிறக்கு")}
        </button>
      </div>
    </section>
  );
}

function Note({ message: m }: { message: Extract<Message, { who: "note" }> }) {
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

export function Thread() {
  const {
    L,
    lang,
    ai,
    messages,
    runs,
    job,
    voice,
    voiceOn,
    setVoiceOn,
    voiceError,
    say,
    hush,
  } = useWorkspace();
  const end = useRef<HTMLDivElement>(null);
  const last = messages.findLastIndex((m) => m.who === "ai");
  const latestRun = runs.at(-1);
  useEffect(() => {
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length, latestRun?.steps.length, latestRun?.state]);
  return (
    <div className="log" role="log" aria-live="polite" tabIndex={0}>
      {messages.map((m, i) => {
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
            const run = runs.find((r) => r.id === m.run);
            return run && <RunCard key={i} run={run} />;
          }
          case "action":
            return (
              <p key={i} className={"act" + (m.ok === false ? " failed" : "")}>
                {m.ok === false ? (
                  <TriangleAlert aria-hidden size={15} />
                ) : (
                  <Check aria-hidden size={15} />
                )}
                <span>{m.text}</span>
              </p>
            );
          case "consent":
            return <Consent key={i} message={m} />;
          case "differences":
            return <Differences key={i} />;
          case "package":
            return <PackageCard key={i} />;
          case "note":
            return <Note key={i} message={m} />;
          case "ai":
            return (
              <div key={i} className="turn">
                <p className="say ai">{m.text}</p>
                {ai === "live" && (
                  <div className="row tight">
                    <button
                      className="btn quiet icon small"
                      aria-label={
                        i === last && voice === "speaking"
                          ? L("Stop speaking", "பேசுவதை நிறுத்து")
                          : L("Say it again", "மீண்டும் சொல்")
                      }
                      onClick={() =>
                        i === last && voice === "speaking"
                          ? hush()
                          : void say(m.text)
                      }
                    >
                      {i === last && voice === "loading" ? (
                        <LoaderCircle aria-hidden size={16} className="spin" />
                      ) : i === last && voice === "speaking" ? (
                        <Square aria-hidden size={14} />
                      ) : (
                        <Volume2 aria-hidden size={16} />
                      )}
                    </button>
                    {i === last && (
                      <button
                        className="btn quiet small"
                        aria-pressed={voiceOn}
                        onClick={() => {
                          if (voiceOn) hush();
                          setVoiceOn(!voiceOn);
                        }}
                      >
                        {!voiceOn && <VolumeX aria-hidden size={16} />}
                        {voiceOn
                          ? L("Speaks replies", "பதிலைப் பேசும்")
                          : L("Silent", "ஒலி இல்லை")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
        }
      })}
      {voiceError && (
        <p className="error" role="alert">
          {ERROR[voiceError][lang]}
        </p>
      )}
      <div ref={end} />
    </div>
  );
}
