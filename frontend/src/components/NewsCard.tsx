import { CircleCheck, CircleX, Send } from "lucide-react";
import { APP_STATUS } from "../lib/applications";
import { NEWS } from "../lib/calls";
import type { Message } from "../lib/case";
import { useWorkspace } from "../lib/workspace";
import { CallCard } from "./CallCard";
import { Link } from "./Link";
import { inLang } from "../lib/lang";

/** An application moved on. It is told here, and the customer can be told from the newest one. */
export function NewsCard({
  message,
  last,
}: {
  message: Extract<Message, { who: "news" }>;
  last: boolean;
}) {
  const { L, lang, applications } = useWorkspace();
  const a = applications.find((x) => x.id === message.application);
  if (!a) return null;
  // An older line keeps what was true then.
  const status = last ? a.status : message.status;
  const Icon =
    { returned: CircleX, sent: Send }[status as string] ?? CircleCheck;
  return (
    <section
      className={"card news" + (status === "returned" ? " returned" : "")}
    >
      <header>
        <Icon aria-hidden size={20} />
        <span className="two-line">
          <strong>
            {inLang(lang, APP_STATUS[status])}: {L(a.label_en, a.label_ta)}
          </strong>
          <span>
            {a.person}
            {a.number && ` · ${a.number}`}
          </span>
        </span>
        {a.trial && <span className="tag">{L("Practice", "பயிற்சி")}</span>}
        <Link to="/customers">{L("Open", "திற")}</Link>
      </header>
      {last && NEWS.includes(status) && <CallCard application={a} />}
    </section>
  );
}
