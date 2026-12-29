import { Download, Printer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { errorCode } from "../../lib/case";
import type { Customer } from "../../lib/details";
import { toPortalType } from "../../lib/enhance";
import { download, kb } from "../../lib/export";
import { bytesOf, decode, encode, FileProblem, sniff } from "../../lib/image";
import { pdfInfo, renderPages } from "../../lib/pdf";
import { printFile } from "../../lib/print";
import { useFeed, useInChat } from "../../lib/toolFeed";
import { ERROR, NOTE } from "../../lib/words";
import { findPortrait, portraitCrop } from "../../lib/portrait";
import type { Crop, Portrait } from "../../lib/types";
import { useWorkspace } from "../../lib/workspace";
import { inLang } from "../../lib/lang";

export interface Made {
  blob: Blob;
  name: string;
  detail?: string;
  notes?: string[];
  /** Made to be printed, so that button comes first. */
  print?: boolean;
  /** A picture of it, when the file itself is a PDF. */
  look?: Blob;
  reviewed?: boolean;
}

function PdfPreview({ blob, name }: Pick<Made, "blob" | "name">) {
  const { L } = useWorkspace();
  const [shown, setShown] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!shown) return;
    let active = true;
    let url = "";
    void firstPage(new File([blob], name, { type: "application/pdf" }), 1000)
      .then((page) => {
        if (!active) return;
        url = URL.createObjectURL(page);
        setPreview(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [blob, name, shown]);
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) setShown(true);
      }}
    >
      <summary>{L("Preview first page", "முதல் பக்கத்தைக் காண்க")}</summary>
      {preview ? (
        <img src={preview} alt={L("First page", "முதல் பக்கம்")} />
      ) : (
        <p className="hint" role="status">
          {failed
            ? L(
                "Preview unavailable. You can still download the file.",
                "முன்னோட்டம் கிடைக்கவில்லை. கோப்பைப் பதிவிறக்கலாம்.",
              )
            : L("Opening preview…", "முன்னோட்டம் திறக்கப்படுகிறது…")}
        </p>
      )}
    </details>
  );
}

/** Runs one job at a time, shows its measured result and forgets it when inputs change. */
export function useMaker() {
  const { L, lang } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const inChat = useInChat();
  const [made, setMade] = useState<(Made & { url: string })[]>([]);
  const [error, setError] = useState<string | null>(null);
  const revision = useRef(0);
  const run = useRef(0);
  const place = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => made.forEach((m) => URL.revokeObjectURL(m.url)),
    [made],
  );
  // In the talk the result may land below the edge of the screen.
  const reveal = () => {
    if (inChat)
      place.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  useEffect(() => {
    if (made.length) reveal();
  }, [made]); // eslint-disable-line react-hooks/exhaustive-deps
  const reset = () => {
    revision.current++;
    setMade([]);
    setError(null);
  };
  async function make(work: () => Promise<Made[]>) {
    const active = ++run.current;
    setBusy(true);
    reset();
    const input = revision.current;
    try {
      const result = await work();
      if (input !== revision.current) return;
      setMade(
        result.map((m) => ({
          ...m,
          url: URL.createObjectURL(m.look ?? m.blob),
        })),
      );
    } catch (e) {
      if (input === revision.current) setError(errorCode(e));
    } finally {
      if (active === run.current) setBusy(false);
    }
  }
  const view = (
    <div className="tool-result" aria-live="polite" ref={place}>
      {busy && <p>{L("Working…", "செய்து கொண்டிருக்கிறது…")}</p>}
      {error && (
        <p className="error" role="alert">
          {inLang(lang, ERROR[error])}
        </p>
      )}
      {made.map((m) => (
        <div key={m.name} className="made">
          {(m.look ?? m.blob).type.startsWith("image/") && (
            <img src={m.url} alt={L("Result", "முடிவு")} onLoad={reveal} />
          )}
          {inChat &&
            !m.look &&
            !m.reviewed &&
            m.blob.type === "application/pdf" && (
              <PdfPreview key={m.url} blob={m.blob} name={m.name} />
            )}
          <p className="result">
            <strong>{kb(m.blob.size)}</strong>
            {m.detail && ` · ${m.detail}`}
          </p>
          {m.notes?.map((n) => (
            <p className="spec" key={n}>
              {inLang(lang, NOTE[n])}
            </p>
          ))}
          <div className="row">
            {m.print && (
              <button
                className="btn main"
                onClick={() =>
                  void printFile(m.blob, m.name).catch((e: unknown) =>
                    setError(errorCode(e)),
                  )
                }
              >
                <Printer aria-hidden size={17} />
                {L("Print", "அச்சிடு")}
              </button>
            )}
            <button
              className={"btn" + (m.print ? "" : " main")}
              onClick={() => download(m.blob, m.name)}
            >
              <Download aria-hidden size={17} />
              {L("Download", "பதிவிறக்கு")}
            </button>
          </div>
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

export function usePicture(onError: (code: string | null) => void) {
  const [picture, setPicture] = useState<Picture | null>(null);
  const latest = useRef(0);
  useEffect(
    () => () => void (picture && URL.revokeObjectURL(picture.url)),
    [picture],
  );
  async function open(original: File): Promise<Picture | null> {
    const current = ++latest.current;
    setPicture(null);
    onError(null);
    try {
      const pdf = sniff(await bytesOf(original)) === "application/pdf";
      const file = pdf
        ? await firstPage(original)
        : await toPortalType(original);
      const bitmap = await decode(file);
      if (current !== latest.current) {
        bitmap.close();
        return null;
      }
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
      if (current === latest.current) onError(errorCode(e));
      return null;
    }
  }
  return { picture, open };
}

const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };
/**
 * What to cut from a photo of a person. The head is found once for each picture; another size
 * only cuts it again. `ratio` null means the picture is not a portrait, so nothing is looked for.
 */
export function usePortrait(
  picture: Picture | null,
  ratio: number | null,
  share: number,
) {
  const { ai, settings } = useWorkspace();
  const [found, setFound] = useState<{ of: Picture; at: Portrait } | null>(
    null,
  );
  const [crop, setCrop] = useState(WHOLE);
  const wanted = ratio !== null;
  const mayAsk = ai === "live" && settings.readPapers;
  const known = found !== null && found.of === picture;
  useEffect(() => {
    if (!picture || !wanted || known) return;
    const stop = new AbortController();
    void findPortrait(picture.file, mayAsk, stop.signal)
      .catch(() => ({ photo: null, head: null }))
      .then((at) => {
        if (!stop.signal.aborted) setFound({ of: picture, at });
      });
    return () => stop.abort();
  }, [known, mayAsk, picture, wanted]);
  useEffect(() => {
    setCrop(
      picture && ratio && known
        ? portraitCrop(found.at, picture.width, picture.height, ratio, share)
        : WHOLE,
    );
  }, [found, known, picture, ratio, share]);
  return {
    crop,
    setCrop,
    /** Where the photo is in the picture, without rulers and frame. */
    photo: (known && found.at.photo) || WHOLE,
    ready: Boolean(picture && (known || !wanted)),
  };
}

/** The first page of a PDF as a picture, so an e-Aadhaar can be used like a photo of the card. */
async function firstPage(pdf: File, longSide = 2200): Promise<File> {
  const pages: Blob[] = [];
  await renderPages(
    pdf,
    longSide,
    async (canvas) => void pages.push(await encode(canvas, "image/png")),
    1,
  );
  if (!pages.length) throw new FileProblem("damaged");
  return new File([pages[0]], pdf.name.replace(/\.pdf$/i, ".png"), {
    type: "image/png",
  });
}

/** Fills a tool from a saved customer. In the chat the named customer is taken at once. */
export function CustomerPick({ onPick }: { onPick: (c: Customer) => void }) {
  const { L, customers } = useWorkspace();
  const { customer } = useFeed();
  const [chosen, setChosen] = useState("");
  const taken = useRef(false);
  useEffect(() => {
    const c = customers.find((x) => x.id === customer);
    if (!c || taken.current) return;
    taken.current = true;
    setChosen(c.id);
    onPick(c);
  }, [customer, customers, onPick]);
  if (!customers.length) return null;
  return (
    <label className="inline">
      {L("From Customers", "வாடிக்கையாளர் பட்டியலிலிருந்து")}
      <select
        value={chosen}
        onChange={(e) => {
          setChosen(e.target.value);
          const c = customers.find((x) => x.id === e.target.value);
          if (c) onPick(c);
        }}
      >
        <option value="">{L("Choose…", "தேர்வு செய்…")}</option>
        {customers.map((c) => (
          <option key={c.id} value={c.id}>
            {c.fields.name || c.fields.mobile || L("No name", "பெயர் இல்லை")}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The newest photo of a customer, as a file for a tool. */
export function photoOf(c: Customer): File | null {
  const f = c.files.find((x) => x.kind === "photo");
  const blob = f?.master ?? f?.blob;
  return blob ? new File([blob], "photo.jpg", { type: blob.type }) : null;
}

export async function asPdf(
  file: File,
): Promise<{ file: File; pages: number }> {
  if (sniff(await bytesOf(file)) !== "application/pdf")
    throw new FileProblem("type");
  return { file, pages: (await pdfInfo(file)).pages };
}

export const number = (text: string) =>
  Number(text) > 0 ? Number(text) : null;

export function Num({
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
