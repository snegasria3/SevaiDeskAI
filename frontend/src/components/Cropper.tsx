import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Crop } from "../lib/types";
import { useWorkspace } from "../lib/workspace";

const clamp = (v: number, low: number, high: number) =>
  Math.min(high, Math.max(low, v));

/** Drag to move, drag the corner to resize. Arrow keys and +/- work too. */
export function Cropper({
  src,
  crop,
  ratio,
  imageRatio,
  onChange,
}: {
  src: string;
  crop: Crop;
  /** Wanted width/height of the result, or null for a free shape. */
  ratio: number | null;
  /** Width/height of the picture itself. */
  imageRatio: number;
  onChange: (c: Crop) => void;
}) {
  const { L } = useWorkspace();
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    start: Crop;
    resize: boolean;
  } | null>(null);

  function resize(start: Crop, w: number, h: number): Crop {
    if (!ratio)
      return {
        ...start,
        w: clamp(w, 0.05, 1 - start.x),
        h: clamp(h, 0.05, 1 - start.y),
      };
    const perH = ratio / imageRatio;
    const width = clamp(w, 0.05, Math.min(1 - start.x, (1 - start.y) * perH));
    return { ...start, w: width, h: width / perH };
  }
  function down(e: PointerEvent, isResize: boolean) {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      start: crop,
      resize: isResize,
    };
  }
  function move(e: PointerEvent) {
    const d = drag.current;
    if (!d || !box.current) return;
    e.stopPropagation();
    const size = box.current.getBoundingClientRect();
    const dx = (e.clientX - d.x) / size.width;
    const dy = (e.clientY - d.y) / size.height;
    onChange(
      d.resize
        ? resize(d.start, d.start.w + dx, d.start.h + dy)
        : {
            ...d.start,
            x: clamp(d.start.x + dx, 0, 1 - crop.w),
            y: clamp(d.start.y + dy, 0, 1 - crop.h),
          },
    );
  }
  function key(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.05 : 0.01;
    const by: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (by[e.key]) {
      e.preventDefault();
      onChange({
        ...crop,
        x: clamp(crop.x + by[e.key][0], 0, 1 - crop.w),
        y: clamp(crop.y + by[e.key][1], 0, 1 - crop.h),
      });
    } else if ("+=-".includes(e.key)) {
      e.preventDefault();
      const s = e.key === "-" ? -step : step;
      onChange(resize(crop, crop.w + s, crop.h + s));
    }
  }
  const end = () => (drag.current = null);
  return (
    <div className="cropper" ref={box}>
      <img src={src} alt="" draggable={false} />
      <div
        className="crop-box"
        tabIndex={0}
        role="group"
        aria-label={L(
          "Crop area. Arrow keys move it, plus and minus resize it.",
          "வெட்டும் பகுதி. அம்புக்குறிகள் நகர்த்தும்; + மற்றும் - அளவை மாற்றும்.",
        )}
        style={{
          left: `${crop.x * 100}%`,
          top: `${crop.y * 100}%`,
          width: `${crop.w * 100}%`,
          height: `${crop.h * 100}%`,
        }}
        onPointerDown={(e) => down(e, false)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={key}
      >
        <span
          className="crop-handle"
          onPointerDown={(e) => down(e, true)}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
      </div>
    </div>
  );
}

export type Corner = { x: number; y: number };

/** Four movable corners for a page photographed at an angle. */
export function Corners({
  src,
  corners,
  onChange,
}: {
  src: string;
  corners: Corner[];
  onChange: (c: Corner[]) => void;
}) {
  const { L } = useWorkspace();
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const names = [
    L("Top left corner", "மேல் இடது மூலை"),
    L("Top right corner", "மேல் வலது மூலை"),
    L("Bottom right corner", "கீழ் வலது மூலை"),
    L("Bottom left corner", "கீழ் இடது மூலை"),
  ];
  const set = (i: number, x: number, y: number) =>
    onChange(
      corners.map((c, k) =>
        k === i ? { x: clamp(x, 0, 1), y: clamp(y, 0, 1) } : c,
      ),
    );
  return (
    <div className="cropper" ref={box}>
      <img src={src} alt="" draggable={false} />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <polygon
          points={corners.map((c) => `${c.x * 100},${c.y * 100}`).join(" ")}
        />
      </svg>
      {corners.map((c, i) => (
        <button
          key={i}
          type="button"
          className="corner"
          aria-label={names[i]}
          style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setActive(i);
          }}
          onPointerMove={(e) => {
            if (active !== i || !box.current) return;
            const r = box.current.getBoundingClientRect();
            set(
              i,
              (e.clientX - r.left) / r.width,
              (e.clientY - r.top) / r.height,
            );
          }}
          onPointerUp={() => setActive(null)}
          onKeyDown={(e) => {
            const d = {
              ArrowLeft: [-1, 0],
              ArrowRight: [1, 0],
              ArrowUp: [0, -1],
              ArrowDown: [0, 1],
            }[e.key];
            if (!d) return;
            e.preventDefault();
            set(i, c.x + d[0] * 0.01, c.y + d[1] * 0.01);
          }}
        />
      ))}
    </div>
  );
}
