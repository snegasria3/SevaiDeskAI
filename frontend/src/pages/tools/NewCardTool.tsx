import { useCallback, useEffect, useState } from "react";
import { FilePick, PICTURES } from "../../components/FilePick";
import {
  CARD_COLOURS,
  cardBack,
  cardFront,
  fontsReady,
  looksOfficial,
  type IdCard,
} from "../../lib/cards";
import { valueOf, type Customer } from "../../lib/details";
import { decode, encode, render } from "../../lib/image";
import { cardSheet } from "../../lib/pdf";
import { HEAD } from "../../lib/portrait";
import {
  useAuto,
  useGiven,
  useGivenValues,
  useInChat,
} from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";
import {
  CustomerPick,
  photoOf,
  useMaker,
  usePicture,
  usePortrait,
} from "./shared";

const EMPTY: IdCard = {
  org: "",
  place: "",
  name: "",
  role: "",
  number: "",
  phone: "",
  blood: "",
  valid: "",
  address: "",
};

/** The shape of the photo on the card. */
const PHOTO = 0.8;

/** A new card for the staff of a shop or the pupils of a school. Never one of the state. */
export function NewCardTool() {
  const inChat = useInChat();
  const { L, session } = useWorkspace();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const { crop, ready: cut } = usePortrait(picture, PHOTO, HEAD.card);
  const [card, setCard] = useState<IdCard>({
    ...EMPTY,
    org: session?.account.centre ?? "",
  });
  const [colour, setColour] = useState(CARD_COLOURS[0]);
  const [upright, setUpright] = useState(true);
  const [look, setLook] = useState<string | null>(null);
  const refused = looksOfficial(card.org, card.place, card.role);
  const set = (part: Partial<IdCard>) => {
    reset();
    setCard((c) => ({ ...c, ...part }));
  };
  const fill = useCallback(
    (c: Customer) => {
      setCard((old) => ({
        ...old,
        name: c.fields.name ?? old.name,
        phone: c.fields.mobile ?? old.phone,
        address: valueOf(c.fields, "address") || old.address,
      }));
      const photo = photoOf(c);
      if (photo) void open(photo);
    },
    // The picture opener only sets state, so its identity does not matter.
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useGiven(([f]) => void open(f));
  useGivenValues((v) => {
    const known = Object.entries(v).filter(([k]) => k in EMPTY);
    set(Object.fromEntries(known));
  });

  const portrait = useCallback(async () => {
    if (!picture || !cut) return null;
    const whole = await decode(picture.file);
    const wide = Math.min(900, crop.w * whole.width);
    const photo = render(whole, { width: wide, height: wide / PHOTO, crop });
    whole.close();
    return photo;
  }, [crop, cut, picture]);
  // The card on the screen is the card that will be printed.
  useEffect(() => {
    let gone = false;
    void (async () => {
      await fontsReady();
      const front = cardFront(card, await portrait(), colour, upright);
      if (!gone) setLook(front.toDataURL("image/jpeg", 0.85));
    })();
    return () => void (gone = true);
  }, [card, colour, portrait, upright]);

  const run = () =>
    make(async () => {
      await fontsReady();
      const front = cardFront(card, await portrait(), colour, upright);
      const back = cardBack(card, colour, upright);
      const [a, b] = await Promise.all(
        [front, back].map((c) => encode(c, "image/png")),
      );
      const file = card.name.trim().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-");
      return [
        {
          blob: await cardSheet([a, b]),
          look: a,
          name: `id-card-${file}.pdf`,
          detail: L("Front and back on A4", "முன், பின் A4-இல்"),
          print: true,
        },
      ];
    });
  const ready = Boolean(card.org.trim() && card.name.trim() && !refused);
  useAuto(ready && cut, () => void run());
  const field = (key: keyof IdCard, en: string, ta: string, max = 40) => (
    <label key={key}>
      {L(en, ta)}
      <input
        autoComplete="off"
        maxLength={max}
        value={card[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </label>
  );
  const refusal = refused && (
    <p className="error" role="alert">
      {L(
        "I do not make cards that look like a government card. The office issues those.",
        "அரசு அட்டை போன்ற அட்டைகளை நான் தயாரிப்பதில்லை. அவற்றை அலுவலகமே வழங்கும்.",
      )}
    </p>
  );
  if (inChat)
    return (
      <>
        {refusal}
        {!refused && view}
      </>
    );
  return (
    <>
      <CustomerPick onPick={fill} />
      <div className="card-maker">
        {look && (
          <img
            src={look}
            className={upright ? "upright" : ""}
            alt={L("The card so far", "இதுவரை அட்டை")}
          />
        )}
        <div className="stack">
          <FilePick
            multiple={false}
            accept={PICTURES}
            label={
              picture
                ? L("Change the photo", "போட்டோவை மாற்று")
                : L("Add the photo", "போட்டோவைச் சேர்")
            }
            onFiles={([f]) => void open(f)}
          />
          <div className="fields">
            {field("org", "Shop, school or company", "கடை / பள்ளி / நிறுவனம்")}
            {field("name", "Name", "பெயர்")}
            {field("role", "Role or class", "பதவி / வகுப்பு")}
            {field("number", "ID number", "அடையாள எண்", 20)}
            {field("phone", "Phone", "கைபேசி", 15)}
          </div>
          <details>
            <summary>
              {L("More lines and colours", "மேலும் வரிகள், நிறம்")}
            </summary>
            <div className="fields">
              {field("place", "Place or tagline", "ஊர்")}
              {field("blood", "Blood group", "இரத்த வகை", 4)}
              {field("valid", "Valid until", "செல்லுபடி", 20)}
              {field("address", "Address", "முகவரி", 160)}
              <label>
                {L("Shape", "வடிவம்")}
                <select
                  value={upright ? "up" : "wide"}
                  onChange={(e) => {
                    reset();
                    setUpright(e.target.value === "up");
                  }}
                >
                  <option value="up">{L("Upright", "நெடுக்கு")}</option>
                  <option value="wide">{L("Wide", "குறுக்கு")}</option>
                </select>
              </label>
            </div>
            <div
              className="colours"
              role="group"
              aria-label={L("Colour", "நிறம்")}
            >
              {CARD_COLOURS.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={c === colour}
                  aria-label={L(`Colour ${i + 1}`, `நிறம் ${i + 1}`)}
                  style={{ background: c }}
                  onClick={() => {
                    reset();
                    setColour(c);
                  }}
                />
              ))}
            </div>
          </details>
        </div>
      </div>
      {refusal}
      <button
        className="btn main"
        disabled={!ready || busy || Boolean(picture && !cut)}
        onClick={() => void run()}
      >
        {L("Make the card", "அட்டையைத் தயாரி")}
      </button>
      {view}
    </>
  );
}
