/** A reply as paragraphs and lists. Only what the agent may write: lines, "- ", "1." and **bold**. */
export interface Block {
  type: "p" | "ul" | "ol";
  lines: string[];
}

export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | undefined;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      open = undefined;
      continue;
    }
    const item = /^(?:([-•*])|\d{1,2}[.)])\s+(.+)$/.exec(line);
    const type = item ? (item[1] ? "ul" : "ol") : "p";
    const words = item ? item[2] : line.replace(/^#{1,4}\s+/, "");
    // One paragraph for each line, because the agent writes short ones.
    if (!open || type === "p" || open.type !== type) {
      open = { type, lines: [] };
      blocks.push(open);
    }
    open.lines.push(words);
  }
  return blocks;
}

/** Words with a mark for the bold ones, so they can appear one after another. */
export function wordsOf(line: string): { word: string; bold: boolean }[] {
  return line.split(/(\*\*[^*]+\*\*)/).flatMap((part) => {
    const bold = /^\*\*[^*]+\*\*$/.test(part);
    const plain = bold ? part.slice(2, -2) : part;
    return plain
      .split(/(?<=\s)/)
      .filter(Boolean)
      .map((word) => ({ word, bold }));
  });
}
