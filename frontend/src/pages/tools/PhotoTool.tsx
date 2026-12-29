import { useEffect, useState } from "react";
import { Cropper } from "../../components/Cropper";
import { FilePick, PICTURES } from "../../components/FilePick";
import {
  centreCrop,
  decode,
  encode,
  encodeWithin,
  FileProblem,
  render,
} from "../../lib/image";
import { HEAD } from "../../lib/portrait";
import type { Crop } from "../../lib/types";
import {
  useAuto,
  useFeed,
  useGiven,
  useGivenValues,
  useInChat,
} from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

import { Num, number, useMaker, usePicture, usePortrait } from "./shared";
import { inLang } from "../../lib/lang";

/** Sizes operators type every day. The official notice decides which one is right. */
const COMMON = [
  { en: "Passport", ta: "பாஸ்போர்ட்", w: "35", h: "45", max: "50" },
  { en: "Signature", ta: "கையொப்பம்", w: "35", h: "15", max: "20" },
  { en: "Thumb print", ta: "கைரேகை", w: "30", h: "30", max: "20" },
];

const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };

export function PhotoTool() {
  const { L, lang } = useWorkspace();
  const inChat = useInChat();
  const { target } = useFeed();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const [unit, setUnit] = useState("px");
  const [w, setW] = useState("");
  const [h, setH] = useState("");
  const [dpi, setDpi] = useState("200");
  const [min, setMin] = useState("");
  const [max, setMax] = useState(target ? String(target) : "");
  const [format, setFormat] = useState<"image/jpeg" | "image/png">(
    "image/jpeg",
  );
  const scale =
    unit === "px" ? 1 : (Number(dpi) || 200) / (unit === "mm" ? 25.4 : 2.54);
  const width = number(w) && Math.round(number(w)! * scale);
  const height = number(h) && Math.round(number(h)! * scale);
  const ratio = width && height ? width / height : null;
  // A signature or thumb print has another shape, so no face is looked for in it.
  const face = ratio !== null && ratio > 0.6 && ratio < 0.95;
  const portrait = usePortrait(picture, face ? ratio : null, HEAD.passport);
  const [free, setFree] = useState<Crop>(WHOLE);
  useEffect(() => {
    setFree(
      picture && ratio
        ? centreCrop(picture.width, picture.height, ratio)
        : WHOLE,
    );
  }, [picture, ratio]);
  const [crop, setCrop] = face
    ? [portrait.crop, portrait.setCrop]
    : [free, setFree];
  useEffect(reset, [w, h, unit, dpi, min, max, crop, format, picture]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = () =>
    make(async () => {
      const bitmap = await decode(picture!.file);
      try {
        const top = number(max) && number(max)! * 1000;
        const low = number(min) && number(min)! * 1024;
        if (
          (width ?? 0) > 6000 ||
          (height ?? 0) > 6000 ||
          (top && low && low > top)
        )
          throw new FileProblem("impossible");
        const cw = crop.w * bitmap.width;
        const ch = crop.h * bitmap.height;
        let ow = width ?? (height ? (height * cw) / ch : cw);
        let oh = height ?? (width ? (width * ch) / cw : ch);
        const fixed = Boolean(width || height);
        for (;;) {
          const canvas = render(bitmap, { width: ow, height: oh, crop });
          const size = `${canvas.width}×${canvas.height} px`;
          if (format === "image/png") {
            const blob = await encode(canvas, format);
            if (!top || blob.size <= top)
              return [{ blob, name: "photo.png", detail: size }];
          } else {
            const fit = await encodeWithin(canvas, {
              min: low,
              max: top,
              dpi: Number(dpi) || null,
            });
            if (fit)
              return [
                {
                  blob: fit.blob,
                  name: "photo.jpg",
                  detail: size,
                  notes: fit.padded ? ["padded"] : [],
                },
              ];
          }
          if (fixed || Math.max(ow, oh) < 200)
            throw new FileProblem("impossible");
          ow *= 0.85;
          oh *= 0.85;
        }
      } finally {
        bitmap.close();
      }
    });
  useGiven(([f]) => void open(f));
  useGivenValues((v) => {
    if (v.width) setW(v.width);
    if (v.height) setH(v.height);
    if (v.unit) setUnit(v.unit);
    if (v.dpi) setDpi(v.dpi);
    if (v.max) setMax(v.max);
    if (v.format === "image/png" || v.format === "image/jpeg")
      setFormat(v.format);
  });
  const { values } = useFeed();
  useAuto(
    Boolean(portrait.ready && (number(max) || width || values.format) && !busy),
    () => void run(),
  );
  if (inChat) return view;
  return (
    <>
      <FilePick
        multiple={false}
        accept={PICTURES}
        label={L("Choose a photo or signature", "போட்டோ அல்லது கையொப்பம்")}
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
      <div
        className="row"
        role="group"
        aria-label={L("Common sizes", "வழக்கமான அளவுகள்")}
      >
        {COMMON.map((c) => (
          <button
            key={c.en}
            type="button"
            className="btn"
            onClick={() => {
              setUnit("mm");
              setW(c.w);
              setH(c.h);
              setMin("");
              setMax(c.max);
            }}
          >
            {inLang(lang, c)}
          </button>
        ))}
      </div>
      <div className="fields">
        <Num label={L("Width", "அகலம்")} value={w} set={setW} />
        <Num label={L("Height", "உயரம்")} value={h} set={setH} />
        <label>
          {L("Unit", "அலகு")}
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="px">px</option>
            <option value="mm">mm</option>
            <option value="cm">cm</option>
          </select>
        </label>
        <Num label="DPI" value={dpi} set={setDpi} />
        <Num
          label={L("At least", "குறைந்தது")}
          value={min}
          set={setMin}
          unit="KB"
        />
        <Num
          label={L("At most", "அதிகபட்சம்")}
          value={max}
          set={setMax}
          unit="KB"
        />
        <label>
          {L("Format", "வடிவம்")}
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
          >
            <option value="image/jpeg">JPG</option>
            <option value="image/png">PNG</option>
          </select>
        </label>
      </div>
      <p className="hint">
        {L(
          "Copy the sizes from the official notice. Leave a box empty if there is no rule.",
          "அதிகாரப்பூர்வ அறிவிப்பில் உள்ள அளவுகளை உள்ளிடவும். விதி இல்லையெனில் காலியாக விடவும்.",
        )}
      </p>
      <button
        className="btn main"
        disabled={!picture || busy || (face && !portrait.ready)}
        onClick={() => void run()}
      >
        {L("Make the photo", "போட்டோவைத் தயாரி")}
      </button>
      {view}
    </>
  );
}
