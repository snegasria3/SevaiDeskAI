import { useCallback, useState } from "react";
import type { ToolName } from "./api";
import type { Message } from "./case";
import { NO_FEED, type ToolFeed } from "./toolFeed";

/** Photo, print and PDF jobs that run inside the talk. Their files stay in this tab. */
export function useToolJobs() {
  const [feeds, setFeeds] = useState<Record<string, ToolFeed>>({});
  const [openJob, setOpenJob] = useState<{ id: string; tool: ToolName } | null>(
    null,
  );
  /** Opens a job. The line it returns shows it in the talk. */
  const startJob = useCallback(
    (tool: ToolName, given: Partial<ToolFeed> = {}): Message => {
      const id = crypto.randomUUID();
      const feed = { ...NO_FEED, ...given };
      setFeeds((all) => ({ ...all, [id]: feed }));
      setOpenJob({ id, tool });
      return { who: "job", id, tool, target: feed.target };
    },
    [],
  );
  /** More files or words for the job that is open. */
  const feedJob = useCallback(
    (files: File[], values: Record<string, string> = {}) =>
      setFeeds((all) => {
        const old = openJob && all[openJob.id];
        if (!old) return all;
        return {
          ...all,
          [openJob.id]: {
            ...old,
            files: [...old.files, ...files],
            values: { ...old.values, ...values },
          },
        };
      }),
    [openJob],
  );
  const endJob = useCallback(() => setOpenJob(null), []);
  const reopenJob = useCallback(
    (id: string, tool: ToolName) => setOpenJob({ id, tool }),
    [],
  );
  const forgetJobs = useCallback(() => {
    setFeeds({});
    setOpenJob(null);
  }, []);
  return { feeds, openJob, startJob, feedJob, endJob, reopenJob, forgetJobs };
}
