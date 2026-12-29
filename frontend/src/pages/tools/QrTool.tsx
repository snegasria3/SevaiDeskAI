import { useState } from "react";
import { encode, FileProblem } from "../../lib/image";
import { qrCanvas, qrText, type QrKind } from "../../lib/qr";
import { useAuto, useGivenValues, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

import { useMaker } from "./shared";

export function QrTool() {
  const { L } = useWorkspace();
  const inChat = useInChat();
  const { busy, make, reset, view } = useMaker();
  const [kind, setKind] = useState<QrKind>("link");
  const [v, setV] = useState<Record<string, string>>({});
  const set = (key: string, value: string) => {
    reset();
    setV({ ...v, [key]: value });
  };
  const kinds: [QrKind, string, string][] = [
    ["link", L("Link", "இணைப்பு"), L("Web address", "இணைய முகவரி")],
    ["whatsapp", "WhatsApp", L("Mobile number", "கைபேசி எண்")],
    ["upi", "UPI", L("UPI ID", "UPI ஐடி")],
    ["text", L("Text", "உரை"), L("Text", "உரை")],
  ];
  const text = qrText(kind, v);
  useGivenValues((values) => {
    if (
      values.kind === "link" ||
      values.kind === "whatsapp" ||
      values.kind === "upi" ||
      values.kind === "text"
    )
      setKind(values.kind);
    setV(values);
  });
  const run = () =>
    make(async () => {
      let canvas;
      try {
        canvas = qrCanvas(text!);
      } catch {
        throw new FileProblem("impossible");
      }
      return [
        {
          blob: await encode(canvas, "image/png"),
          name: `qr-${kind}.png`,
          print: true,
          detail: L("Scan it once to check", "ஒருமுறை ஸ்கேன் செய்து பார்க்கவும்"),
        },
      ];
    });
  useAuto(Boolean(text && !busy), () => void run());
  if (inChat) return view;
  return (
    <>
      <div className="fields">
        <label>
          {L("For", "எதற்கு")}
          <select
            value={kind}
            onChange={(e) => {
              reset();
              setV({});
              setKind(e.target.value as QrKind);
            }}
          >
            {kinds.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {kinds.find(([id]) => id === kind)![2]}
          <input
            autoComplete="off"
            maxLength={500}
            value={v.main ?? ""}
            onChange={(e) => set("main", e.target.value)}
          />
        </label>
        {(kind === "whatsapp" || kind === "upi") && (
          <label>
            {kind === "upi"
              ? L("Name shown to the payer", "செலுத்துபவருக்குத் தெரியும் பெயர்")
              : L("First message", "முதல் செய்தி")}
            <input
              maxLength={200}
              value={v.note ?? ""}
              onChange={(e) => set("note", e.target.value)}
            />
          </label>
        )}
        {kind === "upi" && (
          <label>
            {L("Amount (₹), if fixed", "தொகை (₹), நிலையானால்")}
            <input
              inputMode="decimal"
              maxLength={9}
              value={v.amount ?? ""}
              onChange={(e) =>
                set("amount", e.target.value.replace(/[^\d.]/g, ""))
              }
            />
          </label>
        )}
      </div>
      <button
        className="btn main"
        disabled={!text || busy}
        onClick={() => void run()}
      >
        {L("Make the QR code", "QR குறியீட்டைத் தயாரி")}
      </button>
      {view}
    </>
  );
}
