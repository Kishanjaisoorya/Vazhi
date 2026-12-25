import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

// eslint-config-next 15 ships legacy (eslintrc) presets; FlatCompat adapts them
// to ESLint 9's flat config, exactly as create-next-app@15 scaffolds it.
const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  // Flat config lints dot-folders too, so skip build output and local tooling
  // (.claude can hold whole extra checkouts of this repo).
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", ".claude/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default config;
