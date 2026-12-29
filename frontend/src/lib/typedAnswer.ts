import { ageOn } from "./age";
import { isoDate } from "./customers";
import type { Answer, Service } from "./types";

type Question = Service["questions"][number];

const YES =
  /^(yes|yeah|yep|ya|yup|haan|aam|aama|aamaam|ஆம்|ஆமா|ஆமாம்|உண்டு|உள்ளது|இருக்கு|இருக்கிறது)(?=$|[\s,.!])/i;
const NO =
  /^(no|nope|nah|nahi|illa|illai|illey|இல்லை|இல்ல|கிடையாது)(?=$|[\s,.!])/i;
const UNSURE =
  /^(not sure|no idea|don'?t know|i don'?t know|theriyathu|theriyala|தெரியவில்லை|தெரியாது|தெரியல)[.!\s]*$/i;
/** "25", "age 25", "he is 25 years old", "வயது 25". */
const AGE =
  /^(?:(?:the )?(?:applicant|customer|age|he|she|they|அவர்|வயது)[\s:]*(?:is|are|'s)?\s*)?(\d{1,3})\s*(?:years?(?: old)?|yrs?|வயது)?[.!\s]*$/i;

/** Whether this birth date makes the answer "yes". */
export function answerFor(
  rule: NonNullable<Question["known_by"]>,
  born: string,
  today: string,
): boolean {
  if (rule.since) return born >= rule.since;
  return answerForAge(rule, ageOn(born, today)!.years)!;
}

function answerForAge(
  rule: NonNullable<Question["known_by"]>,
  age: number,
): boolean | null {
  if (rule.between) return age >= rule.between[0] && age <= rule.between[1];
  return rule.under ? age < rule.under : null;
}

/**
 * What a typed line says to the yes or no question on the screen. Null means that it is not
 * plainly an answer, so the agent reads it. Nothing here is guessed.
 */
export function typedAnswer(
  q: Question,
  text: string,
  today: string,
): Answer | "unsure" | null {
  const line = text.trim();
  if (!line || line.includes("?")) return null;
  if (UNSURE.test(line)) return "unsure";
  if (q.known_by) {
    const age = AGE.exec(line);
    if (age && Number(age[1]) <= 120)
      return answerForAge(q.known_by, Number(age[1]));
    const born = isoDate(line);
    if (ageOn(born, today)) return answerFor(q.known_by, born, today);
  }
  // A long sentence may say more than yes or no.
  if (q.answer_type !== "boolean" || line.split(/\s+/).length > 6) return null;
  return YES.test(line) ? true : NO.test(line) ? false : null;
}
