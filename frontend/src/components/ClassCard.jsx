import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { ClassEmblem } from "./ClassHead.jsx";
import Icon from "./Icon.jsx";

export function LockIcon() {
  const { t } = useTranslation();
  return (
    <svg className="lock" viewBox="0 0 16 16" role="img" aria-label={t("classes.locked")}>
      <title>{t("classes.locked")}</title>
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}

// What opening the card leads to, from what the server says this user may do.
function actionKey(classroom) {
  if (classroom.can_manage) return "manage";
  if (classroom.can_open) return classroom.type === "public" ? "view" : "open";
  if (classroom.my_status === "pending" || classroom.retry_at) return "viewRequest";
  return classroom.premium_required ? "howToJoin" : "ask";
}

// One class in a list or in the catalog. Every class can be opened: for an outsider the
// page of a private class shows this card and how to join (CLAUDE.md 6.2).
export default function ClassCard({ classroom, recommended = false }) {
  const { t } = useTranslation();
  return (
    <Link className={`class-card${classroom.can_open ? "" : " locked"}`} to={`/classes/${classroom.id}`}>
      <span className="class-card-head">
        <ClassEmblem type={classroom.type} />
        <span className="class-card-title">
          <strong>
            {!classroom.can_open && <LockIcon />}
            {classroom.title}
          </strong>
          <span className={`badge type-${classroom.type}`}>{t(`classes.type.${classroom.type}`)}</span>
        </span>
      </span>
      {classroom.description && <span className="muted clamp">{classroom.description}</span>}
      <span className="muted small">
        {[
          classroom.level && t(`levels.${classroom.level}`),
          t("classes.lessonsCount", { count: classroom.lessons_count }),
          t("classes.membersCount", { count: classroom.members_count }),
          classroom.average_rating !== null && t("classes.averageRating", { rating: classroom.average_rating }),
          t("classes.by", { name: classroom.owner.username }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span className="class-card-badges">
        {classroom.my_status && (classroom.my_status !== "approved" || classroom.type === "private") && (
          <span className={`badge status-${classroom.my_status}`}>
            {t(`classes.myStatus.${classroom.my_status}`)}
          </span>
        )}
        {classroom.pending_count > 0 && (
          <span className="badge status-pending">{t("classes.newRequests", { count: classroom.pending_count })}</span>
        )}
        {recommended && <span className="badge status-approved">{t("classes.recommended")}</span>}
        {classroom.premium_required && <span className="badge premium">{t("premium.plans.premium")}</span>}
      </span>
      <span className="class-card-action">
        {t(`classes.card.${actionKey(classroom)}`)}
        <Icon name="arrow" />
      </span>
    </Link>
  );
}
