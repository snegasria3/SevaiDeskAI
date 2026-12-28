import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { fromCase, sameCustomer } from "./customers";
import type { Customer } from "./details";
import {
  chooseInExtension,
  findExtension,
  forgetExtension,
  onExtension,
  openInExtension,
  openPanel,
  syncExtension,
  type LinkFacts,
} from "./extension";
import { personOf } from "./nextStep";
import { copyOf } from "./prepare";
import type { Settings } from "./settings";
import type { AiMode, Doc } from "./types";
import type { CaseStore } from "./useCaseStore";
import * as vault from "./vault";

/** The operator's customers: sealed on this computer, and lent to the extension while signed in. */
export function useCustomers(
  session: vault.Session | null,
  settings: Settings,
  ai: AiMode,
  store: CaseStore,
) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [ready, setReady] = useState(false);
  /** undefined until the page has looked for it. */
  const [extension, setExtension] = useState<boolean | undefined>(undefined);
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
        await vault.put(session, "customer/" + c.id, await vault.pack(c));
      const ids = new Set(list.map((c) => c.id));
      show([...list, ...latest.current.filter((c) => !ids.has(c.id))]);
    },
    [session, show],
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
      centre: session.account.centre,
    },
    lang: settings.lang,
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
        const changed = await syncExtension(
          link.current,
          latest.current,
          saved,
        );
        setExtension(changed !== null);
        saved = [];
        if (!changed?.length) continue;
        await saveCustomers(
          changed.map(({ id, at, fields, guessed }) => ({
            id,
            at,
            fields,
            guessed,
            files: latest.current.find((c) => c.id === id)?.files ?? [],
          })),
        );
        // With the time, so a change made while this one was saved is not lost.
        saved = changed.flatMap((c) => [c.id, `${c.id}@${c.at}`]);
        again.current = true;
      }
    } finally {
      busy.current = false;
    }
  }, [saveCustomers]);

  useEffect(() => {
    if (!session || !ready) return;
    const timer = setTimeout(() => void share(), 250);
    return () => clearTimeout(timer);
  }, [session, ready, customers, ai, settings.lang, settings.apiKey, share]);
  useEffect(() => {
    void findExtension().then((found) =>
      setExtension((now) => now ?? Boolean(found)),
    );
    return onExtension(() => {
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
    () => sameCustomer(latest.current, personOf(store.latest.current, null)),
    [store],
  );
  /**
   * Turns the open case into a customer, chooses it in the extension and, given an address, opens
   * the portal with the assistant beside it. Returns the name, or null when none was read.
   */
  const fillOnPortal = useCallback(
    async (url: string | null): Promise<string | null> => {
      // Browsers open a side panel only at once after a press, so this cannot wait.
      if (url && extension) openPanel();
      const { docs, outputs, service, details } = store.latest.current;
      const used = new Set(Object.values(outputs).flatMap((o) => o.docIds));
      const copies: { doc: Doc; blob: Blob }[] = [];
      for (const doc of docs.filter(
        (d) => d.role === "applicant" && !used.has(d.id),
      )) {
        const blob = await copyOf(doc).catch(() => null);
        if (blob) copies.push({ doc, blob });
      }
      const build = (known: Customer | null) =>
        fromCase(docs, outputs, service, known, copies, details);
      const known = sameCustomer(latest.current, build(null));
      const customer = build(known);
      const { name, name_ta } = customer.fields;
      if (!name) return null;
      if (/[\u0b80-\u0bff]/.test(name)) customer.fields.name_ta ||= name;
      else if (!name_ta && ai === "live" && settings.readPapers) {
        // A form may want the name in Tamil too. The operator sees it before it is used.
        const tamil = await api.tamilName(name).catch(() => null);
        if (tamil?.name) {
          customer.fields.name_ta = tamil.name;
          customer.guessed = ["name_ta"];
        }
      }
      await saveCustomers([customer]);
      // The operator does not wait for this. Without the extension it only times out.
      void share().then(() =>
        url
          ? openInExtension(customer.id, url)
          : chooseInExtension(customer.id),
      );
      return name;
    },
    [ai, extension, saveCustomers, settings.readPapers, share, store],
  );

  return {
    customers,
    extension,
    saveCustomers,
    removeCustomer,
    fillOnPortal,
    knownCustomer,
    chooseCustomer: chooseInExtension,
  };
}
