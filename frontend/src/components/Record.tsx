import { Printer } from "lucide-react";
import { useState } from "react";
import {
  APP_STATUS,
  receiptHtml,
  STATUSES,
  type Application,
} from "../lib/applications";
import { printWindow } from "../lib/print";
import { useDialog } from "../lib/useDialog";
import { useWorkspace } from "../lib/workspace";
import { CallCard } from "./CallCard";

/** One application: status, number, dates and money, and what to tell the customer. */
export function Record({
  a,
  onClose,
}: {
  a: Application;
  onClose: () => void;
}) {
  const {
    L,
    lang,
    shop,
    applications,
    changeApplication,
    deleteApplication,
    openCase,
  } = useWorkspace();
  // A call that was just placed is noted on the saved line, not on this draft.
  const now = applications.find((x) => x.id === a.id) ?? a;
  const [draft, setDraft] = useState(a);
  const [sure, setSure] = useState(false);
  const set = (part: Partial<Application>) => setDraft({ ...draft, ...part });
  return (
    <dialog
      className="wide sheet"
      aria-labelledby="app-title"
      {...useDialog(onClose)}
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void changeApplication(a.id, { ...draft, told: now.told });
          onClose();
        }}
      >
        <header className="two-line">
          <h2 id="app-title">
            {a.person || L("No name yet", "பெயர் இன்னும் இல்லை")}
          </h2>
          <span>{L(a.label_en, a.label_ta)}</span>
        </header>
        <fieldset>
          <legend>{L("Where does it stand?", "எந்த நிலையில் உள்ளது?")}</legend>
          <div className="choices steps">
            {STATUSES.map((s) => (
              <label key={s}>
                <input
                  type="radio"
                  name="status"
                  checked={draft.status === s}
                  onChange={() => set({ status: s })}
                />
                {APP_STATUS[s][lang]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="fields">
          <label>
            {L("Application number", "விண்ணப்ப எண்")}
            <input
              autoComplete="off"
              maxLength={40}
              value={draft.number ?? ""}
              onChange={(e) => set({ number: e.target.value || undefined })}
            />
          </label>
          {draft.status !== "open" && (
            <label>
              {L("Ask the office again on", "அலுவலகத்தில் மீண்டும் கேட்க")}
              <input
                type="date"
                value={draft.due ?? ""}
                onChange={(e) => set({ due: e.target.value || undefined })}
              />
            </label>
          )}
          <label>
            {L("Your charge (₹)", "உங்கள் கட்டணம் (₹)")}
            <input
              inputMode="numeric"
              maxLength={6}
              value={draft.charge ?? ""}
              onChange={(e) =>
                set({
                  charge: +e.target.value.replace(/\D/g, "") || undefined,
                })
              }
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              disabled={!draft.charge}
              checked={Boolean(draft.paid)}
              onChange={(e) =>
                set({ paid: e.target.checked ? Date.now() : undefined })
              }
            />
            {L("Paid", "செலுத்தியாயிற்று")}
          </label>
        </div>
        {draft.status !== "open" && draft.status !== "given" && (
          <section className="tell">
            <h3>{L("Tell the customer", "வாடிக்கையாளரிடம் சொல்ல")}</h3>
            <CallCard application={{ ...draft, told: now.told }} />
          </section>
        )}
        <div className="row end">
          {sure ? (
            <button
              type="button"
              className="btn danger"
              autoFocus
              onBlur={() => setSure(false)}
              onClick={() => {
                void deleteApplication(a.id);
                onClose();
              }}
            >
              {L("Delete for good", "நிரந்தரமாக நீக்கு")}
            </button>
          ) : (
            <button
              type="button"
              className="btn quiet"
              onClick={() => setSure(true)}
            >
              {L("Delete", "நீக்கு")}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => printWindow().show(receiptHtml(draft, shop, lang))}
          >
            <Printer aria-hidden size={15} />
            {L("Print a receipt", "ரசீது அச்சிடு")}
          </button>
          {!a.gone && (
            <button
              type="button"
              className="btn"
              onClick={() => void openCase(a.id)}
            >
              {L("Open the papers", "ஆவணங்களைத் திற")}
            </button>
          )}
          <button className="btn main">{L("Save", "சேமி")}</button>
        </div>
      </form>
    </dialog>
  );
}
