import { useEffect, useRef } from "react";

/** A dialog that opens with its page part and closes with Escape. */
export function useDialog(onClose: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return { ref: dialog, onClose };
}
