/**
 * The autopilot. It looks at the page, matches, fills, reads the result back, presses "Next" and
 * starts again, until something needs a person. When that is done it goes on by itself.
 */
import {
  formFor,
  learn,
  matchPage,
  matchWithAi,
  partFor,
  pathOf,
  rowValue,
  toFill,
  type Row,
} from "./matching";
import * as portal from "./portal";
import {
  isPractice,
  load,
  recall,
  save,
  type Form,
  type Person,
  type Prefs,
} from "./store";

export type Stop =
  /** CAPTCHA, OTP, password or a declaration. */
  | "yours"
  /** The page asks for money. */
  | "payment"
  /** Everything is in, and nothing on the page is the operator's own. They say when to submit. */
  | "submit"
  /** Everything is in, and the next page follows. */
  | "next"
  /** Signed in. The operator opens the application there. */
  | "home"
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
  r.unsure ||
  r.state === "too_big" ||
  ["changed", "no_option", "too_long"].includes(r.state) ||
  (r.box.required && ["missing", "unknown"].includes(r.state) && r.box.empty);

export const needs = (rows: Row[]) => rows.filter(wrong);
const waitsForYou = (rows: Row[]) =>
  rows.some((r) => r.state === "yours" && r.box.empty);

/** An invented customer goes into practice portals only, whoever asks. */
export const mayFill = async (tab: number, person: Person | null) =>
  !person?.trial || isPractice((await chrome.tabs.get(tab)).url);

/** Fills some rows and notes what really stands in the boxes afterwards. */
export async function fillRows(
  tab: number,
  rows: Row[],
  person: Person | null,
  prefs: Prefs,
  only: (r: Row) => boolean = () => true,
): Promise<Row[]> {
  if (!(await mayFill(tab, person))) return rows;
  const ready = rows.filter(
    (r) => only(r) && !r.unsure && r.state !== "yours" && rowValue(r, person),
  );
  const options = {
    typing: prefs.typing,
    wait: prefs.slow ? 20_000 : 8_000,
  };
  const tooBig = new Set<string>();
  const made = new Map<string, string>();
  const build = async (list: Row[], complaint = "") => {
    const items: portal.Fill[] = [];
    for (const r of list)
      try {
        const { made: size, ...item } = await toFill(r, person, complaint);
        if (size) made.set(r.box.id, size);
        items.push(item);
      } catch {
        tooBig.add(r.box.id);
      }
    return items;
  };
  const results = new Map(
    (await portal.fill(tab, await build(ready), options)).map((r) => [r.id, r]),
  );
  // Some portals say what they want only after they threw a file out. Then it is made again.
  const thrown = ready.filter(
    (r) => r.box.type === "file" && results.get(r.box.id)?.state === "changed",
  );
  if (thrown.length) {
    const { problems } = await portal.scan(tab);
    const complaint = problems.join(" ");
    if (/\d\s*(kb|mb|px|pixel)/i.test(complaint))
      for (const r of await portal.fill(
        tab,
        await build(thrown, complaint),
        options,
      ))
        results.set(r.id, r);
  }
  return rows.map((r) => {
    if (!only(r) || r.unsure || r.state === "yours") return r;
    if (tooBig.has(r.box.id)) return { ...r, state: "too_big" };
    const result = results.get(r.box.id);
    if (!result)
      return { ...r, state: r.key || r.fixed !== null ? "missing" : "unknown" };
    return {
      ...r,
      state: result.state,
      made: made.get(r.box.id),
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
  const applying = await recall("applying");
  const mine = applying?.person === person?.id && applying?.tab === tab;
  let rows = matchPage(
    page,
    person,
    formFor((await load("forms")) ?? [], page),
    (mine && applying?.service) || person?.wants,
  );
  let aiFailed = false;
  if (ai && rows.some((r) => r.state === "unknown"))
    try {
      rows = await matchWithAi(rows, person, signal);
    } catch {
      // The operator can still choose. The form works without AI.
      aiFailed = true;
    }
  const guessed = person?.guessed ?? [];
  rows = rows.map((r) =>
    r.key && guessed.includes(r.key) && r.state === "waiting"
      ? { ...r, unsure: true }
      : r,
  );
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
    if (page.payment) return end("payment");
    if (waitsForYou(rows)) return end("yours");
    const next = page.buttons.filter((b) => b.role === "next");
    if (!next.length || !prefs.next)
      return end(
        page.buttons.some((b) => ["yours", "submit"].includes(b.role))
          ? "submit"
          : "done",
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

/** What the operator can say while the autopilot waits for them. */
export interface Control {
  /** Submit now, without counting down. */
  now: boolean;
  /** Do not go on until something is typed again. */
  hold: boolean;
}
export interface WaitHooks {
  signal: AbortSignal;
  control: Control;
  /** The boxes that are still the operator's to fill. */
  open(ids: string[]): void;
  /** Seconds until it goes on by itself, or null. */
  count(seconds: number | null): void;
  /** The portal did not accept it, in its own words. */
  problem(words: string[]): void;
  /** Reads everything back. False means a box no longer holds what was filled. */
  verify(): Promise<boolean>;
}
const COUNTDOWN = 4_000;

/** The button that follows the operator's part. There is none on a page that asks for money. */
export function goButton(p: portal.Page) {
  if (p.payment || !p.boxes.length) return undefined;
  const sends = p.buttons.filter((b) => b.role === "submit");
  const verify = /verify|validate/i;
  return (
    p.buttons.filter((b) => b.role === "next").at(-1) ??
    // "Verify" belongs to a code. The form itself has another button.
    sends.find(
      (b) =>
        verify.test(b.mark.label) === p.boxes.some((x) => x.yours === "otp"),
    ) ??
    sends[0]
  );
}

/**
 * Waits while the operator types the CAPTCHA, OTP or password and ticks the declaration. Then it
 * reads the form back, counts down and goes on. The operator can also press the button there.
 */
export async function afterYou(
  tab: number,
  start: portal.Page,
  prefs: Prefs,
  hooks: WaitHooks,
): Promise<portal.Page | "changed" | null> {
  const { signal, control } = hooks;
  const before = portal.shape(start);
  /** After a refusal the operator has to type something first. */
  let refused = -1;
  let last = "";
  let from = 0;
  let quiet = -1;
  const until = Date.now() + 30 * 60_000;
  while (Date.now() < until && !signal.aborted) {
    await portal.pause(350, signal);
    const page = await portal.scan(tab).catch(() => null);
    if (!page?.url) continue;
    const shape = portal.shape(page);
    if (shape !== before) {
      hooks.count(null);
      if (shape === last) return page;
      last = shape;
      continue;
    }
    last = shape;
    const mine = page.boxes.filter((b) => b.yours);
    const open = mine.filter((b) => b.empty);
    hooks.open(open.map((b) => b.id));
    const button = goButton(page);
    if (control.hold) {
      control.hold = false;
      refused = page.touches;
    }
    const ready =
      button &&
      !open.length &&
      (control.now ||
        // On a page without a part for the operator, only their word is enough to submit.
        ((button.role === "next" ? prefs.next : prefs.submit) &&
          (button.role === "next" || mine.length > 0) &&
          page.touches > refused &&
          page.idle > 1_000));
    if (!ready) {
      control.now = false;
      from = 0;
      hooks.count(null);
      continue;
    }
    if (!control.now) {
      if (!from || quiet !== page.touches) from = Date.now();
      quiet = page.touches;
      const left = from + COUNTDOWN - Date.now();
      if (left > 0) {
        hooks.count(Math.ceil(left / 1000));
        continue;
      }
    }
    control.now = false;
    from = 0;
    hooks.count(0);
    const same = await hooks.verify().catch(() => null);
    if (same === false) return "changed";
    // The page left while it was read back.
    if (same === null) continue;
    if (signal.aborted) return null;
    const pressed = await portal.press(tab, button.id, true);
    const after =
      pressed === "pressed"
        ? await portal.moved(tab, before, waitFor(prefs), signal)
        : null;
    if (after) return after;
    const now = await portal.scan(tab).catch(() => null);
    refused = now?.touches ?? page.touches;
    hooks.count(null);
    if (now) hooks.problem(now.problems);
  }
  return null;
}

/** Compares what was filled with what the boxes show now. */
export async function stillThere(
  tab: number,
  rows: Row[],
  person: Person | null,
): Promise<Row[]> {
  const items = rows
    // Boxes that were never filled count too: the form may still hold somebody else's details.
    .filter(
      (r) =>
        ["filled", "waiting"].includes(r.state) &&
        !r.unsure &&
        rowValue(r, person),
    )
    .map((r) => ({
      id: r.box.id,
      mark: r.box.mark,
      value: rowValue(r, person),
      part: partFor(r),
      file: null,
    }));
  const now = new Map(
    (await portal.check(tab, items)).map((r) => [r.id, r.state]),
  );
  return rows.map((r) => ({ ...r, state: now.get(r.box.id) ?? r.state }));
}
