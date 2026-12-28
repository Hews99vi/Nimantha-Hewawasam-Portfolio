import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // cPanel's startup file loads the generated CommonJS standalone server.
  { files: ["scripts/deploy/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
  globalIgnores([
    ".next/**",
    ".cloudflare/output/**",
    ".cloudflare/types/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".impeccable/review/**",
    ".release/**",
  ]),
]);

export default eslintConfig;
