import { useTranslation } from "react-i18next";

import { useAuth } from "../auth/AuthContext.jsx";
import { LANGUAGES } from "../i18n";

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const { setLanguage } = useAuth();

  return (
    <div className="lang-switch" role="group" aria-label={t("language.label")}>
      {LANGUAGES.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          className={i18n.resolvedLanguage === code ? "active" : ""}
          aria-pressed={i18n.resolvedLanguage === code}
          onClick={() => setLanguage(code)}
          title={label}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
