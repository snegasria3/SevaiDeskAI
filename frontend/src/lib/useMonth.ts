import { useState } from "react";
import { dayOf } from "./applications";

/** The month on the screen, as 2026-12. It cannot go past the present one. */
export function useMonth() {
  const now = dayOf(Date.now()).slice(0, 7);
  const [month, setMonth] = useState(now);
  const move = (by: number) => {
    const [y, m] = month.split("-").map(Number);
    const next = dayOf(new Date(y, m - 1 + by, 1, 12).getTime()).slice(0, 7);
    if (next <= now) setMonth(next);
  };
  return { month, move, isNow: month === now };
}
