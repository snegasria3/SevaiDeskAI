import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { errorCode } from "../../lib/case";
import { toPortalType } from "../../lib/enhance";
import { download, kb } from "../../lib/export";
import { bytesOf, decode, FileProblem, sniff } from "../../lib/image";
import { pdfInfo } from "../../lib/pdf";
import { ERROR, NOTE } from "../../lib/words";
import { useWorkspace } from "../../lib/workspace";

export interface Made {
  blob: Blob;
  name: string;
  detail?: string;
  notes?: string[];
}

/** Runs one job at a time, shows its measured result and forgets it when inputs change. */
export function useMaker() {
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

export function usePicture(onError: (code: string | null) => void) {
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
