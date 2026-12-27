import qrcode from "qrcode-generator";
import { makeCanvas } from "./image";

export type QrKind = "link" | "whatsapp" | "upi" | "text";

/** The words behind a QR code, or null while something is missing. */
export function qrText(kind: QrKind, v: Record<string, string>): string | null {
  const main = v.main?.trim();
  if (!main) return null;
  switch (kind) {
    case "text":
      return main;
    case "link": {
      const url = /^https?:\/\//i.test(main) ? main : "https://" + main;
      return URL.canParse(url) && /\.[a-z]{2,}/i.test(url) ? url : null;
    }
    case "whatsapp": {
      const digits = main.replace(/\D/g, "");
      const number = digits.length === 10 ? "91" + digits : digits;
      if (number.length < 11) return null;
      const say = v.note?.trim();
      return `https://wa.me/${number}${say ? "?text=" + encodeURIComponent(say) : ""}`;
    }
    case "upi": {
      if (!/^[\w.-]{2,}@[a-z][\w.-]+$/i.test(main)) return null;
      const amount = Number(v.amount);
      return (
        `upi://pay?pa=${main}&pn=${encodeURIComponent(v.note?.trim() || main)}` +
        (amount > 0 ? `&am=${amount.toFixed(2)}` : "") +
        "&cu=INR"
      );
    }
  }
}

/** Black on white with the quiet border that scanners need. */
export function qrCanvas(text: string): HTMLCanvasElement {
  qrcode.stringToBytes = (s: string) => [...new TextEncoder().encode(s)];
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  const cell = Math.ceil(900 / (n + 8));
  const { canvas, ctx } = makeCanvas((n + 8) * cell, (n + 8) * cell);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (code.isDark(y, x))
        ctx.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell);
  return canvas;
}
