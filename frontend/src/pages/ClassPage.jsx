import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { AssignmentList } from "../components/AssignmentParts.jsx";
import ClassLeaderboard from "../components/ClassLeaderboard.jsx";
import { LockIcon } from "../components/ClassCard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import JoinPanel from "../components/JoinPanel.jsx";
import { formatDateTime } from "../utils/format.js";

function InviteBox({ classroom, onChange, onError }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/join/${classroom.join_code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked; the link is still visible to copy by hand.
    }
  }

  async function regenerate() {
    if (!window.confirm(t("classes.regenerateConfirm"))) return;
    try {
      onChange(await api(`/classes/${classroom.id}/regenerate-code/`, { method: "POST" }));
    } catch (err) {
      onError(err);
    }
  }

  return (
    <div className="card invite">
      <h2>{t("classes.invite")}</h2>
      <p className="muted">{t("classes.inviteText")}</p>
      <p className="join-code">{classroom.join_code}</p>
      <p className="invite-link">
        <code>{link}</code>
      </p>
      <div className="row-actions">
        <button type="button" className="button small" onClick={copy}>
          {copied ? t("classes.copied") : t("classes.copyLink")}
        </button>
        <button type="button" className="button small ghost" onClick={regenerate}>
          {t("classes.regenerate")}
        </button>
      </div>
    </div>
  );
}

function LessonList({ classroom, lessons }) {
  const { t } = useTranslation();
  if (lessons.length === 0) return <p className="muted">{t("lessons.empty")}</p>;

  // Public courses are split into levels (6.2); private classes are one list.
  const groups = [];
  for (const lesson of lessons) {
    const key = classroom.type === "public" ? lesson.level_no : null;
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, lessons: [] });
    groups[groups.length - 1].lessons.push(lesson);
  }
  const done = lessons.filter((lesson) => lesson.done).length;
  const progress = t("lessons.progress", { done, total: lessons.length });

  return (
    <>
      {/* Progress is the student's; the teacher of the class does not need it. */}
      {!classroom.can_manage && (
        <div className="progress" aria-label={progress}>
          <div className="progress-bar">
            <span style={{ width: `${(100 * done) / lessons.length}%` }} />
          </div>
          <span className="muted small">{progress}</span>
        </div>
      )}
      {groups.map((group) => (
        <div key={group.key ?? "all"} className="lesson-group">
          {group.key !== null && <h3>{t("lessons.level", { level: group.key })}</h3>}
          <ol className="lesson-list">
            {group.lessons.map((lesson) => (
              <li key={lesson.id}>
                <Link to={`/lessons/${lesson.id}`}>{lesson.title}</Link>
                <span className="muted small">
                  {t("lessons.puzzlesCount", { count: lesson.tasks_count })}
                </span>
                {lesson.done && !classroom.can_manage && <span className="badge result-solved">{t("lessons.done")}</span>}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </>
  );
}

function Members({ classroom, onChanged }) {
  const { t, i18n } = useTranslation();
  const isPrivate = classroom.type === "private";
  // A public course has no requests: everybody joins at once.
  const [filter, setFilter] = useState(isPrivate && classroom.pending_count > 0 ? "pending" : "approved");
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const [revision, setRevision] = useState(0);

  useEffect(() => {
    // A decision may finish after the teacher has already switched tabs.
    let active = true;
    setItems(null);
    setError(null);
    api(`/classes/${classroom.id}/members/?status=${filter}`)
      .then((rows) => active && setItems(rows))
      .catch((err) => active && setError(err));
    return () => { active = false; };
  }, [classroom.id, filter, revision]);

  async function act(membership, action) {
    if (action === "remove" && !window.confirm(t("classes.removeConfirm", { name: membership.user.username }))) {
      return;
    }
    setBusy(membership.id);
    setError(null);
    try {
      await api(
        action === "remove" ? `/memberships/${membership.id}/` : `/memberships/${membership.id}/${action}/`,
        { method: action === "remove" ? "DELETE" : "POST" },
      );
      setRevision((value) => value + 1);
      await onChanged();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {isPrivate && (
        <div className="tabs" role="tablist">
          {["pending", "approved", "rejected"].map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              className={filter === value ? "active" : ""}
              onClick={() => setFilter(value)}
            >
              {t(`classes.memberStatus.${value}`)}
              {value === "pending" && classroom.pending_count > 0 && (
                <span className="tab-count">{classroom.pending_count}</span>
              )}
            </button>
          ))}
        </div>
      )}
      <FormErrors messages={error ? describeError(error, t).form : []} />
      {items === null && !error && <p className="muted">{t("common.loading")}</p>}
      {items?.length === 0 && <p className="muted">{t("classes.noMembers")}</p>}
      {items?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t("auth.username")}</th>
                <th>{t("profile.rating")}</th>
                <th>{t("profile.level")}</th>
                <th>{t(isPrivate ? "classes.requested" : "classes.joined")}</th>
                {isPrivate && <th>{t("admin.actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((membership) => (
                <tr key={membership.id}>
                  <td>{membership.user.username}</td>
                  <td>{membership.user.rating}</td>
                  <td>{t(`levels.${membership.user.level ?? "unknown"}`)}</td>
                  <td className="nowrap">{formatDateTime(membership.created_at, i18n.language)}</td>
                  {isPrivate && (
                    <td>
                      <div className="row-actions">
                        {/* A declined student can still be accepted, e.g. after a wrong click. */}
                        {membership.status !== "approved" && (
                          <button
                            type="button"
                            className="button small"
                            disabled={busy === membership.id}
                            onClick={() => act(membership, "approve")}
                          >
                            {t("classes.accept")}
                          </button>
                        )}
                        {membership.status === "pending" && (
                          <button
                            type="button"
                            className="button small danger"
                            disabled={busy === membership.id}
                            onClick={() => act(membership, "reject")}
                          >
                            {t("classes.decline")}
                          </button>
                        )}
                        {membership.status === "approved" && (
                          <button
                            type="button"
                            className="button small danger"
                            disabled={busy === membership.id}
                            onClick={() => act(membership, "remove")}
                          >
                            {t("classes.remove")}
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function ClassPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [classroom, setClassroom] = useState(null);
  const [lessons, setLessons] = useState(null);
  const [assignments, setAssignments] = useState(null);
  const [tab, setTab] = useState("lessons");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setClassroom(null);
    setLessons(null);
    setAssignments(null);
    setError(null);
    api(`/classes/${id}/`)
      .then((data) => active && setClassroom(data))
      .catch((err) => active && setError(err));
    return () => { active = false; };
  }, [id]);

  // An outsider gets only the card of a private class; load what is inside when it is open.
  // Assignments exist only in private classes.
  const isPrivate = classroom?.type === "private";
  const canOpen = classroom?.can_open;
  useEffect(() => {
    if (!canOpen) return;
    api(`/classes/${id}/lessons/`).then(setLessons).catch(setError);
    if (isPrivate) api(`/classes/${id}/assignments/`).then(setAssignments).catch(setError);
  }, [id, isPrivate, canOpen]);

  async function run(action) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const join = () =>
    run(async () => setClassroom(await api(`/classes/${id}/join/`, { method: "POST" })));

  const leave = () => {
    if (!window.confirm(t("classes.leaveConfirm"))) return;
    run(async () => {
      await api(`/classes/${id}/leave/`, { method: "POST" });
      setClassroom(await api(`/classes/${id}/`)); // an ex-member of a private class sees its card
    });
  };

  const remove = () => {
    if (!window.confirm(t("classes.deleteConfirm", { title: classroom.title }))) return;
    run(async () => {
      await api(`/classes/${id}/`, { method: "DELETE" });
      navigate("/classes");
    });
  };

  const errors = error ? describeError(error, t).form : [];
  if (!classroom) {
    return (
      <section>
        <FormErrors messages={errors} />
        {!error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const member = classroom.my_status === "approved";
  const tabs = [
    "lessons",
    ...(isPrivate ? ["assignments"] : []),
    "leaderboard",
    ...(classroom.can_manage ? ["members"] : []),
  ];

  return (
    <section>
      <p className="muted">
        <Link to="/classes">← {t("classes.backToList")}</Link>
      </p>
      <div className="page-head">
        <h1>
          {!canOpen && <LockIcon />}
          {classroom.title}
        </h1>
        <div className="actions">
          {classroom.type === "public" && !member && !classroom.can_manage && (
            <button type="button" className="button" onClick={join} disabled={busy}>
              {t("classes.joinCourse")}
            </button>
          )}
          {member && (
            <button type="button" className="button ghost" onClick={leave} disabled={busy}>
              {t("classes.leave")}
            </button>
          )}
          {classroom.can_manage && (
            <>
              <Link className="button ghost" to={`/classes/${id}/edit`}>
                {t("common.edit")}
              </Link>
              <button type="button" className="button danger" onClick={remove} disabled={busy}>
                {t("common.delete")}
              </button>
            </>
          )}
        </div>
      </div>
      <p className="muted">
        <span className={`badge type-${classroom.type}`}>{t(`classes.type.${classroom.type}`)}</span>{" "}
        {[
          classroom.level && t(`levels.${classroom.level}`),
          t("classes.by", { name: classroom.owner.username }),
          t("classes.membersCount", { count: classroom.members_count }),
          !canOpen && t("classes.lessonsCount", { count: classroom.lessons_count }),
          classroom.average_rating !== null && t("classes.averageRating", { rating: classroom.average_rating }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {classroom.description && <p className="lead">{classroom.description}</p>}
      <FormErrors messages={errors} />

      {!canOpen && <JoinPanel classroom={classroom} onChange={setClassroom} />}

      {classroom.can_manage && classroom.type === "private" && (
        <InviteBox classroom={classroom} onChange={setClassroom} onError={setError} />
      )}

      {canOpen && (
        <div className="tabs" role="tablist">
          {tabs.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? "active" : ""}
              onClick={() => setTab(value)}
            >
              {t(`classes.tabs.${value}`)}
              {value === "members" && classroom.pending_count > 0 && (
                <span className="tab-count">{classroom.pending_count}</span>
              )}
            </button>
          ))}
        </div>
      )}

      {canOpen && tab === "lessons" && (
        <>
          {classroom.can_manage && (
            <div className="actions">
              <Link className="button small" to={`/classes/${id}/lessons/new`}>
                {t("lessons.add")}
              </Link>
            </div>
          )}
          {lessons ? <LessonList classroom={classroom} lessons={lessons} /> : <p className="muted">{t("common.loading")}</p>}
        </>
      )}
      {canOpen && tab === "assignments" && isPrivate && (
        <>
          {classroom.can_manage && (
            <div className="actions">
              <Link className="button small" to={`/classes/${id}/assignments/new`}>
                {t("assignments.add")}
              </Link>
            </div>
          )}
          {assignments === null && <p className="muted">{t("common.loading")}</p>}
          {assignments?.length === 0 && <p className="muted">{t("assignments.empty")}</p>}
          {assignments?.length > 0 && <AssignmentList assignments={assignments} />}
        </>
      )}
      {canOpen && tab === "leaderboard" && <ClassLeaderboard classId={id} />}
      {tab === "members" && classroom.can_manage && (
        <Members classroom={classroom} onChanged={() => api(`/classes/${id}/`).then(setClassroom)} />
      )}
    </section>
  );
}
