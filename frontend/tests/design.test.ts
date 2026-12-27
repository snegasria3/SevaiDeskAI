// @vitest-environment node
import { describe, expect, it } from "vitest";
import { findPapers } from "../src/lib/enhance";
import { diamond, kolam } from "../src/lib/kolam";

/** A grey test picture. `inside` says which pixels belong to the sheet. */
function picture(
  inside: (x: number, y: number) => boolean,
  paper = 220,
  table = 60,
) {
  const grey = new Uint8Array(200 * 260);
  for (let y = 0; y < 260; y++)
    for (let x = 0; x < 200; x++)
      grey[y * 200 + x] = inside(x, y) ? paper : table;
  return grey;
}
const sheet = (x: number, y: number) => {
  const a = 0.12;
  const u = (x - 100) * Math.cos(a) + (y - 130) * Math.sin(a);
  const v = -(x - 100) * Math.sin(a) + (y - 130) * Math.cos(a);
  return Math.abs(u) < 65 && Math.abs(v) < 95;
};

describe("finding the page", () => {
  it("finds the corners of a tilted sheet, even with print on it", () => {
    const grey = picture(sheet);
    for (let y = 100; y < 160; y += 8)
      for (let x = 70; x < 130; x++) grey[y * 200 + x] = 30;
    const found = findPapers(grey, 200, 260)[0];
    expect(found).toHaveLength(4);
    const turn = (u: number, v: number) => [
      (100 + u * Math.cos(0.12) - v * Math.sin(0.12)) / 200,
      (130 + u * Math.sin(0.12) + v * Math.cos(0.12)) / 260,
    ];
    [
      [-65, -95],
      [65, -95],
      [65, 95],
      [-65, 95],
    ].forEach(([u, v], i) => {
      const [x, y] = turn(u, v);
      expect(Math.abs(found[i].x - x)).toBeLessThan(0.02);
      expect(Math.abs(found[i].y - y)).toBeLessThan(0.02);
    });
  });
  it("finds the front and the back of a card, top first", () => {
    const card = (top: number) => (x: number, y: number) =>
      x > 12 && x < 188 && y > top && y < top + 95;
    const [front, back, ...rest] = findPapers(
      picture((x, y) => card(20)(x, y) || card(140)(x, y)),
      200,
      260,
    );
    expect(rest).toEqual([]);
    expect(front[0].y).toBeCloseTo(21 / 260, 1);
    expect(back[0].y).toBeCloseTo(141 / 260, 1);
    expect(back[2].x).toBeCloseTo(188 / 200, 1);
  });
  it("does not take a bright label beside a page for its other side", () => {
    const found = findPapers(
      picture((x, y) => sheet(x, y) || (x > 176 && y < 40)),
      200,
      260,
    );
    expect(found).toHaveLength(1);
  });
  it.each([
    ["a page that fills the picture", picture(() => true)],
    ["a round shape", picture((x, y) => Math.hypot(x - 100, y - 130) < 90)],
    ["a pale shadow", picture(sheet, 250, 225)],
    ["a small bright spot", picture((x, y) => x < 40 && y < 40)],
    ["half a page", picture((x, y) => y < 130 || x < 60)],
  ])("leaves %s alone", (_, grey) =>
    expect(findPapers(grey, 200, 260)).toEqual([]),
  );
});

describe("kolam", () => {
  it.each([2, 3, 4])("goes around every dot of size %i", (n) => {
    const k = kolam(diamond(n));
    expect(k.dots).toHaveLength(2 * n * n - 2 * n + 1);
    // Four curves surround each dot, and no curve is drawn twice.
    const curves = k.loops.join("").match(/C/g)!;
    expect(curves).toHaveLength(k.dots.length * 4);
    for (const loop of k.loops) {
      const start = loop.match(/^M(\S+ \S+?)C/)![1];
      expect(loop.endsWith(start + "Z")).toBe(true);
    }
  });
});
