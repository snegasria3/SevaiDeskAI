import { useEffect, useState } from "react";
import { Cropper } from "../../components/Cropper";
import { FilePick, PICTURES } from "../../components/FilePick";
import { centreCrop, decode, encodeWithin, render } from "../../lib/image";
import { photoSheet, sheetLayout } from "../../lib/pdf";
import type { Crop } from "../../lib/types";
import { useAuto, useFeed, useGiven } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";
import { Num, number, useMaker, usePicture } from "./shared";

export function SheetTool() {
  const { L } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const [paper, setPaper] = useState<"a4" | "4x6">("a4");
  const [w, setW] = useState("35");
  const [h, setH] = useState("45");
  /** "12 passport photos" says how many. */
  const asked = useFeed().about.match(/\b[1-9]\d?\b(?!\s*(?:mm|cm|kb|x|×))/i);
  const [copies, setCopies] = useState(asked?.[0] ?? "8");
  const [marks, setMarks] = useState(true);
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, w: 1, h: 1 });
  const size: [number, number] = [number(w) ?? 35, number(h) ?? 45];
  const ratio = size[0] / size[1];
  const options = {
    paper,
    photoMm: size,
    copies: Math.floor(number(copies) ?? 1),
    gapMm: 3,
    marks,
  };
  const { room, spots } = sheetLayout(options);
  useEffect(() => {
    if (picture) setCrop(centreCrop(picture.width, picture.height, ratio));
  }, [picture, ratio]);
  useEffect(reset, [paper, w, h, copies, marks, crop, picture]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = () =>
    make(async () => {
      const bitmap = await decode(picture!.file);
      const canvas = render(bitmap, {
        width: (size[0] / 25.4) * 300,
        height: (size[1] / 25.4) * 300,
        crop,
      });
      bitmap.close();
      const jpeg = (await encodeWithin(canvas, {}))!.blob;
      return [
        {
          blob: await photoSheet(jpeg, options),
          look: jpeg,
          name: "photo-sheet.pdf",
          detail: `${spots.length} × ${size[0]}×${size[1]} mm`,
          print: true,
        },
      ];
    });
  useGiven(([f]) => void open(f));
  useAuto(Boolean(picture && spots.length), () => void run());
  return (
    <>
      <FilePick
        multiple={false}
        accept={PICTURES}
        label={L("Choose a photo", "போட்டோவைத் தேர்வு செய்")}
        onFiles={([f]) => void open(f)}
      />
      {picture && (
        <Cropper
          src={picture.url}
          crop={crop}
          ratio={ratio}
          imageRatio={picture.width / picture.height}
          onChange={setCrop}
        />
      )}
      <div className="fields">
        <label>
          {L("Paper", "தாள்")}
          <select
            value={paper}
            onChange={(e) => setPaper(e.target.value as "a4" | "4x6")}
          >
            <option value="a4">A4</option>
            <option value="4x6">4×6 inch</option>
          </select>
        </label>
        <Num
          label={L("Photo width", "படத்தின் அகலம்")}
          value={w}
          set={setW}
          unit="mm"
        />
        <Num
          label={L("Photo height", "படத்தின் உயரம்")}
          value={h}
          set={setH}
          unit="mm"
        />
        <Num label={L("Copies", "நகல்கள்")} value={copies} set={setCopies} />
        <label className="check">
          <input
            type="checkbox"
            checked={marks}
            onChange={(e) => setMarks(e.target.checked)}
          />
          {L("Cutting lines", "வெட்டும் கோடுகள்")}
        </label>
      </div>
      <p className="hint">
        {L(
          `${spots.length} copies. This paper holds ${room}. Print at “Actual size” or 100%.`,
          `${spots.length} நகல்கள். இந்தத் தாளில் ${room} பொருந்தும். “Actual size” அல்லது 100% அளவில் அச்சிடவும்.`,
        )}
      </p>
      <button
        className="btn main"
        disabled={!picture || busy || !spots.length}
        onClick={() => void run()}
      >
        {L("Make the sheet", "தாளைத் தயாரி")}
      </button>
      {view}
    </>
  );
}
