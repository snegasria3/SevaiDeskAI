/** What a portal says about a file, read from the words beside the box. */
export interface FileLimits {
  min: number | null;
  max: number | null;
  width: number | null;
  height: number | null;
  /** Width divided by height, when only centimetres are given. */
  ratio: number | null;
  types: ("jpg" | "png" | "pdf")[];
}

const UNIT = "(kb|kilobytes?|mb|megabytes?|கேபி|கே\\.பி|எம்பி|எம்\\.பி)";
const RANGE = new RegExp(
  `(\\d+(?:\\.\\d+)?)\\s*${UNIT}?\\s*(?:to|-|–|and|முதல்)\\s*(\\d+(?:\\.\\d+)?)\\s*${UNIT}`,
  "i",
);
const ONE = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${UNIT}`, "gi");
const LEAST = /min(imum)?|at least|more than|above|not less|குறைந்த/i;
const big = (unit: string) => /^(m|எம்)/i.test(unit);

export function readLimits(words: string, accept = ""): FileLimits {
  const out: FileLimits = {
    min: null,
    max: null,
    width: null,
    height: null,
    ratio: null,
    types: [],
  };
  const text = words.replace(/\s+/g, " ");
  // Offices count a kilobyte as 1000 or as 1024. These choices are right for both.
  const most = (n: string, unit: string) =>
    Math.floor(+n * (big(unit) ? 1_000_000 : 1_000));
  const least = (n: string, unit: string) =>
    Math.ceil(+n * (big(unit) ? 1_048_576 : 1_024));
  const range = text.match(RANGE);
  if (range && +range[1] > 0) {
    out.min = least(range[1], range[2] ?? range[4]);
    out.max = most(range[3], range[4]);
  } else
    for (const m of text.matchAll(ONE)) {
      if (LEAST.test(text.slice(Math.max(0, m.index - 22), m.index)))
        out.min = least(m[1], m[2]);
      else out.max = Math.min(out.max ?? Infinity, most(m[1], m[2]));
    }
  if (out.min && out.max && out.min >= out.max) out.min = null;

  const px = text.match(
    /(\d{2,4})\s*(?:px|pixels?)?\s*(?:\(?w(?:idth)?\)?)?\s*[x×*]\s*(\d{2,4})\s*(px|pixels?|(?:\(?h(?:eight)?\)?)|\b)(?!\s*(?:cm|mm))/i,
  );
  const cm = text.match(
    /(\d+(?:\.\d+)?)\s*(?:cm|mm)?\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(?:cm|mm)/i,
  );
  const wide = text.match(/width\D{0,12}(\d{2,4})\s*(?:px|pixel)/i);
  const high = text.match(/height\D{0,12}(\d{2,4})\s*(?:px|pixel)/i);
  const size = cm
    ? null
    : px
      ? [px[1], px[2]]
      : wide && high && [wide[1], high[1]];
  if (size && +size[0] >= 40 && +size[1] >= 20) {
    out.width = +size[0];
    out.height = +size[1];
  } else if (cm && +cm[2]) out.ratio = +cm[1] / +cm[2];

  // The box's own list counts most. Words are used only when it has none.
  const kinds = accept.trim() && accept !== "*/*" ? accept : text;
  if (/jpe?g|image\/\*/i.test(kinds)) out.types.push("jpg");
  if (/png|image\/\*/i.test(kinds)) out.types.push("png");
  if (/pdf/i.test(kinds)) out.types.push("pdf");
  return out;
}

/** The limit in a few words, such as "20–50 KB · 200×230 px". */
export function limitWords(l: FileLimits): string {
  const kb = (n: number) => Math.round(n / 1000);
  return [
    l.max && (l.min ? `${kb(l.min)}–${kb(l.max)} KB` : `≤ ${kb(l.max)} KB`),
    l.width && `${l.width}×${l.height} px`,
  ]
    .filter(Boolean)
    .join(" · ");
}
