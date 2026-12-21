import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

import ChessBoard from "./ChessBoard.jsx";
import Icon from "./Icon.jsx";

// A book diagram of a quiet opening (Italian game), only to show what the site is about.
const GUEST_FEN = "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";

const FEATURES = ["courses", "puzzles", "rating"];
const FEATURE_ICONS = { courses: "classes", puzzles: "puzzles", rating: "leaderboard" };

// Also the backdrop of the log in and sign up dialogs.
export default function GuestHome() {
  const { t } = useTranslation();
  const { pathname, state } = useLocation();
  const section = useRef(null);
  // An invitation or another return address stays with the links to the two forms.
  const keep = state?.from ? state : undefined;
  // After the dialog was closed: back to the link that opens it.
  useEffect(() => {
    if (pathname === "/" && state?.returnFocus) section.current.querySelector(`a[href="${state.returnFocus}"]`)?.focus();
  }, [pathname, state]);
  return (
    <section className="guest-home" ref={section}>
      <div className="guest-hero">
        <div className="guest-intro">
          <p className="guest-eyebrow">{t("home.guestEyebrow")}</p>
          <h1>{t("home.title")}</h1>
          <p className="lead">{t("app.tagline")}</p>
          <div className="actions">
            <Link className="button" to="/register" state={keep}>
              {t("auth.register")}
            </Link>
            <Link className="button ghost" to="/login" state={keep}>
              {t("auth.login")}
            </Link>
          </div>
        </div>
        {/* Decoration: no focus, no clicks and nothing for a screen reader. */}
        <div className="guest-diagram" inert aria-hidden="true">
          <ChessBoard fen={GUEST_FEN} />
        </div>
      </div>
      <ul className="guest-features">
        {FEATURES.map((key) => (
          <li key={key}>
            <span className="feature-icon">
              <Icon name={FEATURE_ICONS[key]} />
            </span>
            <h2>{t(`home.features.${key}.title`)}</h2>
            <p>{t(`home.features.${key}.text`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
