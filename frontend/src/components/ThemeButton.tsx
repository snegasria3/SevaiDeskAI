import { Moon, Sun } from "lucide-react";
import { useWorkspace } from "../lib/workspace";

/** Light or dark, on every screen. The sun and the moon change places. */
export function ThemeButton() {
  const { L, settings, change } = useWorkspace();
  const dark = settings.theme === "dark";
  const text = dark
    ? L("Use light colours", "வெளிர் நிறங்களுக்கு மாற்று")
    : L("Use dark colours", "அடர் நிறங்களுக்கு மாற்று");
  return (
    <button
      type="button"
      className="btn quiet icon theme"
      aria-label={text}
      title={text}
      onClick={() => change({ theme: dark ? "light" : "dark" })}
    >
      <Sun aria-hidden size={18} />
      <Moon aria-hidden size={18} />
    </button>
  );
}
