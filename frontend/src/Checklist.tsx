import { useState, useEffect } from "react";
import { api, type Job, type Language, type Service } from "./api";

type Choices = "available" | "missing" | "unknown" | "not_applicable";
type Evidence = { id: string; label: Service["name"]; state: Choices };
type List = { version: number; items: Evidence[]; sources: Service["sources"] };

export function Checklist({
  job,
  lang,
  update,
}: {
  job: Job;
  lang: Language;
  update: (job: Job) => void;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [list, setList] = useState<List>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const path = "jobs/" + job.id + "/checklist";
  useEffect(() => {
    let active = true;
    api<List>(path)
      .then((r) => {
        if (active) setList(r);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [path]);
  const labels: Record<Choices, string> = {
    unknown: t("சரிபார்க்கவும்", "To check"),
    available: t("உள்ளது", "Available"),
    missing: t("இல்லை", "Missing"),
    not_applicable: t("பொருந்தாது", "Does not apply"),
  };
  async function change(item: string, state: string) {
    setSaving(true);
    try {
      const result = await api<List>(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item, state, version: job.version }),
      });
      setList(result);
      update({ ...job, version: result.version });
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="checks">
      <summary>
        {t("ஆவணச் சரிபார்ப்பு", "Evidence checklist")}{" "}
        {list && (
          <span>
            {list.items.filter((i) => i.state !== "unknown").length} /{" "}
            {list.items.length}
          </span>
        )}
      </summary>
      <p>
        {t(
          "ஒவ்வொரு ஆவணமும் உங்கள் விண்ணப்பத்திற்குப் பொருந்துமா எனச் சரிபார்க்கவும். இவை பணியாளரின் குறிப்புகள் மட்டுமே.",
          "Check which items apply. Your selections are working notes. They do not establish eligibility or mandatory requirements.",
        )}
      </p>
      {failed ? (
        <p role="alert">
          {t(
            "பணியை மீண்டும் திறக்கவும்.",
            "Reopen this job to refresh the checklist.",
          )}
        </p>
      ) : list ? (
        <fieldset disabled={saving}>
          <legend>{t("மாதிரி ஆவணங்கள்", "Sample evidence")}</legend>
          {list.items.map((i) => (
            <label key={i.id}>
              {i.label[lang]}
              <select
                value={i.state}
                onChange={(e) => change(i.id, e.target.value)}
              >
                {Object.entries(labels).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <small aria-live="polite">
            {saving
              ? t("சேமிக்கிறது…", "Saving…")
              : t("அமர்வில் மட்டும் சேமிக்கப்படும்", "Saved in this session only")}
          </small>
          {list.sources.map((s) => (
            <a
              key={s.id}
              href={s.url}
              target="_blank"
              rel="noreferrer noopener"
            >
              {s.id === "list"
                ? t("சேவைப் பட்டியல் · 64", "Service list · 64")
                : t("அடிக்கடி கேட்கப்படும் கேள்வி · 9", "FAQ · 9")}{" "}
              ↗
            </a>
          ))}
        </fieldset>
      ) : (
        <p role="status">{t("ஏற்றுகிறது…", "Loading…")}</p>
      )}
    </details>
  );
}
