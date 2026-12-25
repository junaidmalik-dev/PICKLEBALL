import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["**/dist/", "**/playwright-report/", "**/test-results/", "ml/"] },
  ...tseslint.configs.recommended,
  { files: ["apps/web/src/**/*.{ts,tsx}"], ...reactHooks.configs.flat.recommended },
  {
    // These packages must run anywhere, so they may use nothing but each other.
    // Their tsconfig also leaves out the browser types.
    files: ["packages/{types,scoring-engine,match-state}/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: "^(?!\\./|zod$|@pickleball/(types|scoring-engine)$)", message: "Keep this package pure." }] },
      ],
      "no-restricted-globals": ["error", "window", "document", "navigator", "indexedDB", "crypto", "fetch"],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: "Pass the time in." },
        { object: "Math", property: "random", message: "Pass ids in." },
      ],
    },
  },
);
