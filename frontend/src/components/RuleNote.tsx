import type { Conflict } from "../lib/compare";
import { matchRule } from "../lib/rules";
import { useWorkspace } from "../lib/workspace";

/** The official rule of this service for a detail that differs, with its page. */
export function RuleNote({ conflict }: { conflict: Conflict }) {
  const { L, job } = useWorkspace();
  const { service } = job;
  if (!service) return null;
  const rule = matchRule(service, conflict);
  const source = service.sources.find((s) => rule?.source_ids.includes(s.id));
  return (
    <p className="rule">
      {rule
        ? L(rule.note_en, rule.note_ta)
        : L(
            "The official pages I read for this service give no rule about this. Go by the original papers.",
            "இந்தச் சேவைக்கு நான் படித்த அதிகாரப்பூர்வ பக்கங்களில் இதற்கு விதி இல்லை. அசல் ஆவணங்களைப் பார்த்து முடிவு செய்யவும்.",
          )}{" "}
      {source && (
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {source.anchor}
        </a>
      )}
    </p>
  );
}
