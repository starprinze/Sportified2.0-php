import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { DIRECT_BACKEND_BACKLOG } from "./eslint.data-access-backlog.js";

export default tseslint.config(
  { ignores: ["dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  // Data-access boundary: UI code talks to the backend only through "@/api".
  // That is what lets Phase 2 swap Supabase for the Laravel API without touching screens.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/api/**",
      "src/integrations/**",
      "src/test/**",
      "src/**/*.test.{ts,tsx}",
      ...DIRECT_BACKEND_BACKLOG,
    ],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["@/integrations/supabase/*", "@supabase/supabase-js"],
          message: "Do not call the backend directly from UI code. Add or use a function in src/api (see docs/data-access-layer.md).",
        }],
      }],
    },
  },
);
