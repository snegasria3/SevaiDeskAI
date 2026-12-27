import type { Requirement } from "./types";

/** The file rule of one requirement in a few words. */
export function limitText(
  r: Requirement,
  L: (en: string, ta: string) => string,
): string {
  const s = r.file_spec;
  if (!s) return "";
  const parts = [];
  if (s.min_bytes && s.max_bytes)
    parts.push(`${Math.floor(s.min_bytes / 1024)}–${s.max_bytes / 1000} KB`);
  else if (s.max_bytes)
    parts.push(
      L(`up to ${s.max_bytes / 1000} KB`, `${s.max_bytes / 1000} KB வரை`),
    );
  if (s.width_px) parts.push(`${s.width_px}×${s.height_px} px`);
  else if (s.physical_dimensions) parts.push(s.physical_dimensions);
  parts.push(
    s.mime_types
      .map((m) => m.split("/")[1].replace("jpeg", "jpg").toUpperCase())
      .join(", "),
  );
  return parts.join(" · ");
}

type Say = (en: string, ta: string) => string;

export const pagesText = (n: number | undefined, L: Say) =>
  L(`${n} ${n === 1 ? "page" : "pages"}`, `${n} பக்கம்`);

export const daysText = (n: number, L: Say) =>
  L(`${n} ${n === 1 ? "day" : "days"}`, n === 1 ? "1 நாள்" : `${n} நாட்கள்`);
