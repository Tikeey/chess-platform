// Fails if the ru / kk / en translation files do not have exactly the same keys.
// Run with: npm run check:i18n
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = new URL("../src/i18n/locales/", import.meta.url);
const languages = ["en", "ru", "kk"];

function flatten(obj, prefix = "") {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === "object" ? flatten(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

const keys = Object.fromEntries(
  languages.map((lng) => {
    const path = fileURLToPath(new URL(`${lng}.json`, dir));
    return [lng, new Set(flatten(JSON.parse(readFileSync(path, "utf8"))))];
  }),
);

const all = new Set(languages.flatMap((lng) => [...keys[lng]]));
let failed = false;

for (const lng of languages) {
  const missing = [...all].filter((key) => !keys[lng].has(key));
  if (missing.length) {
    failed = true;
    console.error(`${lng}: missing ${missing.length} key(s):\n  ${missing.join("\n  ")}`);
  }
}

if (failed) process.exit(1);
console.log(`OK: ${all.size} keys in ${languages.join(", ")}`);
