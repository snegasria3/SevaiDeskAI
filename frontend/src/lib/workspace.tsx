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
import { api, ApiError, type AgentAction, type FileFacts } from "./api";
import { findConflicts } from "./compare";
import { kb } from "./export";
import { FileProblem } from "./image";
import {
  forgetPictures,
  prepare,
  readUpload,
  type PrepareOptions,
} from "./prepare";
import type {
  AiMode,
  Answer,
  Doc,
  Evaluation,
  Lang,
  Output,
  Service,
  ServiceSummary,
} from "./types";
import { ERROR } from "./words";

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

export interface Message {
  who: "you" | "ai" | "action";
  text: string;
  ok?: boolean;
}

interface Job {
  service: Service | null;
  answers: Record<string, Answer>;
  docs: Doc[];
  outputs: Record<string, Output>;
  options: Record<string, PrepareOptions>;
  errors: Record<string, string>;
  done: string[];
  resolved: string[];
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
  const [lang, setLang] = useState<Lang>("ta");
  const [ai, setAi] = useState<AiMode>("off");
  const [catalogue, setCatalogue] = useState<ServiceSummary[]>([]);
  const [categories, setCategories] = useState<
    { id: string; label_en: string; label_ta: string }[]
  >([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [job, setJobState] = useState<Job>(EMPTY);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [thinking, setThinking] = useState(false);
  const [preparing, setPreparing] = useState<string[]>([]);
  const [askClear, setAskClear] = useState(false);
  const [toolTarget, setToolTarget] = useState<number | null>(null);
  /** Files dropped on the home page, waiting for the fixer to open. */
  const [incoming, setIncoming] = useState<File[]>([]);
  const [voiceOn, setVoiceOn] = useState(true);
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
    Object.values(latest.current.outputs).forEach((o) =>
      URL.revokeObjectURL(o.url),
    );
    setJob(() => EMPTY);
    setMessages([]);
    setPreparing([]);
    setEvaluation(null);
    setThinking(false);
    setAskClear(false);
    setToolTarget(null);
    setIncoming([]);
    forgetPictures();
    hush();
  }, [hush, setJob]);

  const openService = useCallback(
    async (id: string) => {
      if (latest.current.service?.id === id) return go("/prepare");
      if (latest.current.docs.length) {
        setAskClear(true);
        return;
      }
      const current = run.current;
      const service = await api.service(id);
      if (current !== run.current) return;
      setJob(() => ({ ...EMPTY, service }));
      go("/prepare");
    },
    [setJob],
  );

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

  /** Carries out what the agent asked for and reports the measured result. */
  const perform = useCallback(
    async (action: AgentAction): Promise<Message | null> => {
      const done = (text: string, ok = true): Message => ({
        who: "action",
        text,
        ok,
      });
      const name = (id: string) => {
        const r = latest.current.service?.requirements.find((x) => x.id === id);
        return r ? L(r.label_en, r.label_ta) : id;
      };
      switch (action.type) {
        case "open_service": {
          await openService(action.service_id);
          const s = latest.current.service;
          return s?.id === action.service_id
            ? done(L(`Opened ${s.label_en}`, `${s.label_ta} திறக்கப்பட்டது`))
            : null;
        }
        case "set_answer": {
          const q = latest.current.service?.questions.find(
            (x) => x.id === action.question_id,
          );
          if (!q || action.question_id in latest.current.answers) return null;
          setAnswer(action.question_id, action.value);
          const option = q.options.find((o) => o.value === action.value);
          const value = option
            ? L(option.en, option.ta)
            : action.value
              ? L("Yes", "ஆம்")
              : L("No", "இல்லை");
          return done(`${L(q.label_en, q.label_ta)} ${value}`);
        }
        case "prepare_file": {
          const out = await assign(action.file_id, action.requirement_id);
          return out
            ? done(
                `${name(action.requirement_id)}: ${kb(out.blob.size)}${out.width ? `, ${out.width}×${out.height} px` : ""}`,
              )
            : done(
                `${name(action.requirement_id)}: ${ERROR[latest.current.errors[action.requirement_id] ?? "server"][lang]}`,
                false,
              );
        }
        case "open_tool":
          setToolTarget(action.target_kb);
          go("/tools/" + action.tool);
          return done(L("Opened the tool", "கருவி திறக்கப்பட்டது"));
        case "confirm_clear":
          setAskClear(true);
          return null;
      }
    },
    [L, assign, lang, openService, setAnswer],
  );

  const ask = useCallback(
    async (text: string): Promise<string | null> => {
      const current = run.current;
      const { service, docs, outputs, answers, done } = latest.current;
      hush();
      setMessages((m) => [...m, { who: "you", text }]);
      setThinking(true);
      try {
        const result = await api.agent({
          text,
          lang,
          service_id: service?.id ?? null,
          answers,
          done,
          uploads: docs.map((d) => ({
            id: d.id,
            mime: d.mime,
            bytes: d.file.size,
            requirement_id: d.suggested ? null : d.requirementId,
          })),
          files: facts(outputs, docs),
          open_conflicts: openCount,
          previous_reply:
            messages.findLast((m) => m.who === "ai")?.text.slice(0, 900) ?? "",
        });
        for (const action of result.actions) {
          if (current !== run.current) return null;
          const line = await perform(action);
          if (line) setMessages((m) => [...m, line]);
        }
        if (current === run.current && result.reply) {
          setMessages((m) => [...m, { who: "ai", text: result.reply }]);
          if (voiceOn) void say(result.reply);
        }
        return null;
      } catch (error) {
        const code = errorCode(error);
        if (current === run.current) {
          setMessages((m) => [
            ...m,
            { who: "action", ok: false, text: ERROR[code][lang] },
          ]);
          void refreshAi();
        }
        return code;
      } finally {
        if (current === run.current) setThinking(false);
      }
    },
    [hush, lang, messages, openCount, perform, refreshAi, say, voiceOn],
  );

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
