import { useCallback, useEffect, useRef, useState } from "react";
import { api, setKey } from "./api";
import { go } from "./router";
import { DEFAULTS, type Settings } from "./settings";
import * as vault from "./vault";

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

/** Where sign-in stands: which kind of account this server uses, or why that is not known. */
export type Door = "loading" | "down" | "cloud" | "device";

/** Settings live in memory while signed in, and are kept sealed on this computer. */
export function useAccount() {
  const [session, setSession] = useState<vault.Session | null>(null);
  const [settings, setLocal] = useState<Settings>(DEFAULTS);
  const [door, setDoor] = useState<Door>("loading");
  const [google, setGoogle] = useState(false);
  const latest = useRef(settings);
  const active = useRef<vault.Session | null>(null);
  /** Chosen before sign-in finished, such as the language. It is kept once there is an account. */
  const early = useRef<Partial<Settings>>({});
  const apply = useCallback((next: Settings) => {
    latest.current = next;
    setKey(next.apiKey);
    setLocal(next);
  }, []);

  const change = useCallback(
    (patch: Partial<Settings>) => {
      apply({ ...latest.current, ...patch });
      if (active.current)
        void vault
          .put(active.current, "settings", bytes(latest.current))
          .catch(() => undefined);
      else early.current = { ...early.current, ...patch };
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
      const chosen = early.current;
      early.current = {};
      // On a new computer the details from sign-up are the first ones.
      const { centre, phone, state } = s.account;
      const own = {
        ...(centre ? { centre } : {}),
        ...(phone ? { phone } : {}),
        ...(state ? { state } : {}),
      };
      apply({ ...latest.current, ...own, ...saved, ...chosen, ...first });
      if (first || Object.keys(chosen).length)
        await vault.put(s, "settings", bytes(latest.current));
    },
    [apply],
  );

  const leave = useCallback(() => {
    active.current = null;
    setSession(null);
    apply({ ...DEFAULTS, lang: latest.current.lang });
  }, [apply]);

  /** Enters with the online session in this browser's cookies. */
  const enterCloud = useCallback(async () => {
    await enter(await vault.cloudSession(await api.session()));
    if (location.pathname.startsWith("/signin")) go("/");
  }, [enter]);

  const openDoor = useCallback(async () => {
    setDoor("loading");
    try {
      const found = await api.accountOptions();
      setGoogle(found.google);
      // Signed in already, for example after a refresh of the page.
      if (found.accounts === "cloud") await enterCloud().catch(() => undefined);
      setDoor(found.accounts);
    } catch {
      setDoor("down");
    }
  }, [enterCloud]);
  useEffect(() => void openDoor(), [openDoor]);

  return {
    session,
    settings,
    latest,
    change,
    enter,
    leave,
    door,
    google,
    openDoor,
    enterCloud,
  };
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
