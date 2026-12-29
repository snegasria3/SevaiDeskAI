/** Recording a whole piece of work once, and doing it again for another customer. */
import { detailFor, valueOf } from "../src/lib/details";
import {
  datePart,
  partOf,
  pickOption,
  pickPart,
  writeDate,
} from "../src/lib/options";
import { matchPage, type Row } from "./matching";
import * as portal from "./portal";
import { sameMark, type Box, type Mark, type Recorded } from "./shapes";
import type { Job, Person, Prefs, Rule, Step } from "./store";
import {
  afterYou,
  fillRows,
  stillThere,
  waitFor,
  type WaitHooks,
} from "./work";

/** Finds which detail of the customer was written into a box. */
function explain(
  r: Extract<Recorded, { do: "fill" }>,
  person: Person,
): Rule & { warn?: boolean } {
  const rule = { mark: r.mark, type: r.type, part: null, fixed: null };
  const [guess] = matchPage(
    {
      tab: 0,
      url: "",
      title: "",
      buttons: [],
      problems: [],
      payment: false,
      touches: 0,
      idle: 0,
      boxes: [
        {
          id: "0:0",
          mark: r.mark,
          type: r.type,
          yours: null,
          options: r.options,
          empty: false,
          required: false,
          accept: "",
          note: "",
        },
      ],
    },
    person,
    null,
  );
  if (r.type === "file") return { ...rule, key: guess.key, warn: !guess.key };
  const part = datePart(r.options);
  const same = (key: string) => {
    const value = valueOf(person.fields, key);
    if (!value) return false;
    if (part)
      return (
        r.options[pickPart(r.options, partOf(value, part), part)] === r.value
      );
    if (r.options.length)
      return r.options[pickOption(r.options, value)] === r.value;
    const bare = (s: string) => s.replace(/[\s,./-]/g, "").toLowerCase();
    return [value, writeDate(value, r.mark.label)].some(
      (v) => bare(v) === bare(r.value),
    );
  };
  if (part && same("date_of_birth"))
    return { ...rule, key: "date_of_birth", part };
  if (guess.key && same(guess.key)) return { ...rule, key: guess.key };
  const others = Object.keys(person.fields).filter(same);
  if (!r.options.length && others.length === 1)
    return { ...rule, key: others[0] };
  // Words say it belongs to the customer, though the spelling differs from the record.
  const byWords = detailFor(r.mark.label);
  if (byWords) return { ...rule, key: byWords, warn: true };
  return { ...rule, key: null, fixed: r.value, warn: true };
}

/** Builds the list of steps while the operator works. */
export function addStep(
  steps: Step[],
  r: Recorded,
  tab: number,
  person: Person,
): Step[] {
  const all = [...steps];
  const url = r.url.split("#")[0];
  const before = all.findLast((s) => s.tab === tab);
  if (!before) all.push({ do: "open", tab, url });
  else if (before.url !== url && !["press", "yours"].includes(before.do))
    all.push({ do: "open", tab, url });
  const last = all[all.length - 1];
  if (r.do === "press") {
    if (
      last.do === "yours" &&
      last.url === url &&
      !last.mark &&
      (r.yours || last.what.length)
    )
      all[all.length - 1] = { ...last, mark: r.mark };
    else if (r.yours)
      all.push({ do: "yours", tab, url, what: [], mark: r.mark });
    else all.push({ do: "press", tab, url, mark: r.mark });
    return all;
  }
  if (r.do === "yours") {
    if (last.do === "yours" && last.url === url && !last.mark)
      all[all.length - 1] = {
        ...last,
        what: [...new Set([...last.what, r.what])],
      };
    else all.push({ do: "yours", tab, url, what: [r.what], mark: null });
    return all;
  }
  const rule = explain(r, person);
  if (last.do === "fill" && last.url === url && last.tab === tab)
    all[all.length - 1] = {
      ...last,
      // Written twice means corrected, so only the last one counts.
      rules: [...last.rules.filter((x) => !sameMark(x.mark, r.mark)), rule],
    };
  else all.push({ do: "fill", tab, url, rules: [rule] });
  return all;
}

export type JobStop = "done" | "stopped" | "lost" | "check";
export interface JobHooks {
  signal: AbortSignal;
  at(
    index: number,
    note: "" | "yours" | "upload" | "pick" | "check",
    rows?: Row[],
  ): void;
  /** Resolves when work may go on: at once, or after a pause or a step-by-step question. */
  gate(index: number): Promise<void>;
  /** A button that cannot be found. The operator points at it, or null to give up. */
  ask(index: number, mark: Mark, tab: number): Promise<Mark | null>;
  /** Something did not go in. True means go on anyway. */
  check(index: number, rows: Row[]): Promise<boolean>;
  /** Counting down, open boxes and refusals while the operator does their part. */
  wait: Omit<WaitHooks, "signal" | "verify">;
  /** The operator pointed at the right button, so the job learns it. */
  learned(job: Job): void;
}

const pathname = (url: string) => new URL(url).origin + new URL(url).pathname;

export async function runJob(
  start: Job,
  person: Person,
  prefs: Prefs,
  hooks: JobHooks,
  from = 0,
  tabs = new Map<number, number>(),
): Promise<JobStop> {
  let job = start;
  const { signal } = hooks;
  const limit = waitFor(prefs);
  let again = false;
  /** What the job filled on the open page, to read it back before it submits. */
  let done: Row[] = [];

  /** Goes to an address and waits until the old page is gone and the new one is there. */
  const visit = (id: number, url: string) =>
    new Promise<void>((done) => {
      const end = () => {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(changed);
        done();
      };
      const changed = (tab: number, info: { status?: string }) => {
        if (tab === id && info.status === "complete") end();
      };
      const timer = setTimeout(end, limit);
      chrome.tabs.onUpdated.addListener(changed);
      signal.addEventListener("abort", end, { once: true });
      chrome.tabs.update(id, { url, active: true }).catch(end);
    });
  const openTab = async (n: number, url: string) => {
    const id = tabs.get(n);
    const there =
      id !== undefined && (await chrome.tabs.get(id).catch(() => null));
    if (there) {
      if (there.url?.split("#")[0] !== url || again) await visit(id, url);
      else await chrome.tabs.update(id, { active: true });
      return id;
    }
    const made = await chrome.tabs.create({ url, active: true });
    tabs.set(n, made.id!);
    return made.id!;
  };
  /** Waits for a box or button. The portal may be slow. */
  const seek = async (tab: number, mark: Mark, button: boolean) => {
    const until = Date.now() + limit;
    do {
      const id = await portal.find(tab, mark, button).catch(() => null);
      if (id) return id;
      await portal.pause(300, signal);
    } while (Date.now() < until && !signal.aborted);
    return null;
  };
  /** The portal went back to where the job began, which is how a lost login looks. */
  const loggedOut = async (tab: number, i: number) => {
    const first = job.steps[0];
    const url = (await chrome.tabs.get(tab)).url ?? "";
    return (
      !again &&
      i > 2 &&
      job.steps.slice(0, i).some((s) => s.do === "yours") &&
      /^https?:/.test(url) &&
      pathname(url) === pathname(first.url)
    );
  };
  const uploads = async (tab: number, index: number, rules: Rule[] = []) => {
    const wanted = (b: Pick<Box, "type" | "empty" | "required" | "mark">) =>
      b.type === "file" &&
      b.empty &&
      (b.required ||
        rules.some((r) => r.type === "file" && sameMark(b.mark, r.mark)));
    const page = await portal.scan(tab).catch(() => null);
    const file = page?.boxes.find(wanted);
    if (!page || !file) return !signal.aborted;
    await portal.turn(tab, "watch", false);
    hooks.at(index, "upload");
    await portal.show(tab, file.id).catch(() => undefined);
    while (!signal.aborted) {
      await portal.pause(500, signal);
      const next = await portal.scan(tab).catch(() => null);
      if (!next) continue;
      if (next.url !== page.url) return false;
      if (!next.boxes.some(wanted)) {
        hooks.at(index, "");
        return !signal.aborted;
      }
    }
    return false;
  };

  for (let i = from; i < job.steps.length; i++) {
    if (signal.aborted) return "stopped";
    const step = job.steps[i];
    hooks.at(i, "");
    await hooks.gate(i);
    if (signal.aborted) return "stopped";
    if (step.do === "open") {
      await openTab(step.tab, step.url);
      continue;
    }
    // After a restart of the panel the tab is the one that is open now.
    const tab = tabs.get(step.tab) ?? (await openTab(step.tab, step.url));
    await chrome.tabs.update(tab, { active: true });

    if (step.do === "fill") {
      const rules = step.rules.filter((r) => r.type !== "file");
      const first = rules[0] ?? step.rules[0];
      if (!first || !(await seek(tab, first.mark, false))) {
        if (signal.aborted) return "stopped";
        if (await loggedOut(tab, i)) {
          again = true;
          i = -1;
          continue;
        }
        return "lost";
      }
      await portal.turn(tab, "watch", true);
      const page = await portal.scan(tab);
      const form = {
        id: "",
        origin: "",
        path: "",
        title: "",
        rules,
      };
      const found = matchPage(page, person, form).filter(
        (r) => r.how === "learned",
      );
      // A portal that renamed a box is searched more loosely.
      for (const rule of rules)
        if (!found.some((r) => sameMark(r.box.mark, rule.mark))) {
          const id = await portal.find(tab, rule.mark, false);
          const box = page.boxes.find((b) => b.id === id);
          if (
            box &&
            box.type !== "file" &&
            !box.yours &&
            !found.some((r) => r.box.id === id)
          )
            found.push({ ...rule, box, how: "learned", state: "waiting" });
        }
      const rows = await fillRows(
        tab,
        found.filter((r) => r.box.type !== "file"),
        person,
        prefs,
      );
      done = rows;
      const bad = rows.filter(
        (r) =>
          r.state !== "filled" && (r.state !== "missing" || r.box.required),
      );
      if (bad.length || rows.length < rules.length) {
        hooks.at(i, "check", rows);
        if (!(await hooks.check(i, rows))) return "check";
      }
      if (!(await uploads(tab, i, step.rules)))
        return signal.aborted ? "stopped" : "lost";
      continue;
    }

    if (!(await uploads(tab, i))) return signal.aborted ? "stopped" : "lost";
    const before = portal.shape(
      await portal.scan(tab).catch(() => ({
        url: "",
        title: "",
        tab,
        boxes: [],
        buttons: [],
        problems: [],
        payment: false,
        touches: 0,
        idle: 0,
      })),
    );
    if (step.do === "press") {
      let id = await seek(tab, step.mark, true);
      if (!id && !signal.aborted) {
        if (await loggedOut(tab, i)) {
          again = true;
          i = -1;
          continue;
        }
        hooks.at(i, "pick");
        const mark = await hooks.ask(i, step.mark, tab);
        if (!mark) return signal.aborted ? "stopped" : "lost";
        job = {
          ...job,
          steps: job.steps.map((s, n) => (n === i ? { ...step, mark } : s)),
        };
        hooks.learned(job);
        id = await seek(tab, mark, true);
      }
      if (!id) return signal.aborted ? "stopped" : "lost";
      const pressed = await portal.press(tab, id);
      // The words on the button changed to something only the operator may press.
      if (pressed !== "yours") {
        await portal.moved(tab, before, 2_500, signal);
        continue;
      }
    }

    // The operator's turn. The job goes on when the page does.
    await portal.turn(tab, "watch", false);
    hooks.at(i, "yours");
    const here = await portal.scan(tab).catch(() => null);
    const mine = here?.boxes.filter((b) => b.yours && b.empty) ?? [];
    const target =
      mine[0]?.id ?? (step.mark && (await portal.find(tab, step.mark, true)));
    if (target) await portal.show(tab, target).catch(() => undefined);
    if (step.mark && here) {
      const after = await afterYou(tab, here, prefs, {
        ...hooks.wait,
        signal,
        verify: async () =>
          (await stillThere(tab, done, person)).every(
            (r) => r.state !== "changed",
          ),
      });
      if (after === "changed") return "check";
      if (!after) return signal.aborted ? "stopped" : "lost";
      continue;
    }
    if (step.mark) {
      if (!(await portal.moved(tab, before, 30 * 60_000, signal)))
        return signal.aborted ? "stopped" : "lost";
      continue;
    }
    // No button belongs to this step, so it is over once the operator's boxes are full.
    while (!signal.aborted) {
      await portal.pause(700, signal);
      const now = await portal.scan(tab).catch(() => null);
      if (now && !now.boxes.some((b) => b.yours && b.empty)) break;
    }
    await portal.pause(1_200, signal);
  }
  return signal.aborted ? "stopped" : "done";
}
