import { api } from "./api";
import { findWall, newBackground } from "./background";
import { centreCrop, decode, encodeWithin, makeCanvas, render } from "./image";
import type { Crop, Portrait } from "./types";

const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };
/** How much of the height the head takes, from hair to chin. Passport rules ask for 70 to 80%. */
export const HEAD = { passport: 0.72, card: 0.58 };

/**
 * The area inside a printed frame. A photo is often passed on with rulers, sizes and a frame
 * line around it. A line counts only when it is long and has light paper on its outer side, so
 * the dark edge of a jacket is not taken for one.
 */
export function insideFrame(
  px: ArrayLike<number>,
  w: number,
  h: number,
): Crop | null {
  const light = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  };
  /** Whether a line runs `at` pixels in from one side. `out` steps back towards that side. */
  const isLine = (at: number, out: number, down: boolean) => {
    const long = down ? h : w;
    const read = (a: number, k: number) => (down ? light(a, k) : light(k, a));
    let run = 0;
    let best = 0;
    let gap = 0;
    for (let k = 0; k < long; k++) {
      const here = read(at, k);
      const outside = Math.max(
        read(at + out * 2, k),
        read(at + out * 3, k),
        read(at + out * 4, k),
      );
      if (here < 190 && outside - here > 45) {
        run += 1 + gap;
        gap = 0;
        best = Math.max(best, run);
      } else if (++gap > 3) run = gap = 0;
    }
    return best > long * 0.6;
  };
  /** The innermost line near one side, or null. */
  const find = (from: number, step: number, count: number, down: boolean) => {
    let found: number | null = null;
    for (let n = 5; n < count; n++)
      if (isLine(from + step * n, -step, down)) found = from + step * n;
    return found;
  };
  const left = find(0, 1, Math.floor(w * 0.35), true);
  const right = find(w - 1, -1, Math.floor(w * 0.35), true);
  const top = find(0, 1, Math.floor(h * 0.35), false);
  const bottom = find(h - 1, -1, Math.floor(h * 0.35), false);
  if ([left, right, top, bottom].filter((v) => v !== null).length < 2)
    return null;
  const room = Math.max(2, Math.round(Math.min(w, h) * 0.006));
  const x = left === null ? 0 : left + room;
  const y = top === null ? 0 : top + room;
  const box = {
    x: x / w,
    y: y / h,
    w: ((right === null ? w : right - room + 1) - x) / w,
    h: ((bottom === null ? h : bottom - room + 1) - y) / h,
  };
  return box.w > 0.45 && box.h > 0.45 ? box : null;
}

const overlap = (a: Crop, b: Crop) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const both = Math.max(0, w) * Math.max(0, h);
  return both / (a.w * a.h + b.w * b.h - both);
};
const asCrop = (b: [number, number, number, number] | null): Crop | null =>
  b && { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] };

/** Finds the photo in a picture and the head in the photo. Without AI only a frame is found. */
export async function findPortrait(
  file: Blob,
  ai: boolean,
  signal?: AbortSignal,
): Promise<Portrait> {
  const bitmap = await decode(file);
  try {
    const k = Math.min(1, 700 / Math.max(bitmap.width, bitmap.height));
    const { canvas, ctx } = makeCanvas(bitmap.width * k, bitmap.height * k);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { width: w, height: h } = canvas;
    const frame = insideFrame(ctx.getImageData(0, 0, w, h).data, w, h);
    if (!ai) return { photo: frame, head: null };
    const side = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const small = render(bitmap, {
      width: bitmap.width * side,
      height: bitmap.height * side,
    });
    const page = (await encodeWithin(small, { max: 900_000 }))!.blob;
    const seen = await api.portrait(page, signal).catch(() => null);
    const photo = asCrop(seen?.photo ?? null);
    // The line on the picture is exact. AI only says about where it is.
    const exact = frame && (!photo || overlap(frame, photo) > 0.6);
    return {
      photo: exact ? frame : photo,
      head: asCrop(seen?.head ?? null),
    };
  } finally {
    bitmap.close();
  }
}

/** The part to cut for a photo of this shape: the head in the middle, never past the photo. */
export function portraitCrop(
  { photo, head }: Portrait,
  width: number,
  height: number,
  ratio: number,
  share = HEAD.passport,
): Crop {
  const area = photo ?? WHOLE;
  const aw = area.w * width;
  const ah = area.h * height;
  if (!head) {
    const c = centreCrop(aw, ah, ratio);
    return {
      x: area.x + c.x * area.w,
      y: area.y + c.y * area.h,
      w: c.w * area.w,
      h: c.h * area.h,
    };
  }
  const tall = Math.min((head.h * height) / share, ah, aw / ratio);
  const wide = tall * ratio;
  const keep = (at: number, size: number, from: number, room: number) =>
    Math.min(from + room - size, Math.max(from, at));
  const above = Math.max(0, tall - head.h * height) * 0.42;
  const x = keep(
    (head.x + head.w / 2) * width - wide / 2,
    wide,
    area.x * width,
    aw,
  );
  const y = keep(head.y * height - above, tall, area.y * height, ah);
  return { x: x / width, y: y / height, w: wide / width, h: tall / height };
}

/** White behind the person when the wall is plain. Another wall stays as it is. */
export function onWhite(photo: HTMLCanvasElement): {
  canvas: HTMLCanvasElement;
  plain: boolean;
} {
  const k = Math.min(1, 500 / Math.max(photo.width, photo.height));
  const small = render(photo, {
    width: photo.width * k,
    height: photo.height * k,
  });
  const { width: w, height: h } = small;
  const { data } = small.getContext("2d")!.getImageData(0, 0, w, h);
  const wall = findWall(data, w, h);
  if (!wall.plain) return { canvas: photo, plain: false };
  if (Math.min(...wall.colour) > 250) return { canvas: photo, plain: true };
  return newBackground(photo, [255, 255, 255]);
}
