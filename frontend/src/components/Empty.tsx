import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A page with nothing in it yet says so, and offers the way on. */
export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Icon aria-hidden size={28} strokeWidth={1.6} />
      <p>{title}</p>
      {children}
    </div>
  );
}
