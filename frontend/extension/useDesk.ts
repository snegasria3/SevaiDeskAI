import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  setKey,
  setServer,
  type DeskAction,
  type DeskSeen,
} from "../src/lib/api";
import { errorCode } from "../src/lib/case";
import { compareNames } from "../src/lib/compare";
import { matchesText } from "../src/lib/customers";
import {
  detailName,
  isHidden,
  masked,
  plain,
  PRIVATE_BOX,
} from "../src/lib/details";
import { ERROR } from "../src/lib/words";
import { addStep, runJob } from "./jobs";
import { amountsIn, closest } from "./answers";
import {
  afterYou,
  fillRows,
  goButton,
  look,
  mayFill,
  needs,
  rememberForm,
  stillThere,
  workForm,
  type Control,
  type Result,
} from "./work";
import { rowValue, type Row } from "./matching";
import {
  asAnswer,
  canWrite,
  hideNumbers,
  spokenValues,
  tidy,
  type Spoken,
} from "../src/lib/spoken";
import * as portal from "./portal";
import type { Mark, Recorded } from "./shapes";
import {
  changePerson,
  isApp,
  isPractice,
  load,
  openFor,
  PREFS,
  recall,
  remember,
  save,
  tellSent,
  type Done,
  type Form,
  type Job,
  type Link,
  type Person,
  type Prefs,
  type Step,
} from "./store";
import { type Both } from "../src/lib/lang";
import { useWords } from "../src/lib/useWords";

export type Busy =
  null | "looking" | "matching" | "filling" | "checking" | "moving" | "waiting";
export interface Run {
  job: Job;
  index: number;
  note: "" | "yours" | "upload" | "pick" | "check" | "paused" | "ask";
  who: string;
  left: number;
  rows: Row[];
}

/** The operator's part of a page, while the autopilot waits. */
export interface Turn {
  /** The boxes that are still empty. */
  open: string[];
  /** Seconds until it goes on, 0 while it does, or null. */
  count: number | null;
  /** Why the portal did not accept the last try. */
  problems: string[];
}
const NO_TURN: Turn = { open: [], count: null, problems: [] };

/** One line of the talk. */
export interface Line {
  id: number;
  mine?: true;
  text: Both;
  tone: "" | "bad";
}
/** An application the customer should hear about. */
export interface News {
  person: string;
  mobile: string;
  title: Both;
  number: string;
  status: "sent" | "approved" | "returned";
  submittedAt?: number;
  trial?: true;
}
/** The money of the application the portal just took. The agent asks for it. */
export interface Money {
  /** The report to the web app that it belongs to. */
  sent: string;
  app: string;
  service: string;
  customer: string;
  person: string;
  number: string;
  /** What the official pages say. There may be a choice, as for a PAN with or without a card. */
  official: number[];
  /** What the last customer paid for this. */
  last: { paid: number; fee: number } | null;
  paid?: number;
}
const YES =
  /^\s*(yes|ok|okay|correct|right|ஆம்|ஆமாம்|சரி)\b[.! ]*$|^\s*(ஆம்|ஆமாம்|சரி)/i;
const NOTHING = /\b(no|not|nothing|later|skip)\b|இல்லை|பிறகு|வேண்டாம்/i;
const ASKS_TO_SUBMIT = /submit|சமர்ப்பி|சமர்பி|சப்மிட்/i;
const ASKS_TO_FILL =
  /\b(fill|start|go|again|continue)\b|நிரப்ப|நிரப்பு|தொடங்கு|தொடர/i;
/** The first box that needs the operator. The agent asks about one at a time. */
export const wantedRow = (rows: Row[]): Row | null => {
  const open = needs(rows);
  return open.find(canWrite) ?? open[0] ?? null;
};

/** A test may name the tab to work on, because its panel is a tab of its own. */
const FIXED = Number(new URLSearchParams(location.search).get("tab")) || null;
async function currentTab(): Promise<chrome.tabs.Tab | null> {
  if (FIXED) return chrome.tabs.get(FIXED).catch(() => null);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ?? null;
}

export function useDesk() {
  const [link, setLink] = useState<Link | null>(null);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [chosen, setChosen] = useState("");
  const [forms, setForms] = useState<Form[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [prefs, setPrefs] = useState<Prefs>(PREFS);
  const [done, setDone] = useState<Done[]>([]);
  const [ready, setReady] = useState(false);

  const [page, setPage] = useState<portal.Page | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<Busy>(null);
  const [result, setResult] = useState<Result | null>(null);
  /** The site the operator has to allow first. */
  const [leave, setLeave] = useState<string | null>(null);
  const [talk, setTalk] = useState<Line[]>([]);
  const [news, setNews] = useState<News | null>(null);
  const [money, setMoney] = useState<Money | null>(null);
  const [asking, setAsking] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [turn, setTurn] = useState<Turn>(NO_TURN);
  const [recording, setRecording] = useState<{ steps: Step[] } | null>(null);

  const lang = link?.lang ?? "ta";
  const L = useWords(lang, chrome.runtime.getURL("lang/"));
  const person = people[chosen] ?? null;
  const ai = link?.ai === "live";
  const state = {
    ready,
    person,
    prefs,
    ai,
    jobs,
    rows,
    people,
    page,
    result,
    busy,
    money,
    state: link?.state ?? "TN",
  };
  const now = useRef(state);
  now.current = state;
  const stopper = useRef<AbortController | null>(null);
  const lastUse = useRef(Date.now());

  // What the background page and other windows change shows up here at once.
  useEffect(() => {
    let version = 0;
    const read = async () => {
      const current = ++version;
      const [link, people, chosen, done, forms, jobs, prefs] =
        await Promise.all([
          recall("link"),
          recall("people"),
          recall("chosen"),
          recall("done"),
          load("forms"),
          load("jobs"),
          load("prefs"),
        ]);
      if (current !== version) return;
      setLink(link ?? null);
      setPeople(people ?? {});
      setChosen(chosen ?? "");
      setDone(done ?? []);
      setForms(forms ?? []);
      setJobs(jobs ?? []);
      setPrefs({ ...PREFS, ...prefs });
      setReady(true);
    };
    void read();
    const changed = () => void read();
    chrome.storage.onChanged.addListener(changed);
    return () => {
      version++;
      chrome.storage.onChanged.removeListener(changed);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    setServer(link?.origin ?? "");
    setKey(link?.apiKey ?? "");
  }, [lang, link]);

  const choose = useCallback(async (id: string) => {
    lastUse.current = Date.now();
    setChosen(id);
    await remember({ chosen: id });
  }, []);
  const change = useCallback(async (part: Partial<Prefs>) => {
    const next = { ...now.current.prefs, ...part };
    setPrefs(next);
    await save({ prefs: next });
  }, []);
  const saveJobs = useCallback(async (list: Job[]) => {
    setJobs(list);
    await save({ jobs: list });
  }, []);
  const note = useCallback(async (what: string, who: string, ok: boolean) => {
    const all = [
      { at: Date.now(), what, who, ok },
      ...((await recall("done")) ?? []),
    ];
    await remember({ done: all.slice(0, 100) });
  }, []);

  const lines = useRef(0);
  const say = useCallback((en: string, ta: string, tone: "" | "bad" = "") => {
    const line = { id: ++lines.current, text: { en, ta }, tone };
    setTalk((all) => [...all.slice(-40), line]);
  }, []);
  /** What the operator typed, said or pressed. */
  const hear = useCallback((en: string, ta = en) => {
    const line: Line = {
      id: ++lines.current,
      mine: true,
      text: { en, ta },
      tone: "",
    };
    setTalk((all) => [...all.slice(-40), line]);
  }, []);

  /** Remembers whose application is in a tab, until the portal has taken it. */
  const track = useCallback(async (tab: number, who: Person) => {
    const old = await recall("applying");
    const same = old?.person === who.id && old.tab === tab;
    if (same && old.before !== undefined) return;
    const { title, url } = await portal.scan(tab);
    const seen = await portal.received(tab);
    // An address with a session or a search in it works only once.
    const start = /^https?:/.test(url) && !/[?#]/.test(url) ? url : undefined;
    await remember({
      applying: {
        ...(same
          ? old
          : { person: who.id, tab, app: "", service: who.wants ?? "" }),
        at: Date.now(),
        title,
        start: same ? (old.start ?? start) : start,
        before: seen ? seen.number || "*" : "",
      },
    });
  }, []);
  /** The portal took the form. The web app gets its number for the register, once. */
  const taking = useRef(false);
  const accepted = useCallback(
    async (
      tab: number,
      who: Person,
      here = tab,
    ): Promise<"taken" | "failed" | "other"> => {
      if (taking.current) return "other";
      taking.current = true;
      const applying = await recall("applying");
      const mine = applying?.person === who.id && applying.tab === tab;
      if (mine) await remember({ applying: undefined });
      taking.current = false;
      if (!mine) return "other";
      const got = await portal.received(here, true).catch(() => null);
      const title = applying.title ?? "";
      const { service, start: place } = applying;
      const number = got?.number ?? "";
      void note(title, who.fields.name ?? "", !got?.failed);
      if (got?.failed) return "failed";
      say(
        number ? `Accepted. Number ${number}` : "The portal took the form.",
        number ? `ஏற்கப்பட்டது. எண் ${number}` : "போர்டல் படிவத்தை ஏற்றது.",
      );
      const sent = await tellSent({
        app: applying.app,
        service,
        customer: who.id,
        person: who.fields.name ?? "",
        title,
        number,
        ...(who.trial ? { trial: true as const } : {}),
      });
      setNews({
        person: who.fields.name ?? "",
        mobile: who.fields.mobile ?? "",
        title: applying.label ?? { en: title, ta: title },
        number,
        status: "sent",
        submittedAt: Date.now(),
        ...(who.trial ? { trial: true as const } : {}),
      });
      setMoney({
        sent,
        app: applying.app,
        service: service || title,
        customer: who.id,
        person: who.fields.name ?? "",
        number,
        official: applying.fees ?? [],
        last: (await load("prices"))?.[service || title] ?? null,
      });
      if (service && place && !isPractice(place))
        await save({
          places: { ...(await load("places")), [service]: place },
        });
      return "taken";
    },
    [note, say],
  );
  /** Takes the answer about the money. null means that nothing was paid yet. */
  const pay = useCallback(
    async (n: number | null) => {
      const m = now.current.money;
      // Known at once, so a sentence with both amounts answers both questions.
      const put = (next: Money | null) => {
        now.current.money = next;
        setMoney(next);
      };
      if (!m) return;
      if (n === null) return put(null);
      if (m.paid === undefined && n > 0) return put({ ...m, paid: n });
      const price = { paid: m.paid ?? 0, fee: m.paid === undefined ? 0 : n };
      if (price.fee > price.paid)
        return say(
          "The official fee is more than was paid. Please check it.",
          "பெற்ற தொகையை விட அரசுக் கட்டணம் அதிகம். சரிபார்க்கவும்.",
          "bad",
        );
      put(null);
      const own = price.paid - price.fee;
      say(
        `Noted. ₹${price.paid} paid, ₹${price.fee} official fee, ₹${own} for the centre.`,
        `குறித்துக்கொண்டேன். பெற்றது ₹${price.paid}, அரசுக் கட்டணம் ₹${price.fee}, மையத்துக்கு ₹${own}.`,
      );
      await save({ prices: { ...(await load("prices")), [m.service]: price } });
      await tellSent({
        app: m.app || m.sent,
        customer: m.customer,
        person: m.person,
        title: "",
        number: m.number,
        money: price,
      });
    },
    [say],
  );

  // The chosen customer is put away when nobody works, so the next person does not see them.
  useEffect(() => {
    const used = () => (lastUse.current = Date.now());
    addEventListener("pointerdown", used);
    addEventListener("keydown", used);
    const timer = setInterval(() => {
      const { forget } = now.current.prefs;
      if (
        forget &&
        !stopper.current &&
        Date.now() - lastUse.current > forget * 60_000
      )
        void choose("");
    }, 15_000);
    return () => {
      clearInterval(timer);
      removeEventListener("pointerdown", used);
      removeEventListener("keydown", used);
    };
  }, [choose]);

  /** The tab to work on, if the operator has allowed its site. */
  const openTab = useCallback(async () => {
    const tab = await currentTab();
    const site = tab?.url ? await portal.needsLeave(tab.url) : "none";
    setLeave(site === "none" ? null : site);
    return tab?.id && !site ? tab.id : null;
  }, []);

  /** Shows what the open page asks for, without touching it. */
  const peek = useCallback(
    async (again = false) => {
      if (stopper.current) return;
      const tab = await openTab();
      if (stopper.current) return;
      if (!tab) {
        setResult(null);
        setPage(null);
        setRows([]);
        return;
      }
      const seen = await look(
        tab,
        now.current.person,
        false,
        new AbortController().signal,
      ).catch(() => null);
      if (stopper.current) return;
      // The page only finished loading. What was said about it still holds.
      const { result: last } = now.current;
      if (
        !again &&
        seen &&
        last?.stop === "done" &&
        portal.shape(seen.page) === portal.shape(last.page)
      )
        return;
      setResult(null);
      setPage(seen?.page ?? null);
      setRows(seen?.rows ?? []);
      if (seen) autoStart.current(tab, seen.rows);
    },
    [openTab],
  );
  useEffect(() => {
    if (ready) void peek();
  }, [peek, chosen, ready]);
  /** Opened from the web app for one customer: the first real form there is filled at once. */
  const autoStart = useRef<(tab: number, list: Row[]) => void>(() => undefined);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void peek(), 350);
    };
    const updated = (
      id: number,
      info: { status?: string },
      tab: chrome.tabs.Tab,
    ) => {
      if (info.status === "complete" && (FIXED ? id === FIXED : tab.active))
        soon();
    };
    chrome.tabs.onActivated.addListener(soon);
    chrome.tabs.onUpdated.addListener(updated);
    chrome.permissions.onAdded.addListener(soon);
    return () => {
      clearTimeout(timer);
      chrome.tabs.onActivated.removeListener(soon);
      chrome.tabs.onUpdated.removeListener(updated);
      chrome.permissions.onAdded.removeListener(soon);
    };
  }, [peek]);

  // The operator often ends the form by hand: pays, uploads, presses the last button. So the tab
  // is watched until the portal says that it took the application.
  useEffect(() => {
    let looking = false;
    /** A status page that the operator opened says what the office decided. */
    const decided = async () => {
      const waiting = (await recall("waiting")) ?? [];
      const tab = waiting.length ? await currentTab() : null;
      // The web app shows the same numbers, and is no portal.
      if (!tab?.id || !tab.url || isApp(tab.url)) return;
      if (await portal.needsLeave(tab.url)) return;
      const numbers = waiting.map((w) => w.number);
      for (const { number, status } of await portal.decided(tab.id, numbers)) {
        const left = (await recall("waiting")) ?? [];
        const one = left.find((w) => w.number === number);
        if (!one) continue;
        await remember({ waiting: left.filter((w) => w !== one) });
        void note(one.title, one.person, status === "approved");
        await tellSent({ ...one, status });
        const good = status === "approved";
        say(
          `${one.person}: ${one.title}, ${good ? "approved" : "sent back"}.`,
          `${one.person}: ${one.title}, ${good ? "ஒப்புதல் கிடைத்தது" : "திருப்பி அனுப்பப்பட்டது"}.`,
        );
        const who = now.current.people[one.customer];
        setNews({
          person: one.person,
          mobile: who?.fields.mobile ?? "",
          title: { en: one.title, ta: one.title },
          number,
          status,
          ...(who?.trial ? { trial: true as const } : {}),
        });
      }
    };
    const watch = async () => {
      if (looking || stopper.current) return;
      looking = true;
      try {
        await decided();
        const applying = await recall("applying");
        const who = applying && now.current.people[applying.person];
        if (!who || Date.now() - applying.at > 3 * 3_600_000) return;
        const tab = await currentTab();
        // Some portals show the receipt in a new tab.
        const its =
          tab?.id === applying.tab || tab?.openerTabId === applying.tab;
        if (!tab?.id || !its || !tab.url) return;
        if (await portal.needsLeave(tab.url)) return;
        const seen = await portal.scan(tab.id);
        if (seen.payment || seen.buttons.some((b) => b.role === "next")) return;
        const form = seen.boxes.length > 1;
        if (applying.before === undefined)
          return void (form && (await track(tab.id, who)));
        const got = await portal.received(tab.id);
        if (!got || got.failed || stopper.current) return;
        // While the form is still there, only a new number counts.
        if ((got.number || "*") === applying.before) return;
        if (form && !got.number) return;
        if ((await accepted(applying.tab, who, tab.id)) !== "taken") return;
        setPage(seen);
        setRows([]);
        setResult({
          stop: "done",
          page: seen,
          rows: [],
          pages: 1,
          filled: 0,
        });
      } catch {
        // The page is just changing. The next look is soon.
      } finally {
        looking = false;
      }
    };
    const timer = setInterval(() => void watch(), 3_000);
    return () => clearInterval(timer);
  }, [accepted, note, say, track]);

  const begin = useCallback(() => {
    stopper.current?.abort();
    const mine = new AbortController();
    stopper.current = mine;
    lastUse.current = Date.now();
    return mine;
  }, []);
  const finish = useCallback((mine: AbortController) => {
    if (stopper.current !== mine) return;
    stopper.current = null;
    setBusy(null);
  }, []);

  const control = useRef<Control>({ now: false, hold: false });
  /** Tells whoever asked to submit how it went. */
  const outcome = useRef<((how: string) => void) | null>(null);
  const settle = useCallback((how: string) => {
    outcome.current?.(how);
    outcome.current = null;
  }, []);
  /** What a form and a job share while the operator does their part. */
  const waiting = useCallback(
    (alive: () => boolean) => {
      const put = (part: Partial<Turn>) =>
        alive() && setTurn((t) => ({ ...t, ...part }));
      control.current.now = control.current.hold = false;
      setTurn(NO_TURN);
      let shown = "";
      return {
        control: control.current,
        open(ids: string[]) {
          if (ids.join() !== shown) put({ open: ids });
          shown = ids.join();
        },
        count: (count: number | null) =>
          put(count === null ? { count } : { count, problems: [] }),
        problem(words: string[]) {
          put({ problems: words.length ? words : ["–"] });
          settle("stuck");
        },
      };
    },
    [settle],
  );

  /** Pages already worked on for this customer. Seeing one again means a new application. */
  const visited = useRef(new Set<string>());
  /** Waits while the operator does their part, then goes on with the next page. */
  const goOn = useRef<(r: Result, tab: number) => void>(() => undefined);
  const fillAll = useCallback(
    async (
      who: Person | null = now.current.person,
      goingOn = false,
      /** The tab to fill, when it is known. Another one may be in front by now. */
      its?: number,
    ): Promise<Result | null> => {
      if (!who) return null;
      if (!goingOn) visited.current.clear();
      // Locked first, so nothing the operator does in between can cut in.
      const mine = begin();
      setResult(null);
      if (!goingOn) {
        setMoney(null);
        setNews(null);
      }
      setBusy("looking");
      const tab = its ?? (await openTab());
      if (!tab || stopper.current !== mine) {
        finish(mine);
        return null;
      }
      try {
        if (!(await mayFill(tab, who))) {
          say(
            "This is a practice customer, so I only show the real portal and write nothing.",
            "இவர் பயிற்சி வாடிக்கையாளர். உண்மையான போர்டலைப் பார்க்க மட்டும் முடியும், எதுவும் எழுதமாட்டேன்.",
          );
          finish(mine);
          return null;
        }
        await track(tab, who);
        const out = await workForm(
          tab,
          who,
          now.current.prefs,
          now.current.ai,
          mine.signal,
          (p) => {
            if (stopper.current !== mine) return;
            visited.current.add(portal.shape(p.page));
            setPage(p.page);
            setRows(p.rows);
            setBusy(p.stage);
          },
        );
        if (stopper.current !== mine) return null;
        setPage(out.page);
        setRows(out.rows);
        setResult(out);
        if (out.stop === "done" && !out.page.boxes.length)
          void accepted(tab, who);
        finish(mine);
        if (["yours", "submit"].includes(out.stop)) goOn.current(out, tab);
        settle(out.stop);
        return out;
      } catch {
        if (stopper.current === mine)
          say(
            "The page closed or changed while I was working. Try again.",
            "வேலை செய்யும்போது பக்கம் மாறிவிட்டது. மீண்டும் முயலவும்.",
            "bad",
          );
        finish(mine);
        return null;
      }
    },
    [accepted, begin, finish, openTab, say, settle, track],
  );
  const claimingAuto = useRef(false);
  autoStart.current = (tab, list) => {
    if (!now.current.ready || claimingAuto.current || stopper.current) return;
    claimingAuto.current = true;
    void (async () => {
      const auto = await recall("auto");
      const who = now.current.person;
      if (!auto || auto.tab !== tab || auto.person !== who?.id) return;
      // A search box or a menu is not the application yet.
      const known = list.filter((r) => rowValue(r, who)).length;
      const signIn = list.some((r) => r.box.yours === "password");
      if (stopper.current || (known < 2 && !signIn)) return;
      await remember({ auto: undefined });
      if (Date.now() - auto.at < 15 * 60_000) await fillAll(who, false, tab);
    })()
      .catch(() => undefined)
      .finally(() => {
        claimingAuto.current = false;
      });
  };
  goOn.current = (out, tab) => {
    const who = now.current.person;
    const mine = begin();
    const alive = () => stopper.current === mine;
    setBusy("waiting");
    const hooks = waiting(alive);
    hooks.open(
      out.rows
        .filter((r) => r.state === "yours" && r.box.empty)
        .map((r) => r.box.id),
    );
    void (async () => {
      const start = await portal.scan(tab).catch(() => out.page);
      visited.current.add(portal.shape(start));
      const after = await afterYou(tab, start, now.current.prefs, {
        ...hooks,
        signal: mine.signal,
        async verify() {
          const next = await stillThere(tab, now.current.rows, who);
          if (alive()) setRows(next);
          return next.every((r) => r.state !== "changed");
        },
      });
      if (!alive()) return settle("stopped");
      finish(mine);
      setTurn(NO_TURN);
      if (after === "changed") {
        setResult({ ...out, stop: "details" });
        say(
          "Something in the form is different now. Check it before I submit.",
          "படிவத்தில் ஏதோ மாறியுள்ளது. சமர்ப்பிக்கும் முன் சரிபார்க்கவும்.",
          "bad",
        );
        return settle("differences");
      }
      if (!after || !who) return settle("stuck");
      // The operator opened the form again, which is usually for the next customer.
      if (visited.current.has(portal.shape(after))) {
        settle("done");
        return void peek();
      }
      const show = (stop: Result["stop"]) => {
        const next: Result = { ...out, page: after, rows: [], stop };
        setPage(after);
        setRows([]);
        setResult(next);
        settle(stop);
        return next;
      };
      if (after.payment) return void show("payment");
      // A result page can still have a box, for example to search.
      const took = after.boxes.length
        ? await portal.received(tab).catch(() => null)
        : null;
      if (after.boxes.length && (!took || took.failed))
        return void fillAll(who, true, tab);
      if (start.boxes.some((b) => b.yours === "password"))
        return goOn.current(show("home"), tab);
      show("done");
      if ((await accepted(tab, who)) === "failed")
        say(
          "The portal shows an error. Check there whether it was submitted.",
          "போர்டல் பிழை காட்டுகிறது. சமர்ப்பிக்கப்பட்டதா என்று அங்கு பார்க்கவும்.",
          "bad",
        );
    })().catch(() => {
      // The tab was closed, or the extension was updated.
      finish(mine);
      settle("stuck");
    });
  };

  /** Submits now, on the operator's word. The page still refuses while a box is open. */
  const submitNow = useCallback(async (): Promise<string> => {
    const { page: here, person: who, rows: list } = now.current;
    const tab = here?.tab;
    if (!tab || !who) return "no_page";
    const fresh = await portal.scan(tab).catch(() => null);
    if (!fresh) return "no_page";
    if (fresh.payment) return "payment";
    const open = fresh.boxes.some((b) => b.yours && b.empty);
    if (!open && !goButton(fresh)) return "no_button";
    if (!stopper.current) {
      const out: Result = {
        stop: open ? "yours" : "submit",
        page: fresh,
        rows: list,
        pages: 1,
        filled: 0,
      };
      setResult(out);
      goOn.current(out, tab);
    }
    if (open) return "yours";
    return new Promise((done) => {
      outcome.current = done;
      control.current.now = true;
      setTimeout(() => settle("stuck"), 60_000);
    });
  }, [settle]);

  /** Fills some rows again after the operator corrected them. */
  const fillSome = useCallback(
    async (
      next: Row[],
      ids: string[],
      who = now.current.person,
      readOnly = false,
    ) => {
      const { page: here } = now.current;
      if (!here || !ids.length) return;
      const mine = begin();
      setBusy(readOnly ? "checking" : "filling");
      const selected = (r: Row) => ids.includes(r.box.id);
      const edited = next.filter(selected);
      const fresh = await portal.scan(here.tab).catch(() => null);
      if (stopper.current !== mine) return;
      if (!fresh || fresh.url !== here.url) {
        finish(mine);
        void peek(true);
        return;
      }
      const done = await (
        readOnly
          ? stillThere(
              here.tab,
              edited.map((r) => ({ ...r, state: "waiting" })),
              who,
            )
          : fillRows(here.tab, next, who, now.current.prefs, selected)
      ).catch(() => edited.map((r): Row => ({ ...r, state: "changed" })));
      if (stopper.current !== mine) return;
      // The operator may have corrected another box meanwhile. Only these ones are new.
      const filled = now.current.rows.map((r) =>
        ids.includes(r.box.id)
          ? (done.find((x) => x.box.id === r.box.id) ?? r)
          : r,
      );
      now.current.rows = filled;
      setRows(filled);
      const { result: last } = now.current;
      if (!readOnly) await rememberForm(here, filled).catch(() => undefined);
      if (stopper.current !== mine) return;
      finish(mine);
      if (!last) return;
      const stop = needs(filled).length
        ? "details"
        : fresh.payment
          ? "payment"
          : filled.some((r) => r.state === "yours")
            ? "yours"
            : goButton(fresh)?.role === "next"
              ? "next"
              : "submit";
      const out: Result = { ...last, page: fresh, rows: filled, stop };
      setResult(out);
      // Everything is in now, so the autopilot takes over again.
      if (stop !== "details" && stop !== "payment") goOn.current(out, here.tab);
    },
    [begin, finish, peek],
  );
  const setRow = useCallback(
    async (id: string, part: Partial<Row>) => {
      const old = now.current.rows.find((r) => r.box.id === id);
      let known = now.current.person;
      // An initial that was written out once is remembered as the surname.
      if (old?.unsure && old.key === "name" && old.part === "last" && known) {
        const surname = part.once ?? rowValue(old, known);
        known = { ...known, fields: { ...known.fields, surname } };
        const next = known;
        setPeople((all) => ({ ...all, [next.id]: next }));
        now.current.person = next;
        await changePerson(next);
      }
      // Confirmed once, it counts as a normal detail of the customer.
      if (old?.unsure && old.key && known?.guessed?.includes(old.key)) {
        const { key } = old;
        const next = {
          ...known,
          guessed: known.guessed.filter((k) => k !== key),
        };
        setPeople((all) => ({ ...all, [next.id]: next }));
        now.current.person = next;
        await changePerson(next);
      }
      const next = now.current.rows.map((r): Row => {
        if (r.box.id !== id) return r;
        const row: Row = {
          ...r,
          unsure: false,
          how: "you",
          state: "waiting",
          ...part,
        };
        // Known at once, so what is typed next is kept for the customer.
        if (!rowValue(row, now.current.person))
          row.state = row.key ? "missing" : "unknown";
        return row;
      });
      now.current.rows = next;
      setRows(next);
      await fillSome(next, [id]);
    },
    [fillSome],
  );
  /** Details the operator gave. They are kept for the customer and written into every box. */
  const addDetails = useCallback(
    async (given: Record<string, string>) => {
      const who = now.current.person;
      if (!who || !Object.keys(given).length) return;
      const next = {
        ...who,
        fields: { ...who.fields, ...given },
        guessed: who.guessed?.filter((k) => !(k in given)),
      };
      setPeople((all) => ({ ...all, [who.id]: next }));
      now.current.person = next;
      await changePerson(next);
      const mine = (r: Row) => Boolean(r.key && r.key in given && canWrite(r));
      const list = now.current.rows.map((r) =>
        mine(r) ? { ...r, fixed: null, once: undefined, unsure: false } : r,
      );
      now.current.rows = list;
      await fillSome(
        list,
        list.filter(mine).map((r) => r.box.id),
        next,
      );
    },
    [fillSome],
  );
  const addDetail = useCallback(
    async (key: string, value: string) => {
      if (value.trim()) await addDetails({ [key]: value.trim() });
    },
    [addDetails],
  );
  /** Writes what the operator said, and says what happened to each value. */
  const write = useCallback(
    async (list: Spoken[]) => {
      if (!now.current.person)
        return say(
          "Choose a customer first.",
          "முதலில் வாடிக்கையாளரைத் தேர்வு செய்யவும்.",
        );
      // The autopilot finishes its page first, so two hands never write at once.
      for (
        let n = 0;
        n < 120 && stopper.current && now.current.busy !== "waiting";
        n++
      )
        await portal.pause(300, new AbortController().signal);
      const good = list.filter((s) => !s.wrong);
      const given = Object.fromEntries(
        good.flatMap((s) => (s.key ? [[s.key, s.value]] : [])),
      );
      await addDetails(given);
      for (const s of good)
        if (!s.key && s.row) await setRow(s.row.box.id, { once: s.value });
      const line = (s: Spoken, l: "en" | "ta") => {
        const name = s.key
          ? detailName(s.key, l)
          : (s.row?.box.mark.label ?? "");
        if (s.wrong) return `${name}: ${s.wrong[l]}.`;
        const shown =
          now.current.prefs.hide && s.key && isHidden(s.key)
            ? masked(s.value)
            : s.key === "date_of_birth"
              ? s.value.split("-").reverse().join("/")
              : s.value;
        const boxes = now.current.rows.filter((r) =>
          s.key ? r.key === s.key : r.box.id === s.row?.box.id,
        );
        const how = boxes.some((r) => r.state === "filled")
          ? l === "en"
            ? "filled"
            : "நிரப்பினேன்"
          : boxes.length
            ? l === "en"
              ? "the portal did not take it"
              : "போர்டல் ஏற்கவில்லை"
            : l === "en"
              ? "kept for the customer"
              : "வாடிக்கையாளர் விவரத்தில் சேர்த்தேன்";
        return `${name}: ${shown}, ${how}.`;
      };
      say(
        list.map((s) => line(s, "en")).join(" "),
        list.map((s) => line(s, "ta")).join(" "),
        good.length < list.length ? "bad" : "",
      );
    },
    [addDetails, say, setRow],
  );
  /** Writes one detail into the box the operator clicked last. */
  const putHere = useCallback(
    async (key: string) => {
      const tab = await openTab();
      const id = tab && (await portal.focused(tab).catch(() => null));
      const who = now.current.person;
      if (!tab || !id || !who || !(await mayFill(tab, who)))
        return say(
          "Click a box in the form first.",
          "முதலில் படிவத்தில் ஒரு கட்டத்தைச் சொடுக்கவும்.",
        );
      const row = now.current.rows.find((r) => r.box.id === id);
      if (row)
        return setRow(id, { key, part: null, fixed: null, once: undefined });
      await portal.fill(
        tab,
        [
          {
            id,
            value: rowValue({ key, fixed: null } as Row, who),
            part: null,
            file: null,
          },
        ],
        { typing: now.current.prefs.typing, wait: 3_000 },
      );
    },
    [openTab, say, setRow],
  );

  // Recording a job.
  const steps = useRef<Step[]>([]);
  const taped = useRef<number[]>([]);
  const record = useCallback(async () => {
    const tab = await openTab();
    if (!tab || !now.current.person) return;
    stopper.current?.abort();
    stopper.current = null;
    setBusy(null);
    steps.current = [];
    taped.current = [tab];
    await portal.turn(tab, "record", true);
    setRecording({ steps: [] });
  }, [openTab]);
  const stopRecording = useCallback(async () => {
    for (const t of taped.current) await portal.turn(t, "record", false);
    const made = steps.current;
    setRecording(null);
    return made;
  }, []);
  const picked = useRef<((m: Mark | null) => void) | null>(null);
  const touched = useRef<() => void>(() => undefined);
  const isRecording = Boolean(recording);
  useEffect(() => {
    const listen = (
      m: { to?: string; type?: string; step?: Recorded; mark?: Mark },
      sender: chrome.runtime.MessageSender,
    ) => {
      if (m?.to !== "panel") return;
      if (m.type === "fill" && !stopper.current) void fillAll();
      if (m.type === "touched") touched.current();
      if (m.type === "picked" && m.mark) picked.current?.(m.mark);
      const tab = sender.tab?.id;
      if (m.type === "recorded" && m.step && tab && now.current.person) {
        if (!taped.current.includes(tab)) return;
        steps.current = addStep(
          steps.current,
          m.step,
          taped.current.indexOf(tab),
          now.current.person,
        );
        setRecording({ steps: steps.current });
      }
    };
    chrome.runtime.onMessage.addListener(listen);
    return () => chrome.runtime.onMessage.removeListener(listen);
  }, [fillAll]);
  useEffect(() => {
    if (!isRecording) return;
    // Every new page of the portal has to be listened to again, also in a second tab.
    const updated = async (
      id: number,
      info: { status?: string },
      tab: chrome.tabs.Tab,
    ) => {
      if (!info.status || !tab.url || (await portal.needsLeave(tab.url)))
        return;
      if (!taped.current.includes(id)) {
        if (!tab.active) return;
        taped.current = [...taped.current, id];
      }
      await portal.turn(id, "record", true);
    };
    chrome.tabs.onUpdated.addListener(updated);
    return () => chrome.tabs.onUpdated.removeListener(updated);
  }, [isRecording]);

  // Running a job, for one customer or for several in a row.
  const paused = useRef(false);
  const answer = useRef<((yes: boolean) => void) | null>(null);
  const start = useCallback(
    async (
      job: Job,
      ids: string[],
      stepwise: boolean,
      tab?: number,
    ): Promise<string> => {
      const mine = begin();
      setResult(null);
      setBusy("filling");
      const opened = new Set<number>();
      const tabs = new Map<number, number>(tab ? [[0, tab]] : []);
      let current = job;
      let out = "done";
      paused.current = false;
      const place = (part: Partial<Run>) =>
        setRun((r) => (r ? { ...r, ...part } : r));
      for (let n = 0; n < ids.length && !mine.signal.aborted; n++) {
        const who = now.current.people[ids[n]];
        if (!who) continue;
        await choose(who.id);
        setRun({
          job: current,
          index: 0,
          note: "",
          who: who.fields.name ?? "",
          left: ids.length - n - 1,
          rows: [],
        });
        let step = 0;
        touched.current = () => {
          // A click on the portal means the operator wants to do something there.
          if (!answer.current && !picked.current) {
            paused.current = true;
            place({ note: "paused" });
          }
        };
        const ask = (kind: Run["note"]) => {
          place({ note: kind });
          return new Promise<boolean>((resolve) => {
            const end = (yes: boolean) => {
              answer.current = null;
              place({ note: "" });
              resolve(yes);
            };
            answer.current = end;
            mine.signal.addEventListener("abort", () => end(false), {
              once: true,
            });
          });
        };
        out = await runJob(
          current,
          who,
          now.current.prefs,
          {
            signal: mine.signal,
            at(index, kind, list) {
              step = index;
              if (kind !== "yours") setTurn(NO_TURN);
              place({ index, note: kind, rows: list ?? [] });
              setBusy(kind === "yours" ? "waiting" : "filling");
            },
            async gate() {
              if (paused.current) {
                await ask("paused");
                paused.current = false;
              } else if (stepwise) await ask("ask");
            },
            async ask(_, __, tab) {
              await portal.turn(tab, "pick", true);
              const mark = await new Promise<Mark | null>((resolve) => {
                picked.current = resolve;
                mine.signal.addEventListener("abort", () => resolve(null), {
                  once: true,
                });
              });
              picked.current = null;
              await portal.turn(tab, "pick", false);
              return mark;
            },
            check: () => ask("check"),
            wait: waiting(() => stopper.current === mine),
            learned(next) {
              current = next;
              void saveJobs(
                now.current.jobs.map((j) => (j.id === next.id ? next : j)),
              );
            },
          },
          0,
          tabs,
        ).catch(() => (mine.signal.aborted ? "stopped" : "lost"));
        tabs.forEach((t) => opened.add(t));
        await note(job.name, who.fields.name ?? "", out === "done");
        if (out !== "done") {
          place({ index: step });
          break;
        }
      }
      for (const t of opened) await portal.turn(t, "watch", false);
      touched.current = () => undefined;
      if (stopper.current === mine) {
        setRun(null);
        if (out === "done")
          say(
            "The job is finished. Check the result on the portal.",
            "பணி முடிந்தது. போர்டலில் முடிவைச் சரிபார்க்கவும்.",
          );
        if (out === "lost")
          say(
            "I could not find the next step on the portal.",
            "போர்டலில் அடுத்த படி கிடைக்கவில்லை.",
            "bad",
          );
        if (out === "check")
          say(
            "The portal shows something else in a box, so I stopped before submitting.",
            "ஒரு கட்டத்தில் வேறு மதிப்பு உள்ளது. சமர்ப்பிக்கும் முன் நிறுத்தினேன்.",
            "bad",
          );
        setTurn(NO_TURN);
        finish(mine);
      }
      return out;
    },
    [begin, choose, finish, note, saveJobs, say, waiting],
  );
  const pauseRun = useCallback(() => {
    paused.current = true;
    setRun((r) => r && { ...r, note: "paused" });
  }, []);
  const reply = useCallback((yes: boolean) => {
    if (answer.current) return answer.current(yes);
    // Resumed before the job reached the pause.
    paused.current = false;
    setRun((r) => r && { ...r, note: "" });
  }, []);
  const stop = useCallback(() => {
    stopper.current?.abort();
    stopper.current = null;
    setBusy(null);
    setRun(null);
    setTurn(NO_TURN);
  }, []);

  /** Saved customers whose name sounds like the words. */
  const named = useCallback((english: string, tamil = ""): Person[] => {
    const all = Object.values(now.current.people);
    const names = [english, tamil].filter((n) => n.trim());
    const good = all.filter((p) =>
      names.some((n) =>
        [p.fields.name, p.fields.name_ta].some((own) => {
          if (!own) return false;
          const why = compareNames(own, n);
          return !why || why === "initials" || why === "spelling";
        }),
      ),
    );
    return good.length
      ? good
      : all.filter((p) =>
          names.some((n) => plain(n).length > 2 && matchesText(p as never, n)),
        );
  }, []);

  const perform = useCallback(
    async (a: DeskAction): Promise<DeskSeen | null> => {
      switch (a.type) {
        case "choose_customer": {
          const found = named(a.name_english, a.name_tamil);
          if (found.length === 1) {
            await choose(found[0].id);
            now.current.person = found[0];
          }
          return {
            did: a.type,
            ok: found.length === 1,
            result: found.length
              ? found.length > 1
                ? "several_match"
                : "chosen"
              : "not_found",
          };
        }
        case "fill_form": {
          const out = await fillAll(now.current.person);
          return {
            did: a.type,
            ok: Boolean(out),
            result:
              out?.stop ?? (now.current.person ? "no_page" : "no_customer"),
            filled: out?.filled ?? 0,
            pages: out?.pages ?? 0,
            problems: out
              ? needs(out.rows)
                  .map((r) => r.box.mark.label.slice(0, 80))
                  .slice(0, 10)
              : [],
          };
        }
        case "check_form": {
          const { page: here, rows: list, person: who } = now.current;
          if (!here || !who)
            return { did: a.type, ok: false, result: "no_page" };
          const items = list
            .filter((r) => rowValue(r, who) && r.state !== "yours")
            .map((r) => ({
              id: r.box.id,
              value: rowValue(r, who),
              part: r.part,
              file: null,
            }));
          const states = new Map(
            (await portal.check(here.tab, items)).map((r) => [r.id, r.state]),
          );
          const next = list.map((r) => ({
            ...r,
            state: states.get(r.box.id) ?? r.state,
          }));
          setRows(next);
          const bad = next.filter((r) => r.state === "changed");
          return {
            did: a.type,
            ok: true,
            result: bad.length ? "differences" : "all_same",
            problems: bad
              .map((r) => r.box.mark.label.slice(0, 80))
              .slice(0, 10),
          };
        }
        case "submit_form": {
          const how = await submitNow();
          return { did: a.type, ok: how === "done", result: how };
        }
        case "run_job": {
          const job = now.current.jobs.find((j) => j.name === a.name);
          const who = now.current.person;
          if (!job || !who)
            return {
              did: a.type,
              ok: false,
              result: who ? "no_job" : "no_customer",
            };
          return {
            did: a.type,
            ok: true,
            result: await start(job, [who.id], false),
          };
        }
        case "set_detail": {
          const row =
            now.current.rows.find((r) => "box:" + r.box.id === a.key) ?? null;
          const one = tidy(row ? row.key : a.key, a.value);
          await write([{ row, ...one }]);
          return { did: a.type, ok: !one.wrong };
        }
        case "open_official_site": {
          const who = now.current.person;
          if (who)
            await openFor(who, {
              url: a.url,
              app: "",
              service: a.service,
              label: a.label,
            });
          else await chrome.tabs.create({ url: a.url });
          return null;
        }
      }
    },
    [choose, fillAll, named, start, submitNow, write],
  );

  /** One request in the operator's own words, worked on until a person is needed. */
  const ask = useCallback(
    async (text: string, aloud: boolean) => {
      hear(text);
      setAsking(true);
      const missed = () =>
        say(
          "I did not find that customer. Search for the name above.",
          "அந்த வாடிக்கையாளர் கிடைக்கவில்லை. மேலே பெயரைத் தேடவும்.",
        );
      try {
        // What only the operator may type is not even read here.
        if (PRIVATE_BOX.test(text) && !ASKS_TO_SUBMIT.test(text))
          return say(
            "Please type the CAPTCHA, OTP or password on the portal yourself.",
            "CAPTCHA, OTP, கடவுச்சொல்லை நீங்களே போர்டலில் எழுதவும்.",
          );
        const { money: owed } = now.current;
        const amounts = owed ? amountsIn(text) : [];
        for (const n of amounts.slice(0, 2)) await pay(n);
        if (amounts.length) return;
        if (owed && NOTHING.test(text)) return await pay(null);
        const wanted = now.current.result ? wantedRow(now.current.rows) : null;
        if (wanted?.unsure && YES.test(text))
          return await setRow(wanted.box.id, {});
        const values = spokenValues(text, now.current.rows);
        const answered =
          !values.length && wanted && canWrite(wanted)
            ? asAnswer(text, wanted)
            : null;
        if (answered) values.push(answered);
        if (values.length) return await write(values);
        if (!now.current.ai) {
          if (ASKS_TO_SUBMIT.test(text)) return void (await submitNow());
          // Without AI a name in the sentence is enough to start.
          const said = ` ${plain(text)} `;
          const job = now.current.jobs.find((j) =>
            said.includes(plain(j.name)),
          );
          const found = Object.values(now.current.people).filter((p) =>
            [p.fields.name, p.fields.name_ta].some(
              (n) =>
                n &&
                plain(n)
                  .split(" ")
                  .some((w) => w.length > 2 && said.includes(` ${w}`)),
            ),
          );
          if (found.length !== 1 && !now.current.person) return missed();
          if (!found.length && !job && !ASKS_TO_FILL.test(text))
            return say(
              "Without AI I understand “fill”, “submit”, a customer's name, or a value such as “mobile 9000000001”.",
              "AI இல்லாமல் “நிரப்பு”, “சமர்ப்பி”, வாடிக்கையாளர் பெயர், அல்லது “கைபேசி 9000000001” போன்றவை மட்டும் புரியும்.",
            );
          const who = found.length === 1 ? found[0] : now.current.person!;
          await choose(who.id);
          now.current.person = who;
          await (job ? start(job, [who.id], false) : fillAll(who));
          return;
        }
        const seen: DeskSeen[] = [];
        const safe = hideNumbers(text);
        for (let round = 0; round < 3; round++) {
          const {
            page: here,
            rows: list,
            person: who,
            jobs: known,
          } = now.current;
          const lacks = new Map(
            list
              .filter(
                (r) =>
                  r.state === "missing" && r.key && !r.key.startsWith("file:"),
              )
              .map((r) => [r.key!, detailName(r.key!, "en").slice(0, 120)]),
          );
          const out = await api.desk({
            text: safe.text,
            lang,
            state: now.current.state,
            form_open: Boolean(here?.boxes.length),
            form_title: here?.title.slice(0, 120) ?? "",
            customer_chosen: Boolean(who),
            jobs: known.map((j) => j.name.slice(0, 80)).slice(0, 30),
            missing_details: [...lacks]
              .slice(0, 30)
              .map(([key, name]) => ({ key, name })),
            can_write: list
              .filter(canWrite)
              .slice(0, 60)
              .map((r) => ({
                key: "box:" + r.box.id.slice(0, 70),
                name: (r.box.mark.label || r.box.mark.hint).slice(0, 120),
              })),
            seen: seen.slice(-10),
          });
          const reply = safe.back(out.reply);
          if (reply) say(reply, reply);
          let failed = false;
          let moved = false;
          for (const a of out.actions) {
            const did = await perform(
              a.type === "set_detail" ? { ...a, value: safe.back(a.value) } : a,
            );
            if (!did) continue;
            moved = true;
            seen.push(did);
            if (!did.ok && a.type === "choose_customer") {
              failed = true;
              if (did.result === "not_found") missed();
              else
                say(
                  "Several customers have that name. Choose one above.",
                  "அந்தப் பெயரில் பலர் உள்ளனர். மேலே ஒருவரைத் தேர்வு செய்யவும்.",
                );
              break;
            }
          }
          if (failed || !moved) {
            if (out.reply && aloud && !failed)
              void api
                .say(out.reply, lang)
                .then((b) => new Audio(URL.createObjectURL(b)).play())
                .catch(() => undefined);
            break;
          }
        }
      } catch (e) {
        const code = errorCode(e);
        say(ERROR[code].en, ERROR[code].ta, "bad");
      } finally {
        setAsking(false);
      }
    },
    [
      choose,
      fillAll,
      hear,
      lang,
      pay,
      perform,
      say,
      setRow,
      start,
      submitNow,
      write,
    ],
  );
  /** A pressed answer to the question about one box. */
  const answerBox = useCallback(
    async (row: Row, value: string) => {
      hear(value);
      // A list of the portal has its own words. Anything else belongs to the customer.
      if (row.state === "missing" && row.key && !row.box.options.length)
        await addDetails({ [row.key]: value });
      else await setRow(row.box.id, { once: value });
    },
    [addDetails, hear, setRow],
  );

  /** Someone else is at the counter: nothing may go on for the last customer. */
  const pick = useCallback(
    async (id: string) => {
      stop();
      setResult(null);
      setTalk([]);
      setNews(null);
      setMoney(null);
      await choose(id);
    },
    [choose, stop],
  );

  const sorted = useMemo(
    () => Object.values(people).sort((a, b) => b.at - a.at),
    [people],
  );
  return {
    ready,
    link,
    lang,
    L,
    ai,
    people: sorted,
    person,
    pick,
    prefs,
    change,
    forms,
    jobs,
    saveJobs,
    done,
    page,
    rows,
    busy,
    result,
    leave,
    talk,
    say,
    hear,
    news,
    dropNews: () => setNews(null),
    money,
    pay: (n: number | null, words?: Both) => {
      hear(words?.en ?? `₹${n}`, words?.ta);
      return pay(n);
    },
    answerBox,
    checkSelection: (row: Row) =>
      fillSome(now.current.rows, [row.box.id], now.current.person, true),
    /** Options of a list that are written nearly like the customer's detail. */
    closeTo: (row: Row) =>
      closest(row.box.options, rowValue({ ...row, once: undefined }, person)),
    asking,
    /** The box the panel asks about now. */
    wanted:
      person && result && (!busy || busy === "waiting")
        ? wantedRow(rows)
        : null,
    ask,
    fillAll,
    setRow,
    addDetail,
    putHere,
    stop,
    peek,
    recording,
    record,
    stopRecording,
    run,
    turn,
    submitNow,
    hold: () => (control.current.hold = true),
    start,
    pauseRun,
    reply,
    removeForm: (id: string) =>
      save({ forms: forms.filter((f) => f.id !== id) }),
    allow: async () => {
      if (leave) await chrome.permissions.request({ origins: [leave] });
      await peek();
    },
    openApp: () =>
      chrome.tabs.create({
        url: (link?.origin ?? "https://sevaidesk-ai.vercel.app") + "/customers",
      }),
    showBox: (id: string) =>
      page &&
      portal
        .show(page.tab, id, rows.find((r) => r.box.id === id)?.box.mark)
        .catch(() => undefined),
  };
}
export type Desk = ReturnType<typeof useDesk>;
