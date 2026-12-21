import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useAuth } from "../auth/AuthContext.jsx";
import { LANGUAGES } from "../i18n";

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const { setLanguage } = useAuth();
  // Not `disabled` while saving: a disabled button drops the focus and blocks the next choice.
  const [saving, setSaving] = useState(false);
  const latest = useRef(0);
  const [failed, setFailed] = useState(false);

  async function selectLanguage(code) {
    const turn = ++latest.current;
    setSaving(true);
    setFailed(false);
    try {
      await setLanguage(code);
    } catch {
      if (turn === latest.current) setFailed(true);
    } finally {
      if (turn === latest.current) setSaving(false);
    }
  }

  return (
    <div className="lang-switch" role="group" aria-label={t("language.label")} aria-busy={saving}>
      {LANGUAGES.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          className={i18n.resolvedLanguage === code ? "active" : ""}
          aria-pressed={i18n.resolvedLanguage === code}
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
