import { LANGS, type Lang } from "../lib/lang";

/** The ten languages, each written in its own letters. */
export function LangSelect({
  value,
  onChange,
  label,
}: {
  value: Lang;
  onChange: (lang: Lang) => void;
  /** Needed when no label stands around it. */
  label?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as Lang)}
    >
      {LANGS.map((l) => (
        <option key={l.id} value={l.id} lang={l.id}>
          {l.name}
        </option>
      ))}
    </select>
  );
}
