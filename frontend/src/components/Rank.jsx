import { useTranslation } from "react-i18next";

// A place in a ranking. The server decides it (ties included); no place is never a number.
export default function Rank({ value }) {
  const { t } = useTranslation();
  if (value === null) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="visually-hidden">{t("leaderboard.unranked")}</span>
      </>
    );
  }
  return <span className={value <= 3 ? `rank-mark is-top${value}` : "rank-mark"}>{value}</span>;
}
