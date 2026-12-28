import type { PDFDocument as Pdf } from "pdf-lib";
import {
  bytesOf,
  decode,
  encodeWithin,
  FileProblem,
  fitScan,
  makeCanvas,
  render,
  sniff,
  toBlob,
  type Drawable,
} from "./image";

/** A4 in PDF points. */
export const A4: [number, number] = [595.28, 841.89];
export const mm = (value: number) => (value * 72) / 25.4;
const MAX_PAGES = 60;

const lib = () => import("pdf-lib");

async function open(blob: Blob): Promise<Pdf> {
  const { PDFDocument, EncryptedPDFError } = await lib();
  let doc: Pdf;
  try {
    doc = await PDFDocument.load(await bytesOf(blob), {
      updateMetadata: false,
    });
  } catch (error) {
    throw new FileProblem(
      error instanceof EncryptedPDFError ? "locked" : "damaged",
    );
  }
  if (doc.getPageCount() > MAX_PAGES) throw new FileProblem("pages");
  if (!doc.getPageCount()) throw new FileProblem("damaged");
  return doc;
}

const save = async (doc: Pdf) => toBlob(await doc.save(), "application/pdf");

export async function pdfInfo(
  blob: Blob,
): Promise<{ pages: number; signed: boolean }> {
  const doc = await open(blob);
  const text = new TextDecoder("latin1").decode(await blob.arrayBuffer());
  return { pages: doc.getPageCount(), signed: text.includes("/ByteRange") };
}

async function reader(blob: Blob) {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({ data: await bytesOf(blob), enableXfa: false });
}

/** Draws pages without running any script inside the PDF. */
export async function renderPages(
  blob: Blob,
  longSide: number,
  each: (
    canvas: HTMLCanvasElement,
    index: number,
    size: [number, number],
  ) => Promise<void>,
  only?: number,
): Promise<void> {
  const task = await reader(blob);
  try {
    const doc = await task.promise;
    for (let i = only ?? 1; i <= (only ?? doc.numPages); i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = longSide / Math.max(base.width, base.height);
      const viewport = page.getViewport({ scale });
      const { canvas } = makeCanvas(viewport.width, viewport.height);
      await page.render({ canvas, viewport }).promise;
      await each(canvas, i, [base.width, base.height]);
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}

/** Text that is already inside a digital PDF. Scans return an empty string. */
export async function pdfText(blob: Blob): Promise<string> {
  const task = await reader(blob);
  try {
    const doc = await task.promise;
    const lines: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 5); i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      let line = "";
      for (const item of content.items)
        if ("str" in item) {
          line += item.str;
          if (item.hasEOL) {
            lines.push(line);
            line = "";
          }
        }
      lines.push(line);
    }
    return lines.join("\n");
  } finally {
    await task.destroy();
  }
}

export interface PageItem {
  blob: Blob;
  mime: string;
  /** Zero-based page of a PDF. Ignored for images. */
  page: number;
  /** Extra quarter turns clockwise. */
  turns: number;
}

/** Joins pages from PDFs and images in the given order. */
export async function buildPdf(items: PageItem[]): Promise<Blob> {
  const { PDFDocument, degrees } = await lib();
  const out = await PDFDocument.create();
  const cache = new Map<Blob, Pdf>();
  for (const item of items) {
    if (item.mime === "application/pdf") {
      let source = cache.get(item.blob);
      if (!source) cache.set(item.blob, (source = await open(item.blob)));
      const [page] = await out.copyPages(source, [item.page]);
      page.setRotation(
        degrees((page.getRotation().angle + item.turns * 90) % 360),
      );
      out.addPage(page);
    } else {
      const bitmap = await decode(item.blob);
      const fit = await fitScan(bitmap, null, {
        rotate: (item.turns % 4) as 0 | 1 | 2 | 3,
      });
      bitmap.close();
      await addImagePage(out, fit.blob, fit.width, fit.height);
    }
  }
  return save(out);
}

/** Centres a picture on an A4 page, turned to match its shape. */
async function addImagePage(
  out: Pdf,
  jpeg: Blob,
  width: number,
  height: number,
) {
  const [w, h] = width > height ? [A4[1], A4[0]] : A4;
  const page = out.addPage([w, h]);
  const image = await out.embedJpg(await bytesOf(jpeg));
  const scale = Math.min((w - 36) / width, (h - 36) / height);
  page.drawImage(image, {
    x: (w - width * scale) / 2,
    y: (h - height * scale) / 2,
    width: width * scale,
    height: height * scale,
  });
}

/** Several photographed pages in one PDF, sharing the byte limit equally. */
export async function scansToPdf(
  blobs: Blob[],
  max: number | null,
): Promise<Blob> {
  const { PDFDocument } = await lib();
  const out = await PDFDocument.create();
  const share = max
    ? Math.floor((max - 2500 * blobs.length - 1500) / blobs.length)
    : null;
  if (share !== null && share < 12_000) throw new FileProblem("impossible");
  for (const blob of blobs) {
    const bitmap = await decode(blob);
    const fit = await fitScan(bitmap, share);
    bitmap.close();
    await addImagePage(out, fit.blob, fit.width, fit.height);
  }
  const result = await save(out);
  if (max && result.size > max) throw new FileProblem("impossible");
  return result;
}

export interface Compressed {
  blob: Blob;
  /** True when pages became pictures, so text can no longer be selected. */
  flattened: boolean;
}

/** Tries a lossless rewrite first, then redraws pages at the highest quality that fits. */
export async function compressPdf(
  blob: Blob,
  max: number,
): Promise<Compressed> {
  if (blob.size <= max) return { blob, flattened: false };
  const doc = await open(blob);
  const lossless = toBlob(
    await doc.save({ useObjectStreams: true }),
    "application/pdf",
  );
  if (lossless.size <= max) return { blob: lossless, flattened: false };
  const count = doc.getPageCount();
  const share = Math.floor((max - 1500 - 1200 * count) / count);
  if (share < 12_000) throw new FileProblem("impossible");
  const { PDFDocument } = await lib();
  for (const longSide of [1650, 1350, 1100, 950]) {
    const out = await PDFDocument.create();
    let fits = true;
    await renderPages(blob, longSide, async (canvas, _i, size) => {
      if (!fits) return;
      const jpeg = await encodeWithin(canvas, { max: share, floor: 0.45 });
      if (!jpeg) {
        fits = false;
        return;
      }
      const page = out.addPage(size);
      const image = await out.embedJpg(await bytesOf(jpeg.blob));
      page.drawImage(image, { x: 0, y: 0, width: size[0], height: size[1] });
    });
    if (!fits) continue;
    const result = await save(out);
    if (result.size <= max) return { blob: result, flattened: true };
  }
  throw new FileProblem("impossible");
}

export interface SheetOptions {
  paper: "a4" | "4x6";
  photoMm: [number, number];
  copies: number;
  gapMm: number;
  marks: boolean;
}

/** How many photos fit, and where. Positions are in millimetres from the top left. */
export function sheetLayout(o: SheetOptions) {
  const paper: [number, number] =
    o.paper === "a4" ? [210, 297] : [101.6, 152.4];
  const margin = 5;
  const [w, h] = o.photoMm;
  const across = Math.floor((paper[0] - 2 * margin + o.gapMm) / (w + o.gapMm));
  const down = Math.floor((paper[1] - 2 * margin + o.gapMm) / (h + o.gapMm));
  const room = Math.max(0, across) * Math.max(0, down);
  const count = Math.min(room, o.copies);
  const spots = Array.from({ length: count }, (_, i) => ({
    x: margin + (i % across) * (w + o.gapMm),
    y: margin + Math.floor(i / across) * (h + o.gapMm),
  }));
  return { paper, room, spots };
}

export async function photoSheet(jpeg: Blob, o: SheetOptions): Promise<Blob> {
  const { PDFDocument, rgb } = await lib();
  const { paper, spots } = sheetLayout(o);
  if (!spots.length) throw new FileProblem("impossible");
  const out = await PDFDocument.create();
  const page = out.addPage([mm(paper[0]), mm(paper[1])]);
  const image = await out.embedJpg(await bytesOf(jpeg));
  const [w, h] = o.photoMm;
  for (const s of spots) {
    const x = mm(s.x);
    const y = mm(paper[1] - s.y - h);
    page.drawImage(image, { x, y, width: mm(w), height: mm(h) });
    if (o.marks)
      page.drawRectangle({
        x,
        y,
        width: mm(w),
        height: mm(h),
        borderWidth: 0.3,
        borderColor: rgb(0.6, 0.6, 0.6),
      });
  }
  return save(out);
}

/** Cards at their real size on one A4 page. Upright cards stand next to each other. */
export async function cardSheet(sides: Blob[]): Promise<Blob> {
  const { PDFDocument } = await lib();
  const out = await PDFDocument.create();
  const page = out.addPage(A4);
  for (const [i, blob] of sides.entries()) {
    const bitmap = await decode(blob);
    const upright = bitmap.height > bitmap.width;
    const [w, h] = upright ? [54, 85.6] : [85.6, 54];
    const dots = 300 / 25.4;
    const scale = Math.min(
      (w * dots) / bitmap.width,
      (h * dots) / bitmap.height,
    );
    const canvas = render(bitmap, {
      width: bitmap.width * scale,
      height: bitmap.height * scale,
    });
    bitmap.close();
    const jpeg = await encodeWithin(canvas, {});
    const image = await out.embedJpg(await bytesOf(jpeg!.blob));
    const fit = Math.min(mm(w) / canvas.width, mm(h) / canvas.height);
    const [width, height] = [canvas.width * fit, canvas.height * fit];
    // Two upright cards share the middle of the page. Wide ones go below each other.
    const across = upright ? sides.length : 1;
    const place = upright ? i : 0;
    const row = upright ? 0 : i;
    const middle = A4[0] / 2 + mm((place - (across - 1) / 2) * (w + 12));
    page.drawImage(image, {
      x: middle - width / 2,
      y: A4[1] - mm(30 + row * (h + 12)) - height,
      width,
      height,
    });
  }
  return save(out);
}

/** Drawn pages, each filling one A4 sheet. */
export async function canvasPdf(pages: HTMLCanvasElement[]): Promise<Blob> {
  const { PDFDocument } = await lib();
  const out = await PDFDocument.create();
  for (const canvas of pages) {
    const jpeg = await encodeWithin(canvas, {});
    const image = await out.embedJpg(await bytesOf(jpeg!.blob));
    const page = out.addPage(A4);
    page.drawImage(image, { x: 0, y: 0, width: A4[0], height: A4[1] });
  }
  return save(out);
}

/** Pictures and PDF pages on A4: one, two or four on a side, each turned to use the room. */
export async function printPdf(
  files: Blob[],
  each: 1 | 2 | 4,
  grey: boolean,
): Promise<{ blob: Blob; pages: number }> {
  const { PDFDocument } = await lib();
  const out = await PDFDocument.create();
  const edge = mm(7);
  const [cols, rows] = each === 4 ? [2, 2] : [1, each];
  const w = (A4[0] - edge * (cols + 1)) / cols;
  const h = (A4[1] - edge * (rows + 1)) / rows;
  let n = 0;
  let page = null as ReturnType<Pdf["addPage"]> | null;
  const put = async (source: Drawable) => {
    if (n >= 60) throw new FileProblem("pages");
    if (n % each === 0) page = out.addPage(A4);
    const turned = source.width > source.height !== w > h;
    const [sw, sh] = turned
      ? [source.height, source.width]
      : [source.width, source.height];
    const fit = Math.min(w / sw, h / sh);
    // 200 dots per inch are enough for paper, and small pictures are not blown up.
    const dots = Math.min(1, (fit * 200) / 72);
    const canvas = render(source, {
      width: sw * dots,
      height: sh * dots,
      rotate: turned ? 1 : 0,
      grey,
    });
    const jpeg = await encodeWithin(canvas, {});
    const image = await out.embedJpg(await bytesOf(jpeg!.blob));
    const col = (n % each) % cols;
    const row = Math.floor((n % each) / cols);
    const [width, height] = [sw * fit, sh * fit];
    page!.drawImage(image, {
      x: edge + col * (w + edge) + (w - width) / 2,
      y: A4[1] - edge - row * (h + edge) - h + (h - height) / 2,
      width,
      height,
    });
    n++;
  };
  for (const file of files) {
    if (sniff(await bytesOf(file)) === "application/pdf")
      await renderPages(file, 2339, put);
    else {
      const bitmap = await decode(file);
      await put(bitmap);
      bitmap.close();
    }
  }
  return { blob: await save(out), pages: Math.ceil(n / each) };
}
