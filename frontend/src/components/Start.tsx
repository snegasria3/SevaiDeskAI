import { ArrowRight, GraduationCap } from "lucide-react";
import type { ReactNode } from "react";
import type { ToolName } from "../lib/api";
import { daySums, dayOf } from "../lib/applications";
import { useWorkspace } from "../lib/workspace";
import { TOOL_LIST } from "../pages/tools/toolList";
import { DropArea } from "./DropArea";
import { Kolam } from "./Kolam";
import { Link } from "./Link";
import { ServiceChips } from "./ServiceChips";
import { inLang } from "../lib/lang";

/** The photo and print jobs a counter gets most. */
const QUICK: ToolName[] = [
  "sheet",
  "newcard",
  "print",
  "compress",
  "cover",
  "letter",
];

/** The first screen of the day: ask, or press one of the usual things. */
export function Start({
  composer,
  onJob,
}: {
  composer: ReactNode;
  onJob: (tool: ToolName) => void;
}) {
  const { L, lang, applications } = useWorkspace();
  const sums = daySums(applications, dayOf(Date.now()));
  const real = applications.some((a) => !a.trial);
  return (
    <DropArea className="start">
      <div className="hello">
        <Kolam n={4} />
        <h1>
          {L("What does the customer need?", "வாடிக்கையாளருக்கு என்ன வேண்டும்?")}
        </h1>
      </div>
      {composer}
      <section className="usual">
        <h2>
          {L("Applications", "விண்ணப்பங்கள்")}
          <Link to="/services">{L("All services", "எல்லா சேவைகளும்")}</Link>
        </h2>
        <ServiceChips grid />
      </section>
      <section className="usual">
        <h2>
          {L("Photo and print", "போட்டோ, அச்சு")}
          <Link to="/tools">{L("All tools", "எல்லா கருவிகளும்")}</Link>
        </h2>
        <div className="replies grid jobs">
          {QUICK.map((id) => {
            const t = TOOL_LIST.find((x) => x.id === id)!;
            return (
              <button key={id} className="btn" onClick={() => onJob(id)}>
                <t.icon aria-hidden size={18} />
                {inLang(lang, t)}
              </button>
            );
          })}
        </div>
      </section>
      <Link to={real ? "/customers" : "/fill"} className="today">
        {real ? (
          <>
            <span>
              <strong>{sums.todo}</strong> {L("to do", "செய்ய வேண்டியவை")}
            </span>
            <span>
              <strong>{sums.sent}</strong>{" "}
              {L("submitted today", "இன்று சமர்ப்பித்தவை")}
            </span>
            {sums.earned > 0 && (
              <span>
                <strong>₹{sums.earned.toLocaleString("en-IN")}</strong>{" "}
                {L("earned today", "இன்றைய வருமானம்")}
              </span>
            )}
          </>
        ) : (
          <span className="first">
            <GraduationCap aria-hidden size={19} />
            {L(
              "New here? Practise 10 applications with invented customers.",
              "புதியவரா? கற்பனை வாடிக்கையாளர்களுடன் 10 விண்ணப்பங்களைப் பயிற்சி செய்யவும்.",
            )}
          </span>
        )}
        <ArrowRight aria-hidden size={17} />
      </Link>
      <p className="foot">
        {L("Not a government website.", "இது அரசு இணையதளம் அல்ல.")}
      </p>
    </DropArea>
  );
}
