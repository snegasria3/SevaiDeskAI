import { UserRoundCheck, UserRoundPlus } from "lucide-react";
import { useState } from "react";
import type { Message } from "../lib/case";
import { papersToReuse } from "../lib/customers";
import { useWorkspace } from "../lib/workspace";
import { Link } from "./Link";

/** Who this case is about: saved just now, known from before, or chosen by the operator. */
export function CustomerLine({
  message: m,
}: {
  message: Extract<Message, { who: "customer" }>;
}) {
  const { L, job, customers, bringPapers, removeCustomer } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const c = customers.find((x) => x.id === m.customer);
  if (!c)
    return (
      <p className="who-line">
        <UserRoundPlus aria-hidden size={17} />
        {L("Not kept in Customers.", "வாடிக்கையாளர் பட்டியலில் இல்லை.")}
      </p>
    );
  const kinds = new Set(job.docs.map((d) => d.kind));
  const more =
    m.state === "known"
      ? papersToReuse(c, job.service).filter((f) => !kinds.has(f.kind)).length
      : 0;
  const text = {
    saved: L("Saved to Customers", "வாடிக்கையாளர் பட்டியலில் சேர்த்தேன்"),
    known: L("Known customer, updated", "பழைய வாடிக்கையாளர், புதுப்பித்தேன்"),
    started: L("New application for", "புதிய விண்ணப்பம்"),
  }[m.state];
  return (
    <div className="who-line">
      <UserRoundCheck aria-hidden size={17} />
      <span>
        {text}: <strong>{c.fields.name}</strong>
      </span>
      {more > 0 && (
        <button
          className="btn small"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void bringPapers(c).finally(() => setBusy(false));
          }}
        >
          {L(
            more === 1 ? "Use the saved paper" : `Use ${more} saved papers`,
            `சேமித்த ${more} ஆவணங்களைப் பயன்படுத்து`,
          )}
        </button>
      )}
      <Link to="/customers">{L("Open", "திற")}</Link>
      {m.state === "saved" && (
        <button className="link" onClick={() => void removeCustomer(c.id)}>
          {L("Undo", "வேண்டாம்")}
        </button>
      )}
    </div>
  );
}
