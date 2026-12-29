import {
  Check,
  Download,
  FileText,
  LoaderCircle,
  RotateCw,
  TriangleAlert,
  X,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Compare } from "../../components/Compare";
import { FilePick } from "../../components/FilePick";
import { errorCode } from "../../lib/case";
import {
  autoFix,
  toPortalType,
  type Fixed,
  type Kind,
} from "../../lib/enhance";
import { download, kb } from "../../lib/export";
import { bytesOf, FileProblem, MAX_FILE, sniff } from "../../lib/image";
import { compressPdf, pdfInfo, scansToPdf } from "../../lib/pdf";
import { pagesText } from "../../lib/limits";
import { ERROR, NOTE, QUALITY } from "../../lib/words";
import { useFeed, useGiven, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";
import { inLang } from "../../lib/lang";

interface Item {
  id: number;
  name: string;
  file: File;
  pdf: boolean;
  kind: Kind | "auto";
  turns: number;
  source: string;
  state: "working" | "done" | "failed";
  error?: string;
  result?: Fixed & { kind: Kind };
  made?: { blob: Blob; url: string; pages?: number; steps: string[] };
}

const LIMITS = [50, 100, 200, 500];

/** Drop anything: every file is opened, cleaned and brought under one size limit. */
export function FixTool() {
  const { L, lang } = useWorkspace();
  const inChat = useInChat();
  const { target, values } = useFeed();
  const chatLimit =
    values.max === "none" ? null : Number(values.max) || target || 200;
  const [items, setItems] = useState<Item[]>([]);
  const [max, setMax] = useState<number | null>(target ?? 200);
  const group = useId();
  const [custom, setCustom] = useState("");
  const [failed, setFailed] = useState<{ name: string; code: string }[]>([]);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const next = useRef(1);
  const all = useRef<Item[]>([]);
  const versions = useRef(new Map<number, number>());
  const urls = useRef(new Set<string>());

  const change = useCallback((f: (list: Item[]) => Item[]) => {
    all.current = f(all.current);
    setItems(all.current);
  }, []);
  const link = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    return url;
  };
  useEffect(() => {
    const kept = urls.current;
    return () => kept.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const work = useCallback(
    async (id: number, limit: number | null) => {
      const version = (versions.current.get(id) ?? 0) + 1;
      versions.current.set(id, version);
      const item = all.current.find((i) => i.id === id);
      if (!item) return;
      const put = (patch: Partial<Item>) => {
        if (versions.current.get(id) !== version) return;
        change((list) =>
          list.map((i) => (i.id === id ? { ...i, ...patch } : i)),
        );
      };
      put({ state: "working", error: undefined });
      try {
        const top = limit && limit * 1000;
        if (item.pdf) {
          const { pages } = await pdfInfo(item.file);
          if (!top || item.file.size <= top)
            put({
              state: "done",
              made: {
                blob: item.file,
                url: item.source,
                pages,
                steps: ["unchanged"],
              },
            });
          else {
            const out = await compressPdf(item.file, top);
            put({
              state: "done",
              made: {
                blob: out.blob,
                url: link(out.blob),
                pages,
                steps: [out.flattened ? "flattened" : "compressed"],
              },
            });
          }
          return;
        }
        const result = await autoFix(item.file, item.kind, top, item.turns);
        put({
          state: "done",
          result,
          made: {
            blob: result.blob,
            url: link(result.blob),
            steps: result.steps,
          },
        });
      } catch (error) {
        put({ state: "failed", error: errorCode(error), made: undefined });
      }
    },
    [change],
  );

  const add = useCallback(
    async (files: File[], limit: number | null) => {
      setFailed([]);
      setJoinError(null);
      for (const original of files) {
        try {
          if (!original.size || original.size > MAX_FILE)
            throw new FileProblem("size");
          if (all.current.length >= 30) throw new FileProblem("pages");
          const file = await toPortalType(original);
          const mime = sniff(await bytesOf(file));
          if (!mime) throw new FileProblem("type");
          const id = next.current++;
          change((list) => [
            ...list,
            {
              id,
              name: original.name,
              file: new File([file], original.name, { type: mime }),
              pdf: mime === "application/pdf",
              kind: "auto",
              turns: 0,
              source: link(file.slice(0, file.size, mime)),
              state: "working",
            },
          ]);
          await work(id, limit);
        } catch (error) {
          setFailed((f) => [
            ...f,
            { name: original.name, code: errorCode(error) },
          ]);
        }
      }
    },
    [change, work],
  );

  useEffect(() => {
    if (!inChat) return;
    for (const item of [...all.current]) void work(item.id, chatLimit);
  }, [chatLimit, inChat, work]);
  useGiven((files) => void add(files, inChat ? chatLimit : max));

  async function limitTo(value: number | null) {
    setMax(value);
    setJoinError(null);
    for (const item of [...all.current]) await work(item.id, value);
  }
  const edit = (id: number, patch: Partial<Item>) => {
    change((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    void work(id, max);
  };
  const outName = (i: Item) =>
    i.name.replace(/\.\w+$/, "") + "-ready" + (i.pdf ? ".pdf" : ".jpg");
  const ready = items.filter((i) => i.state === "done" && i.made);
  const pictures = ready.filter((i) => !i.pdf);
  const busy = items.some((i) => i.state === "working");

  async function zip() {
    const { zipSync } = await import("fflate");
    const files: Record<string, Uint8Array> = {};
    for (const [n, i] of ready.entries())
      files[`${String(n + 1).padStart(2, "0")}-${outName(i)}`] = await bytesOf(
        i.made!.blob,
      );
    download(
      new Blob([zipSync(files, { level: 0 }) as BlobPart], {
        type: "application/zip",
      }),
      "ready-files.zip",
    );
  }
  async function join() {
    setJoining(true);
    setJoinError(null);
    try {
      const pages = await Promise.all(
        pictures.map(
          async (i) => (await autoFix(i.file, i.kind, null, i.turns)).blob,
        ),
      );
      download(await scansToPdf(pages, max && max * 1000), "ready-pages.pdf");
    } catch (error) {
      setJoinError(errorCode(error));
    } finally {
      setJoining(false);
    }
  }

  if (inChat)
    return (
      <div className="tool-result" aria-live="polite">
        {busy && <p>{L("Cleaning and sizing…", "சீராக்கி அளவு மாற்றுகிறது…")}</p>}
        {failed.map((f) => (
          <p key={f.name} className="error" role="alert">
            {f.name}: {inLang(lang, ERROR[f.code])}
          </p>
        ))}
        {items
          .filter((i) => i.state === "failed")
          .map((i) => (
            <p key={i.id} className="error" role="alert">
              {i.name}: {inLang(lang, ERROR[i.error!])}
            </p>
          ))}
        {ready.map((i) => (
          <div key={i.id} className="made">
            {!i.pdf && <img src={i.made!.url} alt={L("Result", "முடிவு")} />}
            <p className="result">
              {i.name} · {kb(i.made!.blob.size)}
            </p>
            <button
              className="btn main"
              onClick={() => download(i.made!.blob, outName(i))}
            >
              <Download aria-hidden size={17} />
              {L("Download", "பதிவிறக்கு")}
            </button>
          </div>
        ))}
        {ready.length > 1 && (
          <button className="btn" disabled={busy} onClick={() => void zip()}>
            {L("Download all (ZIP)", "அனைத்தையும் பதிவிறக்கு (ZIP)")}
          </button>
        )}
      </div>
    );
  return (
    <>
      <fieldset>
        <legend>
          {L("Largest size for each file", "ஒவ்வொரு கோப்பின் அதிகபட்ச அளவு")}
        </legend>
        <div className="choices">
          {[...LIMITS, null].map((v) => (
            <label key={String(v)}>
              <input
                type="radio"
                name={group}
                checked={!custom && max === v}
                onChange={() => {
                  setCustom("");
                  void limitTo(v);
                }}
              />
              {v ? `${v} KB` : L("No limit", "வரம்பு இல்லை")}
            </label>
          ))}
          <label className="custom">
            {L("Other", "வேறு")}
            <input
              inputMode="numeric"
              maxLength={5}
              value={
                custom || (max && !LIMITS.includes(max) ? String(max) : "")
              }
              aria-label={L("Other size in KB", "வேறு அளவு KB-இல்")}
              onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onBlur={() => {
                if (Number(custom) >= 5) void limitTo(Number(custom));
              }}
            />
            KB
          </label>
        </div>
      </fieldset>
      <FilePick
        label={L(
          "Drop any photo, scan or PDF",
          "எந்தப் போட்டோ, ஸ்கேன், PDF-ஐயும் விடவும்",
        )}
        onFiles={(f) => void add(f, max)}
      />
      {failed.map((f) => (
        <p key={f.name} className="error" role="alert">
          {f.name}: {inLang(lang, ERROR[f.code])}
        </p>
      ))}
      {ready.length > 1 && (
        <div className="row fix-all">
          <button
            className="btn main"
            disabled={busy}
            onClick={() => void zip()}
          >
            <Download aria-hidden size={17} />
            {L(
              `Download all ${ready.length}`,
              `${ready.length} கோப்புகளையும் பதிவிறக்கு`,
            )}
          </button>
          {pictures.length > 1 && (
            <button
              className="btn"
              disabled={busy || joining}
              onClick={() => void join()}
            >
              {joining ? (
                <LoaderCircle aria-hidden size={17} className="spin" />
              ) : (
                <FileText aria-hidden size={17} />
              )}
              {L("Join pictures into one PDF", "படங்களை ஒரே PDF ஆக்கு")}
            </button>
          )}
          {joinError && (
            <p className="error" role="alert">
              {inLang(lang, ERROR[joinError])}
            </p>
          )}
        </div>
      )}
      <ul className="fixes" aria-live="polite">
        {items.map((i) => (
          <li key={i.id} className={"fix " + i.state}>
            <div className="fix-view">
              {i.pdf ? (
                <div className="fix-pdf">
                  <FileText aria-hidden size={44} />
                  {i.made?.pages && <span>{pagesText(i.made.pages, L)}</span>}
                </div>
              ) : i.state === "done" && i.made ? (
                <Compare before={i.source} after={i.made.url} />
              ) : (
                <img src={i.source} alt={L("Original", "மூலம்")} />
              )}
              {i.state === "working" && (
                <span className="scanline" aria-hidden />
              )}
            </div>
            <div className="fix-facts">
              <div className="row tight">
                <strong className="fname grow">{i.name}</strong>
                <button
                  className="btn quiet icon"
                  aria-label={L(`Remove ${i.name}`, `${i.name} நீக்கு`)}
                  onClick={() =>
                    change((list) => list.filter((x) => x.id !== i.id))
                  }
                >
                  <X aria-hidden size={17} />
                </button>
              </div>
              {i.state === "working" && (
                <p>{L("Cleaning and sizing…", "சீராக்கி அளவு மாற்றுகிறது…")}</p>
              )}
              {i.state === "failed" && (
                <p className="error" role="alert">
                  {inLang(lang, ERROR[i.error!])}
                </p>
              )}
              {i.state === "done" && i.made && (
                <>
                  <p className="result sizes">
                    <span>{kb(i.file.size)}</span>
                    <span aria-hidden>→</span>
                    <strong>{kb(i.made.blob.size)}</strong>
                    {i.result && (
                      <span className="spec">
                        {i.result.width}×{i.result.height} px
                      </span>
                    )}
                  </p>
                  <ul className="done-steps">
                    {i.made.steps.map((s) => (
                      <li
                        key={s}
                        className={s === "tight" ? "warn" : undefined}
                      >
                        {s === "tight" ? (
                          <TriangleAlert aria-hidden size={15} />
                        ) : (
                          <Check aria-hidden size={15} />
                        )}
                        {inLang(lang, NOTE[s])}
                      </li>
                    ))}
                    {i.result?.quality.warnings.map((w) => (
                      <li key={w} className="warn">
                        <TriangleAlert aria-hidden size={15} />
                        {inLang(lang, QUALITY[w])}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="row">
                {!i.pdf && (
                  <>
                    <label className="inline">
                      {L("Treat as", "வகை")}
                      <select
                        value={
                          i.kind === "auto"
                            ? (i.result?.kind ?? "document")
                            : i.kind
                        }
                        disabled={i.state === "working"}
                        onChange={(e) =>
                          edit(i.id, { kind: e.target.value as Kind })
                        }
                      >
                        <option value="document">
                          {L("Document", "ஆவணம்")}
                        </option>
                        <option value="photo">{L("Photo", "போட்டோ")}</option>
                        <option value="signature">
                          {L("Signature", "கையொப்பம்")}
                        </option>
                      </select>
                    </label>
                    <button
                      className="btn"
                      disabled={i.state === "working"}
                      onClick={() => edit(i.id, { turns: i.turns + 1 })}
                    >
                      <RotateCw aria-hidden size={16} />
                      {L("Turn", "சுழற்று")}
                    </button>
                  </>
                )}
                {i.made && i.state === "done" && (
                  <button
                    className="btn main"
                    onClick={() => download(i.made!.blob, outName(i))}
                  >
                    <Download aria-hidden size={16} />
                    {L("Download", "பதிவிறக்கு")}
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
