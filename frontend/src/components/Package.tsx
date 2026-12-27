import { useState } from "react";
import { download, packageZip, type Package } from "../lib/export";
import { useWorkspace } from "../lib/workspace";

/** The finished files of the open case, and how to save them. */
export function usePackage() {
  const { job, evaluation, conflicts, lang } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const { service } = job;
  const outputs =
    service && evaluation
      ? service.requirements.flatMap((r) => {
          const status = evaluation.requirements.find(
            (x) => x.id === r.id,
          )?.status;
          return job.outputs[r.id] && status !== "not_needed"
            ? [job.outputs[r.id]]
            : [];
        })
      : [];
  const pack: Package | null =
    service && evaluation
      ? {
          service,
          evaluation,
          outputs,
          conflicts,
          resolved: new Set(job.resolved),
          lang,
        }
      : null;
  async function save() {
    if (!pack) return;
    setBusy(true);
    try {
      download(await packageZip(pack), `sevaidesk-${pack.service.id}.zip`);
    } finally {
      setBusy(false);
    }
  }
  return { pack, outputs, save, busy };
}
