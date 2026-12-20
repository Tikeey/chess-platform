import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import JoinPanel from "../components/JoinPanel.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";

// /join/:code — the teacher's invite to a private class. Joining creates a request
// that the class owner accepts or rejects (CLAUDE.md 6.2).
export default function JoinPage() {
  const { code } = useParams();
  const { t } = useTranslation();
  const { data: classroom, error, saved, reload, mutate } = useLoad(
    () => api(`/join/${encodeURIComponent(code)}/`),
    code,
  );

  return (
    <section className="narrow">
      <h1>{t("join.title")}</h1>
      <LoadError error={error} onRetry={reload} saved={saved} />
      {!classroom && !error && <p className="muted">{t("common.loading")}</p>}
      {error && (
        <p>
          <Link to="/classes">{t("classes.backToList")}</Link>
        </p>
      )}
      {classroom && (
        <>
          <h2>{classroom.title}</h2>
          <p className="muted">{t("classes.by", { name: classroom.owner.username })}</p>
          {classroom.description && <p>{classroom.description}</p>}
          <JoinPanel classroom={classroom} onSaved={mutate} onRefresh={reload} />
        </>
      )}
    </section>
  );
}
