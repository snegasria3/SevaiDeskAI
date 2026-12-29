import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { errorCode } from "../lib/case";
import { go } from "../lib/router";
import type { ServiceSummary } from "../lib/types";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { inLang } from "../lib/lang";

export function ServiceRow({ s }: { s: ServiceSummary }) {
  const { L, lang, openService } = useWorkspace();
  const [error, setError] = useState<string | null>(null);
  return (
    <li>
      <button
        className="service"
        onClick={() => {
          setError(null);
          openService(s.id).then(
            (open) => open && go("/"),
            (e) => setError(errorCode(e)),
          );
        }}
      >
        <span className="two-line">
          <strong>{L(s.label_en, s.label_ta)}</strong>
          <span>{lang === "en" ? s.authority : s.label_en}</span>
        </span>
        <span className="quiet-text code">{s.official_code}</span>
        <ChevronRight aria-hidden size={18} />
      </button>
      {error && (
        <p className="error" role="alert">
          {inLang(lang, ERROR[error])}
        </p>
      )}
    </li>
  );
}
