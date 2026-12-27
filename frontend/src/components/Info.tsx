import { Info as Icon } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { useWorkspace } from "../lib/workspace";

/** An (i) button. Explanations stay out of the way until someone wants them. */
export function Info({ children }: { children: ReactNode }) {
  const { L } = useWorkspace();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLSpanElement>(null);
  /** Next to the button, on the side of it with more room, and never off the screen. */
  function place() {
    if (!button.current || !box.current) return;
    const at = button.current.getBoundingClientRect();
    const width = Math.min(300, innerWidth - 24);
    const low = at.bottom > innerHeight * 0.6;
    Object.assign(box.current.style, {
      width: width + "px",
      left:
        Math.max(12, Math.min(at.left - 20, innerWidth - width - 12)) + "px",
      top: low ? "auto" : at.bottom + 6 + "px",
      bottom: low ? innerHeight - at.top + 6 + "px" : "auto",
    });
  }
  return (
    <span className="info">
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={L("More information", "மேலும் விவரம்")}
      >
        <Icon aria-hidden size={16} />
      </button>
      <span
        ref={box}
        id={id}
        popover="auto"
        role="note"
        onBeforeToggle={(e) => e.newState === "open" && place()}
      >
        {children}
      </span>
    </span>
  );
}
