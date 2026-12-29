import { Check, RotateCcw } from "lucide-react";
import type { Message } from "../lib/case";
import { FeedContext } from "../lib/toolFeed";
import { useWorkspace } from "../lib/workspace";
import { TOOL_LIST } from "../pages/tools/toolList";
import { VIEWS } from "../pages/tools/views";
import { inLang } from "../lib/lang";

/** A photo, print or PDF job, done inside the talk. Files stay on this computer. */
export function JobCard({
  message: m,
}: {
  message: Extract<Message, { who: "job" }>;
}) {
  const { L, lang, feeds, openJob, endJob, reopenJob } = useWorkspace();
  const info = TOOL_LIST.find((t) => t.id === m.tool);
  const feed = feeds[m.id];
  if (!info || !feed) return null;
  const open = openJob?.id === m.id;
  const View = VIEWS[m.tool];
  return (
    <section className="card job" aria-label={inLang(lang, info)}>
      <header>
        <info.icon aria-hidden size={18} />
        <h3>{inLang(lang, info)}</h3>
        {open ? (
          <button className="btn small" onClick={endJob}>
            <Check aria-hidden size={15} />
            {L("Done", "முடிந்தது")}
          </button>
        ) : (
          <button
            className="btn quiet small"
            onClick={() => reopenJob(m.id, m.tool)}
          >
            <RotateCcw aria-hidden size={14} />
            {L("Open again", "மீண்டும் திற")}
          </button>
        )}
      </header>
      {/* A closed job keeps its files and result until the talk ends. */}
      <div className="job-body" hidden={!open}>
        <FeedContext value={feed}>
          <View />
        </FeedContext>
      </div>
    </section>
  );
}
