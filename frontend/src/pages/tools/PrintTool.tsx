import { X } from "lucide-react";
import { useState } from "react";
import { ANY_FILE, FilePick } from "../../components/FilePick";
import { toPortalType } from "../../lib/enhance";
import { printPdf } from "../../lib/pdf";
import { useAuto, useGiven, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";
import { useMaker } from "./shared";

/** Pictures from a phone, turned and sized to use an A4 page well. */
export function PrintTool() {
  const inChat = useInChat();
  const { L } = useWorkspace();
  const { busy, make, reset, view } = useMaker();
  const [files, setFiles] = useState<File[]>([]);
  const [each, setEach] = useState<1 | 2 | 4>(1);
  const [grey, setGrey] = useState(false);
  const add = (more: File[]) => {
    reset();
    setFiles((all) => [...all, ...more].slice(0, 30));
  };
  const run = () =>
    make(async () => {
      const ready = await Promise.all(files.map(toPortalType));
      const { blob, pages } = await printPdf(ready, each, grey);
      return [
        {
          blob,
          name: "print-a4.pdf",
          detail: L(
            pages === 1 ? "1 page" : `${pages} pages`,
            `${pages} பக்கங்கள்`,
          ),
          print: true,
        },
      ];
    });
  useGiven(add);
  useAuto(files.length > 0, () => void run());
  if (inChat) return view;
  return (
    <>
      <FilePick
        accept={ANY_FILE}
        label={L("Add pictures or PDFs", "படங்கள் அல்லது PDF சேர்")}
        onFiles={add}
      />
      {files.length > 0 && (
        <ul className="file-chips">
          {files.map((f, i) => (
            <li key={i} className="tag">
              {f.name}
              <button
                aria-label={L(`Remove ${f.name}`, `${f.name} நீக்கு`)}
                onClick={() => {
                  reset();
                  setFiles(files.filter((x) => x !== f));
                }}
              >
                <X aria-hidden size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="fields">
        <label>
          {L("On each page", "ஒரு பக்கத்தில்")}
          <select
            value={each}
            onChange={(e) => {
              reset();
              setEach(Number(e.target.value) as 1 | 2 | 4);
            }}
          >
            <option value={1}>{L("1 picture", "1 படம்")}</option>
            <option value={2}>{L("2 pictures", "2 படங்கள்")}</option>
            <option value={4}>{L("4 pictures", "4 படங்கள்")}</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={grey}
            onChange={(e) => {
              reset();
              setGrey(e.target.checked);
            }}
          />
          {L("Black and white", "கருப்பு வெள்ளை")}
        </label>
      </div>
      <button
        className="btn main"
        disabled={!files.length || busy}
        onClick={() => void run()}
      >
        {L("Make the pages", "பக்கங்களைத் தயாரி")}
      </button>
      {view}
    </>
  );
}
