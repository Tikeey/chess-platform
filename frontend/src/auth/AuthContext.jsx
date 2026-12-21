import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { api, timedApi } from "../api/client.js";
import i18n, { changeLanguage } from "../i18n";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { t } = useTranslation();
  const [sessionError, setSessionError] = useState(false);
  // undefined = still loading, null = anonymous, object = logged-in user.
  const [user, setUser] = useState(undefined);

  const applyUser = useCallback((next) => {
    setUser(next);
    if (next?.language && next.language !== i18n.resolvedLanguage) {
      changeLanguage(next.language);
    }
  }, []);

  useEffect(() => {
    let active = true;
    timedApi("/auth/me/")
      .then((data) => active && applyUser(data.user))
      .catch(() => active && setSessionError(true));
    return () => { active = false; };
  }, [applyUser]);

  const login = useCallback(
    async (identifier, password) => {
      const data = await api("/auth/login/", {
        method: "POST",
        body: { login: identifier, password },
      });
      applyUser(data.user);
      return data.user;
    },
    [applyUser],
  );

  const register = useCallback(
    async (payload) => {
      const data = await api("/auth/register/", { method: "POST", body: payload });
      applyUser(data.user);
      return data.user;
    },
    [applyUser],
  );

  const logout = useCallback(async () => {
    await api("/auth/logout/", { method: "POST" });
    setUser(null);
  }, []);

  // Switches the UI language and, for a logged-in user, saves it to the profile. Quick
  // choices are saved one after another, so the last one wins on the server and on screen.
  const wantedLanguage = useRef(null);
  const languageQueue = useRef(Promise.resolve());
  const setLanguage = useCallback(
    (code) => {
      wantedLanguage.current = code;
      const run = languageQueue.current.then(async () => {
        if (wantedLanguage.current !== code) return;
        if (user) {
          await timedApi("/auth/me/", { method: "PATCH", body: { language: code } });
          if (wantedLanguage.current !== code) return;
          setUser((current) => current?.id === user.id ? { ...current, language: code } : current);
        }
        await changeLanguage(code);
      });
      languageQueue.current = run.catch(() => {});
      return run;
    },
    [user],
  );

  // Every move returns the current rating, level and onboarding status; keep them in sync.
  const updateProgress = useCallback((progress) => {
    setUser((current) => (current ? { ...current, ...progress } : current));
  }, []);

  // A page that got a fresh user object from the API (e.g. after onboarding).
  const updateUser = useCallback((next) => setUser(next), []);

  const value = useMemo(
    () => ({ user, loading: user === undefined, login, register, logout, setLanguage, updateProgress, updateUser }),
    [user, login, register, logout, setLanguage, updateProgress, updateUser],
  );

  if (sessionError) {
    return (
      <main className="card">
        <p role="alert">{t("errors.network")}</p>
        <button className="button" onClick={() => window.location.reload()}>{t("common.retry")}</button>
      </main>
    );
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
