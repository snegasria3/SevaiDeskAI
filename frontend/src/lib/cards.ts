import { makeCanvas, type Drawable } from "./image";

/** Pages and cards drawn on a canvas, so Tamil and English print the same on every computer. */
const FONT =
  '"Inter Variable","Noto Sans Tamil Variable","Nirmala UI",sans-serif';
export const fontsReady = () =>
  Promise.all(
    ["400 40px ", "700 40px "].map((f) => document.fonts.load(f + FONT, "Aஅ")),
  );
type Ctx = CanvasRenderingContext2D;

/** Words that belong to the state. A shop must never print a card that looks like theirs. */
const OF_THE_STATE =
  /govern|\bgovt\b|police|election|aadhaar|aadhar|uidai|income tax|passport|ministry|collector|taluk office|tahsil|court|judge|army|navy|air ?force|railway|customs|\bcbi\b|\bncc\b|press card|அரசு|காவல்|தேர்தல்|ஆதார்|வட்டாட்சி|நீதிமன்ற|ஆட்சியர்/i;
export const looksOfficial = (...texts: string[]) =>
  texts.some((t) => OF_THE_STATE.test(t));

export interface IdCard {
  org: string;
  /** A line below the name of the shop or school, such as its place. */
  place: string;
  name: string;
  role: string;
  number: string;
  phone: string;
  blood: string;
  valid: string;
  address: string;
}
export const CARD_COLOURS = [
  "#00655f",
  "#1d4f91",
  "#8a2f3c",
  "#3d3a78",
  "#2f2f2f",
];

function text(
  ctx: Ctx,
  words: string,
  x: number,
  y: number,
  size: number,
  room: number,
  weight = 400,
): number {
  let s = size;
  do ctx.font = `${weight} ${s}px ${FONT}`;
  while (ctx.measureText(words).width > room && --s > 14);
  ctx.fillText(words, x, y);
  return s;
}
/** Breaks a text into lines that fit. Its own line breaks are kept. */
export function wrap(ctx: Ctx, words: string, room: number): string[] {
  return words.split("\n").flatMap((line) => {
    const out: string[] = [];
    let now = "";
    for (const w of line.split(/\s+/)) {
      const next = now ? now + " " + w : w;
      if (now && ctx.measureText(next).width > room) {
        out.push(now);
        now = w;
      } else now = next;
    }
    return [...out, now];
  });
}
function cover(
  ctx: Ctx,
  p: Drawable,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const k = Math.max(w / p.width, h / p.height);
  const [sw, sh] = [w / k, h / k];
  // Faces sit in the upper part of a portrait.
  ctx.drawImage(
    p,
    (p.width - sw) / 2,
    (p.height - sh) * 0.25,
    sw,
    sh,
    x,
    y,
    w,
    h,
  );
}
function frame(upright: boolean) {
  // 85.6 × 54 mm at 300 dots per inch.
  return upright ? makeCanvas(638, 1011) : makeCanvas(1011, 638);
}

/** The front: shop, photo, name and what the person does there. */
export function cardFront(
  c: IdCard,
  photo: Drawable | null,
  colour: string,
  upright: boolean,
): HTMLCanvasElement {
  const { canvas, ctx } = frame(upright);
  const { width: w, height: h } = canvas;
  const rows = [
    ["ID", c.number],
    ["Phone", c.phone],
    ["Blood group", c.blood],
    ["Valid until", c.valid],
  ].filter(([, v]) => v);
  const head = upright ? 190 : 150;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, w, head);
  ctx.fillRect(0, h - 18, w, 18);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  text(ctx, c.org, w / 2, c.place ? head * 0.48 : head * 0.62, 50, w - 60, 700);
  if (c.place) text(ctx, c.place, w / 2, head * 0.8, 28, w - 80);
  const [pw, ph] = upright ? [270, 330] : [270, 340];
  const [px, py] = upright ? [(w - pw) / 2, head + 36] : [48, head + 50];
  ctx.fillStyle = "#edf1f0";
  ctx.fillRect(px, py, pw, ph);
  if (photo) cover(ctx, photo, px, py, pw, ph);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4;
  ctx.strokeRect(px, py, pw, ph);
  const x = upright ? w / 2 : px + pw + 44;
  const room = upright ? w - 60 : w - x - 40;
  let y = upright ? py + ph + 62 : py + 44;
  ctx.textAlign = upright ? "center" : "left";
  ctx.fillStyle = "#14211e";
  text(ctx, c.name, x, y, 46, room, 700);
  if (c.role) {
    y += 48;
    ctx.fillStyle = colour;
    text(ctx, c.role, x, y, 32, room, 600);
  }
  y += upright ? 54 : 64;
  ctx.fillStyle = "#33413d";
  for (const [k, v] of rows) {
    text(ctx, `${k}: ${v}`, x, y, 28, room);
    y += 42;
  }
  return canvas;
}

/** The back: where the card belongs, for whoever finds it. */
export function cardBack(
  c: IdCard,
  colour: string,
  upright: boolean,
): HTMLCanvasElement {
  const { canvas, ctx } = frame(upright);
  const { width: w, height: h } = canvas;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, w, 18);
  ctx.fillRect(0, h - 18, w, 18);
  ctx.fillStyle = "#14211e";
  let y = 90;
  const lines = (words: string, size: number, weight: number, gap: number) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    for (const l of wrap(ctx, words, w - 110)) {
      ctx.fillText(l, 55, y);
      y += size * 1.45;
    }
    y += gap;
  };
  lines(c.address || "Address:", 30, 400, 24);
  if (!c.address) y += 90;
  lines("If found, please return to", 25, 400, 0);
  lines([c.org, c.place].filter(Boolean).join("\n"), 32, 700, 0);
  ctx.strokeStyle = "#8a9994";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w - 330, h - 92);
  ctx.lineTo(w - 55, h - 92);
  ctx.stroke();
  ctx.textAlign = "center";
  text(ctx, "Signature", w - 192, h - 56, 24, 260);
  return canvas;
}

/** A4 at 200 dots per inch. */
const PAGE: [number, number] = [1654, 2339];

/** One page of facts with a photo. Lines without a value are left out. */
export function bioData(
  title: string,
  rows: [string, string][],
  photo: Drawable | null,
  footer: string,
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(...PAGE);
  const [w, h] = PAGE;
  const edge = 150;
  ctx.fillStyle = "#14211e";
  ctx.textAlign = "center";
  ctx.font = `700 58px ${FONT}`;
  ctx.fillText(title, w / 2, 190);
  ctx.strokeStyle = "#00655f";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(edge, 235);
  ctx.lineTo(w - edge, 235);
  ctx.stroke();
  const [pw, ph] = [300, 386];
  if (photo) {
    cover(ctx, photo, w - edge - pw, 280, pw, ph);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#8a9994";
    ctx.strokeRect(w - edge - pw, 280, pw, ph);
  }
  ctx.textAlign = "left";
  let y = 320;
  for (const [k, v] of rows.filter(([, value]) => value.trim())) {
    if (y > h - 340) break;
    ctx.fillStyle = "#52615d";
    ctx.font = `400 34px ${FONT}`;
    ctx.fillText(k, edge, y);
    ctx.fillStyle = "#14211e";
    ctx.font = `600 35px ${FONT}`;
    const beside = photo && y < 280 + ph + 40 ? pw + 40 : 0;
    for (const l of wrap(ctx, v, w - 2 * edge - 420 - beside)) {
      ctx.fillText(l, edge + 420, y);
      y += 50;
    }
    y += 22;
  }
  ctx.font = `400 32px ${FONT}`;
  ctx.fillStyle = "#14211e";
  footer.split("\n").forEach((l, i) => ctx.fillText(l, edge, h - 230 + i * 56));
  return canvas;
}

/** A letter on as many A4 pages as it needs. */
export function letterPages(words: string): HTMLCanvasElement[] {
  const pages: HTMLCanvasElement[] = [];
  const [w, h] = PAGE;
  const edge = 170;
  const { ctx: ruler } = makeCanvas(10, 10);
  const font = `400 35px ${FONT}`;
  ruler.font = font;
  const lines = wrap(ruler, words, w - 2 * edge);
  const each = Math.floor((h - 2 * edge) / 54);
  for (let from = 0; from < lines.length; from += each) {
    const { canvas, ctx } = makeCanvas(w, h);
    ctx.fillStyle = "#14211e";
    ctx.font = font;
    lines
      .slice(from, from + each)
      .forEach((l, i) => ctx.fillText(l, edge, edge + 35 + i * 54));
    pages.push(canvas);
  }
  return pages;
}
