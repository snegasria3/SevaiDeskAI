import type { Crop, Mime, Quality } from "./types";

export class FileProblem extends Error {
  constructor(
    public code:
      | "type"
      | "size"
      | "pixels"
      | "damaged"
      | "locked"
      | "impossible"
      | "heic"
      | "pages",
  ) {
    super(code);
  }
}

export const MAX_FILE = 25_000_000;
const MAX_PIXELS = 60_000_000;

export function toBlob(bytes: Uint8Array, mime: Mime): Blob {
  return new Blob([bytes as BlobPart], { type: mime });
}

export async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/** Trust the file's own signature, never its name or claimed type. */
export function sniff(b: Uint8Array): Mime | null {
  const starts = (...sig: number[]) => sig.every((v, i) => b[i] === v);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return "image/png";
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  return null;
}

/** Reads width and height from the header, so a huge image is refused before decoding. */
export function headerSize(
  b: Uint8Array,
  mime: Mime,
): { width: number; height: number } | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (mime === "image/png" && b.length > 24)
    return { width: view.getUint32(16), height: view.getUint32(20) };
  if (mime === "image/jpeg") {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      if (marker === 0xff) {
        i++;
        continue;
      }
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker)
      )
        return { height: view.getUint16(i + 5), width: view.getUint16(i + 7) };
      i += 2 + view.getUint16(i + 2);
    }
  }
  return null;
}

export async function decode(blob: Blob): Promise<ImageBitmap> {
  const bytes = await bytesOf(blob);
  const mime = sniff(bytes);
  if (mime !== "image/jpeg" && mime !== "image/png")
    throw new FileProblem("type");
  const size = headerSize(bytes, mime);
  if (!size || !size.width || !size.height) throw new FileProblem("damaged");
  if (size.width * size.height > MAX_PIXELS) throw new FileProblem("pixels");
  try {
    return await createImageBitmap(toBlob(bytes, mime), {
      imageOrientation: "from-image",
    });
  } catch {
    throw new FileProblem("damaged");
  }
}

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}

export type Drawable = ImageBitmap | HTMLCanvasElement;

/** Largest centred box with the wanted width/height ratio, in 0..1 units. */
export function centreCrop(width: number, height: number, ratio: number): Crop {
  const now = width / height;
  if (now > ratio) {
    const w = ratio / now;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
  const h = now / ratio;
  // Faces sit in the upper part of a portrait, so keep more of the top.
  return { x: 0, y: (1 - h) * 0.3, w: 1, h };
}

export interface RenderOptions {
  width: number;
  height: number;
  crop?: Crop;
  /** Quarter turns clockwise, applied after the crop. */
  rotate?: 0 | 1 | 2 | 3;
  grey?: boolean;
  /** 1 leaves the image unchanged. */
  contrast?: number;
  strip?: { height: number; lines: [string, string] };
}

export function render(source: Drawable, o: RenderOptions): HTMLCanvasElement {
  const crop = o.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const { canvas, ctx } = makeCanvas(o.width, o.height);
  const area = canvas.height - (o.strip?.height ?? 0);
  if (o.grey || (o.contrast ?? 1) !== 1)
    ctx.filter = `grayscale(${o.grey ? 1 : 0}) contrast(${o.contrast ?? 1})`;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, canvas.width, area);
  ctx.clip();
  ctx.translate(canvas.width / 2, area / 2);
  ctx.rotate(((o.rotate ?? 0) * Math.PI) / 2);
  const turned = (o.rotate ?? 0) % 2 === 1;
  const [w, h] = turned ? [area, canvas.width] : [canvas.width, area];
  drawStepped(ctx, source, crop, w, h);
  ctx.restore();
  ctx.filter = "none";
  if (o.strip) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, area, canvas.width, o.strip.height);
    ctx.fillStyle = "#000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    o.strip.lines.forEach((line, i) => {
      let size = Math.round(o.strip!.height * 0.32);
      do {
        ctx.font = `600 ${size}px "Noto Sans Tamil Variable", Arial, sans-serif`;
      } while (ctx.measureText(line).width > canvas.width - 6 && --size > 7);
      ctx.fillText(
        line,
        canvas.width / 2,
        area + (o.strip!.height * (i * 2 + 1)) / 4,
      );
    });
  }
  return canvas;
}

const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };

/** The brightness of every point of a small copy, and that of the paper. */
function lightOf(source: Drawable) {
  const k = Math.min(1, 700 / Math.max(source.width, source.height));
  const { canvas, ctx } = makeCanvas(source.width * k, source.height * k);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { width: w, height: h } = canvas;
  const { data } = ctx.getImageData(0, 0, w, h);
  const light = new Uint8Array(w * h);
  const counts = new Uint32Array(256);
  for (let i = 0; i < light.length; i++) {
    light[i] =
      0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    counts[light[i]]++;
  }
  // Most of the picture is paper, so its middle brightness is the paper.
  let paper = 0;
  for (let seen = 0; paper < 255; paper++)
    if ((seen += counts[paper]) > light.length / 2) break;
  return { light, paper, w, h };
}

/** Everything dark in the picture, with a little room around it. The empty paper is left out. */
export function inkBox(source: Drawable): Crop {
  const { light, paper, w, h } = lightOf(source);
  const rows = new Uint32Array(h);
  const columns = new Uint32Array(w);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (light[y * w + x] < paper * 0.7) {
        rows[y]++;
        columns[x]++;
      }
  // A single dark dot is dust.
  const top = rows.findIndex((n) => n > 1);
  const left = columns.findIndex((n) => n > 1);
  if (top < 0 || left < 0) return WHOLE;
  const bottom = rows.findLastIndex((n) => n > 1) + 1;
  const right = columns.findLastIndex((n) => n > 1) + 1;
  return roomy({ left, top, right, bottom }, w, h);
}

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
function roomy({ left, top, right, bottom }: Edges, w: number, h: number) {
  const room = Math.max(right - left, bottom - top) * 0.05;
  const x = Math.max(0, left - room) / w;
  const y = Math.max(0, top - room) / h;
  return {
    x,
    y,
    w: Math.min(w, right + room) / w - x,
    h: Math.min(h, bottom + room) / h - y,
  };
}

/**
 * The signature alone. People send screenshots, so there may be icons, buttons, words and lines
 * around it. Dark points that lie close together are one mark, and the widest mark that looks
 * like a pen line is the signature. Marks right beside it, such as a dot or a surname, stay.
 */
export function signatureIn(
  light: Uint8Array,
  paper: number,
  w: number,
  h: number,
): Crop {
  // Small squares are enough to see what belongs together, and keep this fast.
  const size = 4;
  const [cols, rows] = [Math.ceil(w / size), Math.ceil(h / size)];
  const ink = new Uint16Array(cols * rows);
  for (let i = 0; i < light.length; i++)
    if (light[i] < paper * 0.7)
      ink[Math.floor(i / w / size) * cols + Math.floor((i % w) / size)]++;
  const seen = new Uint8Array(ink.length);
  const marks: (Edges & { ink: number; cells: number[] })[] = [];
  const reach = 2;
  ink.forEach((n, start) => {
    if (!n || seen[start]) return;
    const cells = [start];
    seen[start] = 1;
    const m = { left: cols, top: rows, right: 0, bottom: 0, ink: 0, cells };
    for (let i = 0; i < cells.length; i++) {
      const x = cells[i] % cols;
      const y = Math.floor(cells[i] / cols);
      m.ink += ink[cells[i]];
      m.left = Math.min(m.left, x);
      m.right = Math.max(m.right, x + 1);
      m.top = Math.min(m.top, y);
      m.bottom = Math.max(m.bottom, y + 1);
      for (let dy = -reach; dy <= reach; dy++)
        for (let dx = -reach; dx <= reach; dx++) {
          const [nx, ny] = [x + dx, y + dy];
          const at = ny * cols + nx;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          if (!ink[at] || seen[at]) continue;
          seen[at] = 1;
          cells.push(at);
        }
    }
    marks.push(m);
  });
  const wide = (m: Edges) => m.right - m.left;
  const high = (m: Edges) => m.bottom - m.top;
  const drawn = marks.filter((m) => {
    if (m.ink < 6) return false;
    // A printed box or a line across the page has nearly all of its ink on its own edges.
    const edge = m.cells.filter((c) => {
      const x = c % cols;
      const y = Math.floor(c / cols);
      return (
        x <= m.left + 1 ||
        x >= m.right - 2 ||
        y <= m.top + 1 ||
        y >= m.bottom - 2
      );
    }).length;
    const frame = edge > m.cells.length * 0.85 && wide(m) > cols * 0.3;
    // An icon or a dark bar is filled. A pen leaves mostly paper.
    const filled = m.ink > wide(m) * high(m) * size * size * 0.55;
    return !frame && !filled;
  });
  if (!drawn.length) return WHOLE;
  const span = (m: Edges) => Math.hypot(wide(m), high(m));
  const main = drawn.reduce((a, b) => (span(b) > span(a) ? b : a));
  const box: Edges = { ...main };
  const near = Math.max(wide(main) * 0.12, high(main) * 0.3);
  for (let grew = true; grew;) {
    grew = false;
    for (const m of drawn) {
      const inside =
        m.left >= box.left &&
        m.right <= box.right &&
        m.top >= box.top &&
        m.bottom <= box.bottom;
      const across = Math.max(m.left - box.right, box.left - m.right, 0);
      const down = Math.max(m.top - box.bottom, box.top - m.bottom, 0);
      if (inside || Math.hypot(across, down) > near) continue;
      box.left = Math.min(box.left, m.left);
      box.right = Math.max(box.right, m.right);
      box.top = Math.min(box.top, m.top);
      box.bottom = Math.max(box.bottom, m.bottom);
      grew = true;
    }
  }
  return roomy(
    {
      left: box.left * size,
      top: box.top * size,
      right: Math.min(w, box.right * size),
      bottom: Math.min(h, box.bottom * size),
    },
    w,
    h,
  );
}

export function signatureBox(source: Drawable): Crop {
  const { light, paper, w, h } = lightOf(source);
  return signatureIn(light, paper, w, h);
}

/** Makes the paper behind a signature white, whatever light it was photographed in. */
export function whitePaper(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const { paper } = lightOf(canvas);
  const ctx = canvas.getContext("2d")!;
  const all = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = all;
  const k = 255 / Math.max(1, paper * 0.92);
  for (let i = 0; i < data.length; i++)
    if (i % 4 < 3) data[i] = Math.min(255, data[i] * k);
  ctx.putImageData(all, 0, 0);
  return canvas;
}

/** The whole picture inside a white box of this size. Nothing is cut or stretched. */
export function inside(
  source: Drawable,
  width: number,
  height: number,
  crop: Crop = { x: 0, y: 0, w: 1, h: 1 },
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(width, height);
  const [w, h] = [source.width * crop.w, source.height * crop.h];
  const k = Math.min(canvas.width / w, canvas.height / h);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  drawStepped(ctx, source, crop, w * k, h * k);
  return canvas;
}

/** Halving in steps keeps small text readable when shrinking a large scan. */
function drawStepped(
  ctx: CanvasRenderingContext2D,
  source: Drawable,
  crop: Crop,
  w: number,
  h: number,
) {
  let sw = crop.w * source.width;
  let sh = crop.h * source.height;
  let from: Drawable = source;
  let sx = crop.x * source.width;
  let sy = crop.y * source.height;
  while (sw > w * 2 && sh > h * 2) {
    const step = makeCanvas(sw / 2, sh / 2);
    step.ctx.drawImage(
      from,
      sx,
      sy,
      sw,
      sh,
      0,
      0,
      step.canvas.width,
      step.canvas.height,
    );
    from = step.canvas;
    sw = step.canvas.width;
    sh = step.canvas.height;
    sx = sy = 0;
  }
  ctx.drawImage(from, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
}

export function encode(
  canvas: HTMLCanvasElement,
  mime: Mime,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b && b.type === mime
          ? resolve(b)
          : reject(new FileProblem("impossible")),
      mime,
      quality,
    ),
  );
}

/** Write the print resolution into a JPEG's JFIF header. Pixels do not change. */
export function setJpegDpi(b: Uint8Array, dpi: number): Uint8Array {
  const out = b.slice();
  if (
    out[2] === 0xff &&
    out[3] === 0xe0 &&
    out[6] === 0x4a &&
    out[7] === 0x46
  ) {
    out[13] = 1;
    out[14] = out[16] = dpi >> 8;
    out[15] = out[17] = dpi & 255;
  }
  return out;
}

/** Add an empty JPEG comment block to reach a portal's minimum size. Pixels do not change. */
export function padJpeg(b: Uint8Array, target: number): Uint8Array {
  let missing = target - b.length;
  if (missing <= 0) return b;
  const at = b[3] === 0xe0 ? 4 + (b[4] << 8) + b[5] : 2;
  const parts: Uint8Array[] = [];
  while (missing > 0) {
    const size = Math.max(4, Math.min(missing, 65000));
    const block = new Uint8Array(size).fill(0x20);
    block.set([0xff, 0xfe, (size - 2) >> 8, (size - 2) & 255]);
    parts.push(block);
    missing -= size;
  }
  const extra = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(b.length + extra);
  out.set(b.subarray(0, at));
  let i = at;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  out.set(b.subarray(at), i);
  return out;
}

export interface Limits {
  min?: number | null;
  max?: number | null;
  dpi?: number | null;
  /** Below this JPEG quality text and faces break up, so we stop instead. */
  floor?: number;
}

/** Best JPEG quality that fits the byte limits at this exact pixel size. */
export async function encodeWithin(
  canvas: HTMLCanvasElement,
  { min, max, dpi, floor = 0.4 }: Limits,
): Promise<{ blob: Blob; padded: number } | null> {
  let blob = await encode(canvas, "image/jpeg", min ? 1 : 0.92);
  if (max && blob.size > max) {
    let low = floor;
    let high = min ? 1 : 0.92;
    let best: Blob | null = null;
    for (let i = 0; i < 8; i++) {
      const q = i === 0 ? low : (low + high) / 2;
      const trial = await encode(canvas, "image/jpeg", q);
      if (trial.size <= max) {
        best = trial;
        low = q;
      } else if (i === 0) return null;
      else high = q;
    }
    blob = best!;
  }
  let bytes = await bytesOf(blob);
  if (dpi) bytes = setJpegDpi(bytes, dpi);
  const before = bytes.length;
  if (min) bytes = padJpeg(bytes, min);
  if (max && bytes.length > max) return null;
  return { blob: toBlob(bytes, "image/jpeg"), padded: bytes.length - before };
}

/** Shrink a scan step by step until it fits, but never below a readable size. */
export async function fitScan(
  source: Drawable,
  max: number | null,
  options: Omit<RenderOptions, "width" | "height"> & { minLong?: number } = {},
): Promise<{ blob: Blob; width: number; height: number }> {
  const crop = options.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const turned = (options.rotate ?? 0) % 2 === 1;
  let w = source.width * crop.w;
  let h = source.height * crop.h;
  if (turned) [w, h] = [h, w];
  const long = Math.max(w, h);
  const floor = Math.min(long, options.minLong ?? 1000);
  for (let side = Math.min(long, 2200); ; side = Math.max(floor, side * 0.85)) {
    const scale = side / long;
    const canvas = render(source, {
      ...options,
      width: w * scale,
      height: h * scale,
    });
    const fit = await encodeWithin(canvas, { max, floor: 0.45 });
    if (fit)
      return { blob: fit.blob, width: canvas.width, height: canvas.height };
    if (side <= floor) throw new FileProblem("impossible");
  }
}

/** Simple checks that warn the operator. They do not certify a document. */
export function measure(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
) {
  const grey = new Float32Array(width * height);
  let total = 0;
  let bright = 0;
  for (let i = 0; i < grey.length; i++) {
    const v =
      0.299 * pixels[i * 4] +
      0.587 * pixels[i * 4 + 1] +
      0.114 * pixels[i * 4 + 2];
    grey[i] = v;
    total += v;
    if (v > 252) bright++;
  }
  let sum = 0;
  let squares = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const l =
        4 * grey[i] -
        grey[i - 1] -
        grey[i + 1] -
        grey[i - width] -
        grey[i + width];
      sum += l;
      squares += l * l;
      n++;
    }
  const mean = n ? sum / n : 0;
  return {
    sharpness: n ? squares / n - mean * mean : 0,
    brightness: total / grey.length,
    bright: bright / grey.length,
  };
}

export function inspect(
  source: Drawable,
  media: "photo" | "signature" | "document",
): Quality {
  const scale = Math.min(1, 900 / Math.max(source.width, source.height));
  const canvas = render(source, {
    width: source.width * scale,
    height: source.height * scale,
  });
  const data = canvas
    .getContext("2d")!
    .getImageData(0, 0, canvas.width, canvas.height);
  const m = measure(data.data, canvas.width, canvas.height);
  const warnings: Quality["warnings"] = [];
  const long = Math.max(source.width, source.height);
  if (long < { photo: 300, signature: 200, document: 800 }[media])
    warnings.push("low_resolution");
  if (m.sharpness < { photo: 12, signature: 25, document: 60 }[media])
    warnings.push("blurry");
  if (m.brightness < 70) warnings.push("dark");
  if (media === "photo" && m.bright > 0.75) warnings.push("overexposed");
  return { warnings, sharpness: Math.round(m.sharpness), accepted: false };
}

type Point = { x: number; y: number };

/** Solves the 3x3 transform that maps the unit-scaled output rectangle to four scan corners. */
export function homography(w: number, h: number, c: Point[]): number[] {
  const from = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const m = from.flatMap(([x, y], i) => [
    [x, y, 1, 0, 0, 0, -x * c[i].x, -y * c[i].x, c[i].x],
    [0, 0, 0, x, y, 1, -x * c[i].y, -y * c[i].y, c[i].y],
  ]);
  for (let i = 0; i < 8; i++) {
    let p = i;
    for (let r = i + 1; r < 8; r++)
      if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    if (Math.abs(m[i][i]) < 1e-12) throw new FileProblem("impossible");
    for (let r = 0; r < 8; r++)
      if (r !== i) {
        const f = m[r][i] / m[i][i];
        for (let k = i; k < 9; k++) m[r][k] -= f * m[i][k];
      }
  }
  return [...m.map((row, i) => row[8] / row[i]), 1];
}

/** Straighten a page photographed at an angle, using corners the operator placed. */
export function straighten(
  source: Drawable,
  corners: Point[],
): HTMLCanvasElement {
  const p = corners.map((c) => ({
    x: c.x * source.width,
    y: c.y * source.height,
  }));
  const len = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  let w = Math.max(len(p[0], p[1]), len(p[3], p[2]));
  let h = Math.max(len(p[0], p[3]), len(p[1], p[2]));
  if (w < 40 || h < 40) throw new FileProblem("impossible");
  const scale = Math.min(1, 2000 / Math.max(w, h));
  w = Math.round(w * scale);
  h = Math.round(h * scale);
  const input = render(source, { width: source.width, height: source.height });
  const src = input
    .getContext("2d")!
    .getImageData(0, 0, input.width, input.height);
  const { canvas, ctx } = makeCanvas(w, h);
  const out = ctx.createImageData(w, h);
  const m = homography(w, h, p);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = m[6] * x + m[7] * y + 1;
      const u = (m[0] * x + m[1] * y + m[2]) / d;
      const v = (m[3] * x + m[4] * y + m[5]) / d;
      const x0 = Math.max(0, Math.min(src.width - 2, Math.floor(u)));
      const y0 = Math.max(0, Math.min(src.height - 2, Math.floor(v)));
      const fx = Math.max(0, Math.min(1, u - x0));
      const fy = Math.max(0, Math.min(1, v - y0));
      const i = (y0 * src.width + x0) * 4;
      const j = i + src.width * 4;
      const o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++)
        out.data[o + k] =
          (src.data[i + k] * (1 - fx) + src.data[i + 4 + k] * fx) * (1 - fy) +
          (src.data[j + k] * (1 - fx) + src.data[j + 4 + k] * fx) * fy;
      out.data[o + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

/** Puts the sides of one card under each other, all equally wide, on white. */
export function stack(sides: HTMLCanvasElement[]): HTMLCanvasElement {
  if (sides.length === 1) return sides[0];
  const width = Math.max(...sides.map((s) => s.width));
  const heights = sides.map((s) => Math.round((s.height * width) / s.width));
  const gap = Math.round(width * 0.025);
  const { canvas, ctx } = makeCanvas(
    width,
    heights.reduce((n, h) => n + h, gap * (sides.length - 1)),
  );
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let y = 0;
  sides.forEach((s, i) => {
    ctx.drawImage(s, 0, y, width, heights[i]);
    y += heights[i] + gap;
  });
  return canvas;
}
