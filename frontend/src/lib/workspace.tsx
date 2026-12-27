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
import { forgetPictures } from "./prepare";
import { go } from "./router";
import type { AiMode, Answer, Evaluation, ServiceSummary } from "./types";
import { useAccount, useIdle } from "./useAccount";
import { useAgent } from "./useAgent";
import { useCaseStore } from "./useCaseStore";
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
  // A new key or code changes what AI can do.
  useEffect(
    () => void refreshAi(),
    [refreshAi, session, settings.apiKey, settings.accessCode],
  );

  // The open case.
  const { job, ...parts } = useCaseStore();
  const { latest, setJob, run, nextId } = parts;
  const store = useMemo(
    () => ({ latest, setJob, run, nextId }),
    [latest, setJob, run, nextId],
  );
  const files = useFiles(store);
  const { rebuild, place } = files;
  const clients = useCustomers(session, settings, ai, store);
  const { handToPortal } = clients;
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
      setJob((j) => ({ ...EMPTY, service, docs: j.docs, consent: j.consent }));
      setCaseStep("list");
      for (const d of latest.current.docs) await place(d.id);
      return true;
    },
    [latest, place, run, setJob],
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

  // Differences and readiness follow from the case.
  const conflicts = useMemo(() => findConflicts(job.docs), [job.docs]);
  const openConflicts = conflicts.filter((c) => !job.resolved.includes(c.id));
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
    handToPortal,
    say,
    hush,
  });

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
    hush();
  }, [hush, latest, reset, run, setJob]);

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
    ...files,
    ...agent,
    ...saved,
    ...clients,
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
