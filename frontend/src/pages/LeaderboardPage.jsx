import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../api/client.js";
import { LockIcon } from "../components/ClassCard.jsx";
import LoadError from "../components/LoadError.jsx";
import Rank from "../components/Rank.jsx";
import useLoad from "../hooks/useLoad.js";
import "../account.css";

// Classes compared by the average rating of their active members (CLAUDE.md 6.4).
export default function LeaderboardPage() {
  const { t } = useTranslation();
  const { data, error, reload } = useLoad(() => api("/classes/ranking/"), "ranking");

  return (
    <section className="ranking-page">
      <p className="eyebrow ranking-eyebrow">{t("leaderboard.compareHeading")}</p>
      <h1>{t("leaderboard.title")}</h1>
      {data && <p className="lead">{t("leaderboard.intro", { days: data.active_days })}</p>}
      <LoadError error={error} onRetry={reload} />
      {!data && !error && <p className="muted">{t("common.loading")}</p>}
      {data?.classes.length === 0 && <p className="muted">{t("leaderboard.noClasses")}</p>}
      {data?.classes.length > 0 && (
        <div className="table-wrap">
          <table className="table leaderboard ranking stack">
            <thead>
              <tr>
                <th className="center">#</th>
                <th>{t("leaderboard.class")}</th>
                <th>{t("leaderboard.teacher")}</th>
                <th>{t("leaderboard.activeMembers")}</th>
                <th>{t("leaderboard.average")}</th>
              </tr>
            </thead>
            <tbody>
              {data.classes.map((row) => (
                <tr key={row.id} className={row.is_mine ? "is-me" : ""}>
                  <td data-label={"#"} className="center rank">
                    <Rank value={row.rank} />
                  </td>
                  <td className="ranking-name">
                    {!row.can_open && <LockIcon />}
                    <Link to={`/classes/${row.id}`}>{row.title}</Link>{" "}
                    <span className={`badge type-${row.type}`}>{t(`classes.type.${row.type}`)}</span>
                    {row.is_mine && <span className="ranking-mine">{t("leaderboard.mine")}</span>}
                  </td>
                  <td data-label={t("leaderboard.teacher")}>{row.owner.username}</td>
                  <td data-label={t("leaderboard.activeMembers")}>
                    {row.active_count} / {row.members_count}
                  </td>
                  <td data-label={t("leaderboard.average")}>
                    {row.average_rating === null ? (
                      <span className="muted">{t("leaderboard.noActive")}</span>
                    ) : (
                      <strong>{row.average_rating}</strong>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
