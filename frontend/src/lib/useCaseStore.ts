import { useCallback, useRef, useState } from "react";
import { EMPTY, type Job } from "./case";

/** The open case. `latest` is always the newest, so slow file work never undoes later edits. */
export function useCaseStore() {
  const [job, setJobState] = useState<Job>(EMPTY);
  const latest = useRef(job);
  /** Goes up when the case is cleared. Work started before that is dropped. */
  const run = useRef(0);
  const nextId = useRef(1);
  /** The line of the register that this case belongs to. */
  const caseId = useRef<string>(crypto.randomUUID());
  const setJob = useCallback((change: (j: Job) => Job) => {
    latest.current = change(latest.current);
    setJobState(latest.current);
  }, []);
  return { job, latest, setJob, run, nextId, caseId };
}

export type CaseStore = Omit<ReturnType<typeof useCaseStore>, "job">;
