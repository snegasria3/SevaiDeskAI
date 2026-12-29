import { useCallback, useState } from "react";
import { FilePick, PICTURES } from "../../components/FilePick";
import { ageOn } from "../../lib/age";
import { bioData, fontsReady } from "../../lib/cards";
import { valueOf, type Customer } from "../../lib/details";
import { decode, encode } from "../../lib/image";
import { canvasPdf } from "../../lib/pdf";
import {
  useAuto,
  useGiven,
  useGivenValues,
  useInChat,
} from "../../lib/toolFeed";
import type { Lang } from "../../lib/types";
import { useWorkspace } from "../../lib/workspace";
import { CustomerPick, photoOf, useMaker, usePicture } from "./shared";
import { LangSelect } from "../../components/LangSelect";
import { textIn } from "../../lib/lang";
import { useList } from "../../lib/useWords";

const LINES: [string, string, string, number?][] = [
  ["name", "Name", "பெயர்"],
  ["father_name", "Father's name", "தந்தை பெயர்"],
  ["mother_name", "Mother's name", "தாய் பெயர்"],
  ["date_of_birth", "Date of birth", "பிறந்த தேதி"],
  ["gender", "Gender", "பாலினம்"],
  ["marital", "Marital status", "திருமண நிலை"],
  ["religion", "Religion", "மதம்"],
  ["community", "Community", "வகுப்பு"],
  ["education", "Education", "கல்வி", 300],
  ["experience", "Work experience", "பணி அனுபவம்", 300],
  ["languages", "Languages known", "தெரிந்த மொழிகள்"],
  ["address", "Address", "முகவரி", 200],
  ["mobile", "Mobile", "கைபேசி"],
  ["email", "Email", "மின்னஞ்சல்"],
];

export function BiodataTool() {
  const { L, lang } = useWorkspace();
  const inChat = useInChat();
  const { busy, make, reset, view, setError } = useMaker();
  const { picture, open } = usePicture(setError);
  const [v, setV] = useState<Record<string, string>>({});
  const [paperLang, setTongue] = useState<Lang>("en");
  const tongue = inChat ? lang : paperLang;
  const set = (part: Record<string, string>) => {
    reset();
    setV((old) => ({ ...old, ...part }));
  };
  const fill = useCallback((c: Customer) => {
    const known = LINES.map(([key]) => [key, valueOf(c.fields, key)]);
    setV((old) => ({
      ...old,
      ...Object.fromEntries(known.filter(([, value]) => value)),
    }));
    const photo = photoOf(c);
    if (photo) void open(photo);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useGiven(([f]) => void open(f));
  useGivenValues(({ phone, ...values }) =>
    set({ ...values, ...(phone ? { mobile: phone } : {}) }),
  );
  const loaded = useList(tongue);
  const run = () =>
    make(async () => {
      await fontsReady();
      const T = (en: string, ta: string) => textIn(tongue, en, ta);
      const today = new Date().toLocaleDateString("en-CA");
      const age = v.date_of_birth ? ageOn(v.date_of_birth, today) : null;
      const shown = (key: string) =>
        key === "date_of_birth" && v[key]
          ? v[key].split("-").reverse().join("-") +
            (age ? T(` (age ${age.years})`, ` (வயது ${age.years})`) : "")
          : (v[key] ?? "");
      const photo = picture && (await decode(picture.file));
      const page = bioData(
        T("Bio-data", "சுயவிவரம்"),
        LINES.map(([key, en, ta]) => [T(en, ta), shown(key)]),
        photo,
        T(
          "The details above are true to the best of my knowledge.\nPlace:\nDate:                                                                                       Signature:",
          "மேலே உள்ள விவரங்கள் நான் அறிந்தவரை உண்மை.\nஇடம்:\nதேதி:                                                                                       கையொப்பம்:",
        ),
      );
      photo?.close();
      return [
        {
          blob: await canvasPdf([page]),
          look: await encode(page, "image/png"),
          name: "bio-data.pdf",
          print: true,
        },
      ];
    });
  useAuto(Boolean(v.name && loaded && !busy), () => void run());
  if (inChat) return view;
  return (
    <>
      <CustomerPick onPick={fill} />
      <FilePick
        multiple={false}
        accept={PICTURES}
        label={
          picture
            ? L("Change the photo", "போட்டோவை மாற்று")
            : L("Add the photo", "போட்டோவைச் சேர்")
        }
        onFiles={([f]) => {
          reset();
          void open(f);
        }}
      />
      <div className="fields">
        <label>
          {L("Language of the page", "பக்கத்தின் மொழி")}
          <LangSelect
            value={tongue}
            onChange={(next) => {
              reset();
              setTongue(next);
            }}
          />
        </label>
        {LINES.map(([key, en, ta, max]) => (
          <label key={key}>
            {L(en, ta)}
            <input
              autoComplete="off"
              type={key === "date_of_birth" ? "date" : "text"}
              maxLength={max ?? 60}
              value={v[key] ?? ""}
              onChange={(e) => set({ [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <button
        className="btn main"
        disabled={!v.name?.trim() || busy}
        onClick={() => void run()}
      >
        {L("Make the bio-data", "பயோடேட்டா தயாரி")}
      </button>
      {view}
    </>
  );
}
