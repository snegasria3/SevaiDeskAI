import type { Conflict } from "./compare";
import { bytesOf, toBlob } from "./image";
import type { Evaluation, Lang, Output, Service } from "./types";
import { NOTE, STATUS_TEXT } from "./words";
import { inLang, textIn } from "./lang";

export const kb = (bytes: number) =>
  bytes >= 1_000_000
    ? (bytes / 1e6).toFixed(2) + " MB"
    : (bytes / 1000).toFixed(1) + " KB";

export function outputName(o: Output, service: Service): string {
  const index =
    service.requirements.findIndex((r) => r.id === o.requirementId) + 1;
  const ext = o.mime === "application/pdf" ? "pdf" : "jpg";
  return `${String(index).padStart(2, "0")}-${o.requirementId}.${ext}`;
}

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );

export interface Package {
  service: Service;
  evaluation: Evaluation;
  outputs: Output[];
  conflicts: Conflict[];
  resolved: Set<string>;
  lang: Lang;
}

/** A printable summary. It leaves out names, dates and document values on purpose. */
export function reportHtml(p: Package): string {
  const { service: s, evaluation: e, lang } = p;
  const L = (en: string, ta: string) => textIn(lang, en, ta);
  const label = (x: { label_en: string; label_ta: string }) =>
    L(x.label_en, x.label_ta);
  const rows = s.requirements
    .map((r) => {
      const state = e.requirements.find((x) => x.id === r.id)!;
      if (state.status === "not_needed") return "";
      const out = p.outputs.find((o) => o.requirementId === r.id);
      const size = out
        ? `${outputName(out, s)}<br>${kb(out.blob.size)}${out.width ? `, ${out.width}×${out.height} px` : `, ${out.pages} ${L("page(s)", "பக்கம்")}`}`
        : "–";
      const notes = (out?.notes ?? [])
        .map((n) => escapeHtml(inLang(lang, NOTE[n]) || n))
        .join(" ");
      return `<tr><td>${escapeHtml(label(r))}</td><td>${inLang(lang, STATUS_TEXT[state.status])}</td><td>${size}</td><td>${notes}</td></tr>`;
    })
    .join("");
  const open = p.conflicts.filter((c) => !p.resolved.has(c.id)).length;
  const head =
    e.state === "ready"
      ? L(
          "Every listed document is prepared",
          "பட்டியலில் உள்ள அனைத்து ஆவணங்களும் தயார்",
        )
      : e.state === "ready_historical"
        ? L(
            "Prepared against a closed application cycle (practice only)",
            "முடிந்த அறிவிப்பின்படி தயார் (பயிற்சிக்கு மட்டும்)",
          )
        : L(
            "Partly prepared. Some items are still open",
            "பகுதி தயார். சில விவரங்கள் மீதம் உள்ளன",
          );
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>${escapeHtml(label(s))}</title>
<style>body{font:15px/1.6 "Noto Sans Tamil","Nirmala UI",system-ui,sans-serif;max-width:820px;margin:32px auto;padding:0 20px;color:#1d2524}h1{font-size:24px;margin-bottom:0}table{border-collapse:collapse;width:100%;margin:18px 0}th,td{border-bottom:1px solid #d9d5ca;padding:8px 10px 8px 0;text-align:left;vertical-align:top}.state{font-weight:700}small,li{color:#56605e}@media print{body{margin:0}}</style>
<h1>${escapeHtml(label(s))}</h1><p>${escapeHtml(s.authority)}${s.official_code ? " · " + escapeHtml(s.official_code) : ""}</p>
<p class="state">${head} (${e.done}/${e.total})</p>
${open ? `<p>${L("Unresolved differences between documents", "ஆவணங்களுக்கிடையே தீர்க்கப்படாத வேறுபாடுகள்")}: ${open}</p>` : ""}
<table><thead><tr><th>${L("Item", "ஆவணம்")}</th><th>${L("Status", "நிலை")}</th><th>${L("File", "கோப்பு")}</th><th>${L("What was done", "செய்த மாற்றம்")}</th></tr></thead><tbody>${rows}</tbody></table>
<h2>${L("Check before applying", "விண்ணப்பிக்கும் முன் சரிபார்க்கவும்")}</h2><ul>${s.open_issues.map((en, i) => `<li>${escapeHtml(L(en, s.open_issues_ta[i] ?? en))}</li>`).join("")}</ul>
<p>${L("Apply here", "விண்ணப்பிக்க")}: <a href="${escapeHtml(s.official_url)}">${escapeHtml(s.official_url)}</a></p>
<h2>${L("Sources", "ஆதாரங்கள்")}</h2><ul>${s.sources.map((x) => `<li>${escapeHtml(x.issuer)}, ${escapeHtml(x.anchor)}. <a href="${escapeHtml(x.url)}">${escapeHtml(x.url)}</a> (${x.retrieved_date})</li>`).join("")}</ul>
<small>${L("SevaiDesk AI is an independent preparation tool, not a government service. This is not an application, an eligibility decision or a guarantee of acceptance.", "SevaiDesk AI அரசுச் சேவை அல்ல; சுயாதீனத் தயாரிப்புக் கருவி. இது விண்ணப்பம், தகுதி முடிவு அல்லது ஏற்பு உத்தரவாதம் அல்ல.")}</small></html>`;
}

export function manifest(p: Package) {
  return {
    tool: "SevaiDesk AI",
    service: p.service.id,
    rules_version: p.service.version,
    rules_last_checked: p.service.last_checked,
    state: p.evaluation.state,
    unresolved_differences: p.conflicts.filter((c) => !p.resolved.has(c.id))
      .length,
    items: p.evaluation.requirements
      .filter((r) => r.status !== "not_needed")
      .map((r) => {
        const o = p.outputs.find((x) => x.requirementId === r.id);
        return {
          requirement: r.id,
          status: r.status,
          issues: r.issues,
          file: o && {
            name: outputName(o, p.service),
            type: o.mime,
            bytes: o.blob.size,
            width: o.width,
            height: o.height,
            pages: o.pages,
            changes: o.notes,
          },
        };
      }),
  };
}

export async function packageZip(p: Package): Promise<Blob> {
  const { strToU8, zipSync } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  for (const o of p.outputs)
    files[outputName(o, p.service)] = await bytesOf(o.blob);
  files["readiness-report.html"] = strToU8(reportHtml(p));
  files["manifest.json"] = strToU8(JSON.stringify(manifest(p), null, 2));
  return toBlob(zipSync(files, { level: 0 }), "application/zip" as never);
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Plain list the operator can send to the customer before they travel. */
export function customerList(s: Service, e: Evaluation, lang: Lang): string {
  const L = (en: string, ta: string) => textIn(lang, en, ta);
  const names = s.requirements
    .filter((r) =>
      ["missing", "fix"].includes(
        e.requirements.find((x) => x.id === r.id)?.status ?? "",
      ),
    )
    .map((r) => {
      const options = r.alternatives.map((a) => inLang(lang, a)).join(" / ");
      return `• ${L(r.label_en, r.label_ta)}${options ? ` (${options})` : ""}`;
    });
  const head = L(
    `${L(s.label_en, s.label_ta)} – please bring these documents:`,
    `${s.label_ta} – கொண்டு வர வேண்டிய ஆவணங்கள்:`,
  );
  return [head, ...names].join("\n");
}
