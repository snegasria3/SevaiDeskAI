import { useMemo } from "react";
import { diamond, kolam } from "../lib/kolam";

/**
 * The app's mark. Drawn once on the home page, and drawn as far as the work has got
 * beside a checklist: the kolam is whole only when every paper is ready.
 */
export function Kolam({
  n = 3,
  progress = 1,
  className = "",
}: {
  n?: number;
  progress?: number;
  className?: string;
}) {
  const k = useMemo(() => kolam(diamond(n)), [n]);
  const s = k.size;
  return (
    <svg
      className={"kolam " + className}
      viewBox={`${-s} ${-s} ${s * 2} ${s * 2}`}
      aria-hidden
    >
      {k.loops.map((d, i) => (
        <path key={"b" + i} d={d} className="kolam-base" />
      ))}
      {k.loops.map((d, i) => (
        <path
          key={i}
          d={d}
          className="kolam-line"
          pathLength={1}
          style={{
            strokeDashoffset: 1 - Math.max(0, Math.min(1, progress)),
            // Round line ends would show as stray dots before any progress.
            opacity: progress > 0 ? undefined : 0,
          }}
        />
      ))}
      {k.dots.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x * 10} cy={y * 10} r={1.1} />
      ))}
    </svg>
  );
}
