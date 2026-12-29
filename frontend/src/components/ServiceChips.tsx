import { useState } from "react";
import { errorCode } from "../lib/case";
import type { ServiceSummary } from "../lib/types";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Link } from "./Link";
import { inLang } from "../lib/lang";

const COMMON = [
  "income",
  "community",
  "nativity",
  "first-graduate",
  "old-age",
  "pan-new",
  "pan-correction",
  "voter-registration",
  "pmkisan",
  "udyam",
  "eshram",
];

/** Services as one-tap replies: the ones given, or those asked for most. */
export function ServiceChips({
  services,
  grid = false,
}: {
  services?: ServiceSummary[];
  grid?: boolean;
}) {
  const { L, lang, offered, openService } = useWorkspace();
  const [error, setError] = useState<string | null>(null);
  const shown =
    services ??
    COMMON.flatMap((id) => offered.find((s) => s.id === id) ?? []).slice(0, 6);
  async function choose(s: ServiceSummary) {
    setError(null);
    try {
      await openService(s.id);
    } catch (e) {
      setError(errorCode(e));
    }
  }
  return (
    <div className={"replies" + (grid ? " grid" : "")}>
      {shown.map((s) => (
        <button key={s.id} className="btn" onClick={() => void choose(s)}>
          {L(s.label_en, s.label_ta)}
        </button>
      ))}
      {!grid && (
        <Link className="btn quiet" to="/services">
          {L("All services", "எல்லா சேவைகளும்")}
        </Link>
      )}
      {error && (
        <p className="error" role="alert">
          {inLang(lang, ERROR[error])}
        </p>
      )}
    </div>
  );
}
