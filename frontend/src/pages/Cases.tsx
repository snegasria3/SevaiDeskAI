import { FolderOpen, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "../App";
import { useWorkspace } from "../lib/workspace";

export function Cases() {
  const { L, lang, session, settings, cases, openCase, deleteCase, newCase } =
    useWorkspace();
  const [query, setQuery] = useState("");
  const [sure, setSure] = useState<string | null>(null);
  const shown = cases.filter((c) =>
    [c.label_en, c.label_ta, c.person]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const when = new Intl.DateTimeFormat(lang === "ta" ? "ta-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <>
      <div className="page-head">
        <h1>{L("Cases", "பணிகள்")}</h1>
        <button className="btn main" onClick={() => void newCase()}>
          <Plus aria-hidden size={18} />
          {L("New case", "புதிய பணி")}
        </button>
      </div>
      {!session || !settings.saveCases ? (
        <div className="notice stack">
          <p>
            {!session
              ? L(
                  "Without an account, a case disappears when this tab closes. Sign in to keep cases on this computer, encrypted with your password.",
                  "கணக்கு இல்லையெனில், இந்தப் பக்கத்தை மூடியதும் பணி நீங்கிவிடும். உள்நுழைந்தால், உங்கள் கடவுச்சொல்லால் குறியாக்கப்பட்டு இந்தக் கணினியில் இருக்கும்.",
                )
              : L(
                  "Saving cases is off. Turn it on in Settings to continue a case later.",
                  "பணிகளைச் சேமிப்பது நிறுத்தப்பட்டுள்ளது. பிறகு தொடர, அமைப்புகளில் இயக்கவும்.",
                )}
          </p>
          <div>
            <Link to={session ? "/settings" : "/signin"} className="btn">
              {session
                ? L("Open settings", "அமைப்புகள்")
                : L("Sign in", "உள்நுழை")}
            </Link>
          </div>
        </div>
      ) : (
        <>
          {cases.length > 3 && (
            <input
              type="search"
              className="search"
              aria-label={L("Find a case", "பணியைத் தேடு")}
              placeholder={L("Service or name", "சேவை அல்லது பெயர்")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          {shown.length ? (
            <ul className="case-list">
              {shown.map((c) => (
                <li key={c.id}>
                  <button
                    className="case-open"
                    onClick={() => void openCase(c.id)}
                  >
                    <FolderOpen aria-hidden size={20} />
                    <span className="grow">
                      <strong>
                        {L(c.label_en, c.label_ta) ||
                          L(
                            "Papers without a service",
                            "சேவை தேர்வு செய்யாத ஆவணங்கள்",
                          )}
                      </strong>
                      <span>
                        {[
                          c.person,
                          L(`${c.papers} papers`, `${c.papers} ஆவணங்கள்`),
                          when.format(c.at),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    {c.total > 0 && (
                      <span
                        className={"tag" + (c.done === c.total ? " good" : "")}
                      >
                        {L(
                          `${c.done} of ${c.total} ready`,
                          `${c.total}-இல் ${c.done} தயார்`,
                        )}
                      </span>
                    )}
                  </button>
                  {sure === c.id ? (
                    <button
                      className="btn danger"
                      onClick={() => void deleteCase(c.id)}
                    >
                      {L("Delete for good", "நிரந்தரமாக நீக்கு")}
                    </button>
                  ) : (
                    <button
                      className="btn icon quiet"
                      aria-label={L("Delete case", "பணியை நீக்கு")}
                      onClick={() => setSure(c.id)}
                    >
                      <Trash2 aria-hidden size={17} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="lead">
              {query
                ? L("No case matches.", "பொருத்தமான பணி இல்லை.")
                : L(
                    "Cases you work on appear here.",
                    "நீங்கள் செய்யும் பணிகள் இங்கே தோன்றும்.",
                  )}
            </p>
          )}
          <p className="hint">
            {L(
              `Deleted by itself ${settings.keepDays} day(s) after the last change.`,
              `கடைசி மாற்றத்திற்கு ${settings.keepDays} நாட்களுக்குப் பிறகு தானாக நீக்கப்படும்.`,
            )}
          </p>
        </>
      )}
    </>
  );
}
