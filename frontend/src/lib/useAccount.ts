import { useCallback, useEffect, useRef, useState } from "react";
import { setKeys } from "./api";
import { DEFAULTS, type Settings } from "./settings";
import * as vault from "./vault";

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

/** Settings live in memory. For a signed-in operator they are also kept, sealed. */
export function useAccount() {
  const [session, setSession] = useState<vault.Session | null>(null);
  const [settings, setLocal] = useState<Settings>(DEFAULTS);
  const latest = useRef(settings);
  const active = useRef<vault.Session | null>(null);
  const apply = useCallback((next: Settings) => {
    latest.current = next;
    setKeys(next.apiKey, next.accessCode);
    setLocal(next);
  }, []);

  const change = useCallback(
    (patch: Partial<Settings>) => {
      apply({ ...latest.current, ...patch });
      if (active.current)
        void vault
          .put(active.current, "settings", bytes(latest.current))
          .catch(() => undefined);
    },
    [apply],
  );

  const enter = useCallback(
    async (s: vault.Session, first?: Partial<Settings>) => {
      const kept = first ? null : await vault.get(s, "settings");
      const saved: Partial<Settings> = kept
        ? (JSON.parse(new TextDecoder().decode(kept)) as Partial<Settings>)
        : {};
      active.current = s;
      setSession(s);
      apply({ ...latest.current, ...saved, ...first });
      if (first) await vault.put(s, "settings", bytes(latest.current));
    },
    [apply],
  );

  const leave = useCallback(() => {
    active.current = null;
    setSession(null);
    apply({ ...DEFAULTS, lang: latest.current.lang });
  }, [apply]);

  return { session, settings, latest, change, enter, leave };
}

/** Calls `lock` after some minutes without a key press, touch or click. */
export function useIdle(minutes: number, on: boolean, lock: () => void) {
  useEffect(() => {
    if (!on || !minutes) return;
    let last = Date.now();
    const seen = () => (last = Date.now());
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => addEventListener(e, seen, { passive: true }));
    // Compared with the clock, so a computer waking from sleep locks at once.
    const timer = setInterval(() => {
      if (Date.now() - last > minutes * 60_000) lock();
    }, 5_000);
    return () => {
      clearInterval(timer);
      events.forEach((e) => removeEventListener(e, seen));
    };
  }, [minutes, on, lock]);
}
