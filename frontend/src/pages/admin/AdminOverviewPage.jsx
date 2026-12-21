import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../../api/client.js";
import { AdminIcon } from "../../components/AdminParts.jsx";
import LoadError from "../../components/LoadError.jsx";
import useLoad from "../../hooks/useLoad.js";

// `attention` marks a queue that is waiting for somebody.
function Stat({ to, icon, value, label, detail, attention = false }) {
  return (
    <Link to={to} className={attention ? "stat-card attention" : "stat-card"}>
      <AdminIcon name={icon} />
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      {detail && <span className="muted small">{detail}</span>}
    </Link>
  );
}

export default function AdminOverviewPage() {
  const { t } = useTranslation();
  const { data: stats, error, reload } = useLoad(() => api("/admin/stats/"), "stats");

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!stats) return <p className="muted">{t("common.loading")}</p>;

  const users = Object.values(stats.users).reduce((a, b) => a + b, 0);
  const classes = Object.values(stats.classes).reduce((a, b) => a + b, 0);
  return (
    <section>
      <h1>{t("admin.overview.title")}</h1>
      <div className="stat-grid">
        <Stat
          icon="users" to="/admin/users"
          value={users}
          label={t("admin.nav.users")}
          detail={["student", "teacher", "admin"]
            .map((role) => `${t(`roles.${role}`)}: ${stats.users[role]}`)
            .join(" · ")}
        />
        <Stat
          icon="classes" to="/admin/classes"
          value={classes}
          label={t("admin.nav.classes")}
          detail={["public", "private"]
            .map((type) => `${t(`classes.type.${type}`)}: ${stats.classes[type]}`)
            .join(" · ")}
        />
        <Stat icon="lessons" to="/admin/lessons" value={stats.lessons} label={t("admin.nav.lessons")} />
        <Stat
          icon="puzzles" to="/admin/puzzles"
          value={stats.puzzles}
          label={t("admin.nav.puzzles")}
          detail={t("admin.overview.attempts", { count: stats.attempts })}
        />
        <Stat
          icon="teacherRequests" to="/admin/teacher-requests"
          value={stats.pending_teacher_requests}
          attention={stats.pending_teacher_requests > 0}
          label={t("admin.overview.pendingTeacherRequests")}
        />
        <Stat
          icon="classes" to="/admin/classes"
          value={stats.pending_join_requests}
          attention={stats.pending_join_requests > 0}
          label={t("admin.overview.pendingJoinRequests")}
        />
      </div>
    </section>
  );
}
