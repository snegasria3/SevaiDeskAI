import { ArrowDown, ArrowUp, Download, RotateCw, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "../App";
import { Corners, Cropper, type Corner } from "../components/Cropper";
import { FilePick, PICTURES } from "../components/FilePick";
import { findCorners, toPortalType } from "../lib/enhance";
import { download, kb } from "../lib/export";
import {
  bytesOf,
  centreCrop,
  decode,
  encode,
  encodeWithin,
  FileProblem,
  fitScan,
  render,
  sniff,
  straighten,
} from "../lib/image";
import {
  buildPdf,
  cardSheet,
  compressPdf,
  pdfInfo,
  photoSheet,
  renderPages,
  sheetLayout,
  type PageItem,
} from "../lib/pdf";
import { parsePages } from "../lib/pages";
import type { Crop } from "../lib/types";
import { errorCode, useWorkspace } from "../lib/workspace";
import { ERROR, NOTE } from "../lib/words";
import { FixTool } from "./Fix";
import { TOOL_LIST } from "./toolList";

interface Made {
  blob: Blob;
  name: string;
  detail?: string;
  notes?: string[];
}

/** Runs one job at a time, shows its measured result and forgets it when inputs change. */
function useMaker() {
  const { L, lang } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<(Made & { url: string })[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () => () => made.forEach((m) => URL.revokeObjectURL(m.url)),
    [made],
  );
  const reset = () => {
    setMade([]);
    setError(null);
  };
  async function make(work: () => Promise<Made[]>) {
    setBusy(true);
    reset();
    try {
      setMade(
        (await work()).map((m) => ({ ...m, url: URL.createObjectURL(m.blob) })),
      );
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  }
  const view = (
    <div className="tool-result" aria-live="polite">
      {busy && <p>{L("Working…", "செய்து கொண்டிருக்கிறது…")}</p>}
      {error && (
        <p className="error" role="alert">
          {ERROR[error][lang]}
        </p>
      )}
      {made.map((m) => (
        <div key={m.name} className="made">
          {m.blob.type.startsWith("image/") && (
            <img src={m.url} alt={L("Result", "முடிவு")} />
          )}
          <p className="result">
            <strong>{kb(m.blob.size)}</strong>
            {m.detail && ` · ${m.detail}`}
          </p>
          {m.notes?.map((n) => (
            <p className="spec" key={n}>
              {NOTE[n][lang]}
            </p>
          ))}
          <button className="btn main" onClick={() => download(m.blob, m.name)}>
            <Download aria-hidden size={17} />
            {L("Download", "பதிவிறக்கு")}
          </button>
        </div>
      ))}
    </div>
  );
  return { busy, make, reset, view, setError };
}

interface Picture {
  file: File;
  url: string;
  width: number;
  height: number;
}

function usePicture(onError: (code: string | null) => void) {
  const [picture, setPicture] = useState<Picture | null>(null);
  useEffect(
    () => () => void (picture && URL.revokeObjectURL(picture.url)),
    [picture],
  );
  async function open(original: File): Promise<Picture | null> {
    onError(null);
    try {
      const file = await toPortalType(original);
      const bitmap = await decode(file);
      const p = {
        file,
        url: URL.createObjectURL(file),
        width: bitmap.width,
        height: bitmap.height,
      };
      bitmap.close();
      setPicture(p);
      return p;
    } catch (e) {
      onError(errorCode(e));
      return null;
    }
  }
  return { picture, open };
}

async function asPdf(file: File): Promise<{ file: File; pages: number }> {
  if (sniff(await bytesOf(file)) !== "application/pdf")
    throw new FileProblem("type");
  return { file, pages: (await pdfInfo(file)).pages };
}

const number = (text: string) => (Number(text) > 0 ? Number(text) : null);

function Num({
  label,
  value,
  set,
  unit,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  unit?: string;
}) {
  return (
    <label>
      {label}
      <span className="unit">
        <input
          inputMode="decimal"
          value={value}
          maxLength={6}
          onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ""))}
        />
        {unit}
      </span>
    </label>
  );
}

const IMAGES = PICTURES;

function PhotoTool() {
  const { L, toolTarget } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const [unit, setUnit] = useState("px");
  const [w, setW] = useState("");
  const [h, setH] = useState("");
  const [dpi, setDpi] = useState("200");
  const [min, setMin] = useState("");
  const [max, setMax] = useState(toolTarget ? String(toolTarget) : "");
  const [format, setFormat] = useState<"image/jpeg" | "image/png">(
    "image/jpeg",
  );
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, w: 1, h: 1 });
  const scale =
    unit === "px" ? 1 : (Number(dpi) || 200) / (unit === "mm" ? 25.4 : 2.54);
  const width = number(w) && Math.round(number(w)! * scale);
  const height = number(h) && Math.round(number(h)! * scale);
  const ratio = width && height ? width / height : null;
  useEffect(() => {
    if (picture)
      setCrop(
        ratio
          ? centreCrop(picture.width, picture.height, ratio)
          : { x: 0, y: 0, w: 1, h: 1 },
      );
  }, [picture, ratio]);
  useEffect(reset, [w, h, unit, dpi, min, max, crop, format, picture]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = () =>
    make(async () => {
      const bitmap = await decode(picture!.file);
      try {
        const top = number(max) && number(max)! * 1000;
        const low = number(min) && number(min)! * 1024;
        if (
          (width ?? 0) > 6000 ||
          (height ?? 0) > 6000 ||
          (top && low && low > top)
        )
          throw new FileProblem("impossible");
        const cw = crop.w * bitmap.width;
        const ch = crop.h * bitmap.height;
        let ow = width ?? (height ? (height * cw) / ch : cw);
        let oh = height ?? (width ? (width * ch) / cw : ch);
        const fixed = Boolean(width || height);
        for (;;) {
          const canvas = render(bitmap, { width: ow, height: oh, crop });
          const size = `${canvas.width}×${canvas.height} px`;
          if (format === "image/png") {
            const blob = await encode(canvas, format);
            if (!top || blob.size <= top)
              return [{ blob, name: "photo.png", detail: size }];
          } else {
            const fit = await encodeWithin(canvas, {
              min: low,
              max: top,
              dpi: Number(dpi) || null,
            });
            if (fit)
              return [
                {
                  blob: fit.blob,
                  name: "photo.jpg",
                  detail: size,
                  notes: fit.padded ? ["padded"] : [],
                },
              ];
          }
          if (fixed || Math.max(ow, oh) < 200)
            throw new FileProblem("impossible");
          ow *= 0.85;
          oh *= 0.85;
        }
      } finally {
        bitmap.close();
      }
    });
  return (
    <>
      <FilePick
        multiple={false}
        accept={IMAGES}
        label={L("Choose a photo or signature", "போட்டோ அல்லது கையொப்பம்")}
        onFiles={([f]) => void open(f)}
      />
      {picture && (
        <Cropper
          src={picture.url}
          crop={crop}
          ratio={ratio}
          imageRatio={picture.width / picture.height}
          onChange={setCrop}
        />
      )}
      <div className="fields">
        <Num label={L("Width", "அகலம்")} value={w} set={setW} />
        <Num label={L("Height", "உயரம்")} value={h} set={setH} />
        <label>
          {L("Unit", "அலகு")}
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="px">px</option>
            <option value="mm">mm</option>
            <option value="cm">cm</option>
          </select>
        </label>
        <Num label="DPI" value={dpi} set={setDpi} />
        <Num
          label={L("At least", "குறைந்தது")}
          value={min}
          set={setMin}
          unit="KB"
        />
        <Num
          label={L("At most", "அதிகபட்சம்")}
          value={max}
          set={setMax}
          unit="KB"
        />
        <label>
          {L("Format", "வடிவம்")}
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
          >
            <option value="image/jpeg">JPG</option>
            <option value="image/png">PNG</option>
          </select>
        </label>
      </div>
      <p className="hint">
        {L(
          "Copy the sizes from the official notice. Leave a box empty if there is no rule.",
          "அதிகாரப்பூர்வ அறிவிப்பில் உள்ள அளவுகளை உள்ளிடவும். விதி இல்லையெனில் காலியாக விடவும்.",
        )}
      </p>
      <button
        className="btn main"
        disabled={!picture || busy}
        onClick={() => void run()}
      >
        {L("Make the photo", "போட்டோவைத் தயாரி")}
      </button>
      {view}
    </>
  );
}

function SheetTool() {
  const { L } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const [paper, setPaper] = useState<"a4" | "4x6">("a4");
  const [w, setW] = useState("35");
  const [h, setH] = useState("45");
  const [copies, setCopies] = useState("8");
  const [marks, setMarks] = useState(true);
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, w: 1, h: 1 });
  const size: [number, number] = [number(w) ?? 35, number(h) ?? 45];
  const ratio = size[0] / size[1];
  const options = {
    paper,
    photoMm: size,
    copies: Math.floor(number(copies) ?? 1),
    gapMm: 3,
    marks,
  };
  const { room, spots } = sheetLayout(options);
  useEffect(() => {
    if (picture) setCrop(centreCrop(picture.width, picture.height, ratio));
  }, [picture, ratio]);
  useEffect(reset, [paper, w, h, copies, marks, crop, picture]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <FilePick
        multiple={false}
        accept={IMAGES}
        label={L("Choose a photo", "போட்டோவைத் தேர்வு செய்")}
        onFiles={([f]) => void open(f)}
      />
      {picture && (
        <Cropper
          src={picture.url}
          crop={crop}
          ratio={ratio}
          imageRatio={picture.width / picture.height}
          onChange={setCrop}
        />
      )}
      <div className="fields">
        <label>
          {L("Paper", "தாள்")}
          <select
            value={paper}
            onChange={(e) => setPaper(e.target.value as "a4" | "4x6")}
          >
            <option value="a4">A4</option>
            <option value="4x6">4×6 inch</option>
          </select>
        </label>
        <Num
          label={L("Photo width", "படத்தின் அகலம்")}
          value={w}
          set={setW}
          unit="mm"
        />
        <Num
          label={L("Photo height", "படத்தின் உயரம்")}
          value={h}
          set={setH}
          unit="mm"
        />
        <Num label={L("Copies", "நகல்கள்")} value={copies} set={setCopies} />
        <label className="check">
          <input
            type="checkbox"
            checked={marks}
            onChange={(e) => setMarks(e.target.checked)}
          />
          {L("Cutting lines", "வெட்டும் கோடுகள்")}
        </label>
      </div>
      <p className="hint">
        {L(
          `${spots.length} copies. This paper holds ${room}. Print at “Actual size” or 100%.`,
          `${spots.length} நகல்கள். இந்தத் தாளில் ${room} பொருந்தும். “Actual size” அல்லது 100% அளவில் அச்சிடவும்.`,
        )}
      </p>
      <button
        className="btn main"
        disabled={!picture || busy || !spots.length}
        onClick={() =>
          void make(async () => {
            const bitmap = await decode(picture!.file);
            const canvas = render(bitmap, {
              width: (size[0] / 25.4) * 300,
              height: (size[1] / 25.4) * 300,
              crop,
            });
            bitmap.close();
            const blob = await photoSheet(
              (await encodeWithin(canvas, {}))!.blob,
              options,
            );
            return [
              {
                blob,
                name: "photo-sheet.pdf",
                detail: `${spots.length} × ${size[0]}×${size[1]} mm`,
              },
            ];
          })
        }
      >
        {L("Make the sheet", "தாளைத் தயாரி")}
      </button>
      {view}
    </>
  );
}

function MergeTool() {
  const { L } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const [pages, setPages] = useState<
    (PageItem & { key: number; name: string })[]
  >([]);
  const change = (next: typeof pages) => {
    reset();
    setPages(next);
  };
  async function add(files: File[]) {
    const next = [...pages];
    let key = Math.max(0, ...next.map((p) => p.key));
    try {
      for (const file of files) {
        const mime = sniff(await bytesOf(file));
        if (!mime) throw new FileProblem("type");
        const count =
          mime === "application/pdf" ? (await pdfInfo(file)).pages : 1;
        if (next.length + count > 100) throw new FileProblem("pages");
        for (let page = 0; page < count; page++)
          next.push({
            key: ++key,
            blob: file,
            mime,
            page,
            turns: 0,
            name: count > 1 ? `${file.name} · ${page + 1}` : file.name,
          });
      }
      change(next);
    } catch (e) {
      change(next);
      setError(errorCode(e));
    }
  }
  const swap = (a: number, b: number) => {
    const next = [...pages];
    [next[a], next[b]] = [next[b], next[a]];
    change(next);
  };
  return (
    <>
      <FilePick
        label={L("Add PDFs or pictures", "PDF அல்லது படங்களைச் சேர்")}
        onFiles={(f) => void add(f)}
      />
      <ol className="page-list">
        {pages.map((p, i) => (
          <li key={p.key}>
            <span className="grow fname">{p.name}</span>
            {p.turns % 4 > 0 && (
              <span className="tag">{(p.turns % 4) * 90}°</span>
            )}
            <button
              className="btn icon"
              disabled={!i}
              aria-label={L(`Move page ${i + 1} up`, `பக்கம் ${i + 1} மேலே`)}
              onClick={() => swap(i, i - 1)}
            >
              <ArrowUp aria-hidden size={16} />
            </button>
            <button
              className="btn icon"
              disabled={i === pages.length - 1}
              aria-label={L(`Move page ${i + 1} down`, `பக்கம் ${i + 1} கீழே`)}
              onClick={() => swap(i, i + 1)}
            >
              <ArrowDown aria-hidden size={16} />
            </button>
            <button
              className="btn icon"
              aria-label={L(`Rotate page ${i + 1}`, `பக்கம் ${i + 1} சுழற்று`)}
              onClick={() =>
                change(
                  pages.map((x) =>
                    x === p ? { ...x, turns: x.turns + 1 } : x,
                  ),
                )
              }
            >
              <RotateCw aria-hidden size={16} />
            </button>
            <button
              className="btn icon"
              aria-label={L(`Remove page ${i + 1}`, `பக்கம் ${i + 1} நீக்கு`)}
              onClick={() => change(pages.filter((x) => x !== p))}
            >
              <X aria-hidden size={16} />
            </button>
          </li>
        ))}
      </ol>
      <button
        className="btn main"
        disabled={!pages.length || busy}
        onClick={() =>
          void make(async () => [
            {
              blob: await buildPdf(pages),
              name: "joined.pdf",
              detail: L(`${pages.length} pages`, `${pages.length} பக்கங்கள்`),
            },
          ])
        }
      >
        {L("Join into one PDF", "ஒரே PDF ஆக இணை")}
      </button>
      {view}
    </>
  );
}

function SplitTool() {
  const { L } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const [pdf, setPdf] = useState<{ file: File; pages: number } | null>(null);
  const [text, setText] = useState("");
  const chosen = pdf && parsePages(text, pdf.pages);
  const pick = (f: File) => {
    reset();
    setPdf(null);
    asPdf(f).then(setPdf, (e) => setError(errorCode(e)));
  };
  return (
    <>
      <FilePick
        multiple={false}
        accept="application/pdf"
        label={L("Choose a PDF", "PDF-ஐத் தேர்வு செய்")}
        onFiles={([f]) => pick(f)}
      />
      {pdf && (
        <div className="fields">
          <label>
            {L(
              `Pages to keep (1 to ${pdf.pages})`,
              `வைக்க வேண்டிய பக்கங்கள் (1 முதல் ${pdf.pages})`,
            )}
            <input
              value={text}
              placeholder="1-2, 4"
              onChange={(e) => {
                reset();
                setText(e.target.value);
              }}
            />
          </label>
        </div>
      )}
      {pdf && text && !chosen && (
        <p className="error">
          {L(
            "Use page numbers such as 1-2, 4.",
            "1-2, 4 போன்ற பக்க எண்களை உள்ளிடவும்.",
          )}
        </p>
      )}
      <button
        className="btn main"
        disabled={!chosen || busy}
        onClick={() =>
          void make(async () => [
            {
              blob: await buildPdf(
                chosen!.map((page) => ({
                  blob: pdf!.file,
                  mime: "application/pdf",
                  page,
                  turns: 0,
                })),
              ),
              name: "pages.pdf",
              detail: L(`${chosen!.length} pages`, `${chosen!.length} பக்கங்கள்`),
            },
          ])
        }
      >
        {L("Make a PDF of these pages", "இந்தப் பக்கங்களை PDF ஆக்கு")}
      </button>
      {view}
    </>
  );
}

function CompressTool() {
  const { L, toolTarget } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const [pdf, setPdf] = useState<{ file: File; pages: number } | null>(null);
  const [max, setMax] = useState(toolTarget ? String(toolTarget) : "200");
  const pick = (f: File) => {
    reset();
    setPdf(null);
    asPdf(f).then(setPdf, (e) => setError(errorCode(e)));
  };
  return (
    <>
      <FilePick
        multiple={false}
        accept="application/pdf"
        label={L("Choose a PDF", "PDF-ஐத் தேர்வு செய்")}
        onFiles={([f]) => pick(f)}
      />
      {pdf && (
        <p>
          {pdf.file.name}: {kb(pdf.file.size)},{" "}
          {L(`${pdf.pages} pages`, `${pdf.pages} பக்கங்கள்`)}
        </p>
      )}
      <div className="fields">
        <Num
          label={L("Largest size allowed", "அனுமதிக்கப்பட்ட அதிகபட்ச அளவு")}
          value={max}
          unit="KB"
          set={(v) => {
            reset();
            setMax(v);
          }}
        />
      </div>
      <button
        className="btn main"
        disabled={!pdf || !number(max) || busy}
        onClick={() =>
          void make(async () => {
            const out = await compressPdf(pdf!.file, number(max)! * 1000);
            const notes = [
              out.flattened
                ? "flattened"
                : out.blob === pdf!.file
                  ? "unchanged"
                  : "compressed",
            ];
            return [{ blob: out.blob, name: "smaller.pdf", notes }];
          })
        }
      >
        {L("Make it smaller", "அளவைக் குறை")}
      </button>
      {view}
    </>
  );
}

function ScanTool() {
  const { L } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const start: Corner[] = [
    { x: 0.05, y: 0.05 },
    { x: 0.95, y: 0.05 },
    { x: 0.95, y: 0.95 },
    { x: 0.05, y: 0.95 },
  ];
  const [corners, setCorners] = useState(start);
  const [grey, setGrey] = useState(false);
  const [contrast, setContrast] = useState(100);
  const [max, setMax] = useState("");
  useEffect(reset, [corners, grey, contrast, max, picture]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <FilePick
        multiple={false}
        accept={IMAGES}
        label={L("Choose a scan or photo of a page", "ஸ்கேன் அல்லது பக்கத்தின் படம்")}
        onFiles={([f]) =>
          void open(f).then(async (p) => {
            setCorners((p && (await findCorners(p.file))) ?? start);
          })
        }
      />
      {picture && (
        <>
          <p className="hint">
            {L(
              "The page corners are found for you. Drag a dot if one is wrong, and keep seals and QR codes inside.",
              "பக்கத்தின் மூலைகள் தானாகக் கண்டறியப்படும். தவறாக இருந்தால் புள்ளியை நகர்த்தவும். முத்திரை, QR உள்ளே இருக்க வேண்டும்.",
            )}
          </p>
          <Corners src={picture.url} corners={corners} onChange={setCorners} />
        </>
      )}
      <div className="fields">
        <label className="check">
          <input
            type="checkbox"
            checked={grey}
            onChange={(e) => setGrey(e.target.checked)}
          />
          {L("Black and white", "கருப்பு வெள்ளை")}
        </label>
        <label>
          {L("Contrast", "வேறுபாடு")}: {contrast}%
          <input
            type="range"
            min={80}
            max={180}
            value={contrast}
            onChange={(e) => setContrast(Number(e.target.value))}
          />
        </label>
        <Num
          label={L("At most", "அதிகபட்சம்")}
          value={max}
          set={setMax}
          unit="KB"
        />
      </div>
      <button
        className="btn main"
        disabled={!picture || busy}
        onClick={() =>
          void make(async () => {
            const bitmap = await decode(picture!.file);
            const flat = straighten(bitmap, corners);
            bitmap.close();
            const fit = await fitScan(
              flat,
              number(max) && number(max)! * 1000,
              { grey, contrast: contrast / 100 },
            );
            return [
              {
                blob: fit.blob,
                name: "scan.jpg",
                detail: `${fit.width}×${fit.height} px`,
              },
            ];
          })
        }
      >
        {L("Straighten", "நேராக்கு")}
      </button>
      {view}
    </>
  );
}

function CardTool() {
  const { L } = useWorkspace();
  const { busy, make, reset, view } = useMaker();
  const [sides, setSides] = useState<(File | null)[]>([null, null]);
  const names = [L("Front side", "முன் பக்கம்"), L("Back side", "பின் பக்கம்")];
  return (
    <>
      <p className="hint">
        {L(
          "Print a card the customer brought, at its real size.",
          "வாடிக்கையாளர் கொண்டுவந்த அட்டையை அதன் உண்மையான அளவில் அச்சிடலாம்.",
        )}
      </p>
      {names.map((name, i) => (
        <div key={i}>
          <FilePick
            multiple={false}
            accept={IMAGES}
            label={sides[i] ? `${name}: ${sides[i].name}` : name}
            onFiles={([f]) => {
              reset();
              setSides(sides.map((s, k) => (k === i ? f : s)));
            }}
          />
        </div>
      ))}
      <button
        className="btn main"
        disabled={!sides[0] || !sides[1] || busy}
        onClick={() =>
          void make(async () => [
            {
              blob: await cardSheet(sides[0]!, sides[1]!),
              name: "card-a4.pdf",
              detail: "A4",
            },
          ])
        }
      >
        {L("Make the A4 page", "A4 பக்கத்தைத் தயாரி")}
      </button>
      {view}
    </>
  );
}

function ImagesTool() {
  const { L } = useWorkspace();
  const { busy, make, view } = useMaker();
  return (
    <>
      <FilePick
        multiple={false}
        accept="application/pdf"
        disabled={busy}
        label={L("Choose a PDF", "PDF-ஐத் தேர்வு செய்")}
        onFiles={([f]) =>
          void make(async () => {
            const { pages } = await asPdf(f);
            if (pages > 20) throw new FileProblem("pages");
            const out: Made[] = [];
            await renderPages(f, 1754, async (canvas, i) => {
              out.push({
                blob: await encode(canvas, "image/jpeg", 0.9),
                name: `page-${i}.jpg`,
                detail: L(`Page ${i}`, `பக்கம் ${i}`),
              });
            });
            return out;
          })
        }
      />
      {view}
    </>
  );
}

const VIEWS: Record<string, () => ReactNode> = {
  fix: FixTool,
  photo: PhotoTool,
  sheet: SheetTool,
  merge: MergeTool,
  split: SplitTool,
  compress: CompressTool,
  scan: ScanTool,
  idcard: CardTool,
  images: ImagesTool,
};

export function Tools({ name }: { name?: string }) {
  const { L, lang } = useWorkspace();
  const current = TOOL_LIST.find((t) => t.id === name) ?? TOOL_LIST[0];
  const View = VIEWS[current.id];
  return (
    <div className="tools">
      <nav aria-label={L("Tools", "கருவிகள்")}>
        {TOOL_LIST.map((t) => (
          <Link key={t.id} to={"/tools/" + t.id} current={t === current}>
            <t.icon aria-hidden size={18} />
            {t[lang]}
          </Link>
        ))}
      </nav>
      <section className="tool" aria-labelledby="tool-title">
        <h1 id="tool-title">{current[lang]}</h1>
        <p className="hint">
          {L(
            "Works inside this tab. Nothing is uploaded.",
            "இந்தப் பக்கத்திலேயே வேலை செய்யும். எதுவும் பதிவேற்றப்படாது.",
          )}
        </p>
        <View key={current.id} />
      </section>
    </div>
  );
}
