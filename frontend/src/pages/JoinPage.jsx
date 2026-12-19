import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import FormErrors from "../components/FormErrors.jsx";
import JoinPanel from "../components/JoinPanel.jsx";

// /join/:code — the teacher's invite to a private class. Joining creates a request
// that the class owner accepts or rejects (CLAUDE.md 6.2).
export default function JoinPage() {
  const { code } = useParams();
  const { t } = useTranslation();
  const [classroom, setClassroom] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setClassroom(null);
    setError(null);
    api(`/join/${encodeURIComponent(code)}/`)
      .then((data) => active && setClassroom(data))
      .catch((err) => active && setError(err));
    return () => { active = false; };
  }, [code]);

  return (
    <section className="narrow">
      <h1>{t("join.title")}</h1>
      <FormErrors messages={error ? describeError(error, t).form : []} />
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
          <JoinPanel classroom={classroom} onChange={setClassroom} />
        </>
      )}
    </section>
  );
}
