import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { ServiceSummary } from "../lib/types";
import { errorCode, useWorkspace } from "../lib/workspace";
import { ERROR } from "../lib/words";

export function coverageText(
  s: ServiceSummary,
  L: (en: string, ta: string) => string,
): string {
  if (s.window_status === "closed")
    return L("Applications closed", "விண்ணப்பம் முடிந்தது");
  if (s.coverage === "directory_only")
    return L("Official link only", "அதிகாரப்பூர்வ இணைப்பு மட்டும்");
  return L("Checklist", "ஆவணப் பட்டியல்");
}

export function ServiceRow({ s }: { s: ServiceSummary }) {
  const { L, lang, openService } = useWorkspace();
  const [error, setError] = useState<string | null>(null);
  return (
    <li>
      <button
        className="service"
        onClick={() => {
          setError(null);
          openService(s.id).catch((e) => setError(errorCode(e)));
        }}
      >
        <span className="service-name">
          <strong>{L(s.label_en, s.label_ta)}</strong>
          <span>
            {[lang === "ta" ? s.label_en : s.label_ta, s.official_code]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span
          className={
            "tag " +
            (s.coverage === "directory_only" || s.window_status === "closed"
              ? ""
              : "good")
          }
        >
          {coverageText(s, L)}
        </span>
        <ChevronRight aria-hidden size={18} />
      </button>
      {error && (
        <p className="error" role="alert">
          {ERROR[error][lang]}
        </p>
      )}
    </li>
  );
}
