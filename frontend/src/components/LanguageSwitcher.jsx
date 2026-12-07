import { useTranslation } from "react-i18next";

import { LANGUAGES, changeLanguage } from "../i18n";

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

  return (
    <div className="lang-switch" role="group" aria-label={t("language.label")}>
      {LANGUAGES.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          className={i18n.resolvedLanguage === code ? "active" : ""}
          aria-pressed={i18n.resolvedLanguage === code}
          onClick={() => changeLanguage(code)}
          title={label}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
