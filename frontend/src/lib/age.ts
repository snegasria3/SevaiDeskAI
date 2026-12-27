/** Full years, months and days between two dates written as 1998-04-12, or null. */
export function ageOn(
  birth: string,
  on: string,
): { years: number; months: number; days: number } | null {
  const read = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCDate() === d && date.getUTCMonth() === m - 1
      ? { y, m, d }
      : null;
  };
  const a = read(birth);
  const b = read(on);
  if (!a || !b || birth > on) return null;
  let months = (b.y - a.y) * 12 + b.m - a.m;
  if (b.d < a.d) months--;
  // Days since the last full month. A month without that day ends on its last one.
  const y = a.y + Math.floor((a.m - 1 + months) / 12);
  const m = (a.m - 1 + months) % 12;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const from = Date.UTC(y, m, Math.min(a.d, last));
  const days = Math.round((Date.UTC(b.y, b.m - 1, b.d) - from) / 86_400_000);
  return { years: Math.floor(months / 12), months: months % 12, days };
}
