import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { puzzleTitle } from "../utils/format.js";
import { DueDate, Progress, ResultBadge } from "../components/AssignmentParts.jsx";
import FormErrors from "../components/FormErrors.jsx";
import Markdown from "../components/Markdown.jsx";

// The teacher's table: students in rows, puzzles in columns (CLAUDE.md demo item 6).
function Results({ assignment }) {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api(`/assignments/${assignment.id}/results/`).then(setData).catch(setError);
  }, [assignment.id]);

  if (error) return <FormErrors messages={describeError(error, t).form} />;
  if (!data) return <p className="muted">{t("common.loading")}</p>;
  if (data.students.length === 0) return <p className="muted">{t("assignments.noStudents")}</p>;

  return (
    <>
      <div className="table-wrap">
        <table className="table results-table">
          <thead>
            <tr>
              <th>{t("auth.username")}</th>
              <th>{t("profile.rating")}</th>
              {assignment.tasks.map((task, index) => (
                <th key={task.id} className="center" title={puzzleTitle(task, t)}>
                  <Link to={`/puzzles/${task.id}?assignment=${assignment.id}`}>{index + 1}</Link>
                </th>
              ))}
              <th>{t("assignments.solved")}</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((row) => (
              <tr key={row.user.id}>
                <td>{row.user.username}</td>
                <td>{row.rating}</td>
                {row.cells.map((cell, index) => (
                  <td key={assignment.tasks[index].id} className="center">
                    <ResultBadge cell={cell} compact />
                  </td>
                ))}
                <td className="nowrap">
                  {row.progress.solved}/{row.progress.total}
                  {row.progress.done && (
                    <>
                      {" "}
                      <span className="badge result-solved">{t("assignments.result.done")}</span>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">{t("assignments.legend")}</p>
    </>
  );
}

export default function AssignmentPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [assignment, setAssignment] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setAssignment(null);
    api(`/assignments/${id}/`).then(setAssignment).catch(setError);
  }, [id]);

  async function remove() {
    if (!window.confirm(t("assignments.deleteConfirm", { title: assignment.title }))) return;
    try {
      await api(`/assignments/${id}/`, { method: "DELETE" });
      navigate(`/classes/${assignment.classroom.id}`);
    } catch (err) {
      setError(err);
    }
  }

  const errors = error ? describeError(error, t).form : [];
  if (!assignment) {
    return (
      <section>
        <FormErrors messages={errors} />
        {!error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const progress = assignment.my_progress;

  return (
    <article className="assignment">
      <p className="muted">
        <Link to={`/classes/${assignment.classroom.id}`}>← {assignment.classroom.title}</Link>
      </p>
      <div className="page-head">
        <h1>{assignment.title}</h1>
        {assignment.can_manage && (
          <div className="actions">
            <Link className="button ghost" to={`/assignments/${id}/edit`}>
              {t("common.edit")}
            </Link>
            <button type="button" className="button danger" onClick={remove}>
              {t("common.delete")}
            </button>
          </div>
        )}
      </div>
      <p className="muted">
        <DueDate assignment={assignment} />
      </p>
      <FormErrors messages={errors} />
      {assignment.description && <Markdown>{assignment.description}</Markdown>}

      {progress && (
        <Progress
          done={progress.solved}
          total={progress.total}
          label={t("assignments.solvedOf", { solved: progress.solved, total: progress.total })}
        />
      )}
      {progress?.done && (
        <p className="alert success">{t(progress.late ? "assignments.doneLate" : "assignments.doneText")}</p>
      )}

      <div className="card">
        <h2>{t("assignments.puzzles")}</h2>
        <ol className="lesson-list">
          {assignment.tasks.map((task) => (
            <li key={task.id}>
              <Link to={`/puzzles/${task.id}?assignment=${assignment.id}`}>{puzzleTitle(task, t)}</Link>
              <span className="muted small">
                {t("puzzles.ratingLabel")}: {task.difficulty}
              </span>
              {task.result && <ResultBadge cell={task.result} />}
            </li>
          ))}
        </ol>
      </div>

      {assignment.can_manage && (
        <>
          <h2>{t("assignments.results")}</h2>
          <p className="muted">
            {t("assignments.studentsDone", {
              done: assignment.class_progress.done,
              total: assignment.class_progress.students,
            })}
          </p>
          <Results assignment={assignment} />
        </>
      )}
    </article>
  );
}
