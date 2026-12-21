import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { defaultPieces } from "react-chessboard";

import ChessBoard from "./ChessBoard.jsx";
import Icon from "./Icon.jsx";

// The well known trap of the Italian game: White mates in one (Qxf7#).
const GUEST_FEN = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";
// Decoration beside the board; a narrow screen shows the first of each side.
const SIDES = [["wN", "bB", "wR"], ["bQ", "wB", "bN"]];

function Side({ pieces }) {
  return (
    <div className="guest-side" aria-hidden="true">
      {pieces.map((piece) => (
        <div className="guest-piece" key={piece}>
          {defaultPieces[piece]()}
        </div>
      ))}
    </div>
  );
}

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
        <p className="guest-eyebrow">{t("home.guestEyebrow")}</p>
        <h1>{t("home.title")}</h1>
        <p className="guest-question">{t("home.guestQuestion")}</p>
        <div className="guest-stage">
          <Side pieces={SIDES[0]} />
          {/* Decoration: no focus, no clicks and nothing for a screen reader. */}
          <div className="guest-diagram" inert aria-hidden="true">
            <ChessBoard fen={GUEST_FEN} />
          </div>
          <Side pieces={SIDES[1]} />
        </div>
        <div className="actions">
          <Link className="button" to="/register" state={keep}>
            {t("auth.register")}
          </Link>
          <Link className="button ghost" to="/login" state={keep}>
            {t("auth.login")}
          </Link>
        </div>
      </div>
      <div className="guest-about">
        <p className="lead">{t("app.tagline")}</p>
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
      </div>
    </section>
  );
}
