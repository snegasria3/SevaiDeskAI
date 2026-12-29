import { useEffect, useRef } from "react";
import type { Message } from "../lib/case";
import { FeedContext } from "../lib/toolFeed";
import { jobQuestion } from "../lib/toolInput";
import { useWorkspace } from "../lib/workspace";
import { TOOL_LIST } from "../pages/tools/toolList";
import { VIEWS } from "../pages/tools/views";
import { inLang } from "../lib/lang";
import { Link } from "./Link";

/** A photo, print or PDF job, done inside the talk. Files stay on this computer. */
export function JobCard({
  message: m,
}: {
  message: Extract<Message, { who: "job" }>;
}) {
  const { L, lang, ai, feeds, openJob, endJob, reopenJob, say, speaks } =
    useWorkspace();
  const info = TOOL_LIST.find((t) => t.id === m.tool);
  const feed = feeds[m.id];
  const open = openJob?.id === m.id;
  const View = VIEWS[m.tool];
  const question =
    open && info && feed ? jobQuestion(m.tool, feed, info.ask) : null;
  const prompt = inLang(lang, question ?? undefined);
  const spoken = useRef("");
  useEffect(() => {
    if (!prompt || prompt === spoken.current || ai !== "live" || !speaks())
      return;
    spoken.current = prompt;
    void say(prompt);
  }, [ai, prompt, say, speaks]);
  if (!info || !feed) return null;
  return (
    <section className="card job" aria-label={inLang(lang, info)}>
      <header>
        <info.icon aria-hidden size={18} />
        <h3>{inLang(lang, info)}</h3>
        {open ? (
          <button className="btn quiet small" onClick={endJob}>
            {L("Close", "மூடு")}
          </button>
        ) : (
          <button
            className="btn quiet small"
            onClick={() => reopenJob(m.id, m.tool)}
          >
            {L("Open again", "மீண்டும் திற")}
          </button>
        )}
      </header>
      <div className="job-body" hidden={!open}>
        {question && (
          <p className="hint" role="status">
            {prompt}
          </p>
        )}
        {m.tool === "cover" ? (
          feed.files.length > 0 && (
            <Link className="btn" to="/tools/cover">
              {L("Review redaction", "மறைப்பைச் சரிபார்")}
            </Link>
          )
        ) : (
          <FeedContext value={feed}>
            <View />
          </FeedContext>
        )}
      </div>
    </section>
  );
}
