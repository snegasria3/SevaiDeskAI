import { Upload } from "lucide-react";
import { useId, useState } from "react";
import { useInChat } from "../lib/toolFeed";
import { useWorkspace } from "../lib/workspace";

export const PICTURES =
  "image/jpeg,image/png,image/webp,image/avif,image/bmp,image/gif";

export const ANY_FILE = PICTURES + ",application/pdf";

export function FilePick({
  onFiles,
  accept = ANY_FILE,
  multiple = true,
  label,
  small = false,
  main = false,
  disabled = false,
}: {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  label: string;
  small?: boolean;
  main?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const { L } = useWorkspace();
  const [over, setOver] = useState(false);
  // In the talk the message box is right below, so a button is enough here.
  const inChat = useInChat();
  const input = (
    <input
      id={id}
      className="file-input"
      type="file"
      accept={accept}
      multiple={multiple}
      disabled={disabled}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        if (files.length) onFiles(files);
      }}
    />
  );
  if (small || inChat)
    return (
      <span className="pick-small">
        {input}
        <label className={"btn" + (main ? " main" : "")} htmlFor={id}>
          <Upload aria-hidden size={16} />
          {label}
        </label>
      </span>
    );
  return (
    <div
      className={"drop" + (over ? " over" : "")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = [...e.dataTransfer.files];
        if (files.length && !disabled)
          onFiles(multiple ? files : files.slice(0, 1));
      }}
    >
      {input}
      <label htmlFor={id}>
        <Upload aria-hidden size={24} />
        <strong>{label}</strong>
        <span>
          {L(
            "Choose files or drop them here",
            "கோப்பைத் தேர்வு செய்யவும் அல்லது இங்கே விடவும்",
          )}
        </span>
      </label>
    </div>
  );
}
