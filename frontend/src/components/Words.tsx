import type { CSSProperties } from "react";
import { blocksOf, wordsOf } from "../lib/richText";

/** The longest a reply takes to appear, in milliseconds. */
const LONGEST = 1_400;

/**
 * A reply as it is meant: paragraphs, lists and bold words. A new one appears word by word. The
 * whole text is on the page from the start, so it can be read aloud, copied and searched at once.
 */
export function Words({ text, fresh }: { text: string; fresh: boolean }) {
  const blocks = blocksOf(text);
  const total = text.split(/\s+/).length;
  const pace = Math.min(28, LONGEST / total);
  let n = 0;
  const line = (words: string) =>
    wordsOf(words).map(({ word, bold }, i) => {
      const style = fresh
        ? ({ "--at": `${Math.round(n++ * pace)}ms` } as CSSProperties)
        : undefined;
      const Tag = bold ? "strong" : "span";
      return (
        <Tag key={i} style={style}>
          {word}
        </Tag>
      );
    });
  return (
    <div className={"words" + (fresh ? " fresh" : "")}>
      {blocks.map((b, i) => {
        if (b.type === "p") return <p key={i}>{line(b.lines.join(" "))}</p>;
        const List = b.type;
        return (
          <List key={i}>
            {b.lines.map((l, k) => (
              <li key={k}>{line(l)}</li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
