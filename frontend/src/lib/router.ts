import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

/** Address bar routing without a library. Paths never contain personal data. */
export function useRoute() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener("popstate", update);
    return () => removeEventListener("popstate", update);
  }, []);
  return path;
}

export function go(path: string) {
  if (path !== location.pathname) history.pushState(null, "", path);
  const show = () => {
    dispatchEvent(new PopStateEvent("popstate"));
    scrollTo(0, 0);
  };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !("startViewTransition" in document)) return show();
  const change = document.startViewTransition(() => flushSync(show));
  // A quicker second click skips the first animation. That is not an error.
  for (const p of [change.ready, change.finished, change.updateCallbackDone])
    p.catch(() => undefined);
}
