import { FolderOpen } from "lucide-react";
import {
  APP_STATUS,
  dayOf,
  onShelf,
  tone,
  type Shelf,
} from "../lib/applications";
import { useWorkspace } from "../lib/workspace";
import { Link } from "./Link";
import { inLang } from "../lib/lang";

/** The operator asked what is open. The answer comes from this computer, not from AI. */
export function RegisterCard({ shelf }: { shelf: Shelf }) {
  const { L, lang, applications, openCase } = useWorkspace();
  const today = dayOf(Date.now());
  const all = applications.filter((a) => onShelf(a, shelf, today));
  return (
    <section className="card register">
      <header>
        <FolderOpen aria-hidden size={18} />
        <h3>
          {shelf === "sent"
            ? L("Submitted", "சமர்ப்பித்தவை")
            : L("Still to do", "செய்ய வேண்டியவை")}
        </h3>
        <Link to="/customers">{L("All", "எல்லாம்")}</Link>
      </header>
      {all.length ? (
        <ul>
          {all.slice(0, 6).map((a) => (
            <li key={a.id}>
              <span className="two-line">
                <strong>
                  {a.person || L("No name yet", "பெயர் இன்னும் இல்லை")}
                </strong>
                <span>{L(a.label_en, a.label_ta)}</span>
              </span>
              <span className={"tag" + tone(a.status)}>
                {inLang(lang, APP_STATUS[a.status])}
              </span>
              {!a.gone && (
                <button
                  className="btn small"
                  onClick={() => void openCase(a.id)}
                >
                  {a.status === "open"
                    ? L("Continue", "தொடர்")
                    : L("Open", "திற")}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {L("Nothing is waiting for you.", "உங்களுக்காக எதுவும் காத்திருக்கவில்லை.")}
        </p>
      )}
    </section>
  );
}
