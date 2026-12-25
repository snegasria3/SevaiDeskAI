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
  tool: string;
  message: Record<Language, string>;
  data: (Partial<Summary> & {
    label?: string;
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
  onOpen,
  onSignedOut,
}: {
  lang: Language;
  customerId?: string;
  onOpen: (target: Target) => void;
  onSignedOut: () => void;
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<Reply>();
  const [voice, setVoice] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const { busy, error, run } = useTask(onSignedOut);
  useEffect(() => {
    api<{ enabled: boolean }>("assistant/capabilities")
      .then((r) => setVoice(r.enabled))
      .catch(() => setVoice(false));
    return () => {
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function send() {
    void run(async () => {
      const next = await api<Reply>(
        "v1/agent/command",
        json("POST", { text, customer_id: customerId ?? null }),
      );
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
      const pieces: Blob[] = [];
      const next = new MediaRecorder(stream);
      next.ondataavailable = (e) => pieces.push(e.data);
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        void run(async () => {
          const body = await monoWav(new Blob(pieces, { type: next.mimeType }));
          const heard = await api<{ transcript: string }>(
            "assistant/transcribe?consent=true",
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
        await api(
          `v1/customers/${customerId}/applications`,
          json("POST", { service_id: proposal.service_id }),
        );
        const list = await api<{ id: string }[]>(
          `v1/customers/${customerId}/applications`,
        );
        onOpen({ application_id: list[0]!.id, customer_id: customerId });
      });
  }

  return (
    <section className="command no-print">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) send();
        }}
      >
        <input
          aria-label={t("உதவியாளர் கட்டளை", "Assistant command")}
          maxLength={240}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            customerId
              ? t("எ.கா. என்ன ஆவணங்கள் விடுபட்டன?", "e.g. apply income certificate")
              : t("எ.கா. SD-000001", "e.g. SD-000001, or new customer")
          }
        />
        {voice && (
          <button
            type="button"
            aria-label={t("குரல்", "Speak")}
            onClick={() => void record()}
          >
            {recording ? <Square size={18} /> : <Mic size={18} />}
          </button>
        )}
        <button className="primary" disabled={busy || !text.trim()}>
          <Send size={17} />
          {t("இயக்கு", "Run")}
        </button>
      </form>
      {error && <p className="bad">{error}</p>}
      {reply && (
        <div role="status">
          <p>{reply.message[lang]}</p>
          <ul>
            {reply.data.map((item, i) => (
              <li key={item.id ?? item.requirement ?? i}>
                {item.public_id && item.id ? (
                  <button onClick={() => onOpen({ customer_id: item.id })}>
                    {item.public_id} · {item.name} · {item.mobile}
                  </button>
                ) : (
                  [item.label ?? item.requirement ?? item.code, item.status]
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
