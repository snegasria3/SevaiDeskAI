import type { Page } from "@playwright/test";

export interface Paper {
  title: string;
  lines: string[];
  /** Page corners in the photo, clockwise from the page's own top left, in 0..1 units. */
  corners: [number, number][];
  table: "wood" | "white" | "cloth" | "dark";
  shadow?: boolean;
  card?: boolean;
  noise?: number;
}

/** Draws an invented paper and photographs it on a table. Everything is marked as a sample. */
export async function photograph(page: Page, paper: Paper): Promise<Buffer> {
  const url = await page.evaluate((p) => {
    const make = (w: number, h: number) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    };
    const [pw, ph] = p.card ? [1012, 638] : [1240, 1754];
    const sheet = make(pw, ph);
    const s = sheet.getContext("2d")!;
    s.fillStyle = p.card ? "#eef3f7" : "#fbfaf6";
    s.fillRect(0, 0, pw, ph);
    s.fillStyle = "#1c1c22";
    s.textAlign = "center";
    s.font = `700 ${p.card ? 38 : 46}px "Noto Sans Tamil Variable", "Nirmala UI", sans-serif`;
    s.fillText(p.title, pw / 2, p.card ? 70 : 150);
    s.fillStyle = "#a33";
    s.font = `600 ${p.card ? 22 : 26}px sans-serif`;
    s.fillText("SAMPLE - NOT VALID", pw / 2, p.card ? 108 : 200);
    s.textAlign = "left";
    s.fillStyle = "#1c1c22";
    s.font = `400 ${p.card ? 32 : 34}px "Noto Sans Tamil Variable", "Nirmala UI", sans-serif`;
    p.lines.forEach((line, i) =>
      s.fillText(
        line,
        p.card ? 60 : 110,
        (p.card ? 190 : 330) + i * (p.card ? 58 : 74),
      ),
    );
    const [W, H] = [1500, 2000];
    const out = make(W, H);
    const o = out.getContext("2d")!;
    const base = {
      wood: "#7a5636",
      white: "#e9e7e3",
      cloth: "#4a6a8c",
      dark: "#26282c",
    }[p.table];
    o.fillStyle = base;
    o.fillRect(0, 0, W, H);
    if (p.table === "wood")
      for (let y = 0; y < H; y += 9) {
        o.fillStyle = `rgba(${y % 27 ? 40 : 150},${y % 27 ? 24 : 110},15,.18)`;
        o.fillRect(0, y + Math.sin(y) * 4, W, 4);
      }
    if (p.table === "cloth")
      for (let y = 0; y < H; y += 60)
        for (let x = 0; x < W; x += 60) {
          o.fillStyle = (x + y) % 120 ? "#e8d9c2" : "#9c3b3b";
          o.fillRect(x, y, 34, 34);
        }
    // Homography from photo pixels back to paper pixels.
    const q = p.corners.map(([x, y]) => [x * W, y * H]);
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2,
      dx2 = x3 - x2,
      sx = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2,
      dy2 = y3 - y2,
      sy = y0 - y1 + y2 - y3;
    const d = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / d,
      h = (dx1 * sy - sx * dy1) / d;
    const a = x1 - x0 + g * x1,
      b = x3 - x0 + h * x3,
      c = x0;
    const e = y1 - y0 + g * y1,
      f = y3 - y0 + h * y3,
      k = y0;
    const inv = [
      f - k * h,
      c * h - b,
      b * k - c * f,
      k * g - e,
      a - c * g,
      c * e - a * k,
      e * h - f * g,
      b * g - a * h,
      a * f - b * e,
    ];
    const src = s.getImageData(0, 0, pw, ph).data;
    const image = o.getImageData(0, 0, W, H);
    const px = image.data;
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const w = inv[6] * x + inv[7] * y + inv[8];
        const u = ((inv[0] * x + inv[1] * y + inv[2]) / w) * pw;
        const v = ((inv[3] * x + inv[4] * y + inv[5]) / w) * ph;
        const i = (y * W + x) * 4;
        const inside = u >= 0 && v >= 0 && u < pw - 1 && v < ph - 1;
        let edge = 1;
        if (!inside) {
          // A soft contact shadow, as a real sheet leaves on the table.
          const near = Math.max(-u, -v, u - pw, v - ph);
          if (near < 26) edge = 0.82 + (near / 26) * 0.18;
        }
        const shade =
          (p.shadow
            ? 1 -
              0.45 * Math.min(1, Math.max(0, (x * 0.7 + y * 0.4) / 1500 - 0.35))
            : 1) * edge;
        const grain = (random() - 0.5) * (p.noise ?? 10);
        for (let n = 0; n < 3; n++) {
          let value = px[i + n];
          if (inside) {
            const [ui, vi] = [Math.floor(u), Math.floor(v)];
            const [fu, fv] = [u - ui, v - vi];
            const at = (vi * pw + ui) * 4 + n;
            value =
              (src[at] * (1 - fu) + src[at + 4] * fu) * (1 - fv) +
              (src[at + pw * 4] * (1 - fu) + src[at + pw * 4 + 4] * fu) * fv;
            value *= [0.97, 0.94, 0.88][n];
          }
          px[i + n] = value * shade + grain;
        }
      }
    o.putImageData(image, 0, 0);
    return out.toDataURL("image/jpeg", 0.86);
  }, paper);
  return Buffer.from(url.split(",")[1], "base64");
}

const income = {
  title: "SALARY CERTIFICATE",
  lines: [
    "Name: Kavitha Murugan",
    "Father Name: Murugan Selvam",
    "Date of Birth: 12/04/1998",
    "Employer: Example Mills, Salem",
    "Monthly Salary: Rs. 18,500",
    "",
    "This is to certify that the above person",
    "works with us since June 2021.",
    "",
    "Authorised signatory",
  ],
};

export const PAPERS: Record<string, Paper> = {
  wood: {
    ...income,
    table: "wood",
    corners: [
      [0.16, 0.14],
      [0.86, 0.09],
      [0.9, 0.88],
      [0.1, 0.91],
    ],
  },
  white: {
    ...income,
    table: "white",
    noise: 6,
    corners: [
      [0.2, 0.12],
      [0.88, 0.17],
      [0.82, 0.93],
      [0.11, 0.87],
    ],
  },
  sideways: {
    ...income,
    table: "dark",
    corners: [
      [0.92, 0.2],
      [0.9, 0.78],
      [0.08, 0.82],
      [0.1, 0.17],
    ],
  },
  shadow: {
    ...income,
    table: "wood",
    shadow: true,
    corners: [
      [0.13, 0.1],
      [0.9, 0.13],
      [0.87, 0.92],
      [0.09, 0.88],
    ],
  },
  cloth: {
    title: "முகவரிச் சான்று",
    lines: [
      "பெயர்: கவிதா முருகன்",
      "தந்தை பெயர்: முருகன் செல்வம்",
      "பிறந்த தேதி: 21/04/1998",
      "முகவரி: 14, மாதிரி தெரு, சேலம் 636001",
      "",
      "இது ஒரு மாதிரி ஆவணம்.",
    ],
    table: "cloth",
    corners: [
      [0.18, 0.16],
      [0.83, 0.11],
      [0.9, 0.86],
      [0.12, 0.9],
    ],
  },
  card: {
    title: "MEMBER IDENTITY CARD",
    card: true,
    lines: [
      "Name: KAVITHA M",
      "Father: MURUGAN S",
      "DOB: 12-04-1998",
      "Example Library, Salem",
    ],
    table: "cloth",
    corners: [
      [0.2, 0.36],
      [0.82, 0.32],
      [0.85, 0.6],
      [0.18, 0.64],
    ],
  },
};
