import { FilePick } from "../../components/FilePick";
import { encode, FileProblem } from "../../lib/image";
import { renderPages } from "../../lib/pdf";
import { useGiven, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

import { asPdf, type Made, useMaker } from "./shared";

export function ImagesTool() {
  const inChat = useInChat();
  const { L } = useWorkspace();
  const { busy, make, view } = useMaker();
  const run = (f: File) =>
    make(async () => {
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
    });
  useGiven(([f]) => void run(f));
  if (inChat) return view;
  return (
    <>
      <FilePick
        multiple={false}
        accept="application/pdf"
        disabled={busy}
        label={L("Choose a PDF", "PDF-ஐத் தேர்வு செய்")}
        onFiles={([f]) => void run(f)}
      />
      {view}
    </>
  );
}
