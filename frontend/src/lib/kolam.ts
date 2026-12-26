/**
 * Draws a sikku kolam: one line that loops around every dot (pulli) without a break.
 * The line crosses between neighbouring dots and turns back at the outer edge.
 */
type Side = 0 | 1 | 2 | 3; // left, top, right, bottom
const STEP: [number, number][] = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
];
const back = (s: Side) => ((s + 2) % 4) as Side;

export interface Kolam {
  dots: [number, number][];
  loops: string[];
  size: number;
}

/** A diamond of dots: 1, 3, 5 … 2n-1 … 5, 3, 1. */
export function diamond(n: number): [number, number][] {
  const dots: [number, number][] = [];
  for (let y = 1 - n; y < n; y++)
    for (let x = Math.abs(y) - n + 1; x < n - Math.abs(y); x++)
      dots.push([x, y]);
  return dots;
}

export function kolam(dots: [number, number][]): Kolam {
  const has = new Set(dots.map(String));
  const inside = ([x, y]: [number, number], s: Side) =>
    has.has(`${x + STEP[s][0]},${y + STEP[s][1]}`);
  const used = new Set<string>();
  const loops: string[] = [];
  const reach = Math.max(...dots.flat().map(Math.abs)) + 1;
  const f = (v: number) => +(v * 10).toFixed(2);
  for (const dot of dots)
    for (const [first, second] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ] as [Side, Side][]) {
      let at = dot;
      let from = first;
      let to = second;
      let path = "";
      for (;;) {
        const key = `${at}|${[from, to].sort().join()}`;
        if (used.has(key)) break;
        used.add(key);
        const p = (s: Side): [number, number] => [
          at[0] + STEP[s][0] / 2,
          at[1] + STEP[s][1] / 2,
        ];
        const a = p(from);
        const b = p(to);
        const way = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
        // Straight through a crossing, along the rim where there is no neighbour.
        const lean = (s: Side): [number, number] =>
          inside(at, s)
            ? [way[0] * 0.17, way[1] * 0.17]
            : STEP[s][0]
              ? [0, way[1] * 0.34]
              : [way[0] * 0.34, 0];
        const u = lean(from);
        const v = lean(to);
        if (!path) path = `M${f(a[0])} ${f(a[1])}`;
        path += `C${f(a[0] + u[0])} ${f(a[1] + u[1])} ${f(b[0] - v[0])} ${f(b[1] - v[1])} ${f(b[0])} ${f(b[1])}`;
        const next = back(from);
        if (inside(at, to)) {
          at = [at[0] + STEP[to][0], at[1] + STEP[to][1]];
          from = back(to);
        } else from = to;
        to = next;
      }
      if (path) loops.push(path + "Z");
    }
  return { dots, loops, size: reach * 10 };
}
