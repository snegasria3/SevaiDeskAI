import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { api } from "./api";
import { fromCase } from "./customers";
import type { Customer } from "./details";
import {
  chooseInExtension,
  findExtension,
  forgetExtension,
  isOld,
  onExtension,
  openInExtension,
  openPanel,
  syncExtension,
  type LinkFacts,
  type SentForm,
  type Waiting,
} from "./extension";
import { feesOf } from "./useOfficial";
import { customerOf } from "./nextStep";
import { copyOf } from "./prepare";
import type { Settings } from "./settings";
import type { AiMode, Doc, Lang } from "./types";
import type { CaseStore } from "./useCaseStore";
import * as vault from "./vault";

/** The operator's customers: sealed on this computer, and lent to the extension while signed in. */
export function useCustomers(
  session: vault.Session | null,
  settings: Settings,
  /** The name of the centre, as customers know it. */
  shop: string,
  /** What customers speak. */
  spoken: Lang,
  ai: AiMode,
  store: CaseStore,
  /** Writes an application that a portal accepted into the register. */
  onSent: RefObject<(form: SentForm) => Promise<void>>,
) {
  /** Applications that wait for the office. The extension looks for news about them. */
  const waiting = useRef<Waiting[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [ready, setReady] = useState(false);
  /** undefined until the page has looked for it. */
  const [extension, setExtension] = useState<boolean | undefined>(undefined);
  /** The extension in this browser is from before the last change. */
  const [extensionOld, setExtensionOld] = useState(false);
  const latest = useRef(customers);
  const show = useCallback((list: Customer[]) => {
    latest.current = [...list].sort((a, b) => b.at - a.at);
    setCustomers(latest.current);
  }, []);

  useEffect(() => {
    setReady(false);
    show([]);
    if (!session) return;
    let live = true;
    void (async () => {
      const found: Customer[] = [];
      for (const name of await vault.names(session, "customer/")) {
        const raw = await vault.get(session, name).catch(() => null);
        if (raw) found.push(vault.unpack(raw) as Customer);
      }
      if (!live) return;
      show(found);
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [session, show]);

  const saveCustomers = useCallback(
    async (list: Customer[]) => {
      if (!session) return;
      for (const c of list)
        if (!c.trial && settings.keepWork)
          await vault.put(session, "customer/" + c.id, await vault.pack(c));
      const ids = new Set(list.map((c) => c.id));
      show([...list, ...latest.current.filter((c) => !ids.has(c.id))]);
    },
    [session, settings.keepWork, show],
  );
  const removeCustomer = useCallback(
    async (id: string) => {
      if (!session) return;
      await vault.drop(session, "customer/" + id);
      show(latest.current.filter((c) => c.id !== id));
    },
    [session, show],
  );

  // One hand-over at a time. A change that comes meanwhile starts another one afterwards.
  const busy = useRef(false);
  const again = useRef(false);
  const link = useRef<LinkFacts | null>(null);
  link.current = session && {
    operator: {
      id: session.account.id,
      name: session.account.name,
      centre: shop,
      phone: settings.phone,
    },
    lang: settings.lang,
    spoken,
    state: settings.state,
    ai,
    apiKey: settings.apiKey,
  };
  const share = useCallback(async () => {
    again.current = true;
    if (busy.current) return;
    busy.current = true;
    let saved: string[] = [];
    try {
      while (again.current && link.current) {
        again.current = false;
        const back = await syncExtension(
          link.current,
          latest.current,
          saved,
          waiting.current,
        );
        setExtension(back !== null);
        saved = [];
        if (!back?.changed.length && !back?.sent.length) continue;
        const { changed, sent } = back;
        await saveCustomers(
          changed.map(({ id, at, fields, guessed }) => ({
            files: [],
            ...latest.current.find((c) => c.id === id),
            id,
            at,
            fields,
            guessed,
          })),
        );
        // The newest stands first there. What was paid comes after what was submitted.
        for (const form of [...sent].reverse()) await onSent.current(form);
        // With the time, so a change made while this one was saved is not lost.
        saved = [
          ...changed.flatMap((c) => [c.id, `${c.id}@${c.at}`]),
          ...sent.map((s) => "sent@" + s.id),
        ];
        again.current = true;
      }
    } finally {
      busy.current = false;
    }
  }, [onSent, saveCustomers]);

  useEffect(() => {
    if (!session || !ready) return;
    const timer = setTimeout(() => void share(), 250);
    return () => clearTimeout(timer);
  }, [
    session,
    ready,
    customers,
    ai,
    shop,
    spoken,
    settings.phone,
    settings.state,
    settings.lang,
    settings.apiKey,
    share,
  ]);
  const watchFor = useCallback(
    (list: Waiting[]) => {
      if (JSON.stringify(list) === JSON.stringify(waiting.current)) return;
      waiting.current = list;
      if (session && ready) void share();
    },
    [ready, session, share],
  );
  useEffect(() => {
    const look = () =>
      findExtension().then((found) => {
        if (found) setExtensionOld(isOld(found.version));
        setExtension((now) => now ?? Boolean(found));
      });
    void look();
    return onExtension((type) => {
      if (type === "ready") void look();
      if (session && ready) void share();
      else setExtension(true);
    });
  }, [ready, session, share]);
  // Signing out empties the extension. Closing or reloading the page does not.
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !session) void forgetExtension();
    was.current = Boolean(session);
  }, [session]);

  /** The saved customer whom the open case is about, if there is one. */
  const knownCustomer = useCallback(
    () => customerOf(store.latest.current, latest.current),
    [store],
  );
  /** The open case as a customer, with clean copies of the papers. null when no name was read. */
  const fromOpenCase = useCallback(async (): Promise<Customer | null> => {
    const { docs, outputs, service, details, trial } = store.latest.current;
    const used = new Set(Object.values(outputs).flatMap((o) => o.docIds));
    const copies: { doc: Doc; blob: Blob }[] = [];
    for (const doc of docs) {
      const picture = doc.kind === "photo" || doc.kind === "signature";
      if (doc.role !== "applicant" || (used.has(doc.id) && !picture)) continue;
      const blob = await copyOf(doc).catch(() => null);
      if (blob) copies.push({ doc, blob });
    }
    const known = knownCustomer();
    const made = fromCase(docs, outputs, service, known, copies, details);
    if (trial) made.trial = true;
    if (service) made.wants = service.id;
    return made.fields.name ? made : null;
  }, [knownCustomer, store]);
  /** Joins a case to its customer, so the next papers go to the same record. */
  const join = useCallback(
    (id: string) =>
      store.setJob((j) => (j.customer === id ? j : { ...j, customer: id })),
    [store],
  );
  /** Saves the open case as a customer. `known` says whether they were on the list before. */
  const keepCustomer = useCallback(async () => {
    const current = store.run.current;
    const known = knownCustomer() !== null;
    const customer = await fromOpenCase();
    if (!customer || current !== store.run.current) return null;
    await saveCustomers([customer]);
    join(customer.id);
    return { id: customer.id, known };
  }, [fromOpenCase, join, knownCustomer, saveCustomers, store]);
  /**
   * Saves the customer of the open case, chooses them in the extension and, given an address,
   * opens the portal with the assistant beside it. Returns the name, or null when none was read.
   */
  const fillOnPortal = useCallback(
    async (url: string | null): Promise<string | null> => {
      // Browsers open a side panel only at once after a press, so this cannot wait.
      if (url && extension) openPanel();
      const customer = await fromOpenCase();
      if (!customer) return null;
      const { name, name_ta } = customer.fields;
      if (/[\u0b80-\u0bff]/.test(name)) customer.fields.name_ta ||= name;
      else if (
        !customer.trial &&
        !name_ta &&
        ai === "live" &&
        settings.readPapers
      ) {
        // A form may want the name in Tamil too. The operator sees it before it is used.
        const tamil = await api.tamilName(name).catch(() => null);
        if (tamil?.name) {
          customer.fields.name_ta = tamil.name;
          customer.guessed = ["name_ta"];
        }
      }
      await saveCustomers([customer]);
      join(customer.id);
      const app = store.caseId.current;
      const { service } = store.latest.current;
      const about = async () => ({
        service: service?.id ?? "",
        label: service
          ? { en: service.label_en, ta: service.label_ta }
          : undefined,
        fees: service ? await feesOf(service) : [],
      });
      // The operator does not wait for this. Without the extension it only times out.
      void Promise.all([about(), share()]).then(([facts]) =>
        url
          ? openInExtension(customer.id, url, app, facts)
          : chooseInExtension(customer.id),
      );
      return name;
    },
    [
      ai,
      extension,
      fromOpenCase,
      join,
      saveCustomers,
      settings.readPapers,
      share,
      store,
    ],
  );

  return {
    customers,
    extension,
    extensionOld,
    saveCustomers,
    removeCustomer,
    keepCustomer,
    fillOnPortal,
    knownCustomer,
    customersReady: ready,
    watchFor,
    chooseCustomer: chooseInExtension,
  };
}
