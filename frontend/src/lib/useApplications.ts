import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { withChange, type Application } from "./applications";
import { NEWS } from "./calls";
import { EMPTY, type Job, type Message, type Run } from "./case";
import type { SentForm } from "./extension";
import { go } from "./router";
import type { Settings } from "./settings";
import type { Evaluation, ServiceSummary } from "./types";
import type { CaseStore } from "./useCaseStore";
import * as vault from "./vault";

const bytesOfJson = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

interface Needs {
  store: CaseStore;
  job: Job;
  /** The applicant's name, from the papers or typed. */
  person: string;
  session: vault.Session | null;
  settings: Settings;
  evaluation: Evaluation | null;
  messages: Message[];
  runs: Run[];
  thinking: boolean;
  /** Set here: writes a form that a portal accepted into the register. */
  onSent: RefObject<(form: SentForm) => Promise<void>>;
  /** Told when a portal took an application or the office decided about it. */
  onNews: RefObject<(a: Application) => void>;
  catalogue: ServiceSummary[];
  clear: () => void;
  reset: (kept: { messages: Message[]; runs: Run[] }) => void;
  rebuild: (requirementId: string) => Promise<unknown>;
}

/**
 * The register of applications, and the papers of the open ones. Both are encrypted on this
 * computer. Papers are deleted after some days; the line of a submitted application stays.
 */
export function useApplications({
  store: { latest, setJob, nextId, caseId },
  job,
  person,
  session,
  settings,
  evaluation,
  messages,
  runs,
  thinking,
  onSent,
  onNews,
  catalogue,
  clear,
  reset,
  rebuild,
}: Needs) {
  const [applications, setApplications] = useState<Application[]>([]);
  const [saved, setSaved] = useState<"saving" | "saved" | "failed" | null>(
    null,
  );
  const register = useRef(applications);
  const loading = useRef(Promise.resolve());
  const keeps = Boolean(session && settings.keepWork);
  const show = useCallback((list: Application[]) => {
    register.current = [...list].sort((a, b) => b.at - a.at);
    setApplications(register.current);
  }, []);
  const put = useCallback(
    async (a: Application) => {
      // Shown even when nothing may be kept. Then it is gone with the page.
      show([a, ...register.current.filter((x) => x.id !== a.id)]);
      if (session && keeps && !a.trial)
        await vault.put(session, "summary/" + a.id, bytesOfJson(a));
    },
    [keeps, session, show],
  );

  // A cleared case is a new one, so the next save must not overwrite it.
  const empty = !job.service && !job.docs.length;
  useEffect(() => {
    if (!empty) return;
    caseId.current = crypto.randomUUID();
    setSaved(null);
  }, [caseId, empty]);

  const load = useCallback(
    async (s: vault.Session, days: number) => {
      const found: Application[] = [];
      for (const name of await vault.names(s, "summary/")) {
        const raw = await vault.get(s, name).catch(() => null);
        if (!raw) continue;
        const kept = JSON.parse(new TextDecoder().decode(raw)) as Application;
        // Lines from before the register existed have no status.
        let a: Application = { ...kept, status: kept.status ?? "open" };
        if (!a.gone && Date.now() - a.at > days * 86_400_000) {
          await vault.drop(s, "case/" + a.id);
          if (a.status === "open") {
            await vault.drop(s, name);
            continue;
          }
          a = { ...a, gone: true };
          await vault.put(s, name, bytesOfJson(a));
        }
        found.push(a);
      }
      show(found);
    },
    [show],
  );
  useEffect(() => {
    if (session) loading.current = load(session, settings.keepDays);
    else show([]);
  }, [session, settings.keepDays, load, show]);

  /** With `closing` the screen is cleared at once, and this copy is still written. */
  const saveNow = useCallback(
    async (closing = false) => {
      const j = latest.current;
      if (!session || !keeps || j.trial || !(j.service || j.docs.length))
        return;
      const id = caseId.current;
      if (!closing) setSaved("saving");
      try {
        const body = await vault.pack({
          job: { ...j, outputs: {} },
          messages: messages.filter(
            (m) =>
              m.who !== "job" && (m.who !== "news" || m.application === id),
          ),
          runs,
        });
        // Cleared while it was being packed: nothing of it may come back.
        if (caseId.current !== id && !closing) return setSaved(null);
        await vault.put(session, "case/" + id, body);
        // Read only now: a portal may have taken the application meanwhile.
        const old = register.current.find((a) => a.id === id);
        const line: Application = {
          status: "open",
          ...old,
          id,
          at: Date.now(),
          ...(j.customer ? { customer: j.customer } : {}),
          ...(j.trial ? { trial: true } : {}),
          person: person || (old?.person ?? ""),
          service: j.service?.id ?? "",
          label_en: j.service?.label_en ?? "",
          label_ta: j.service?.label_ta ?? "",
          papers: j.docs.length,
          done: evaluation?.done ?? 0,
          total: evaluation?.total ?? 0,
        };
        delete line.gone;
        await put(line);
        if (!closing) setSaved("saved");
      } catch {
        setSaved("failed");
      }
    },
    [caseId, evaluation, keeps, latest, messages, person, put, runs, session],
  );
  useEffect(() => {
    if (!keeps || thinking) return;
    const timer = setTimeout(() => void saveNow(), 900);
    return () => clearTimeout(timer);
  }, [job, keeps, saveNow, thinking]);

  /** False when the papers were deleted meanwhile. */
  const openCase = useCallback(
    async (id: string): Promise<boolean> => {
      if (!session) return false;
      const raw = await vault.get(session, "case/" + id);
      if (!raw) return false;
      clear();
      const kept = vault.unpack(raw) as {
        job: Job;
        messages: Message[];
        runs: Run[];
      };
      caseId.current = id;
      setJob(() => ({ ...EMPTY, ...kept.job, outputs: {} }));
      reset(kept);
      nextId.current =
        Math.max(0, ...kept.job.docs.map((d) => +d.id.slice(1))) + 1;
      go("/");
      for (const r of new Set(kept.job.docs.map((d) => d.requirementId)))
        if (r) await rebuild(r);
      return true;
    },
    [caseId, clear, nextId, rebuild, reset, session, setJob],
  );
  const deleteApplication = useCallback(
    async (id: string) => {
      if (!session) return;
      await vault.drop(session, "case/" + id);
      await vault.drop(session, "summary/" + id);
      show(register.current.filter((c) => c.id !== id));
      if (caseId.current === id) clear();
    },
    [caseId, clear, session, show],
  );
  const changeApplication = useCallback(
    async (id: string, part: Partial<Application>) => {
      const a = register.current.find((x) => x.id === id);
      if (!a) return;
      const next = withChange(a, part, Date.now());
      await put(next);
      if (next.status !== a.status && NEWS.includes(next.status))
        onNews.current(next);
    },
    [onNews, put],
  );
  /** The assistant saw the portal accept a form. */
  const markSent = useCallback(
    async (form: SentForm) => {
      await loading.current;
      if (form.status)
        return changeApplication(form.app, { status: form.status });
      if (form.money) {
        // The extension names the line, or only the report that made it.
        const its =
          register.current.find((a) => a.id === form.app) ??
          register.current.find(
            (a) =>
              a.status !== "open" &&
              a.customer === form.customer &&
              (a.number ?? "") === form.number,
          );
        const { paid: charge, fee } = form.money;
        if (its)
          await changeApplication(its.id, { charge, fee, paid: form.at });
        return;
      }
      // Without a number for the case it is the customer's open application, if that is clear.
      const open = register.current.filter(
        (a) => a.status === "open" && a.customer === form.customer,
      );
      const service = catalogue.find((s) => s.id === form.service);
      const line: Application = register.current.find(
        (a) => a.id === form.app,
      ) ??
        open.find((a) => a.service === form.service) ??
        (open.length === 1 && !service ? open[0] : null) ?? {
          id: form.id,
          at: form.at,
          customer: form.customer,
          person: form.person,
          service: service?.id ?? "",
          label_en: service?.label_en ?? form.title,
          label_ta: service?.label_ta ?? form.title,
          ...(form.trial ? { trial: true as const } : {}),
          papers: 0,
          done: 0,
          total: 0,
          status: "open",
          gone: true,
        };
      const number = form.number ? { number: form.number } : {};
      const next = withChange(line, { status: "sent", ...number }, form.at);
      await put(next);
      onNews.current(next);
    },
    [catalogue, changeApplication, onNews, put],
  );
  useEffect(() => {
    onSent.current = markSent;
  }, [markSent, onSent]);

  return {
    keeps,
    applications,
    saved,
    saveNow,
    openCase,
    deleteApplication,
    changeApplication,
  };
}
