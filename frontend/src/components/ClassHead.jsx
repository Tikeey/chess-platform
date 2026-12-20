import { useTranslation } from "react-i18next";

import { LockIcon } from "./ClassCard.jsx";

export function ClassEmblem({ type }) {
  return (
    <span className="class-emblem" aria-hidden="true">
      {type === "private" ? "\u265C\uFE0E" : "\u265F\uFE0E"}
    </span>
  );
}

// The head of a class page and of an invitation: only what the class card gives to every
// logged-in user (CLAUDE.md 6.2), never anything from inside a private class.
export default function ClassHead({ classroom, level: Heading = "h1", children }) {
  const { t } = useTranslation();
  const facts = [
    classroom.level && t(`levels.${classroom.level}`),
    t("classes.by", { name: classroom.owner.username }),
    t("classes.membersCount", { count: classroom.members_count }),
    !classroom.can_open && t("classes.lessonsCount", { count: classroom.lessons_count }),
    classroom.average_rating !== null && t("classes.averageRating", { rating: classroom.average_rating }),
  ].filter(Boolean);
  return (
    <div className="class-head">
      <ClassEmblem type={classroom.type} />
      <div className="class-head-body">
        <Heading>
          {!classroom.can_open && <LockIcon />}
          {classroom.title}
        </Heading>
        <ul className="class-facts">
          <li>
            <span className={`badge type-${classroom.type}`}>{t(`classes.type.${classroom.type}`)}</span>
          </li>
          {classroom.my_status && (
            <li>
              <span className={`badge status-${classroom.my_status}`}>
                {t(`classes.myStatus.${classroom.my_status}`)}
              </span>
            </li>
          )}
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        {classroom.description && <p className="class-description">{classroom.description}</p>}
        {children}
      </div>
    </div>
  );
}
