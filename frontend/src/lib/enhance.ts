import {
  decode,
  encodeWithin,
  FileProblem,
  fitScan,
  inspect,
  makeCanvas,
  render,
  stack,
  straighten,
  type Drawable,
} from "./image";
import type { PageShape, Quality } from "./types";

type Point = { x: number; y: number };

/** The brightness that best separates paper from the table behind it (Otsu's method). */
function split(grey: Uint8Array): number {
  const counts = new Array<number>(256).fill(0);
  for (const v of grey) counts[v]++;
  let total = 0;
  counts.forEach((c, v) => (total += c * v));
  let below = 0;
  let sum = 0;
  let best = 0;
  let at = 127;
  for (let v = 0; v < 256; v++) {
    below += counts[v];
    const above = grey.length - below;
    if (!below || !above) continue;
    sum += v * counts[v];
    const gap = sum / below - (total - sum) / above;
    const score = below * above * gap * gap;
    if (score > best) {
      best = score;
      at = v;
    }
  }
  return at;
}

const area = (p: Point[]) =>
  Math.abs(
    p.reduce((n, a, i) => {
      const b = p[(i + 1) % p.length];
      return n + a.x * b.y - b.x * a.y;
    }, 0),
  ) / 2;

interface Sheet {
  corners: Point[];
  share: number;
  size: number;
  left: number[];
  right: number[];
}

/** Every bright area with four straight sides, whatever is printed inside it. */
function sheetsIn(grey: Uint8Array, w: number, h: number): Sheet[] {
  const level = split(grey);
  const seen = new Uint8Array(grey.length);
  const areas: number[][] = [];
  for (let start = 0; start < grey.length; start++) {
    if (seen[start] || grey[start] <= level) continue;
    const found = [start];
    seen[start] = 1;
    for (let i = 0; i < found.length; i++) {
      const p = found[i];
      const x = p % w;
      for (const n of [
        x > 0 ? p - 1 : -1,
        x < w - 1 ? p + 1 : -1,
        p - w,
        p + w,
      ])
        if (n >= 0 && n < grey.length && !seen[n] && grey[n] > level) {
          seen[n] = 1;
          found.push(n);
        }
    }
    if (found.length >= grey.length * 0.05) areas.push(found);
  }
  return areas.flatMap((sheet): Sheet[] => {
    const pick = (score: (x: number, y: number) => number) => {
      let top = -Infinity;
      let at = { x: 0, y: 0 };
      for (const p of sheet) {
        const x = p % w;
        const y = (p - x) / w;
        const s = score(x, y);
        if (s > top) {
          top = s;
          at = { x, y };
        }
      }
      return at;
    };
    const corners = [
      pick((x, y) => -x - y),
      pick((x, y) => x - y),
      pick((x, y) => x + y),
      pick((x, y) => y - x),
    ];
    const quad = area(corners);
    // Compare the outline with the four-sided shape. Print inside the sheet does not matter.
    const left = new Array<number>(h).fill(Infinity);
    const right = new Array<number>(h).fill(-1);
    for (const p of sheet) {
      const x = p % w;
      const y = (p - x) / w;
      if (x < left[y]) left[y] = x;
      if (x > right[y]) right[y] = x;
    }
    const outline = right.reduce(
      (n, r, y) => n + (r < 0 ? 0 : r - left[y] + 1),
      0,
    );
    if (outline / quad < 0.93 || outline / quad > 1.09) return [];
    return [
      { corners, share: quad / (w * h), size: sheet.length, left, right },
    ];
  });
}

/** The table must really be darker, or a pale shadow on the page could be taken for an edge. */
function standOut(grey: Uint8Array, w: number, sheets: Sheet[]): boolean {
  let outside = 0;
  let others = 0;
  const inside = sheets.map(() => ({ sum: 0, n: 0 }));
  for (let i = 0; i < grey.length; i++) {
    const x = i % w;
    const y = (i - x) / w;
    const at = sheets.findIndex((s) => x >= s.left[y] && x <= s.right[y]);
    if (at < 0) {
      outside += grey[i];
      others++;
    } else {
      inside[at].sum += grey[i];
      inside[at].n++;
    }
  }
  return (
    others > 0 && inside.every((s) => s.sum / s.n - outside / others >= 45)
  );
}

const inUnits = (s: Sheet, w: number, h: number) =>
  s.corners.map((p) => ({ x: (p.x + 0.5) / w, y: (p.y + 0.5) / h }));

/**
 * Finds the sheets or cards lying on a darker surface. Returns their corners in 0..1 units, from
 * top to bottom. Empty when it is not certain, because a wrong crop could cut off part of a paper.
 */
export function findPapers(grey: Uint8Array, w: number, h: number): Point[][] {
  const all = sheetsIn(grey, w, h).sort((a, b) => b.size - a.size);
  // The front and back of a card are about the same size.
  const alike = all.filter((s) => s.share > 0.07 && s.share > all[0].share / 2);
  if (alike.length > 1 && alike.length <= 4 && standOut(grey, w, alike))
    return alike
      .map((s) => inUnits(s, w, h))
      .sort((a, b) => {
        const [low, high] = [a, b].map((p) => (p[0].y + p[2].y) / 2);
        return Math.abs(low - high) > 0.12 ? low - high : a[0].x - b[0].x;
      });
  const [one] = all;
  // Nothing to cut when the paper already fills the picture.
  if (!one || one.size < grey.length * 0.15) return [];
  if (one.share < 0.2 || one.share > 0.93) return [];
  return standOut(grey, w, [one]) ? [inUnits(one, w, h)] : [];
}

function greyOf(source: Drawable, side: number) {
  const scale = Math.min(1, side / Math.max(source.width, source.height));
  const canvas = render(source, {
    width: source.width * scale,
    height: source.height * scale,
  });
  const { width: w, height: h } = canvas;
  const px = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const grey = new Uint8Array(w * h);
  for (let i = 0; i < grey.length; i++)
    grey[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  return { grey, w, h };
}

export function papersIn(source: Drawable): Point[][] {
  const small = greyOf(source, 420);
  return findPapers(small.grey, small.w, small.h);
}

/**
 * The vision model knows what is paper, even white on white. The local search is exact to a
 * pixel when the table is dark. When both agree, take the exact one. In doubt more is kept.
 */
export function bestPapers(ai: Point[][], local: Point[][]): Point[][] {
  if (local.length > 1 && local.length >= ai.length) return local;
  if (ai.length > 1) {
    // Two cards on one pale sheet: one cut around everything, so that nothing between is lost.
    const all = ai.flat();
    const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
    const [left, right] = [Math.min(...xs) - 0.015, Math.max(...xs) + 0.015];
    const [top, bottom] = [Math.min(...ys) - 0.015, Math.max(...ys) + 0.015];
    const [x0, x1, y0, y1] = [left, right, top, bottom].map((v) =>
      Math.max(0, Math.min(1, v)),
    );
    return [
      [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ],
    ];
  }
  if (!ai.length || !local.length) return ai;
  const apart = Math.max(
    ...ai[0].map((p, i) =>
      Math.hypot(p.x - local[0][i].x, p.y - local[0][i].y),
    ),
  );
  return apart < 0.04 ? local : ai;
}

/** Page corners for the manual tool, or null when the edges are not clear. */
export async function findCorners(file: Blob): Promise<Point[] | null> {
  const bitmap = await decode(file);
  const small = greyOf(bitmap, 420);
  bitmap.close();
  const found = findPapers(small.grey, small.w, small.h);
  return found.length === 1 ? found[0] : null;
}

/** Removes uneven light and shadow. It only brightens, so print and stamps stay as they are. */
export function evenLight(source: Drawable): HTMLCanvasElement {
  const canvas = render(source, {
    width: source.width,
    height: source.height,
  });
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  const size = Math.max(16, Math.round(Math.max(w, h) / 28));
  const cols = Math.ceil(w / size);
  const rows = Math.ceil(h / size);
  const image = ctx.getImageData(0, 0, w, h);
  const px = image.data;
  // Paper brightness in each tile: the level that nine tenths of its pixels stay under.
  const light = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const values: number[] = [];
      for (let y = r * size; y < Math.min(h, (r + 1) * size); y += 3)
        for (let x = c * size; x < Math.min(w, (c + 1) * size); x += 3) {
          const i = (y * w + x) * 4;
          values.push(Math.max(px[i], px[i + 1], px[i + 2]));
        }
      values.sort((a, b) => a - b);
      light[r * cols + c] = values[Math.floor(values.length * 0.9)];
    }
  // A dark photo or logo is not a shadow, so borrow the light of brighter neighbours.
  const smooth = light.map((_, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    let total = 0;
    let weight = 0;
    for (let y = Math.max(0, r - 2); y <= Math.min(rows - 1, r + 2); y++)
      for (let x = Math.max(0, c - 2); x <= Math.min(cols - 1, c + 2); x++) {
        const v = light[y * cols + x];
        total += v * v * v;
        weight += v * v;
      }
    return weight ? total / weight : 255;
  });
  const at = (r: number, c: number) =>
    smooth[
      Math.max(0, Math.min(rows - 1, r)) * cols +
        Math.max(0, Math.min(cols - 1, c))
    ];
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) / size - 0.5;
    const r = Math.floor(fy);
    const dy = fy - r;
    for (let x = 0; x < w; x++) {
      const fx = (x + 0.5) / size - 0.5;
      const c = Math.floor(fx);
      const dx = fx - c;
      const l =
        (at(r, c) * (1 - dx) + at(r, c + 1) * dx) * (1 - dy) +
        (at(r + 1, c) * (1 - dx) + at(r + 1, c + 1) * dx) * dy;
      const gain = Math.max(1, Math.min(2, 248 / Math.max(l, 1)));
      const i = (y * w + x) * 4;
      px[i] = Math.min(255, px[i] * gain);
      px[i + 1] = Math.min(255, px[i + 1] * gain);
      px[i + 2] = Math.min(255, px[i + 2] * gain);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function turned(source: Drawable, turns: number): Drawable {
  if (!turns) return source;
  const side = turns % 2 === 1;
  return render(source, {
    width: side ? source.height : source.width,
    height: side ? source.width : source.height,
    rotate: turns as 1 | 2 | 3,
  });
}

/**
 * The straight page for a model to read. The light is left as it is, because evening it out
 * swallowed thin letters, and small print is enlarged: at twice the size a phone number was read
 * right every time (docs/testing.md).
 */
export function pageToRead(source: Drawable, page: PageShape | null) {
  const papers = page?.corners ? [page.corners, ...(page.more ?? [])] : [];
  const flat = turned(
    papers.length ? stack(papers.map((p) => straighten(source, p))) : source,
    page?.turns ?? 0,
  );
  const k = Math.min(2.5, 1800 / Math.max(flat.width, flat.height));
  return render(flat, { width: flat.width * k, height: flat.height * k });
}

/** Straightens and brightens one document picture. `steps` names only what was really done. */
export function cleanScan(
  source: Drawable,
  page: PageShape | null = null,
): {
  canvas: Drawable;
  steps: string[];
} {
  const steps: string[] = [];
  const papers = !page
    ? papersIn(source)
    : page.corners
      ? [page.corners, ...(page.more ?? [])]
      : [];
  let canvas: Drawable = source;
  if (papers.length) {
    canvas = stack(papers.map((p) => straighten(source, p)));
    steps.push("straightened", ...(papers.length > 1 ? ["both_sides"] : []));
  } else if (Math.max(source.width, source.height) > 2200) {
    const scale = 2200 / Math.max(source.width, source.height);
    canvas = render(source, {
      width: source.width * scale,
      height: source.height * scale,
    });
  }
  if (page?.turns) {
    canvas = turned(canvas, page.turns);
    steps.push("turned");
  }
  // Skip pages that are already evenly white, such as clean flatbed scans.
  const look = greyOf(canvas, 300);
  const sorted = look.grey.slice().sort();
  const paper = sorted[Math.floor(sorted.length * 0.75)];
  const dim = sorted[Math.floor(sorted.length * 0.4)];
  if (paper < 244 || dim < 225) {
    canvas = evenLight(canvas);
    steps.push("brightened");
  }
  return { canvas, steps };
}

export type Kind = "document" | "photo" | "signature";

/** A first guess from shape and colour. The operator can change it. */
export function guessKind(source: Drawable): Kind {
  const { grey, w, h } = greyOf(source, 200);
  const ratio = w / h;
  const bright = grey.filter((v) => v > 200).length / grey.length;
  if (ratio > 1.9 && bright > 0.75) return "signature";
  const middle = grey.filter((v) => v > 50 && v < 200).length / grey.length;
  if (
    ratio > 0.68 &&
    ratio < 0.9 &&
    middle > 0.45 &&
    !findPapers(grey, w, h).length
  )
    return "photo";
  return "document";
}

export interface Fixed {
  blob: Blob;
  before: { width: number; height: number; bytes: number };
  width: number;
  height: number;
  steps: string[];
  quality: Quality;
}

/** Everything one picture needs: find the page, straighten, brighten, then fit the size limit. */
export async function autoFix(
  file: Blob,
  kind: Kind | "auto",
  max: number | null,
  turns = 0,
): Promise<Fixed & { kind: Kind }> {
  const bitmap = await decode(file);
  try {
    const type = kind === "auto" ? guessKind(bitmap) : kind;
    const cleaned =
      type === "document"
        ? cleanScan(bitmap)
        : { canvas: bitmap as Drawable, steps: [] };
    const rotate = (turns % 4) as 0 | 1 | 2 | 3;
    const quality = inspect(cleaned.canvas, type);
    let tight = false;
    const fit =
      type === "document"
        ? await fitScan(cleaned.canvas, max, { rotate }).catch((error) => {
            // Go smaller than usual rather than refuse, and ask the operator to look.
            if (error instanceof FileProblem && error.code === "impossible") {
              tight = true;
              return fitScan(cleaned.canvas, max, { rotate, minLong: 640 });
            }
            throw error;
          })
        : await fitPicture(cleaned.canvas, max, rotate);
    return {
      blob: fit.blob,
      width: fit.width,
      height: fit.height,
      steps: [
        ...cleaned.steps,
        fit.blob.size < file.size ? "compressed" : "converted",
        ...(tight ? ["tight"] : []),
      ],
      before: {
        width: bitmap.width,
        height: bitmap.height,
        bytes: file.size,
      },
      quality,
      kind: type,
    };
  } finally {
    bitmap.close();
  }
}

async function fitPicture(
  source: Drawable,
  max: number | null,
  rotate: 0 | 1 | 2 | 3,
) {
  const long = Math.max(source.width, source.height);
  for (let side = Math.min(long, 1200); side >= 160; side *= 0.85) {
    const [w, h] = [
      (source.width * side) / long,
      (source.height * side) / long,
    ];
    const canvas = render(source, {
      width: rotate % 2 ? h : w,
      height: rotate % 2 ? w : h,
      rotate,
    });
    const fit = await encodeWithin(canvas, { max, floor: 0.55 });
    if (fit)
      return { blob: fit.blob, width: canvas.width, height: canvas.height };
  }
  throw new FileProblem("impossible");
}

/** Phones and websites also give WebP, AVIF, BMP and GIF. Portals do not take them. */
export async function toPortalType(file: File): Promise<File> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const text = String.fromCharCode(...head);
  const other =
    (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP") ||
    text.startsWith("GIF8") ||
    text.startsWith("BM") ||
    text.slice(4, 12) === "ftypavif";
  if (text.slice(4, 8) === "ftyp" && /hei[cx]|mif1|hevc/.test(text.slice(8)))
    throw new FileProblem("heic");
  if (!other) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new FileProblem("damaged");
  }
  if (bitmap.width * bitmap.height > 60_000_000)
    throw new FileProblem("pixels");
  const { canvas, ctx } = makeCanvas(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const made = await encodeWithin(canvas, {});
  return new File([made!.blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
    type: "image/jpeg",
  });
}
