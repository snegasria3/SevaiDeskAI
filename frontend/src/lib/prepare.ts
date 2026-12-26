import {
  bytesOf,
  centreCrop,
  decode,
  encodeWithin,
  FileProblem,
  fitScan,
  inspect,
  MAX_FILE,
  render,
  sniff,
  toBlob,
} from "./image";
import { compressPdf, pdfInfo, pdfText, renderPages, scansToPdf } from "./pdf";
import { fieldsFromText } from "./compare";
import type { Crop, Doc, Output, Requirement } from "./types";

export interface PrepareOptions {
  crop?: Crop;
  /** Name and date printed under an exam photo. */
  strip?: [string, string];
}

const WORDS: [RegExp, RegExp][] = [
  [/photo|portrait|passport.?size|selfie|புகைப்பட/i, /^photo$/],
  [/sign|கையொப்ப/i, /^signature$/],
  [/salary|payslip|சம்பள/i, /salary/],
  [/\bpan\b|pan.?card/i, /^pan/],
  [/declaration|உறுதிமொழி/i, /^declaration$/],
  [/consent/i, /consent/],
  [/aadhaar|aadhar|ஆதார்/i, /^aadhaar$/],
  [/passbook|bank|வங்கி/i, /^bank$/],
  [/death|இறப்பு/i, /death/],
  [/birth|பிறப்பு/i, /birth|dob/],
  [/chitta|சிட்டா/i, /chitta/],
  [/adangal|அடங்கல்/i, /adangal/],
  [/police/i, /police/],
  [/tahsildar|loss/i, /loss/],
  [/land|patta|நில/i, /land/],
  [/ration|address|smart.?card|voter|முகவரி|குடும்ப அட்டை/i, /address|residence/],
];

/** A guess from the file name or its text. The operator can always change it. */
export function suggest(text: string, wanted: Requirement[]): string | null {
  for (const [words, id] of WORDS)
    if (words.test(text)) {
      const match = wanted.find(
        (r) => r.kind !== "manual_action" && id.test(r.id),
      );
      if (match) return match.id;
    }
  return null;
}

export async function readUpload(
  id: string,
  file: File,
  wanted: Requirement[],
): Promise<Doc> {
  if (file.size > MAX_FILE || !file.size) throw new FileProblem("size");
  const mime = sniff(await bytesOf(file));
  if (!mime) throw new FileProblem("type");
  const blob = file.slice(0, file.size, mime);
  const doc: Doc = {
    id,
    name: file.name,
    file: blob,
    mime,
    width: null,
    height: null,
    pages: 1,
    thumb: null,
    quality: null,
    signed: false,
    requirementId: null,
    suggested: false,
    role: "applicant",
    fields: {},
    fieldSource: "none",
  };
  let guess = suggest(file.name, wanted);
  if (mime === "application/pdf") {
    const info = await pdfInfo(blob);
    doc.pages = info.pages;
    doc.signed = info.signed;
    let text = "";
    await renderPages(
      blob,
      1200,
      async (canvas) => {
        doc.thumb = await thumbnail(canvas);
        text = await pdfText(blob);
        // Text pages are always sharp, so only judge pages that are pictures.
        if (text.trim().length < 20) doc.quality = inspect(canvas, "document");
      },
      1,
    );
    guess ??= suggest(text.slice(0, 200), wanted);
    const fields = fieldsFromText(text);
    if (Object.keys(fields).length) {
      doc.fields = fields;
      doc.fieldSource = "pdf_text";
    }
  } else {
    const bitmap = await decode(blob);
    doc.width = bitmap.width;
    doc.height = bitmap.height;
    const media = wanted.find((r) => r.id === guess)?.media ?? "document";
    doc.quality = inspect(bitmap, media);
    doc.thumb = await thumbnail(bitmap);
    bitmap.close();
  }
  if (guess) {
    doc.requirementId = guess;
    doc.suggested = true;
    doc.role = wanted.find((r) => r.id === guess)!.subject_role;
  }
  return doc;
}

async function thumbnail(
  source: ImageBitmap | HTMLCanvasElement,
): Promise<string> {
  const scale = Math.min(1, 360 / Math.max(source.width, source.height));
  const canvas = render(source, {
    width: source.width * scale,
    height: source.height * scale,
  });
  return canvas.toDataURL("image/jpeg", 0.8);
}

export function targetRatio(r: Requirement): number | null {
  const s = r.file_spec;
  if (s?.width_px && s.height_px)
    return s.width_px / (s.height_px - (s.name_strip_px ?? 0));
  if (s?.aspect_ratio) {
    const [w, h] = s.aspect_ratio.split(":").map(Number);
    return w / h;
  }
  return null;
}

type Made = Omit<Output, "requirementId" | "docIds" | "url">;

/** Makes a copy that fits one requirement. Originals are never changed. */
export async function prepare(
  r: Requirement,
  docs: Doc[],
  options: PrepareOptions = {},
): Promise<Made> {
  const spec = r.file_spec;
  const [first] = docs;
  if (r.media !== "document") {
    if (first.mime === "application/pdf") throw new FileProblem("type");
    return preparePicture(r, first, options);
  }
  const max = spec?.max_bytes ?? null;
  if (docs.length > 1) {
    if (docs.some((d) => d.mime === "application/pdf")) {
      const { buildPdf } = await import("./pdf");
      const joined = await buildPdf(
        docs.flatMap((d) =>
          Array.from({ length: d.pages }, (_, page) => ({
            blob: d.file,
            mime: d.mime,
            page,
            turns: 0,
          })),
        ),
      );
      const out = max
        ? await compressPdf(joined, max)
        : { blob: joined, flattened: false };
      return pdfResult(
        out.blob,
        ["joined", ...(out.flattened ? ["flattened"] : [])],
        docs,
      );
    }
    return pdfResult(
      await scansToPdf(
        docs.map((d) => d.file),
        max,
      ),
      ["joined"],
      docs,
    );
  }
  if (first.mime === "application/pdf") {
    if (!max || first.file.size <= max)
      return pdfResult(first.file, ["unchanged"], docs);
    const out = await compressPdf(first.file, max);
    const notes = [out.flattened ? "flattened" : "compressed"];
    if (first.signed) notes.push("signature_lost");
    return pdfResult(out.blob, notes, docs);
  }
  const bitmap = await decode(first.file);
  try {
    const fit = await fitScan(bitmap, max, { crop: options.crop });
    return {
      blob: fit.blob,
      mime: "image/jpeg",
      width: fit.width,
      height: fit.height,
      pages: 1,
      notes: [fit.blob.size < first.file.size ? "compressed" : "converted"],
    };
  } finally {
    bitmap.close();
  }
}

function pdfResult(blob: Blob, notes: string[], docs: Doc[]): Made {
  const pages = docs.reduce((n, d) => n + d.pages, 0);
  return {
    blob,
    mime: "application/pdf",
    width: null,
    height: null,
    pages,
    notes,
  };
}

async function preparePicture(
  r: Requirement,
  doc: Doc,
  options: PrepareOptions,
): Promise<Made> {
  const spec = r.file_spec;
  const bitmap = await decode(doc.file);
  try {
    const ratio = targetRatio(r);
    const crop =
      options.crop ??
      (ratio
        ? centreCrop(bitmap.width, bitmap.height, ratio)
        : { x: 0, y: 0, w: 1, h: 1 });
    const notes = ratio || options.crop ? ["cropped"] : [];
    let width = spec?.width_px ?? crop.w * bitmap.width;
    let height = spec?.height_px ?? crop.h * bitmap.height;
    if (!spec?.width_px) {
      const scale = Math.min(1, 800 / Math.max(width, height));
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }
    const strip = spec?.name_strip_px
      ? {
          height: spec.name_strip_px,
          lines: options.strip ?? (["", ""] as [string, string]),
        }
      : undefined;
    if (strip && !options.strip?.every((line) => line.trim()))
      notes.push("strip_empty");
    for (;;) {
      const canvas = render(bitmap, { width, height, crop, strip });
      const fit = await encodeWithin(canvas, {
        min: spec?.min_bytes,
        max: spec?.max_bytes,
        dpi: spec?.dpi,
      });
      if (fit) {
        if (fit.padded) notes.push("padded");
        return {
          blob: fit.blob,
          mime: "image/jpeg",
          width,
          height,
          pages: 1,
          notes,
        };
      }
      if (spec?.width_px || Math.max(width, height) < 260)
        throw new FileProblem("impossible");
      width = Math.round(width * 0.85);
      height = Math.round(height * 0.85);
    }
  } finally {
    bitmap.close();
  }
}

/** One readable page for Document AI, small enough to send. */
export async function pageForReading(doc: Doc): Promise<Blob> {
  if (doc.mime !== "application/pdf") {
    const bitmap = await decode(doc.file);
    const fit = await fitScan(bitmap, 1_500_000);
    bitmap.close();
    return fit.blob;
  }
  let page: Blob | null = null;
  await renderPages(
    doc.file,
    1800,
    async (canvas) => {
      page = (await encodeWithin(canvas, { max: 1_500_000 }))?.blob ?? null;
    },
    1,
  );
  if (!page) throw new FileProblem("impossible");
  return toBlob(await bytesOf(page), "image/jpeg");
}
