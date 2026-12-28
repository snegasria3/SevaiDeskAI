import { useState } from "react";
import { errorCode } from "../lib/case";
import type { ServiceSummary } from "../lib/types";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Link } from "./Link";

const COMMON = [
  "income",
  "community",
  "nativity",
  "first-graduate",
  "old-age",
  "pan-new",
];

/** Services as one-tap replies: the ones given, or those asked for most. */
export function ServiceChips({
  services,
  grid = false,
}: {
  services?: ServiceSummary[];
  grid?: boolean;
}) {
  const { L, lang, catalogue, openService, post } = useWorkspace();
  const [error, setError] = useState<string | null>(null);
  const shown =
    services ??
    COMMON.flatMap((id) => catalogue.find((s) => s.id === id) ?? []);
  async function choose(s: ServiceSummary) {
    setError(null);
    try {
      if (await openService(s.id))
        post({
          who: "ai",
          text: L(`Okay, ${s.label_en}.`, `சரி, ${s.label_ta}.`),
        });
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
          {ERROR[error][lang]}
        </p>
      )}
    </div>
  );
}
