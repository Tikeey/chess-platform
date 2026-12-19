import { useTranslation } from "react-i18next";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";

// Route guard. The backend enforces permissions anyway; this only keeps the UI tidy.
export default function RequireAuth({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  if (loading) return <p className="muted">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <section>
        <h1>{t("errors.permission_denied")}</h1>
        <Link to="/">{t("notFound.back")}</Link>
      </section>
    );
  }
  return <Outlet />;
}
