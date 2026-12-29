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
import { api, listenSignedOut, type ToolName } from "./api";
import {
  EMPTY,
  errorCode,
  jobFacts,
  type CaseStep,
  type Message,
} from "./case";
import { findConflicts, type Conflict } from "./compare";
import { isoDate } from "./customers";
import type { SentForm } from "./extension";
import { ADDRESS } from "./formDetails";
import { customerOf, isListed, personOf } from "./nextStep";
import { forgetPictures } from "./prepare";
import { go } from "./router";
import { isFree } from "./rules";
import { CENTRE } from "./settings";
import type {
  AiMode,
  Answer,
  Evaluation,
  Service,
  ServiceSummary,
  State,
} from "./types";
import { useAccount, useIdle } from "./useAccount";
import { useAgent } from "./useAgent";
import { useCaseStore } from "./useCaseStore";
import { useAttachments } from "./useAttachments";
import type { Application } from "./applications";
import { useApplications } from "./useApplications";
import { useCalls } from "./useCalls";
import { useCustomerCase } from "./useCustomerCase";
import { useCustomers } from "./useCustomers";
import { useFiles } from "./useFiles";
import { useToolJobs } from "./useToolJobs";
import { useVoice } from "./useVoice";
import * as vault from "./vault";
import { type Lang } from "./lang";
import { useWords } from "./useWords";
import { toolValues } from "./toolInput";

/** Joins the parts of the app: account, open case, files, agent, voice, customers and register. */
function useWorkspaceValue() {
  const account = useAccount();
  const { session, settings, change, leave } = account;
  const { lang } = settings;
  const L = useWords(lang);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = settings.theme;
  }, [lang, settings.theme]);

  // The catalogue, and whether AI can be used.
  const [ai, setAi] = useState<AiMode>("off");
  const [catalogue, setCatalogue] = useState<ServiceSummary[]>([]);
  const [states, setStates] = useState<State[]>([]);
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
      setStates(list.states);
    } catch (error) {
      setLoadError(errorCode(error));
    }
  }, []);
  useEffect(() => void load(), [load]);
  // A new key changes what AI can do.
  useEffect(() => void refreshAi(), [refreshAi, session, settings.apiKey]);

  /** The state of the centre. */
  const region = states.find((s) => s.id === settings.state) ?? null;
  /** What people here speak, for the microphone. An English screen does not mean English. */
  const spoken: Lang = lang === "en" ? (region?.lang ?? "ta") : lang;
  /** Services with a checked list that somebody here can apply for now. */
  const offered = useMemo(
    () =>
      catalogue.filter(
        (s) =>
          s.coverage !== "directory_only" &&
          s.window_status !== "closed" &&
          (!s.state || s.state === settings.state),
      ),
    [catalogue, settings.state],
  );
  /** The centre as customers know it. */
  const shop = settings.centre.trim() || CENTRE;

  // The open case.
  const { job, ...parts } = useCaseStore();
  const { latest, setJob, run, nextId, caseId } = parts;
  const store = useMemo(
    () => ({ latest, setJob, run, nextId, caseId }),
    [latest, setJob, run, nextId, caseId],
  );
  const files = useFiles(store);
  const { rebuild, place, arrange, addFiles } = files;
  const onSent = useRef<(form: SentForm) => Promise<void>>(async () => {});
  const onNews = useRef<(a: Application) => void>(() => undefined);
  const clients = useCustomers(
    session,
    settings,
    shop,
    spoken,
    ai,
    store,
    onSent,
  );
  const { customers, fillOnPortal, knownCustomer } = clients;
  const { voice, voiceError, say, hush } = useVoice(lang);
  /** The operator talks instead of typing: listen, answer aloud, listen again. */
  const [talk, setTalk] = useState(false);
  const aloud = useRef(false);
  aloud.current = talk || settings.speak;
  const speaks = useCallback(() => aloud.current, []);
  const [askClear, setAskClear] = useState(false);
  const [caseStep, setCaseStep] = useState<CaseStep>("list");
  const { startJob, forgetJobs, endJob, ...toolJobs } = useToolJobs();

  /** Opens a checklist. False means the operator must clear another customer's papers first. */
  const openService = useCallback(
    async (id: string, sameCustomer = false): Promise<boolean> => {
      if (latest.current.service?.id === id) return true;
      const { service: before, docs } = latest.current;
      if (before && docs.length && !sameCustomer) {
        setAskClear(true);
        return false;
      }
      const current = run.current;
      const service = await api.service(id);
      if (current !== run.current) return false;
      // Papers added before a service was chosen stay, and find their place now.
      setJob(({ docs, details, customer, unlisted, trial }) => ({
        ...EMPTY,
        service,
        docs,
        details,
        customer,
        unlisted,
        trial,
      }));
      setCaseStep("list");
      endJob();
      for (const d of latest.current.docs) await place(d.id);
      return true;
    },
    [endJob, latest, place, run, setJob],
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
  /** Starts a job that AI asked for, with the files the operator just sent. */
  const openTool = useCallback(
    (tool: ToolName, target: number | null, text: string): Message => {
      const { service, docs } = latest.current;
      const files = docs
        .filter((d) => !service || d.kind === "photo")
        .map((d) => new File([d.file], d.name, { type: d.mime }));
      // Without a service these files belong to the job, not to an application.
      if (!service && docs.length)
        setJob((j) => ({ ...j, docs: [], outputs: {}, options: {} }));
      return startJob(tool, {
        files,
        target,
        about: text,
        values: {
          ...(target ? { max: String(target) } : {}),
          ...toolValues(tool, text),
        },
      });
    },
    [latest, setJob, startJob],
  );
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

  /** Puts an invented customer with every paper into a new case. It works without AI. */
  const fillTrial = useCallback(
    async (id: string): Promise<boolean> => {
      if (!(await openService(id))) return false;
      const [{ trialFiles }, { TRIALS }] = await Promise.all([
        import("./samples"),
        import("./trials"),
      ]);
      const trial = TRIALS[id];
      const papers = await trialFiles(latest.current.service!, trial);
      const { details, answers } = trial;
      // What an operator would confirm by asking the customer is taken as asked here.
      const done = latest.current
        .service!.requirements.filter((r) =>
          ["manual_action", "unknown"].includes(r.kind),
        )
        .map((r) => r.id);
      setJob((j) => ({ ...j, trial: true, details, answers, done }));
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
    },
    [addFiles, latest, openService, setJob],
  );

  // Differences and readiness follow from the case.
  const [conflicts, ignored] = useMemo(() => {
    const all = findConflicts(job.docs);
    const free = (c: Conflict) => isFree(job.service, c);
    return [all.filter((c) => !free(c)), all.filter(free)];
  }, [job.docs, job.service]);
  const openConflicts = conflicts.filter((c) => !job.resolved.includes(c.id));
  const person = useMemo(
    () => personOf(job, customerOf(job, customers)),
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
    speaks,
  });

  // The checklist goes into the talk once, when the questions that decide it are answered.
  const { post, messages, thinking } = agent;
  const opened = isListed(job) ? job.service!.id : null;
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
    forgetJobs();
    forgetPictures();
    detachAll();
    hush();
  }, [detachAll, forgetJobs, hush, latest, reset, run, setJob]);

  const { keeps, saveNow, ...register } = useApplications({
    store,
    job,
    person: person.fields.name ?? "",
    onSent,
    onNews,
    catalogue,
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

  const { applications, deleteApplication, changeApplication } = register;
  const calls = useCalls({
    settings,
    customers,
    shop,
    spoken,
    changeApplication,
  });
  const { callWithNews } = calls;
  const { watchFor } = clients;
  useEffect(
    () =>
      watchFor(
        applications.flatMap((a) =>
          a.status === "sent" && a.number && a.number.length > 5
            ? [
                {
                  app: a.id,
                  customer: a.customer ?? "",
                  person: a.person,
                  title: a.label_en,
                  number: a.number,
                },
              ]
            : [],
        ),
      ),
    [applications, watchFor],
  );
  useEffect(() => {
    onNews.current = (a) => {
      post({ who: "news", application: a.id, status: a.status });
      callWithNews(a);
    };
  }, [callWithNews, post]);
  /** True once the portal has taken this application. Then its line in the register stays. */
  const status = applications.find((a) => a.id === caseId.current)?.status;
  const isSent = status !== undefined && status !== "open";
  /** Nothing is left to ask, unless the office sent it back. */
  const isSettled = isSent && status !== "returned";
  /** Ends this application. One that was never submitted is also deleted from this computer. */
  const discard = useCallback(() => {
    if (!isSent) void deleteApplication(caseId.current);
    clear();
    go("/");
  }, [caseId, clear, deleteApplication, isSent]);

  /** Saves the case if it may be kept. Otherwise asks before papers are lost, and says false. */
  const newCase = useCallback(async (): Promise<boolean> => {
    const { service, docs } = latest.current;
    if (docs.length && !keeps) {
      setAskClear(true);
      return false;
    }
    // Cleared before the copy is written, so a message typed meanwhile belongs to the new one.
    const saving = service || docs.length ? saveNow(true) : null;
    clear();
    go("/");
    await saving;
    return true;
  }, [clear, keeps, latest, saveNow]);
  const linked = useCustomerCase({
    store,
    job,
    person,
    openConflicts,
    files,
    clients,
    keeps,
    busy: thinking || files.preparing.length > 0,
    messages,
    post,
    openService,
    newCase,
  });
  /** A practice case for one of the ten applications, with an invented customer. */
  const startTrial = useCallback(
    async (id: string): Promise<boolean> =>
      (await newCase()) && (await fillTrial(id)),
    [fillTrial, newCase],
  );
  /** The document-reading sample is also a practice case from its first paper. */
  const startSample = useCallback(async (): Promise<boolean> => {
    if (!(await newCase())) return false;
    setJob((j) => ({ ...j, trial: true }));
    return openService("income");
  }, [newCase, openService, setJob]);
  const addSamplePack = useCallback(
    async (service: Service) => {
      const current = run.current;
      const { samplePack } = await import("./samples");
      const files = await samplePack(service);
      const job = latest.current;
      if (
        current !== run.current ||
        job.service?.id !== service.id ||
        job.customer ||
        job.docs.length
      )
        return [];
      setJob((j) => ({ ...j, trial: true }));
      return addFiles(files);
    },
    [addFiles, latest, run, setJob],
  );
  const { door } = account;
  /** Saves, then closes everything. Online, the session also ends on the server. */
  const lock = useCallback(() => {
    void saveNow(true).finally(() => {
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
    offered,
    states,
    region,
    spoken,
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
    ...register,
    ...clients,
    ...linked,
    ...calls,
    keeps,
    ...attachments,
    voice,
    voiceError,
    say,
    hush,
    speaks,
    talk,
    setTalk,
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
    isSent,
    isSettled,
    discard,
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
    startSample,
    addSamplePack,
    startJob,
    endJob,
    ...toolJobs,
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
