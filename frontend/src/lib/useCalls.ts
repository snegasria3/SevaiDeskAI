import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { Application } from "./applications";
import { callWords, canCall, goodHour, mobileOf, NEWS } from "./calls";
import { errorCode } from "./case";
import type { Customer } from "./details";
import type { Settings } from "./settings";
import { loadLang, type Lang } from "./lang";

/** Seconds in which the operator can stop a call that starts by itself. */
const COUNTDOWN = 10;

export interface Ringing {
  application: string;
  person: string;
  stage: "countdown" | "calling" | "placed" | "failed";
  left: number;
  code?: string;
}

interface Needs {
  settings: Settings;
  customers: Customer[];
  /** The name of the centre, which the voice says first. */
  shop: string;
  /** The language of a call that starts by itself. */
  spoken: Lang;
  changeApplication: (id: string, part: Partial<Application>) => Promise<void>;
}

/** Calls to customers. One at a time, and only through the operator's own calling agent. */
export function useCalls({
  settings,
  customers,
  shop,
  spoken,
  changeApplication,
}: Needs) {
  const [ringing, setRinging] = useState<Ringing | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const account = settings.calls;
  const mobileFor = useCallback(
    (a: Application) =>
      mobileOf(customers.find((c) => c.id === a.customer)?.fields.mobile),
    [customers],
  );
  const endCall = useCallback(() => {
    clearInterval(timer.current);
    setRinging(null);
  }, []);
  useEffect(() => () => clearInterval(timer.current), []);

  const ring = useCallback(
    async (a: Application, lang: Lang = spoken) => {
      clearInterval(timer.current);
      const to = mobileFor(a);
      // An invented customer has no phone. The number may belong to somebody real.
      if (a.trial || !to || !canCall(account)) return;
      const now = { application: a.id, person: a.person, left: 0 };
      setRinging({ ...now, stage: "calling" });
      try {
        await loadLang(lang);
        await api.call(account, to, callWords(a, shop, lang), lang);
        setRinging({ ...now, stage: "placed" });
        timer.current = setInterval(endCall, 7_000);
        await changeApplication(a.id, {
          told: { status: a.status, at: Date.now() },
        });
      } catch (error) {
        setRinging({ ...now, stage: "failed", code: errorCode(error) });
      }
    },
    [account, changeApplication, endCall, mobileFor, shop, spoken],
  );

  /** There is news about an application. The customer is rung after a short countdown. */
  const callWithNews = useCallback(
    (a: Application) => {
      if (
        a.trial ||
        !account.auto ||
        !canCall(account) ||
        !NEWS.includes(a.status) ||
        a.told?.status === a.status ||
        !mobileFor(a) ||
        !goodHour(new Date())
      )
        return;
      clearInterval(timer.current);
      let left = COUNTDOWN;
      const show = () =>
        setRinging({
          application: a.id,
          person: a.person,
          stage: "countdown",
          left,
        });
      show();
      timer.current = setInterval(() => {
        left -= 1;
        if (left > 0) return show();
        void ring(a);
      }, 1_000);
    },
    [account, mobileFor, ring],
  );
  return { ringing, ring, endCall, callWithNews, mobileFor, shop };
}
