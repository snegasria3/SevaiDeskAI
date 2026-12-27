import { flushSync } from "react-dom";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  api,
  ApiError,
  listenUsed,
  type AgentAction,
  type AgentEvent,
  type FileFacts,
  type Used,
} from "./api";
import { compareNames, findConflicts } from "./compare";
import { kb } from "./export";
import { FileProblem } from "./image";
import {
  forgetPictures,
  pageForLooking,
  pageForReading,
  prepare,
  readUpload,
  shapeOf,
  showClean,
  suggest,
  type PrepareOptions,
} from "./prepare";
import { useAccount, useIdle } from "./useAccount";
import * as vault from "./vault";
import type {
  AiMode,
  Answer,
  Doc,
  Evaluation,
  Fields,
  Output,
  PageShape,
  Service,
  ServiceSummary,
} from "./types";
import { ERROR, KIND } from "./words";

export function errorCode(error: unknown): string {
  if (error instanceof ApiError || error instanceof FileProblem)
    return error.code in ERROR ? error.code : "server";
  return "server";
}

/** Address bar routing without a library. Paths never contain personal data. */
export function useRoute() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener("popstate", update);
    return () => removeEventListener("popstate", update);
  }, []);
  return path;
}

export function go(path: string) {
  if (path !== location.pathname) history.pushState(null, "", path);
  const show = () => {
    dispatchEvent(new PopStateEvent("popstate"));
    scrollTo(0, 0);
  };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !("startViewTransition" in document)) return show();
  const change = document.startViewTransition(() => flushSync(show));
  // A quicker second click skips the first animation. That is not an error.
  for (const p of [change.ready, change.finished, change.updateCallbackDone])
    p.catch(() => undefined);
}

export type CaseStep = "list" | "files" | "check" | "download";

/** One line in the agent's record of work. */
export interface Step {
  id: string;
  tool: string;
  status: "running" | "done" | "failed";
  text?: string;
  docId?: string;
  ms?: number;
}
export interface Run {
  id: string;
  at: number;
  steps: Step[];
  calls: Used[];
  state: "working" | "waiting" | "done" | "stopped" | "failed";
  ms: number;
}
export type Message =
  | { who: "you"; text: string; docs?: string[] }
  | { who: "ai"; text: string }
  | { who: "action"; text: string; ok?: boolean }
  | { who: "run"; run: string }
  | { who: "consent"; count: number; state: "ask" | "yes" | "no" }
  | { who: "differences" }
  | { who: "package" }
  | { who: "note"; text: string; language: string };

export interface CaseSummary {
  id: string;
  at: number;
  label_en: string;
  label_ta: string;
  papers: number;
  done: number;
  total: number;
  person: string;
}
interface Observation {
  did: "read_documents" | "prepare_file" | "files_added";
  file_id?: string;
  requirement_id?: string;
  ok: boolean;
  problem?: string;
}

const bytesOfJson = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

interface Job {
  service: Service | null;
  answers: Record<string, Answer>;
  docs: Doc[];
  outputs: Record<string, Output>;
  options: Record<string, PrepareOptions>;
  errors: Record<string, string>;
  done: string[];
  resolved: string[];
  /** How likely the judge model finds two written names to be one person, by difference id. */
  hints: Record<string, number>;
  /** The customer agreed to reading by AI. null means nobody has asked yet. */
  consent: boolean | null;
}

const EMPTY: Job = {
  service: null,
  answers: {},
  docs: [],
  outputs: {},
  options: {},
  errors: {},
  done: [],
  resolved: [],
  hints: {},
  consent: null,
};

function facts(outputs: Record<string, Output>, docs: Doc[]): FileFacts[] {
  return Object.values(outputs).map((o) => ({
    requirement_id: o.requirementId,
    mime: o.mime,
    bytes: o.blob.size,
    width: o.width,
    height: o.height,
    pages: o.pages,
    quality_ok:
      !o.notes.includes("strip_empty") &&
      docs
        .filter((d) => o.docIds.includes(d.id))
        .every((d) => !d.quality?.warnings.length || d.quality.accepted),
  }));
}

function useWorkspaceValue() {
  const account = useAccount();
  const { session, settings } = account;
  const { lang } = settings;
  const setLang = useCallback(
    (to: "ta" | "en") => account.change({ lang: to }),
    [account.change], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [ai, setAi] = useState<AiMode>("off");
  const [catalogue, setCatalogue] = useState<ServiceSummary[]>([]);
  const [categories, setCategories] = useState<
    { id: string; label_en: string; label_ta: string }[]
  >([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [job, setJobState] = useState<Job>(EMPTY);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [saved, setSaved] = useState<"off" | "saving" | "saved" | "failed">(
    "off",
  );
  const caseId = useRef<string>(crypto.randomUUID());
  const stopper = useRef<AbortController | null>(null);
  const answerConsent = useRef<((yes: boolean) => void) | null>(null);
  const [thinking, setThinking] = useState(false);
  const [preparing, setPreparing] = useState<string[]>([]);
  const [askClear, setAskClear] = useState(false);
  const [caseStep, setCaseStep] = useState<CaseStep>("list");
  /** On a phone only one side fits, so this says which. */
  const [pane, setPane] = useState<"agent" | "case">("case");
  const [toolTarget, setToolTarget] = useState<number | null>(null);
  /** Files dropped on the home page, waiting for the fixer to open. */
  const [incoming, setIncoming] = useState<File[]>([]);
  const voiceOn = settings.speak;
  const setVoiceOn = (speak: boolean) => account.change({ speak });
  const [voice, setVoice] = useState<"quiet" | "loading" | "speaking">("quiet");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const sound = useRef<{ audio: HTMLAudioElement; url: string } | null>(null);
  const turn = useRef(0);

  // The ref always holds the newest job, so slow file work never writes over newer edits.
  const latest = useRef(job);
  const run = useRef(0);
  const nextId = useRef(1);
  const setJob = useCallback((change: (j: Job) => Job) => {
    latest.current = change(latest.current);
    setJobState(latest.current);
  }, []);

  const L = useCallback(
    (en: string, ta: string) => (lang === "ta" ? ta : en),
    [lang],
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const hush = useCallback(() => {
    turn.current++;
    if (sound.current) {
      sound.current.audio.pause();
      URL.revokeObjectURL(sound.current.url);
      sound.current = null;
    }
    setVoice("quiet");
  }, []);
  useEffect(() => hush, [hush, lang]);

  /** Speaks a reply in the language of the screen. A newer reply replaces an older one. */
  const say = useCallback(
    async (text: string) => {
      hush();
      const mine = turn.current;
      setVoice("loading");
      setVoiceError(null);
      try {
        const url = URL.createObjectURL(await api.say(text, lang));
        if (mine !== turn.current) return URL.revokeObjectURL(url);
        const audio = new Audio(url);
        sound.current = { audio, url };
        audio.onended = audio.onerror = () => {
          if (mine === turn.current) hush();
        };
        await audio.play();
        if (mine === turn.current) setVoice("speaking");
      } catch (error) {
        if (mine !== turn.current) return;
        hush();
        // The browser may refuse sound until the page is clicked. The replay button still works.
        if (!(error instanceof DOMException)) setVoiceError(errorCode(error));
      }
    },
    [hush, lang],
  );

  const refreshAi = useCallback(async () => {
    const mode = await api.health().then(
      (h) => h.ai,
      () => "off" as const,
    );
    setAi(mode);
    return mode;
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const list = await api.services();
      setCatalogue(list.services);
      setCategories(list.categories);
      await refreshAi();
    } catch (error) {
      setLoadError(errorCode(error));
    }
  }, [refreshAi]);
  useEffect(() => void load(), [load]);

  const conflicts = useMemo(() => findConflicts(job.docs), [job.docs]);
  const openConflicts = conflicts.filter((c) => !job.resolved.includes(c.id));
  const openCount = openConflicts.length;

  const jobFacts = useMemo(
    () =>
      job.service && {
        service_id: job.service.id,
        answers: job.answers,
        files: facts(job.outputs, job.docs),
        done: job.done,
      },
    [job.service, job.answers, job.outputs, job.docs, job.done],
  );
  const [retry, setRetry] = useState(0);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  useEffect(() => {
    if (!jobFacts) {
      setEvaluation(null);
      return;
    }
    const stop = new AbortController();
    api.evaluate({ ...jobFacts, open_conflicts: openCount }, stop.signal).then(
      (e) => {
        setEvaluation(e);
        setEvaluationError(null);
      },
      (error) => {
        if (!stop.signal.aborted) setEvaluationError(errorCode(error));
      },
    );
    return () => stop.abort();
  }, [jobFacts, openCount, retry]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current.docs.length) e.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);

  const clear = useCallback(() => {
    run.current++;
    stopper.current?.abort();
    answerConsent.current?.(false);
    caseId.current = crypto.randomUUID();
    setRuns([]);
    setSaved("off");
    Object.values(latest.current.outputs).forEach((o) =>
      URL.revokeObjectURL(o.url),
    );
    setJob(() => EMPTY);
    setMessages([]);
    setPreparing([]);
    setEvaluation(null);
    setThinking(false);
    setAskClear(false);
    setCaseStep("list");
    setPane("case");
    setToolTarget(null);
    setIncoming([]);
    forgetPictures();
    hush();
  }, [hush, setJob]);

  const openService = useCallback(
    async (id: string) => {
      if (latest.current.service?.id === id) return go("/prepare");
      if (latest.current.service && latest.current.docs.length) {
        setAskClear(true);
        return;
      }
      const current = run.current;
      const service = await api.service(id);
      if (current !== run.current) return;
      // Papers added before a service was chosen stay, and find their place now.
      setJob((j) => ({ ...EMPTY, service, docs: j.docs, consent: j.consent }));
      go("/prepare");
      await placeAll.current();
    },
    [setJob],
  );
  const placeAll = useRef<() => Promise<void>>(async () => undefined);

  const setAnswer = useCallback(
    (id: string, value: Answer | undefined) =>
      setJob((j) => {
        const answers = { ...j.answers };
        if (value === undefined) delete answers[id];
        else answers[id] = value;
        return { ...j, answers };
      }),
    [setJob],
  );

  /** Rebuilds the prepared copy for one requirement from its assigned originals. */
  const rebuild = useCallback(
    async (requirementId: string): Promise<Output | null> => {
      const current = run.current;
      const { service, docs, options } = latest.current;
      const requirement = service?.requirements.find(
        (r) => r.id === requirementId,
      );
      const mine = docs.filter((d) => d.requirementId === requirementId);
      const settings = options[requirementId];
      const old = latest.current.outputs[requirementId];
      const store = (output: Output | null, error: string | null) =>
        setJob((j) => {
          const outputs = { ...j.outputs };
          const errors = { ...j.errors };
          delete outputs[requirementId];
          delete errors[requirementId];
          if (output) outputs[requirementId] = output;
          if (error) errors[requirementId] = error;
          return { ...j, outputs, errors };
        });
      if (!requirement || !mine.length) {
        store(null, null);
        if (old) URL.revokeObjectURL(old.url);
        return null;
      }
      setPreparing((p) => [...p, requirementId]);
      try {
        const made = await prepare(requirement, mine, settings);
        const now = latest.current;
        const same =
          current === run.current &&
          now.options[requirementId] === settings &&
          now.docs
            .filter((d) => d.requirementId === requirementId)
            .map((d) => d.id)
            .join() === mine.map((d) => d.id).join();
        if (!same) return null;
        const output = {
          ...made,
          requirementId,
          docIds: mine.map((d) => d.id),
          url: URL.createObjectURL(made.blob),
        };
        store(output, null);
        if (old) URL.revokeObjectURL(old.url);
        return output;
      } catch (error) {
        if (current === run.current) store(null, errorCode(error));
        return null;
      } finally {
        setPreparing((p) => {
          const i = p.indexOf(requirementId);
          return i < 0 ? p : p.toSpliced(i, 1);
        });
      }
    },
    [setJob],
  );

  /** Adds originals one at a time. Returns the error code of each file that failed. */
  const addFiles = useCallback(
    async (files: File[], requirementId?: string) => {
      const current = run.current;
      const failed: { name: string; code: string }[] = [];
      for (const file of files) {
        const wanted = latest.current.service?.requirements ?? [];
        if (latest.current.docs.length >= 30) {
          failed.push({ name: file.name, code: "size" });
          continue;
        }
        try {
          const doc = await readUpload("f" + nextId.current++, file, wanted);
          if (current !== run.current) return failed;
          if (requirementId) {
            doc.requirementId = requirementId;
            doc.suggested = false;
            doc.role =
              wanted.find((r) => r.id === requirementId)?.subject_role ??
              "applicant";
          }
          // A new photo or signature takes the place of the old one. Documents gain a page.
          const single =
            requirementId &&
            wanted.find((r) => r.id === requirementId)?.media !== "document";
          setJob((j) => ({
            ...j,
            docs: [
              ...j.docs.filter(
                (d) => !single || d.requirementId !== requirementId,
              ),
              doc,
            ],
          }));
          if (doc.requirementId) await rebuild(doc.requirementId);
        } catch (error) {
          failed.push({ name: file.name, code: errorCode(error) });
        }
      }
      return failed;
    },
    [rebuild, setJob],
  );

  const patchDoc = useCallback(
    (id: string, patch: Partial<Doc>) =>
      setJob((j) => ({
        ...j,
        docs: j.docs.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      })),
    [setJob],
  );

  const assign = useCallback(
    async (docId: string, requirementId: string | null) => {
      const before = latest.current.docs.find(
        (d) => d.id === docId,
      )?.requirementId;
      const role = latest.current.service?.requirements.find(
        (r) => r.id === requirementId,
      )?.subject_role;
      patchDoc(docId, {
        requirementId,
        suggested: false,
        ...(role ? { role } : {}),
      });
      if (before && before !== requirementId) await rebuild(before);
      return requirementId ? rebuild(requirementId) : null;
    },
    [patchDoc, rebuild],
  );

  const removeDoc = useCallback(
    async (id: string) => {
      const requirement = latest.current.docs.find(
        (d) => d.id === id,
      )?.requirementId;
      setJob((j) => ({ ...j, docs: j.docs.filter((d) => d.id !== id) }));
      if (requirement) await rebuild(requirement);
    },
    [rebuild, setJob],
  );

  const adjust = useCallback(
    (requirementId: string, options: PrepareOptions) => {
      setJob((j) => ({
        ...j,
        options: {
          ...j.options,
          [requirementId]: { ...j.options[requirementId], ...options },
        },
      }));
      return rebuild(requirementId);
    },
    [rebuild, setJob],
  );

  const toggleDone = useCallback(
    (id: string) =>
      setJob((j) => ({
        ...j,
        done: j.done.includes(id)
          ? j.done.filter((x) => x !== id)
          : [...j.done, id],
      })),
    [setJob],
  );

  const resolve = useCallback(
    (id: string, yes: boolean) =>
      setJob((j) => ({
        ...j,
        resolved: yes
          ? [...new Set([...j.resolved, id])]
          : j.resolved.filter((x) => x !== id),
      })),
    [setJob],
  );

  /** The page was moved by hand, so every copy made from it is made again. */
  const reshape = useCallback(
    async (docId: string, page: PageShape) => {
      patchDoc(docId, { page });
      const doc = latest.current.docs.find((d) => d.id === docId);
      if (!doc) return;
      patchDoc(docId, await showClean(doc));
      if (doc.requirementId) await rebuild(doc.requirementId);
    },
    [patchDoc, rebuild],
  );

  const editRun = useCallback(
    (id: string, change: (r: Run) => Run) =>
      setRuns((all) => all.map((r) => (r.id === id ? change(r) : r))),
    [],
  );
  const step = useCallback(
    (runId: string, s: Step) =>
      editRun(runId, (r) => ({
        ...r,
        steps: r.steps.some((x) => x.id === s.id)
          ? r.steps.map((x) => (x.id === s.id ? { ...x, ...s } : x))
          : [...r.steps, s],
      })),
    [editRun],
  );
  const spent = useRef(0);
  const working = useRef<string | null>(null);
  useEffect(
    () =>
      listenUsed((used) => {
        spent.current += used.reduce((n, u) => n + u.inr, 0);
        const id = working.current;
        if (id) editRun(id, (r) => ({ ...r, calls: [...r.calls, ...used] }));
      }),
    [editRun],
  );
  useEffect(() => {
    if (!runs.length) spent.current = 0;
  }, [runs.length]);

  /** Puts papers with a known kind into the matching requirement, if it is still free. */
  const place = useCallback(
    async (docId: string) => {
      const { service, docs } = latest.current;
      const doc = docs.find((d) => d.id === docId);
      if (!service || !doc) return;
      if (doc.requirementId && !doc.suggested) return;
      const wanted = service.requirements;
      const id =
        (doc.kind && suggest(doc.kind.replaceAll("_", " "), wanted)) ||
        suggest(doc.name, wanted);
      if (!id) return;
      if (id !== doc.requirementId) {
        if (docs.some((d) => d.id !== docId && d.requirementId === id)) return;
        const before = doc.requirementId;
        patchDoc(docId, {
          requirementId: id,
          suggested: true,
          role: wanted.find((r) => r.id === id)!.subject_role,
        });
        if (before) await rebuild(before);
      }
      await rebuild(id);
    },
    [patchDoc, rebuild],
  );
  useEffect(() => {
    placeAll.current = async () => {
      for (const d of latest.current.docs) await place(d.id);
    };
  }, [place]);

  /** One paper: find it in the photo, straighten it, say what it is, read it twice. */
  const readOne = useCallback(
    async (id: string, signal: AbortSignal): Promise<Observation> => {
      const current = run.current;
      const doc = () => latest.current.docs.find((d) => d.id === id);
      const gone = () => signal.aborted || current !== run.current || !doc();
      const seen: Observation = {
        did: "read_documents",
        file_id: id,
        ok: true,
      };
      try {
        patchDoc(id, { stage: "looking", problem: null });
        const eye = await api.look(await pageForLooking(doc()!), signal);
        if (gone()) return { ...seen, ok: false, problem: "stopped" };
        const byHand = doc()!.page?.by === "you";
        const page = byHand ? doc()!.page : await shapeOf(doc()!, eye);
        const fromEye: Fields = Object.fromEntries(
          Object.entries(eye.fields).filter(([, v]) => v),
        );
        const typed = ["typed", "pdf_text"].includes(doc()!.fieldSource);
        patchDoc(id, {
          page,
          kind: eye.kind,
          legible: eye.legible,
          cutOff: eye.cut_off,
          readings: { eye: fromEye },
          ...(typed ? {} : { fields: fromEye, fieldSource: "sarvam" as const }),
        });
        patchDoc(id, await showClean(doc()!));
        const picture = ["photo", "signature"].includes(eye.kind);
        if (!picture && account.latest.current.reading === "careful") {
          patchDoc(id, { stage: "reading" });
          try {
            const reader = await api.extract(
              await pageForReading(doc()!),
              signal,
            );
            if (gone()) return { ...seen, ok: false, problem: "stopped" };
            patchDoc(id, {
              readings: { eye: fromEye, reader },
              ...(typed ? {} : { fields: { ...fromEye, ...reader } }),
            });
          } catch (error) {
            if (signal.aborted) throw error;
            // The first reading still stands. The screen says that only one model read it.
            patchDoc(id, { problem: errorCode(error) });
          }
        }
        patchDoc(id, { stage: "read" });
        await place(id);
        return eye.legible ? seen : { ...seen, problem: "not_legible" };
      } catch (error) {
        const code = signal.aborted ? "stopped" : errorCode(error);
        patchDoc(id, {
          stage: "failed",
          problem: code === "stopped" ? null : code,
        });
        return { ...seen, ok: false, problem: code };
      }
    },
    [account.latest, patchDoc, place],
  );

  /** Asks the judge model about names that differ in spelling or script. Advice only. */
  const judge = useCallback(async () => {
    const pairs = findConflicts(latest.current.docs)
      .filter(
        (c) =>
          c.field !== "date_of_birth" &&
          c.reason !== "two_readings" &&
          !(c.id in latest.current.hints) &&
          c.id.length <= 400 &&
          compareNames(c.items[0].value, c.items[1].value),
      )
      .slice(0, 12)
      .map((c) => ({ id: c.id, a: c.items[0].value, b: c.items[1].value }));
    if (!pairs.length) return;
    try {
      const { same } = await api.judge(pairs);
      setJob((j) => ({ ...j, hints: { ...j.hints, ...same } }));
    } catch {
      // Without the hint the operator still sees both names.
    }
  }, [setJob]);

  const allowed = useCallback(
    async (count: number): Promise<boolean> => {
      if (account.latest.current.autoRead) return true;
      if (latest.current.consent !== null) return latest.current.consent;
      setMessages((m) => [...m, { who: "consent", count, state: "ask" }]);
      setPane("agent");
      const yes = await new Promise<boolean>((done) => {
        answerConsent.current = done;
      });
      answerConsent.current = null;
      setMessages((m) =>
        m.map((x) =>
          x.who === "consent" && x.state === "ask"
            ? { ...x, state: yes ? "yes" : "no" }
            : x,
        ),
      );
      setJob((j) => ({ ...j, consent: yes }));
      return yes;
    },
    [account.latest, setJob],
  );

  const readDocs = useCallback(
    async (
      ids: string[],
      runId: string,
      signal: AbortSignal,
    ): Promise<Observation[]> => {
      const refused = (problem: string) =>
        ids.map((file_id) => ({
          did: "read_documents" as const,
          file_id,
          ok: false,
          problem,
        }));
      editRun(runId, (r) => ({ ...r, state: "waiting" }));
      const yes = await allowed(ids.length);
      editRun(runId, (r) => ({ ...r, state: "working" }));
      if (signal.aborted) return refused("stopped");
      if (!yes) return refused("no_consent");
      const out: Observation[] = [];
      const queue = [...ids];
      const worker = async () => {
        for (let id = queue.shift(); id; id = queue.shift()) {
          const started = performance.now();
          step(runId, {
            id: "read-" + id,
            tool: "read_documents",
            status: "running",
            docId: id,
          });
          const seen = await readOne(id, signal);
          out.push(seen);
          step(runId, {
            id: "read-" + id,
            tool: "read_documents",
            status: seen.ok ? "done" : "failed",
            docId: id,
            ms: Math.round(performance.now() - started),
          });
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (!signal.aborted) await judge();
      return out;
    },
    [allowed, editRun, judge, readOne, step],
  );

  /** Carries out what the agent asked for and reports the measured result. */
  const perform = useCallback(
    async (
      action: AgentAction,
      runId: string,
      signal: AbortSignal,
    ): Promise<Observation[]> => {
      const line = (id: string, text: string, ok = true) =>
        step(runId, {
          id,
          tool: action.type,
          status: ok ? "done" : "failed",
          text,
        });
      const key = crypto.randomUUID();
      const name = (id: string) => {
        const r = latest.current.service?.requirements.find((x) => x.id === id);
        return r ? L(r.label_en, r.label_ta) : id;
      };
      switch (action.type) {
        case "open_service": {
          await openService(action.service_id);
          const s = latest.current.service;
          if (s?.id === action.service_id)
            line(key, L(`Opened ${s.label_en}`, `${s.label_ta} திறக்கப்பட்டது`));
          return [];
        }
        case "set_answer": {
          const q = latest.current.service?.questions.find(
            (x) => x.id === action.question_id,
          );
          if (!q || action.question_id in latest.current.answers) return [];
          setAnswer(action.question_id, action.value);
          const option = q.options.find((o) => o.value === action.value);
          const value = option
            ? L(option.en, option.ta)
            : action.value
              ? L("Yes", "ஆம்")
              : L("No", "இல்லை");
          line(key, `${L(q.label_en, q.label_ta)} ${value}`);
          return [];
        }
        case "prepare_file": {
          const out = await assign(action.file_id, action.requirement_id);
          const problem =
            latest.current.errors[action.requirement_id] ?? "server";
          line(
            key,
            out
              ? `${name(action.requirement_id)}: ${kb(out.blob.size)}${out.width ? `, ${out.width}×${out.height} px` : ""}`
              : `${name(action.requirement_id)}: ${ERROR[problem][lang]}`,
            Boolean(out),
          );
          return [
            {
              did: "prepare_file",
              file_id: action.file_id,
              requirement_id: action.requirement_id,
              ok: Boolean(out),
              ...(out ? {} : { problem }),
            },
          ];
        }
        case "read_documents":
          return readDocs(action.file_ids, runId, signal);
        case "build_package":
          setMessages((m) => [
            ...m.filter((x) => x.who !== "package"),
            { who: "package" },
          ]);
          return [];
        case "customer_note": {
          const facts_ = factsNow();
          if (!facts_) return [];
          const note = await api.note(facts_, action.language);
          setMessages((m) => [
            ...m,
            { who: "note", text: note.text, language: action.language },
          ]);
          return [];
        }
        case "open_tool":
          setToolTarget(action.target_kb);
          go("/tools/" + action.tool);
          line(key, L("Opened the tool", "கருவி திறக்கப்பட்டது"));
          return [];
        case "confirm_clear":
          setAskClear(true);
          return [];
      }
    },
    [L, assign, lang, openService, readDocs, setAnswer, step],
  );

  const kindName = useCallback(
    (kind: string | null) =>
      kind && kind !== "other"
        ? (KIND[kind]?.[lang] ?? kind)
        : L("Paper", "ஆவணம்"),
    [L, lang],
  );
  const openNow = () =>
    findConflicts(latest.current.docs).some(
      (c) => !latest.current.resolved.includes(c.id),
    );
  function factsNow() {
    const j = latest.current;
    return (
      j.service && {
        service_id: j.service.id,
        answers: j.answers,
        files: facts(j.outputs, j.docs),
        done: j.done,
      }
    );
  }

  /**
   * One goal, worked on until it is done or needs the operator. The agent plans on the server,
   * the browser does the file work, and what happened goes back to the agent.
   */
  const ask = useCallback(
    async (text: string, files: File[] = []): Promise<string | null> => {
      const current = run.current;
      const alive = () => current === run.current;
      hush();
      setThinking(true);
      setPane("agent");
      const id = crypto.randomUUID();
      const stop = new AbortController();
      stopper.current = stop;
      const started = performance.now();
      const finish = (state: Run["state"]) =>
        editRun(id, (r) => ({
          ...r,
          state,
          ms: Math.round(performance.now() - started),
          steps: r.steps.map((s) =>
            s.status === "running" ? { ...s, status: "failed" } : s,
          ),
        }));
      const previous =
        messages.findLast((m) => m.who === "ai")?.text.slice(0, 900) ?? "";
      try {
        const before = new Set(latest.current.docs.map((d) => d.id));
        if (!files.length) setMessages((m) => [...m, { who: "you", text }]);
        const failed = files.length ? await addFiles(files) : [];
        if (!alive()) return null;
        const added = latest.current.docs.filter((d) => !before.has(d.id));
        if (files.length)
          setMessages((m) => [
            ...m,
            { who: "you", text, docs: added.map((d) => d.id) },
            ...failed.map((f) => ({
              who: "action" as const,
              ok: false,
              text: `${f.name}: ${ERROR[f.code][lang]}`,
            })),
          ]);
        if (files.length && !added.length) return null;
        setRuns((r) => [
          ...r,
          { id, at: Date.now(), steps: [], calls: [], state: "working", ms: 0 },
        ]);
        setMessages((m) => [...m, { who: "run", run: id }]);
        working.current = id;
        let seen: Observation[] = [];
        const unread = added.filter((d) => d.stage !== "read");
        if (unread.length)
          seen = await readDocs(
            unread.map((d) => d.id),
            id,
            stop.signal,
          );
        else if (added.length)
          seen = added.map((d) => ({
            did: "files_added",
            file_id: d.id,
            ok: true,
          }));
        let reply = "";
        for (let round = 0; round < 4; round++) {
          if (!alive()) return null;
          if (stop.signal.aborted) break;
          if (spent.current >= account.latest.current.caseLimit)
            throw new ApiError("case_limit");
          const j = latest.current;
          const open = findConflicts(j.docs).filter(
            (c) => !j.resolved.includes(c.id),
          );
          const result = await api.agent(
            {
              text,
              lang,
              model: account.latest.current.agentModel,
              service_id: j.service?.id ?? null,
              answers: j.answers,
              done: j.done,
              uploads: j.docs.map((d) => ({
                id: d.id,
                mime: d.mime,
                bytes: d.file.size,
                requirement_id: d.requirementId,
                kind: d.kind,
                role: d.requirementId ? d.role : null,
                read: d.stage === "read",
                legible: d.legible,
              })),
              files: facts(j.outputs, j.docs),
              open_conflicts: open.length,
              mismatches: open.slice(0, 40).map((c) => ({
                field: c.field,
                role: c.role,
                reason: c.reason,
                file_ids: [...new Set(c.items.map((i) => i.docId))],
                same_person: j.hints[c.id] ?? null,
              })),
              observations: seen.slice(0, 40),
              previous_reply: previous,
            },
            (e: AgentEvent) => {
              if (!alive()) return;
              if (e.type === "model") {
                spent.current += e.inr;
                const { op, model, ms, inr } = e;
                editRun(id, (r) => ({
                  ...r,
                  calls: [...r.calls, { op, model, ms, inr }],
                }));
              } else if (
                e.type === "tool" &&
                // These show what the browser did instead, once it is done.
                !["read_documents", "prepare_file", "open_service"].includes(
                  e.tool,
                ) &&
                e.tool !== "set_answer"
              )
                step(id, {
                  id: `${round}-${e.id}`,
                  tool: e.tool,
                  status: e.status,
                  ms: e.ms,
                });
            },
            stop.signal,
          );
          // An internal file id means nothing to the operator, so it becomes the paper's name.
          reply = result.reply.replace(/\bf\d+\b/g, (fileId) =>
            kindName(
              latest.current.docs.find((d) => d.id === fileId)?.kind ?? null,
            ),
          );
          seen = [];
          for (const action of result.actions) {
            if (!alive()) return null;
            seen.push(...(await perform(action, id, stop.signal)));
          }
          if (!seen.length) break;
        }
        if (!alive()) return null;
        if (stop.signal.aborted) {
          finish("stopped");
          return null;
        }
        finish("done");
        // Shown by the app itself, whatever the model chose to say.
        if (added.length && openNow())
          setMessages((m) => [
            ...m.filter((x) => x.who !== "differences"),
            { who: "differences" },
          ]);
        if (reply) {
          setMessages((m) => [...m, { who: "ai", text: reply }]);
          if (account.latest.current.speak) void say(reply);
        }
        return null;
      } catch (error) {
        if (!alive()) return null;
        if (stop.signal.aborted) {
          finish("stopped");
          return null;
        }
        const code = errorCode(error);
        finish("failed");
        setMessages((m) => [
          ...m,
          { who: "action", ok: false, text: ERROR[code][lang] },
        ]);
        void refreshAi();
        return code;
      } finally {
        if (working.current === id) working.current = null;
        if (alive()) setThinking(false);
      }
    },
    [
      account.latest,
      addFiles,
      editRun,
      hush,
      kindName,
      lang,
      messages,
      perform,
      readDocs,
      refreshAi,
      say,
      step,
    ],
  );

  /** Files from anywhere on the page. With AI they are read; without it they are only cleaned. */
  const take = useCallback(
    async (files: File[], text = "") => {
      if (!files.length) return;
      if (ai === "live") return void (await ask(text, files));
      const before = new Set(latest.current.docs.map((d) => d.id));
      const failed = await addFiles(files);
      const added = latest.current.docs.filter((d) => !before.has(d.id));
      setMessages((m) => [
        ...m,
        ...(added.length
          ? [{ who: "you" as const, text, docs: added.map((d) => d.id) }]
          : []),
        ...failed.map((f) => ({
          who: "action" as const,
          ok: false,
          text: `${f.name}: ${ERROR[f.code][lang]}`,
        })),
      ]);
      for (const d of added) {
        patchDoc(d.id, await showClean(d));
        await place(d.id);
      }
      if (added.length)
        setMessages((m) => [
          ...m,
          {
            who: "action",
            text: L(
              `Straightened and sorted ${added.length} on this computer. Check each place.`,
              `${added.length} ஆவணங்கள் இந்தக் கணினியிலேயே சீராக்கி வகைப்படுத்தப்பட்டன. இடங்களைச் சரிபார்க்கவும்.`,
            ),
          },
        ]);
      go("/prepare");
    },
    [L, addFiles, ai, ask, lang, patchDoc, place],
  );

  /** Reads papers that were added while AI was off, or one paper again. */
  const readAgain = useCallback(
    async (
      ids = latest.current.docs
        .filter((d) => d.stage === "new")
        .map((d) => d.id),
    ) => {
      if (!ids.length) return;
      const id = crypto.randomUUID();
      const stop = new AbortController();
      stopper.current = stop;
      setJob((j) => (j.consent === false ? { ...j, consent: null } : j));
      setRuns((r) => [
        ...r,
        { id, at: Date.now(), steps: [], calls: [], state: "working", ms: 0 },
      ]);
      setMessages((m) => [...m, { who: "run", run: id }]);
      setThinking(true);
      working.current = id;
      const started = performance.now();
      const current = run.current;
      await readDocs(ids, id, stop.signal);
      // The case was cleared meanwhile, so another one may be open now.
      if (current !== run.current) return;
      working.current = null;
      setThinking(false);
      if (openNow())
        setMessages((m) => [
          ...m.filter((x) => x.who !== "differences"),
          { who: "differences" },
        ]);
      editRun(id, (r) => ({
        ...r,
        state: stop.signal.aborted ? "stopped" : "done",
        ms: Math.round(performance.now() - started),
      }));
    },
    [editRun, readDocs, setJob],
  );

  // Saved cases: only for a signed-in operator who chose to keep them, sealed with their password.
  const keeps = Boolean(session && settings.saveCases);
  const listCases = useCallback(async (s: vault.Session, days: number) => {
    const found: CaseSummary[] = [];
    for (const name of await vault.names(s, "summary/")) {
      const raw = await vault.get(s, name).catch(() => null);
      if (!raw) continue;
      const c = JSON.parse(new TextDecoder().decode(raw)) as CaseSummary;
      if (Date.now() - c.at > days * 86_400_000) {
        await vault.drop(s, "case/" + c.id);
        await vault.drop(s, name);
      } else found.push(c);
    }
    setCases(found.sort((a, b) => b.at - a.at));
  }, []);
  useEffect(() => {
    if (session) void listCases(session, settings.keepDays);
    else setCases([]);
  }, [session, settings.keepDays, listCases]);

  const saveNow = useCallback(async () => {
    const j = latest.current;
    if (!session || !keeps || !(j.service || j.docs.length)) return;
    const id = caseId.current;
    setSaved("saving");
    try {
      const summary: CaseSummary = {
        id,
        at: Date.now(),
        label_en: j.service?.label_en ?? "",
        label_ta: j.service?.label_ta ?? "",
        papers: j.docs.length,
        done: evaluation?.done ?? 0,
        total: evaluation?.total ?? 0,
        person:
          j.docs.find((d) => d.role === "applicant" && d.fields.name)?.fields
            .name ?? "",
      };
      const body = await vault.pack({
        job: { ...j, outputs: {} },
        messages,
        runs,
      });
      await vault.put(session, "case/" + id, body);
      await vault.put(session, "summary/" + id, bytesOfJson(summary));
      setCases((all) => [summary, ...all.filter((c) => c.id !== id)]);
      setSaved("saved");
    } catch {
      setSaved("failed");
    }
  }, [evaluation, keeps, messages, runs, session]);
  useEffect(() => {
    if (!keeps || thinking) return;
    const timer = setTimeout(() => void saveNow(), 900);
    return () => clearTimeout(timer);
  }, [job, keeps, saveNow, thinking]);

  const openCase = useCallback(
    async (id: string) => {
      if (!session) return;
      const raw = await vault.get(session, "case/" + id);
      if (!raw) return;
      clear();
      const kept = vault.unpack(raw) as {
        job: Job;
        messages: Message[];
        runs: Run[];
      };
      caseId.current = id;
      setJob(() => ({ ...EMPTY, ...kept.job, outputs: {} }));
      setMessages(
        kept.messages.filter(
          (m) => !(m.who === "consent" && m.state === "ask"),
        ),
      );
      setRuns(kept.runs);
      nextId.current =
        Math.max(0, ...kept.job.docs.map((d) => +d.id.slice(1))) + 1;
      go("/prepare");
      for (const r of new Set(kept.job.docs.map((d) => d.requirementId)))
        if (r) await rebuild(r);
    },
    [clear, rebuild, session, setJob],
  );
  const deleteCase = useCallback(
    async (id: string) => {
      if (!session) return;
      await vault.drop(session, "case/" + id);
      await vault.drop(session, "summary/" + id);
      setCases((all) => all.filter((c) => c.id !== id));
      if (caseId.current === id) clear();
    },
    [clear, session],
  );
  const newCase = useCallback(async () => {
    const { service, docs } = latest.current;
    if (docs.length && !keeps) return setAskClear(true);
    if (service || docs.length) await saveNow();
    clear();
    go("/");
  }, [clear, keeps, saveNow]);

  const lock = useCallback(() => {
    void saveNow().finally(() => {
      clear();
      account.leave();
      go("/signin");
    });
  }, [account.leave, clear, saveNow]); // eslint-disable-line react-hooks/exhaustive-deps
  useIdle(settings.lockMinutes, Boolean(session), lock);

  // A new key or code changes what AI can do.
  const keys = settings.apiKey + "|" + settings.accessCode;
  useEffect(() => {
    void refreshAi();
  }, [keys, refreshAi, session]);

  return {
    lang,
    setLang,
    L,
    ai,
    refreshAi,
    catalogue,
    categories,
    loadError,
    load,
    job,
    jobFacts,
    evaluation,
    evaluationError,
    retryEvaluation: () => setRetry((n) => n + 1),
    conflicts,
    openConflicts,
    preparing,
    messages,
    thinking,
    ask,
    take,
    readAgain,
    reshape,
    runs,
    stop: () => {
      stopper.current?.abort();
      answerConsent.current?.(false);
    },
    giveConsent: (yes: boolean) => answerConsent.current?.(yes),
    kindName,
    session,
    settings,
    change: account.change,
    enter: account.enter,
    lock,
    cases,
    saved: keeps ? saved : ("off" as const),
    openCase,
    deleteCase,
    newCase,
    removeAccount: async () => {
      if (!session) return;
      clear();
      await vault.deleteAccount(session);
      account.leave();
      go("/");
    },
    caseStep,
    setCaseStep,
    pane,
    setPane,
    askClear,
    setAskClear,
    clear,
    openService,
    setAnswer,
    addFiles,
    patchDoc,
    assign,
    removeDoc,
    adjust,
    toggleDone,
    resolve,
    toolTarget,
    setToolTarget,
    incoming,
    setIncoming,
    voiceOn,
    setVoiceOn,
    voice,
    voiceError,
    say,
    hush,
    isCurrent: (n: number) => n === run.current,
    currentRun: () => run.current,
  };
}

const Context = createContext<ReturnType<typeof useWorkspaceValue> | null>(
  null,
);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  return <Context value={useWorkspaceValue()}>{children}</Context>;
}

export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("Workspace missing");
  return value;
}
