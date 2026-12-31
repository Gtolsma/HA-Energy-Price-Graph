import js from "@eslint/js";
import globals from "globals";

export default [
  // Built from frontend/src.
  { ignores: ["custom_components/energy_price_graph/frontend/"] },
  js.configs.recommended,
  {
    files: ["frontend/src/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: globals.browser,
    },
    rules: {
      // Empty catch blocks are used on purpose for best-effort code.
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-unused-vars": ["error", { caughtErrors: "none" }],
    },
  },
  {
    // Partly runs in Node, partly in the page it photographs.
    files: ["docs/screenshots/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    files: ["tests/js/**/*.mjs", "frontend/build.mjs", "eslint.config.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: globals.node,
    },
  },
];
