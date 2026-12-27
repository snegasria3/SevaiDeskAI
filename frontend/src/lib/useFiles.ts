import { useCallback, useState } from "react";
import { errorCode } from "./case";
import {
  prepare,
  readUpload,
  showClean,
  suggest,
  type PrepareOptions,
} from "./prepare";
import type { Doc, Output, PageShape } from "./types";
import type { CaseStore } from "./useCaseStore";

/** Originals the operator added, and the copies prepared from them. All in this browser. */
export function useFiles({ latest, setJob, run, nextId }: CaseStore) {
  const [preparing, setPreparing] = useState<string[]>([]);

  /** Rebuilds the prepared copy for one requirement from its assigned originals. */
  const rebuild = useCallback(
    async (requirementId: string): Promise<Output | null> => {
      const current = run.current;
      const { service, docs, options } = latest.current;
      const requirement = service?.requirements.find(
        (r) => r.id === requirementId,
      );
      // The back of a card goes under its front, whichever was photographed first.
      const back = (d: Doc) => Number(d.side === "back");
      const mine = docs
        .filter((d) => d.requirementId === requirementId)
        .sort((a, b) => back(a) - back(b));
      const settings = options[requirementId];
      const old = latest.current.outputs[requirementId];
      const store = (output: Output | null, error: string | null) =>
        setJob((j) => {
          const outputs = { ...j.outputs };
          const errors = { ...j.errors };
          delete outputs[requirementId];
          delete errors[requirementId];
          if (output) outputs[requirementId] = output;
          if (error) errors[requirementId] = error;
          return { ...j, outputs, errors };
        });
      if (!requirement || !mine.length) {
        store(null, null);
        if (old) URL.revokeObjectURL(old.url);
        return null;
      }
      setPreparing((p) => [...p, requirementId]);
      try {
        const made = await prepare(requirement, mine, settings);
        const now = latest.current;
        const same =
          current === run.current &&
          now.options[requirementId] === settings &&
          now.docs
            .filter((d) => d.requirementId === requirementId)
            .sort((a, b) => back(a) - back(b))
            .map((d) => d.id)
            .join() === mine.map((d) => d.id).join();
        if (!same) return null;
        const output = {
          ...made,
          requirementId,
          docIds: mine.map((d) => d.id),
          url: URL.createObjectURL(made.blob),
        };
        store(output, null);
        if (old) URL.revokeObjectURL(old.url);
        return output;
      } catch (error) {
        if (current === run.current) store(null, errorCode(error));
        return null;
      } finally {
        setPreparing((p) => {
          const i = p.indexOf(requirementId);
          return i < 0 ? p : p.toSpliced(i, 1);
        });
      }
    },
    [setJob],
  );

  /** Adds originals one at a time. Returns the error code of each file that failed. */
  const addFiles = useCallback(
    async (files: File[], requirementId?: string) => {
      const current = run.current;
      const failed: { name: string; code: string }[] = [];
      for (const file of files) {
        const wanted = latest.current.service?.requirements ?? [];
        if (latest.current.docs.length >= 30) {
          failed.push({ name: file.name, code: "size" });
          continue;
        }
        try {
          const doc = await readUpload("f" + nextId.current++, file, wanted);
          if (current !== run.current) return failed;
          if (requirementId) {
            doc.requirementId = requirementId;
            doc.suggested = false;
            doc.role =
              wanted.find((r) => r.id === requirementId)?.subject_role ??
              "applicant";
          }
          // A new photo or signature takes the place of the old one. Documents gain a page.
          const single =
            requirementId &&
            wanted.find((r) => r.id === requirementId)?.media !== "document";
          setJob((j) => ({
            ...j,
            docs: [
              ...j.docs.filter(
                (d) => !single || d.requirementId !== requirementId,
              ),
              doc,
            ],
          }));
          if (doc.requirementId) await rebuild(doc.requirementId);
        } catch (error) {
          failed.push({ name: file.name, code: errorCode(error) });
        }
      }
      return failed;
    },
    [rebuild, setJob],
  );

  const patchDoc = useCallback(
    (id: string, patch: Partial<Doc>) =>
      setJob((j) => ({
        ...j,
        docs: j.docs.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      })),
    [setJob],
  );

  const assign = useCallback(
    async (docId: string, requirementId: string | null) => {
      const before = latest.current.docs.find(
        (d) => d.id === docId,
      )?.requirementId;
      const role = latest.current.service?.requirements.find(
        (r) => r.id === requirementId,
      )?.subject_role;
      patchDoc(docId, {
        requirementId,
        suggested: false,
        ...(role ? { role } : {}),
      });
      if (before && before !== requirementId) await rebuild(before);
      return requirementId ? rebuild(requirementId) : null;
    },
    [patchDoc, rebuild],
  );

  const removeDoc = useCallback(
    async (id: string) => {
      const requirement = latest.current.docs.find(
        (d) => d.id === id,
      )?.requirementId;
      setJob((j) => ({ ...j, docs: j.docs.filter((d) => d.id !== id) }));
      if (requirement) await rebuild(requirement);
    },
    [rebuild, setJob],
  );

  const adjust = useCallback(
    (requirementId: string, options: PrepareOptions) => {
      setJob((j) => ({
        ...j,
        options: {
          ...j.options,
          [requirementId]: { ...j.options[requirementId], ...options },
        },
      }));
      return rebuild(requirementId);
    },
    [rebuild, setJob],
  );

  /** The page was moved by hand, so every copy made from it is made again. */
  const reshape = useCallback(
    async (docId: string, page: PageShape) => {
      patchDoc(docId, { page });
      const doc = latest.current.docs.find((d) => d.id === docId);
      if (!doc) return;
      patchDoc(docId, await showClean(doc));
      if (doc.requirementId) await rebuild(doc.requirementId);
    },
    [patchDoc, rebuild],
  );

  /** Puts papers with a known kind into the matching requirement, if it is still free. */
  const place = useCallback(
    async (docId: string) => {
      const { service, docs } = latest.current;
      const doc = docs.find((d) => d.id === docId);
      if (!service || !doc) return;
      if (doc.requirementId && !doc.suggested) return;
      const wanted = service.requirements;
      const id =
        (doc.kind && suggest(doc.kind.replaceAll("_", " "), wanted)) ||
        suggest(doc.name, wanted);
      if (!id) return;
      if (id !== doc.requirementId) {
        const there = docs.filter(
          (d) => d.id !== docId && d.requirementId === id,
        );
        // A front and a back photographed one by one are one document.
        const halves = [there[0]?.side, doc.side].sort().join();
        const pair =
          there.length === 1 &&
          there[0].kind === doc.kind &&
          halves === "back,front";
        if (there.length && !pair) return;
        const before = doc.requirementId;
        patchDoc(docId, {
          requirementId: id,
          suggested: true,
          role: wanted.find((r) => r.id === id)!.subject_role,
        });
        if (before) await rebuild(before);
      }
      await rebuild(id);
    },
    [patchDoc, rebuild],
  );

  return {
    preparing,
    rebuild,
    addFiles,
    patchDoc,
    assign,
    removeDoc,
    adjust,
    reshape,
    place,
  };
}
