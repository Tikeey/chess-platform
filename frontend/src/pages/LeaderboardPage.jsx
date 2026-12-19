import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { LockIcon } from "../components/ClassCard.jsx";
import FormErrors from "../components/FormErrors.jsx";

// Classes compared by the average rating of their active members (CLAUDE.md 6.4).
export default function LeaderboardPage() {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api("/classes/ranking/").then(setData).catch(setError);
  }, []);

  return (
    <section>
      <h1>{t("leaderboard.title")}</h1>
      {data && <p className="lead">{t("leaderboard.intro", { days: data.active_days })}</p>}
      <FormErrors messages={error ? describeError(error, t).form : []} />
      {!data && !error && <p className="muted">{t("common.loading")}</p>}
      {data?.classes.length === 0 && <p className="muted">{t("leaderboard.noClasses")}</p>}
      {data?.classes.length > 0 && (
        <div className="table-wrap">
          <table className="table leaderboard">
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
                  <td className="center rank">{row.rank ?? "—"}</td>
                  <td>
                    {!row.can_open && <LockIcon />}
                    <Link to={`/classes/${row.id}`}>{row.title}</Link>{" "}
                    <span className={`badge type-${row.type}`}>{t(`classes.type.${row.type}`)}</span>
                    {row.is_mine && <span className="muted small"> · {t("leaderboard.mine")}</span>}
                  </td>
                  <td>{row.owner.username}</td>
                  <td>
                    {row.active_count} / {row.members_count}
                  </td>
                  <td>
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
