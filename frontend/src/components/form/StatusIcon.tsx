import { Check, CircleDashed, TriangleAlert } from "lucide-react";
import type { Status } from "../../lib/types";

export function StatusIcon({ status }: { status: Status }) {
  if (status === "done") return <Check aria-hidden size={17} />;
  if (status === "fix") return <TriangleAlert aria-hidden size={17} />;
  return <CircleDashed aria-hidden size={17} />;
}
