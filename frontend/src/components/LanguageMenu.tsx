import { Languages } from "lucide-react";
import { useWorkspace } from "../lib/workspace";
import { LangSelect } from "./LangSelect";

/** The language of the screen. Each stands in its own letters, so its readers can find it. */
export function LanguageMenu() {
  const { L, lang, change } = useWorkspace();
  return (
    <span className="language">
      <Languages aria-hidden size={17} />
      <LangSelect
        label={L("Language", "மொழி")}
        value={lang}
        onChange={(next) => change({ lang: next })}
      />
    </span>
  );
}
