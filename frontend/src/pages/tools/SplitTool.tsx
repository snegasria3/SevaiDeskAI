import { useState } from "react";
import { FilePick } from "../../components/FilePick";
import { errorCode } from "../../lib/case";
import { parsePages } from "../../lib/pages";
import { buildPdf } from "../../lib/pdf";
import {
  useAuto,
  useGiven,
  useGivenValues,
  useInChat,
} from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

import { asPdf, useMaker } from "./shared";

export function SplitTool() {
  const { L } = useWorkspace();
  const inChat = useInChat();
  const { busy, make, reset, view, setError } = useMaker();
  const [pdf, setPdf] = useState<{ file: File; pages: number } | null>(null);
  const [text, setText] = useState("");
  const chosen = pdf && parsePages(text, pdf.pages);
  const pick = (f: File) => {
    reset();
    setPdf(null);
    asPdf(f).then(setPdf, (e) => setError(errorCode(e)));
  };
  const run = () =>
    make(async () => [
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
    ]);
  useGiven(([f]) => pick(f));
  useGivenValues((v) => v.pages && setText(v.pages));
  useAuto(Boolean(chosen && !busy), () => void run());
  if (inChat)
    return (
      <>
        {pdf && text && !chosen && (
          <p className="error" role="alert">
            {L(
              `This PDF has ${pdf.pages} pages. Which pages should I keep?`,
              `இந்த PDF-இல் ${pdf.pages} பக்கங்கள் உள்ளன. எந்தப் பக்கங்களை வைக்க வேண்டும்?`,
            )}
          </p>
        )}
        {view}
      </>
    );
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
        onClick={() => void run()}
      >
        {L("Make a PDF of these pages", "இந்தப் பக்கங்களை PDF ஆக்கு")}
      </button>
      {view}
    </>
  );
}
