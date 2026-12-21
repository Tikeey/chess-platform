import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./locales/en.json";
import kk from "./locales/kk.json";
import ru from "./locales/ru.json";

export const LANGUAGES = [
  { code: "ru", label: "Русский" },
  { code: "kk", label: "Қазақша" },
  { code: "en", label: "English" },
];

const STORAGE_KEY = "language";
const DEFAULT_LANGUAGE = "ru";
const TEXT_RISE_MS = 300; // the same time as in styles.css
let textRise;

function storedLanguage() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.some((l) => l.code === value) ? value : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

// Until auth exists, the choice lives in localStorage.
// Once the user is logged in, it will also be saved to the profile (section 6.8).
export function changeLanguage(code) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // Storage can be unavailable (private mode); the switch still works for this tab.
  }
  const root = globalThis.document?.getElementById?.("root"); // absent in the Node tests
  if (root && code !== i18n.resolvedLanguage && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // The new text rises into place (styles.css). A quick second choice starts it again.
    clearTimeout(textRise);
    root.classList.remove("lang-enter");
    void root.offsetWidth;
    root.classList.add("lang-enter");
    textRise = setTimeout(() => root.classList.remove("lang-enter"), TEXT_RISE_MS);
  }
  return i18n.changeLanguage(code);
}

i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
  document.title = i18n.t("app.name");
});

i18n.use(initReactI18next).init({
  resources: { ru: { translation: ru }, kk: { translation: kk }, en: { translation: en } },
  lng: storedLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export default i18n;
