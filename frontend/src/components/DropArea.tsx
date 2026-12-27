import { FileUp } from "lucide-react";
import { useState, type DragEvent, type ReactNode } from "react";
import { useWorkspace } from "../lib/workspace";

/** Papers can be dropped anywhere on the agent's page. */
export function DropArea({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const { L, take, thinking } = useWorkspace();
  const [over, setOver] = useState(false);
  const files = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  return (
    <div
      className={className}
      onDragOver={(e) => {
        if (!files(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        if (!files(e)) return;
        e.preventDefault();
        setOver(false);
        if (!thinking) void take([...e.dataTransfer.files]);
      }}
    >
      {children}
      {over && (
        <div className="drop-over" aria-hidden>
          <FileUp size={34} />
          <strong>{L("Drop the papers here", "ஆவணங்களை இங்கே விடவும்")}</strong>
        </div>
      )}
    </div>
  );
}
