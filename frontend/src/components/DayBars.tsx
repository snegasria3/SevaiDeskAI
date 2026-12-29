import { useState } from "react";
import { useWorkspace } from "../lib/workspace";

/** The next clean number above the highest bar: 1, 2 or 5 with zeros. */
export function roof(most: number): number {
  if (most <= 4) return 4;
  const ten = 10 ** Math.floor(Math.log10(most));
  return [1, 2, 4, 5, 10].map((n) => n * ten).find((n) => n >= most)!;
}

/** One bar for each day of a month. The day under the pointer or finger is spelled out above. */
export function DayBars({
  days,
  show,
  label,
}: {
  days: { day: string; value: number }[];
  /** Writes one amount. */
  show: (n: number) => string;
  label: string;
}) {
  const { L, lang } = useWorkspace();
  const [at, setAt] = useState<number | null>(null);
  const top = roof(Math.max(...days.map((d) => d.value)));
  const best = days.reduce((a, b) => (b.value > a.value ? b : a));
  const shown = at === null ? (best.value ? best : null) : days[at];
  const name = (day: string) =>
    new Date(day + "T12:00").toLocaleDateString(`${lang}-IN-u-nu-latn`, {
      day: "numeric",
      month: "short",
      weekday: "short",
    });
  return (
    <figure className="day-bars" aria-label={label}>
      <figcaption>
        {shown ? (
          <>
            <strong>{show(shown.value)}</strong>{" "}
            {at === null
              ? L(
                  `best day, ${name(shown.day)}`,
                  `சிறந்த நாள், ${name(shown.day)}`,
                )
              : name(shown.day)}
          </>
        ) : (
          L("Nothing yet this month.", "இந்த மாதம் இன்னும் எதுவும் இல்லை.")
        )}
      </figcaption>
      <div className="plot">
        {[1, 0.5].map((part) => (
          <span
            key={part}
            className="grid"
            style={{ bottom: part * 100 + "%" }}
          >
            {show(top * part)}
          </span>
        ))}
        <ol onPointerLeave={() => setAt(null)}>
          {days.map((d, i) => (
            <li key={d.day}>
              <button
                type="button"
                aria-label={`${name(d.day)}: ${show(d.value)}`}
                onPointerEnter={() => setAt(i)}
                onFocus={() => setAt(i)}
                onBlur={() => setAt(null)}
              >
                <i style={{ height: (d.value / top) * 100 + "%" }} />
              </button>
              {(i === 0 || (i + 1) % 5 === 0) && <small>{i + 1}</small>}
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}
