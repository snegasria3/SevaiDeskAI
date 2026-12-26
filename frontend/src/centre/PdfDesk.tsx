import { useState } from "react";
import { ApiError, csrf, type Language } from "../api";
import { type Doc, json } from "./types";
import { useTask } from "./useTask";

export function PdfDesk({
  docs,
  base,
  lang,
  onSignedOut,
}: {
  docs: Doc[];
  base: string;
  lang: Language;
  onSignedOut: () => void;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const available = docs.filter(
    (d) =>
      d.stored &&
      d.reviewed &&
      !d.expired &&
      d.info.type === "pdf" &&
      !["signature", "declaration", "spouse_declaration"].includes(d.type),
  );
  const [selected, setSelected] = useState<Doc[]>([]);
  const { busy, error, run } = useTask(onSignedOut);
  if (!available.length) return null;
  return (
    <details className="panel">
      <summary>
        {t("PDF பக்கங்களைப் பிரி அல்லது இணை", "Split or merge PDF pages")}
      </summary>
      <p className="hint">
        {t(
          "சரிபார்த்த PDF மட்டும். தேர்வு வரிசையில் 30 பக்கங்கள் வரை. பதிவிறக்கிய நகலைப் பாதுகாக்கவும்.",
          "Select checked PDFs in order. Up to 30 pages from six simple PDFs. Protect the downloaded copy.",
        )}
      </p>
      {available.map((d) => (
        <label className="fact" key={d.id}>
          <input
            type="checkbox"
            disabled={
              busy ||
              (selected.length >= 6 && !selected.some((x) => x.id === d.id))
            }
            checked={selected.some((x) => x.id === d.id)}
            onChange={(e) =>
              setSelected(
                e.target.checked
                  ? [...selected, d]
                  : selected.filter((x) => x.id !== d.id),
              )
            }
          />
          {d.name} · v{d.version} · {d.info.pages} {t("பக்கங்கள்", "pages")}
        </label>
      ))}
      {selected.length > 0 && (
        <form
          key={selected.map((d) => d.id).join(",")}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const files = selected.map(({ id, version }) => ({
              id,
              version,
              first: Number(form.get(id + "first")),
              last: Number(form.get(id + "last")),
            }));
            void run(async () => {
              const res = await fetch("/api/" + base + "/pdf", {
                ...json("POST", { files, confirmed: true }),
                headers: {
                  "Content-Type": "application/json",
                  "X-CSRF-Token": csrf,
                },
              });
              if (!res.ok)
                throw new ApiError(
                  res.status,
                  t(
                    "பக்க எண்களையும் PDF வகையையும் சரிபார்க்கவும்",
                    "Check the ranges and PDF type. Forms and annotations are unsupported.",
                  ),
                );
              const link = document.createElement("a");
              link.href = URL.createObjectURL(await res.blob());
              link.download = "review-pages.pdf";
              link.click();
              setTimeout(() => URL.revokeObjectURL(link.href), 30000);
            });
          }}
        >
          {selected.map((d, i) => (
            <div key={d.id} className="tools">
              <b>
                {i + 1}. {d.name}
              </b>
              <label className="stack">
                {t("முதல்", "First page")}
                <input
                  type="number"
                  name={d.id + "first"}
                  defaultValue={1}
                  min={1}
                  max={d.info.pages}
                  required
                />
              </label>
              <label className="stack">
                {t("கடைசி", "Last page")}
                <input
                  type="number"
                  name={d.id + "last"}
                  defaultValue={d.info.pages}
                  min={1}
                  max={d.info.pages}
                  required
                />
              </label>
            </div>
          ))}
          <label>
            <input type="checkbox" required />
            {t("வரிசை, பக்கங்களைச் சரிபார்த்தேன்", "I checked the order and pages")}
          </label>
          <button disabled={busy} className="primary">
            {t("PDF பதிவிறக்கு", "Download PDF")}
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </details>
  );
}
