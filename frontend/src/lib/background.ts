import { makeCanvas, type Drawable } from "./image";

/** How far apart two colours look, from 0 to about 300. Brightness counts less than colour. */
function apart(d: ArrayLike<number>, i: number, c: ArrayLike<number>): number {
  const r = d[i] - c[0];
  const g = d[i + 1] - c[1];
  const b = d[i + 2] - c[2];
  const light = 0.299 * r + 0.587 * g + 0.114 * b;
  const u = b - light;
  const v = r - light;
  return Math.sqrt(0.45 * light * light + 1.6 * (u * u + v * v));
}

export interface Wall {
  /** 1 where the wall is, 0 where the person is. */
  mask: Uint8Array;
  colour: [number, number, number];
  /** False when the edges of the picture do not show one even colour. */
  plain: boolean;
}

/**
 * Finds a plain wall behind a person. It starts at the top and side edges and walks inwards as
 * long as the colour changes only slowly, so shadows on the wall are followed and the person is
 * not. It knows nothing about people, which is why it says when a wall is not plain.
 */
export function findWall(
  px: Uint8ClampedArray,
  w: number,
  h: number,
  reach = 1,
): Wall {
  const edge: number[] = [];
  for (let x = 0; x < w; x++)
    for (let y = 0; y < Math.max(2, h * 0.03); y++) edge.push(y * w + x);
  for (let y = 0; y < h * 0.45; y++)
    for (let x = 0; x < Math.max(2, w * 0.03); x++)
      edge.push(y * w + x, y * w + w - 1 - x);
  const middle = (k: number) => {
    const all = edge.map((p) => px[p * 4 + k]).sort((a, b) => a - b);
    return all[all.length >> 1];
  };
  const colour: Wall["colour"] = [middle(0), middle(1), middle(2)];
  const odd = edge.filter((p) => apart(px, p * 4, colour) > 45).length;
  const mask = new Uint8Array(w * h);
  const near = new Float32Array(w * h * 3);
  const queue = new Uint32Array(w * h);
  let from = 0;
  let to = 0;
  const enter = (p: number, parent: number) => {
    if (mask[p]) return;
    const i = p * 4;
    const base =
      parent < 0 ? colour : near.subarray(parent * 3, parent * 3 + 3);
    if (apart(px, i, base) > 17 * reach) return;
    if (apart(px, i, colour) > 62 * reach) return;
    mask[p] = 1;
    for (let k = 0; k < 3; k++)
      near[p * 3 + k] = base[k] * 0.9 + px[i + k] * 0.1;
    queue[to++] = p;
  };
  for (let x = 0; x < w; x++) enter(x, -1);
  // The lower sides may be shoulders, but a wall next to them has the colour of the wall.
  for (let y = 0; y < h; y++) {
    enter(y * w, -1);
    enter(y * w + w - 1, -1);
  }
  while (from < to) {
    const p = queue[from++];
    const x = p % w;
    if (x > 0) enter(p - 1, p);
    if (x < w - 1) enter(p + 1, p);
    if (p >= w) enter(p - w, p);
    if (p < w * (h - 1)) enter(p + w, p);
  }
  return { mask, colour, plain: odd / edge.length < 0.22 };
}

/** The mask with single specks removed and its edge softened, from 0 to 1. */
function soften(mask: Uint8Array, w: number, h: number, r: number) {
  const blur = (
    from: Float32Array,
    step: number,
    n: number,
    lines: number,
    jump: number,
  ) => {
    const out = new Float32Array(from.length);
    for (let l = 0; l < lines; l++) {
      const at = (i: number) =>
        from[l * jump + Math.max(0, Math.min(n - 1, i)) * step];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) {
        out[l * jump + i * step] = sum / (2 * r + 1);
        sum += at(i + r + 1) - at(i - r);
      }
    }
    return out;
  };
  const once = (m: Float32Array) => blur(blur(m, 1, w, h, w), w, h, w, 1);
  // Blurred and cut in the middle twice, so hair gaps and specks do not stay as dots.
  const cut = once(Float32Array.from(mask)).map((v) => (v > 0.5 ? 1 : 0));
  return once(cut);
}

/** Puts one colour behind a person who stands before a plain wall. */
export function newBackground(
  source: Drawable,
  behind: [number, number, number],
  reach = 1,
): { canvas: HTMLCanvasElement; plain: boolean } {
  const k = Math.min(1, 1400 / Math.max(source.width, source.height));
  const { canvas, ctx } = makeCanvas(source.width * k, source.height * k);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { width: w, height: h } = canvas;
  const image = ctx.getImageData(0, 0, w, h);
  const px = image.data;
  const { mask, colour, plain } = findWall(px, w, h, reach);
  const soft = soften(mask, w, h, Math.max(1, Math.round(w / 600)));
  for (let p = 0; p < soft.length; p++) {
    const a = soft[p];
    if (!a) continue;
    for (let c = 0; c < 3; c++) {
      const i = p * 4 + c;
      // On the edge the old wall shines through. It is taken out before the new one goes in.
      const own = a > 0.95 ? 0 : Math.max(0, (px[i] - a * colour[c]) / (1 - a));
      px[i] = own * (1 - a) + behind[c] * a;
    }
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, plain };
}

/** Only the ink of a signature or thumb print; the paper becomes see-through. */
export function onlyInk(source: Drawable): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  const light = (i: number) =>
    0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  const counts = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) counts[Math.round(light(i))]++;
  let paper = 0;
  for (let seen = 0; paper < 255; paper++)
    if ((seen += counts[paper]) > px.length / 8) break;
  const top = paper * 0.86;
  const full = paper * 0.5;
  for (let i = 0; i < px.length; i += 4) {
    const a = Math.max(0, Math.min(1, (top - light(i)) / (top - full)));
    px[i + 3] = Math.round(a * 255);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
