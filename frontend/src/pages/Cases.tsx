import { FolderOpen, Plus, SearchX, Trash2 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Empty } from "../components/Empty";
import { Link } from "../components/Link";
import { Page } from "../components/Page";
import { daysText } from "../lib/limits";
import type { CaseSummary } from "../lib/useSavedCases";
import { useWorkspace } from "../lib/workspace";

export function Cases() {
  const { L, session, settings, cases, newCase } = useWorkspace();
  const [query, setQuery] = useState("");
  const keeps = Boolean(session && settings.saveCases);
  const shown = cases.filter((c) =>
    [c.label_en, c.label_ta, c.person]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <Page
      title={L("Cases", "பணிகள்")}
      info={
        keeps
          ? L(
              `Kept on this computer only, and deleted ${daysText(settings.keepDays, L)} after the last change.`,
              `இந்தக் கணினியில் மட்டும் இருக்கும். கடைசி மாற்றத்திற்கு ${settings.keepDays} நாட்களுக்குப் பிறகு நீக்கப்படும்.`,
            )
          : undefined
      }
    >
      {!keeps ? (
        <Empty
          icon={FolderOpen}
          title={
            session
              ? L("Saving cases is off.", "பணிகளைச் சேமிப்பது நிறுத்தப்பட்டுள்ளது.")
              : L("Sign in to keep your cases.", "பணிகளைச் சேமிக்க உள்நுழையவும்.")
          }
        >
          <Link to={session ? "/settings" : "/signin"} className="btn main">
            {session
              ? L("Open settings", "அமைப்புகளைத் திற")
              : L("Sign in", "உள்நுழை")}
          </Link>
        </Empty>
      ) : !cases.length ? (
        <Empty
          icon={FolderOpen}
          title={L("No cases yet.", "இன்னும் பணிகள் இல்லை.")}
        >
          <button className="btn main" onClick={() => void newCase()}>
            <Plus aria-hidden size={17} />
            {L("Start a case", "பணியைத் தொடங்கு")}
          </button>
        </Empty>
      ) : (
        <>
          <div className="toolbar">
            <input
              type="search"
              aria-label={L("Search cases", "பணிகளைத் தேடு")}
              placeholder={L("Search cases", "பணிகளைத் தேடு")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <span className="quiet-text" role="status">
              {L(
                `${shown.length} ${shown.length === 1 ? "case" : "cases"}`,
                `${shown.length} ${shown.length === 1 ? "பணி" : "பணிகள்"}`,
              )}
            </span>
          </div>
          {shown.length ? (
            <div className="panel case-list">
              <div className="columns" aria-hidden>
                <span>{L("Service", "சேவை")}</span>
                <span>{L("Progress", "முன்னேற்றம்")}</span>
                <span>{L("Status", "நிலை")}</span>
                <span>{L("Last change", "கடைசி மாற்றம்")}</span>
              </div>
              <ul>
                {shown.map((c) => (
                  <CaseRow key={c.id} c={c} />
                ))}
              </ul>
            </div>
          ) : (
            <Empty
              icon={SearchX}
              title={L("No case matches.", "பொருத்தமான பணி இல்லை.")}
            />
          )}
        </>
      )}
    </Page>
  );
}

function CaseRow({ c }: { c: CaseSummary }) {
  const { L, lang, openCase, deleteCase } = useWorkspace();
  const [sure, setSure] = useState(false);
  const when = new Intl.DateTimeFormat(lang === "ta" ? "ta-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  const ready = c.total > 0 && c.done === c.total;
  return (
    <li>
      <button className="case-open" onClick={() => void openCase(c.id)}>
        <span className="two-line">
          <strong>
            {L(c.label_en, c.label_ta) ||
              L("No service chosen", "சேவை தேர்வு செய்யவில்லை")}
          </strong>
          <span>
            {c.person ||
              L(
                `${c.papers} ${c.papers === 1 ? "paper" : "papers"}`,
                `${c.papers} ஆவணங்கள்`,
              )}
          </span>
        </span>
        <span className="meter">
          {c.total > 0 && (
            <>
              {L(
                `${c.done} of ${c.total} ready`,
                `${c.total}-இல் ${c.done} தயார்`,
              )}
              <i
                aria-hidden
                style={
                  { "--part": `${(c.done / c.total) * 100}%` } as CSSProperties
                }
              />
            </>
          )}
        </span>
        <span>
          <span className={"tag" + (ready ? " good" : "")}>
            {ready ? L("Ready", "தயார்") : L("In progress", "நடைபெறுகிறது")}
          </span>
        </span>
        <span className="quiet-text">{when.format(c.at)}</span>
      </button>
      {sure ? (
        <button
          className="btn danger small"
          onClick={() => void deleteCase(c.id)}
          onBlur={() => setSure(false)}
          autoFocus
        >
          {L("Delete for good", "நிரந்தரமாக நீக்கு")}
        </button>
      ) : (
        <button
          className="btn icon quiet"
          aria-label={L("Delete this case", "இந்தப் பணியை நீக்கு")}
          onClick={() => setSure(true)}
        >
          <Trash2 aria-hidden size={16} />
        </button>
      )}
    </li>
  );
}
