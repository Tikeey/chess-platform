import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { AssignmentList } from "../components/AssignmentParts.jsx";
import ClassHead from "../components/ClassHead.jsx";
import ClassLeaderboard from "../components/ClassLeaderboard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import JoinPanel from "../components/JoinPanel.jsx";
import LoadError from "../components/LoadError.jsx";
import NotFoundRecord from "../components/NotFoundRecord.jsx";
import useLoad from "../hooks/useLoad.js";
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
      <div>
      <h2>{t("classes.invite")}</h2>
      <p className="muted">{t("classes.inviteText")}</p>
      </div>
      <div>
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
    </div>
  );
}

function LessonList({ classroom, lessons }) {
  const { t } = useTranslation();
  if (lessons.length === 0) return <p className="empty-state">{t("lessons.empty")}</p>;

  // Public courses are split into levels (6.2); private classes are one list.
  const groups = [];
  for (const lesson of lessons) {
    const key = classroom.type === "public" ? lesson.level_no : null;
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, lessons: [] });
    groups[groups.length - 1].lessons.push(lesson);
  }
  const done = lessons.filter((lesson) => lesson.done).length;
  const next = lessons.find((lesson) => !lesson.done);
  // Joining the course stays the main action until the student has joined it.
  const invited = classroom.type === "public" && classroom.my_status !== "approved";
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
      {!classroom.can_manage &&
        (next ? (
          <div className="next-step">
            <p>
              <span className="eyebrow">{t("lessons.nextUp")}</span>
              <strong>{next.title}</strong>
            </p>
            <Link className={`button${invited ? " ghost" : ""}`} to={`/lessons/${next.id}`}>
              {t(done ? "lessons.continue" : "lessons.start")}
            </Link>
          </div>
        ) : (
          <div className="next-step is-complete">
            <strong>{t("lessons.allDone")}</strong>
          </div>
        ))}
      {groups.map((group) => (
        <div key={group.key ?? "all"} className="lesson-group">
          {group.key !== null && <h3>{t("lessons.level", { level: group.key })}</h3>}
          <ol
            className="lesson-list"
            start={lessons.indexOf(group.lessons[0]) + 1}
            style={{ counterReset: `item ${lessons.indexOf(group.lessons[0])}` }}
          >
            {group.lessons.map((lesson) => (
              <li key={lesson.id}>
                <Link to={`/lessons/${lesson.id}`}>{lesson.title}</Link>
                <span className="muted small">
                  {t("lessons.puzzlesCount", { count: lesson.tasks_count })}
                </span>
                {!classroom.can_manage && (
                  <span className={`badge ${lesson.done ? "result-solved" : "muted"}`}>
                    {t(lesson.done ? "lessons.done" : "lessons.notDone")}
                  </span>
                )}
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
  const [error, setError] = useState(null); // of accept / decline / remove
  const [busy, setBusy] = useState(() => new Set());
  const path = `/classes/${classroom.id}/members/?status=${filter}`;
  // A decision may finish after the teacher has already switched tabs.
  const { data: items, error: loadError, saved, reload, mutate } = useLoad(() => api(path), path);

  useEffect(() => setError(null), [path]);

  async function act(membership, action) {
    if (action === "remove" && !window.confirm(t("classes.removeConfirm", { name: membership.user.username }))) {
      return;
    }
    setBusy((ids) => new Set(ids).add(membership.id));
    setError(null);
    try {
      await api(
        action === "remove" ? `/memberships/${membership.id}/` : `/memberships/${membership.id}/${action}/`,
        { method: action === "remove" ? "DELETE" : "POST" },
      );
      // Every decision moves the person out of the list it was made in.
      mutate((list) => list.filter((item) => item.id !== membership.id));
      onChanged(membership.status, action);
    } catch (err) {
      setError(err);
    } finally {
      setBusy((ids) => new Set([...ids].filter((other) => other !== membership.id)));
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
      <LoadError error={loadError} onRetry={reload} saved={saved} />
      {items === null && !loadError && <p className="muted">{t("common.loading")}</p>}
      {items?.length === 0 && !loadError && <p className="muted">{t("classes.noMembers")}</p>}
      {items?.length > 0 && (
        <div className="table-wrap">
          <table className="table stack">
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
                  <td data-label={t("profile.rating")}>{membership.user.rating}</td>
                  <td data-label={t("profile.level")}>{t(`levels.${membership.user.level ?? "unknown"}`)}</td>
                  <td data-label={t(isPrivate ? "classes.requested" : "classes.joined")} className="nowrap">{formatDateTime(membership.created_at, i18n.language)}</td>
                  {isPrivate && (
                    <td>
                      <div className="row-actions">
                        {/* A declined student can still be accepted, e.g. after a wrong click. */}
                        {membership.status !== "approved" && (
                          <button
                            type="button"
                            className="button small"
                            disabled={busy.has(membership.id)}
                            onClick={() => act(membership, "approve")}
                          >
                            {t("classes.accept")}
                          </button>
                        )}
                        {membership.status === "pending" && (
                          <button
                            type="button"
                            className="button small danger"
                            disabled={busy.has(membership.id)}
                            onClick={() => act(membership, "reject")}
                          >
                            {t("classes.decline")}
                          </button>
                        )}
                        {membership.status === "approved" && (
                          <button
                            type="button"
                            className="button small danger"
                            disabled={busy.has(membership.id)}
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
  const [params, setParams] = useSearchParams(); // ?tab=, so Back and reload keep it
  const [error, setError] = useState(null); // of an action; each load has its own
  const [busy, setBusy] = useState(false);
  const card = useLoad(() => api(`/classes/${id}/`), id);
  const { data: classroom, setData: setClassroom } = card;

  useEffect(() => setError(null), [id]);

  // An outsider gets only the card of a private class; load what is inside when it is open.
  // Assignments exist only in private classes.
  const isPrivate = classroom?.type === "private";
  const canOpen = classroom?.can_open;
  const activeTab = params.get("tab");
  const lessons = useLoad(() => api(`/classes/${id}/lessons/`), canOpen ? id : null, {
    poll: !activeTab || activeTab === "lessons",
  });
  const assignments = useLoad(
    () => api(`/classes/${id}/assignments/`),
    canOpen && isPrivate ? id : null,
    { poll: activeTab === "assignments" },
  );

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
      // Reading the card again is separate: an ex-member of a private class sees only that.
      card.mutate((old) => ({
        ...old,
        my_status: null,
        can_open: old.type === "public" || old.can_manage,
        members_count: old.members_count - 1,
      }));
    });
  };

  const remove = () => {
    if (!window.confirm(t("classes.deleteConfirm", { title: classroom.title }))) return;
    run(async () => {
      await api(`/classes/${id}/`, { method: "DELETE" });
      navigate("/classes");
    });
  };

  // Keep the counters in step with a decision even if the card cannot be read again.
  const membersChanged = (status, action) =>
    card.mutate((old) => ({
      ...old,
      pending_count: status === "pending" ? Math.max(0, old.pending_count - 1) : old.pending_count,
      members_count: old.members_count + (action === "approve" ? 1 : action === "remove" ? -1 : 0),
    }));

  const errors = error ? describeError(error, t).form : [];
  if (!classroom) {
    if (card.error?.status === 404) return <NotFoundRecord kind="class" />;
    return (
      <section>
        <LoadError error={card.error} onRetry={card.reload} />
        {!card.error && <p className="muted">{t("common.loading")}</p>}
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
  // A tab the class or the user does not have falls back to the lessons.
  const tab = tabs.includes(params.get("tab")) ? params.get("tab") : "lessons";
  const selectTab = (value) => value !== tab && setParams(value === "lessons" ? {} : { tab: value });

  return (
    <section>
      <p className="muted">
        <Link to="/classes">← {t("classes.backToList")}</Link>
      </p>
      <ClassHead classroom={classroom}>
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
      </ClassHead>
      <FormErrors messages={errors} />
      <LoadError error={card.error} onRetry={card.reload} saved={card.saved} />

      {classroom.can_manage && classroom.pending_count > 0 && tab !== "members" && (
        <div className="next-step is-waiting">
          <strong>{t("classes.newRequests", { count: classroom.pending_count })}</strong>
          <button type="button" className="button small" onClick={() => selectTab("members")}>
            {t("classes.reviewRequests")}
          </button>
        </div>
      )}

      {!canOpen && <JoinPanel classroom={classroom} onSaved={card.mutate} onRefresh={card.reload} />}

      {classroom.can_manage && classroom.type === "private" && (
        <InviteBox
          classroom={classroom}
          // Only the code is new here; the counters may have changed since this answer was made.
          onChange={(fresh) => card.mutate((old) => ({ ...old, join_code: fresh.join_code }))}
          onError={setError}
        />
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
              onClick={() => selectTab(value)}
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
          <LoadError error={lessons.error} onRetry={lessons.reload} />
          {!lessons.data && !lessons.error && <p className="muted">{t("common.loading")}</p>}
          {lessons.data && <LessonList classroom={classroom} lessons={lessons.data} />}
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
          <LoadError error={assignments.error} onRetry={assignments.reload} />
          {!assignments.data && !assignments.error && <p className="muted">{t("common.loading")}</p>}
          {assignments.data?.length === 0 && <p className="empty-state">{t("assignments.empty")}</p>}
          {assignments.data?.length > 0 && <AssignmentList assignments={assignments.data} />}
        </>
      )}
      {canOpen && tab === "leaderboard" && <ClassLeaderboard classId={id} />}
      {tab === "members" && classroom.can_manage && (
        <Members
          key={id}
          classroom={classroom}
          onChanged={membersChanged}
        />
      )}
    </section>
  );
}
