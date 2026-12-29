import { createContext, useContext, useEffect, useRef } from "react";

/**
 * What the chat hands to a tool: files, words and a size. On the tools page nothing is handed
 * over and every tool simply starts empty.
 */
export interface ToolFeed {
  files: File[];
  values: Record<string, string>;
  target: number | null;
  /** The saved customer it is for, by id. */
  customer?: string;
  /** What the operator wrote when asking. */
  about: string;
}
export const NO_FEED: ToolFeed = {
  files: [],
  values: {},
  target: null,
  about: "",
};
export const FeedContext = createContext<ToolFeed>(NO_FEED);
export const useFeed = () => useContext(FeedContext);
export const useInChat = () => useContext(FeedContext) !== NO_FEED;

/** Takes the files that came with a chat message, once each. */
export function useGiven(take: (files: File[]) => void) {
  const { files } = useFeed();
  const seen = useRef(0);
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    const fresh = files.slice(seen.current);
    seen.current = files.length;
    if (fresh.length) latest.current(fresh);
  }, [files]);
}

/** Does the work without a press when the chat gave everything it needs. */
export function useAuto(ready: boolean, run: () => void) {
  const feed = useFeed();
  const did = useRef<ToolFeed | null>(null);
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    if (!ready || feed === NO_FEED || did.current === feed) return;
    // The crop and sizes follow from the file, so they settle first.
    const timer = setTimeout(() => {
      did.current = feed;
      latest.current();
    }, 60);
    return () => clearTimeout(timer);
  }, [feed, ready]);
}

/** Takes words from the chat, such as a name, whenever new ones arrive. */
export function useGivenValues(take: (values: ToolFeed["values"]) => void) {
  const { values } = useFeed();
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    if (Object.keys(values).length) latest.current(values);
  }, [values]);
}
