import { Download, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { kb, outputName } from "../../lib/export";
import type { Doc, Service } from "../../lib/types";
import { ERROR, ISSUE, NOTE, QUALITY, STATUS_TEXT } from "../../lib/words";
import { useWorkspace } from "../../lib/workspace";
import { AdjustPicture } from "../AdjustPicture";
import { FilePick, PICTURES } from "../FilePick";
import { Info } from "../Info";
import { PaperDialog } from "../Papers";

import { limitText, pagesText } from "../../lib/limits";
import { StatusIcon } from "./StatusIcon";
import { inLang } from "../../lib/lang";
export function Files({ service }: { service: Service }) {
  const {
    L,
    lang,
    job,
    evaluation,
    addFiles,
    ai,
    thinking,
    readAgain,
    assign,
    removeDoc,
    preparing,
    patchDoc,
    adjust,
  } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ name: string; code: string }[]>([]);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  async function add(load: Promise<File[]> | File[], requirement?: string) {
    setBusy(true);
    setFailed([]);
    try {
      setFailed(await addFiles(await load, requirement));
      if (ai === "live" && !thinking) void readAgain();
    } finally {
      setBusy(false);
    }
  }
  const status = (id: string) =>
    evaluation?.requirements.find((r) => r.id === id);
  const slots = service.requirements.filter(
    (r) =>
      r.kind !== "manual_action" &&
      (status(r.id)?.status !== "not_needed" ||
        job.docs.some((d) => d.requirementId === r.id)),
  );
  const loose = job.docs.filter(
    (d) => !slots.some((r) => r.id === d.requirementId),
  );
  const choose = (d: Doc) => (
    <select
      aria-label={L("This is", "இது")}
      value={d.requirementId ?? ""}
      onChange={(e) => void assign(d.id, e.target.value || null)}
    >
      <option value="">{L("Choose…", "தேர்வு செய்…")}</option>
      {slots.map((r) => (
        <option key={r.id} value={r.id}>
          {L(r.label_en, r.label_ta)}
        </option>
      ))}
    </select>
  );
  const remove = (d: Doc) => (
    <button
      className="btn icon"
      aria-label={L(`Remove ${d.name}`, `${d.name} நீக்கு`)}
      onClick={() => void removeDoc(d.id)}
    >
      <X aria-hidden size={17} />
    </button>
  );
  /** The line whose paper also serves another one. */
  const lender = (docId: string) => {
    const id = job.docs.find((d) => d.id === docId)?.requirementId;
    const r = service.requirements.find((x) => x.id === id);
    return r ? L(r.label_en, r.label_ta) : "";
  };
  const adjustReq = service.requirements.find((r) => r.id === adjusting);
  const adjustDoc = job.docs.find((d) => d.requirementId === adjusting);
  return (
    <>
      <FilePick
        label={L("Add documents", "ஆவணங்களைச் சேர்")}
        disabled={busy}
        onFiles={(f) => void add(f)}
      />
      <div className="row">
        <span className="spec">
          {L("Photos or PDFs, as they are", "போட்டோ அல்லது PDF, அப்படியே")}
          <Info>
            {L(
              "Pages are straightened, brightened and sized for you, inside this tab.",
              "பக்கங்கள் நேராக்கி, வெளிச்சம் கூட்டி, சரியான அளவில் இந்தப் பக்கத்திலேயே தயாராகும்.",
            )}
          </Info>
        </span>
        {["income", "tnpsc-group4"].includes(service.id) &&
          !job.docs.length && (
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                void add(
                  import("../../lib/samples").then((m) =>
                    m.samplePack(service),
                  ),
                )
              }
            >
              {L("Try with sample papers", "மாதிரி ஆவணங்களுடன் முயல்க")}
            </button>
          )}
      </div>
      <p role="status" className="busy">
        {busy &&
          L("Opening and preparing files…", "கோப்புகள் திறக்கப்பட்டுத் தயாராகின்றன…")}
      </p>
      {failed.map((f) => (
        <p key={f.name} className="error" role="alert">
          {f.name}: {inLang(lang, ERROR[f.code])}
        </p>
      ))}
      {loose.length > 0 && (
        <section className="loose">
          <h3>{L("What are these files?", "இந்தக் கோப்புகள் எவை?")}</h3>
          <ul>
            {loose.map((d) => (
              <li key={d.id}>
                {d.thumb && <img src={d.thumb} alt="" />}
                <span className="fname">{d.name}</span>
                {choose(d)}
                {remove(d)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="panel slots">
        {slots.map((r) => {
          const state = status(r.id);
          const docs = job.docs.filter((d) => d.requirementId === r.id);
          const out = job.outputs[r.id];
          const working = preparing.includes(r.id);
          return (
            <li key={r.id} className="slot">
              <div className="slot-head">
                <span className={"dot " + (state?.status ?? "question")}>
                  <StatusIcon status={state?.status ?? "question"} />
                </span>
                <div className="grow">
                  <strong>{L(r.label_en, r.label_ta)}</strong>
                  <p className="spec">
                    {state && inLang(lang, STATUS_TEXT[state.status])}
                    {r.file_spec && ` · ${limitText(r, L)}`}
                  </p>
                </div>
                <FilePick
                  small
                  multiple={r.media === "document"}
                  accept={r.media === "document" ? undefined : PICTURES}
                  disabled={busy}
                  label={
                    !docs.length
                      ? L("Upload", "பதிவேற்று")
                      : r.media === "document"
                        ? L("Add page", "பக்கம் சேர்")
                        : L("Replace", "மாற்று")
                  }
                  onFiles={(f) => void add(f, r.id)}
                />
              </div>
              {!docs.length && out && (
                <p className="hint shared">
                  {L("Uses the same paper as: ", "இதே ஆவணம் பயன்படும்: ")}
                  {lender(out.docIds[0])} · {kb(out.blob.size)}
                </p>
              )}
              {docs.length > 0 && (
                <div className="slot-body">
                  <ul className="pages">
                    {docs.map((d) => (
                      <li key={d.id}>
                        {d.thumb && (
                          <img
                            src={d.cleanThumb ?? d.thumb}
                            alt={L("Original file", "மூலக் கோப்பு")}
                          />
                        )}
                        <div className="grow">
                          <span className="fname">{d.name}</span>
                          <p className="spec">
                            {L("Original", "மூலம்")}: {kb(d.file.size)}
                            {d.width
                              ? `, ${d.width}×${d.height} px`
                              : `, ${pagesText(d.pages, L)}`}
                          </p>
                          {choose(d)}
                          {d.suggested && (
                            <span className="hint">
                              {" "}
                              {L(
                                "Our guess. Check it.",
                                "எங்கள் ஊகம். சரிபார்க்கவும்.",
                              )}
                            </span>
                          )}
                          {d.signed && (
                            <p className="hint">
                              {L(
                                "This PDF is digitally signed. Keep the original.",
                                "இந்த PDF டிஜிட்டல் கையொப்பமிட்டது. மூலக் கோப்பை வைத்திருக்கவும்.",
                              )}
                            </p>
                          )}
                          {d.quality && d.quality.warnings.length > 0 && (
                            <div className="warnline">
                              {d.quality.warnings.map((w) => (
                                <p key={w}>{inLang(lang, QUALITY[w])}</p>
                              ))}
                              <label className="check">
                                <input
                                  type="checkbox"
                                  checked={d.quality.accepted}
                                  onChange={(e) =>
                                    patchDoc(d.id, {
                                      quality: {
                                        ...d.quality!,
                                        accepted: e.target.checked,
                                      },
                                    })
                                  }
                                />
                                {L(
                                  "I looked, and it is readable",
                                  "பார்த்தேன், தெளிவாகப் படிக்க முடிகிறது",
                                )}
                              </label>
                            </div>
                          )}
                        </div>
                        {remove(d)}
                      </li>
                    ))}
                  </ul>
                  <div className="made" aria-live="polite">
                    {working ? (
                      <p>{L("Preparing…", "தயாராகிறது…")}</p>
                    ) : out ? (
                      <>
                        {out.mime !== "application/pdf" && (
                          <img
                            src={out.url}
                            alt={L("Prepared copy", "தயாரித்த நகல்")}
                          />
                        )}
                        <div className="made-text">
                          <p className="result">
                            {L("Prepared", "தயார்")}:{" "}
                            <strong>{kb(out.blob.size)}</strong>
                            {out.width ? `, ${out.width}×${out.height} px` : ""}
                          </p>
                          {out.notes.map((n) => (
                            <p key={n} className="spec">
                              {inLang(lang, NOTE[n])}
                            </p>
                          ))}
                          {(job.options[r.id]?.plain ||
                            out.notes.includes("straightened") ||
                            out.notes.includes("brightened")) && (
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={!job.options[r.id]?.plain}
                                onChange={(e) =>
                                  void adjust(r.id, {
                                    plain: !e.target.checked,
                                  })
                                }
                              />
                              {L("Clean this scan", "ஸ்கேனைச் சீராக்கு")}
                            </label>
                          )}
                          {state?.issues
                            .filter(
                              (i) =>
                                i !== "quality" ||
                                !out.notes.includes("strip_empty"),
                            )
                            .map((i) => (
                              <p key={i} className="error">
                                {inLang(lang, ISSUE[i])}
                              </p>
                            ))}
                          <div className="row">
                            {docs.length === 1 &&
                              docs[0].mime !== "application/pdf" && (
                                <button
                                  className="btn"
                                  onClick={() => setAdjusting(r.id)}
                                >
                                  <SlidersHorizontal aria-hidden size={16} />
                                  {L("Adjust", "சரிசெய்")}
                                </button>
                              )}
                            <a
                              className="btn"
                              href={out.url}
                              download={outputName(out, service)}
                            >
                              <Download aria-hidden size={16} />
                              {L("Save", "சேமி")}
                            </a>
                          </div>
                        </div>
                      </>
                    ) : (
                      job.errors[r.id] && (
                        <p className="error" role="alert">
                          {inLang(lang, ERROR[job.errors[r.id]])}
                        </p>
                      )
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {adjustReq?.media === "document" && adjustDoc && (
        <PaperDialog doc={adjustDoc} onClose={() => setAdjusting(null)} />
      )}
      {adjustReq && adjustReq.media !== "document" && adjustDoc && (
        <AdjustPicture
          requirement={adjustReq}
          doc={adjustDoc}
          onClose={() => setAdjusting(null)}
        />
      )}
    </>
  );
}
