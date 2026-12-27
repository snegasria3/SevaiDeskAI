import { Languages } from "lucide-react";
import { useWorkspace } from "../lib/workspace";

/** Names the other language in that language, so its readers can find it. */
export function LanguageButton() {
  const { lang, change } = useWorkspace();
  const other = lang === "ta" ? "en" : "ta";
  return (
    <button
      className="btn quiet"
      lang={other}
      onClick={() => change({ lang: other })}
    >
      <Languages aria-hidden size={17} />
      {other === "en" ? "English" : "தமிழ்"}
    </button>
  );
}
