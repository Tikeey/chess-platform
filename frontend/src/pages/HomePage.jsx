import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";

export default function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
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
      <h1>{user ? t("home.greeting", { name: user.username }) : t("home.title")}</h1>
      <p className="lead">{t("app.tagline")}</p>

      {user && user.onboarding !== "done" && (
        <div className="card onboarding-banner">
          <h2>{t("onboarding.bannerTitle")}</h2>
          <p>{t("onboarding.bannerText")}</p>
          <Link className="button" to="/onboarding">
            {t("onboarding.takeTest")}
          </Link>
        </div>
      )}

      {user && (
        <div className="actions">
          <Link className="button" to="/puzzles">
            {t("home.solvePuzzles")}
          </Link>
          <Link className="button ghost" to="/classes">
            {t("home.myClasses")}
          </Link>
        </div>
      )}

      {user === null && (
        <div className="actions">
          <Link className="button" to="/register">
            {t("auth.register")}
          </Link>
          <Link className="button ghost" to="/login">
            {t("auth.login")}
          </Link>
        </div>
      )}

      <div className="card">
        <h2>{t("status.title")}</h2>
        <dl className="details">
          <dt>{t("status.api")}</dt>
          <dd>
            <span className={`pill ${state}`}>{t(`status.${state}`)}</span>
          </dd>
          <dt>{t("status.database")}</dt>
          <dd>
            <span className={`pill ${state}`}>{t(`status.${state}`)}</span>
          </dd>
        </dl>
      </div>
    </section>
  );
}
