// Collects every sentence of the screens that stands beside its Tamil text, as a JSON list.
// Gaps become {0}, {1}. scripts/translate.py turns the list into the other languages.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const TAMIL = /[\u0b80-\u0bff]/;
// Word lists that are only compared with a form or with speech, never shown.
const COMPARED = /(options|spoken)\.ts$/;
const found = new Set();

/** The texts an expression can become. A gap is \0. null means it is no text. */
function texts(node) {
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node))
    return texts(node.expression);
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isConditionalExpression(node)) {
    const both = [texts(node.whenTrue), texts(node.whenFalse)];
    return both.every(Boolean) ? both.flat() : null;
  }
  if (ts.isBinaryExpression(node)) {
    if (node.operatorToken.kind !== ts.SyntaxKind.PlusToken) return null;
    const both = [texts(node.left), texts(node.right)];
    if (!both.some(Boolean)) return null;
    return join2(both[0] ?? ["\0"], both[1] ?? ["\0"]);
  }
  if (ts.isTemplateExpression(node))
    return node.templateSpans.reduce(
      (all, span) =>
        join2(join2(all, texts(span.expression) ?? ["\0"]), [
          span.literal.text,
        ]),
      [node.head.text],
    );
  return null;
}
const join2 = (a, b) => a.flatMap((x) => b.map((y) => x + y)).slice(0, 24);

function add(node) {
  for (const text of texts(node) ?? []) {
    let n = 0;
    const line = text.replaceAll("\0", () => `{${n++}}`);
    if (/[A-Za-z]{2}/.test(line.replace(/\{\d\}/g, "")) && !TAMIL.test(line))
      found.add(line);
  }
}
const tamil = (node) => TAMIL.test(node.getText());

function walk(node) {
  // L("Save", "சேமி"), ["Save", "சேமி"], { en: "Save", ta: "சேமி" }
  const list = ts.isCallExpression(node)
    ? node.arguments
    : ts.isArrayLiteralExpression(node)
      ? node.elements
      : [];
  for (let i = 1; i < list.length; i++)
    if (tamil(list[i]) && texts(list[i]) && !tamil(list[i - 1]))
      add(list[i - 1]);
  if (ts.isObjectLiteralExpression(node)) {
    const named = new Map(
      node.properties.flatMap((p) =>
        ts.isPropertyAssignment(p) ? [[p.name.getText(), p.initializer]] : [],
      ),
    );
    for (const [name, value] of named) {
      const twin = named.get(name.replace(/en$/, "ta"));
      if (name.endsWith("en") && twin && tamil(twin)) add(value);
    }
  }
  ts.forEachChild(node, walk);
}

for (const folder of ["src", "extension"])
  for (const file of readdirSync(join(root, folder), { recursive: true })) {
    if (!/\.tsx?$/.test(file) || COMPARED.test(file)) continue;
    const path = join(root, folder, file);
    const code = readFileSync(path, "utf8");
    if (!TAMIL.test(code)) continue;
    walk(ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true));
  }
process.stdout.write(JSON.stringify([...found].sort(), null, 1));
