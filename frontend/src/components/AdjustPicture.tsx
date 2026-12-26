import { useEffect, useRef, useState } from "react";
import { centreCrop } from "../lib/image";
import { targetRatio } from "../lib/prepare";
import type { Crop, Doc, Requirement } from "../lib/types";
import { useWorkspace } from "../lib/workspace";
import { Cropper } from "./Cropper";

export function AdjustPicture({
  requirement: r,
  doc,
  onClose,
}: {
  requirement: Requirement;
  doc: Doc;
  onClose: () => void;
}) {
  const { L, job, adjust } = useWorkspace();
  const ratio = targetRatio(r);
  const dialog = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState("");
  const [crop, setCrop] = useState<Crop>(
    () =>
      job.options[r.id]?.crop ??
      (ratio
        ? centreCrop(doc.width!, doc.height!, ratio)
        : { x: 0, y: 0, w: 1, h: 1 }),
  );
  const [strip, setStrip] = useState<[string, string]>(
    job.options[r.id]?.strip ?? ["", ""],
  );
  useEffect(() => {
    dialog.current?.showModal();
    const url = URL.createObjectURL(doc.file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [doc.file]);
  return (
    <dialog
      ref={dialog}
      className="wide"
      onClose={onClose}
      aria-labelledby="adjust-title"
    >
      <h2 id="adjust-title">{L(r.label_en, r.label_ta)}</h2>
      {src && (
        <Cropper
          src={src}
          crop={crop}
          ratio={ratio}
          imageRatio={doc.width! / doc.height!}
          onChange={setCrop}
        />
      )}
      {r.file_spec?.name_strip_px && (
        <div className="fields">
          <label>
            {L("Name printed under the photo", "படத்தின் கீழ் அச்சிடும் பெயர்")}
            <input
              value={strip[0]}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setStrip([e.target.value, strip[1]])}
            />
          </label>
          <label>
            {L("Real date the photo was taken", "படம் எடுத்த உண்மையான தேதி")}
            <input
              value={strip[1]}
              placeholder="DD/MM/YYYY"
              maxLength={10}
              autoComplete="off"
              onChange={(e) => setStrip([strip[0], e.target.value])}
            />
          </label>
        </div>
      )}
      <div className="row end">
        <button className="btn" onClick={onClose}>
          {L("Cancel", "ரத்து செய்")}
        </button>
        <button
          className="btn main"
          onClick={() => {
            void adjust(r.id, {
              crop,
              ...(r.file_spec?.name_strip_px ? { strip } : {}),
            });
            onClose();
          }}
        >
          {L("Use this", "இதைப் பயன்படுத்து")}
        </button>
      </div>
    </dialog>
  );
}
