import { useEffect, useRef, useState } from "react";
import { Mic, Send, Square } from "lucide-react";
import { api, type Language } from "../api";
import { monoWav } from "../wav";
import { json, words, type Summary } from "./types";
import { useTask } from "./useTask";

export type Target = {
  customer_id?: string;
  application_id?: string;
  register?: boolean;
};
type Reply = {
  guidance?: Record<Language, string>;
  source_url?: string;
  questions?: Record<Language, string>[];
  source: "local" | "sarvam";
  tool: string;
  message: Record<Language, string>;
  data: (Partial<Summary> & {
    customer_id?: string;
    label?: string | Record<Language, string>;
    requirement?: string;
    status?: string;
    code?: string;
  })[];
  proposal: { action: string; service_id?: string } | null;
  open: Target | null;
};

export function CommandBox({
  lang,
  customerId,
  applicationId,
  onOpen,
  onSignedOut,
}: {
  lang: Language;
  customerId?: string;
  applicationId?: string;
  onOpen: (target: Target) => void;
  onSignedOut: () => void;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<Reply>();
  const [voice, setVoice] = useState(false);
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const active = useRef(true);
  const recorder = useRef<MediaRecorder | null>(null);
  const { busy, error, run } = useTask(onSignedOut);
  useEffect(() => {
    active.current = true;
    api<{ enabled: boolean }>("assistant/capabilities")
      .then((r) => setVoice(r.enabled))
      .catch(() => setVoice(false));
    return () => {
      active.current = false;
      if (recorder.current) recorder.current.onstop = null;
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function send(useAI = false) {
    setReply(undefined);
    setConsent(false);
    void run(async () => {
      const next = await api<Reply>("v1/agent/command", {
        ...json("POST", {
          text,
          customer_id: customerId ?? null,
          application_id: applicationId,
          use_ai: useAI,
          consent: useAI && consent,
        }),
        signal: AbortSignal.timeout(22000),
      });
      setReply(next);
      // One exact match opens at once; several are left for the operator to pick.
      if (next.tool === "search_customers" && next.open) onOpen(next.open);
    });
  }
  async function record() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    await run(async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const pieces: Blob[] = [];
      const next = new MediaRecorder(stream);
      next.ondataavailable = (e) => pieces.push(e.data);
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        void run(async () => {
          const body = await monoWav(new Blob(pieces, { type: next.mimeType }));
          if (!active.current) return;
          setConsent(false);
          const heard = await api<{ transcript: string }>(
            "assistant/transcribe?consent=true&language=" +
              (lang === "ta" ? "ta-IN" : "en-IN"),
            { method: "POST", body },
          );
          // Shown for the operator to check before it runs.
          setText(heard.transcript);
        });
      };
      recorder.current = next;
      next.start();
      setRecording(true);
      setTimeout(() => next.state === "recording" && next.stop(), 24000);
    });
  }
  async function confirm() {
    const proposal = reply?.proposal;
    if (!proposal) return;
    if (proposal.action === "new_customer") onOpen({ register: true });
    else if (customerId)
      await run(async () => {
        const created = await api<{ id: string }>(
          `v1/customers/${customerId}/applications`,
          json("POST", { service_id: proposal.service_id }),
        );
        onOpen({ application_id: created.id, customer_id: customerId });
      });
  }

  return (
    <section className="command no-print">
      {voice ? (
        <label className="hint">
          <input
            type="checkbox"
            disabled={busy || recording}
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          {t(
            "மாதிரிக் குரல் அல்லது தனிப்பட்ட தகவலற்ற கட்டளையை Sarvam-க்கு அனுப்ப ஒப்புதல் உள்ளது",
            "Consent recorded to send sample audio or a command without personal details to Sarvam",
          )}
        </label>
      ) : (
        <small className="hint">
          {t(
            "உள்ளூர் கட்டளைகள் · Sarvam முடக்கப்பட்டுள்ளது",
            "Local commands · Sarvam off",
          )}
        </small>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && !recording && text.trim()) send();
        }}
      >
        <input
          disabled={busy || recording}
          aria-label={t("உதவியாளர் கட்டளை", "Assistant command")}
          maxLength={240}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setReply(undefined);
          }}
          placeholder={
            customerId
              ? t("எ.கா. என்ன ஆவணங்கள் விடுபட்டன?", "e.g. apply income certificate")
              : t("எ.கா. SD-000001", "e.g. SD-000001, or new customer")
          }
        />
        {voice && (
          <button
            type="button"
            disabled={!consent || busy}
            aria-label={t("குரல்", "Speak")}
            onClick={() => void record()}
          >
            {recording ? <Square size={18} /> : <Mic size={18} />}
          </button>
        )}
        {voice && (
          <button
            type="button"
            className="outline"
            disabled={!consent || busy || recording || !text.trim()}
            onClick={() => send(true)}
          >
            Sarvam 105B
          </button>
        )}
        <button
          className="primary"
          disabled={recording || busy || !text.trim()}
        >
          <Send size={17} />
          {t("இயக்கு", "Run")}
        </button>
      </form>
      {error && <p className="bad">{error}</p>}
      {reply && (
        <div role="status">
          <small>
            {reply.source === "sarvam" ? "Sarvam 105B" : t("உள்ளூர்", "Local")} ·{" "}
            {words(reply.tool)}
          </small>
          <p>{reply.message[lang]}</p>
          {reply.guidance && <p>{reply.guidance[lang]}</p>}
          {reply.questions?.map((q, i) => (
            <p key={i}>
              {t("தெரிவிக்கவும்", "Please provide")} · {q[lang]}
            </p>
          ))}
          {reply.source_url && (
            <a href={reply.source_url} target="_blank" rel="noreferrer">
              {t("அரசு ஆதாரம்", "Official source")} ↗
            </a>
          )}
          <ul>
            {reply.data.map((item, i) => (
              <li key={item.id ?? item.requirement ?? i}>
                {item.customer_id && item.id ? (
                  <button
                    onClick={() =>
                      onOpen({
                        customer_id: item.customer_id,
                        application_id: item.id,
                      })
                    }
                  >
                    {item.code} · {words(item.status ?? "")}
                  </button>
                ) : item.public_id && item.id ? (
                  <button onClick={() => onOpen({ customer_id: item.id })}>
                    {item.public_id} · {item.name} · {item.mobile}
                  </button>
                ) : (
                  [
                    typeof item.label === "object"
                      ? item.label[lang]
                      : (item.label ?? item.requirement ?? item.code),
                    item.status,
                  ]
                    .filter(Boolean)
                    .map((part) =>
                      typeof part === "string" ? words(part) : "",
                    )
                    .join(" · ")
                )}
              </li>
            ))}
          </ul>
          {reply.proposal && (
            <button className="outline" onClick={() => void confirm()}>
              {t("உறுதிசெய்", "Yes, do it")}
            </button>
          )}
          {reply.open?.application_id && (
            <button className="outline" onClick={() => onOpen(reply.open!)}>
              {t("திற", "Open application")}
            </button>
          )}
          {reply.tool === "search_customers" && !reply.data.length && (
            <button
              className="outline"
              onClick={() => onOpen({ register: true })}
            >
              {t("புதிதாகப் பதிவு செய்", "Register a new customer")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
