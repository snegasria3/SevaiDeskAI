import { useRef, useState } from "react";
import { FileDown, ScanLine } from "lucide-react";
import { api, ApiError, type Job, type Language } from "./api";
import "./studio.css";
import {Handoff} from "./Handoff"
import {ReadNote} from "./ReadNote"

type Note = "income" | "intake";
type Analysis = Record<Note, Record<string, string>> & {
  conflict: boolean;
  stats: {
    before: number;
    after: number;
    quality: number;
    pages: number;
    merged_pdf_bytes: number;
    original_pdf_bytes: number;
  };
};
export function Studio({ job, lang }: { job: Job; lang: Language }) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [data, setData] = useState<Analysis>();
  const [choice, setChoice] = useState<Note>();
  const [review, setReview] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDetailsElement>(null);
  const path = (step: string) =>
    "jobs/" + job.id + "/studio/" + step + "?version=" + job.version;
  const sample = (id: string) => "/api/" + path("sample/" + id);
  async function inspect(blur: boolean) {
    setBusy(true);
    setData(undefined);
    setReview(false);
    setChoice(undefined);
    setFeedback("");
    try {
      const result = await fetch(sample(blur ? "blur" : "scan"));
      if (!result.ok) throw new Error();
      const image = await result.blob();
      const report = await api<Analysis>(path("inspect"), {
        method: "POST",
        body: image,
      });
      setData(report);
    } catch (e) {
      setFeedback(
        e instanceof ApiError && e.status === 400
          ? t(
              "படம் மங்கலாக உள்ளது. தெளிவான படத்தைப் பயன்படுத்தவும்.",
              "Blur detected. Retake the photo or try the clear sample.",
            )
          : t("பணியை மீண்டும் திறக்கவும்.", "Reopen the job and retry."),
      );
    } finally {
      setBusy(false);
    }
  }
  async function download(kind: "pdf" | "zip") {
    if (!choice || !review) return;
    setBusy(true);
    setFeedback("");
    try {
      const res = await fetch("/api/" + path("review/" + kind), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: choice, confirmed: review }),
      });
      if (!res.ok) throw Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await res.blob());
      if (panel.current?.open) {
        link.download = "sample-draft." + kind;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setFeedback(
        t(
          "பதிவிறக்கம் தோல்வி. பணியை மீண்டும் திறக்கவும்.",
          "Export failed. Reopen the job and try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="studio" ref={panel}>
      <summary>
        <ScanLine size={19} />
        {t("ஆவணப் பயிற்சி", "Document studio")}
      </summary>
      <p>
        {t(
          "இரண்டு மாதிரிப் பதிவுகளையும் படத்தையும் இங்கே சரிபார்க்கலாம். தனிப்பட்ட கோப்புகளைப் பயன்படுத்த வேண்டாம்.",
          "Inspect two sample PDFs and an illustration locally. Only synthetic files are used.",
        )}
      </p>
      <ReadNote job={job} lang={lang}/>
      <div className="tools">
        <button disabled={busy} onClick={() => inspect(false)}>
          {t("மாதிரிகளைச் சரிபார்", "Inspect samples")}
        </button>
        <button disabled={busy} onClick={() => inspect(true)}>
          {t("மங்கலான படம்", "Try blurred sample")}
        </button>
      </div>
      <div role="status">{busy ? t("செயலாக்கம்…", "Processing…") : feedback}</div>
      {data && (
        <>
          <div className="pair">
            {(["scan", "crop"] as const).map((id, i) => (
              <a key={id} href={sample(id)} download={"sample-" + id + ".jpg"}>
                <img
                  alt={
                    i
                      ? t("வெட்டிய படம்", "Cropped image")
                      : t("மூல படம்", "Original scan")
                  }
                  src={sample(id)}
                />
                <small>
                  {i ? "300 × 400" : "840 × 1040"} ·{" "}
                  {i ? data.stats.after : data.stats.before} B ↓
                </small>
              </a>
            ))}
          </div>
          <p>
            {t(
              "மாதிரி அளவு மட்டும் • அரசு விதி அல்ல",
              "Synthetic size target only • No official photo rule",
            )}{" "}
            · JPEG {data.stats.quality}
          </p>
          <p>
            {t(
              "இரு PDF பக்கங்கள் ஒன்றிணைக்கப்பட்டன",
              "Two PDF pages merged and rechecked",
            )}{" "}
            · {data.stats.original_pdf_bytes} → {data.stats.merged_pdf_bytes} B
          </p>
          <strong>
            {data.intake.Name} · ₹{data.income["Monthly income INR"]} /{" "}
            {t("மாதம்", "month")}
          </strong>
          <small>
            {t(
              "பெயர் இரு பதிவுகளிலும் உள்ளது. வருமானம் இரண்டாம் பதிவிலிருந்து எடுக்கப்பட்டது.",
              "Name from both notes. Monthly amount from the income note, page 1.",
            )}
          </small>
          <fieldset>
            <legend>
              {t("பிறந்த தேதிகள் வேறுபடுகின்றன", "Birth dates conflict")}
            </legend>
            {(["intake", "income"] as const).map((source) => (
              <div key={source} className="tools">
                <label>
                  <input
                    type="radio"
                    checked={choice === source}
                    name="source"
                    onChange={() => {
                      setChoice(source);
                      setReview(false);
                    }}
                  />
                  {data[source]["Birth date"]}
                </label>
                <a href={sample(source)} download>
                  {source === "intake"
                    ? t("விவரக் குறிப்பு", "Intake note")
                    : t("வருமானக் குறிப்பு", "Income note")}{" "}
                  ↓
                </a>
              </div>
            ))}
          </fieldset>
          <p>
            {t(
              "வரைவுக்கான தேதியை மட்டும் தேர்வு செய்யவும். அசல் பதிவை மாற்ற, வழங்கிய அலுவலகத்தில் நடைமுறையை உறுதிப்படுத்தவும்.",
              "Choose a draft date only. Confirm correction steps with the issuer. Neither original will change.",
            )}
          </p>
          <label>
            <input
              type="checkbox"
              disabled={!choice || busy}
              checked={review}
              onChange={(e) => setReview(e.target.checked)}
            />
            {t(
              "மாதிரி விவரங்களைச் சரிபார்த்தேன்.",
              "I reviewed these synthetic fields.",
            )}
          </label>
          <div className="tools">
            <button disabled={!review || busy} onClick={() => download("pdf")}>
              <FileDown size={17} />
              {t("அச்சு வரைவு", "Print draft")} · PDF
            </button>
            <button disabled={!review || busy} onClick={() => download("zip")}>
              {t("தொகுப்பு", "Package")} · ZIP
            </button>
          </div>
          <small>
            {t(
              "ஆங்கிலப் பயிற்சி வரைவு மட்டும். விண்ணப்பம் அனுப்பப்படவில்லை.",
              "English training draft only. No application submitted.",
            )}
          </small>
          <Handoff key={job.version+String(review)+choice} job={job} lang={lang} source={choice} confirmed={review}/>
        </>
      )}
    </details>
  );
}
