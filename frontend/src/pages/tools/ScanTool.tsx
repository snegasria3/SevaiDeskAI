import { useEffect, useState } from "react";
import { Corners, type Corner } from "../../components/Cropper";
import { FilePick, PICTURES } from "../../components/FilePick";
import { findCorners } from "../../lib/enhance";
import { decode, fitScan, straighten } from "../../lib/image";
import { useAuto, useGiven, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

import { Num, number, useMaker, usePicture } from "./shared";

export function ScanTool() {
  const inChat = useInChat();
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
  const [found, setFound] = useState(false);
  const [grey, setGrey] = useState(false);
  const [contrast, setContrast] = useState(100);
  const [max, setMax] = useState("");
  useEffect(reset, [corners, grey, contrast, max, picture]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = async (f: File) => {
    setFound(false);
    const p = await open(f);
    setCorners((p && (await findCorners(p.file))) ?? start);
    setFound(true);
  };
  const run = () =>
    make(async () => {
      const bitmap = await decode(picture!.file);
      const flat = straighten(bitmap, corners);
      bitmap.close();
      const fit = await fitScan(flat, number(max) && number(max)! * 1000, {
        grey,
        contrast: contrast / 100,
      });
      return [
        {
          blob: fit.blob,
          name: "scan.jpg",
          detail: `${fit.width}×${fit.height} px`,
        },
      ];
    });
  useGiven(([f]) => void pick(f));
  useAuto(Boolean(picture && found), () => void run());
  if (inChat) return view;
  return (
    <>
      <FilePick
        multiple={false}
        accept={PICTURES}
        label={L("Choose a scan or photo of a page", "ஸ்கேன் அல்லது பக்கத்தின் படம்")}
        onFiles={([f]) => void pick(f)}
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
        onClick={() => void run()}
      >
        {L("Straighten", "நேராக்கு")}
      </button>
      {view}
    </>
  );
}
