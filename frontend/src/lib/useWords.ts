import { useCallback, useEffect, useState } from "react";
import { inCode, loadLang, textIn, type Lang } from "./lang";

/** Fetches the list of a language. True once its words can be used. */
export function useList(lang: Lang, from?: string): boolean {
  const [loaded, setLoaded] = useState<Lang>("en");
  useEffect(() => {
    let live = true;
    void loadLang(lang, from).then(() => live && setLoaded(lang));
    return () => {
      live = false;
    };
  }, [from, lang]);
  return inCode(lang) || loaded === lang;
}
/** The words of the screen. The function changes once the list of a language has come. */
export function useWords(lang: Lang, from?: string) {
  const ready = useList(lang, from);
  return useCallback(
    (en: string, ta: string) => textIn(ready ? lang : "en", en, ta),
    [lang, ready],
  );
}
