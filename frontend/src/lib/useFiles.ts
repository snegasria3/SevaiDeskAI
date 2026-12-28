import { useCallback, useState } from "react";
import { errorCode } from "./case";
import {
  prepare,
  readUpload,
  showClean,
  suggest,
  type PrepareOptions,
} from "./prepare";
import { withFacts } from "./facts";
import { fits, neededFor, papersFor } from "./rules";
import type { Doc, Output, PageShape } from "./types";
import type { CaseStore } from "./useCaseStore";

/** Originals the operator added, and the copies prepared from them. All in this browser. */
export function useFiles({ latest, setJob, run, nextId }: CaseStore) {
  const [preparing, setPreparing] = useState<string[]>([]);

  /** Rebuilds the prepared copy for one requirement from its assigned originals. */
  const rebuild = useCallback(
    async (requirementId: string): Promise<Output | null> => {
      const current = run.current;
      const { service, options } = latest.current;
      const requirement = service?.requirements.find(
        (r) => r.id === requirementId,
      );
      // The back of a card goes under its front, whichever was photographed first.
      const mine = papersFor(latest.current, requirementId);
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
          papersFor(now, requirementId)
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

  /** Uses one paper for every line of the checklist that accepts it and has none of its own. */
  const share = useCallback(async () => {
    for (const { id } of latest.current.service?.requirements ?? []) {
      const { docs, outputs } = latest.current;
      if (docs.some((d) => d.requirementId === id)) continue;
      const ids = papersFor(latest.current, id).map((d) => d.id);
      if (ids.join() !== (outputs[id]?.docIds ?? []).join()) await rebuild(id);
    }
  }, [rebuild]);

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
          const doc = await readUpload(
            "f" + nextId.current++,
            file,
            wanted,
            requirementId,
          );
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
          await share();
        } catch (error) {
          failed.push({ name: file.name, code: errorCode(error) });
        }
      }
      return failed;
    },
    [rebuild, setJob, share],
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
      const out = requirementId ? await rebuild(requirementId) : null;
      await share();
      return out;
    },
    [patchDoc, rebuild, share],
  );

  const removeDoc = useCallback(
    async (id: string) => {
      const requirement = latest.current.docs.find(
        (d) => d.id === id,
      )?.requirementId;
      setJob((j) => ({ ...j, docs: j.docs.filter((d) => d.id !== id) }));
      if (requirement) await rebuild(requirement);
      await share();
    },
    [rebuild, setJob, share],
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
      // The birth date on a paper may decide which papers are needed at all.
      setJob(withFacts);
      const { service, docs, answers } = latest.current;
      const doc = docs.find((d) => d.id === docId);
      if (!service || !doc) return;
      if (doc.requirementId && !doc.suggested) return;
      const wanted = neededFor(service, answers);
      // A new photo or signature takes the place of the old one.
      const picture = wanted.find(
        (r) => r.media !== "document" && r.media === doc.kind,
      );
      if (picture) {
        setJob((j) => ({
          ...j,
          docs: j.docs
            .filter((d) => d.id === docId || d.requirementId !== picture.id)
            .map((d) =>
              d.id === docId
                ? {
                    ...d,
                    requirementId: picture.id,
                    role: picture.subject_role,
                  }
                : d,
            ),
        }));
        if (doc.requirementId && doc.requirementId !== picture.id)
          await rebuild(doc.requirementId);
        await rebuild(picture.id);
        return;
      }
      const free = (id: string) => {
        const there = docs.filter(
          (d) => d.id !== docId && d.requirementId === id,
        );
        // A front and a back photographed one by one are one document.
        const halves = [there[0]?.side, doc.side].sort().join();
        const pair =
          there.length === 1 &&
          there[0].kind === doc.kind &&
          halves === "back,front";
        return !there.length || pair;
      };
      const guess =
        (doc.kind && suggest(doc.kind.replaceAll("_", " "), wanted)) ||
        suggest(doc.name, wanted);
      // The kinds a line accepts come first. A paper few lines accept goes to its own line.
      const id = [
        ...wanted.filter((r) => fits(doc.kind, r)).map((r) => r.id),
        ...(guess ? [guess] : []),
      ].find(free);
      if (!id) return;
      if (id !== doc.requirementId) {
        const before = doc.requirementId;
        patchDoc(docId, {
          requirementId: id,
          suggested: true,
          role: wanted.find((r) => r.id === id)!.subject_role,
        });
        if (before) await rebuild(before);
      }
      await rebuild(id);
      await share();
    },
    [patchDoc, rebuild, setJob, share],
  );

  /** After an answer: papers without a place get one, and guesses that no longer fit move. */
  const arrange = useCallback(async () => {
    setJob(withFacts);
    const { service, docs, answers } = latest.current;
    if (!service) return;
    const needed = new Set(neededFor(service, answers).map((r) => r.id));
    for (const d of docs)
      if (!d.requirementId || (d.suggested && !needed.has(d.requirementId)))
        await place(d.id);
    await share();
  }, [place, setJob, share]);

  return {
    preparing,
    arrange,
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
