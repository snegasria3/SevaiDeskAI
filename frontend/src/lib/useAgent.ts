import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  ApiError,
  listenUsed,
  type AgentAction,
  type AgentEvent,
  type Source,
  type ToolName,
} from "./api";
import {
  errorCode,
  facts,
  jobFacts,
  type Message,
  type Run,
  type Step,
} from "./case";
import { forAi } from "./chatDetails";
import {
  filled,
  readAlone,
  readTogether,
  compareNames,
  findConflicts,
  settle,
} from "./compare";
import type { Customer } from "./details";
import { kb } from "./export";
import { missingDetails } from "./formDetails";
import {
  nextStep,
  nextText,
  openDifferences,
  openItems,
  personOf,
} from "./nextStep";
import { practiceFor } from "./portals";
import {
  pageForLooking,
  pageForReading,
  portraitOf,
  shapeOf,
  showClean,
  signatureShape,
} from "./prepare";
import type { AiMode, Answer } from "./types";
import type { useAccount } from "./useAccount";
import type { CaseStore } from "./useCaseStore";
import type { useFiles } from "./useFiles";
import { ERROR, KIND } from "./words";
import { inLang } from "./lang";

/** What the browser did for the agent. Codes only, never names or contents. */
interface Observation {
  did: "read_documents" | "prepare_file" | "files_added";
  file_id?: string;
  requirement_id?: string;
  ok: boolean;
  problem?: string;
}

interface Needs {
  store: CaseStore;
  files: ReturnType<typeof useFiles>;
  account: ReturnType<typeof useAccount>;
  ai: AiMode;
  L: (en: string, ta: string) => string;
  refreshAi: () => Promise<AiMode>;
  openService: (id: string) => Promise<boolean>;
  setAnswer: (id: string, value: Answer | undefined) => void;
  /** Starts a photo or PDF job and gives the line that shows it in the talk. */
  openTool: (tool: ToolName, targetKb: number | null, text: string) => Message;
  askToClear: () => void;
  fillOnPortal: (url: string | null) => Promise<string | null>;
  knownCustomer: () => Customer | null;
  say: (text: string) => Promise<void>;
  hush: () => void;
  /** Replies are spoken: always when the operator talks, else if they chose it. */
  speaks: () => boolean;
}

/** The browser's half of the agent: it does the file work and reports back to the server. */
export function useAgent({
  store: { latest, setJob, run },
  files: { addFiles, assign, patchDoc, place },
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
}: Needs) {
  const { lang } = account.settings;
  const [messages, setMessages] = useState<Message[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [thinking, setThinking] = useState(false);
  const stopper = useRef<AbortController | null>(null);
  const spent = useRef(0);
  const working = useRef<string | null>(null);

  const kindName = useCallback(
    (kind: string | null) =>
      kind && kind !== "other"
        ? inLang(lang, KIND[kind]) || kind
        : L("Paper", "ஆவணம்"),
    [L, lang],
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
  useEffect(
    () =>
      listenUsed((used) => {
        spent.current += used.reduce((n, u) => n + u.inr, 0);
        const id = working.current;
        if (id) editRun(id, (r) => ({ ...r, calls: [...r.calls, ...used] }));
      }),
    [editRun],
  );
  /** One paper: find it in the photo, straighten it, say what it is. Two models read it. */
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
        const fromEye = readAlone(eye.fields);
        const { fieldSource, fields: before, kind: byText } = doc()!;
        // Text inside a PDF is exact. What it does not name still comes from the reading.
        const exact = fieldSource === "pdf_text";
        const typed = exact || fieldSource === "typed";
        patchDoc(id, {
          page,
          kind: eye.kind === "other" ? (byText ?? "other") : eye.kind,
          side: eye.side,
          legible: eye.legible,
          cutOff: eye.cut_off,
          readings: { eye: fromEye },
          ...(exact ? { fields: { ...fromEye, ...before } } : {}),
          ...(typed ? {} : { fields: fromEye, fieldSource: "sarvam" as const }),
        });
        if (eye.kind === "photo" && !byHand)
          patchDoc(id, await portraitOf(doc()!, signal));
        if (eye.kind === "signature" && !byHand && !eye.turns) {
          const found = await signatureShape(doc()!);
          if (found) patchDoc(id, { page: found });
        }
        if (gone()) return { ...seen, ok: false, problem: "stopped" };
        patchDoc(id, await showClean(doc()!));
        if (!["photo", "signature"].includes(eye.kind)) {
          // The straight page is larger and clearer than the photo, so two models read that one.
          patchDoc(id, { stage: "reading" });
          const straight = await pageForReading(doc()!);
          const near = await api.read(straight, signal).catch((error) => {
            if (signal.aborted) throw error;
            return null; // The first reading still stands.
          });
          if (gone()) return { ...seen, ok: false, problem: "stopped" };
          if (near) {
            const fields = readTogether(fromEye, near.fields);
            patchDoc(id, {
              ...(doc()!.kind === "other" ? { kind: near.kind } : {}),
              readings: {
                eye: fields,
                ...(near.second ? { reader: filled(near.second) } : {}),
              },
              ...(exact ? { fields: { ...fields, ...before } } : {}),
              ...(typed ? {} : { fields }),
            });
          }
          // Where the two differ, the first look decides, and then Document AI.
          const open = () => findConflicts([doc()!]).length > 0;
          if (open()) patchDoc(id, settle(doc()!, fromEye));
          if (open()) {
            const third = await api.extract(straight, signal).catch(() => null);
            if (gone()) return { ...seen, ok: false, problem: "stopped" };
            if (third) patchDoc(id, settle(doc()!, third));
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
      if (!account.latest.current.readPapers) return refused("reading_is_off");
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
    [account.latest, judge, readOne, step],
  );

  /** Carries out what the agent asked for and reports the measured result. */
  const perform = useCallback(
    async (
      action: AgentAction,
      runId: string,
      signal: AbortSignal,
      requested: string,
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
              : `${name(action.requirement_id)}: ${inLang(lang, ERROR[problem])}`,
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
          // Whatever is still open can wait, so the way to the form is shown now.
          setJob((j) => ({ ...j, later: openItems(j) }));
          return [];
        case "customer_note": {
          const j = latest.current;
          if (!j.service) return [];
          const note = await api.note(jobFacts(j)!, action.language);
          setMessages((m) => [
            ...m,
            { who: "note", text: note.text, language: action.language },
          ]);
          return [];
        }
        case "open_tool": {
          const started = openTool(action.tool, action.target_kb, requested);
          setMessages((m) => [...m, started]);
          return [];
        }
        case "show_applications":
          setMessages((m) => [...m, { who: "register", shelf: action.shelf }]);
          return [];
        case "hand_to_portal": {
          // The portal is opened only once there is nothing left to ask.
          if (nextStep(latest.current, knownCustomer())?.type === "details") {
            line(
              key,
              L("Some details are still needed", "சில விவரங்கள் இன்னும் தேவை"),
              false,
            );
            return [];
          }
          // An invented customer is never taken to a real portal.
          const { service: s, trial } = latest.current;
          const url =
            s && (trial ? practiceFor(s) : s.apply_url || s.official_url);
          const name = await fillOnPortal(url);
          line(
            key,
            name
              ? L(`${name} is ready for the form`, `படிவம் நிரப்ப ${name} தயார்`)
              : L("No name was read yet", "பெயர் இன்னும் படிக்கப்படவில்லை"),
            Boolean(name),
          );
          return [];
        }
        case "confirm_clear":
          askToClear();
          return [];
      }
    },
    [
      L,
      assign,
      askToClear,
      fillOnPortal,
      lang,
      latest,
      openService,
      knownCustomer,
      openTool,
      readDocs,
      setAnswer,
      setJob,
      step,
    ],
  );

  /**
   * One goal, worked on until it is done or needs the operator. The agent plans on the server,
   * the browser does the file work, and what happened goes back to the agent.
   */
  const ask = useCallback(
    async (
      text: string,
      files: File[] = [],
      /** What the operator typed, when AI gets less than that. */
      shown = text,
    ): Promise<string | null> => {
      const sent = text === shown ? {} : { sent: text };
      const current = run.current;
      const alive = () => current === run.current;
      hush();
      setThinking(true);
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
      // The conversation so far gives a short message its meaning. Pressed buttons are left out,
      // because they may hold a name or a date from the papers.
      const history = messages
        .flatMap((m) =>
          (m.who === "you" || m.who === "ai") && m.said
            ? [
                {
                  who: m.who,
                  text: ((m.who === "you" && m.sent) || m.text).slice(0, 500),
                },
              ]
            : [],
        )
        .filter((m) => m.text.trim())
        .slice(-10);
      const onScreen = () =>
        nextText(nextStep(latest.current, knownCustomer()), lang).slice(0, 600);
      try {
        const before = new Set(latest.current.docs.map((d) => d.id));
        if (!files.length)
          setMessages((m) => [
            ...m,
            { who: "you", text: shown, said: true, ...sent },
          ]);
        const failed = files.length ? await addFiles(files) : [];
        if (!alive()) return null;
        const added = latest.current.docs.filter((d) => !before.has(d.id));
        if (files.length)
          setMessages((m) => [
            ...m,
            {
              who: "you",
              text: shown,
              docs: added.map((d) => d.id),
              names: added.map((d) => d.name),
              said: true,
              ...sent,
            },
            ...failed.map((f) => ({
              who: "problem" as const,
              text: `${f.name}: ${inLang(lang, ERROR[f.code])}`,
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
        // The text of a PDF is known already. AI still looks at the page for the rest.
        const unread = added.filter(
          (d) =>
            d.stage !== "read" ||
            (d.fieldSource === "pdf_text" && account.latest.current.readPapers),
        );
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
        const sources = new Map<string, Source>();
        for (let round = 0; round < 4; round++) {
          if (!alive()) return null;
          if (stop.signal.aborted) break;
          if (spent.current >= account.latest.current.caseLimit)
            throw new ApiError("case_limit");
          const j = latest.current;
          const open = openDifferences(j);
          const result = await api.agent(
            {
              text,
              lang,
              state: account.latest.current.state,
              model: account.latest.current.agentModel,
              service_id: j.service?.id ?? null,
              answers: j.answers,
              // Only questions of the checklist. Differences hold names and dates.
              later: (j.service?.questions ?? [])
                .flatMap((q) => [q.id, "stop-" + q.id])
                .filter((x) => j.later.includes(x)),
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
              history,
              missing_details: j.service?.requirements.length
                ? missingDetails(j.service, personOf(j, knownCustomer()).fields)
                : [],
              on_screen: onScreen(),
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
                  ...(e.about ? { about: e.about } : {}),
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
          result.sources?.forEach((s) => sources.set(s.url, s));
          seen = [];
          for (const action of result.actions) {
            if (!alive()) return null;
            seen.push(...(await perform(action, id, stop.signal, shown)));
          }
          if (!seen.length) break;
        }
        if (!alive()) return null;
        if (stop.signal.aborted) {
          finish("stopped");
          return null;
        }
        finish("done");
        if (reply)
          setMessages((m) => [
            ...m,
            {
              who: "ai",
              text: reply,
              sources: [...sources.values()],
              said: true,
            },
          ]);
        const spoken = [reply, onScreen()]
          .filter(Boolean)
          .join(" ")
          .slice(0, 900);
        if (spoken && speaks()) void say(spoken);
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
          { who: "problem", text: inLang(lang, ERROR[code]) },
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
      speaks,
      step,
    ],
  );

  /** Files from anywhere on the page. With AI they are read; without it they are only cleaned. */
  const take = useCallback(
    async (files: File[], shown = "", text = forAi(shown)) => {
      if (!files.length) return;
      if (ai === "live") return void (await ask(text, files, shown));
      const current = run.current;
      setThinking(true);
      const before = new Set(latest.current.docs.map((d) => d.id));
      const failed = await addFiles(files);
      const added = latest.current.docs.filter((d) => !before.has(d.id));
      setMessages((m) => [
        ...m,
        ...(added.length
          ? [
              {
                who: "you" as const,
                text: shown,
                docs: added.map((d) => d.id),
                names: added.map((d) => d.name),
              },
            ]
          : []),
        ...failed.map((f) => ({
          who: "problem" as const,
          text: `${f.name}: ${inLang(lang, ERROR[f.code])}`,
        })),
      ]);
      for (const d of added) {
        patchDoc(d.id, await showClean(d));
        await place(d.id);
      }
      if (current !== run.current) return;
      setThinking(false);
      if (added.length)
        setMessages((m) => [
          ...m,
          {
            who: "ai",
            text: L(
              `I straightened and sorted ${added.length} papers on this computer.`,
              `${added.length} ஆவணங்களை இந்தக் கணினியிலேயே நேராக்கி வகைப்படுத்தினேன்.`,
            ),
          },
        ]);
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
      editRun(id, (r) => ({
        ...r,
        state: stop.signal.aborted ? "stopped" : "done",
        ms: Math.round(performance.now() - started),
      }));
    },
    [editRun, readDocs],
  );

  /** Adds lines the app itself knows, such as a tapped reply. */
  const post = useCallback(
    (...items: Message[]) => setMessages((m) => [...m, ...items]),
    [],
  );
  const stop = useCallback(() => {
    stopper.current?.abort();
  }, []);
  /** Ends any work and forgets the talk, or puts back a saved one. */
  const reset = useCallback(
    (
      kept: { messages: Message[]; runs: Run[] } = { messages: [], runs: [] },
    ) => {
      stop();
      spent.current = kept.runs
        .flatMap((r) => r.calls)
        .reduce((n, c) => n + c.inr, 0);
      setMessages(kept.messages);
      setRuns(kept.runs);
      setThinking(false);
    },
    [stop],
  );

  return {
    messages,
    runs,
    thinking,
    ask,
    take,
    readAgain,
    post,
    stop,
    reset,
    kindName,
  };
}
