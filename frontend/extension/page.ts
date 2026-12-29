/**
 * Runs inside the portal's page, and only after the operator started work there.
 * It reads the form, writes into boxes and presses "Next". It refuses everything that is the
 * operator's own: passwords, OTP, CAPTCHA, declarations and payment. It presses Submit only when
 * asked to, and only after the operator filled every box that is theirs.
 */
import { PRIVATE_BOX } from "../src/lib/details";
import { partOf, pickOption, pickPart, writeDate } from "../src/lib/options";
import { decisionIn, receiptIn } from "./receipt";
import { sameMark } from "./shapes";
import type {
  Box,
  BoxType,
  Button,
  Decision,
  FillItem,
  FillResult,
  FillState,
  Mark,
  PageCommands,
  Recorded,
} from "./shapes";

type Input = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Target = { box: Box; nodes: Input[] };

/** Never pressed, whoever asks. */
const YOURS_BUTTON =
  /\bpay\b|payment|checkout|confirm|final|finish|delete|remove|cancel|reset|clear|sign ?(up|out)|log ?out|register|(send|get|generate|resend|request) ?otp|captcha|agree|accept|withdraw|send|declare|செலுத்து|கட்டண|வெளியேறு|நீக்கு|ரத்து|உறுதி|ஏற்கிறேன்/i;
/** Pressed only after the operator did their part. */
const SUBMIT_BUTTON =
  /^(save (and|&) |final |confirm (and|&) )?submit( (application|form|details|now))?$|^(verify|validate)( otp| and (continue|proceed|submit))?$|^(sign|log) ?in$|^(இறுதியாகச் )?சமர்ப்பி(க்கவும்)?$|^உள்நுழை(யவும்)?$/i;
const PAYMENT = /\bpay(ment)?\b|checkout|கட்டணம் செலுத்த/i;
const CARD =
  /\bcvv\b|card (number|no)|expiry|valid (thru|till)|upi (id|pin)|\bmpin\b|net ?banking/i;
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
        // A note of the programmer or a second, hidden label is not what the operator reads.
        if (b instanceof Comment || (b instanceof Element && !visible(b)))
          continue;
        if (b instanceof Element && b.querySelector("input,select,textarea"))
          break;
        const text = b instanceof Element ? words(b) : tidy(b.textContent);
        if (text) return text;
      }
    }
    return tidy("placeholder" in e ? e.placeholder : "") || tidy(e.title);
  }
  /** Portals mark a box that must be filled with a star beside its words. */
  function starred(e: Input): boolean {
    for (let at = e.parentElement, up = 0; at && up < 4; up++) {
      const others = [
        ...at.querySelectorAll<Input>(
          "input:not([type=hidden]),select,textarea",
        ),
      ].filter((x) => x !== e && !(e.name && x.name === e.name));
      if (others.length) return false;
      if (/\*/.test(at.textContent ?? "")) return true;
      at = at.parentElement;
    }
    return false;
  }
  /** "----Please Select----" is the first line of a list, not an answer. */
  const real = (o: HTMLOptionElement) =>
    Boolean(o.value) &&
    !/^[-–—\s.<([]*(please )?(select|choose|தேர்)|^[-–—\s.]*$/i.test(o.text);
  const answers = (e: HTMLSelectElement) => [...e.options].filter(real);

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
      // A legend speaks only for its own group, not for the boxes after it.
      if (h.tagName === "LEGEND" && !h.parentElement?.contains(e)) continue;
      found = words(h);
    }
    return found;
  }
  const hintOf = (e: Element) =>
    tidy(e.getAttribute("name") || e.id).replace(/\d{5,}/g, "");

  function yoursKind(e: Input, text: string): Box["yours"] {
    const all = `${text} ${hintOf(e)} ${"placeholder" in e ? e.placeholder : ""}`;
    if (CARD.test(all.replace(/[_-]/g, " ")) || /^cc-/.test(e.autocomplete))
      return "payment";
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

  /** All the words close to a file box, with the hints that a label leaves out. */
  function noteOf(e: Input): string {
    if (!(e instanceof HTMLInputElement) || e.type !== "file") return "";
    const by = (e.getAttribute("aria-describedby") ?? "")
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "");
    const near = [...(e.labels ?? [])].map((l) => l.textContent ?? "");
    // Go up as long as the words still belong to this one box.
    for (let at = e.parentElement; at; at = at.parentElement) {
      if (at.querySelectorAll("input,select,textarea").length > 1) break;
      near.push(at.textContent ?? "");
      if (near.join("").length > 300) break;
    }
    return [...by, e.title, near.at(-1) ?? "", near[0] ?? ""]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 400);
  }

  /** What a box shows now, as words. */
  function shown(t: Target): string {
    const [e] = t.nodes;
    if (t.box.type === "radio") {
      const on = t.nodes.findIndex((n) => (n as HTMLInputElement).checked);
      return on < 0 ? "" : t.box.options[on];
    }
    if (e instanceof HTMLSelectElement) {
      const now = e.selectedOptions[0];
      return now && real(now) ? tidy(now.text) : "";
    }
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
              ? answers(e).map((o) => tidy(o.text))
              : kind === "radio"
                ? [labelOf(e) || e.value]
                : [],
          empty: true,
          required: e.required || e.ariaRequired === "true" || starred(e),
          accept: e instanceof HTMLInputElement ? e.accept : "",
          note: noteOf(e),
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
            role: SUBMIT_BUTTON.test(label)
              ? ("submit" as const)
              : YOURS_BUTTON.test(label) || /submit|சமர்ப்பி/i.test(label)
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

  /** Of several round buttons, the chosen one shows what was filled. */
  const chosen = (nodes: Element[]) =>
    nodes.find((n) => n.matches("[type=radio]:checked")) ?? nodes[0];

  /** A portal can rebuild a control while keeping its name and label. */
  const liveTarget = (list: Target[], id: number, mark?: Mark) =>
    list.find((t) => t.box.id === id) ??
    (mark && (mark.hint || mark.label)
      ? list.find((t) => sameMark(t.box.mark, mark))
      : undefined);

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
        ? answers(t.nodes[0]).map((o) => tidy(o.text))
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
        // Two lines of a list can share one value, so the line itself is chosen.
        const index = answers(e)[at].index;
        if (e.selectedIndex === index) return "filled";
        e.selectedIndex = index;
        tell(e, "input");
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

  let touches = 0;
  let touched = 0;
  for (const type of ["keydown", "pointerdown", "input", "change"])
    addEventListener(
      type,
      (e) => {
        if (!e.isTrusted) return;
        touches++;
        touched = Date.now();
      },
      true,
    );
  const asksForMoney = (boxes: Box[]) =>
    boxes.some((b) => b.yours === "payment") ||
    PAYMENT.test(words(document.querySelector("h1")) + " " + document.title);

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
          yours: ["yours", "submit"].includes(found.button.role),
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
    scan() {
      const boxes = targets().map((t) => t.box);
      return {
        url: location.href,
        title: tidy(words(document.querySelector("h1")) || document.title),
        boxes,
        buttons: buttonsOf().map((b) => b.button),
        problems: problems(),
        payment: asksForMoney(boxes),
        touches,
        idle: Date.now() - touched,
      };
    },
    async fill({ items, typing, wait }) {
      const results: FillResult[] = [];
      for (const i of items) {
        // Looked up each time, because filling one box can redraw the others.
        const t = liveTarget(targets(), i.id, i.mark);
        const state = t ? await fillOne(t, i, typing, wait) : "changed";
        results.push({ id: i.id, state, options: t?.box.options });
        if (t) outline(chosen(t.nodes), state);
      }
      const readBack = () => {
        const after = targets();
        for (const r of results) {
          const i = items.find((x) => x.id === r.id)!;
          if (!["filled", "changed"].includes(r.state)) continue;
          const t = liveTarget(after, i.id, i.mark);
          r.state = t && !t.box.yours ? verdict(t, i) : "changed";
          if (t) {
            r.options = t.box.options;
            outline(chosen(t.nodes), r.state);
          }
        }
      };
      await pause(250);
      readBack();
      // A list that loads after another choice empties the boxes that follow it.
      const lost = results.filter((r) => r.state === "changed");
      if (lost.length) {
        await pause(700);
        for (const r of lost) {
          const i = items.find((x) => x.id === r.id)!;
          const t = liveTarget(targets(), i.id, i.mark);
          if (t && t.box.type !== "file" && !shown(t))
            r.state = await fillOne(t, i, typing, wait);
        }
        await pause(150);
        readBack();
      }
      return results;
    },
    check({ items }) {
      const now = targets();
      return items.map((i) => {
        const t = liveTarget(now, i.id, i.mark);
        const state = t && !t.box.yours ? verdict(t, i) : "changed";
        if (t) outline(chosen(t.nodes), state);
        return { id: i.id, state };
      });
    },
    press({ id, submit }) {
      const found = buttonsOf().find((b) => b.button.id === id);
      if (!found) return "missing";
      const boxes = targets().map((t) => t.box);
      const { role } = found.button;
      const open = boxes.some((b) => b.empty && (b.yours || b.required));
      // The rules that matter most, kept where nothing can talk around them.
      if (
        role === "yours" ||
        asksForMoney(boxes) ||
        (role === "submit" && (!submit || open))
      ) {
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
    show({ id, mark }) {
      const e =
        id === null
          ? undefined
          : (mark && liveTarget(targets(), id, mark)?.nodes[0]) ||
            known.get(id);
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
    received({ ended }) {
      const open = targets().some((t) => t.box.required && t.box.empty);
      return open ? null : receiptIn(document.body.innerText, ended);
    },
    decided({ numbers }) {
      const said: Decision[] = [];
      const words = document.createTreeWalker(document.body, 4 /* text */);
      const spots: [string, Element][] = [];
      while (words.nextNode()) {
        const text = words.currentNode.textContent ?? "";
        const number = numbers.find((n) => text.includes(n));
        const place = words.currentNode.parentElement;
        if (number && place) spots.push([number, place]);
      }
      for (const [number, place] of spots) {
        // The row or box around the number, as long as it is about this application only.
        for (
          let near: Element | null = place;
          near && near !== document.body;
          near = near.parentElement
        ) {
          const text = (near as HTMLElement).innerText ?? "";
          if (text.length > 600) break;
          if (numbers.some((n) => n !== number && text.includes(n))) break;
          const status = decisionIn(text);
          if (!status) continue;
          said.push({ number, status });
          break;
        }
      }
      return said;
    },
  };
}

const place = globalThis as unknown as { sevaidesk?: PageCommands };
place.sevaidesk ??= start();
