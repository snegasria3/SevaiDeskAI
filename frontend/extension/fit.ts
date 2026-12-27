/** Makes a copy of a customer's file that the portal accepts. The original stays as it is. */
import {
  centreCrop,
  decode,
  encodeWithin,
  FileProblem,
  fitScan,
  makeCanvas,
  render,
  stack,
} from "../src/lib/image";
import type { FileLimits } from "../src/lib/fileLimits";
import type { FileData } from "./shapes";

const toBlob = (f: FileData) =>
  new Blob([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], {
    type: f.mime,
  });
const encode = (blob: Blob) =>
  new Promise<string>((done, failed) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).split(",")[1] ?? "");
    r.onerror = () => failed(r.error);
    r.readAsDataURL(blob);
  });

export interface Fitted {
  file: FileData;
  bytes: number;
  changed: boolean;
}

/** Throws a FileProblem when the limit cannot be met without making the file unreadable. */
export async function fitFile(
  file: FileData,
  kind: string,
  limits: FileLimits,
): Promise<Fitted> {
  const blob = toBlob(file);
  const pdf = file.mime === "application/pdf";
  const { min, max, width, height, types } = limits;
  const type = pdf ? "pdf" : file.mime === "image/png" ? "png" : "jpg";
  const typeOk = !types.length || types.includes(type);
  const sizeOk =
    (!max || blob.size <= max) && (!min || blob.size >= min || pdf);
  const portrait = kind === "photo";
  const picture = portrait || kind === "signature";
  if (typeOk && sizeOk && (pdf || (!width && !(limits.ratio && portrait))))
    return { file, bytes: blob.size, changed: false };

  const done = async (made: Blob): Promise<Fitted> => {
    if (max && made.size > max) throw new FileProblem("impossible");
    const end = made.type === "application/pdf" ? "pdf" : "jpg";
    return {
      file: {
        name: file.name.replace(/\.\w+$/, "") + "." + end,
        mime: made.type,
        data: await encode(made),
      },
      bytes: made.size,
      changed: true,
    };
  };
  const image = !types.length || types.some((t) => t !== "pdf");
  if (pdf && typeOk) {
    const { compressPdf } = await import("../src/lib/pdf");
    return done((await compressPdf(blob, max!)).blob);
  }
  if (pdf) {
    const { renderPages } = await import("../src/lib/pdf");
    const pages: HTMLCanvasElement[] = [];
    await renderPages(blob, 1800, async (canvas) => {
      pages.push(
        render(canvas, { width: canvas.width, height: canvas.height }),
      );
    });
    return done((await fitScan(stack(pages), max)).blob);
  }
  if (!image) {
    const { scansToPdf } = await import("../src/lib/pdf");
    return done(await scansToPdf([blob], max));
  }
  const bitmap = await decode(blob);
  try {
    if (!picture) return done((await fitScan(bitmap, max)).blob);
    const ratio = width ? width / height! : limits.ratio;
    // A face is cut to shape. A signature is never cut, it gets white around it.
    const crop =
      ratio && portrait
        ? centreCrop(bitmap.width, bitmap.height, ratio)
        : { x: 0, y: 0, w: 1, h: 1 };
    let w = width ?? bitmap.width * crop.w;
    let h = height ?? bitmap.height * crop.h;
    const scale = width ? 1 : Math.min(1, 900 / Math.max(w, h));
    [w, h] = [Math.round(w * scale), Math.round(h * scale)];
    for (;;) {
      const canvas =
        width && !portrait
          ? inside(bitmap, w, h)
          : render(bitmap, { width: w, height: h, crop });
      const fit = await encodeWithin(canvas, { min, max });
      if (fit) return await done(fit.blob);
      if (width || Math.max(w, h) < 160) throw new FileProblem("impossible");
      [w, h] = [Math.round(w * 0.85), Math.round(h * 0.85)];
    }
  } finally {
    bitmap.close();
  }
}

function inside(source: ImageBitmap, width: number, height: number) {
  const { canvas, ctx } = makeCanvas(width, height);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  const k = Math.min(width / source.width, height / source.height);
  const [w, h] = [source.width * k, source.height * k];
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  return canvas;
}
