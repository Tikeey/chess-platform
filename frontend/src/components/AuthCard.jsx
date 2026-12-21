import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import knight from "../assets/club-knight.svg";
import GuestHome from "./GuestHome.jsx";
import Icon from "./Icon.jsx";
import LanguageSwitcher from "./LanguageSwitcher.jsx";

const FEATURES = [
  ["courses", "classes"],
  ["puzzles", "puzzles"],
  ["rating", "leaderboard"],
];

// Log in and sign up: a modal dialog over the guest home page, on their own routes. The
// browser keeps the page behind it out of reach of clicks and the keyboard. It holds the form
// card and, when there is room, a decorative panel. After a refused submit the first invalid
// field takes the focus; a change of language only rewrites the messages.
export default function AuthCard({ title, note, failure, footer, children }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const dialog = useRef(null);
  const card = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element.open) element.showModal();
    element.querySelector("form input")?.focus();
    return () => element.close();
  }, []);
  useEffect(() => {
    card.current.querySelector('[aria-invalid="true"]')?.focus();
  }, [failure]);

  // The return address (`state`) goes along, so a class invitation is not lost; the home
  // page puts the focus back on the link that leads here.
  const close = () => navigate("/", { state: { ...state, returnFocus: pathname } });

  return (
    <>
      <GuestHome />
      <dialog
        ref={dialog}
        className="auth"
        aria-labelledby="auth-title"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        // A browser may close it on a repeated Escape without asking.
        onClose={() => dialog.current && !dialog.current.open && close()}
      >
        <div className="auth-bar">
          <span className="auth-brand">{t("app.name")}</span>
          <LanguageSwitcher />
          <button type="button" className="auth-close" aria-label={t("common.close")} onClick={close}>
            <span aria-hidden="true">✕</span>
          </button>
        </div>
        <div className="auth-body">
          <div className="auth-card" ref={card}>
            <h1 id="auth-title">{title}</h1>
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
        </div>
      </dialog>
    </>
  );
}
