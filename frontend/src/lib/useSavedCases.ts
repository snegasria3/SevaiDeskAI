import { useCallback, useEffect, useRef, useState } from "react";
import { EMPTY, type Job, type Message, type Run } from "./case";
import { go } from "./router";
import type { Settings } from "./settings";
import type { Evaluation } from "./types";
import type { CaseStore } from "./useCaseStore";
import * as vault from "./vault";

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
const bytesOfJson = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

interface Needs {
  store: CaseStore;
  job: Job;
  session: vault.Session | null;
  settings: Settings;
  evaluation: Evaluation | null;
  messages: Message[];
  runs: Run[];
  thinking: boolean;
  clear: () => void;
  reset: (kept: { messages: Message[]; runs: Run[] }) => void;
  rebuild: (requirementId: string) => Promise<unknown>;
}

/** Cases kept on this computer, only for a signed-in operator who chose it, and encrypted. */
export function useSavedCases({
  store: { latest, setJob, nextId },
  job,
  session,
  settings,
  evaluation,
  messages,
  runs,
  thinking,
  clear,
  reset,
  rebuild,
}: Needs) {
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [saved, setSaved] = useState<"saving" | "saved" | "failed" | null>(
    null,
  );
  const caseId = useRef<string>(crypto.randomUUID());
  const keeps = Boolean(session && settings.saveCases);

  // A cleared case is a new one, so the next save must not overwrite it.
  const empty = !job.service && !job.docs.length;
  useEffect(() => {
    if (!empty) return;
    caseId.current = crypto.randomUUID();
    setSaved(null);
  }, [empty]);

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
      reset(kept);
      nextId.current =
        Math.max(0, ...kept.job.docs.map((d) => +d.id.slice(1))) + 1;
      go("/");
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

  return { keeps, cases, saved, saveNow, openCase, deleteCase, caseId };
}
