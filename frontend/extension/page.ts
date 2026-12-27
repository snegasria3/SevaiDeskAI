/**
 * Runs inside the portal's page, and only after the operator started work there.
 * It reads the form, writes into boxes and presses "Next". It refuses everything that is the
 * operator's own: passwords, OTP, CAPTCHA, declarations, payment and Submit.
 */
import { PRIVATE_BOX } from "../src/lib/details";
import { partOf, pickOption, pickPart, writeDate } from "../src/lib/options";
import type {
  Box,
  BoxType,
  Button,
  FillItem,
  FillResult,
  FillState,
  Mark,
  PageCommands,
  Recorded,
} from "./shapes";

type Input = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Target = { box: Box; nodes: Input[] };

const YOURS_BUTTON =
  /submit|\bpay\b|payment|confirm|final|finish|delete|remove|cancel|reset|clear|sign ?(in|up|out)|log ?(in|out)|register|otp|captcha|agree|accept|withdraw|send|declare|சமர்ப்பி|செலுத்து|உள்நுழை|வெளியேறு|நீக்கு|ரத்து|உறுதி|ஏற்கிறேன்/i;
const NEXT_BUTTON =
  /^(save (and|&) )?(next|continue|proceed|go to next)( (page|step|section))?$|^(சேமித்து )?(அடுத்த|அடுத்து|தொடர)/i;
const DECLARATION =
  /declar|agree|accept|certify|confirm|terms|undertake|true and correct|உறுதி|அறிவிக்|சம்மதி|ஏற்கிறேன்/i;

function start(): PageCommands {
  const ids = new WeakMap<Element, number>();
  const known = new Map<number, Element>();
  let last = 0;
  const idOf = (e: Element) => {
    let id = ids.get(e);
    if (!id) {
      ids.set(e, (id = ++last));
      known.set(id, e);
    }
    return id;
  };

  const tidy = (text: string | null | undefined) =>
    (text ?? "")
      .replace(/\s+/g, " ")
      .replace(/\(\s*max[^)]*\)|\*/gi, "")
      .replace(/[\s:：-]+$/, "")
      .trim()
      .slice(0, 120);
  /** The words of an element, without the boxes, lists and hints inside it. */
  const words = (e: Element | null | undefined): string => {
    if (!e) return "";
    const copy = e.cloneNode(true) as Element;
    copy
      .querySelectorAll(
        "input,select,textarea,button,script,style,option,small",
      )
      .forEach((x) => x.remove());
    return tidy(copy.textContent);
  };
  const visible = (e: Element) => {
    const at = e.getBoundingClientRect();
    const look = getComputedStyle(e);
    return at.width > 0 && at.height > 0 && look.visibility !== "hidden";
  };
  /** File and tick boxes are often hidden behind their label. */
  const usable = (e: Input) =>
    !e.disabled &&
    !(e instanceof HTMLInputElement && e.readOnly && e.type !== "date") &&
    (visible(e) || [...(e.labels ?? [])].some(visible));

  function labelOf(e: Input): string {
    const own = [...(e.labels ?? [])].map(words).filter(Boolean).join(" ");
    if (own) return own;
    const by = (e.getAttribute("aria-labelledby") ?? "")
      .split(/\s+/)
      .map((id) => words(document.getElementById(id)))
      .join(" ")
      .trim();
    if (by) return tidy(by);
    if (e.ariaLabel) return tidy(e.ariaLabel);
    // Many portals lay forms out as tables, with the words in the first cell of the row.
    const cell = e.closest("td,th");
    const before = cell?.previousElementSibling;
    if (before && words(before)) return words(before);
    const first = cell?.parentElement?.firstElementChild;
    if (first && first !== cell && words(first)) return words(first);
    for (
      let at: Element | null = e, up = 0;
      at && up < 3;
      at = at.parentElement, up++
    ) {
      for (let b = at.previousSibling; b; b = b.previousSibling) {
        if (b instanceof Element && b.querySelector("input,select,textarea"))
          break;
        const text = b instanceof Element ? words(b) : tidy(b.textContent);
        if (text) return text;
      }
    }
    return tidy("placeholder" in e ? e.placeholder : "") || tidy(e.title);
  }
  /** The heading above a box, or the heading of its table column. */
  function sectionOf(e: Element): string {
    const cell = e.closest<HTMLTableCellElement>("td");
    const head = cell?.closest("table")?.querySelector("tr");
    const column = head?.children[cell!.cellIndex];
    if (column?.tagName === "TH" && column !== cell) return words(column);
    const legend = e.closest("fieldset")?.querySelector(":scope > legend");
    if (legend && !e.matches("[type=radio]")) return words(legend);
    let found = "";
    for (const h of document.querySelectorAll(
      "h1,h2,h3,h4,legend,[role=heading]",
    )) {
      if (!(h.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING))
        break;
      found = words(h);
    }
    return found;
  }
  const hintOf = (e: Element) =>
    tidy(e.getAttribute("name") || e.id).replace(/\d{5,}/g, "");

  function yoursKind(e: Input, text: string): Box["yours"] {
    const all = `${text} ${hintOf(e)} ${"placeholder" in e ? e.placeholder : ""}`;
    if (e instanceof HTMLInputElement && e.type === "password")
      return "password";
    if (e.autocomplete === "one-time-code") return "otp";
    if (e instanceof HTMLInputElement && e.type === "checkbox")
      return DECLARATION.test(all) ? "declaration" : null;
    if (!PRIVATE_BOX.test(all.replace(/[_-]/g, " "))) return null;
    if (/otp|one.?time|ஒருமுறை/i.test(all)) return "otp";
    return /captcha|security|verification|கேப்ட்சா/i.test(all)
      ? "captcha"
      : "password";
  }

  /** What a box shows now, as words. */
  function shown(t: Target): string {
    const [e] = t.nodes;
    if (t.box.type === "radio") {
      const on = t.nodes.findIndex((n) => (n as HTMLInputElement).checked);
      return on < 0 ? "" : t.box.options[on];
    }
    if (e instanceof HTMLSelectElement)
      return e.value ? tidy(e.selectedOptions[0]?.text) : "";
    if (e instanceof HTMLInputElement && e.type === "checkbox")
      return e.checked ? "yes" : "";
    if (e instanceof HTMLInputElement && e.type === "file")
      return e.files?.[0]?.name ?? "";
    return e.value.trim();
  }

  function targets(): Target[] {
    const out: Target[] = [];
    const groups = new Map<string, Target>();
    const twins = new Map<string, number>();
    for (const e of document.querySelectorAll<Input>("input,select,textarea")) {
      const kind = e instanceof HTMLInputElement ? e.type : "";
      if (
        /^(hidden|submit|button|image|reset|search)$/.test(kind) ||
        !usable(e)
      )
        continue;
      if (kind === "radio") {
        const old = groups.get(e.name);
        if (old) {
          old.nodes.push(e);
          old.box.options.push(labelOf(e) || e.value);
          old.box.empty &&= !(e as HTMLInputElement).checked;
          continue;
        }
      }
      const group =
        kind === "radio"
          ? words(e.closest("fieldset")?.querySelector("legend")) ||
            words(e.closest("[role=radiogroup]")) ||
            words(e.closest("td")?.previousElementSibling)
          : "";
      const label = group || (kind === "radio" ? hintOf(e) : labelOf(e));
      const yours = yoursKind(e, label);
      const type: BoxType = yours
        ? "yours"
        : e instanceof HTMLSelectElement
          ? "select"
          : kind === "radio" ||
              kind === "checkbox" ||
              kind === "file" ||
              kind === "date"
            ? kind
            : "text";
      const mark: Mark = {
        label,
        section: sectionOf(e),
        hint: hintOf(e),
        type,
        nth: 0,
      };
      const twin = [mark.label, mark.section, mark.hint, type].join("|");
      mark.nth = twins.get(twin) ?? 0;
      twins.set(twin, mark.nth + 1);
      const t: Target = {
        nodes: [e],
        box: {
          id: idOf(e),
          mark,
          type,
          yours,
          options:
            e instanceof HTMLSelectElement
              ? [...e.options].filter((o) => o.value).map((o) => tidy(o.text))
              : kind === "radio"
                ? [labelOf(e) || e.value]
                : [],
          empty: true,
          required: e.required || e.ariaRequired === "true",
          accept: e instanceof HTMLInputElement ? e.accept : "",
        },
      };
      t.box.empty = !shown(t);
      if (kind === "radio") groups.set(e.name, t);
      out.push(t);
    }
    return out;
  }

  const buttonWords = (e: Element) =>
    tidy(
      e instanceof HTMLInputElement ? e.value : e.ariaLabel || e.textContent,
    );
  function buttonsOf(): { button: Button; node: HTMLElement }[] {
    const twins = new Map<string, number>();
    return [
      ...document.querySelectorAll<HTMLElement>(
        "button,input[type=submit],input[type=button],[role=button],a[href]",
      ),
    ]
      .filter((e) => visible(e) && buttonWords(e))
      .map((node) => {
        const label = buttonWords(node);
        const twin = label + "|" + hintOf(node);
        const nth = twins.get(twin) ?? 0;
        twins.set(twin, nth + 1);
        return {
          node,
          button: {
            id: idOf(node),
            mark: {
              label,
              section: "",
              hint: hintOf(node),
              type: "button",
              nth,
            },
            role: YOURS_BUTTON.test(label)
              ? ("yours" as const)
              : NEXT_BUTTON.test(label)
                ? ("next" as const)
                : ("other" as const),
          },
        };
      });
  }

  /** The most exact match first, then looser ones, as portals change their pages. */
  function match(marks: { id: number; mark: Mark }[], m: Mark): number | null {
    const same = (keys: (keyof Mark)[]) =>
      marks.filter(
        (x) => x.mark.type === m.type && keys.every((k) => x.mark[k] === m[k]),
      );
    if (same(["label", "section", "hint", "nth"]).length)
      return same(["label", "section", "hint", "nth"])[0].id;
    for (const keys of [
      ["hint", "label"],
      ["label", "section"],
      ["label"],
      ["hint"],
    ] as (keyof Mark)[][]) {
      if (keys.some((k) => !m[k])) continue;
      const found = same(keys);
      if (found.length) return (found[m.nth] ?? found[0]).id;
    }
    return null;
  }

  const COLOURS: Record<string, string> = {
    filled: "#0f8a5f",
    changed: "#c0392b",
    no_option: "#c77700",
    too_long: "#c77700",
    look: "#d9861b",
  };
  function outline(e: Element | undefined, state: string) {
    if (!(e instanceof HTMLElement)) return;
    const box = e.matches("[type=radio],[type=checkbox]")
      ? ((e as HTMLInputElement).labels?.[0] ?? e)
      : e;
    if (COLOURS[state]) {
      box.style.outline = `2px solid ${COLOURS[state]}`;
      box.style.outlineOffset = "1px";
    } else box.style.outline = "";
  }

  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const tell = (e: Element, type: string) =>
    e.dispatchEvent(new Event(type, { bubbles: true }));
  /** Writes past any framework that watches the box, then tells it the box changed. */
  function write(e: Input, value: string) {
    const kind =
      e instanceof HTMLSelectElement
        ? HTMLSelectElement
        : e instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement
          : HTMLInputElement;
    Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(
      e,
      value,
    );
    tell(e, "input");
  }

  const wanted = (t: Target, i: FillItem): string => {
    const hint = `${"placeholder" in t.nodes[0] ? t.nodes[0].placeholder : ""} ${t.box.mark.label}`;
    if (i.part) return partOf(i.value, i.part);
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(i.value);
    return iso && t.box.type === "text" ? writeDate(i.value, hint) : i.value;
  };
  const option = (t: Target, value: string, i: FillItem) => {
    const list =
      t.nodes[0] instanceof HTMLSelectElement
        ? [...t.nodes[0].options]
            .filter((o) => o.value)
            .map((o) => tidy(o.text))
        : t.box.options;
    t.box.options = list;
    return i.part ? pickPart(list, value, i.part) : pickOption(list, value);
  };

  function verdict(t: Target, i: FillItem): FillState {
    const now = shown(t);
    if (!now) return "changed";
    if (t.box.type === "file") return "filled";
    const value = wanted(t, i);
    if (t.box.options.length)
      return t.box.options[option(t, value, i)] === now ? "filled" : "changed";
    const bare = (s: string) => s.replace(/[\s,./-]/g, "").toLowerCase();
    return bare(now) === bare(value) ? "filled" : "changed";
  }

  async function fillOne(
    t: Target,
    i: FillItem,
    typing: boolean,
    wait: number,
  ): Promise<FillState> {
    const [e] = t.nodes;
    // The rule that matters most, kept where nothing can talk around it.
    if (t.box.yours) return "refused";
    e.scrollIntoView({ block: "center", behavior: "instant" });
    if (t.box.type === "file") {
      if (!i.file) return "missing";
      const bytes = Uint8Array.from(atob(i.file.data), (c) => c.charCodeAt(0));
      const carry = new DataTransfer();
      carry.items.add(new File([bytes], i.file.name, { type: i.file.mime }));
      (e as HTMLInputElement).files = carry.files;
      tell(e, "input");
      tell(e, "change");
      return "filled";
    }
    const value = wanted(t, i);
    if (!value) return "missing";
    if (t.box.type === "checkbox") {
      const on = /^(yes|true|1|ஆம்)$/i.test(value);
      if ((e as HTMLInputElement).checked !== on) e.click();
      return "filled";
    }
    if (t.box.type === "radio" || e instanceof HTMLSelectElement) {
      // A district list often arrives only after the state is chosen.
      let at = option(t, value, i);
      for (let ms = 0; at < 0 && ms < wait; ms += 150) {
        if (t.box.type === "radio" || (t.box.options.length > 1 && ms > 1200))
          break;
        await pause(150);
        at = option(t, value, i);
      }
      if (at < 0) return "no_option";
      if (e instanceof HTMLSelectElement) {
        const real = [...e.options].filter((o) => o.value)[at];
        e.focus();
        write(e, real.value);
        tell(e, "change");
      } else t.nodes[at].click();
      return "filled";
    }
    const text = e as HTMLInputElement | HTMLTextAreaElement;
    if (text.maxLength > 0 && value.length > text.maxLength) return "too_long";
    text.focus();
    if (typing) {
      write(text, "");
      for (const c of value) {
        text.dispatchEvent(
          new KeyboardEvent("keydown", { key: c, bubbles: true }),
        );
        write(text, text.value + c);
        text.dispatchEvent(
          new KeyboardEvent("keyup", { key: c, bubbles: true }),
        );
        await pause(22);
      }
    } else write(text, value);
    tell(text, "change");
    text.blur();
    return "filled";
  }

  const send = (message: object) =>
    void chrome.runtime.sendMessage(message).catch(() => undefined);

  let focused: Element | null = null;
  addEventListener("focusin", (e) => (focused = e.target as Element), true);

  let recording = false;
  let watching = false;
  let picking = false;
  const say = (step: Recorded) => send({ to: "panel", type: "recorded", step });
  const findTarget = (e: Element) =>
    targets().find((t) => t.nodes.includes(e as Input));

  addEventListener(
    "change",
    (event) => {
      if (!recording || !event.isTrusted) return;
      const t = findTarget(event.target as Element);
      if (!t) return;
      const { mark, type, yours, options } = t.box;
      const url = location.href;
      if (yours) return say({ do: "yours", mark, what: yours, url });
      say({ do: "fill", mark, type, url, value: shown(t), options });
    },
    true,
  );
  addEventListener(
    "pointerdown",
    (event) => {
      if (watching && event.isTrusted) send({ to: "panel", type: "touched" });
    },
    true,
  );
  addEventListener(
    "click",
    (event) => {
      if (!event.isTrusted) return;
      const target = event.target as Element;
      if (picking) {
        const node = target.closest<HTMLElement>(
          "button,input,a,[role=button],select,textarea",
        );
        if (!node) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const mark =
          buttonsOf().find((b) => b.node === node)?.button.mark ??
          findTarget(node)?.box.mark;
        if (mark) send({ to: "panel", type: "picked", mark });
        return;
      }
      if (!recording) return;
      const found = buttonsOf().find((b) => b.node.contains(target));
      if (found)
        say({
          do: "press",
          mark: found.button.mark,
          yours: found.button.role === "yours",
          url: location.href,
        });
    },
    true,
  );

  const problems = () =>
    [
      ...document.querySelectorAll(
        "[role=alert],.error,.errors,.invalid-feedback,.text-danger",
      ),
    ]
      .filter(visible)
      .map(words)
      .filter(Boolean)
      .slice(0, 5);

  return {
    scan: () => ({
      url: location.href,
      title: tidy(words(document.querySelector("h1")) || document.title),
      boxes: targets().map((t) => t.box),
      buttons: buttonsOf().map((b) => b.button),
      problems: problems(),
    }),
    async fill({ items, typing, wait }) {
      const results: FillResult[] = [];
      for (const i of items) {
        // Looked up each time, because filling one box can redraw the others.
        const t = targets().find((x) => x.box.id === i.id);
        const state = t ? await fillOne(t, i, typing, wait) : "missing";
        results.push({ id: i.id, state, options: t?.box.options });
        if (t) outline(t.nodes[0], state);
      }
      await pause(250);
      const after = targets();
      for (const r of results) {
        const t = after.find((x) => x.box.id === r.id);
        const i = items.find((x) => x.id === r.id)!;
        if (r.state !== "filled" || !t) continue;
        r.state = verdict(t, i);
        outline(t.nodes[0], r.state);
      }
      return results;
    },
    check({ items }) {
      const now = targets();
      return items.flatMap((i) => {
        const t = now.find((x) => x.box.id === i.id);
        if (!t) return [];
        const state = verdict(t, i);
        outline(t.nodes[0], state);
        return [{ id: i.id, state }];
      });
    },
    press({ id }) {
      const found = buttonsOf().find((b) => b.button.id === id);
      if (!found) return "missing";
      if (found.button.role === "yours") {
        found.node.scrollIntoView({ block: "center" });
        outline(found.node, "look");
        return "yours";
      }
      // After the reply, because the page may leave at once.
      setTimeout(() => found.node.click(), 30);
      return "pressed";
    },
    find: ({ mark, button }) =>
      match(
        button ? buttonsOf().map((b) => b.button) : targets().map((t) => t.box),
        mark,
      ),
    focused() {
      const t = focused && findTarget(focused);
      return t && !t.box.yours ? t.box.id : null;
    },
    show({ id }) {
      const e = id === null ? undefined : known.get(id);
      e?.scrollIntoView({ block: "center", behavior: "smooth" });
      outline(e, "look");
      if (e instanceof HTMLElement) e.focus({ preventScroll: true });
    },
    record({ on }) {
      recording = on;
    },
    watch({ on }) {
      watching = on;
    },
    pick({ on }) {
      picking = on;
      document.documentElement.style.cursor = on ? "crosshair" : "";
    },
  };
}

const place = globalThis as unknown as { sevaidesk?: PageCommands };
place.sevaidesk ??= start();
