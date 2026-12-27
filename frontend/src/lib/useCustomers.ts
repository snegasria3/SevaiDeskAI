import { useCallback, useEffect, useRef, useState } from "react";
import { fromCase, sameCustomer } from "./customers";
import type { Customer } from "./details";
import {
  chooseInExtension,
  findExtension,
  forgetExtension,
  onExtension,
  syncExtension,
  type LinkFacts,
} from "./extension";
import type { Settings } from "./settings";
import type { AiMode } from "./types";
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
    accessCode: settings.accessCode,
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
          changed.map(({ id, at, fields }) => ({
            id,
            at,
            fields,
            files: latest.current.find((c) => c.id === id)?.files ?? [],
          })),
        );
        saved = changed.map((c) => c.id);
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
  }, [
    session,
    ready,
    customers,
    ai,
    settings.lang,
    settings.apiKey,
    settings.accessCode,
    share,
  ]);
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

  /** Turns the open case into a customer and chooses it in the extension. Returns the name. */
  const handToPortal = useCallback(async (): Promise<string | null> => {
    const { docs, outputs, service } = store.latest.current;
    const fresh = fromCase(docs, outputs, service, null);
    if (!fresh.fields.name) return null;
    const known = sameCustomer(latest.current, fresh);
    const customer = known ? fromCase(docs, outputs, service, known) : fresh;
    await saveCustomers([customer]);
    // The operator does not wait for this. Without the extension it only times out.
    void share().then(() => chooseInExtension(customer.id));
    return customer.fields.name;
  }, [saveCustomers, share, store]);

  return {
    customers,
    extension,
    saveCustomers,
    removeCustomer,
    handToPortal,
    chooseCustomer: chooseInExtension,
  };
}
