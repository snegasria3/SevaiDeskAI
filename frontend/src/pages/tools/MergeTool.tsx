import { ArrowDown, ArrowUp, RotateCw, X } from "lucide-react";
import { useState } from "react";
import { FilePick } from "../../components/FilePick";
import { errorCode } from "../../lib/case";
import { bytesOf, FileProblem, sniff } from "../../lib/image";
import { buildPdf, pdfInfo, type PageItem } from "../../lib/pdf";
import { useAuto, useGiven, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

import { useMaker } from "./shared";

export function MergeTool() {
  const inChat = useInChat();
  const { L } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const [pages, setPages] = useState<
    (PageItem & { key: number; name: string })[]
  >([]);
  const [adding, setAdding] = useState(false);
  const change = (next: typeof pages) => {
    reset();
    setPages(next);
  };
  async function add(files: File[]) {
    setAdding(true);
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
    } finally {
      setAdding(false);
    }
  }
  const run = () =>
    make(async () => [
      {
        blob: await buildPdf(pages),
        name: "joined.pdf",
        detail: L(`${pages.length} pages`, `${pages.length} பக்கங்கள்`),
      },
    ]);
  useGiven((files) => void add(files));
  useAuto(pages.length > 0 && !adding && !busy, () => void run());
  const swap = (a: number, b: number) => {
    const next = [...pages];
    [next[a], next[b]] = [next[b], next[a]];
    change(next);
  };
  if (inChat) return view;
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
        onClick={() => void run()}
      >
        {L("Join into one PDF", "ஒரே PDF ஆக இணை")}
      </button>
      {view}
    </>
  );
}
