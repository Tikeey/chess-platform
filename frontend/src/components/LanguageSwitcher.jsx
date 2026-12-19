import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useAuth } from "../auth/AuthContext.jsx";
import { LANGUAGES } from "../i18n";

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const { setLanguage } = useAuth();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function selectLanguage(code) {
    setSaving(true);
    setFailed(false);
    try {
      await setLanguage(code);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="lang-switch" role="group" aria-label={t("language.label")}>
      {LANGUAGES.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          className={i18n.resolvedLanguage === code ? "active" : ""}
          aria-pressed={i18n.resolvedLanguage === code}
          disabled={saving}
          onClick={() => selectLanguage(code)}
          title={label}
        >
          {code.toUpperCase()}
        </button>
      ))}
      {failed && <span role="alert">{t("language.saveFailed")}</span>}
    </div>
  );
}
