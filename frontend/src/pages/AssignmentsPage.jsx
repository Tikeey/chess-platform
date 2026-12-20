import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";
import { AssignmentList } from "../components/AssignmentParts.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";

// Every assignment from my classes: what is still open first, then the past ones.
export default function AssignmentsPage() {
  const { t } = useTranslation();
  const { data: items, error, reload } = useLoad(() => api("/assignments/"), "mine");

  if (!items) {
    return (
      <section>
        <h1>{t("assignments.title")}</h1>
        <LoadError error={error} onRetry={reload} />
        {!error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const open = items.filter((a) => !a.overdue);
  const past = items.filter((a) => a.overdue).reverse(); // most recent first

  return (
    <section>
      <h1>{t("assignments.title")}</h1>
      {items.length === 0 && <p className="empty-state">{t("assignments.noneMine")}</p>}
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
