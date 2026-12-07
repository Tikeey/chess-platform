import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";

export default function HomePage() {
  const { t } = useTranslation();
  const [state, setState] = useState("checking");

  useEffect(() => {
    let cancelled = false;
    api("/health/")
      .then((data) => !cancelled && setState(data.database === "ok" ? "ok" : "error"))
      .catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section>
      <h1>{t("home.title")}</h1>
      <p className="lead">{t("app.tagline")}</p>
      <p>{t("home.intro")}</p>

      <div className="card">
        <h2>{t("status.title")}</h2>
        <dl className="status">
          <dt>{t("status.api")}</dt>
          <dd className={`pill ${state}`}>{t(`status.${state}`)}</dd>
          <dt>{t("status.database")}</dt>
          <dd className={`pill ${state}`}>{t(`status.${state}`)}</dd>
        </dl>
      </div>
    </section>
  );
}
