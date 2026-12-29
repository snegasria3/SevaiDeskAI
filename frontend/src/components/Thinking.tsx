import {
  Check,
  ChevronDown,
  Download,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { Run, Step } from "../lib/case";
import { download } from "../lib/export";
import { DOING, TOOL } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { PaperCard } from "./Papers";
import { inLang } from "../lib/lang";

const time = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** What ran and what it cost. It holds no names, dates or message text. */
const recordOf = (runs: Run[]) =>
  JSON.stringify(
    runs.map((r) => ({
      at: new Date(r.at).toISOString(),
      state: r.state,
      ms: r.ms,
      steps: r.steps.map(({ tool, status, ms }) => ({ tool, status, ms })),
      calls: r.calls,
    })),
    null,
    2,
  );

/**
 * How the agent worked on one message: live while it thinks, one line afterwards. Opened, it
 * shows every step, the models that were used, how long they took and about what they cost.
 */
export function Thinking({ run }: { run: Run }) {
  const { L, lang, job, runs, kindName } = useWorkspace();
  const live = run.state === "working";
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [live]);
  const docs = run.steps.flatMap(
    (s) => job.docs.find((d) => d.id === s.docId) ?? [],
  );
  const seconds = Math.max(
    1,
    Math.round((live ? now - run.at : run.ms) / 1000),
  );
  const step = run.steps.findLast((s) => s.status === "running");
  const title = {
    working:
      (step && inLang(lang, DOING[step.tool])) || L("Thinking", "யோசிக்கிறேன்"),
    done: L(`Thought for ${seconds} s`, `${seconds} விநாடி யோசித்தேன்`),
    stopped: L("Stopped", "நிறுத்தப்பட்டது"),
    failed: L("Could not finish", "முடிக்க இயலவில்லை"),
  }[run.state];
  const words = (s: Step) => {
    if (s.text) return s.text;
    const name = inLang(lang, TOOL[s.tool]) || s.tool;
    const kind = job.docs.find((d) => d.id === s.docId)?.kind;
    const about = kind ? kindName(kind) : s.about;
    return about ? `${name}: ${about}` : name;
  };
  const cost = run.calls.reduce((n, c) => n + c.inr, 0);
  const shown = live ? run.steps.length > 0 : open;
  return (
    <section className={"run " + run.state} aria-label={title}>
      <button
        className="run-head"
        aria-expanded={shown}
        disabled={live}
        onClick={() => setOpen(!open)}
      >
        {live ? (
          <LoaderCircle aria-hidden size={16} className="spin" />
        ) : (
          run.state !== "done" && <TriangleAlert aria-hidden size={16} />
        )}
        <span className={live ? "shine" : ""}>{title}</span>
        {live && seconds > 2 && <span className="num">{seconds} s</span>}
        {!live && <ChevronDown aria-hidden size={16} className="turn-arrow" />}
      </button>
      {shown && (
        <div className="run-body">
          <ol>
            {run.steps.map((s) => (
              <li key={s.id} className={s.status}>
                {s.status === "running" ? (
                  <LoaderCircle aria-hidden size={14} className="spin" />
                ) : s.status === "done" ? (
                  <Check aria-hidden size={14} />
                ) : (
                  <TriangleAlert aria-hidden size={14} />
                )}
                <span>{words(s)}</span>
                {!live && s.ms !== undefined && s.ms > 50 && (
                  <span className="num">{time(s.ms)}</span>
                )}
              </li>
            ))}
            {!run.steps.length && (
              <li>
                <Check aria-hidden size={14} />
                {L("Answered from the talk", "உரையாடலிலிருந்து பதிலளித்தேன்")}
              </li>
            )}
          </ol>
          {!live && run.calls.length > 0 && (
            <>
              <table className="models">
                <caption>
                  {L("AI models used", "பயன்படுத்திய AI மாதிரிகள்")}
                </caption>
                <tbody>
                  {run.calls.map((c, i) => (
                    <tr key={i}>
                      <th scope="row">{c.model}</th>
                      <td>{time(c.ms)}</td>
                      <td>₹{c.inr.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">{L("Estimated cost", "மதிப்பிட்ட செலவு")}</th>
                    <td />
                    <td>₹{cost.toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>
              <button
                className="btn quiet small"
                onClick={() =>
                  download(
                    new Blob([recordOf(runs)], { type: "application/json" }),
                    "sevaidesk-work.json",
                  )
                }
              >
                <Download aria-hidden size={15} />
                {L("Save this record", "இந்தப் பதிவைச் சேமி")}
              </button>
            </>
          )}
        </div>
      )}
      {/* The papers are the result, so they stay in view when the steps fold away. */}
      {docs.length > 0 && (
        <div className="papers-grid">
          {docs.map((d) => (
            <PaperCard key={d.id} doc={d} />
          ))}
        </div>
      )}
    </section>
  );
}
