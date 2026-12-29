import { useEffect, useState } from "react";
import { FilePick, PICTURES } from "../../components/FilePick";
import { newBackground, onlyInk } from "../../lib/background";
import { decode, encode, encodeWithin, inkBox, render } from "../../lib/image";
import { useAuto, useGiven, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";
import { useMaker, usePicture, usePortrait } from "./shared";

const BEHIND: Record<string, [number, number, number]> = {
  white: [255, 255, 255],
  blue: [198, 222, 243],
};

/** Changes a plain wall behind a person, or keeps only the ink of a signature. */
export function WhiteTool() {
  const inChat = useInChat();
  const { L } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const [what, setWhat] = useState("white");
  const [reach, setReach] = useState(100);
  // Rulers and a frame around the photo would be taken for the wall.
  const { photo, ready } = usePortrait(picture, what === "ink" ? null : 1, 0.6);
  useEffect(reset, [picture, what, reach]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = () =>
    make(async () => {
      const bitmap = await decode(picture!.file);
      try {
        if (what === "ink") {
          const crop = inkBox(bitmap);
          const small = render(bitmap, {
            width: Math.min(900, bitmap.width * crop.w),
            height:
              Math.min(900, bitmap.width * crop.w) *
              ((bitmap.height * crop.h) / (bitmap.width * crop.w)),
            crop,
          });
          return [
            {
              blob: await encode(onlyInk(small), "image/png"),
              name: "signature-clear.png",
              detail: L("See-through paper", "பின்னணி இல்லை"),
            },
          ];
        }
        const alone = render(bitmap, {
          width: photo.w * bitmap.width,
          height: photo.h * bitmap.height,
          crop: photo,
        });
        const { canvas, plain } = newBackground(
          alone,
          BEHIND[what],
          reach / 100,
        );
        return [
          {
            blob: (await encodeWithin(canvas, {}))!.blob,
            name: "photo-background.jpg",
            detail: `${canvas.width}×${canvas.height} px`,
            notes: plain ? ["check_edges"] : ["not_plain"],
          },
        ];
      } finally {
        bitmap.close();
      }
    });
  useGiven(([f]) => void open(f));
  useAuto(ready, () => void run());
  if (inChat) return view;
  return (
    <>
      <FilePick
        multiple={false}
        accept={PICTURES}
        label={L("Choose a photo or signature", "போட்டோ அல்லது கையொப்பம்")}
        onFiles={([f]) => void open(f)}
      />
      <div className="fields">
        <label>
          {L("Make", "செய்")}
          <select value={what} onChange={(e) => setWhat(e.target.value)}>
            <option value="white">
              {L("White behind the person", "பின்னால் வெள்ளை")}
            </option>
            <option value="blue">
              {L("Light blue behind the person", "பின்னால் இளநீலம்")}
            </option>
            <option value="ink">
              {L("Signature without paper", "தாள் இல்லாத கையொப்பம்")}
            </option>
          </select>
        </label>
        {what !== "ink" && (
          <label>
            {L("Take away", "நீக்கும் அளவு")}: {reach}%
            <input
              type="range"
              min={50}
              max={180}
              step={10}
              value={reach}
              onChange={(e) => setReach(Number(e.target.value))}
            />
          </label>
        )}
      </div>
      <button
        className="btn main"
        disabled={!ready || busy}
        onClick={() => void run()}
      >
        {L("Change the background", "பின்னணியை மாற்று")}
      </button>
      {view}
    </>
  );
}
