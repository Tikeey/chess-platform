import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

// Where to go from a record that does not exist or is not open to this user.
const BACK = {
  class: ["/classes", "notFound.toClasses"],
  lesson: ["/classes", "notFound.toClasses"],
  assignment: ["/assignments", "notFound.toAssignments"],
  puzzle: ["/puzzles", "notFound.toPuzzles"],
};

export default function NotFoundRecord({ kind }) {
  const { t } = useTranslation();
  const [to, label] = BACK[kind];
  return (
    <section className="card not-found">
      <h1>{t(`notFound.${kind}`)}</h1>
      <p className="muted">{t("notFound.hint")}</p>
      <Link className="button" to={to}>
        {t(label)}
      </Link>
    </section>
  );
}
