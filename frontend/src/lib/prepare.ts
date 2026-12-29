import { fieldsFromText, kindFromText } from "./paperText";
import {
  bestPapers,
  cleanScan,
  pageToRead,
  papersIn,
  toPortalType,
} from "./enhance";
import {
  bytesOf,
  centreCrop,
  decode,
  encodeWithin,
  FileProblem,
  fitScan,
  inspect,
  MAX_FILE,
  inside,
  render,
  signatureBox,
  sniff,
  straighten,
  whitePaper,
  type Drawable,
} from "./image";
import { compressPdf, pdfInfo, pdfText, renderPages, scansToPdf } from "./pdf";
import { findPortrait, HEAD, portraitCrop } from "./portrait";
import type { Crop, Doc, Output, PageShape, Requirement } from "./types";

export interface PrepareOptions {
  crop?: Crop;
  /** Name and date printed under an exam photo. */
  strip?: [string, string];
  /** Keep the picture as it came: no straightening or brightening. */
  plain?: boolean;
}

const WORDS: [RegExp, RegExp][] = [
  [/photo|portrait|passport.?size|selfie|புகைப்பட/i, /^photo$/],
  [/sign|கையொப்ப/i, /^signature$/],
  [/income.?certificate|வருமான/i, /income/],
  [/community|சாதி/i, /community/],
  [/nativity|பிறப்பிட/i, /nativity/],
  [/mark.?(sheet|statement)|மதிப்பெண்/i, /mark|sslc|hsc/],
  [/transfer.?cert|மாற்றுச்/i, /transfer|tc/],
  [/medical|மருத்துவ/i, /medical|disab/],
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
  original: File,
  wanted: Requirement[],
  /** The line it was added to. Without one, the name of the file may tell. */
  chosen?: string,
): Promise<Doc> {
  if (original.size > MAX_FILE || !original.size) throw new FileProblem("size");
  const file = await toPortalType(original);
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
    page: null,
    cleanThumb: null,
    kind: null,
    stage: "new",
    problem: null,
    legible: true,
    cutOff: false,
    readings: {},
  };
  let guess = chosen ?? suggest(file.name, wanted);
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
    doc.kind = kindFromText(text);
    const fields = fieldsFromText(text);
    if (Object.keys(fields).length) {
      doc.fields = fields;
      doc.fieldSource = "pdf_text";
      // Good enough without AI. With AI the page is still looked at, for what has no label.
      doc.stage = "read";
    }
  } else {
    const bitmap = await decode(blob);
    doc.width = bitmap.width;
    doc.height = bitmap.height;
    const media = wanted.find((r) => r.id === guess)?.media ?? "document";
    // Judge the cleaned page, because that is what will be used.
    doc.quality = inspect(
      media === "document" ? clean(blob, bitmap, null).canvas : bitmap,
      media,
    );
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

async function thumbnail(source: Drawable): Promise<string> {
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
    const steps = new Set<string>();
    if (!options.plain)
      docs = await Promise.all(docs.map((d) => cleanDoc(d, steps)));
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
        [...steps, "joined", ...(out.flattened ? ["flattened"] : [])],
        docs,
      );
    }
    return pdfResult(
      await scansToPdf(
        docs.map((d) => d.file),
        max,
      ),
      [...steps, "joined"],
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
    const cleaned =
      options.crop || options.plain
        ? { canvas: bitmap, steps: [] }
        : clean(first.file, bitmap, first.page);
    if (!r.accepted_types.includes("image/jpeg")) {
      const page = await fitScan(cleaned.canvas, null, { crop: options.crop });
      return pdfResult(
        await scansToPdf([page.blob], max),
        [...cleaned.steps, "converted"],
        docs,
      );
    }
    const fit = await fitScan(cleaned.canvas, max, { crop: options.crop });
    return {
      blob: fit.blob,
      mime: "image/jpeg",
      width: fit.width,
      height: fit.height,
      pages: 1,
      notes: [
        ...cleaned.steps,
        fit.blob.size < first.file.size ? "compressed" : "converted",
      ],
    };
  } finally {
    bitmap.close();
  }
}

/** The last cleaned picture. Checking a new upload and preparing it need the same work. */
let recent: {
  file: Blob;
  page: PageShape | null;
  cleaned: ReturnType<typeof cleanScan>;
} | null = null;
export function forgetPictures() {
  recent = null;
}
function clean(file: Blob, bitmap: ImageBitmap, page: PageShape | null) {
  if (recent?.file !== file || recent.page !== page) {
    const cleaned = cleanScan(bitmap, page);
    // The bitmap is closed after use, so keep a drawing of it instead.
    if (cleaned.canvas === bitmap)
      cleaned.canvas = render(bitmap, {
        width: bitmap.width,
        height: bitmap.height,
      });
    recent = { file, page, cleaned };
  }
  return recent.cleaned;
}

/** A cleaned copy of a picture page. PDFs and already clean pages pass through. */
async function cleanDoc(doc: Doc, steps: Set<string>): Promise<Doc> {
  if (doc.mime === "application/pdf") return doc;
  const bitmap = await decode(doc.file);
  try {
    const cleaned = clean(doc.file, bitmap, doc.page);
    if (!cleaned.steps.length) return doc;
    cleaned.steps.forEach((s) => steps.add(s));
    const page = render(cleaned.canvas, {
      width: cleaned.canvas.width,
      height: cleaned.canvas.height,
    });
    const fit = await encodeWithin(page, {});
    return { ...doc, file: fit!.blob, mime: "image/jpeg" };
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
  const original = await decode(doc.file);
  // A printed photo found on a table is cut out first. A crop by hand uses the original.
  const bitmap =
    doc.page && (doc.page.corners || doc.page.turns) && !options.crop
      ? cutOut(original, doc.page)
      : original;
  try {
    const ratio = targetRatio(r);
    // A face is cut to shape. A signature is only freed of empty paper, and never cut.
    const signature = r.media === "signature";
    const crop =
      options.crop ??
      (signature
        ? doc.page?.by === "you"
          ? { x: 0, y: 0, w: 1, h: 1 }
          : signatureBox(bitmap)
        : cutPortrait(doc, bitmap, ratio));
    const notes =
      ratio || options.crop || crop.w * crop.h < 0.98 ? ["cropped"] : [];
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
      const canvas = signature
        ? whitePaper(inside(bitmap, width, height, crop))
        : render(bitmap, { width, height, crop, strip });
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
    original.close();
  }
}

/** The face in the middle where AI found it, else the middle of the photo. */
function cutPortrait(
  { portrait }: Doc,
  { width, height }: Drawable,
  ratio: number | null,
): Crop {
  const whole = { x: 0, y: 0, w: 1, h: 1 };
  if (!ratio) return portrait?.photo ?? whole;
  return portrait
    ? portraitCrop(portrait, width, height, ratio, HEAD.card)
    : centreCrop(width, height, ratio);
}

/** Looks for the person in a photo. A printed frame, rulers and sizes are left out of every copy. */
export async function portraitOf(
  doc: Doc,
  signal?: AbortSignal,
): Promise<Partial<Doc>> {
  if (doc.mime === "application/pdf" || doc.page?.turns) return {};
  const portrait = await findPortrait(doc.file, true, signal);
  if (!portrait.photo && !portrait.head) return {};
  return { portrait, page: { corners: null, turns: 0, by: "ai" } };
}

/** A photo or signature without what lies around it. */
function pictureAlone(doc: Doc, bitmap: ImageBitmap): Drawable {
  const { portrait, page } = doc;
  if (doc.kind === "photo" && portrait) {
    const ratio = 35 / 45;
    const { width: w, height: h } = bitmap;
    const crop = portrait.head
      ? portraitCrop(portrait, w, h, ratio, HEAD.card)
      : portrait.photo!;
    return render(bitmap, { width: crop.w * w, height: crop.h * h, crop });
  }
  const cut = page ? cutOut(bitmap, page) : bitmap;
  if (doc.kind !== "signature") return cut;
  const crop =
    page?.by === "you" ? { x: 0, y: 0, w: 1, h: 1 } : signatureBox(cut);
  const [width, height] = [crop.w * cut.width, crop.h * cut.height];
  return whitePaper(render(cut, { width, height, crop }));
}

/** Where the signature is, as corners that the operator can move. */
export async function signatureShape(doc: Doc): Promise<PageShape | null> {
  if (doc.mime === "application/pdf") return null;
  const bitmap = await decode(doc.file);
  try {
    const { x, y, w, h } = signatureBox(bitmap);
    if (w * h > 0.95) return null;
    const corners = [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
    return { corners, turns: 0, by: "ai" };
  } finally {
    bitmap.close();
  }
}

function cutOut(source: Drawable, page: PageShape): Drawable {
  const flat = page.corners ? straighten(source, page.corners) : source;
  if (!page.turns) return flat;
  const side = page.turns % 2 === 1;
  return render(flat, {
    width: side ? flat.height : flat.width,
    height: side ? flat.width : flat.height,
    rotate: page.turns as 1 | 2 | 3,
  });
}

/** The first page as a picture, before any cleaning. */
async function firstPage(
  doc: Doc,
  side: number,
  use: (source: Drawable) => Promise<void>,
) {
  if (doc.mime === "application/pdf")
    return void (await renderPages(doc.file, side, use, 1));
  const bitmap = await decode(doc.file);
  try {
    await use(bitmap);
  } finally {
    bitmap.close();
  }
}

/** A small picture for the vision model. It needs the whole photo, table included. */
export async function pageForLooking(doc: Doc): Promise<Blob> {
  let out: Blob | null = null;
  await firstPage(doc, 1280, async (source) => {
    const k = Math.min(1, 1280 / Math.max(source.width, source.height));
    const small = render(source, {
      width: source.width * k,
      height: source.height * k,
    });
    out = (await encodeWithin(small, { max: 900_000 }))?.blob ?? null;
  });
  if (!out) throw new FileProblem("impossible");
  return out;
}

/** Combines what the vision model saw with the exact local edges. */
export async function shapeOf(
  doc: Doc,
  seen: { papers: [number, number][][]; turns: number },
): Promise<PageShape> {
  if (doc.mime === "application/pdf")
    return { corners: null, turns: 0, by: "ai" };
  const bitmap = await decode(doc.file);
  try {
    const ai = seen.papers.map((p) => p.map(([x, y]) => ({ x, y })));
    const [corners = null, ...more] = bestPapers(ai, papersIn(bitmap));
    return {
      corners,
      more,
      turns: seen.turns,
      by: "ai",
    };
  } finally {
    bitmap.close();
  }
}

/** The straight, bright, upright page: a small one to show and its quality. */
export async function showClean(doc: Doc): Promise<Partial<Doc>> {
  if (doc.mime === "application/pdf") return { cleanThumb: doc.thumb };
  const picture = doc.kind === "photo" || doc.kind === "signature";
  const bitmap = await decode(doc.file);
  try {
    const canvas = picture
      ? pictureAlone(doc, bitmap)
      : clean(doc.file, bitmap, doc.page).canvas;
    return {
      cleanThumb: await thumbnail(canvas),
      quality: inspect(
        canvas,
        picture ? (doc.kind as "photo" | "signature") : "document",
      ),
    };
  } finally {
    bitmap.close();
  }
}

/** A clean copy for the customer's record, for a paper that no checklist asked for. */
export async function copyOf(doc: Doc): Promise<Blob> {
  if (doc.mime === "application/pdf") return doc.file;
  const bitmap = await decode(doc.file);
  try {
    const picture = doc.kind === "photo" || doc.kind === "signature";
    const page = picture
      ? pictureAlone(doc, bitmap)
      : clean(doc.file, bitmap, doc.page).canvas;
    return (await fitScan(page, 900_000)).blob;
  } finally {
    bitmap.close();
  }
}

/** One straight page for the models that read it, small enough to send. */
export async function pageForReading(doc: Doc): Promise<Blob> {
  let out: Blob | null = null;
  await firstPage(doc, 1800, async (source) => {
    const page =
      doc.mime === "application/pdf" ? source : pageToRead(source, doc.page);
    out = (await encodeWithin(page as HTMLCanvasElement, { max: 1_900_000 }))!
      .blob;
  });
  if (!out) throw new FileProblem("impossible");
  return out;
}
