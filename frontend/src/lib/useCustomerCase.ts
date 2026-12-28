import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Job, Message } from "./case";
import type { Conflict } from "./compare";
import { papersToReuse } from "./customers";
import type { Customer } from "./details";
import { showClean } from "./prepare";
import { go } from "./router";
import type { CaseStore } from "./useCaseStore";
import type { useCustomers } from "./useCustomers";
import type { useFiles } from "./useFiles";

interface Needs {
  store: CaseStore;
  job: Job;
  person: Customer;
  openConflicts: Conflict[];
  files: ReturnType<typeof useFiles>;
  clients: ReturnType<typeof useCustomers>;
  keeps: boolean;
  /** Something is still being read or prepared. */
  busy: boolean;
  messages: Message[];
  post: (...items: Message[]) => void;
  openService: (id: string) => Promise<boolean>;
  newCase: () => Promise<boolean>;
}

/**
 * Joins the open case and the customer list. The operator never has to save by hand: once the
 * papers name somebody for certain, that person is on the list, and their papers can be used
 * again next time.
 */
export function useCustomerCase({
  store: { latest, setJob, run },
  job,
  person,
  openConflicts,
  files: { addFiles, patchDoc, place },
  clients: { customers, customersReady, keepCustomer, removeCustomer },
  keeps,
  busy,
  messages,
  post,
  openService,
  newCase,
}: Needs) {
  const { name, mobile, date_of_birth, aadhaar } = person.fields;
  const started =
    job.docs.some((d) => d.stage === "read") ||
    Object.keys(job.details).length > 0;
  const certain =
    Boolean(name && (mobile || date_of_birth || aadhaar)) &&
    !openConflicts.some(
      (c) => c.role === "applicant" && c.field !== "father_name",
    );
  const wanted =
    keeps &&
    customersReady &&
    !busy &&
    !job.trial &&
    !job.unlisted &&
    started &&
    certain;
  /** Changes with everything that is kept about a customer. */
  const mark = useMemo(
    () =>
      JSON.stringify([
        job.details,
        job.docs.map((d) => [d.id, d.kind, d.role, d.requirementId, d.fields]),
        Object.values(job.outputs).map((o) => [o.requirementId, o.blob.size]),
      ]),
    [job.details, job.docs, job.outputs],
  );
  const kept = useRef("");
  const talk = useRef(messages);
  useEffect(() => {
    talk.current = messages;
  }, [messages]);
  useEffect(() => {
    if (!wanted || kept.current === mark) return;
    const timer = setTimeout(() => {
      kept.current = mark;
      void keepCustomer().then((saved) => {
        if (!saved) return;
        const told = talk.current.some(
          (m) => m.who === "customer" && m.customer === saved.id,
        );
        const state = saved.known ? "known" : "saved";
        if (!told) post({ who: "customer", customer: saved.id, state });
      });
    }, 1_200);
    return () => clearTimeout(timer);
  }, [keepCustomer, mark, post, wanted]);

  /** Puts saved papers of this customer into the open case. They are not read again. */
  const bringPapers = useCallback(
    async (c: Customer) => {
      const current = run.current;
      for (const f of papersToReuse(c, latest.current.service)) {
        const { service, docs } = latest.current;
        const own = f.service === service?.id ? f.need : undefined;
        const there = docs.some((d) =>
          own
            ? d.requirementId === own
            : d.kind === f.kind && d.role === "applicant",
        );
        if (there) continue;
        const before = new Set(docs.map((d) => d.id));
        const blob = f.master ?? f.blob;
        await addFiles([new File([blob], f.name, { type: blob.type })], own);
        if (current !== run.current) return;
        const doc = latest.current.docs.find((d) => !before.has(d.id));
        if (!doc) continue;
        const read = f.read && {
          fields: { ...doc.fields, ...f.read },
          fieldSource: "sarvam" as const,
          stage: "read" as const,
        };
        patchDoc(doc.id, { kind: f.kind, ...read });
        patchDoc(doc.id, await showClean({ ...doc, kind: f.kind }));
        if (current !== run.current) return;
        await place(doc.id);
      }
    },
    [addFiles, latest, patchDoc, place, run],
  );

  /** A new application for somebody on the list, with their papers already in it. */
  const startFor = useCallback(
    async (
      c: Customer,
      serviceId?: string,
      /** What the operator said to start it. */
      first: Message[] = [],
    ): Promise<boolean> => {
      if (!(await newCase())) return false;
      const born = c.fields.date_of_birth;
      const details: Record<string, string> = born
        ? { date_of_birth: born }
        : {};
      setJob((j) => ({
        ...j,
        customer: c.id,
        // It answers questions about age, also when no saved paper shows it.
        details,
        ...(c.trial ? { trial: true } : {}),
      }));
      post(...first, { who: "customer", customer: c.id, state: "started" });
      go("/");
      if (serviceId) await openService(serviceId);
      await bringPapers(c);
      return true;
    },
    [bringPapers, newCase, openService, post, setJob],
  );

  /** Takes a customer off the list. The open case then leaves them off, too. */
  const forgetCustomer = useCallback(
    async (id: string) => {
      setJob((j) =>
        j.customer === id ? { ...j, customer: undefined, unlisted: true } : j,
      );
      await removeCustomer(id);
    },
    [removeCustomer, setJob],
  );
  const customer = customers.find((c) => c.id === job.customer) ?? null;

  return { customer, bringPapers, startFor, removeCustomer: forgetCustomer };
}
