import { useTranslation } from "react-i18next";

// Results that no longer match what was asked for stay visible while the new ones load,
// but `inert` keeps them out of reach of the mouse, the keyboard and screen readers.
export default function StaleGuard({ stale, children }) {
  const { t } = useTranslation();
  return (
    <div className={stale ? "stale-guard is-stale" : "stale-guard"}>
      {stale && (
        <p className="updating" role="status">
          {t("common.updating")}
        </p>
      )}
      <div inert={stale}>{children}</div>
    </div>
  );
}
