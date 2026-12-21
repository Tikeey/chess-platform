import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import useLoad from "../hooks/useLoad.js";
import LoadError from "./LoadError.jsx";
import Rank from "./Rank.jsx";
import "../account.css";

// Approved members of one class ranked by global rating (CLAUDE.md 6.4).
export default function ClassLeaderboard({ classId }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, error, reload } = useLoad(
    () => api(`/classes/${classId}/leaderboard/`),
    classId,
  );

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <p className="muted">{t("common.loading")}</p>;
  if (data.members.length === 0) return <p className="muted">{t("leaderboard.noMembers")}</p>;

  return (
    <div className="class-standings">
      <h2>{t("leaderboard.standingsHeading")}</h2>
      <p className="muted small">{t("leaderboard.classIntro", { days: data.active_days })}</p>
      <div className="table-wrap">
        <table className="table leaderboard ranking stack">
          <thead>
            <tr>
              <th className="center">#</th>
              <th>{t("auth.username")}</th>
              <th>{t("profile.rating")}</th>
              <th>{t("leaderboard.classPoints", { days: data.active_days })}</th>
              <th>{t("leaderboard.status")}</th>
            </tr>
          </thead>
          <tbody>
            {data.members.map((row) => (
              <tr key={row.user.id} className={row.user.id === user.id ? "is-me" : ""}>
                <td data-label={"#"} className="center rank">
                  <Rank value={row.rank} />
                </td>
                <td className="ranking-name">
                  {row.user.username}
                  {row.user.id === user.id && <span className="ranking-mine">{t("leaderboard.you")}</span>}
                </td>
                <td data-label={t("profile.rating")}>
                  <strong>{row.rating}</strong>
                </td>
                <td data-label={t("leaderboard.classPoints", { days: data.active_days })} className={row.class_points > 0 ? "delta-up" : row.class_points < 0 ? "delta-down" : "muted"}>
                  {row.class_points > 0 ? `+${row.class_points}` : row.class_points}
                </td>
                <td data-label={t("leaderboard.status")}>
                  {!row.level_known && <span className="muted small">{t("leaderboard.noLevel")} · </span>}
                  {row.active ? (
                    <span className="badge result-solved">{t("leaderboard.active")}</span>
                  ) : (
                    <span className="muted">{t("leaderboard.inactive")}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
