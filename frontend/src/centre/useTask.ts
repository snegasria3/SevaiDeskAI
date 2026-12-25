import { useState } from "react";
import { ApiError } from "../api";

/** Run one server action at a time and keep its message for the operator. */
export function useTask(onSignedOut: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onSignedOut();
      else
        setError(
          (e instanceof ApiError && e.detail) ||
            "That did not work. Check the entries and try again.",
        );
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}
