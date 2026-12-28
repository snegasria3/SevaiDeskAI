import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, listenSignedOut } from "./api";
import { EMPTY, errorCode, jobFacts, type CaseStep } from "./case";
import { findConflicts, type Conflict } from "./compare";
import { isoDate, sameCustomer } from "./customers";
import { ADDRESS } from "./formDetails";
import { personOf } from "./nextStep";
import { forgetPictures } from "./prepare";
import { go } from "./router";
import { isFree } from "./rules";
import type { AiMode, Answer, Evaluation, ServiceSummary } from "./types";
import { useAccount, useIdle } from "./useAccount";
import { useAgent } from "./useAgent";
import { useCaseStore } from "./useCaseStore";
import { useAttachments } from "./useAttachments";
import { useCustomers } from "./useCustomers";
import { useFiles } from "./useFiles";
import { useSavedCases } from "./useSavedCases";
import { useVoice } from "./useVoice";
import * as vault from "./vault";

/** Joins the parts of the app: account, open case, files, agent, voice and saved cases. */
function useWorkspaceValue() {
  const account = useAccount();
  const { session, settings, change, leave } = account;
  const { lang } = settings;
  const L = useCallback(
    (en: string, ta: string) => (lang === "ta" ? ta : en),
    [lang],
  );
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The catalogue, and whether AI can be used.
  const [ai, setAi] = useState<AiMode>("off");
  const [catalogue, setCatalogue] = useState<ServiceSummary[]>([]);
  const [categories, setCategories] = useState<
    { id: string; label_en: string; label_ta: string }[]
  >([]);
  const [loadError, setLoadError] = useState<string | null>(null);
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
    } catch (error) {
      setLoadError(errorCode(error));
    }
  }, []);
  useEffect(() => void load(), [load]);
  // A new key changes what AI can do.
  useEffect(() => void refreshAi(), [refreshAi, session, settings.apiKey]);

  // The open case.
  const { job, ...parts } = useCaseStore();
  const { latest, setJob, run, nextId } = parts;
  const store = useMemo(
    () => ({ latest, setJob, run, nextId }),
    [latest, setJob, run, nextId],
  );
  const files = useFiles(store);
  const { rebuild, place, arrange, addFiles } = files;
  const clients = useCustomers(session, settings, ai, store);
  const { customers, fillOnPortal, knownCustomer } = clients;
  const { voice, voiceError, say, hush } = useVoice(lang);
  const [askClear, setAskClear] = useState(false);
  const [caseStep, setCaseStep] = useState<CaseStep>("list");
  const [toolTarget, setToolTarget] = useState<number | null>(null);

  /** Opens a checklist. False means the operator must clear another customer's papers first. */
  const openService = useCallback(
    async (id: string): Promise<boolean> => {
      if (latest.current.service?.id === id) return true;
      if (latest.current.service && latest.current.docs.length) {
        setAskClear(true);
        return false;
      }
      const current = run.current;
      const service = await api.service(id);
      if (current !== run.current) return false;
      // Papers added before a service was chosen stay, and find their place now.
      setJob((j) => ({ ...EMPTY, service, docs: j.docs, details: j.details }));
      setCaseStep("list");
      for (const d of latest.current.docs) await place(d.id);
      return true;
    },
    [latest, place, run, setJob],
  );
  const setAnswer = useCallback(
    (id: string, value: Answer | undefined) => {
      setJob((j) => {
        const answers = { ...j.answers };
        if (value === undefined) delete answers[id];
        else answers[id] = value;
        const fromPapers = j.fromPapers?.filter((x) => x !== id);
        return { ...j, answers, fromPapers };
      });
      // Other papers may be needed now.
      void arrange();
    },
    [arrange, setJob],
  );
  const openTool = useCallback((tool: string, targetKb: number | null) => {
    setToolTarget(targetKb);
    go("/tools/" + tool);
  }, []);
  const askToClear = useCallback(() => setAskClear(true), []);
  /** Leaves a question or difference for the form. */
  const postpone = useCallback(
    (id: string) => setJob((j) => ({ ...j, later: [...j.later, id] })),
    [setJob],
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

  /** Two models read one detail differently and the operator chose reading `n`. */
  const { patchDoc } = files;
  const chooseReading = useCallback(
    (c: Conflict, n: number) => {
      const doc = latest.current.docs.find((d) => d.id === c.items[n].docId);
      if (n === 0 || !doc) return resolve(c.id, true);
      patchDoc(doc.id, {
        fields: { ...doc.fields, [c.field]: c.items[n].value },
      });
    },
    [latest, patchDoc, resolve],
  );

  /** The operator chose which paper is right. Its value goes into the form. */
  const chooseValue = useCallback(
    (c: Conflict, n: number) => {
      const { value } = c.items[n];
      setJob((j) => {
        const settled = findConflicts(j.docs).filter(
          (o) =>
            o.id === c.id ||
            // Two papers that both lost do not have to agree with each other.
            (o.field === c.field &&
              o.role === c.role &&
              o.reason !== "two_readings" &&
              !o.items.some((i) => i.value === value)),
        );
        return {
          ...j,
          details: {
            ...j.details,
            [c.field]: c.field === "date_of_birth" ? isoDate(value) : value,
          },
          resolved: [...new Set([...j.resolved, ...settled.map((o) => o.id)])],
        };
      });
      void arrange();
    },
    [arrange, setJob],
  );
  /** The papers decide again, for example after a reading was corrected. */
  const unsetDetail = useCallback(
    (field: string) =>
      setJob((j) => {
        const details = { ...j.details };
        delete details[field];
        return { ...j, details };
      }),
    [setJob],
  );
  /** Keeps what the operator typed. An empty box clears a detail only when all were shown. */
  const saveDetails = useCallback(
    (typed: Record<string, string>, all: boolean) => {
      setJob((j) => {
        const old = personOf(j, knownCustomer()).fields;
        const changed = Object.fromEntries(
          Object.entries(typed).filter(([k, v]) =>
            all ? v !== (old[k] ?? "") : v,
          ),
        );
        // A corrected part makes the address that was read as one line wrong.
        if (!changed.address && ADDRESS.some((k) => k in changed && old[k]))
          changed.address = "";
        return { ...j, details: { ...j.details, ...changed } };
      });
      // The date of birth may answer a question.
      void arrange();
    },
    [arrange, knownCustomer, setJob],
  );
  /** A photo or signature. When the checklist does not name it, a portal may still ask for it. */
  const addPicture = useCallback(
    async (file: File, kind: "photo" | "signature") => {
      const { service, docs } = latest.current;
      const wanted = service?.requirements.find((r) => r.media === kind);
      if (wanted) {
        await addFiles([file], wanted.id);
        return setJob((j) => ({
          ...j,
          docs: j.docs.map((d) =>
            d.requirementId === wanted.id ? { ...d, kind, stage: "read" } : d,
          ),
        }));
      }
      const before = new Set(docs.map((d) => d.id));
      await addFiles([file]);
      setJob((j) => ({
        ...j,
        docs: j.docs
          .filter((d) => d.kind !== kind || d.requirementId)
          .map((d) =>
            before.has(d.id)
              ? d
              : { ...d, kind, stage: "read", requirementId: null },
          ),
      }));
    },
    [addFiles, latest, setJob],
  );

  /** Puts an invented customer with every paper into a new PAN case. It works without AI. */
  const startTrial = useCallback(async (): Promise<boolean> => {
    if (!(await openService("pan-new"))) return false;
    const { panTrial } = await import("./samples");
    const { files: papers, details } = await panTrial();
    setJob((j) => ({ ...j, trial: true, details, answers: { minor: false } }));
    for (const p of papers) {
      const failed = await addFiles([p.file], p.for);
      if (failed.length) return false;
    }
    // These pictures need no reading.
    setJob((j) => ({
      ...j,
      docs: j.docs.map((d) =>
        d.requirementId === "photo" || d.requirementId === "signature"
          ? { ...d, kind: d.requirementId, stage: "read" }
          : d,
      ),
    }));
    return true;
  }, [addFiles, openService, setJob]);

  // Differences and readiness follow from the case.
  const [conflicts, ignored] = useMemo(() => {
    const all = findConflicts(job.docs);
    const free = (c: Conflict) => isFree(job.service, c);
    return [all.filter((c) => !free(c)), all.filter(free)];
  }, [job.docs, job.service]);
  const openConflicts = conflicts.filter((c) => !job.resolved.includes(c.id));
  const person = useMemo(
    () => personOf(job, sameCustomer(customers, personOf(job, null))),
    [customers, job],
  );
  const openCount = openConflicts.length;
  const measured = useMemo(() => jobFacts(job), [job]);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!measured) {
      setEvaluation(null);
      return;
    }
    const stop = new AbortController();
    api.evaluate({ ...measured, open_conflicts: openCount }, stop.signal).then(
      (e) => {
        setEvaluation(e);
        setEvaluationError(null);
      },
      (error) => {
        if (!stop.signal.aborted) setEvaluationError(errorCode(error));
      },
    );
    return () => stop.abort();
  }, [measured, openCount, retry]);

  const { reset, ...agent } = useAgent({
    store,
    files,
    account,
    ai,
    L,
    refreshAi,
    openService,
    setAnswer,
    openTool,
    askToClear,
    fillOnPortal,
    knownCustomer,
    say,
    hush,
  });

  // The checklist goes into the talk once, after the reply that opened it.
  const { post, messages, thinking } = agent;
  const opened = job.service?.requirements.length ? job.service.id : null;
  const told = messages.some((m) => m.who === "brief" && m.service === opened);
  useEffect(() => {
    if (opened && !told && !thinking) post({ who: "brief", service: opened });
  }, [opened, post, thinking, told]);

  const attachments = useAttachments();
  const { detachAll } = attachments;
  const clear = useCallback(() => {
    run.current++;
    reset();
    Object.values(latest.current.outputs).forEach((o) =>
      URL.revokeObjectURL(o.url),
    );
    setJob(() => EMPTY);
    setEvaluation(null);
    setAskClear(false);
    setCaseStep("list");
    setToolTarget(null);
    forgetPictures();
    detachAll();
    hush();
  }, [detachAll, hush, latest, reset, run, setJob]);

  const { keeps, saveNow, ...saved } = useSavedCases({
    store,
    job,
    session,
    settings,
    evaluation,
    messages: agent.messages,
    runs: agent.runs,
    thinking: agent.thinking,
    clear,
    reset,
    rebuild,
  });

  /** Saves the case if it may be kept. Otherwise asks before papers are lost. */
  const newCase = useCallback(async () => {
    const { service, docs } = latest.current;
    if (docs.length && !keeps) return setAskClear(true);
    if (service || docs.length) await saveNow();
    clear();
    go("/");
  }, [clear, keeps, latest, saveNow]);
  const { door } = account;
  /** Saves, then closes everything. Online, the session also ends on the server. */
  const lock = useCallback(() => {
    void saveNow().finally(() => {
      if (door === "cloud") void api.signOut().catch(() => undefined);
      clear();
      leave();
      go("/signin");
    });
  }, [clear, door, leave, saveNow]);
  useEffect(() => listenSignedOut(lock), [lock]);
  useIdle(settings.lockMinutes, Boolean(session), lock);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current.docs.length) e.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [latest]);

  return {
    lang,
    L,
    ai,
    refreshAi,
    catalogue,
    categories,
    loadError,
    load,
    job,
    jobFacts: measured,
    evaluation,
    evaluationError,
    retryEvaluation: () => setRetry((n) => n + 1),
    conflicts,
    openConflicts,
    ignored,
    person,
    ...files,
    ...agent,
    ...saved,
    ...clients,
    ...attachments,
    voice,
    voiceError,
    say,
    hush,
    session,
    settings,
    change,
    enter: account.enter,
    enterCloud: account.enterCloud,
    openDoor: account.openDoor,
    door,
    google: account.google,
    lock,
    removeAccount: async () => {
      if (!session) return;
      if (door === "cloud") await api.deleteAccount();
      clear();
      await vault.deleteAccount(session);
      leave();
      go("/signin");
    },
    caseStep,
    setCaseStep,
    askClear,
    setAskClear,
    clear,
    newCase,
    openService,
    setAnswer,
    postpone,
    toggleDone,
    resolve,
    chooseReading,
    chooseValue,
    unsetDetail,
    saveDetails,
    addPicture,
    startTrial,
    toolTarget,
    openTool,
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
