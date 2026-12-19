import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "./FormErrors.jsx";

// Approved members of one class ranked by global rating (CLAUDE.md 6.4).
export default function ClassLeaderboard({ classId }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api(`/classes/${classId}/leaderboard/`).then(setData).catch(setError);
  }, [classId]);

  if (error) return <FormErrors messages={describeError(error, t).form} />;
  if (!data) return <p className="muted">{t("common.loading")}</p>;
  if (data.members.length === 0) return <p className="muted">{t("leaderboard.noMembers")}</p>;

  return (
    <>
      <p className="muted small">{t("leaderboard.classIntro", { days: data.active_days })}</p>
      <div className="table-wrap">
        <table className="table leaderboard">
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
                <td className="center rank">{row.rank ?? "—"}</td>
                <td>{row.user.username}</td>
                <td>
                  <strong>{row.rating}</strong>
                </td>
                <td className={row.class_points > 0 ? "delta-up" : row.class_points < 0 ? "delta-down" : "muted"}>
                  {row.class_points > 0 ? `+${row.class_points}` : row.class_points}
                </td>
                <td>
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
    </>
  );
}
