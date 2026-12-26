import { useState, useEffect, useRef } from "react";
import { api, type Language } from "./api";

type Runtime = {
  lastError?: unknown;
  sendMessage: (
    id: string,
    message: unknown,
    cb: (r?: { ok: boolean }) => void,
  ) => void;
};
const pairKey = "sevai-extension";
function message(id: string, payload: unknown) {
  return new Promise<void>((resolve, reject) => {
    const runtime = (window as Window & { chrome?: { runtime?: Runtime } })
      .chrome?.runtime;
    if (!runtime?.sendMessage || !/^[a-p]{32}$/.test(id)) {
      reject(Error());
      return;
    }
    const timer = setTimeout(() => reject(Error()), 2500);
    runtime.sendMessage(id, payload, (r) => {
      clearTimeout(timer);
      if (runtime.lastError || !r?.ok) reject(Error());
      else resolve();
    });
  });
}
export function Handoff({
  job,
  lang,
  source,
  confirmed,
  includeDob = false,
}: {
  job: { id: string; version: number };
  lang: Language;
  source?: "income" | "intake" | "centre";
  confirmed: boolean;
  includeDob?: boolean;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [id, setId] = useState(() => localStorage.getItem(pairKey) ?? "");
  const [state, setState] = useState<
    "idle" | "ready" | "transferred" | "error" | "busy"
  >("idle");
  const serial = useRef(0);
  useEffect(() => {
    const clear = () => {
      serial.current++;
      const paired = localStorage.getItem(pairKey);
      if (paired)
        void message(paired, { type: "CLEAR_JOB", v: 1 }).catch(() => {
          sessionStorage.setItem("clear-warning", "1");
        });
    };
    window.addEventListener("pagehide", clear);
    return () => {
      window.removeEventListener("pagehide", clear);
      clear();
    };
  }, [job.id, job.version, confirmed, source]);
  async function pair() {
    const sequence = ++serial.current;
    setState("busy");
    try {
      await message(id, { type: "PING", v: 1 });
      if (sequence !== serial.current) return;
      localStorage.setItem(pairKey, id);
      await message(id, { type: "CLEAR_JOB", v: 1 });
      sessionStorage.removeItem("clear-warning");
      if (sequence === serial.current) setState("ready");
    } catch {
      if (sequence === serial.current) setState("error");
    }
  }
  async function transfer() {
    if (!confirmed || !source) return;
    const sequence = ++serial.current;
    setState("busy");
    try {
      const body = await api(
        source === "centre"
          ? "v1/applications/" + job.id + "/handoff"
          : "jobs/" + job.id + "/studio/review/handoff?version=" + job.version,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            source === "centre"
              ? {
                  confirmed,
                  version: job.version,
                  include_service: true,
                  include_dob: includeDob,
                }
              : { confirmed, source },
          ),
        },
      );
      if (sequence !== serial.current) return;
      await message(id, body);
      if (sequence === serial.current) setState("transferred");
    } catch {
      if (sequence === serial.current) setState("error");
    }
  }
  return (
    <details className="note">
      <summary>{t("Chrome பயிற்சி இணைப்பு", "Chrome training transfer")}</summary>
      <small>
        {t(
          "பயிற்சிப் பக்கத்திற்கு சரிபார்த்த மாதிரி விவரங்கள் மட்டும். பணியை மூடினால் இணைப்பு நீங்கும்.",
          "Only reviewed sample fields go to the local fixture. Closing the job clears the transfer.",
        )}
      </small>
      <label>
        Extension ID
        <input
          type="text"
          autoComplete="off"
          value={id}
          maxLength={32}
          disabled={state === "busy" || state === "transferred"}
          onChange={(e) => {
            setId(e.target.value.trim());
            setState("idle");
          }}
        />
      </label>
      <div className="tools">
        <button
          disabled={state === "busy" || !/^[a-p]{32}$/.test(id)}
          onClick={pair}
        >
          {state === "transferred" ? t("அழி", "Clear") : t("இணை", "Pair")}
        </button>
        <button disabled={!confirmed || state !== "ready"} onClick={transfer}>
          {t("மாதிரி விவரங்களை அனுப்பு", "Send sample name and details")}
        </button>
      </div>
      <div aria-live="polite">
        {state === "error" || sessionStorage.getItem("clear-warning")
          ? t(
              "நீட்டிப்பைச் சரிபார்த்து முந்தைய பணியை அழிக்கவும்.",
              "Check the extension and clear any old job manually.",
            )
          : state === "ready"
            ? t("இணைக்கப்பட்டது", "Paired")
            : state === "transferred" && (
                <a
                  href="http://127.0.0.1:4174/browser-form.html"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  {t("பயிற்சிப் பக்கம்", "Open training form")} ↗
                </a>
              )}
      </div>
    </details>
  );
}
