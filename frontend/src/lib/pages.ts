/** "1-3, 5" becomes zero-based page numbers. Returns null if any part is not valid. */
export function parsePages(text: string, count: number): number[] | null {
  const pages: number[] = [];
  for (const part of text
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)) {
    const m = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return null;
    const from = Number(m[1]);
    const to = Number(m[2] ?? m[1]);
    if (from < 1 || to > count || from > to) return null;
    for (let i = from; i <= to; i++) pages.push(i - 1);
  }
  return pages.length ? pages : null;
}
