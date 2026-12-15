import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../../api/client.js";
import { describeError } from "../../api/errors.js";
import FormErrors from "../../components/FormErrors.jsx";

function Stat({ to, value, label, detail }) {
  return (
    <Link to={to} className="stat-card">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      {detail && <span className="muted small">{detail}</span>}
    </Link>
  );
}

export default function AdminOverviewPage() {
  const { t } = useTranslation();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api("/admin/stats/").then(setStats).catch(setError);
  }, []);

  if (error) return <FormErrors messages={describeError(error, t).form} />;
  if (!stats) return <p className="muted">{t("common.loading")}</p>;

  const users = Object.values(stats.users).reduce((a, b) => a + b, 0);
  const classes = Object.values(stats.classes).reduce((a, b) => a + b, 0);
  return (
    <section>
      <h1>{t("admin.overview.title")}</h1>
      <div className="stat-grid">
        <Stat
          to="/admin/users"
          value={users}
          label={t("admin.nav.users")}
          detail={["student", "teacher", "admin"]
            .map((role) => `${t(`roles.${role}`)}: ${stats.users[role]}`)
            .join(" · ")}
        />
        <Stat
          to="/admin/classes"
          value={classes}
          label={t("admin.nav.classes")}
          detail={["public", "private"]
            .map((type) => `${t(`classes.type.${type}`)}: ${stats.classes[type]}`)
            .join(" · ")}
        />
        <Stat to="/admin/lessons" value={stats.lessons} label={t("admin.nav.lessons")} />
        <Stat
          to="/admin/puzzles"
          value={stats.puzzles}
          label={t("admin.nav.puzzles")}
          detail={t("admin.overview.attempts", { count: stats.attempts })}
        />
        <Stat
          to="/admin/teacher-requests"
          value={stats.pending_teacher_requests}
          label={t("admin.overview.pendingTeacherRequests")}
        />
        <Stat
          to="/admin/classes"
          value={stats.pending_join_requests}
          label={t("admin.overview.pendingJoinRequests")}
        />
      </div>
    </section>
  );
}
