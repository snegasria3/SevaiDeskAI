import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { errorCode } from "./case";
import { textIn } from "./lang";
import type { Lang } from "./types";

/** Long numbers are read on the screen, not aloud: they may be somebody's, and nobody can follow. */
export const forEars = (text: string, lang: Lang) =>
  text.replace(
    /\+?\d(?:[\s-]?\d){7,}/g,
    textIn(lang, "the number on the screen", "திரையில் உள்ள எண்"),
  );

/** Speaks replies in the language of the screen. */
export function useVoice(lang: Lang) {
  const [voice, setVoice] = useState<"quiet" | "loading" | "speaking">("quiet");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const sound = useRef<{ audio: HTMLAudioElement; url: string } | null>(null);
  const turn = useRef(0);

  const hush = useCallback(() => {
    turn.current++;
    if (sound.current) {
      sound.current.audio.pause();
      URL.revokeObjectURL(sound.current.url);
      sound.current = null;
    }
    setVoice("quiet");
  }, []);
  useEffect(() => hush, [hush, lang]);

  /** Speaks a reply in the language of the screen. A newer reply replaces an older one. */
  const say = useCallback(
    async (text: string) => {
      hush();
      const mine = turn.current;
      setVoice("loading");
      setVoiceError(null);
      try {
        const url = URL.createObjectURL(
          await api.say(forEars(text, lang), lang),
        );
        if (mine !== turn.current) return URL.revokeObjectURL(url);
        const audio = new Audio(url);
        sound.current = { audio, url };
        audio.onended = audio.onerror = () => {
          if (mine === turn.current) hush();
        };
        await audio.play();
        if (mine === turn.current) setVoice("speaking");
      } catch (error) {
        if (mine !== turn.current) return;
        hush();
        // The browser may refuse sound until the page is clicked. The replay button still works.
        if (!(error instanceof DOMException)) setVoiceError(errorCode(error));
      }
    },
    [hush, lang],
  );

  return { voice, voiceError, say, hush };
}
