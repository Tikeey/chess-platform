import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import knight from "../assets/club-knight.svg";
import Icon from "./Icon.jsx";

const FEATURES = [
  ["courses", "classes"],
  ["puzzles", "puzzles"],
  ["rating", "leaderboard"],
];

// The frame of the log in and sign up pages: the form card and, when there is room, a
// decorative panel. After a refused submit the first invalid field takes the focus; a change
// of language only rewrites the messages.
export default function AuthCard({ title, note, failure, footer, children }) {
  const { t } = useTranslation();
  const card = useRef(null);
  useEffect(() => {
    card.current.querySelector('[aria-invalid="true"]')?.focus();
  }, [failure]);

  return (
    <section className="auth">
      <div className="auth-card" ref={card}>
        <h1>{title}</h1>
        {note && <p className="auth-note">{note}</p>}
        {children}
        <p className="auth-switch">{footer}</p>
      </div>
      <div className="auth-art" aria-hidden="true">
        <img src={knight} alt="" />
        <ul>
          {FEATURES.map(([key, icon]) => (
            <li key={key}>
              <Icon name={icon} />
              {t(`home.features.${key}.title`)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
