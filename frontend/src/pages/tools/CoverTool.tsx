import { Plus, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { ANY_FILE, FilePick } from "../../components/FilePick";
import { decode, encodeWithin, render } from "../../lib/image";
import type { Crop } from "../../lib/types";
import { useWorkspace } from "../../lib/workspace";
import { useMaker, usePicture } from "./shared";

const clamp = (v: number, max = 1) => Math.max(0, Math.min(max, v));

/** Black boxes over a number. They are burnt into the new picture, so nothing is below them. */
export function CoverTool() {
  const { L, openJob, feeds } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const [boxes, setBoxes] = useState<Crop[]>([]);
  const start = useRef<{ x: number; y: number } | null>(null);
  const change = (next: Crop[]) => {
    reset();
    setBoxes(next);
  };
  const pick = (f: File) => {
    change([]);
    void open(f);
  };
  const shared =
    openJob?.tool === "cover" ? feeds[openJob.id]?.files.at(-1) : undefined;
  useEffect(() => {
    if (shared) pick(shared);
  }, [shared]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width),
      y: clamp((e.clientY - r.top) / r.height),
    };
  };
  const drawing = (e: PointerEvent<HTMLElement>): Crop => {
    const a = start.current!;
    const b = at(e);
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(a.x - b.x),
      h: Math.abs(a.y - b.y),
    };
  };
  const keys = (e: KeyboardEvent, i: number) => {
    const by = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (!by) return;
    e.preventDefault();
    const [dx, dy] = by.map((n) => n * 0.01);
    change(
      boxes.map((b, k) =>
        k !== i
          ? b
          : e.shiftKey
            ? { ...b, w: clamp(b.w + dx, 1 - b.x), h: clamp(b.h + dy, 1 - b.y) }
            : {
                ...b,
                x: clamp(b.x + dx, 1 - b.w),
                y: clamp(b.y + dy, 1 - b.h),
              },
      ),
    );
  };
  return (
    <>
      <FilePick
        multiple={false}
        accept={ANY_FILE}
        label={L("Choose the card or page", "அட்டை அல்லது பக்கம்")}
        onFiles={([f]) => pick(f)}
      />
      {picture && (
        <>
          <p className="hint">
            {L(
              "Draw over the first 8 digits of an Aadhaar number. The last 4 may stay.",
              "ஆதார் எண்ணின் முதல் 8 இலக்கங்களின் மேல் வரையவும். கடைசி 4 இருக்கலாம்.",
            )}
          </p>
          <div
            className="cover"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              start.current = at(e);
              change([...boxes, { ...start.current, w: 0, h: 0 }]);
            }}
            onPointerMove={(e) => {
              if (start.current) setBoxes([...boxes.slice(0, -1), drawing(e)]);
            }}
            onPointerUp={(e) => {
              if (!start.current) return;
              const box = drawing(e);
              start.current = null;
              // A tap without a drag is a mistake, not a box.
              const kept = box.w > 0.01 && box.h > 0.005 ? [box] : [];
              setBoxes([...boxes.slice(0, -1), ...kept]);
            }}
          >
            <img src={picture.url} alt="" draggable={false} />
            {boxes.map((b, i) => (
              <span
                key={i}
                role="button"
                tabIndex={0}
                aria-label={L(
                  `Box ${i + 1}. Arrow keys move it, Shift and arrows size it.`,
                  `பெட்டி ${i + 1}. அம்பு விசைகள் நகர்த்தும், Shift அளவை மாற்றும்.`,
                )}
                style={{
                  left: b.x * 100 + "%",
                  top: b.y * 100 + "%",
                  width: b.w * 100 + "%",
                  height: b.h * 100 + "%",
                }}
                onKeyDown={(e) => keys(e, i)}
              />
            ))}
          </div>
          <div className="row">
            <button
              className="btn small"
              onClick={() =>
                change([...boxes, { x: 0.3, y: 0.45, w: 0.4, h: 0.08 }])
              }
            >
              <Plus aria-hidden size={15} />
              {L("Add a box", "பெட்டி சேர்")}
            </button>
            {boxes.length > 0 && (
              <button
                className="btn small"
                onClick={() => change(boxes.slice(0, -1))}
              >
                <X aria-hidden size={15} />
                {L("Remove the last box", "கடைசிப் பெட்டியை நீக்கு")}
              </button>
            )}
          </div>
        </>
      )}
      <button
        className="btn main"
        disabled={!picture || !boxes.length || busy}
        onClick={() =>
          void make(async () => {
            const bitmap = await decode(picture!.file);
            const k = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
            const canvas = render(bitmap, {
              width: bitmap.width * k,
              height: bitmap.height * k,
            });
            bitmap.close();
            const ctx = canvas.getContext("2d")!;
            ctx.fillStyle = "#111";
            for (const b of boxes)
              ctx.fillRect(
                b.x * canvas.width,
                b.y * canvas.height,
                b.w * canvas.width,
                b.h * canvas.height,
              );
            return [
              {
                blob: (await encodeWithin(canvas, {}))!.blob,
                name: "hidden-number.jpg",
                detail: `${canvas.width}×${canvas.height} px`,
                print: true,
              },
            ];
          })
        }
      >
        {L("Hide them for good", "நிரந்தரமாக மறை")}
      </button>
      {view}
    </>
  );
}
