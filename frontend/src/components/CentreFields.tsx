import { mobileOf } from "../lib/calls";
import { inLang } from "../lib/lang";
import { CENTRE } from "../lib/settings";
import { useWorkspace } from "../lib/workspace";

export interface Centre {
  centre: string;
  phone: string;
  state: string;
}
/** An empty number is fine. Any other must be an Indian mobile number. */
export const goodPhone = (text: string) => !text.trim() || mobileOf(text);

/** What customers know the centre by, for a new account and for Settings. */
export function CentreFields({
  value: v,
  onChange,
}: {
  value: Centre;
  onChange: (part: Partial<Centre>) => void;
}) {
  const { L, lang, states } = useWorkspace();
  return (
    <>
      <label>
        {L("Centre name", "மையத்தின் பெயர்")}
        <input
          value={v.centre}
          placeholder={CENTRE}
          maxLength={80}
          autoComplete="organization"
          onChange={(e) => onChange({ centre: e.target.value })}
        />
      </label>
      <label>
        {L("Your phone number", "உங்கள் கைபேசி எண்")}
        <input
          type="tel"
          inputMode="numeric"
          value={v.phone}
          maxLength={15}
          autoComplete="tel-national"
          aria-invalid={!goodPhone(v.phone)}
          onChange={(e) => onChange({ phone: e.target.value })}
        />
      </label>
      <label>
        {L("State", "மாநிலம்")}
        <select
          value={v.state}
          onChange={(e) => onChange({ state: e.target.value })}
        >
          {states.map((s) => (
            <option key={s.id} value={s.id}>
              {inLang(lang, s)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
