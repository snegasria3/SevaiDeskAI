import { encode } from "./image";
import { renderPages } from "./pdf";

/** Browsers open a window only at once after a press, so it opens before the work is done. */
export function printWindow() {
  const page = open("", "_blank");
  return {
    show(html: string) {
      if (!page) return;
      page.document.write(html);
      page.document.close();
      // Pictures are inside the page, so they are there once it is laid out.
      setTimeout(() => page.print(), 300);
    },
    close: () => page?.close(),
  };
}

const asUrl = (blob: Blob) =>
  new Promise<string>((done, failed) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result));
    r.onerror = () => failed(r.error);
    r.readAsDataURL(blob);
  });

/** Prints a PDF or a picture at its real size. A PDF is drawn page by page at 300 dots per inch. */
export async function printFile(blob: Blob, title: string): Promise<void> {
  const page = printWindow();
  try {
    const sheets: { url: string; size: [number, number] }[] = [];
    if (blob.type === "application/pdf")
      await renderPages(blob, 3508, async (canvas, _i, size) => {
        const url = await asUrl(await encode(canvas, "image/jpeg", 0.92));
        sheets.push({ url, size });
      });
    else sheets.push({ url: await asUrl(blob), size: [595, 842] });
    const real = blob.type === "application/pdf";
    const [w, h] = sheets[0].size;
    page.show(
      `<!doctype html><title>${title}</title><style>@page{size:${w}pt ${h}pt;margin:0}body{margin:0}img{display:block;break-after:page;${real ? "width:100vw" : "max-width:100%;margin:auto"}}</style>${sheets.map((s) => `<img src="${s.url}" alt="">`).join("")}`,
    );
  } catch (error) {
    page.close();
    throw error;
  }
}
