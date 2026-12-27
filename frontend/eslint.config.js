import js from "@eslint/js";
import ts from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";
export default [
  { ignores: ["dist", "dist-extension", "playwright-report", "test-results"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ["extension/build.mjs", "public/practice/*.js"],
    rules: { "no-undef": "off" },
  },
  {
    files: ["**/*.tsx"],
    plugins: { "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
];
