import { useCallback, useState } from "react";

export interface Attachment {
  id: string;
  file: File;
  /** A small preview for pictures. */
  url: string | null;
}

/** Files that wait in the message box. Nothing is read or sent before the operator sends them. */
export function useAttachments() {
  const [attached, setAttached] = useState<Attachment[]>([]);
  const attach = useCallback(
    (files: File[]) =>
      setAttached((all) =>
        [
          ...all,
          ...files.map((file) => ({
            id: crypto.randomUUID(),
            file,
            url: file.type.startsWith("image/")
              ? URL.createObjectURL(file)
              : null,
          })),
        ].slice(0, 30),
      ),
    [],
  );
  const detach = useCallback(
    (id: string) =>
      setAttached((all) => {
        const gone = all.find((a) => a.id === id);
        if (gone?.url) URL.revokeObjectURL(gone.url);
        return all.filter((a) => a.id !== id);
      }),
    [],
  );
  const detachAll = useCallback(
    () =>
      setAttached((all) => {
        all.forEach((a) => a.url && URL.revokeObjectURL(a.url));
        return [];
      }),
    [],
  );
  return { attached, attach, detach, detachAll };
}
