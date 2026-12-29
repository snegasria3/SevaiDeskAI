import { useState } from "react";
import { FilePick, PICTURES } from "../../components/FilePick";
import { cardSheet } from "../../lib/pdf";
import { useAuto, useGiven, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

import { useMaker } from "./shared";

export function CardTool() {
  const inChat = useInChat();
  const { L } = useWorkspace();
  const { busy, make, reset, view } = useMaker();
  const [sides, setSides] = useState<(File | null)[]>([null, null]);
  const names = [L("Front side", "முன் பக்கம்"), L("Back side", "பின் பக்கம்")];
  const run = () =>
    make(async () => [
      {
        blob: await cardSheet([sides[0]!, sides[1]!]),
        look: sides[0]!,
        name: "card-a4.pdf",
        detail: "A4",
        print: true,
      },
    ]);
  useGiven((files) => {
    reset();
    setSides((now) => {
      const next = [...now];
      for (const f of files) next[next[0] ? 1 : 0] = f;
      return next;
    });
  });
  useAuto(Boolean(sides[0] && sides[1]), () => void run());
  if (inChat) return view;
  return (
    <>
      <p className="hint">
        {L(
          "Print a card the customer brought, at its real size.",
          "வாடிக்கையாளர் கொண்டுவந்த அட்டையை அதன் உண்மையான அளவில் அச்சிடலாம்.",
        )}
      </p>
      {names.map((name, i) => (
        <div key={i}>
          <FilePick
            multiple={false}
            accept={PICTURES}
            label={sides[i] ? `${name}: ${sides[i].name}` : name}
            onFiles={([f]) => {
              reset();
              setSides(sides.map((s, k) => (k === i ? f : s)));
            }}
          />
        </div>
      ))}
      <button
        className="btn main"
        disabled={!sides[0] || !sides[1] || busy}
        onClick={() => void run()}
      >
        {L("Make the A4 page", "A4 பக்கத்தைத் தயாரி")}
      </button>
      {view}
    </>
  );
}
