import type { ReactNode } from "react";
import { useWorkspace } from "../lib/workspace";
import { InfoBox } from "./InfoBox";

/** An (i) button. Explanations stay out of the way until someone wants them. */
export function Info({ children }: { children: ReactNode }) {
  const { L } = useWorkspace();
  return (
    <InfoBox label={L("More information", "மேலும் விவரம்")}>{children}</InfoBox>
  );
}
