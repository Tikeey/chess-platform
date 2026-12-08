import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { AssignmentList } from "../components/AssignmentParts.jsx";
import FormErrors from "../components/FormErrors.jsx";

// Every assignment from my classes: what is still open first, then the past ones.
export default function AssignmentsPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api("/assignments/").then(setItems).catch(setError);
  }, []);

  if (!items) {
    return (
      <section>
        <h1>{t("assignments.title")}</h1>
        <FormErrors messages={error ? describeError(error, t).form : []} />
        {!error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const open = items.filter((a) => !a.overdue);
  const past = items.filter((a) => a.overdue).reverse(); // most recent first

  return (
    <section>
      <h1>{t("assignments.title")}</h1>
      {items.length === 0 && <p className="muted">{t("assignments.noneMine")}</p>}
      {open.length > 0 && (
        <>
          <h2>{t("assignments.upcoming")}</h2>
          <AssignmentList assignments={open} showClass />
        </>
      )}
      {past.length > 0 && (
        <>
          <h2>{t("assignments.past")}</h2>
          <AssignmentList assignments={past} showClass />
        </>
      )}
    </section>
  );
}
