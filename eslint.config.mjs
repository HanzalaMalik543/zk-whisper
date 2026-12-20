import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "no-console": "error",
      "no-inline-comments": "error",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "node_modules/**",
    "artifacts/**",
    "cache/**",
    "typechain-types/**",
    "public/zk/**",
    ".kiro/**",
    "contracts/Groth16Verifier.sol",
    "circuits/build/**",
  ]),
]);

export default eslintConfig;