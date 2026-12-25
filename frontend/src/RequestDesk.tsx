import { useEffect, useRef, useState } from "react";
import { ArrowRight, Mic, Search, Square, Volume2 } from "lucide-react";
import { api, type Language, type Service } from "./api";
import "./request.css";

async function monoWav(clip: Blob) {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await clip.arrayBuffer());
    const count = Math.min(400000, Math.round(audio.duration * 16000));
    const target = new OfflineAudioContext(1, count, 16000);
    const source = target.createBufferSource();
    source.buffer = audio;
    source.connect(target.destination);
    source.start();
    const samples = (await target.startRendering()).getChannelData(0);
    const bytes = new ArrayBuffer(44 + count * 2);
    const data = new DataView(bytes);
    function tag(offset: number, value: string) {
      Array.from(value).forEach((char, i) =>
        data.setUint8(offset + i, char.charCodeAt(0)),
      );
    }
    tag(0, "RIFF");
    data.setUint32(4, bytes.byteLength - 8, true);
    tag(8, "WAVEfmt ");
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, 1, true);
    data.setUint32(24, 16000, true);
    data.setUint32(28, 32000, true);
    data.setUint16(32, 2, true);
    data.setUint16(34, 16, true);
    tag(36, "data");
    data.setUint32(40, count * 2, true);
    samples.forEach((s, i) =>
      data.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, s)) * 32767, true),
    );
    return new Blob([bytes], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}

type Result = { candidates: string[]; source: "sarvam" | "local" };
type Props = {
  lang: Language;
  services: Service[];
  onPick: (s: Service) => void;
};
export function RequestDesk({ lang, services, onPick }: Props) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [text, setText] = useState("");
  const [consent, setConsent] = useState(false);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>();
  const [problem, setProblem] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<Blob>();
  const [audio, setAudio] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const active = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  function check() {
    api<{ enabled: boolean }>("assistant/capabilities")
      .then((r) => setLive(r.enabled))
      .catch(() => setLive(false));
  }
  useEffect(() => {
    active.current = true;
    check();
    return () => {
      active.current = false;
      rec.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);
  useEffect(() => {
    if (!recording) return;
    const interval = setInterval(() => setSeconds((v) => v + 1), 1000);
    const timeout = setTimeout(() => {
      if (rec.current?.state === "recording") rec.current.stop();
    }, 24500);
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, [recording]);
  useEffect(
    () => () => {
      if (audio) URL.revokeObjectURL(audio);
    },
    [audio],
  );
  async function attempt(fn: () => Promise<void>) {
    setProblem(false);
    setBusy(true);
    setResult(undefined);
    try {
      await fn();
    } catch {
      setProblem(true);
    } finally {
      setBusy(false);
      check();
    }
  }
  function search(use_ai: boolean) {
    void attempt(async () => {
      const match = await api<Result>("assistant/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, use_ai, consent }),
      });
      setResult(match);
    });
  }
  async function start() {
    if (!navigator.mediaDevices || !window.MediaRecorder) throw Error();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const stop = () => stream.getTracks().forEach((track) => track.stop());
    if (!active.current) {
      stop();
      return;
    }
    try {
      const recorder = new MediaRecorder(stream);
      const pieces: Blob[] = [];
      recorder.ondataavailable = (e) => pieces.push(e.data);
      recorder.onerror = () => {
        stop();
        setRecording(false);
        setProblem(true);
      };
      recorder.onstop = () => {
        stop();
        setRecording(false);
        if (active.current)
          void attempt(async () => {
            const wav = await monoWav(
              new Blob(pieces, { type: recorder.mimeType }),
            );
            if (active.current) {
              setClip(wav);
              setAudio(URL.createObjectURL(wav));
            }
          });
      };
      rec.current = recorder;
      recorder.start();
      setClip(undefined);
      setAudio("");
      setSeconds(0);
      setRecording(true);
    } catch (e) {
      stop();
      throw e;
    }
  }
  function transcript() {
    if (clip)
      void attempt(async () => {
        const reply = await api<{ transcript: string }>(
          "assistant/transcribe?consent=true",
          { method: "POST", body: clip },
        );
        setText(reply.transcript);
        input.current?.focus();
      });
  }
  const visible = result?.candidates.length
    ? services.filter((s) => result.candidates.includes(s.id))
    : services;
  return (
    <>
      <div className="request">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && text.trim()) search(false);
          }}
        >
          <input
            ref={input}
            aria-label={t("சேவை கோரிக்கை", "Service request")}
            maxLength={240}
            type="text"
            value={text}
            disabled={busy || recording}
            placeholder={t("எ.கா. வருமானச் சான்றிதழ்", "Try “income certificate”")}
            onChange={(e) => {
              setText(e.target.value);
              setResult(undefined);
            }}
          />
          <button
            aria-label={t("தேடுக", "Find service")}
            disabled={recording || busy || !text.trim()}
          >
            <Search size={20} />
          </button>
        </form>
        {live ? (
          <>
            <label>
              <input
                type="checkbox"
                disabled={busy || recording}
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              {t(
                "தனிப்பட்ட விவரமில்லாத மாதிரி கோரிக்கையை Sarvam-க்கு அனுப்ப ஒப்புக்கொள்கிறேன்.",
                "I consent to send only a synthetic request without personal details to Sarvam.",
              )}
            </label>
            {consent && (
              <div className="voice">
                {recording ? (
                  <button onClick={() => rec.current?.stop()}>
                    <Square size={16} />
                    {t("நிறுத்து", "Stop")} {seconds}s
                  </button>
                ) : (
                  <button disabled={busy} onClick={() => attempt(start)}>
                    <Mic size={17} />
                    {t("பதிவு", "Record")} · 25s
                  </button>
                )}
                <button
                  disabled={busy || recording || !text.trim()}
                  onClick={() => search(true)}
                >
                  Sarvam 105B
                </button>
                <button
                  disabled={busy || recording}
                  onClick={() =>
                    attempt(async () => {
                      const res = await fetch(
                        "/api/assistant/speak?consent=true",
                        { method: "POST", signal: AbortSignal.timeout(22000) },
                      );
                      if (!res.ok) throw Error();
                      setAudio(URL.createObjectURL(await res.blob()));
                      setClip(undefined);
                    })
                  }
                >
                  <Volume2 size={18} />
                  Bulbul
                </button>
                {audio && <audio controls src={audio} />}
                {clip && (
                  <button disabled={busy || recording} onClick={transcript}>
                    {t("எழுத்தாக்கம்", "Transcribe")} · Saaras
                  </button>
                )}
                {clip && (
                  <small>
                    {t(
                      "உரையைச் சரிபார்த்து பின் தேடவும்.",
                      "Review the transcript before searching.",
                    )}
                  </small>
                )}
              </div>
            )}
          </>
        ) : (
          <small>
            {t(
              "உள்ளூர் தேடல் • குரல் சேவை முடக்கப்பட்டுள்ளது",
              "Local search · Voice is disabled",
            )}
          </small>
        )}
        <div aria-live="polite">
          {problem
            ? t(
                "மீண்டும் முயலவும் அல்லது கீழே தேர்வு செய்யவும்.",
                "Try again or select manually below.",
              )
            : busy
              ? t("தேடுகிறது…", "Working…")
              : result && (
                  <small>
                    {result.source === "local"
                      ? t("உள்ளூர் தேடல்", "Local search")
                      : "Sarvam 105B"}{" "}
                    ·{" "}
                    {result.candidates.length === 1
                      ? t("சேவையை உறுதிசெய்க", "Confirm the service")
                      : result.candidates.length
                        ? t(
                            "சரியான சேவையைத் தேர்ந்தெடுக்கவும்",
                            "Select the intended service",
                          )
                        : t(
                            "பொருத்தம் இல்லை. கீழே தேர்ந்தெடுக்கவும்.",
                            "No clear match. Choose below.",
                          )}
                  </small>
                )}
        </div>
      </div>
      {visible.map((s) => (
        <button
          key={s.id}
          className="row"
          disabled={busy || recording}
          onClick={() => onPick(s)}
        >
          {s.name[lang]}
          <ArrowRight size={18} />
        </button>
      ))}
    </>
  );
}
