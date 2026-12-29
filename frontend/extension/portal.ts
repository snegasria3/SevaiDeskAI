/** Talks to the page script in every frame of a portal's tab. */
import type {
  Box,
  Button,
  FillItem,
  FillResult,
  Mark,
  PageCommands,
  Receipt,
} from "./shapes";

/** Box and button ids are unique inside one frame, so the frame goes in front: "0:12". */
export type Id = string;
export type Seen<T> = Omit<T, "id"> & { id: Id };
export interface Page {
  tab: number;
  url: string;
  title: string;
  boxes: Seen<Box>[];
  buttons: Seen<Button>[];
  problems: string[];
  payment: boolean;
  touches: number;
  idle: number;
}
export type Fill = Omit<FillItem, "id"> & { id: Id };
export type Filled = Omit<FillResult, "id"> & { id: Id };

const split = (id: Id): [number, number] => {
  const [frame, n] = id.split(":").map(Number);
  return [frame, n];
};

/** null when the site may be worked on, or the address the operator has to allow. */
export async function needsLeave(url: string): Promise<string | null> {
  if (!/^https?:/.test(url)) return "none";
  const origins = [new URL(url).origin + "/*"];
  // Ports cannot be part of a permission.
  const plain = origins.map((o) => o.replace(/:\d+\/\*$/, "/*"));
  return (await chrome.permissions.contains({ origins: plain }))
    ? null
    : plain[0];
}

async function call<K extends keyof PageCommands>(
  tab: number,
  command: K,
  arg: Parameters<PageCommands[K]>[0] | null,
  frame?: number,
): Promise<
  { frameId: number; result: Awaited<ReturnType<PageCommands[K]>> }[]
> {
  const target =
    frame === undefined
      ? { tabId: tab, allFrames: true }
      : { tabId: tab, frameIds: [frame] };
  await chrome.scripting.executeScript({ target, files: ["page.js"] });
  const found = await chrome.scripting.executeScript({
    target,
    args: [command, arg ?? null],
    func: (c: string, a: unknown) =>
      (
        globalThis as unknown as {
          sevaidesk?: Record<string, (a: unknown) => unknown>;
        }
      ).sevaidesk?.[c](a) ?? null,
  });
  return found
    .filter((f) => f.result !== null && f.result !== undefined)
    .map((f) => ({
      frameId: f.frameId,
      result: f.result as Awaited<ReturnType<PageCommands[K]>>,
    }));
}

export async function scan(tab: number): Promise<Page> {
  const frames = (await call(tab, "scan", null)).sort(
    (a, b) => a.frameId - b.frameId,
  );
  const top = frames.find((f) => f.frameId === 0)?.result;
  const own = <T extends { id: number }>(list: T[], frame: number) =>
    list.map((x) => ({ ...x, id: `${frame}:${x.id}` }));
  return {
    tab,
    url: top?.url ?? "",
    title: top?.title ?? "",
    boxes: frames.flatMap((f) => own(f.result.boxes, f.frameId)),
    buttons: frames.flatMap((f) => own(f.result.buttons, f.frameId)),
    problems: frames.flatMap((f) => f.result.problems),
    payment: frames.some((f) => f.result.payment),
    touches: frames.reduce((n, f) => n + f.result.touches, 0),
    idle: Math.min(...frames.map((f) => f.result.idle), 1e9),
  };
}

export async function fill(
  tab: number,
  items: Fill[],
  options: { typing: boolean; wait: number },
): Promise<Filled[]> {
  const out: Filled[] = [];
  for (const frame of new Set(items.map((i) => split(i.id)[0]))) {
    const mine = items
      .filter((i) => split(i.id)[0] === frame)
      .map((i) => ({ ...i, id: split(i.id)[1] }));
    for (const { result } of await call(
      tab,
      "fill",
      { items: mine, ...options },
      frame,
    ))
      out.push(...result.map((r) => ({ ...r, id: `${frame}:${r.id}` })));
  }
  return out;
}

export async function check(tab: number, items: Fill[]): Promise<Filled[]> {
  const out: Filled[] = [];
  for (const frame of new Set(items.map((i) => split(i.id)[0]))) {
    const mine = items
      .filter((i) => split(i.id)[0] === frame)
      .map((i) => ({ ...i, id: split(i.id)[1] }));
    for (const { result } of await call(tab, "check", { items: mine }, frame))
      out.push(...result.map((r) => ({ ...r, id: `${frame}:${r.id}` })));
  }
  return out;
}

/** `submit` says that the operator did their part. The page script checks it again. */
export async function press(tab: number, id: Id, submit = false) {
  const [frame, n] = split(id);
  try {
    const [first] = await call(tab, "press", { id: n, submit }, frame);
    return first?.result ?? "missing";
  } catch {
    // The page left before it could answer. Whoever pressed looks at what comes next.
    return "pressed";
  }
}
export async function find(tab: number, mark: Mark, button: boolean) {
  const [first] = await call(tab, "find", { mark, button });
  return first ? `${first.frameId}:${first.result}` : null;
}
export async function focused(tab: number): Promise<Id | null> {
  const [first] = await call(tab, "focused", null);
  return first ? `${first.frameId}:${first.result}` : null;
}
export async function show(tab: number, id: Id, mark?: Mark) {
  const [frame, n] = split(id);
  await call(tab, "show", { id: n, mark }, frame);
}
/** What the page says about an accepted application, from whichever frame says it. */
export async function received(
  tab: number,
  ended = false,
): Promise<Receipt | null> {
  const found = (await call(tab, "received", { ended })).flatMap(
    (f) => f.result ?? [],
  );
  return (
    found.find((r) => r.number) ?? found.find((r) => !r.failed) ?? found[0]
  );
}
export const decided = async (tab: number, numbers: string[]) =>
  (await call(tab, "decided", { numbers })).flatMap((f) => f.result);
export const turn = (
  tab: number,
  what: "record" | "watch" | "pick",
  on: boolean,
) => call(tab, what, { on }).catch(() => []);

/** What the page looks like, without what is written in it. Changes when the page moves on. */
export const shape = (p: Page) =>
  [
    p.url.split("#")[0],
    p.title,
    ...p.boxes.map((b) => b.mark.label + b.mark.hint),
    ...p.buttons.map((b) => b.mark.label),
  ].join("|");

export const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((done) => {
    const t = setTimeout(done, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), done()), {
      once: true,
    });
  });

/** The page once it stops changing, or null when it stays as `before` until time is up. */
export async function moved(
  tab: number,
  before: string,
  ms: number,
  signal: AbortSignal,
): Promise<Page | null> {
  const until = Date.now() + ms;
  let last = "";
  while (Date.now() < until && !signal.aborted) {
    await pause(250, signal);
    // While a page loads there is nothing to talk to.
    const now = await scan(tab).catch(() => null);
    if (!now?.url) continue;
    const s = shape(now);
    if (s !== before && s === last) return now;
    last = s;
  }
  return null;
}
