/**
 * The autopilot. It looks at the page, matches, fills, reads the result back, presses "Next" and
 * starts again, until something needs a person. When that is done it goes on by itself.
 */
import {
  formFor,
  learn,
  matchPage,
  matchWithAi,
  pathOf,
  rowValue,
  toFill,
  type Row,
} from "./matching";
import * as portal from "./portal";
import { load, save, type Form, type Person, type Prefs } from "./store";

export type Stop =
  /** CAPTCHA, OTP, password or a declaration. */
  | "yours"
  /** Everything is in. Only Submit or a like button is left. */
  | "submit"
  /** The page wants details the customer's record does not have, or boxes nobody could match. */
  | "details"
  | "stuck"
  | "no_form"
  | "done"
  | "stopped";
export interface Progress {
  page: portal.Page;
  rows: Row[];
  stage: "looking" | "matching" | "filling" | "checking" | "moving" | "waiting";
}
export interface Result {
  stop: Stop;
  page: portal.Page;
  rows: Row[];
  pages: number;
  filled: number;
}

export const waitFor = (p: Prefs) => (p.slow ? 40_000 : 12_000);

/** Remembers the form, so next time it is matched at once. */
export async function rememberForm(page: portal.Page, rows: Row[]) {
  const rules = learn(rows);
  if (!rules.length) return;
  const forms = (await load("forms")) ?? [];
  const old = formFor(forms, page);
  const form: Form = {
    id: old?.id ?? crypto.randomUUID(),
    origin: new URL(page.url).origin,
    path: pathOf(page.url),
    title: page.title,
    rules,
  };
  await save({
    forms: [form, ...forms.filter((f) => f.id !== form.id)].slice(0, 300),
  });
}

const wrong = (r: Row) =>
  ["changed", "no_option", "too_long"].includes(r.state) ||
  (r.box.required && ["missing", "unknown"].includes(r.state) && r.box.empty);

export const needs = (rows: Row[]) => rows.filter(wrong);
const waitsForYou = (rows: Row[]) =>
  rows.some((r) => r.state === "yours" && r.box.empty);

/** Fills some rows and notes what really stands in the boxes afterwards. */
export async function fillRows(
  tab: number,
  rows: Row[],
  person: Person | null,
  prefs: Prefs,
  only: (r: Row) => boolean = () => true,
): Promise<Row[]> {
  const ready = rows.filter(
    (r) => only(r) && r.state !== "yours" && rowValue(r, person),
  );
  const items = await Promise.all(ready.map((r) => toFill(r, person)));
  const results = new Map(
    (
      await portal.fill(tab, items, {
        typing: prefs.typing,
        wait: prefs.slow ? 20_000 : 8_000,
      })
    ).map((r) => [r.id, r]),
  );
  return rows.map((r) => {
    if (!only(r) || r.state === "yours") return r;
    const result = results.get(r.box.id);
    if (!result)
      return { ...r, state: r.key || r.fixed !== null ? "missing" : "unknown" };
    return {
      ...r,
      state: result.state,
      box: {
        ...r.box,
        empty: result.state !== "filled",
        options: result.options ?? r.box.options,
      },
    };
  });
}

/** Looks and matches, without writing anything. */
export async function look(
  tab: number,
  person: Person | null,
  ai: boolean,
  signal: AbortSignal,
): Promise<{ page: portal.Page; rows: Row[]; aiFailed: boolean }> {
  const page = await portal.scan(tab);
  let rows = matchPage(
    page,
    person,
    formFor((await load("forms")) ?? [], page),
  );
  let aiFailed = false;
  if (ai && rows.some((r) => r.state === "unknown"))
    try {
      rows = await matchWithAi(rows, person, signal);
    } catch {
      // The operator can still choose. The form works without AI.
      aiFailed = true;
    }
  return { page, rows, aiFailed };
}

export async function workForm(
  tab: number,
  person: Person,
  prefs: Prefs,
  ai: boolean,
  signal: AbortSignal,
  onProgress: (p: Progress) => void,
): Promise<Result> {
  let filled = 0;
  let pages = 0;
  let page = await portal.scan(tab);
  let rows: Row[] = [];
  const end = (stop: Stop): Result => ({ stop, page, rows, pages, filled });
  for (let n = 0; n < 12; n++) {
    onProgress({ page, rows: [], stage: "matching" });
    ({ page, rows } = await look(tab, person, ai, signal));
    if (signal.aborted) return end("stopped");
    if (!rows.length) return end(pages ? "done" : "no_form");
    pages++;
    onProgress({ page, rows, stage: "filling" });
    // Boxes that already hold the right thing are written again, which changes nothing.
    rows = await fillRows(tab, rows, person, prefs);
    filled += rows.filter((r) => r.state === "filled").length;
    if (signal.aborted) return end("stopped");
    await rememberForm(page, rows);
    onProgress({ page, rows, stage: "checking" });
    if (needs(rows).length) return end("details");
    if (waitsForYou(rows)) return end("yours");
    const next = page.buttons.filter((b) => b.role === "next");
    if (!next.length || !prefs.next)
      return end(
        page.buttons.some((b) => b.role === "yours") ? "submit" : "done",
      );
    onProgress({ page, rows, stage: "moving" });
    const before = portal.shape(page);
    await portal.press(tab, next[next.length - 1].id);
    const after = await portal.moved(tab, before, waitFor(prefs), signal);
    if (signal.aborted) return end("stopped");
    if (!after) {
      page = await portal.scan(tab);
      return end("stuck");
    }
    page = after;
  }
  return end("stuck");
}
