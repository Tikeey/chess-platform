// Check key parity, non-empty strings and interpolation variables in every locale.
// Run with: npm run check:i18n
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = new URL("../src/i18n/locales/", import.meta.url);
const languages = ["en", "ru", "kk"];

function flatten(obj, prefix = "") {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === "object" ? flatten(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]],
  );
}

const messages = Object.fromEntries(
  languages.map((lng) => {
    const path = fileURLToPath(new URL(`${lng}.json`, dir));
    return [lng, new Map(flatten(JSON.parse(readFileSync(path, "utf8"))))];
  }),
);

function variables(value) {
  return [...value.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort().join(",");
}

const all = new Set(languages.flatMap((lng) => [...messages[lng].keys()]));
let failed = false;

for (const lng of languages) {
  const missing = [...all].filter((key) => !messages[lng].has(key));
  for (const [key, value] of messages[lng]) {
    const reference = messages.en.get(key);
    if (typeof value !== "string" || !value.trim()) {
      failed = true;
      console.error(`${lng}: empty or invalid translation for ${key}`);
    } else if (typeof reference === "string" && variables(value) !== variables(reference)) {
      failed = true;
      console.error(`${lng}: interpolation variables differ from English for ${key}`);
    }
  }
  if (missing.length) {
    failed = true;
    console.error(`${lng}: missing ${missing.length} key(s):\n  ${missing.join("\n  ")}`);
  }
}

if (failed) process.exit(1);
console.log(`OK: ${all.size} keys in ${languages.join(", ")}`);
