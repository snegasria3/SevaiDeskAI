import { X } from "lucide-react";
import { useCallback, useState } from "react";
import { ANY_FILE, FilePick } from "../../components/FilePick";
import type { Customer } from "../../lib/details";
import { bytesOf } from "../../lib/image";
import {
  useAuto,
  useFeed,
  useGiven,
  useGivenValues,
  useInChat,
} from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";
import { newNames, safeName } from "./newNames";
import { CustomerPick, useMaker } from "./shared";

export function RenameTool() {
  const { L } = useWorkspace();
  const inChat = useInChat();
  const { values } = useFeed();
  const { busy, make, reset, view } = useMaker();
  const [files, setFiles] = useState<File[]>([]);
  const [person, setPerson] = useState(values.name ?? "");
  const [own, setOwn] = useState<Record<number, string>>({});
  const names = newNames(files, person).map((n, i) => own[i] ?? n);
  const twice = new Set(names).size < names.length;
  const add = (more: File[]) => {
    reset();
    setFiles((all) => [...all, ...more].slice(0, 60));
  };
  useGiven(add);
  useGivenValues((v) => v.name && setPerson(v.name));
  const fill = useCallback((c: Customer) => setPerson(c.fields.name ?? ""), []);
  const ready = files.length > 0 && !twice && !names.some((n) => !n) && !busy;
  const run = () =>
    make(async () => {
      const { zipSync } = await import("fflate");
      const all: Record<string, Uint8Array> = {};
      for (const [i, f] of files.entries())
        all[names[i].replace(/[\\/]/g, "-")] = await bytesOf(f);
      return [
        {
          blob: new Blob([zipSync(all, { level: 0 }) as BlobPart], {
            type: "application/zip",
          }),
          name: `${safeName(person) || "files"}.zip`,
          detail:
            files.length === 1
              ? L("1 file", "1 கோப்பு")
              : L(`${files.length} files`, `${files.length} கோப்புகள்`),
        },
      ];
    });
  useAuto(Boolean(ready && person.trim()), () => void run());
  if (inChat) return view;
  return (
    <>
      <CustomerPick onPick={fill} />
      <FilePick
        accept={ANY_FILE}
        label={L("Add the files", "கோப்புகளைச் சேர்")}
        onFiles={add}
      />
      <div className="fields">
        <label>
          {L("Customer's name", "வாடிக்கையாளர் பெயர்")}
          <input
            autoComplete="off"
            maxLength={60}
            value={person}
            onChange={(e) => {
              reset();
              setPerson(e.target.value);
            }}
          />
        </label>
      </div>
      {files.length > 0 && (
        <ol className="page-list">
          {files.map((f, i) => (
            <li key={i}>
              <span className="fname old-name">{f.name}</span>
              <input
                className="grow"
                aria-label={L(`New name of ${f.name}`, `${f.name} புதிய பெயர்`)}
                maxLength={90}
                value={names[i]}
                onChange={(e) => {
                  reset();
                  setOwn({ ...own, [i]: e.target.value });
                }}
              />
              <button
                className="btn icon"
                aria-label={L(`Remove ${f.name}`, `${f.name} நீக்கு`)}
                onClick={() => {
                  reset();
                  setOwn({});
                  setFiles(files.filter((x) => x !== f));
                }}
              >
                <X aria-hidden size={16} />
              </button>
            </li>
          ))}
        </ol>
      )}
      {twice && (
        <p className="error" role="alert">
          {L("Two files have the same name.", "இரண்டு கோப்புகளுக்கு ஒரே பெயர்.")}
        </p>
      )}
      <button className="btn main" disabled={!ready} onClick={() => void run()}>
        {L("Name them", "பெயரிடு")}
      </button>
      {view}
    </>
  );
}
