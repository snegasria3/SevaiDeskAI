import { useState } from "react";
import { FilePick } from "../../components/FilePick";
import { errorCode } from "../../lib/case";
import { kb } from "../../lib/export";
import { compressPdf } from "../../lib/pdf";
import {
  useAuto,
  useFeed,
  useGiven,
  useGivenValues,
  useInChat,
} from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

import { asPdf, Num, number, useMaker } from "./shared";

export function CompressTool() {
  const { L } = useWorkspace();
  const inChat = useInChat();
  const { target } = useFeed();
  const { busy, make, reset, view, setError } = useMaker();
  const [pdf, setPdf] = useState<{ file: File; pages: number } | null>(null);
  const [max, setMax] = useState(target ? String(target) : "200");
  const pick = (f: File) => {
    reset();
    setPdf(null);
    asPdf(f).then(setPdf, (e) => setError(errorCode(e)));
  };
  const run = () =>
    make(async () => {
      const top =
        max === "none"
          ? Math.round(pdf!.file.size * 0.85)
          : number(max)! * 1000;
      const out = await compressPdf(pdf!.file, top);
      const notes = [
        out.flattened
          ? "flattened"
          : out.blob === pdf!.file
            ? "unchanged"
            : "compressed",
      ];
      return [{ blob: out.blob, name: "smaller.pdf", notes }];
    });
  useGiven(([f]) => pick(f));
  useGivenValues((v) => v.max && setMax(v.max));
  const { values } = useFeed();
  useAuto(Boolean(pdf && (target || values.max) && !busy), () => void run());
  if (inChat) return view;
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
        onClick={() => void run()}
      >
        {L("Make it smaller", "அளவைக் குறை")}
      </button>
      {view}
    </>
  );
}
