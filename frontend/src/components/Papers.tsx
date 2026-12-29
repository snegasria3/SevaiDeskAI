import {
  LoaderCircle,
  Plus,
  RotateCw,
  ScanLine,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Corner, Doc } from "../lib/types";
import { ERROR, FIELD, ROLE, SIDE } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Corners } from "./Cropper";
import { inLang } from "../lib/lang";

const WHOLE: Corner[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
const sidesOf = (d: Doc): Corner[][] =>
  d.page?.corners ? [d.page.corners, ...(d.page.more ?? [])] : [WHOLE];
const line = (c: Corner[], w = 100, h = 100) =>
  c.map((p) => `${p.x * w},${p.y * h}`).join(" ");

/** One paper as the agent sees it: the photo, the page it found, and what it read. */
export function PaperCard({ doc: d }: { doc: Doc }) {
  const { L, lang, kindName, openConflicts, job } = useWorkspace();
  const [open, setOpen] = useState(false);
  const busy = d.stage === "looking" || d.stage === "reading";
  const differs = openConflicts.some((c) =>
    c.items.some((i) => i.docId === d.id),
  );
  const place = job.service?.requirements.find((r) => r.id === d.requirementId);
  const status = {
    new: L("Added", "சேர்க்கப்பட்டது"),
    looking: L("Finding the page…", "பக்கத்தைக் கண்டறிகிறது…"),
    reading: L("Reading it…", "படிக்கிறது…"),
    read: place ? L(place.label_en, place.label_ta) : L("Read", "படிக்கப்பட்டது"),
    failed: d.problem
      ? inLang(lang, ERROR[d.problem])
      : L("Not read", "படிக்கப்படவில்லை"),
  }[d.stage];
  return (
    <>
      <button
        type="button"
        className={"paper " + d.stage}
        aria-label={`${kindName(d.kind)}: ${status}`}
        onClick={() => setOpen(true)}
      >
        <span className="paper-view">
          {d.thumb && <img className="paper-photo" src={d.thumb} alt="" />}
          {d.page?.corners && (
            <svg viewBox={`0 0 ${d.width} ${d.height}`} aria-hidden>
              {sidesOf(d).map((side, i) => (
                <polygon
                  key={i}
                  points={line(side, d.width!, d.height!)}
                  pathLength={1}
                />
              ))}
            </svg>
          )}
          {d.cleanThumb && !busy && (
            <img className="paper-clean" src={d.cleanThumb} alt="" />
          )}
          {busy && <span className="paper-beam" aria-hidden />}
        </span>
        <span className="paper-text">
          <strong>
            {d.kind ? (
              kindName(d.kind) +
              (d.side && d.side !== "one"
                ? `, ${inLang(lang, SIDE[d.side])}`
                : "")
            ) : (
              <span className="fname">{d.name}</span>
            )}
          </strong>
          <span className={d.stage === "failed" ? "bad" : undefined}>
            {busy && <LoaderCircle aria-hidden size={14} className="spin" />}
            {status}
          </span>
          {(d.fields.name || d.fields.date_of_birth) && !busy && (
            <span className="paper-read">
              {[d.fields.name, d.fields.date_of_birth]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
          {!busy && (differs || !d.legible || d.cutOff) && (
            <span className="warnline">
              <TriangleAlert aria-hidden size={14} />
              {!d.legible
                ? L(
                    "Hard to read. Take it again.",
                    "தெளிவில்லை. மீண்டும் எடுக்கவும்.",
                  )
                : d.cutOff
                  ? L("Part of the page is missing", "பக்கத்தின் ஒரு பகுதி இல்லை")
                  : L("Has a difference to check", "சரிபார்க்க வேண்டிய வேறுபாடு")}
            </span>
          )}
        </span>
      </button>
      {open && <PaperDialog doc={d} onClose={() => setOpen(false)} />}
    </>
  );
}

const FIELDS = Object.keys(FIELD) as (keyof typeof FIELD)[];

/** The whole paper: move the corners, turn it, and compare what each model read. */
export function PaperDialog({
  doc: d,
  onClose,
}: {
  doc: Doc;
  onClose: () => void;
}) {
  const { L, lang, kindName, reshape, patchDoc, ai, readAgain, thinking } =
    useWorkspace();
  const dialog = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState("");
  const [sides, setSides] = useState(() => sidesOf(d));
  const [at, setAt] = useState(0);
  const [turns, setTurns] = useState(d.page?.turns ?? 0);
  const [busy, setBusy] = useState(false);
  const picture = d.mime !== "application/pdf";
  useEffect(() => {
    dialog.current?.showModal();
    const url = URL.createObjectURL(d.file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [d.file]);
  const apply = async (t: number) => {
    setTurns(t);
    setBusy(true);
    const [corners, ...more] = sides;
    await reshape(d.id, { corners, more, turns: t, by: "you" });
    setBusy(false);
  };
  const changed =
    sides.map((s) => line(s)).join("|") !==
      sidesOf(d)
        .map((s) => line(s))
        .join("|") || turns !== (d.page?.turns ?? 0);
  return (
    <dialog
      ref={dialog}
      className="wide paper-dialog"
      onClose={onClose}
      aria-labelledby="paper-title"
    >
      <header>
        <h2 id="paper-title">{kindName(d.kind)}</h2>
        <button className="btn" onClick={() => dialog.current?.close()}>
          {L("Close", "மூடு")}
        </button>
      </header>
      <div className="paper-sides">
        <figure>
          <figcaption>
            {picture
              ? L(
                  "Your photo. Drag a corner to correct it.",
                  "உங்கள் படம். மூலையை இழுத்துத் திருத்தலாம்.",
                )
              : L("Your file", "உங்கள் கோப்பு")}
          </figcaption>
          {picture
            ? src && (
                <Corners
                  src={src}
                  corners={sides[at]}
                  onChange={(c) => setSides(sides.with(at, c))}
                />
              )
            : d.thumb && <img src={d.thumb} alt="" />}
          {picture && (
            <div className="row tight sides">
              {sides.map((_, i) => (
                <button
                  key={i}
                  className="btn"
                  aria-pressed={i === at}
                  onClick={() => setAt(i)}
                >
                  {sides.length === 1
                    ? L("One page", "ஒரு பக்கம்")
                    : L(`Side ${i + 1}`, `பக்கம் ${i + 1}`)}
                </button>
              ))}
              {sides.length < 4 && (
                <button
                  className="btn quiet"
                  onClick={() => {
                    setSides([...sides, WHOLE]);
                    setAt(sides.length);
                  }}
                >
                  <Plus aria-hidden size={16} />
                  {L("Add a side", "பக்கம் சேர்")}
                </button>
              )}
              {sides.length > 1 && (
                <button
                  className="btn quiet"
                  onClick={() => {
                    setSides(sides.toSpliced(at, 1));
                    setAt(0);
                  }}
                >
                  {L("Remove this side", "இந்தப் பக்கத்தை நீக்கு")}
                </button>
              )}
            </div>
          )}
        </figure>
        <figure>
          <figcaption>{L("Clean page", "சீரான பக்கம்")}</figcaption>
          {d.cleanThumb && (
            <img
              className="clean-page"
              src={d.cleanThumb}
              alt={L("Clean page", "சீரான பக்கம்")}
            />
          )}
          {picture && (
            <div className="row">
              <button
                className="btn main"
                disabled={busy || !changed}
                onClick={() => void apply(turns)}
              >
                <ScanLine aria-hidden size={17} />
                {L("Use these corners", "இந்த மூலைகளைப் பயன்படுத்து")}
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() => void apply((turns + 1) % 4)}
              >
                <RotateCw aria-hidden size={17} />
                {L("Turn", "திருப்பு")}
              </button>
            </div>
          )}
        </figure>
      </div>
      {!["photo", "signature"].includes(d.kind ?? "") && (
        <table className="readings">
          <thead>
            <tr>
              <th>{L("Detail", "விவரம்")}</th>
              <th>{L("Used in checks", "சரிபார்ப்பில் பயன்படுவது")}</th>
              <th>{L("First reading", "முதல் வாசிப்பு")}</th>
              <th>{L("Second reading", "இரண்டாம் வாசிப்பு")}</th>
            </tr>
          </thead>
          <tbody>
            {FIELDS.map((key) => (
              <tr key={key}>
                <th scope="row">{inLang(lang, FIELD[key])}</th>
                <td>
                  <input
                    aria-label={inLang(lang, FIELD[key])}
                    value={d.fields[key] ?? ""}
                    maxLength={120}
                    autoComplete="off"
                    onChange={(e) =>
                      patchDoc(d.id, {
                        fields: { ...d.fields, [key]: e.target.value },
                        fieldSource: "typed",
                      })
                    }
                  />
                </td>
                <td>{d.readings.eye?.[key] ?? "–"}</td>
                <td>{d.readings.reader?.[key] ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="row">
        <label className="inline">
          {L("Whose document", "யாருடைய ஆவணம்")}
          <select
            value={d.role}
            onChange={(e) => patchDoc(d.id, { role: e.target.value })}
          >
            {Object.entries(ROLE).map(([id, text]) => (
              <option key={id} value={id}>
                {inLang(lang, text)}
              </option>
            ))}
          </select>
        </label>
        {ai === "live" && (
          <button
            className="btn"
            disabled={thinking}
            onClick={() => {
              dialog.current?.close();
              void readAgain([d.id]);
            }}
          >
            {L("Read again", "மீண்டும் படி")}
          </button>
        )}
      </div>
    </dialog>
  );
}
